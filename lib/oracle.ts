/**
 * SODAX price oracle — OHLC candles.
 *
 * Not part of `@sodax/sdk` (2.0.0 has no candle/ohlc/kline surface), so this
 * calls the backend REST API directly. No auth, and CORS echoes the caller's
 * origin, so the browser can hit it without the proxy the Solana RPC needs.
 *
 * Two traps this module exists to absorb:
 *  - OHLC values arrive as decimal *strings*, not numbers.
 *  - Too wide a range returns `candles: []` with HTTP 200, not an error. An
 *    empty chart is far more likely a range than a bug, so callers get an
 *    explicit `empty` outcome to say so rather than rendering nothing.
 */

const BASE = 'https://api.sodax.com/v1/be/oracle';

export type Interval = '1m' | '5m' | '1h' | '1d';

export type Candle = {
  /** Unix seconds. */
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
};

type RawCandle = {
  timestamp: number;
  open: string;
  high: string;
  low: string;
  close: string;
  /** Absent or false while the newest candle is still forming. */
  final?: boolean;
};

/**
 * Ranges the API actually serves. History is ~43 days, and asking for more
 * than the feed holds silently returns nothing — so these are the windows,
 * not an arbitrary set of nice-looking durations.
 */
export const RANGES: { key: string; label: string; interval: Interval; seconds: number }[] = [
  { key: '24h', label: '24H', interval: '5m', seconds: 24 * 3600 },
  { key: '7d', label: '7D', interval: '1h', seconds: 7 * 86400 },
  { key: '30d', label: '30D', interval: '1d', seconds: 30 * 86400 },
];

export type Markets = { quote: string; symbols: string[] };

/**
 * The symbols the oracle prices. Fetched server-side and revalidated hourly —
 * the list changes on the order of weeks, and a cold request on every page
 * view would put a third party in the landing page's critical path.
 */
export async function fetchMarkets(): Promise<Markets> {
  try {
    const res = await fetch(`${BASE}/markets`, { next: { revalidate: 3600 } });
    if (!res.ok) return { quote: 'USD', symbols: [] };
    const j = (await res.json()) as { quote?: string; symbols?: string[] };
    return { quote: j.quote ?? 'USD', symbols: j.symbols ?? [] };
  } catch {
    // A dead oracle must cost the page its charts, never its render.
    return { quote: 'USD', symbols: [] };
  }
}

export type CandleResult =
  | { status: 'ok'; candles: Candle[] }
  | { status: 'empty' }
  | { status: 'error'; message: string };

export async function fetchCandles(
  symbol: string,
  interval: Interval,
  seconds: number,
  signal?: AbortSignal,
): Promise<CandleResult> {
  const to = Math.floor(Date.now() / 1000);
  const from = to - seconds;
  const url = `${BASE}/candles?symbol=${encodeURIComponent(symbol)}&interval=${interval}&from=${from}&to=${to}`;

  try {
    const res = await fetch(url, { signal });
    if (!res.ok) return { status: 'error', message: `Price feed returned ${res.status}` };
    const j = (await res.json()) as { candles?: RawCandle[] };
    const raw = j.candles ?? [];
    if (raw.length === 0) return { status: 'empty' };

    const candles: Candle[] = [];
    for (const r of raw) {
      const o = Number(r.open);
      const h = Number(r.high);
      const l = Number(r.low);
      const c = Number(r.close);
      if (!Number.isFinite(o) || !Number.isFinite(h) || !Number.isFinite(l) || !Number.isFinite(c)) continue;
      candles.push({ t: r.timestamp, o, h, l, c });
    }
    if (candles.length === 0) return { status: 'empty' };
    candles.sort((a, b) => a.t - b.t);
    return { status: 'ok', candles };
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return { status: 'empty' };
    return { status: 'error', message: e instanceof Error ? e.message : 'Price feed unreachable' };
  }
}

/* ── Symbol resolution ─────────────────────────────────────────────────────
   About a quarter of the tokens CloakPay accepts are hub-side wrappers with no
   independent feed of their own — `sodaETH`, `wS`. Charting the underlying
   lifts coverage from ~74% to ~90% of wired tokens, but a wrapper can depeg,
   so a resolved chart must say whose price it is showing. Callers get the
   provenance back, not just a symbol, and the chart labels it.
   ───────────────────────────────────────────────────────────────────────── */

export type SymbolMatch = {
  /** The oracle symbol to query. */
  symbol: string;
  /** True when the token itself has no feed and this is its underlying's. */
  proxied: boolean;
};

export function resolveSymbol(tokenSymbol: string, available: string[]): SymbolMatch | null {
  if (!tokenSymbol || available.length === 0) return null;

  const byLower = new Map(available.map(s => [s.toLowerCase(), s]));
  const direct = byLower.get(tokenSymbol.toLowerCase());
  if (direct) return { symbol: direct, proxied: false };

  for (const candidate of underlyingCandidates(tokenSymbol)) {
    const hit = byLower.get(candidate.toLowerCase());
    if (hit) return { symbol: hit, proxied: true };
  }
  return null;
}

/** `sodaWETH` → `WETH`, `ETH`. Order matters: least-stripped first. */
function underlyingCandidates(symbol: string): string[] {
  const out: string[] = [];
  let s = symbol;

  if (/^soda/i.test(s)) {
    s = s.slice(4);
    if (s) out.push(s);
  }
  if (/^w/i.test(s) && s.length > 1) out.push(s.slice(1));

  return out;
}
