/** Browser side of the shielding fee: the live quote from /api/gas/fee. */

/** What shielding costs, as the server quoted it. `ticket` pins it for one address. */
export type ShieldFeeQuote = { lamports: bigint; usdc: bigint; usdcPerSol: bigint; ticket?: string };

export async function fetchShieldFee(address?: string): Promise<ShieldFeeQuote> {
  const res = await fetch(`/api/gas/fee${address ? `?address=${encodeURIComponent(address)}` : ''}`, { cache: 'no-store' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `fee quote ${res.status}`);
  return {
    lamports: BigInt(data.lamports),
    usdc: BigInt(data.usdc),
    usdcPerSol: BigInt(data.usdcPerSol),
    ticket: data.ticket,
  };
}
