/**
 * Per-IP rate limiting.
 *
 * Backed by Postgres so the limit is shared across every serverless instance. The
 * previous in-process token bucket was per-lambda — trivially bypassed by spreading
 * requests across instances — and its `Map` was never evicted, so it leaked a bucket
 * per IP for the life of the process.
 *
 * Fixed window rather than a sliding one: a single UPSERT does the whole job, which
 * keeps this to one round trip on a path that runs before every write.
 *
 * Local development without a database falls back to that in-process bucket, now
 * with eviction. Fine for one dev machine; never runs in production.
 */

import { sql, hasDatabase } from './db';

const LIMIT = 10;
const WINDOW_SECONDS = 60;

export async function rateLimit(
  rawKey: string,
  limit: number = LIMIT,
): Promise<{ ok: boolean; remaining: number }> {
  // The Neon database is shared with SodaxPay; keep our buckets apart from its.
  const key = `cloakpay:${rawKey}`;
  if (!hasDatabase) return localLimit(key, limit);

  try {
    // to_timestamp(floor(...)) buckets every request in the same window onto one row.
    const rows = (await sql()`
      INSERT INTO rate_limits (key, window_start, count)
      VALUES (
        ${key},
        to_timestamp(floor(extract(epoch FROM now()) / ${WINDOW_SECONDS}) * ${WINDOW_SECONDS}),
        1
      )
      ON CONFLICT (key, window_start)
      DO UPDATE SET count = rate_limits.count + 1
      RETURNING count
    `) as { count: number }[];

    const count = Number(rows[0]?.count ?? 1);
    return { ok: count <= limit, remaining: Math.max(0, limit - count) };
  } catch (e) {
    // Never let the limiter take the endpoint down with it.
    console.error('[rateLimit] database error, allowing request', e);
    return { ok: true, remaining: 0 };
  }
}

/** Deletes windows that have already elapsed. Safe to call from a cron. */
export async function sweepRateLimits(): Promise<void> {
  if (!hasDatabase) return;
  await sql()`
    DELETE FROM rate_limits
     WHERE window_start < now() - make_interval(secs => ${WINDOW_SECONDS * 2})
  `;
}

// --- local dev fallback -----------------------------------------------------

type Bucket = { tokens: number; updatedAt: number };
const buckets = new Map<string, Bucket>();
/** Drop buckets idle long enough to have fully refilled anyway. */
const IDLE_EVICT_SEC = WINDOW_SECONDS;

function localLimit(key: string, limit: number): { ok: boolean; remaining: number } {
  const now = Date.now() / 1000;
  const REFILL_PER_SEC = limit / WINDOW_SECONDS;

  for (const [k, b] of buckets) {
    if (now - b.updatedAt > IDLE_EVICT_SEC) buckets.delete(k);
  }

  const bucket = buckets.get(key) ?? { tokens: limit, updatedAt: now };
  const tokens = Math.min(limit, bucket.tokens + (now - bucket.updatedAt) * REFILL_PER_SEC);
  if (tokens < 1) {
    buckets.set(key, { tokens, updatedAt: now });
    return { ok: false, remaining: 0 };
  }
  buckets.set(key, { tokens: tokens - 1, updatedAt: now });
  return { ok: true, remaining: Math.floor(tokens - 1) };
}

export function clientIp(req: Request): string {
  const xff = req.headers.get('x-forwarded-for');
  if (xff) return xff.split(',')[0].trim();
  return req.headers.get('x-real-ip') ?? 'unknown';
}
