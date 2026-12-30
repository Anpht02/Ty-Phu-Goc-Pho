// Player progression: inventory, gacha, star upgrades with pity, and missions.

import {
  ACTIVE_IDS,
  CHARACTER_IDS,
  PASSIVE_IDS,
  RANKS,
  type ActiveId,
  type CharacterId,
  type HeroSkills,
  type JewelId,
  type Loadout,
  type PassiveId,
  type PetId,
  type Rank,
  unlockedSkills,
} from './catalog.js';

export interface Hero extends HeroSkills {
  rank: Rank;
  stars: number;
  pity: number;
}

export interface Inventory {
  stones: number;
  books: number;
  exp: number;
  cards: number;
  charms: number;
}

export interface MissionProgress {
  day: string;
  week: string;
  counts: Record<string, number>;
  claimed: string[];
}

export interface Profile {
  character: CharacterId;
  heroes: Record<CharacterId, Hero>;
  inventory: Inventory;
  jewels: JewelId[];
  pets: PetId[];
  jewel: JewelId | null;
  pet: PetId | null;
  daily: MissionProgress;
  lifetime: Record<string, number>;
  achievements: string[];
}

export class RuleError extends Error {}

type Rng = () => number;
const pick = <T>(rng: Rng, list: T[]): T => list[Math.floor(rng() * list.length)];

const randomSkills = (rng: Rng): HeroSkills => {
  const passive = pick(rng, PASSIVE_IDS);
  const active = pick(rng, ACTIVE_IDS);
  return {
    passive,
    active,
    passive2: pick(rng, PASSIVE_IDS.filter((p) => p !== passive)),
    active2: pick(rng, ACTIVE_IDS.filter((a) => a !== active)),
  };
};

export function newProfile(rng: Rng): Profile {
  const heroes = Object.fromEntries(
    CHARACTER_IDS.map((id) => [id, { rank: 'D', stars: 1, pity: 0, ...randomSkills(rng) }]),
  ) as Record<CharacterId, Hero>;
  return {
    character: 'saigon',
    heroes,
    inventory: { stones: 3, books: 0, exp: 10, cards: 0, charms: 1 },
    jewels: [],
    pets: [],
    jewel: null,
    pet: null,
    daily: { day: '', week: '', counts: {}, claimed: [] },
    lifetime: {},
    achievements: [],
  };
}

export function loadoutOf(profile: Profile): Loadout {
  const hero = profile.heroes[profile.character];
  return {
    character: profile.character,
    rank: hero.rank,
    stars: hero.stars,
    ...unlockedSkills(hero.rank, hero),
    jewel: profile.jewel,
    pet: profile.pet,
  };
}

export function reroll(profile: Profile, character: CharacterId, rng: Rng): void {
  if (profile.inventory.stones < 1) throw new RuleError('Không đủ Đá Đổi Skill 🔮');
  profile.inventory.stones -= 1;
  Object.assign(profile.heroes[character], randomSkills(rng));
}

export function learnWithBook(
  profile: Profile,
  character: CharacterId,
  passive: PassiveId,
  active: ActiveId,
): void {
  if (profile.inventory.books < 1) throw new RuleError('Không đủ Sổ Kỹ Năng 📘');
  profile.inventory.books -= 1;
  const hero = profile.heroes[character];
  // Keep the two slots of each kind distinct.
  if (hero.passive2 === passive) hero.passive2 = hero.passive;
  if (hero.active2 === active) hero.active2 = hero.active;
  hero.passive = passive;
  hero.active = active;
}

export interface UpgradePlan {
  breakthrough: boolean;
  nextRank: Rank;
  nextStars: number;
  exp: number;
  cards: number;
  chance: number;
}

const STAR_EXP: Record<Rank, number> = { D: 1, C: 2, B: 3, A: 5, R: 8 };
const BREAKTHROUGH_CARDS: Record<Rank, number> = { D: 0, C: 1, B: 2, A: 3, R: 0 };
const STAR_CHANCE = [0.9, 0.7, 0.5, 0.3];
const BREAKTHROUGH_CHANCE = 0.4;
export const PITY_STEP = 0.08;
export const CHARM_BONUS = 0.15;
export const EXTRA_CARD_BONUS = 0.1;

export function upgradePlan(hero: Hero, useCharm: boolean, useExtraCard: boolean): UpgradePlan | null {
  const breakthrough = hero.stars === 5;
  if (breakthrough && hero.rank === 'R') return null;
  const base = breakthrough ? BREAKTHROUGH_CHANCE : STAR_CHANCE[hero.stars - 1];
  const chance = base + hero.pity * PITY_STEP + (useCharm ? CHARM_BONUS : 0) + (useExtraCard ? EXTRA_CARD_BONUS : 0);
  return {
    breakthrough,
    nextRank: breakthrough ? RANKS[RANKS.indexOf(hero.rank) + 1] : hero.rank,
    nextStars: breakthrough ? 1 : hero.stars + 1,
    exp: breakthrough ? STAR_EXP[hero.rank] * 3 : STAR_EXP[hero.rank],
    cards: (breakthrough ? BREAKTHROUGH_CARDS[hero.rank] : 0) + (useExtraCard ? 1 : 0),
    chance: Math.min(1, chance),
  };
}

/** A failed attempt consumes materials but never drops a star; pity raises the next chance. */
export function upgradeHero(
  profile: Profile,
  character: CharacterId,
  useCharm: boolean,
  useExtraCard: boolean,
  rng: Rng,
): boolean {
  const hero = profile.heroes[character];
  const plan = upgradePlan(hero, useCharm, useExtraCard);
  if (!plan) throw new RuleError('Nhân vật đã đạt tối đa');
  const inv = profile.inventory;
  if (inv.exp < plan.exp) throw new RuleError(`Cần ${plan.exp} Thẻ EXP`);
  if (inv.cards < plan.cards) throw new RuleError(`Cần ${plan.cards} Thẻ Nhân Vật (phôi)`);
  if (useCharm && inv.charms < 1) throw new RuleError('Không còn Bùa Bảo Vệ');

  inv.exp -= plan.exp;
  inv.cards -= plan.cards;
  if (useCharm) inv.charms -= 1;

  if (rng() < plan.chance) {
    hero.rank = plan.nextRank;
    hero.stars = plan.nextStars;
    hero.pity = 0;
    return true;
  }
  hero.pity += 1;
  return false;
}

// ---------------------------------------------------------------- missions

export type Reward = Partial<Inventory> & { jewel?: JewelId; pet?: PetId };

export interface Mission {
  id: string;
  title: string;
  stat: string;
  goal: number;
  scope: 'day' | 'week' | 'once';
  reward: Reward;
}

export const MISSIONS: Mission[] = [
  { id: 'd-roll', title: 'Tung xúc xắc 15 lần', stat: 'roll', goal: 15, scope: 'day', reward: { exp: 3 } },
  { id: 'd-buy', title: 'Mua 4 lô đất', stat: 'buy', goal: 4, scope: 'day', reward: { exp: 3, stones: 1 } },
  { id: 'd-upgrade', title: 'Nâng cấp đất 2 lần', stat: 'upgrade', goal: 2, scope: 'day', reward: { exp: 4 } },
  { id: 'd-town', title: 'Chơi xong 1 ván Phố Thị', stat: 'townGame', goal: 1, scope: 'day', reward: { exp: 5, cards: 1 } },
  { id: 'd-explore', title: 'Khám phá 4 địa điểm Ngõ Ma', stat: 'explore', goal: 4, scope: 'day', reward: { exp: 4, charms: 1 } },
  { id: 'd-escape', title: 'Thoát khỏi Ngõ Ma 1 lần', stat: 'escape', goal: 1, scope: 'day', reward: { exp: 6, cards: 1 } },
  { id: 'w-win', title: 'Thắng 3 ván Phố Thị trong tuần', stat: 'townWinWeek', goal: 3, scope: 'week', reward: { books: 1, cards: 3 } },
  { id: 'a-win', title: 'Thắng ván Phố Thị đầu tiên', stat: 'townWin', goal: 1, scope: 'once', reward: { pet: 'corgi' } },
  { id: 'a-buy', title: 'Mua tổng cộng 20 lô đất', stat: 'buy', goal: 20, scope: 'once', reward: { jewel: 'redbook' } },
  { id: 'a-upgrade', title: 'Nâng cấp tổng cộng 10 lần', stat: 'upgrade', goal: 10, scope: 'once', reward: { jewel: 'lockspray' } },
  { id: 'a-roll', title: 'Tung xúc xắc tổng cộng 100 lần', stat: 'roll', goal: 100, scope: 'once', reward: { pet: 'blackcat' } },
  { id: 'a-escape', title: 'Thoát Ngõ Ma 3 lần', stat: 'escape', goal: 3, scope: 'once', reward: { books: 2 } },
];

/** Day and ISO week keys in Vietnam time (UTC+7, no daylight saving). */
export function periodKeys(now: Date): { day: string; week: string } {
  const local = new Date(now.getTime() + 7 * 3600_000);
  const day = local.toISOString().slice(0, 10);
  const monday = new Date(local);
  monday.setUTCDate(local.getUTCDate() - ((local.getUTCDay() + 6) % 7));
  return { day, week: monday.toISOString().slice(0, 10) };
}

export function rollPeriods(profile: Profile, now: Date): void {
  const { day, week } = periodKeys(now);
  const progress = profile.daily;
  const scopeOf = (id: string) => MISSIONS.find((m) => m.id === id)?.scope;
  if (progress.week !== week) {
    progress.week = week;
    delete progress.counts.townWinWeek;
    progress.claimed = progress.claimed.filter((id) => scopeOf(id) !== 'week');
  }
  if (progress.day !== day) {
    progress.day = day;
    progress.counts = progress.counts.townWinWeek ? { townWinWeek: progress.counts.townWinWeek } : {};
    progress.claimed = progress.claimed.filter((id) => scopeOf(id) !== 'day');
  }
}

export function track(profile: Profile, stat: string, amount: number, now: Date): void {
  rollPeriods(profile, now);
  profile.daily.counts[stat] = (profile.daily.counts[stat] ?? 0) + amount;
  profile.lifetime[stat] = (profile.lifetime[stat] ?? 0) + amount;
}

export const missionProgress = (profile: Profile, mission: Mission): number =>
  Math.min(
    mission.goal,
    (mission.scope === 'once' ? profile.lifetime : profile.daily.counts)[mission.stat] ?? 0,
  );

export const isClaimed = (profile: Profile, mission: Mission): boolean =>
  (mission.scope === 'once' ? profile.achievements : profile.daily.claimed).includes(mission.id);

export function grant(profile: Profile, reward: Reward): void {
  const { jewel, pet, ...materials } = reward;
  for (const [key, value] of Object.entries(materials)) {
    profile.inventory[key as keyof Inventory] += value as number;
  }
  if (jewel && !profile.jewels.includes(jewel)) profile.jewels.push(jewel);
  if (pet && !profile.pets.includes(pet)) profile.pets.push(pet);
}

export function claim(profile: Profile, missionId: string, now: Date): Reward {
  rollPeriods(profile, now);
  const mission = MISSIONS.find((m) => m.id === missionId);
  if (!mission) throw new RuleError('Nhiệm vụ không tồn tại');
  if (isClaimed(profile, mission)) throw new RuleError('Bạn đã nhận thưởng này');
  if (missionProgress(profile, mission) < mission.goal) throw new RuleError('Nhiệm vụ chưa hoàn thành');
  (mission.scope === 'once' ? profile.achievements : profile.daily.claimed).push(mission.id);
  grant(profile, mission.reward);
  return mission.reward;
}
