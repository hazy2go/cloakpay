import { NextResponse } from 'next/server';
import { sodaxFetch } from '@/lib/sodaxApi';
import { rateLimit, clientIp } from '@/lib/rateLimit';
import { SOLANA_USDC, SOLANA_CHAIN_KEY } from '@/lib/constants';

/**
 * Same-origin proxy to the SODAX Swaps API.
 *
 * The browser never sees the API key: it calls /api/sodax/<path>, and this
 * route forwards to https://api.sodax.com/v1/swaps/<path> with the key added.
 *
 * Only the endpoints the checkout needs are forwarded, and every request that
 * builds or prices a trade must end in USDC on Solana. That keeps the proxy
 * from becoming a free, keyed, general-purpose SODAX endpoint for anyone who
 * finds it.
 */

const GET_PATHS = new Set(['tokens', 'deadline', 'submit-tx/status']);
const POST_PATHS = new Set([
  'quote',
  'allowance/check',
  'approve',
  'intents',
  'submit-tx',
  'intents/cancel',
  'intents/status',
]);

/** POST paths whose body names a destination that must be Solana USDC. */
const DST_LOCKED: Record<string, { chain: string; token: string }> = {
  quote: { chain: 'tokenDstChainKey', token: 'tokenDst' },
  'allowance/check': { chain: 'dstChainKey', token: 'outputToken' },
  approve: { chain: 'dstChainKey', token: 'outputToken' },
  intents: { chain: 'dstChainKey', token: 'outputToken' },
};

/** Per IP per minute. A checkout polls quotes and status, so this is roomier than link creation. */
const LIMIT_PER_MIN = 120;

function isTokensPath(path: string): boolean {
  return path === 'tokens' || /^tokens\/[A-Za-z0-9.\-]{1,40}$/.test(path);
}

async function forward(req: Request, segments: string[], method: 'GET' | 'POST') {
  const rl = await rateLimit(`sodax:${clientIp(req)}`, LIMIT_PER_MIN);
  if (!rl.ok) {
    return NextResponse.json({ error: 'too many requests' }, { status: 429, headers: { 'Retry-After': '10' } });
  }

  const path = segments.join('/');
  const allowed = method === 'GET' ? GET_PATHS.has(path) || isTokensPath(path) : POST_PATHS.has(path);
  if (!allowed) return NextResponse.json({ error: 'not found' }, { status: 404 });

  let body: unknown;
  if (method === 'POST') {
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: 'invalid json' }, { status: 400 });
    }
    if (typeof body !== 'object' || body === null) {
      return NextResponse.json({ error: 'body must be an object' }, { status: 400 });
    }
    const lock = DST_LOCKED[path];
    if (lock) {
      const b = body as Record<string, unknown>;
      if (b[lock.chain] !== SOLANA_CHAIN_KEY || b[lock.token] !== SOLANA_USDC) {
        return NextResponse.json({ error: 'CloakPay only routes to USDC on Solana' }, { status: 400 });
      }
      // No partner fee, no hooks: a payment link delivers plain USDC to its address.
      delete b.partnerFee;
      delete b.hook;
    }
  }

  const url = new URL(req.url);
  try {
    const { status, body: out } = await sodaxFetch(`/${path}`, {
      method,
      body,
      search: method === 'GET' ? url.search : url.search.includes('includeTxData') ? url.search : '',
    });
    return NextResponse.json(out, { status });
  } catch (e) {
    console.error('[sodax proxy]', path, e);
    return NextResponse.json({ error: 'SODAX API unreachable' }, { status: 502 });
  }
}

export async function GET(req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  return forward(req, (await params).path, 'GET');
}

export async function POST(req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  return forward(req, (await params).path, 'POST');
}
