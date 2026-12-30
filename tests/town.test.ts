import { describe, expect, it } from 'vitest';
import { BOARD, PLANT_CELLS, RESORT_CELLS, SIDES, groupCells } from '../shared/board';
import type { Loadout } from '../shared/catalog';
import { newProfile, upgradeHero, upgradePlan } from '../shared/profile';
import { baseRent, botAction, createGame, monopolyWin, step, type GameState, type Rng } from '../shared/town';

const loadout: Loadout = {
  character: 'saigon',
  rank: 'D',
  stars: 1,
  passives: [],
  actives: [],
  jewel: null,
  pet: null,
};

const newGame = () =>
  createGame(
    [
      { name: 'Me', isBot: false, loadout },
      { name: 'Bot', isBot: true, loadout },
    ],
    false,
  );

function seeded(seed: number): Rng {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const own = (state: GameState, cells: number[], owner = 0) => {
  for (const c of cells) state.lots[c] = { owner, level: 1, outageRounds: 0 };
};

describe('board', () => {
  it('has 32 cells, 4 sides of 6 lots, 4 resorts and 2 plants', () => {
    expect(BOARD).toHaveLength(32);
    expect(SIDES.map((s) => s.length)).toEqual([6, 6, 6, 6]);
    expect(RESORT_CELLS).toHaveLength(4);
    expect(PLANT_CELLS).toHaveLength(2);
  });
});

describe('rent', () => {
  it('doubles when the owner holds two lots of a colour', () => {
    const state = newGame();
    own(state, [1]);
    const single = baseRent(state, 1, 3);
    own(state, [2]);
    expect(baseRent(state, 1, 3)).toBe(single * 2);
  });

  it('doubles for each extra resort', () => {
    const state = newGame();
    own(state, RESORT_CELLS.slice(0, 1));
    expect(baseRent(state, RESORT_CELLS[0], 3)).toBe(60);
    own(state, RESORT_CELLS.slice(0, 3));
    expect(baseRent(state, RESORT_CELLS[0], 3)).toBe(240);
  });

  it('uses the die for power plants and applies festival and weather', () => {
    const state = newGame();
    own(state, [PLANT_CELLS[0], 1]);
    expect(baseRent(state, PLANT_CELLS[0], 4)).toBe(80);
    state.festival[0] = 1;
    expect(baseRent(state, 1, 3)).toBe(60);
    state.events = [{ kind: 'weather', group: 'coffee', name: 'x', untilRound: 9 }];
    expect(baseRent(state, 1, 3)).toBe(42);
  });
});

describe('victory', () => {
  it('detects a full side, three colours, and plants plus resorts', () => {
    const side = newGame();
    own(side, SIDES[1]);
    expect(monopolyWin(side, 0)).toContain('1 cạnh');

    const colours = newGame();
    own(colours, [...groupCells('coffee'), ...groupCells('banhmi'), ...groupCells('night')]);
    expect(monopolyWin(colours, 0)).toContain('3 cụm màu');

    const utilities = newGame();
    own(utilities, [...PLANT_CELLS, ...RESORT_CELLS]);
    expect(monopolyWin(utilities, 0)).toContain('nhà máy');
  });
});

describe('turns', () => {
  it('rejects actions that do not fit the phase and does not mutate the input', () => {
    const state = newGame();
    expect(() => step(state, { type: 'buy' }, seeded(1))).toThrow();
    step(state, { type: 'roll' }, seeded(1));
    expect(state.players[0].position).toBe(0);
  });

  it('plays 300 random games to completion with valid money', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const rng = seeded(seed);
      const rich: Loadout = {
        ...loadout,
        rank: 'R',
        stars: 5,
        passives: ['broker', 'luckyAura'],
        actives: (['hotDeal', 'trendWave', 'nightStep', 'amulet', 'vibeSteal'] as const).slice(seed % 4, (seed % 4) + 2),
        pet: 'owl',
        jewel: 'redbook',
      };
      let state = createGame(
        [
          { name: 'Me', isBot: false, loadout: rich },
          { name: 'B1', isBot: true, loadout: rich },
          { name: 'B2', isBot: true, loadout: rich },
        ],
        seed % 2 === 0,
      );
      let guard = 0;
      while (state.phase !== 'over') {
        expect(++guard).toBeLessThan(400);
        state = step(state, botAction(state), rng).state;
        for (const p of state.players) {
          expect(Number.isInteger(p.cash)).toBe(true);
          expect(p.cash).toBeGreaterThanOrEqual(0);
        }
      }
      expect(state.winner).not.toBeNull();
    }
  });
});

describe('hero upgrade', () => {
  it('keeps the star on failure and raises the next chance', () => {
    const profile = newProfile(seeded(3));
    const hero = profile.heroes.saigon;
    hero.stars = 4;
    const before = upgradePlan(hero, false, false)!.chance;
    expect(upgradeHero(profile, 'saigon', false, false, () => 0.99)).toBe(false);
    expect(hero.stars).toBe(4);
    expect(upgradePlan(hero, false, false)!.chance).toBeGreaterThan(before);
  });

  it('breaks through to the next rank from five stars', () => {
    const profile = newProfile(seeded(3));
    profile.heroes.saigon.stars = 5;
    expect(upgradeHero(profile, 'saigon', false, false, () => 0)).toBe(true);
    expect(profile.heroes.saigon).toMatchObject({ rank: 'C', stars: 1, pity: 0 });
  });
});
