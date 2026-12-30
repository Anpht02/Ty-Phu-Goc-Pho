import type { Options } from 'express-rate-limit';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openDatabase, type Db } from '../server/db';
import { databaseRateStore } from '../server/rate-store';

let db: Db;

beforeAll(async () => {
  db = await openDatabase('', null);
});

afterAll(() => db.close());

/** Each call stands for a separate server instance sharing one database. */
function instance(windowMs = 60_000) {
  const store = databaseRateStore(db, 'auth');
  store.init!({ windowMs } as Options);
  return store;
}

describe('database rate limit store', () => {
  it('counts hits across instances', async () => {
    expect((await instance().increment('1.1.1.1')).totalHits).toBe(1);
    expect((await instance().increment('1.1.1.1')).totalHits).toBe(2);
    expect((await instance().increment('2.2.2.2')).totalHits).toBe(1);
  });

  it('starts over after the window ends', async () => {
    const store = instance(50);
    await store.increment('3.3.3.3');
    await store.increment('3.3.3.3');
    await new Promise((resolve) => setTimeout(resolve, 80));
    expect((await store.increment('3.3.3.3')).totalHits).toBe(1);
  });

  it('gives a hit back and resets a key', async () => {
    const store = instance();
    await store.increment('4.4.4.4');
    await store.increment('4.4.4.4');
    await store.decrement('4.4.4.4');
    expect((await store.increment('4.4.4.4')).totalHits).toBe(2);
    await store.resetKey('4.4.4.4');
    expect((await store.increment('4.4.4.4')).totalHits).toBe(1);
  });

  it('does not store the client address', async () => {
    await instance().increment('5.5.5.5');
    const rows = await db.query<{ key: string }>('SELECT key FROM rate_limits');
    expect(rows.every((row) => /^[0-9a-f]{64}$/.test(row.key))).toBe(true);
  });
});
