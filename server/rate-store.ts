// Rate limit counters kept in the database. A serverless host runs several short lived instances,
// so counters held in one process would reset on cold starts and be split between instances.

import { createHash } from 'node:crypto';
import type { Options, Store } from 'express-rate-limit';
import type { Db } from './db.js';

export function databaseRateStore(db: Db, prefix: string): Store {
  let windowMs = 60_000;
  // Keys are client addresses, so only their hash is stored.
  const keyOf = (key: string) => createHash('sha256').update(`${prefix}:${key}`).digest('hex');

  return {
    localKeys: false,
    prefix,
    init(options: Options) {
      windowMs = options.windowMs;
    },
    async increment(key) {
      const rows = await db.query<{ hits: number; reset_at: Date | string }>(
        `INSERT INTO rate_limits (key, hits, reset_at)
         VALUES ($1, 1, now() + ($2 || ' milliseconds')::interval)
         ON CONFLICT (key) DO UPDATE SET
           hits = CASE WHEN rate_limits.reset_at <= now() THEN 1 ELSE rate_limits.hits + 1 END,
           reset_at = CASE WHEN rate_limits.reset_at <= now() THEN EXCLUDED.reset_at ELSE rate_limits.reset_at END
         RETURNING hits, reset_at`,
        [keyOf(key), String(windowMs)],
      );
      const { hits, reset_at } = rows[0]!;
      // A new window is a cheap moment to drop counters nobody will read again.
      if (hits === 1) await db.query('DELETE FROM rate_limits WHERE reset_at <= now()');
      return { totalHits: hits, resetTime: new Date(reset_at) };
    },
    async decrement(key) {
      await db.query('UPDATE rate_limits SET hits = GREATEST(hits - 1, 0) WHERE key = $1', [keyOf(key)]);
    },
    async resetKey(key) {
      await db.query('DELETE FROM rate_limits WHERE key = $1', [keyOf(key)]);
    },
  };
}
