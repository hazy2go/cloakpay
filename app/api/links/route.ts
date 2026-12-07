import { NextResponse } from 'next/server';
import { saveLink, newId, LINK_TTL_SECONDS, DuplicateAddressError, type PaymentLink } from '@/lib/storage';
import { assertString, assertDecimal, ValidationError, optional } from '@/lib/validate';
import { rateLimit, clientIp } from '@/lib/rateLimit';
import { MAX_LINK_USDC, MIN_LINK_USDC, USDC_DECIMALS } from '@/lib/constants';

const SOLANA_ADDRESS_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

/**
 * Creates a link. The body carries only what the payer needs to see and pay:
 * the amount, a memo, and the one-time receiving address the receiver's browser
 * derived. Nothing identifies the receiver.
 */
export async function POST(req: Request) {
  const rl = await rateLimit(`links:${clientIp(req)}`);
  if (!rl.ok) {
    return NextResponse.json({ error: 'too many requests, slow down' }, { status: 429, headers: { 'Retry-After': '30' } });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid json' }, { status: 400 });
  }
  const b = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;

  let parsed: { receivingAddress: string; amount: string; memo?: string };
  try {
    const receivingAddress = assertString('receivingAddress', b.receivingAddress, { min: 32, max: 44 });
    if (!SOLANA_ADDRESS_RE.test(receivingAddress)) throw new ValidationError('receivingAddress', 'not a Solana address');
    parsed = {
      receivingAddress,
      amount: assertDecimal('amount', b.amount, { maxDecimals: USDC_DECIMALS }),
      memo: optional(b.memo, v => assertString('memo', v, { max: 280 })),
    };
  } catch (e) {
    if (e instanceof ValidationError) return NextResponse.json({ error: e.message }, { status: 400 });
    throw e;
  }

  const n = Number(parsed.amount);
  if (n < MIN_LINK_USDC || n > MAX_LINK_USDC) {
    return NextResponse.json(
      { error: `amount must be between ${MIN_LINK_USDC} and ${MAX_LINK_USDC} USDC` },
      { status: 400 },
    );
  }

  const now = Date.now();
  const link: PaymentLink = {
    id: newId(),
    receivingAddress: parsed.receivingAddress,
    amount: parsed.amount,
    memo: parsed.memo,
    createdAt: now,
    expiresAt: now + LINK_TTL_SECONDS * 1000,
    gasGrants: 0,
  };

  try {
    await saveLink(link);
  } catch (e) {
    // A browser that lost its index list can pick an index already in use. Tell it
    // to move on to the next one rather than sharing an address between two links.
    if (e instanceof DuplicateAddressError) return NextResponse.json({ error: e.message }, { status: 409 });
    throw e;
  }
  return NextResponse.json({ id: link.id }, { status: 201 });
}
