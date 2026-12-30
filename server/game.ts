// Authenticated game API: profile, hero progression, missions, and both game modes.

import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { ACTIVE_IDS, CHARACTERS, CHARACTER_IDS, PASSIVE_IDS, type Loadout } from '../shared/catalog.js';
import {
  ESCAPE_REWARD,
  EXIT_INDEX,
  MIN_SEARCH_MS,
  advanceRun,
  collectLoot,
  startRun,
  type NgomaRun,
} from '../shared/ngoma.js';
import {
  claim,
  grant,
  learnWithBook,
  loadoutOf,
  reroll,
  rollPeriods,
  track,
  upgradeHero,
  type Profile,
} from '../shared/profile.js';
import { createGame, step, type Action, type GameEvent, type GameState } from '../shared/town.js';
import { requireUser } from './auth.js';
import type { Db, Query } from './db.js';
import { HttpError, parse, random } from './http.js';

const character = z.enum(CHARACTER_IDS as [string, ...string[]]).transform((v) => v as (typeof CHARACTER_IDS)[number]);
const passive = z.enum(PASSIVE_IDS as [string, ...string[]]).transform((v) => v as (typeof PASSIVE_IDS)[number]);
const active = z.enum(ACTIVE_IDS as [string, ...string[]]).transform((v) => v as (typeof ACTIVE_IDS)[number]);
const cell = z.number().int().min(0).max(31);

const actionSchema: z.ZodType<Action> = z.discriminatedUnion('type', [
  z.object({ type: z.literal('roll') }),
  z.object({ type: z.literal('adjust'), steps: z.number().int().min(0).max(3) }),
  z.object({ type: z.literal('fly'), cell }),
  z.object({ type: z.literal('buy') }),
  z.object({ type: z.literal('upgrade') }),
  z.object({ type: z.literal('skip') }),
  z.object({ type: z.literal('festival'), cell }),
  z.object({ type: z.literal('minigame'), color: z.enum(['red', 'black']), bet: z.number().int() }),
  z.object({ type: z.literal('skill'), skill: active }),
]);

const BOT_NAMES = ['Cô Ba Tạp Hóa', 'Anh Tư Xe Ôm', 'Dì Bảy Bún Riêu'];

function botLoadout(index: number, playerLoadout: Loadout): Loadout {
  const others = CHARACTER_IDS.filter((c) => c !== playerLoadout.character);
  return {
    character: others[index % others.length],
    rank: playerLoadout.rank,
    stars: playerLoadout.stars,
    passives: [PASSIVE_IDS[Math.floor(random() * PASSIVE_IDS.length)]],
    actives: playerLoadout.rank === 'D' ? [] : [ACTIVE_IDS[Math.floor(random() * ACTIVE_IDS.length)]],
    jewel: null,
    pet: null,
  };
}

/** Counts mission stats from what the human player actually did in this step. */
function trackTown(profile: Profile, before: GameState, after: GameState, events: GameEvent[], now: Date) {
  const me = 0;
  const rolls = events.filter((e) => e.type === 'roll' && e.player === me).length;
  if (rolls) track(profile, 'roll', rolls, now);
  after.lots.forEach((lot, i) => {
    const old = before.lots[i];
    if (lot.owner !== me) return;
    if (old.owner === null) track(profile, 'buy', 1, now);
    else if (old.owner === me && lot.level > old.level) track(profile, 'upgrade', 1, now);
  });
}

export function gameRouter(db: Db): Router {
  const router = Router();
  router.use(requireUser(db));
  router.use(
    rateLimit({
      windowMs: 60_000,
      limit: 240,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      keyGenerator: (req) => `user-${req.user!.id}`,
      message: { error: 'Bạn thao tác quá nhanh' },
    }),
  );

  /** Runs a change to the profile while holding a row lock, so double taps cannot duplicate rewards. */
  function withProfile<T>(userId: number, work: (profile: Profile, query: Query) => Promise<T> | T) {
    return db.transaction(async (query) => {
      const rows = await query<{ profile: Profile }>('SELECT profile FROM users WHERE id = $1 FOR UPDATE', [userId]);
      if (!rows[0]) throw new HttpError(401, 'Vui lòng đăng nhập');
      const profile = rows[0].profile;
      rollPeriods(profile, new Date());
      const result = await work(profile, query);
      await query('UPDATE users SET profile = $2 WHERE id = $1', [userId, JSON.stringify(profile)]);
      return { profile, result };
    });
  }

  async function loadGame<T>(query: Query, userId: number, mode: 'town' | 'ngoma'): Promise<T | null> {
    const rows = await query<{ state: T }>('SELECT state FROM games WHERE user_id = $1 AND mode = $2', [userId, mode]);
    return rows[0]?.state ?? null;
  }

  const saveGame = (query: Query, userId: number, mode: 'town' | 'ngoma', state: unknown) =>
    query(
      `INSERT INTO games (user_id, mode, state) VALUES ($1, $2, $3)
       ON CONFLICT (user_id, mode) DO UPDATE SET state = EXCLUDED.state, updated_at = now()`,
      [userId, mode, JSON.stringify(state)],
    );

  const dropGame = (query: Query, userId: number, mode: 'town' | 'ngoma') =>
    query('DELETE FROM games WHERE user_id = $1 AND mode = $2', [userId, mode]);

  router.get('/me', async (req, res) => {
    const { profile } = await withProfile(req.user!.id, () => null);
    res.json({ user: req.user, profile });
  });

  router.post('/hero/select', async (req, res) => {
    const body = parse(z.object({ character }), req.body);
    const { profile } = await withProfile(req.user!.id, (p) => {
      p.character = body.character;
    });
    res.json({ profile });
  });

  router.post('/hero/reroll', async (req, res) => {
    const body = parse(z.object({ character }), req.body);
    const { profile } = await withProfile(req.user!.id, (p) => reroll(p, body.character, random));
    res.json({ profile });
  });

  router.post('/hero/book', async (req, res) => {
    const body = parse(z.object({ character, passive, active }), req.body);
    const { profile } = await withProfile(req.user!.id, (p) =>
      learnWithBook(p, body.character, body.passive, body.active),
    );
    res.json({ profile });
  });

  router.post('/hero/upgrade', async (req, res) => {
    const body = parse(z.object({ character, useCharm: z.boolean(), useExtraCard: z.boolean() }), req.body);
    const { profile, result } = await withProfile(req.user!.id, (p) =>
      upgradeHero(p, body.character, body.useCharm, body.useExtraCard, random),
    );
    res.json({ profile, success: result });
  });

  router.post('/hero/equip', async (req, res) => {
    const body = parse(z.object({ slot: z.enum(['jewel', 'pet']), item: z.string().nullable() }), req.body);
    const { profile } = await withProfile(req.user!.id, (p) => {
      const owned: string[] = body.slot === 'jewel' ? p.jewels : p.pets;
      if (body.item !== null && !owned.includes(body.item)) throw new HttpError(400, 'Bạn chưa sở hữu vật phẩm này');
      (p as { jewel: string | null; pet: string | null })[body.slot] = body.item;
    });
    res.json({ profile });
  });

  router.post('/missions/claim', async (req, res) => {
    const body = parse(z.object({ id: z.string().max(40) }), req.body);
    const { profile, result } = await withProfile(req.user!.id, (p) => claim(p, body.id, new Date()));
    res.json({ profile, reward: result });
  });

  // ------------------------------------------------------------ Phố Thị

  router.get('/town', async (req, res) => {
    res.json({ state: await loadGame<GameState>(db.query, req.user!.id, 'town') });
  });

  router.post('/town/new', async (req, res) => {
    const body = parse(z.object({ bots: z.number().int().min(1).max(3), fairRoom: z.boolean() }), req.body);
    const { result } = await withProfile(req.user!.id, async (p, query) => {
      const loadout = loadoutOf(p);
      const seats = [{ name: req.user!.displayName, isBot: false, loadout }];
      for (let i = 0; i < body.bots; i++) {
        const bot = botLoadout(i, loadout);
        seats.push({ name: BOT_NAMES[i] ?? CHARACTERS[bot.character].name, isBot: true, loadout: bot });
      }
      const state = createGame(seats, body.fairRoom);
      await saveGame(query, req.user!.id, 'town', state);
      return state;
    });
    res.json({ state: result });
  });

  router.post('/town/action', async (req, res) => {
    const action = parse(actionSchema, req.body);
    const { profile, result } = await withProfile(req.user!.id, async (p, query) => {
      const before = await loadGame<GameState>(query, req.user!.id, 'town');
      if (!before) throw new HttpError(404, 'Chưa có ván đấu nào');
      const { state, events } = step(before, action, random);
      const now = new Date();
      trackTown(p, before, state, events, now);
      if (state.phase === 'over') {
        track(p, 'townGame', 1, now);
        const won = state.winner === 0;
        if (won) {
          track(p, 'townWin', 1, now);
          track(p, 'townWinWeek', 1, now);
        }
        // Finishing always pays something so a loss still moves progression forward.
        grant(p, won ? { exp: 8, cards: 1 } : { exp: 3 });
      }
      await saveGame(query, req.user!.id, 'town', state);
      return { state, events };
    });
    res.json({ ...result, profile });
  });

  router.post('/town/quit', async (req, res) => {
    await dropGame(db.query, req.user!.id, 'town');
    res.json({ ok: true });
  });

  // ------------------------------------------------------------ Ngõ Ma

  router.post('/ngoma/enter', async (req, res) => {
    const { profile, result } = await withProfile(req.user!.id, async (p, query) => {
      let run = await loadGame<NgomaRun>(query, req.user!.id, 'ngoma');
      if (!run) run = startRun(p, Date.now(), random);
      await saveGame(query, req.user!.id, 'ngoma', run);
      return run;
    });
    res.json({ run: result, profile });
  });

  async function requireRun(query: Query, userId: number) {
    const run = await loadGame<NgomaRun>(query, userId, 'ngoma');
    if (!run) throw new HttpError(404, 'Bạn chưa vào Ngõ Ma');
    return run;
  }

  router.post('/ngoma/loot', async (req, res) => {
    const body = parse(z.object({ id: z.string().max(40) }), req.body);
    const { profile, result } = await withProfile(req.user!.id, async (p, query) => {
      const run = await requireRun(query, req.user!.id);
      const reward = collectLoot(p, run, body.id, random);
      await saveGame(query, req.user!.id, 'ngoma', run);
      return reward;
    });
    res.json({ reward: result, profile });
  });

  router.post('/ngoma/roll', async (req, res) => {
    const body = parse(z.object({ sanity: z.number().min(1).max(200) }), req.body);
    const { profile, result } = await withProfile(req.user!.id, async (p, query) => {
      const run = await requireRun(query, req.user!.id);
      const now = Date.now();
      if (now - run.enteredAt < MIN_SEARCH_MS) throw new HttpError(429, 'Xúc xắc còn lạnh, đợi một chút');
      run.sanity = Math.min(run.sanity + 25, Math.round(body.sanity));
      const dice = advanceRun(run, now, random);
      track(p, 'explore', 1, new Date());
      const escaped = run.location === EXIT_INDEX;
      if (escaped) {
        grant(p, ESCAPE_REWARD);
        track(p, 'escape', 1, new Date());
        await dropGame(query, req.user!.id, 'ngoma');
      } else {
        await saveGame(query, req.user!.id, 'ngoma', run);
      }
      return { dice, run, escaped };
    });
    res.json({ ...result, profile, reward: result.escaped ? ESCAPE_REWARD : null });
  });

  // Running out of sanity or giving up ends the run without the escape reward.
  router.post('/ngoma/leave', async (req, res) => {
    await dropGame(db.query, req.user!.id, 'ngoma');
    res.json({ ok: true });
  });

  return router;
}
