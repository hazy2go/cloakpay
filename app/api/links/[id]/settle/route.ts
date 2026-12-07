import { NextResponse } from 'next/server';
import bs58 from 'bs58';
import { markLinkSettled, getLink } from '@/lib/storage';
import { getSubmitTxStatus, sodax, SodaxApiError } from '@/lib/sodaxApi';
import { rateLimit, clientIp } from '@/lib/rateLimit';
import { parseUnits } from '@/lib/pay';
import { USDC_DECIMALS } from '@/lib/constants';

/** Solana USDC's hub asset on Sonic, as `GET /tokens/solana` lists it. */
const SOLANA_USDC_HUB_ASSET = '0xc3f020057510ffe10ceb882e1b48238b43d78a5e';

/**
 * Marks a link paid.
 *
 * The browser reports its source transaction, but nothing it says is trusted:
 *  1. `GET /submit-tx/status` must say `solved`.
 *  2. `GET /intents/:hubTx` must show an intent that pays THIS link's receiving
 *     address at least THIS link's amount, in Solana USDC.
 * Only then is the settlement recorded. Anyone with a link id can call this and
 * still cannot mark a link paid with someone else's payment.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const rl = await rateLimit(`settle:${clientIp(req)}`);
  if (!rl.ok) return NextResponse.json({ error: 'too many requests' }, { status: 429 });

  const { id } = await params;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid json' }, { status: 400 });
  }
  const b = (body ?? {}) as { srcTxHash?: unknown; srcChainKey?: unknown };
  if (typeof b.srcTxHash !== 'string' || !/^[A-Za-z0-9:x]{32,140}$/.test(b.srcTxHash)) {
    return NextResponse.json({ error: 'srcTxHash is not a transaction hash' }, { status: 400 });
  }
  if (typeof b.srcChainKey !== 'string' || !/^[A-Za-z0-9.\-]{2,40}$/.test(b.srcChainKey)) {
    return NextResponse.json({ error: 'srcChainKey is invalid' }, { status: 400 });
  }

  const link = await getLink(id);
  if (!link) return NextResponse.json({ error: 'not found' }, { status: 404 });
  if (link.settlement) return NextResponse.json({ settlement: link.settlement });

  let hubTxHash: string | undefined;
  let fillTxHash: string | undefined;
  try {
    const st = await getSubmitTxStatus(b.srcTxHash, b.srcChainKey);
    if (st.status !== 'solved') return NextResponse.json({ error: `payment is ${st.status}` }, { status: 409 });
    hubTxHash = st.result?.dstIntentTxHash;
    fillTxHash = st.result?.fillTxHash;
  } catch (e) {
    if (e instanceof SodaxApiError && (e.status === 404 || e.status === 400)) {
      return NextResponse.json({ error: 'SODAX has no record of that payment' }, { status: 404 });
    }
    return NextResponse.json({ error: 'could not reach the SODAX API' }, { status: 503 });
  }
  if (!hubTxHash || !/^0x[0-9a-fA-F]{64}$/.test(hubTxHash)) {
    return NextResponse.json({ error: 'no hub transaction yet' }, { status: 409 });
  }

  let intent: { dstAddress?: string; minOutputAmount?: string; outputToken?: string };
  try {
    intent = await sodax(`/intents/${hubTxHash}`, { method: 'GET' });
  } catch {
    return NextResponse.json({ error: 'could not read the intent' }, { status: 503 });
  }

  // On the hub a Solana address is its raw 32 bytes, hex-encoded.
  const expectedDst = `0x${Buffer.from(bs58.decode(link.receivingAddress)).toString('hex')}`;
  const owed = parseUnits(link.amount, USDC_DECIMALS);
  const paysThisLink =
    intent.dstAddress?.toLowerCase() === expectedDst.toLowerCase() &&
    intent.outputToken?.toLowerCase() === SOLANA_USDC_HUB_ASSET &&
    BigInt(intent.minOutputAmount ?? '0') >= owed;
  if (!paysThisLink) {
    return NextResponse.json({ error: 'that payment is not for this link' }, { status: 409 });
  }

  const updated = await markLinkSettled(id, {
    srcTxHash: b.srcTxHash,
    srcChainKey: b.srcChainKey,
    hubTxHash,
    fillTxHash,
    settledAt: Date.now(),
  });
  if (!updated) return NextResponse.json({ error: 'not found' }, { status: 404 });
  return NextResponse.json({ settlement: updated.settlement });
}
