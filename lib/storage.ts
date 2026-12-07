/**
 * Payment link persistence.
 *
 * Production runs on Neon Postgres. Local development, where no DATABASE_URL
 * exists, falls back to a JSON file on disk. A missing database in production
 * is a hard error, never a silent in-memory downgrade.
 *
 * The server holds { id, receivingAddress, amount, memo } and the settlement.
 * It never learns the receiver's wallet, spend key or index.
 */

import { promises as fs } from 'fs';
import path from 'path';
import { randomBytes } from 'crypto';
import { sql, hasDatabase, assertDatabaseConfigured } from './db';

export type PaymentLink = {
  id: string;
  receivingAddress: string;
  amount: string;
  memo?: string;
  createdAt: number;
  expiresAt: number;
  settlement?: LinkSettlement;
  gasGrants: number;
};

export type LinkSettlement = {
  srcTxHash: string;
  srcChainKey: string;
  hubTxHash: string;
  fillTxHash?: string;
  settledAt: number;
};

/** How long a link stays payable. */
export const LINK_TTL_SECONDS = Number(process.env.LINK_TTL_SECONDS ?? 30 * 24 * 60 * 60);

const ID_RE = /^[A-Za-z0-9_-]{16,32}$/;

export class DuplicateAddressError extends Error {
  constructor() {
    super('receiving address already used by another link');
  }
}

type Row = {
  id: string;
  receiving_address: string;
  amount: string;
  memo: string | null;
  created_at: string | Date;
  expires_at: string | Date;
  settled_at: string | Date | null;
  settlement_src_tx: string | null;
  settlement_src_chain: string | null;
  settlement_hub_tx: string | null;
  settlement_fill_tx: string | null;
  gas_grants: number;
};

function rowToLink(r: Row): PaymentLink {
  return {
    id: r.id,
    receivingAddress: r.receiving_address,
    amount: r.amount,
    memo: r.memo ?? undefined,
    createdAt: new Date(r.created_at).getTime(),
    expiresAt: new Date(r.expires_at).getTime(),
    gasGrants: Number(r.gas_grants ?? 0),
    settlement:
      r.settled_at && r.settlement_hub_tx && r.settlement_src_tx
        ? {
            srcTxHash: r.settlement_src_tx,
            srcChainKey: r.settlement_src_chain ?? '',
            hubTxHash: r.settlement_hub_tx,
            fillTxHash: r.settlement_fill_tx ?? undefined,
            settledAt: new Date(r.settled_at).getTime(),
          }
        : undefined,
  };
}

// --- dev file store --------------------------------------------------------

const DATA_DIR = path.join(process.cwd(), '.data');
const DATA_FILE = path.join(DATA_DIR, 'links.json');

async function readFileStore(): Promise<Record<string, PaymentLink>> {
  try {
    return JSON.parse(await fs.readFile(DATA_FILE, 'utf8'));
  } catch {
    return {};
  }
}

async function writeFileStore(data: Record<string, PaymentLink>): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(DATA_FILE, JSON.stringify(data, null, 2), 'utf8');
}

// --- api --------------------------------------------------------------------

export async function saveLink(link: PaymentLink): Promise<void> {
  assertDatabaseConfigured();

  if (hasDatabase) {
    try {
      await sql()`
        INSERT INTO cloakpay_links (id, receiving_address, amount, memo, created_at, expires_at)
        VALUES (
          ${link.id}, ${link.receivingAddress}, ${link.amount}, ${link.memo ?? null},
          ${new Date(link.createdAt).toISOString()}, ${new Date(link.expiresAt).toISOString()}
        )
      `;
    } catch (e) {
      if (String((e as { code?: string }).code) === '23505') throw new DuplicateAddressError();
      throw e;
    }
    return;
  }

  const all = await readFileStore();
  if (Object.values(all).some(l => l.receivingAddress === link.receivingAddress)) throw new DuplicateAddressError();
  all[link.id] = link;
  await writeFileStore(all);
}

/** A live link, or a paid one at any age. An expired unpaid link reads as missing. */
export async function getLink(id: string): Promise<PaymentLink | null> {
  if (!ID_RE.test(id)) return null;
  assertDatabaseConfigured();

  if (hasDatabase) {
    const rows = (await sql()`
      SELECT * FROM cloakpay_links
       WHERE id = ${id} AND (expires_at > now() OR settled_at IS NOT NULL)
    `) as Row[];
    return rows[0] ? rowToLink(rows[0]) : null;
  }

  const link = (await readFileStore())[id] ?? null;
  if (link && link.expiresAt <= Date.now() && !link.settlement) return null;
  return link ? { ...link, gasGrants: link.gasGrants ?? 0 } : null;
}

/** The link that owns a receiving address, paid or live. */
export async function getLinkByAddress(address: string): Promise<PaymentLink | null> {
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address)) return null;
  assertDatabaseConfigured();

  if (hasDatabase) {
    const rows = (await sql()`
      SELECT * FROM cloakpay_links WHERE receiving_address = ${address}
    `) as Row[];
    return rows[0] ? rowToLink(rows[0]) : null;
  }
  const link = Object.values(await readFileStore()).find(l => l.receivingAddress === address);
  return link ? { ...link, gasGrants: link.gasGrants ?? 0 } : null;
}

/**
 * Records a verified settlement. Callers must confirm with the SODAX API first;
 * this only writes what it is given. Write-once at the database level.
 */
export async function markLinkSettled(id: string, s: LinkSettlement): Promise<PaymentLink | null> {
  if (!ID_RE.test(id)) return null;
  assertDatabaseConfigured();

  if (hasDatabase) {
    await sql()`
      UPDATE cloakpay_links
         SET settled_at = ${new Date(s.settledAt).toISOString()},
             settlement_src_tx = ${s.srcTxHash},
             settlement_src_chain = ${s.srcChainKey},
             settlement_hub_tx = ${s.hubTxHash},
             settlement_fill_tx = ${s.fillTxHash ?? null}
       WHERE id = ${id} AND settled_at IS NULL
    `;
    return getLink(id);
  }

  const link = await getLink(id);
  if (!link) return null;
  if (link.settlement) return link;
  const all = await readFileStore();
  all[id] = { ...link, settlement: s };
  await writeFileStore(all);
  return all[id];
}

/**
 * Takes one gas-station grant for a link, atomically. Returns false once the
 * link has used `max` grants (a first try plus retries).
 */
export async function takeGasGrant(id: string, max: number): Promise<boolean> {
  if (!ID_RE.test(id)) return false;
  assertDatabaseConfigured();

  if (hasDatabase) {
    const rows = (await sql()`
      UPDATE cloakpay_links SET gas_grants = gas_grants + 1
       WHERE id = ${id} AND gas_grants < ${max}
       RETURNING gas_grants
    `) as { gas_grants: number }[];
    return rows.length > 0;
  }

  const all = await readFileStore();
  const link = all[id];
  if (!link || (link.gasGrants ?? 0) >= max) return false;
  all[id] = { ...link, gasGrants: (link.gasGrants ?? 0) + 1 };
  await writeFileStore(all);
  return true;
}

/** Gives a grant back when the top-up itself never landed. */
export async function returnGasGrant(id: string): Promise<void> {
  if (!ID_RE.test(id)) return;
  if (hasDatabase) {
    await sql()`UPDATE cloakpay_links SET gas_grants = GREATEST(gas_grants - 1, 0) WHERE id = ${id}`;
    return;
  }
  const all = await readFileStore();
  if (all[id]) {
    all[id] = { ...all[id], gasGrants: Math.max((all[id].gasGrants ?? 0) - 1, 0) };
    await writeFileStore(all);
  }
}

export function newId(): string {
  return randomBytes(12).toString('base64url');
}
