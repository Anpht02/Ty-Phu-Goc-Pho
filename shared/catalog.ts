// Characters, skills, jewellery, pets and rank rules shared by client and server.

export type CharacterId = 'saigon' | 'night' | 'tea' | 'hunter';
export type PassiveId = 'broker' | 'trendNose' | 'generous' | 'luckyAura' | 'steadyMind';
export type ActiveId = 'hotDeal' | 'trendWave' | 'nightStep' | 'amulet' | 'vibeSteal';
export type JewelId = 'redbook' | 'lockspray' | 'jadering' | 'bloodmoon';
export type PetId = 'corgi' | 'blackcat' | 'fox' | 'owl';
export type Rank = 'D' | 'C' | 'B' | 'A' | 'R';

export interface CharacterInfo {
  id: CharacterId;
  name: string;
  icon: string;
  color: string;
  signature: string;
}

export const CHARACTERS: Record<CharacterId, CharacterInfo> = {
  saigon: { id: 'saigon', name: 'Bé Sài Gòn', icon: '👧', color: '#ff8a5c', signature: 'Lì xì đầu ván: +200k vốn' },
  night: { id: 'night', name: 'Nàng Phố Đêm', icon: '💃', color: '#c56cf0', signature: 'Ánh đèn: +15% tiền thuê thu được' },
  tea: { id: 'tea', name: 'Chú Trà Đá', icon: '🧓', color: '#3dc1d3', signature: 'Quen mặt: giảm 15% tiền thuê phải trả' },
  hunter: { id: 'hunter', name: 'Thợ Săn Ngõ', icon: '🥷', color: '#78e08f', signature: 'Bén hơi: kỹ năng chủ động hồi nhanh hơn 1 lượt' },
};

export const CHARACTER_IDS = Object.keys(CHARACTERS) as CharacterId[];

export interface SkillInfo {
  name: string;
  icon: string;
  describe: (power: number) => string;
}

const pct = (value: number) => `${Math.round(value)}%`;

export const PASSIVES: Record<PassiveId, SkillInfo> = {
  broker: { name: 'Mối Ruột Hẻm', icon: '🤝', describe: (p) => `Giảm ${pct(15 * p)} giá mua đất` },
  trendNose: { name: 'Mũi Thính Trend', icon: '👃', describe: (p) => `+${pct(25 * p)} tiền thuê ô Lễ Hội / Hot Trend` },
  generous: { name: 'Hào Phóng', icon: '💸', describe: (p) => `+${pct(35 * p)} lương qua Xuất Phát` },
  luckyAura: { name: 'Vía Lành', icon: '🍀', describe: (p) => `${pct(20 * p)} được miễn phí vào nhà cấp 1–2` },
  steadyMind: { name: 'Tâm Vững', icon: '🧘', describe: (p) => `Giảm ${pct(30 * p)} sát thương Tinh Thần ở Ngõ Ma` },
};

export interface ActiveInfo extends SkillInfo {
  cooldown: number;
}

export const ACTIVES: Record<ActiveId, ActiveInfo> = {
  hotDeal: { name: 'Chốt Deal Nóng', icon: '🔥', cooldown: 4, describe: (p) => `Lần nâng cấp kế tiếp giảm ${pct(Math.min(80, 50 * p))}` },
  trendWave: { name: 'Tạo Sóng Trend', icon: '🌊', cooldown: 5, describe: () => 'Ép cụm màu bạn mạnh nhất thành Hot Trend 2 vòng' },
  nightStep: { name: 'Bước Nhảy Đêm', icon: '🌙', cooldown: 4, describe: () => 'Sau khi tung, đi thêm +1 / +2 / +3 bước' },
  amulet: { name: 'Bùa Hộ Mệnh', icon: '🧿', cooldown: 5, describe: (p) => `1 vòng: miễn thẻ xấu, giảm ${pct(Math.min(80, 50 * p))} tiền thuê` },
  vibeSteal: { name: 'Hút Vía Đối Thủ', icon: '🧛', cooldown: 6, describe: (p) => `Lấy ${Math.round(150 * p)}k từ mỗi đối thủ` },
};

export const PASSIVE_IDS = Object.keys(PASSIVES) as PassiveId[];
export const ACTIVE_IDS = Object.keys(ACTIVES) as ActiveId[];

export interface ItemInfo {
  name: string;
  icon: string;
  describe: string;
  source: 'mission' | 'ngoma';
}

export const JEWELS: Record<JewelId, ItemInfo> = {
  redbook: { name: 'Sổ Đỏ Mạ Vàng', icon: '📕', describe: 'Hoàn 10% tiền khi nâng lên Landmark', source: 'mission' },
  lockspray: { name: 'Bình Xịt Khóa Cổng', icon: '🧴', describe: '35% chặn Cúp Điện / Phá Nhà', source: 'mission' },
  jadering: { name: 'Nhẫn Ngọc Trừ Tà', icon: '💍', describe: 'Giảm 20% sát thương ma, +15% tiền thuê Phố Thị', source: 'ngoma' },
  bloodmoon: { name: 'Mặt Dây Huyết Nguyệt', icon: '🌘', describe: 'Giảm 10% thuế, +25 Tinh Thần tối đa ở Ngõ Ma', source: 'ngoma' },
};

export const PETS: Record<PetId, ItemInfo> = {
  corgi: { name: 'Chó Corgi Mập', icon: '🐶', describe: '+80k mỗi lần qua Xuất Phát', source: 'mission' },
  blackcat: { name: 'Mèo Đen Phong Thủy', icon: '🐈‍⬛', describe: '+100k khi đối thủ bốc thẻ Cơ Hội xấu', source: 'mission' },
  fox: { name: 'Hồ Ly Đèn Lồng', icon: '🦊', describe: 'Hồi Tinh Thần định kỳ, +10% lương', source: 'ngoma' },
  owl: { name: 'Cú Trắng Bóng Đêm', icon: '🦉', describe: 'Đổ ra số 1 được đi thêm 2 bước', source: 'ngoma' },
};

export const RANKS: Rank[] = ['D', 'C', 'B', 'A', 'R'];
export const RANK_POWER: Record<Rank, number> = { D: 1, C: 1.1, B: 1.2, A: 1.35, R: 1.5 };

/** Skill slots open in order: passive, active, second passive, second active. */
export const RANK_SLOTS: Record<Rank, number> = { D: 1, C: 2, B: 3, A: 4, R: 4 };

export interface Loadout {
  character: CharacterId;
  rank: Rank;
  stars: number;
  passives: PassiveId[];
  actives: ActiveId[];
  jewel: JewelId | null;
  pet: PetId | null;
}

export interface HeroSkills {
  passive: PassiveId;
  passive2: PassiveId;
  active: ActiveId;
  active2: ActiveId;
}

export const skillPower = (rank: Rank, stars: number): number => RANK_POWER[rank] + (stars - 1) * 0.02;

export function unlockedSkills(rank: Rank, skills: HeroSkills): { passives: PassiveId[]; actives: ActiveId[] } {
  const slots = RANK_SLOTS[rank];
  return {
    passives: slots >= 3 ? [skills.passive, skills.passive2] : [skills.passive],
    actives: slots >= 4 ? [skills.active, skills.active2] : slots >= 2 ? [skills.active] : [],
  };
}
