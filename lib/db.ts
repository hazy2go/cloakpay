/**
 * Neon Postgres connection.
 *
 * Initialised lazily: `neon()` throws when DATABASE_URL is unset, and Next.js
 * evaluates top-level module code during `next build`, so creating the client at
 * module scope would fail the build on any machine without the deployment's env.
 * A plain function, not a Proxy — Proxy wrappers break libraries that introspect
 * the client object.
 */

import { neon, type NeonQueryFunction } from '@neondatabase/serverless';

export const hasDatabase = Boolean(process.env.DATABASE_URL);

let _sql: NeonQueryFunction<false, false> | null = null;

export function sql(): NeonQueryFunction<false, false> {
  if (!_sql) _sql = neon(process.env.DATABASE_URL!);
  return _sql;
}

/**
 * Checked per call rather than at module load, for the same build-time reason.
 * A missing database in production is a hard error: the whole point of this
 * rewrite is that payment links must not silently disappear.
 */
export function assertDatabaseConfigured(): void {
  if (hasDatabase) return;
  if (process.env.VERCEL || process.env.NODE_ENV === 'production') {
    throw new Error(
      'DATABASE_URL is not set. Provision storage with `vercel integration add neon` ' +
        'and run `vercel env pull`.',
    );
  }
}
