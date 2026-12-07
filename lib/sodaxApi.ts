/**
 * The SODAX Swaps API, over plain HTTP. Server-side only.
 *
 * CloakPay does not depend on `@sodax/sdk`: every SODAX call is a request to
 * https://api.sodax.com/v1/swaps. The API key rides in `x-api-key` from the
 * server, never from the browser. The browser reaches the API through the
 * allowlisted proxy at /api/sodax/*.
 */


export const SODAX_API_BASE = process.env.SODAX_API_BASE ?? 'https://api.sodax.com/v1/swaps';

export class SodaxApiError extends Error {
  constructor(
    public status: number,
    public body: unknown,
  ) {
    super(`SODAX API ${status}: ${typeof body === 'string' ? body : JSON.stringify(body)}`);
    this.name = 'SodaxApiError';
  }
}

function headers(): HeadersInit {
  const h: Record<string, string> = { 'content-type': 'application/json' };
  const key = process.env.SODAX_API_KEY;
  if (key) h['x-api-key'] = key;
  return h;
}

/** Raw call: returns the upstream status and parsed body, never throws on HTTP errors. */
export async function sodaxFetch(
  path: string,
  init: { method: 'GET' | 'POST'; body?: unknown; search?: string; timeoutMs?: number; revalidate?: number },
): Promise<{ status: number; body: unknown }> {
  const url = `${SODAX_API_BASE}${path}${init.search ?? ''}`;
  const res = await fetch(url, {
    method: init.method,
    headers: headers(),
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    // Only the token registry is cacheable; quotes, builds and status never are.
    ...(init.revalidate ? { next: { revalidate: init.revalidate } } : { cache: 'no-store' as const }),
    signal: AbortSignal.timeout(init.timeoutMs ?? 30_000),
  });
  const text = await res.text();
  let body: unknown = text;
  try {
    body = JSON.parse(text);
  } catch {
    // leave as text
  }
  return { status: res.status, body };
}

/** Throwing variant for server code that needs the value. */
export async function sodax<T>(
  path: string,
  init: { method: 'GET' | 'POST'; body?: unknown; search?: string; revalidate?: number },
): Promise<T> {
  const { status, body } = await sodaxFetch(path, init);
  if (status < 200 || status >= 300) throw new SodaxApiError(status, body);
  return body as T;
}

export type ApiToken = {
  symbol: string;
  name: string;
  decimals: number;
  address: string;
  chainKey: string;
};

let tokenCache: { at: number; data: Record<string, ApiToken[]> } | null = null;
const TOKEN_TTL_MS = 10 * 60_000;

/** `GET /tokens`, cached for ten minutes per server instance. */
export async function getAllTokens(): Promise<Record<string, ApiToken[]>> {
  if (tokenCache && Date.now() - tokenCache.at < TOKEN_TTL_MS) return tokenCache.data;
  const raw = await sodax<unknown>('/tokens', { method: 'GET', revalidate: 600 });
  // The live API answers with the map directly; tolerate a `{ data }` envelope too.
  const data = (
    raw && typeof raw === 'object' && 'data' in (raw as object) ? (raw as { data: unknown }).data : raw
  ) as Record<string, ApiToken[]>;
  tokenCache = { at: Date.now(), data };
  return data;
}

export type SubmitTxStatus = {
  status:
    | 'pending'
    | 'relaying'
    | 'relayed'
    | 'posting_execution'
    | 'posted_execution'
    | 'solved'
    | 'failed'
    | string;
  result?: { dstIntentTxHash?: string; intent_hash?: string; fillTxHash?: string };
  intent?: { dstAddress?: string; minOutputAmount?: string; outputToken?: string; dstChain?: string };
  failureReason?: string;
  userMessage?: string;
};

/**
 * `GET /submit-tx/status`. The live response wraps the row in `{ success, data }`;
 * unwrap it so callers see the row.
 */
export async function getSubmitTxStatus(txHash: string, srcChainKey: string): Promise<SubmitTxStatus> {
  const search = `?${new URLSearchParams({ txHash, srcChainKey })}`;
  const raw = await sodax<unknown>('/submit-tx/status', { method: 'GET', search });
  const o = raw as { data?: SubmitTxStatus } & SubmitTxStatus;
  return o.data ?? o;
}
