import { NextResponse } from 'next/server';

/**
 * Solana JSON-RPC proxy.
 *
 * Two reasons this exists rather than the browser calling an RPC directly:
 *
 * 1. Solana's public endpoint (`api.mainnet-beta.solana.com`) returns HTTP 403
 *    to browser-origin requests. It answers a server fine and refuses a page,
 *    which surfaced as "failed to get info about account … 403 Access
 *    forbidden" partway through creating a payment.
 * 2. A production RPC needs an API key, and a key shipped to the client is a
 *    public key. Proxying keeps it server-side and lets the provider change
 *    without touching the bundle.
 *
 * Set SOLANA_RPC_URL to a provider endpoint (Helius, QuickNode, Alchemy…).
 */

const FALLBACK = 'https://api.mainnet-beta.solana.com';

/** Read methods plus what the wallet needs to build and send a transaction. */
const ALLOWED = new Set([
  'getAccountInfo',
  'getMultipleAccounts',
  'getBalance',
  'getTokenAccountBalance',
  'getTokenAccountsByOwner',
  'getLatestBlockhash',
  'getFeeForMessage',
  'getMinimumBalanceForRentExemption',
  'getSignatureStatuses',
  'getTransaction',
  'getSlot',
  'getEpochInfo',
  'getRecentPrioritizationFees',
  'getVersion',
  'simulateTransaction',
  'sendTransaction',
  'isBlockhashValid',
  'getBlockHeight',
  'getGenesisHash',
  'getHealth',
  // What the receiver dashboard and Cloak's deposit need on top.
  'getSignaturesForAddress',
  'getTokenSupply',
  'getAddressLookupTable',
  'getMultipleAccountsInfo',
]);

export async function POST(req: Request) {
  const endpoint = process.env.SOLANA_RPC_URL || FALLBACK;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid json' }, { status: 400 });
  }

  // The client may batch; validate every call in the batch.
  const calls = Array.isArray(body) ? body : [body];
  for (const call of calls) {
    const method = (call as { method?: unknown })?.method;
    if (typeof method !== 'string' || !ALLOWED.has(method)) {
      // An open proxy would let anyone spend this key on anything.
      return NextResponse.json(
        { error: `method not allowed: ${String(method)}` },
        { status: 403 },
      );
    }
  }

  try {
    const upstream = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      cache: 'no-store',
    });

    const text = await upstream.text();
    return new NextResponse(text, {
      status: upstream.status,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  } catch (e) {
    console.error('[rpc/solana] upstream failed', e);
    return NextResponse.json({ error: 'rpc upstream unreachable' }, { status: 502 });
  }
}
