import { NextResponse } from 'next/server';
import bs58 from 'bs58';
import {
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
  ComputeBudgetProgram,
} from '@solana/web3.js';
import { getLinkByAddress, takeGasGrant, returnGasGrant } from '@/lib/storage';
import { rateLimit, clientIp } from '@/lib/rateLimit';
import { parseUnits } from '@/lib/pay';
import { SOLANA_USDC, USDC_DECIMALS } from '@/lib/constants';

/**
 * The gas station: SOL for shielding a paid receiving address.
 *
 * A receiving address holds USDC and no SOL, and Cloak's own paymaster only
 * funds addresses that Cloak's bridge delivered to (SPEC.md §4). The receiver's
 * main wallet must never fund it, or the chain would link the two. So CloakPay
 * funds it from one shared wallet: on-chain that reads "a CloakPay user", not
 * who.
 *
 * `depositFromDerivedKey` calls this through its `fundAccounts` hook with the
 * exact accounts it is short (R itself, the risk nonce and two nullifier PDAs).
 * Abuse limits, all checked before anything is sent:
 *   - the receiver (first target) must be a CloakPay link's receiving address
 *   - that address must already hold at least the link's amount in USDC
 *   - at most 4 targets and MAX_TOTAL_LAMPORTS in all
 *   - at most MAX_GRANTS top-ups per link, ever
 */

const MAX_TARGETS = 4;
const MAX_TOTAL_LAMPORTS = 10_000_000n; // 0.01 SOL
const MAX_GRANTS = 3;
const TARGET_NAMES = new Set(['receiver', 'risk_nonce', 'nullifier_0', 'nullifier_1']);

type Target = { name: string; address: string; lamports: string };

export async function POST(req: Request) {
  const rl = await rateLimit(`gas:${clientIp(req)}`, 6);
  if (!rl.ok) return NextResponse.json({ error: 'too many requests' }, { status: 429 });

  const secret = process.env.GAS_WALLET_SECRET;
  if (!secret) {
    return NextResponse.json(
      { error: 'The gas station is not configured on this deployment (GAS_WALLET_SECRET).' },
      { status: 503 },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid json' }, { status: 400 });
  }
  const targets = (body as { targets?: unknown })?.targets;
  if (!Array.isArray(targets) || targets.length === 0 || targets.length > MAX_TARGETS) {
    return NextResponse.json({ error: `targets must be 1 to ${MAX_TARGETS} accounts` }, { status: 400 });
  }

  let parsed: { name: string; pubkey: PublicKey; lamports: bigint }[];
  try {
    parsed = (targets as Target[]).map(t => {
      if (!TARGET_NAMES.has(t.name)) throw new Error(`unexpected target ${t.name}`);
      const lamports = BigInt(t.lamports);
      if (lamports <= 0n) throw new Error('lamports must be positive');
      return { name: t.name, pubkey: new PublicKey(t.address), lamports };
    });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'bad targets' }, { status: 400 });
  }

  const total = parsed.reduce((s, t) => s + t.lamports, 0n);
  if (total > MAX_TOTAL_LAMPORTS) {
    return NextResponse.json({ error: `asks for ${total} lamports, more than the ${MAX_TOTAL_LAMPORTS} cap` }, { status: 400 });
  }
  const receiver = parsed.find(t => t.name === 'receiver');
  if (!receiver) return NextResponse.json({ error: 'the receiving address must be a target' }, { status: 400 });

  const link = await getLinkByAddress(receiver.pubkey.toBase58());
  if (!link) return NextResponse.json({ error: 'not a CloakPay receiving address' }, { status: 404 });

  const connection = new Connection(process.env.SOLANA_RPC_URL ?? 'https://api.mainnet-beta.solana.com', 'confirmed');

  // Funded only once the payment has actually arrived.
  try {
    const accounts = await connection.getParsedTokenAccountsByOwner(receiver.pubkey, { mint: new PublicKey(SOLANA_USDC) });
    const held = accounts.value.reduce(
      (s, a) => s + BigInt((a.account.data.parsed as { info: { tokenAmount: { amount: string } } }).info.tokenAmount.amount),
      0n,
    );
    if (held < parseUnits(link.amount, USDC_DECIMALS)) {
      return NextResponse.json({ error: 'this address has not been paid yet' }, { status: 409 });
    }
  } catch {
    return NextResponse.json({ error: 'could not read the receiving address' }, { status: 503 });
  }

  if (!(await takeGasGrant(link.id, MAX_GRANTS))) {
    return NextResponse.json({ error: 'this link has used all its gas top-ups' }, { status: 429 });
  }

  try {
    const payer = Keypair.fromSecretKey(bs58.decode(secret));
    const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash('confirmed');
    const tx = new Transaction({ feePayer: payer.publicKey, blockhash, lastValidBlockHeight });
    tx.add(ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 50_000 }));
    for (const t of parsed) {
      tx.add(SystemProgram.transfer({ fromPubkey: payer.publicKey, toPubkey: t.pubkey, lamports: t.lamports }));
    }
    tx.sign(payer);
    const sig = await connection.sendRawTransaction(tx.serialize(), { maxRetries: 3 });
    const conf = await connection.confirmTransaction({ signature: sig, blockhash, lastValidBlockHeight }, 'confirmed');
    if (conf.value.err) throw new Error(`top-up failed: ${JSON.stringify(conf.value.err)}`);
    return NextResponse.json({ signature: sig, slot: String(conf.context.slot) });
  } catch (e) {
    await returnGasGrant(link.id);
    console.error('[gas]', e);
    return NextResponse.json({ error: 'the top-up did not land; try again' }, { status: 502 });
  }
}
