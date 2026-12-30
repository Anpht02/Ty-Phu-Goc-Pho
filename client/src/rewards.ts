import { JEWELS, PETS } from '../../shared/catalog';
import type { Reward } from '../../shared/profile';

const MATERIALS: Record<string, string> = {
  stones: '🔮 Đá Skill',
  books: '📘 Sổ Kỹ Năng',
  exp: '🎴 EXP',
  cards: '🃏 Phôi',
  charms: '🛡️ Bùa',
};

export const describeReward = ({ jewel, pet, ...materials }: Reward): string =>
  [
    ...Object.entries(materials).map(([key, value]) => `+${value} ${MATERIALS[key]}`),
    jewel && `${JEWELS[jewel].icon} ${JEWELS[jewel].name}`,
    pet && `${PETS[pet].icon} ${PETS[pet].name}`,
  ]
    .filter(Boolean)
    .join(' · ');
