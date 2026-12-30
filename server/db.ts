// PostgreSQL access. Production talks to Neon through `pg`; when DATABASE_URL is empty a local
// embedded Postgres (PGlite) is used so the game can be developed and tested without any account.

import { mkdirSync } from 'node:fs';
import pg from 'pg';

export interface Query {
  <T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
}

export interface Db {
  query: Query;
  transaction<T>(work: (query: Query) => Promise<T>): Promise<T>;
  close(): Promise<void>;
  kind: 'neon' | 'pglite';
}

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
     id SERIAL PRIMARY KEY,
     email TEXT NOT NULL UNIQUE,
     display_name TEXT NOT NULL,
     password_hash TEXT NOT NULL,
     profile JSONB NOT NULL,
     created_at TIMESTAMPTZ NOT NULL DEFAULT now()
   )`,
  // One pending code per (email, purpose). Registration data waits here until the code is confirmed,
  // so unverified addresses never become accounts.
  `CREATE TABLE IF NOT EXISTS email_codes (
     email TEXT NOT NULL,
     purpose TEXT NOT NULL CHECK (purpose IN ('register', 'reset')),
     code_hash TEXT NOT NULL,
     payload JSONB,
     attempts INT NOT NULL DEFAULT 0,
     sent_at TIMESTAMPTZ NOT NULL DEFAULT now(),
     expires_at TIMESTAMPTZ NOT NULL,
     PRIMARY KEY (email, purpose)
   )`,
  `CREATE TABLE IF NOT EXISTS sessions (
     token_hash TEXT PRIMARY KEY,
     user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
     expires_at TIMESTAMPTZ NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS sessions_user_id_idx ON sessions (user_id)`,
  `CREATE TABLE IF NOT EXISTS games (
     user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
     mode TEXT NOT NULL CHECK (mode IN ('town', 'ngoma')),
     state JSONB NOT NULL,
     updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
     PRIMARY KEY (user_id, mode)
   )`,
  `CREATE TABLE IF NOT EXISTS rate_limits (
     key TEXT PRIMARY KEY,
     hits INT NOT NULL,
     reset_at TIMESTAMPTZ NOT NULL
   )`,
];

/** Arbitrary constant that identifies this app's schema lock. */
const SCHEMA_LOCK = 724_113_001;

async function migrate(db: Db) {
  // Serverless cold starts can run this concurrently, and IF NOT EXISTS alone still races.
  await db.transaction(async (query) => {
    await query('SELECT pg_advisory_xact_lock($1)', [SCHEMA_LOCK]);
    for (const statement of SCHEMA) await query(statement);
  });
  return db;
}

function neon(url: string): Db {
  const parsed = new URL(url);
  // TLS is configured explicitly below (certificate verification on), so drop libpq-style flags.
  parsed.searchParams.delete('sslmode');
  parsed.searchParams.delete('channel_binding');
  const local = ['localhost', '127.0.0.1'].includes(parsed.hostname);
  const pool = new pg.Pool({
    connectionString: parsed.toString(),
    ssl: local ? false : { rejectUnauthorized: true },
    max: 10,
  });
  pool.on('error', (error) => console.error('Idle database connection failed:', error.message));

  return {
    kind: 'neon',
    query: async (sql, params) => (await pool.query(sql, params as unknown[])).rows,
    async transaction(work) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await work(async (sql, params) => (await client.query(sql, params as unknown[])).rows);
        await client.query('COMMIT');
        return result;
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    },
    close: () => pool.end(),
  };
}

async function pglite(dataDir: string | null): Promise<Db> {
  const { PGlite } = await import('@electric-sql/pglite');
  if (dataDir) mkdirSync(dataDir, { recursive: true });
  const lite = dataDir ? new PGlite(dataDir) : new PGlite();
  await lite.waitReady;
  return {
    kind: 'pglite',
    query: async <T>(sql: string, params?: unknown[]) => (await lite.query<T>(sql, params as unknown[])).rows,
    transaction: <T>(work: (query: Query) => Promise<T>) =>
      lite.transaction(async (tx) =>
        work(async <R>(sql: string, params?: unknown[]) => (await tx.query<R>(sql, params as unknown[])).rows),
      ) as Promise<T>,
    close: () => lite.close(),
  };
}

export async function openDatabase(url: string, dataDir: string | null): Promise<Db> {
  return migrate(url ? neon(url) : await pglite(dataDir));
}
