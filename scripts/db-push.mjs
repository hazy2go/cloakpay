/**
 * Applies lib/schema.sql to the database in DATABASE_URL.
 *
 * The schema is idempotent (CREATE TABLE/INDEX IF NOT EXISTS), so re-running is
 * safe. Run with: pnpm db:push
 *
 * Node scripts don't auto-load .env.local the way Next.js does, so this reads it
 * directly rather than making you remember to source it.
 */

import { readFileSync } from 'node:fs';
import { neon } from '@neondatabase/serverless';

function loadEnvLocal() {
  if (process.env.DATABASE_URL) return;
  try {
    for (const line of readFileSync('.env.local', 'utf8').split('\n')) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/i);
      if (!m) continue;
      const value = m[2].trim().replace(/^["']|["']$/g, '');
      if (!process.env[m[1]]) process.env[m[1]] = value;
    }
  } catch {
    // No .env.local — fall through to the check below.
  }
}

loadEnvLocal();

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is not set. Run `vercel env pull` first.');
  process.exit(1);
}

const sql = neon(process.env.DATABASE_URL);
const schema = readFileSync(new URL('../lib/schema.sql', import.meta.url), 'utf8');

// Strip comments *before* splitting: prose like "Idempotent; safe to re-run"
// contains semicolons and would otherwise be cut into bogus statements.
// The HTTP driver takes one statement per call.
const statements = schema
  .replace(/--.*$/gm, '')
  .split(';')
  .map(s => s.trim())
  .filter(Boolean);

for (const statement of statements) {
  await sql.query(statement);
  console.log('✓', statement.split('\n')[0].slice(0, 72));
}

console.log(`\nSchema applied (${statements.length} statements).`);
