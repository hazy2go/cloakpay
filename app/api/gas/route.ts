import { NextResponse } from 'next/server';
import bs58 from 'bs58';
import {
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
  ComputeBudgetProgram,
} from '@solana/web3.js';
import { getLinkByAddress, takeGasGrant } from '@/lib/storage';
import { rateLimit, clientIp } from '@/lib/rateLimit';
import { SOLANA_USDC, USDC_DECIMALS } from '@/lib/constants';
import {
  readTicket,
  shieldTargetLamports,
  FUND_TX_CU_LIMIT,
  FUND_TX_CU_PRICE_MICROLAMPORTS,
} from '@/lib/shieldFee';

/**
 * The gas station: SOL for shielding a paid receiving address, paid back in USDC.
 *
 * A receiving address R holds USDC and no SOL, and Cloak's paymaster only funds
 * addresses its own bridge delivered to (SPEC.md §4). The receiver's main wallet
 * must never fund R, or the chain would link the two. So one shared CloakPay
 * wallet funds it: on-chain that reads "a CloakPay user", not who.
 *
 * The payer already paid for this: checkout adds the shielding fee to what they
 * send (lib/shieldFee.ts). This route returns ONE transaction that
 *   - sends each account exactly the lamports `depositFromDerivedKey` asked for,
 *   - moves the ticketed USDC fee from R to the gas station,
 * signed by the gas station only. It lands only once R signs it too, so the SOL
 * goes out only if the fee comes back, in the same transaction. The browser adds
 * R's signature and sends it; any change to it voids the station's signature.
 */

const MAX_TARGETS = 4;
const MAX_GRANTS = 3;
const TARGET_NAMES = new Set(['receiver', 'risk_nonce', 'nullifier_0', 'nullifier_1']);

const TOKEN_PROGRAM = new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA');
const ATA_PROGRAM = new PublicKey('ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL');

function ata(owner: PublicKey, mint: PublicKey): PublicKey {
  return PublicKey.findProgramAddressSync([owner.toBuffer(), TOKEN_PROGRAM.toBuffer(), mint.toBuffer()], ATA_PROGRAM)[0];
}

function createAtaIdempotent(payer: PublicKey, owner: PublicKey, mint: PublicKey): TransactionInstruction {
  return new TransactionInstruction({
    programId: ATA_PROGRAM,
    keys: [
      { pubkey: payer, isSigner: true, isWritable: true },
      { pubkey: ata(owner, mint), isSigner: false, isWritable: true },
      { pubkey: owner, isSigner: false, isWritable: false },
      { pubkey: mint, isSigner: false, isWritable: false },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
      { pubkey: TOKEN_PROGRAM, isSigner: false, isWritable: false },
    ],
    data: Buffer.from([1]),
  });
}

function transferChecked(
  source: PublicKey,
  mint: PublicKey,
  dest: PublicKey,
  owner: PublicKey,
  amount: bigint,
  decimals: number,
): TransactionInstruction {
  const data = Buffer.alloc(10);
  data[0] = 12;
  data.writeBigUInt64LE(amount, 1);
  data[9] = decimals;
  return new TransactionInstruction({
    programId: TOKEN_PROGRAM,
    keys: [
      { pubkey: source, isSigner: false, isWritable: true },
      { pubkey: mint, isSigner: false, isWritable: false },
      { pubkey: dest, isSigner: false, isWritable: true },
      { pubkey: owner, isSigner: true, isWritable: false },
    ],
    data,
  });
}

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

  let body: { targets?: unknown; ticket?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid json' }, { status: 400 });
  }
  const { targets } = body;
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
  if (new Set(parsed.map(t => t.name)).size !== parsed.length) {
    return NextResponse.json({ error: 'duplicate targets' }, { status: 400 });
  }

  const total = parsed.reduce((s, t) => s + t.lamports, 0n);
  const maxLamports = await shieldTargetLamports().catch(() => null);
  if (maxLamports === null) return NextResponse.json({ error: 'could not read Solana rent; try again' }, { status: 503 });
  if (total > maxLamports) {
    return NextResponse.json(
      { error: `asks for ${total} lamports, more than one shield costs (${maxLamports})` },
      { status: 400 },
    );
  }
  const receiver = parsed.find(t => t.name === 'receiver');
  if (!receiver) return NextResponse.json({ error: 'the receiving address must be a target' }, { status: 400 });
  const R = receiver.pubkey;

  const ticket = typeof body.ticket === 'string' ? readTicket(body.ticket) : null;
  if (!ticket || ticket.address !== R.toBase58()) {
    return NextResponse.json({ error: 'missing or expired fee ticket; reload and try again' }, { status: 400 });
  }
  const fee = BigInt(ticket.usdc);

  const link = await getLinkByAddress(R.toBase58());
  if (!link) return NextResponse.json({ error: 'not a CloakPay receiving address' }, { status: 404 });

  const connection = new Connection(process.env.SOLANA_RPC_URL ?? 'https://api.mainnet-beta.solana.com', 'confirmed');
  const mint = new PublicKey(SOLANA_USDC);

  // The fee comes out of R's USDC, so R must hold it, plus Cloak's 1 USDC minimum.
  let source: PublicKey;
  try {
    const accounts = await connection.getParsedTokenAccountsByOwner(R, { mint });
    const rows = accounts.value.map(a => ({
      pubkey: a.pubkey,
      amount: BigInt((a.account.data.parsed as { info: { tokenAmount: { amount: string } } }).info.tokenAmount.amount),
    }));
    rows.sort((a, b) => (b.amount > a.amount ? 1 : -1));
    if (!rows[0] || rows[0].amount < fee + 1_000_000n) {
      return NextResponse.json({ error: 'this address has not been paid yet' }, { status: 409 });
    }
    source = rows[0].pubkey;
  } catch {
    return NextResponse.json({ error: 'could not read the receiving address' }, { status: 503 });
  }

  if (!(await takeGasGrant(link.id, MAX_GRANTS))) {
    return NextResponse.json({ error: 'this link has used all its gas top-ups' }, { status: 429 });
  }

  try {
    const station = Keypair.fromSecretKey(bs58.decode(secret));
    const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash('confirmed');
    const tx = new Transaction({ feePayer: station.publicKey, blockhash, lastValidBlockHeight });
    tx.add(ComputeBudgetProgram.setComputeUnitLimit({ units: FUND_TX_CU_LIMIT }));
    tx.add(ComputeBudgetProgram.setComputeUnitPrice({ microLamports: FUND_TX_CU_PRICE_MICROLAMPORTS }));
    for (const t of parsed) {
      tx.add(SystemProgram.transfer({ fromPubkey: station.publicKey, toPubkey: t.pubkey, lamports: t.lamports }));
    }
    if (fee > 0n) {
      tx.add(createAtaIdempotent(station.publicKey, station.publicKey, mint));
      tx.add(transferChecked(source, mint, ata(station.publicKey, mint), R, fee, USDC_DECIMALS));
    }
    tx.partialSign(station);
    const wire = tx.serialize({ requireAllSignatures: false, verifySignatures: false });
    return NextResponse.json({
      tx: wire.toString('base64'),
      lastValidBlockHeight: String(lastValidBlockHeight),
      fee: fee.toString(),
    });
  } catch (e) {
    console.error('[gas]', e);
    return NextResponse.json({ error: 'could not build the top-up; try again' }, { status: 502 });
  }
}
