import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../server/app';
import { openDatabase, type Db } from '../server/db';

let db: Db;
let base = '';
let close: () => void;
const mail: Record<string, string> = {};

beforeAll(async () => {
  db = await openDatabase('', null);
  const app = createApp(db, async (email, code) => {
    mail[email] = code;
  });
  await new Promise<void>((resolve) => {
    const server = app.listen(0, () => {
      base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
      close = () => server.close();
      resolve();
    });
  });
});

afterAll(async () => {
  close();
  await db.close();
});

let cookie = '';

async function call(path: string, body?: unknown) {
  const response = await fetch(base + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { cookie, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const session = response.headers.get('set-cookie');
  if (session) cookie = session.split(';')[0];
  return { status: response.status, data: (await response.json()) as any };
}

const account = { email: 'player.test@gmail.com', password: 'test-pass-123', displayName: 'Tester' };

describe('accounts', () => {
  it('blocks the game without a session', async () => {
    expect((await call('/me')).status).toBe(401);
  });

  it('rejects addresses outside Gmail and short passwords', async () => {
    expect((await call('/auth/register', { ...account, email: 'a@yahoo.com' })).status).toBe(400);
    expect((await call('/auth/register', { ...account, password: '123' })).status).toBe(400);
  });

  it('creates the account only after the mailed code is confirmed', async () => {
    expect((await call('/auth/register', account)).status).toBe(200);
    expect((await call('/auth/login', account)).status).toBe(401);
    const wrong = mail[account.email] === '000000' ? '111111' : '000000';
    expect((await call('/auth/verify', { email: account.email, code: wrong })).status).toBe(400);
    expect((await call('/auth/verify', { email: account.email, code: mail[account.email] })).status).toBe(200);
    const me = await call('/me');
    expect(me.data.user.email).toBe(account.email);
    expect(me.data.profile.heroes.saigon.rank).toBe('D');
  });

  it('locks a code after five wrong guesses', async () => {
    const email = 'second.test@gmail.com';
    await call('/auth/register', { ...account, email });
    const wrong = mail[email] === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++) await call('/auth/verify', { email, code: wrong });
    expect((await call('/auth/verify', { email, code: mail[email] })).status).toBe(400);
    expect((await call('/auth/register', { ...account, email })).status).toBe(429);
  });

  it('logs out, resets the password by mail and drops old sessions', async () => {
    const old = cookie;
    await call('/auth/logout', {});
    expect((await call('/me')).status).toBe(401);
    cookie = old;
    expect((await call('/me')).status).toBe(401);

    await call('/auth/forgot', { email: account.email });
    const reset = await call('/auth/reset', { email: account.email, code: mail[account.email], password: 'new-pass-456' });
    expect(reset.status).toBe(200);
    expect((await call('/auth/login', account)).status).toBe(401);
    expect((await call('/auth/login', { ...account, password: 'new-pass-456' })).status).toBe(200);
  });
});

describe('game api', () => {
  it('plays a town turn and tracks missions', async () => {
    expect((await call('/town/new', { bots: 2, fairRoom: false })).data.state.players).toHaveLength(3);
    const turn = await call('/town/action', { type: 'roll' });
    expect(turn.status).toBe(200);
    expect(turn.data.events.length).toBeGreaterThan(0);
    expect(turn.data.profile.daily.counts.roll).toBe(1);
    expect((await call('/town')).data.state.turn).toBe(turn.data.state.turn);
    expect((await call('/town/action', { type: 'fly', cell: 99 })).status).toBe(400);
  });

  it('upgrades and equips only what the player owns', async () => {
    const upgrade = await call('/hero/upgrade', { character: 'tea', useCharm: false, useExtraCard: false });
    expect(upgrade.status).toBe(200);
    expect((await call('/hero/equip', { slot: 'pet', item: 'fox' })).status).toBe(400);
    expect((await call('/missions/claim', { id: 'd-escape' })).status).toBe(400);
  });

  it('runs Ngõ Ma with a minimum search time', async () => {
    const entered = await call('/ngoma/enter', {});
    expect(entered.data.run.location).toBe(0);
    expect((await call('/ngoma/roll', { sanity: 100 })).status).toBe(429);
    await db.query(`UPDATE games SET state = jsonb_set(state, '{enteredAt}', '0') WHERE mode = 'ngoma'`);
    const roll = await call('/ngoma/roll', { sanity: 80 });
    expect(roll.status).toBe(200);
    expect(roll.data.run.location).toBe(roll.data.dice);
  });
});
