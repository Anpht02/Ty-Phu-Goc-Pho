// Board of "Phố Thị": 32 cells on the rim of a 9x9 grid, 4 corners + 7 cells per side.
// Each side holds exactly 6 purchasable lots (streets, resorts, power plants) and 1 event cell,
// which is what the "monopolise one side" win condition counts.
// Money is stored as integers in thousands of VND (1500 = 1.500.000đ).

export type CellType =
  | 'start'
  | 'jail'
  | 'festival'
  | 'metro'
  | 'street'
  | 'resort'
  | 'plant'
  | 'tax'
  | 'chance'
  | 'minigame';

export interface Cell {
  index: number;
  type: CellType;
  name: string;
  icon: string;
  group?: string;
  price?: number;
}

export interface Group {
  id: string;
  name: string;
  color: string;
}

export const GROUPS: Record<string, Group> = {
  coffee: { id: 'coffee', name: 'Hẻm Cà Phê', color: '#8b5a2b' },
  milktea: { id: 'milktea', name: 'Phố Trà Sữa', color: '#e58fb1' },
  banhmi: { id: 'banhmi', name: 'Hẻm Bánh Mì', color: '#e8a33d' },
  snack: { id: 'snack', name: 'Khu Ăn Vặt', color: '#d9534f' },
  night: { id: 'night', name: 'Chợ Đêm', color: '#7b5bd6' },
  walking: { id: 'walking', name: 'Phố Đi Bộ', color: '#2f9e8f' },
  fashion: { id: 'fashion', name: 'Phố Thời Trang', color: '#3f7fd1' },
  center: { id: 'center', name: 'Trung Tâm', color: '#d4af37' },
};

type CellSeed = Omit<Cell, 'index'>;

const street = (group: string, name: string, price: number): CellSeed => ({
  type: 'street',
  group,
  name,
  price,
  icon: '🏠',
});
const resort = (name: string, icon: string): CellSeed => ({ type: 'resort', name, price: 200, icon });
const plant = (name: string): CellSeed => ({ type: 'plant', name, price: 180, icon: '⚡' });
const tax: CellSeed = { type: 'tax', name: 'Thuế Phố', icon: '🧾' };
const chance: CellSeed = { type: 'chance', name: 'Cơ Hội', icon: '❓' };
const minigame: CellSeed = { type: 'minigame', name: 'Đỏ / Đen', icon: '🎲' };

const seeds: CellSeed[] = [
  // Side 1 (bottom)
  { type: 'start', name: 'Xuất Phát', icon: '🏁' },
  street('coffee', 'Cà Phê Vợt', 100),
  street('coffee', 'Cà Phê Muối', 120),
  chance,
  resort('Công Viên Xanh', '🌳'),
  street('milktea', 'Trà Sữa Nướng', 140),
  street('milktea', 'Trân Châu Đường Đen', 150),
  street('milktea', 'Kem Cheese', 160),
  // Side 2 (left)
  { type: 'jail', name: 'Đảo Xa', icon: '🏝️' },
  street('banhmi', 'Bánh Mì Chảo', 180),
  street('banhmi', 'Bánh Mì Que', 200),
  plant('Nhà Máy Điện Đông'),
  tax,
  resort('Bến Du Thuyền', '⛵'),
  street('snack', 'Xiên Bẩn Cổng Trường', 220),
  street('snack', 'Bánh Tráng Trộn', 240),
  // Side 3 (top)
  { type: 'festival', name: 'Lễ Hội', icon: '🎉' },
  street('night', 'Chợ Đêm Hải Sản', 260),
  street('night', 'Chợ Đêm Phụ Kiện', 280),
  minigame,
  resort('Phố Ánh Đèn', '🏮'),
  street('walking', 'Sân Khấu Nhạc', 300),
  street('walking', 'Góc Tranh Đường', 320),
  street('walking', 'Đài Phun Nước', 340),
  // Side 4 (right)
  { type: 'metro', name: 'Bến Metro', icon: '🚇' },
  street('fashion', 'Tiệm Vintage', 360),
  street('fashion', 'Phố Sneaker', 380),
  chance,
  plant('Nhà Máy Điện Tây'),
  resort('Làng Du Lịch', '🏖️'),
  street('center', 'Quảng Trường', 420),
  street('center', 'Tòa Tháp Vàng', 450),
];

export const BOARD: Cell[] = seeds.map((seed, index) => ({ ...seed, index }));
export const BOARD_SIZE = BOARD.length;
export const START_INDEX = 0;
export const JAIL_INDEX = 8;

export const isLot = (cell: Cell): boolean =>
  cell.type === 'street' || cell.type === 'resort' || cell.type === 'plant';

/** The 4 sides of the board, each listing its 6 purchasable lots. */
export const SIDES: number[][] = [0, 1, 2, 3].map((side) =>
  BOARD.slice(side * 8, side * 8 + 8)
    .filter(isLot)
    .map((cell) => cell.index),
);

export const groupCells = (group: string): number[] =>
  BOARD.filter((cell) => cell.group === group).map((cell) => cell.index);

export const RESORT_CELLS = BOARD.filter((c) => c.type === 'resort').map((c) => c.index);
export const PLANT_CELLS = BOARD.filter((c) => c.type === 'plant').map((c) => c.index);

export const formatMoney = (value: number): string => `${Math.round(value).toLocaleString('vi-VN')}k`;
