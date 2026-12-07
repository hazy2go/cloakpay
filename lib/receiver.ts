/**
 * The receiver's side after a link is paid: find the money, shield it.
 * Browser only. Every read goes through the same-origin Solana RPC proxy.
 */

import { receiverAddress, receiverSigner, type IssuedLink } from './cloakKeys';
import { SOLANA_USDC } from './constants';

export type ReceiverState =
  /** Nothing has ever happened at this address. */
  | 'waiting'
  /** USDC is sitting at the address, in the open: shield it. */
  | 'paid'
  /** USDC was here and is gone: shielded (or moved by the receiver). */
  | 'private'
  /** A read failed. Not evidence of absence: retry. */
  | 'unknown';

export type ReceiverRow = {
  index: number;
  address: string;
  usdc: bigint;
  hasHistory: boolean;
  state: ReceiverState;
  link?: IssuedLink;
};

/** Unused indices in a row before a scan stops. Well above Cloak's own default of 5. */
export const SCAN_GAP = 20;

function rpcUrl(): string {
  return `${window.location.origin}/api/rpc/solana`;
}

async function rpc<T>(method: string, params: unknown[]): Promise<T> {
  const res = await fetch(rpcUrl(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  if (!res.ok) throw new Error(`rpc ${method} ${res.status}`);
  const json = await res.json();
  if (json.error) throw new Error(`rpc ${method}: ${json.error.message}`);
  return json.result as T;
}

async function readRow(spendKey: Uint8Array, index: number, link?: IssuedLink): Promise<ReceiverRow> {
  const address = receiverAddress(spendKey, index);
  try {
    const [tokens, sigs] = await Promise.all([
      rpc<{ value: { account: { data: { parsed: { info: { tokenAmount: { amount: string } } } } } }[] }>(
        'getTokenAccountsByOwner',
        [address, { mint: SOLANA_USDC }, { encoding: 'jsonParsed', commitment: 'confirmed' }],
      ),
      rpc<unknown[]>('getSignaturesForAddress', [address, { limit: 1, commitment: 'confirmed' }]),
    ]);
    const usdc = tokens.value.reduce((s, a) => s + BigInt(a.account.data.parsed.info.tokenAmount.amount), 0n);
    const hasHistory = sigs.length > 0;
    // A payment of at least 1 USDC (Cloak's minimum) is shieldable; less is dust.
    const state: ReceiverState = usdc >= 1_000_000n ? 'paid' : hasHistory ? 'private' : 'waiting';
    return { index, address, usdc, hasHistory, state, link };
  } catch {
    return { index, address, usdc: 0n, hasHistory: false, state: 'unknown', link };
  }
}

/**
 * Reads every receiving address this account may have handed out: everything
 * in the local list, then onward until SCAN_GAP unused addresses in a row. So a
 * browser that lost its list still finds every paid link.
 */
export async function scanReceivers(
  spendKey: Uint8Array,
  issued: IssuedLink[],
  onRow?: (rows: ReceiverRow[]) => void,
): Promise<ReceiverRow[]> {
  const byIndex = new Map(issued.map(l => [l.index, l]));
  const known = issued.reduce((m, l) => Math.max(m, l.index + 1), 0);
  const rows: ReceiverRow[] = [];
  const BATCH = 5;
  let gap = 0;

  for (let start = 0; ; start += BATCH) {
    const batch = await Promise.all(
      Array.from({ length: BATCH }, (_, k) => readRow(spendKey, start + k, byIndex.get(start + k))),
    );
    for (const row of batch) {
      rows.push(row);
      const used = row.hasHistory || row.usdc > 0n || row.link || row.state === 'unknown';
      gap = used ? 0 : gap + 1;
    }
    onRow?.([...rows]);
    if (start + BATCH >= known && gap >= SCAN_GAP) break;
    if (start > 5_000) break;
  }
  // Trim the trailing run of untouched, unlisted addresses: they were only probes.
  while (rows.length && !rows[rows.length - 1].link && rows[rows.length - 1].state === 'waiting') rows.pop();
  return rows;
}

/**
 * Shields what sits at receiving address `index` into the receiver's Cloak account.
 *
 * `depositFromDerivedKey` with R as the depositor and the receiver's spend key
 * as the note owner. R holds no SOL, so the `fundAccounts` hook asks CloakPay's
 * gas station for exactly what R and the deposit's program accounts are short.
 * The receiver's own wallet never funds R.
 */
export async function shieldReceiver(
  spendKey: Uint8Array,
  index: number,
  log: (line: string) => void,
): Promise<{ signature: string; amount: bigint }> {
  const cloak = await import('@cloak.dev/sdk');
  const rpc = cloak.createCloakRpc(rpcUrl());
  const R = await receiverSigner(spendKey, index);
  const mint = SOLANA_USDC as Parameters<typeof cloak.readReceiverTokenBalance>[2];

  const amount = await cloak.readReceiverTokenBalance(rpc, R.address, mint);
  if (amount < 1_000_000n) throw new Error('Less than 1 USDC here, under Cloak’s minimum deposit.');

  const outcome = await cloak.withShieldRetries(
    () =>
      cloak.depositFromDerivedKey(rpc, R, R, amount, log, undefined, {
        relayUrl: cloak.CLOAK_PRODUCTION_RELAY_URL,
        programId: cloak.CLOAK_PROGRAM_ID,
        mint,
        noteSpendKey: spendKey,
        fundAccounts: async targets => {
          log(`Gas station: funding ${targets.length} account(s)`);
          const res = await fetch('/api/gas', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              targets: targets.map(t => ({ name: t.name, address: t.address, lamports: t.lamports.toString() })),
            }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new cloak.DoNotRetry(data.error ?? `gas station ${res.status}`);
          return { slot: BigInt(data.slot) };
        },
      }),
    { onRetry: (n, ms, err) => log(`Retry ${n} in ${Math.round(ms / 1000)}s: ${err}`), attempts: 3 },
  );

  // Close R's emptied token account if it is empty. No dust destination: sweeping
  // anything to a wallet the receiver controls would link R to them.
  try {
    await cloak.cleanupReceivingAddress(rpc, R, undefined, mint);
  } catch {
    // Cleanup is housekeeping; the deposit already landed.
  }
  return { signature: outcome.signature, amount };
}

/** The private balance of the account, per token, as decimal strings. */
export async function privateBalance(spendKey: Uint8Array): Promise<Record<string, string>> {
  const { createCloak } = await import('@cloak.dev/sdk');
  const cloak = await createCloak({ account: spendKey, rpc: rpcUrl(), resume: false });
  return cloak.balance({ refresh: true }) as Promise<Record<string, string>>;
}
