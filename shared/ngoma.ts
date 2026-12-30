// "Ngõ Ma" run rules. Walking and ghosts are simulated on the client in real time; the server owns
// the dice, the loot and the rewards so they cannot be forged from the browser.

import type { JewelId, PetId } from './catalog.js';
import { grant, type Profile, type Reward } from './profile.js';

export interface Location {
  name: string;
  description: string;
  fog: number;
  lantern: number;
  ghosts: number;
}

export const LOCATIONS: Location[] = [
  { name: 'Cổng Vào Ngõ Ma', description: 'Cánh cổng gỗ mục, hai lồng đèn đỏ lay lắt.', fog: 0x141a2e, lantern: 0xff5533, ghosts: 1 },
  { name: 'Miếu Cây Đa', description: 'Rễ đa rủ xuống như tóc, khói nhang còn âm ấm.', fog: 0x10261a, lantern: 0x9dff6a, ghosts: 1 },
  { name: 'Nhà Cổ Số 13', description: 'Cửa sổ tầng trên vừa khép lại, dù nhà bỏ hoang đã lâu.', fog: 0x241a14, lantern: 0xffb347, ghosts: 2 },
  { name: 'Giếng Làng Sương', description: 'Tiếng nước nhỏ giọt vọng lên từ đáy giếng cạn.', fog: 0x1c2b33, lantern: 0x7fd4ff, ghosts: 2 },
  { name: 'Chợ Âm Phủ', description: 'Sạp hàng còn bày, người bán thì không có chân.', fog: 0x2b1030, lantern: 0xff4fd8, ghosts: 2 },
  { name: 'Xưởng Nhang Cũ', description: 'Bó nhang phơi đỏ rực, mùi trầm nồng đến ngạt.', fog: 0x2e140c, lantern: 0xff7a29, ghosts: 2 },
  { name: 'Đền Chuông Đen', description: 'Chuông đồng tự rung, mỗi tiếng lạnh sống lưng.', fog: 0x0d0d14, lantern: 0xb8a6ff, ghosts: 3 },
  { name: 'Rạp Hát Bỏ Hoang', description: 'Sân khấu phủ bụi, đâu đó có tiếng vỗ tay.', fog: 0x2a0a12, lantern: 0xff3355, ghosts: 3 },
  { name: 'Bến Đò Mù', description: 'Con đò không người chèo chờ trong màn sương đặc.', fog: 0x0f2430, lantern: 0x66ffe0, ghosts: 3 },
  { name: 'Cổng Thoát', description: 'Ánh bình minh le lói sau cổng.', fog: 0x4a3b2a, lantern: 0xfff0b0, ghosts: 0 },
];

export const EXIT_INDEX = LOCATIONS.length - 1;
/** Minimum real time spent in a location before the die can be rolled; blunts scripted farming. */
export const MIN_SEARCH_MS = 3000;

export type LootKind = 'chest' | 'cage' | 'book';

export interface Loot {
  id: string;
  kind: LootKind;
  taken: boolean;
}

export interface NgomaRun {
  location: number;
  enteredAt: number;
  loot: Loot[];
  sanity: number;
}

type Rng = () => number;

function spawnLoot(rng: Rng, location: number): Loot[] {
  const loot: Loot[] = [];
  const add = (kind: LootKind, chance: number) => {
    if (rng() < chance) loot.push({ id: `${location}-${kind}`, kind, taken: false });
  };
  add('chest', 0.45);
  add('cage', 0.2);
  add('book', 0.06);
  return loot;
}

export const maxSanity = (profile: Profile): number => (profile.jewel === 'bloodmoon' ? 125 : 100);

export function startRun(profile: Profile, now: number, rng: Rng): NgomaRun {
  return { location: 0, enteredAt: now, loot: spawnLoot(rng, 0), sanity: maxSanity(profile) };
}

export function collectLoot(profile: Profile, run: NgomaRun, lootId: string, rng: Rng): Reward | null {
  const loot = run.loot.find((l) => l.id === lootId && !l.taken);
  if (!loot) return null;
  loot.taken = true;

  let reward: Reward;
  if (loot.kind === 'book') {
    reward = { books: 1 };
  } else if (loot.kind === 'chest') {
    const missing = (['jadering', 'bloodmoon'] as JewelId[]).filter((j) => !profile.jewels.includes(j));
    reward = missing.length > 0 && rng() < 0.3 ? { jewel: missing[Math.floor(rng() * missing.length)] } : { exp: 3 };
  } else {
    const missing = (['fox', 'owl'] as PetId[]).filter((p) => !profile.pets.includes(p));
    reward = missing.length > 0 && rng() < 0.4 ? { pet: missing[Math.floor(rng() * missing.length)] } : { cards: 1 };
  }
  grant(profile, reward);
  return reward;
}

export function advanceRun(run: NgomaRun, now: number, rng: Rng): number {
  const dice = 1 + Math.floor(rng() * 6);
  run.location = Math.min(EXIT_INDEX, run.location + dice);
  run.enteredAt = now;
  run.loot = run.location === EXIT_INDEX ? [] : spawnLoot(rng, run.location);
  return dice;
}

export const ESCAPE_REWARD: Reward = { books: 1, stones: 1, exp: 5 };
