import { NextResponse } from 'next/server';
import { PublicKey } from '@solana/web3.js';
import { shieldFee, signTicket, TICKET_TTL_MS } from '@/lib/shieldFee';
import { getLinkByAddress } from '@/lib/storage';
import { rateLimit, clientIp } from '@/lib/rateLimit';

/**
 * GET /api/gas/fee: what shielding costs right now, in lamports and in USDC.
 *
 * Checkout calls it bare to add the fee to what the payer sends. The receiver's
 * shield calls it with `?address=` (its receiving address) and gets a signed
 * ticket that pins the fee the gas station will take.
 */
export async function GET(req: Request) {
  const rl = await rateLimit(`gasfee:${clientIp(req)}`, 60);
  if (!rl.ok) return NextResponse.json({ error: 'too many requests' }, { status: 429 });

  let fee;
  try {
    fee = await shieldFee();
  } catch (e) {
    console.error('[gas/fee]', e);
    return NextResponse.json({ error: 'Could not price SOL from the SODAX API; try again.' }, { status: 503 });
  }
  const out: Record<string, string> = {
    lamports: fee.lamports.toString(),
    usdc: fee.usdc.toString(),
    usdcPerSol: fee.usdcPerSol.toString(),
  };

  const address = new URL(req.url).searchParams.get('address');
  if (address) {
    try {
      new PublicKey(address);
    } catch {
      return NextResponse.json({ error: 'bad address' }, { status: 400 });
    }
    if (!(await getLinkByAddress(address))) {
      return NextResponse.json({ error: 'not a CloakPay receiving address' }, { status: 404 });
    }
    if (!process.env.GAS_WALLET_SECRET) {
      return NextResponse.json(
        { error: 'The gas station is not configured on this deployment (GAS_WALLET_SECRET).' },
        { status: 503 },
      );
    }
    out.ticket = signTicket({ address, usdc: out.usdc, exp: Date.now() + TICKET_TTL_MS });
  }
  return NextResponse.json(out, { headers: { 'cache-control': 'no-store' } });
}
