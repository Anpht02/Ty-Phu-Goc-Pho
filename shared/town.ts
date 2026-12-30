// Rules engine of "Phố Thị". Pure game logic: no I/O, randomness is injected so tests are deterministic.
// The server is the only authority; the client just sends actions and animates the returned events.

import {
  BOARD,
  BOARD_SIZE,
  GROUPS,
  JAIL_INDEX,
  PLANT_CELLS,
  RESORT_CELLS,
  SIDES,
  formatMoney,
  groupCells,
  isLot,
} from './board.js';
import {
  ACTIVES,
  CHARACTERS,
  JEWELS,
  PASSIVES,
  skillPower,
  type ActiveId,
  type Loadout,
  type PassiveId,
} from './catalog.js';

export const MAX_ROUNDS = 24;
export const START_CASH = 2000;
export const SALARY = 300;
export const MAX_LEVEL = 4;
export const EVENT_EVERY = 4;
export const EVENT_DURATION = 2;

export type Rng = () => number;

export interface Player {
  id: number;
  name: string;
  isBot: boolean;
  loadout: Loadout;
  cash: number;
  position: number;
  bankrupt: boolean;
  jailTurns: number;
  islandTickets: number;
  metroReady: boolean;
  freePass: number;
  halfOff: number;
  hotDealReady: boolean;
  shieldTurns: number;
  nightStepArmed: boolean;
  cooldowns: Partial<Record<ActiveId, number>>;
}

export interface Lot {
  owner: number | null;
  level: number;
  outageRounds: number;
}

export interface CityEvent {
  kind: 'trend' | 'weather';
  group: string;
  name: string;
  untilRound: number;
}

export type Phase = 'roll' | 'adjust' | 'metro' | 'buy' | 'upgrade' | 'festival' | 'minigame' | 'over';

export interface GameState {
  players: Player[];
  lots: Lot[];
  festival: Record<number, number>;
  turn: number;
  round: number;
  phase: Phase;
  dice: number;
  events: CityEvent[];
  winner: number | null;
  winReason: string;
  fairRoom: boolean;
}

export type Action =
  | { type: 'roll' }
  | { type: 'adjust'; steps: number }
  | { type: 'fly'; cell: number }
  | { type: 'buy' }
  | { type: 'upgrade' }
  | { type: 'skip' }
  | { type: 'festival'; cell: number }
  | { type: 'minigame'; color: 'red' | 'black'; bet: number }
  | { type: 'skill'; skill: ActiveId };

export type GameEvent =
  | { type: 'roll'; player: number; dice: number }
  | { type: 'move'; player: number; from: number; to: number; fly: boolean }
  | { type: 'cash'; player: number; amount: number }
  | { type: 'log'; text: string; tone?: 'good' | 'bad' | 'info' }
  /** Ownership snapshot after each turn, so the client can replay bot turns in order. */
  | { type: 'board'; lots: Lot[] };

export class GameError extends Error {}

const TRENDS = ['Sốt Cà Phê Muối', 'Trend Trà Sữa Nướng', 'Đêm Nhạc Phố Đi Bộ', 'Review Triệu View', 'Food Tour Gây Bão'];
const WEATHER = ['Mưa Ngập Hẻm', 'Nắng Nóng Đỉnh Điểm', 'Triều Cường', 'Cúp Nước Cả Phố'];
export const MINIGAME_BETS = [100, 200, 300];

interface Ctx {
  state: GameState;
  rng: Rng;
  log: GameEvent[];
}

const pick = <T>(rng: Rng, list: T[]): T => list[Math.floor(rng() * list.length)];
const rollDie = (rng: Rng) => 1 + Math.floor(rng() * 6);

const say = (ctx: Ctx, text: string, tone: 'good' | 'bad' | 'info' = 'info') =>
  ctx.log.push({ type: 'log', text, tone });

export const powerOf = (p: Player) => skillPower(p.loadout.rank, p.loadout.stars);
const hasPassive = (p: Player, id: PassiveId) => p.loadout.passives.includes(id);
const hasSignature = (p: Player, character: Loadout['character']) =>
  p.loadout.rank === 'R' && p.loadout.character === character;

export function createGame(seats: { name: string; isBot: boolean; loadout: Loadout }[], fairRoom: boolean): GameState {
  const players: Player[] = seats.map((seat, id) => {
    const loadout: Loadout = fairRoom ? { ...seat.loadout, rank: 'B', stars: 1 } : seat.loadout;
    const player: Player = {
      id,
      name: seat.name,
      isBot: seat.isBot,
      loadout,
      cash: START_CASH,
      position: 0,
      bankrupt: false,
      jailTurns: 0,
      islandTickets: 0,
      metroReady: false,
      freePass: 0,
      halfOff: 0,
      hotDealReady: false,
      shieldTurns: 0,
      nightStepArmed: false,
      cooldowns: {},
    };
    if (hasSignature(player, 'saigon')) player.cash += 200;
    return player;
  });
  return {
    players,
    lots: BOARD.map(() => ({ owner: null, level: 0, outageRounds: 0 })),
    festival: {},
    turn: 0,
    round: 1,
    phase: 'roll',
    dice: 0,
    events: [],
    winner: null,
    winReason: '',
    fairRoom,
  };
}

// ---------------------------------------------------------------- prices

const activeEvent = (state: GameState, group: string | undefined, kind: CityEvent['kind']) =>
  state.events.some((e) => e.group === group && e.kind === kind);

export function buyPrice(state: GameState, player: Player, cell: number): number {
  let price = BOARD[cell].price ?? 0;
  if (hasPassive(player, 'broker')) price *= 1 - 0.15 * powerOf(player);
  return Math.round(price);
}

export function upgradeCost(state: GameState, player: Player, cell: number): number {
  const base = BOARD[cell].price ?? 0;
  const nextLevel = state.lots[cell].level + 1;
  let cost = base * (nextLevel === MAX_LEVEL ? 1.2 : 0.6);
  if (activeEvent(state, BOARD[cell].group, 'trend')) cost *= 0.8;
  if (player.hotDealReady) cost *= 1 - Math.min(0.8, 0.5 * powerOf(player));
  else if (player.halfOff > 0) cost *= 0.5;
  return Math.round(cost);
}

const LEVEL_RENT = [0, 0.3, 0.8, 1.5, 2.5];

/** Rent before the visitor's own discounts. Power plants depend on the visitor's die. */
export function baseRent(state: GameState, cell: number, dice: number): number {
  const lot = state.lots[cell];
  const info = BOARD[cell];
  if (lot.owner === null || lot.outageRounds > 0) return 0;
  const owner = state.players[lot.owner];
  let rent = 0;

  if (info.type === 'street') {
    rent = (info.price ?? 0) * LEVEL_RENT[lot.level];
    const owned = groupCells(info.group!).filter((i) => state.lots[i].owner === lot.owner).length;
    if (owned >= 2) rent *= 2;
    if (activeEvent(state, info.group, 'trend')) rent *= 2;
    if (activeEvent(state, info.group, 'weather')) rent *= 0.7;
  } else if (info.type === 'resort') {
    const owned = RESORT_CELLS.filter((i) => state.lots[i].owner === lot.owner).length;
    rent = 60 * 2 ** (owned - 1);
  } else if (info.type === 'plant') {
    const owned = PLANT_CELLS.filter((i) => state.lots[i].owner === lot.owner).length;
    rent = dice * (owned === 2 ? 50 : 20);
  }

  const festive = state.festival[lot.owner] === cell;
  if (festive) rent *= 2;
  if (hasPassive(owner, 'trendNose') && (festive || activeEvent(state, info.group, 'trend'))) {
    rent *= 1 + 0.25 * powerOf(owner);
  }
  if (owner.loadout.jewel === 'jadering') rent *= 1.15;
  if (hasSignature(owner, 'night')) rent *= 1.15;
  return Math.round(rent);
}

export function netWorth(state: GameState, playerId: number): number {
  return state.lots.reduce((sum, lot, i) => {
    if (lot.owner !== playerId) return sum;
    const price = BOARD[i].price ?? 0;
    const upgrades = BOARD[i].type === 'street' ? Math.max(0, lot.level - 1) * price * 0.6 : 0;
    return sum + price + upgrades;
  }, state.players[playerId].cash);
}

// ---------------------------------------------------------------- money

function gain(ctx: Ctx, player: Player, amount: number) {
  if (amount <= 0) return;
  player.cash += amount;
  ctx.log.push({ type: 'cash', player: player.id, amount });
}

function releaseLot(state: GameState, cell: number) {
  const lot = state.lots[cell];
  if (lot.owner !== null && state.festival[lot.owner] === cell) delete state.festival[lot.owner];
  state.lots[cell] = { owner: null, level: 0, outageRounds: 0 };
}

/**
 * Charges a player. Lots are sold back to the bank at half value (cheapest first) when cash runs out;
 * a player who still cannot pay is bankrupt and the receiver gets whatever was raised.
 */
function pay(ctx: Ctx, payer: Player, amount: number, receiver: Player | null) {
  const { state } = ctx;
  if (amount <= 0) return;
  const owned = state.lots
    .map((lot, cell) => ({ lot, cell }))
    .filter(({ lot }) => lot.owner === payer.id)
    .sort((a, b) => (BOARD[a.cell].price! * a.lot.level) - (BOARD[b.cell].price! * b.lot.level));

  while (payer.cash < amount && owned.length > 0) {
    const { cell, lot } = owned.shift()!;
    const price = BOARD[cell].price!;
    const value = price + (BOARD[cell].type === 'street' ? Math.max(0, lot.level - 1) * price * 0.6 : 0);
    const refund = Math.round(value / 2);
    releaseLot(state, cell);
    say(ctx, `${payer.name} phải bán ${BOARD[cell].name} (+${formatMoney(refund)})`, 'bad');
    gain(ctx, payer, refund);
  }

  const paid = Math.min(payer.cash, amount);
  payer.cash -= paid;
  ctx.log.push({ type: 'cash', player: payer.id, amount: -paid });
  if (receiver) gain(ctx, receiver, paid);

  if (paid < amount) {
    payer.bankrupt = true;
    say(ctx, `💥 ${payer.name} phá sản!`, 'bad');
    state.lots.forEach((lot, cell) => lot.owner === payer.id && releaseLot(state, cell));
    checkBankruptcyWin(ctx);
  }
}

// ---------------------------------------------------------------- victory

function finish(ctx: Ctx, winner: number, reason: string) {
  if (ctx.state.phase === 'over') return;
  ctx.state.phase = 'over';
  ctx.state.winner = winner;
  ctx.state.winReason = reason;
  say(ctx, `🏆 ${ctx.state.players[winner].name} thắng: ${reason}`, 'good');
}

function checkBankruptcyWin(ctx: Ctx) {
  const alive = ctx.state.players.filter((p) => !p.bankrupt);
  if (alive.length === 1) return finish(ctx, alive[0].id, 'Đối thủ đã phá sản hết');
  const humans = ctx.state.players.filter((p) => !p.isBot);
  if (humans.every((p) => p.bankrupt)) {
    const best = alive.sort((a, b) => netWorth(ctx.state, b.id) - netWorth(ctx.state, a.id))[0];
    finish(ctx, best.id, 'Bạn đã phá sản');
  }
}

export function monopolyWin(state: GameState, playerId: number): string | null {
  const owns = (cell: number) => state.lots[cell].owner === playerId;
  if (SIDES.some((side) => side.every(owns))) return 'Độc chiếm trọn 1 cạnh phố';
  const fullGroups = Object.keys(GROUPS).filter((g) => groupCells(g).every(owns)).length;
  if (fullGroups >= 3) return 'Sở hữu 3 cụm màu';
  if (PLANT_CELLS.every(owns) && RESORT_CELLS.every(owns)) return 'Nắm cả 2 nhà máy điện và 4 khu du lịch';
  return null;
}

function checkMonopoly(ctx: Ctx, player: Player) {
  const reason = monopolyWin(ctx.state, player.id);
  if (reason) finish(ctx, player.id, reason);
}

function finishByWealth(ctx: Ctx) {
  const best = ctx.state.players
    .filter((p) => !p.bankrupt)
    .sort((a, b) => netWorth(ctx.state, b.id) - netWorth(ctx.state, a.id))[0];
  finish(ctx, best.id, `Tài sản cao nhất sau ${MAX_ROUNDS} vòng (${formatMoney(netWorth(ctx.state, best.id))})`);
}

// ---------------------------------------------------------------- movement and cells

function salaryFor(player: Player): number {
  let salary = SALARY;
  if (hasPassive(player, 'generous')) salary *= 1 + 0.35 * powerOf(player);
  if (player.loadout.pet === 'fox') salary *= 1.1;
  if (player.loadout.pet === 'corgi') salary += 80;
  return Math.round(salary);
}

function moveTo(ctx: Ctx, player: Player, target: number, fly: boolean) {
  const from = player.position;
  ctx.log.push({ type: 'move', player: player.id, from, to: target, fly });
  player.position = target;
  if (target < from || target === 0) {
    say(ctx, `${player.name} qua Xuất Phát, nhận lương`, 'good');
    gain(ctx, player, salaryFor(player));
  }
}

function sendToIsland(ctx: Ctx, player: Player) {
  ctx.log.push({ type: 'move', player: player.id, from: player.position, to: JAIL_INDEX, fly: true });
  player.position = JAIL_INDEX;
  if (player.islandTickets > 0) {
    player.islandTickets -= 1;
    say(ctx, `${player.name} dùng Vé Thoát Đảo, không bị kẹt`, 'good');
  } else {
    player.jailTurns = 2;
    say(ctx, `${player.name} kẹt ở Đảo Xa 2 lượt`, 'bad');
  }
}

/** True when a harmful card is stopped by the amulet or the lock spray. */
function blocked(ctx: Ctx, target: Player, canSpray: boolean): boolean {
  if (target.shieldTurns > 0) {
    say(ctx, `🧿 Bùa Hộ Mệnh của ${target.name} chặn đòn`, 'info');
    return true;
  }
  if (canSpray && target.loadout.jewel === 'lockspray' && ctx.rng() < 0.35) {
    say(ctx, `${JEWELS.lockspray.icon} ${target.name} xịt khóa cổng, chặn đòn`, 'info');
    return true;
  }
  return false;
}

function drawChance(ctx: Ctx, player: Player) {
  const { state, rng } = ctx;
  const rivals = state.players.filter((p) => p.id !== player.id && !p.bankrupt);
  const lotsOf = (id: number) =>
    state.lots.map((lot, cell) => ({ lot, cell })).filter(({ lot }) => lot.owner === id);
  const bad = () => {
    for (const rival of rivals) {
      if (rival.loadout.pet === 'blackcat') {
        say(ctx, `🐈‍⬛ Mèo Đen của ${rival.name} mang lộc về`, 'good');
        gain(ctx, rival, 100);
      }
    }
  };

  const cards = ['free', 'half', 'bonus', 'ticket', 'start', 'fine', 'outage', 'swap', 'demolish', 'island'];
  switch (pick(rng, cards)) {
    case 'free':
      player.freePass += 1;
      say(ctx, `🎁 ${player.name} nhận thẻ Miễn Phí lần thuê kế tiếp`, 'good');
      break;
    case 'half':
      player.halfOff += 1;
      say(ctx, `🏷️ ${player.name} nhận thẻ Giảm 50% lần trả tiền kế tiếp`, 'good');
      break;
    case 'bonus':
      say(ctx, `💰 ${player.name} trúng số hẻm`, 'good');
      gain(ctx, player, 200);
      break;
    case 'ticket':
      player.islandTickets += 1;
      say(ctx, `🎫 ${player.name} nhận Vé Thoát Đảo`, 'good');
      break;
    case 'start':
      say(ctx, `🚕 ${player.name} được chở thẳng về Xuất Phát`, 'good');
      moveTo(ctx, player, 0, true);
      break;
    case 'fine':
      say(ctx, `👮 ${player.name} bị phạt đỗ xe lấn chiếm`, 'bad');
      bad();
      if (!blocked(ctx, player, false)) pay(ctx, player, 150, null);
      break;
    case 'outage': {
      bad();
      // Power outage hits the drawer's lot when they own any, otherwise nothing happens.
      const mine = lotsOf(player.id);
      if (mine.length === 0) say(ctx, `🔌 Cúp điện cả phố, ${player.name} không có gì để mất`);
      else if (!blocked(ctx, player, true)) {
        const { cell, lot } = pick(rng, mine);
        lot.outageRounds = 2;
        say(ctx, `🔌 Cúp điện! ${BOARD[cell].name} không thu được tiền trong 2 vòng`, 'bad');
      }
      break;
    }
    case 'demolish': {
      bad();
      const built = lotsOf(player.id).filter(({ lot }) => lot.level > 1);
      if (built.length === 0) say(ctx, `🚧 Đội trật tự ghé qua nhưng ${player.name} chưa cơi nới gì`);
      else if (!blocked(ctx, player, true)) {
        const { cell, lot } = pick(rng, built);
        lot.level -= 1;
        say(ctx, `🚧 ${BOARD[cell].name} bị tháo dỡ 1 tầng`, 'bad');
      }
      break;
    }
    case 'swap': {
      bad();
      const mine = lotsOf(player.id).sort((a, b) => BOARD[a.cell].price! - BOARD[b.cell].price!)[0];
      const theirs = pick(
        rng,
        rivals.flatMap((r) => lotsOf(r.id)),
      );
      if (!mine || !theirs) say(ctx, '🔁 Thẻ Tráo Sổ Đỏ nhưng không đủ đất để tráo');
      else if (!blocked(ctx, player, false) && !blocked(ctx, state.players[theirs.lot.owner!], false)) {
        const rivalId = theirs.lot.owner!;
        if (state.festival[player.id] === mine.cell) delete state.festival[player.id];
        if (state.festival[rivalId] === theirs.cell) delete state.festival[rivalId];
        mine.lot.owner = rivalId;
        theirs.lot.owner = player.id;
        say(ctx, `🔁 Tráo sổ đỏ: ${player.name} đổi ${BOARD[mine.cell].name} lấy ${BOARD[theirs.cell].name}`, 'info');
        checkMonopoly(ctx, player);
        checkMonopoly(ctx, state.players[rivalId]);
      }
      break;
    }
    case 'island':
      say(ctx, `🛥️ ${player.name} bị rủ đi Đảo Xa`, 'bad');
      bad();
      if (!blocked(ctx, player, false)) sendToIsland(ctx, player);
      break;
  }
}

function chargeRent(ctx: Ctx, player: Player, cell: number) {
  const { state, rng } = ctx;
  const lot = state.lots[cell];
  const owner = state.players[lot.owner!];
  const info = BOARD[cell];

  if (lot.outageRounds > 0) return say(ctx, `${info.name} đang cúp điện, miễn phí`);
  if (player.freePass > 0) {
    player.freePass -= 1;
    return say(ctx, `🎁 ${player.name} dùng thẻ Miễn Phí`, 'good');
  }
  if (hasPassive(player, 'luckyAura') && info.type === 'street' && lot.level <= 2 && rng() < 0.2 * powerOf(player)) {
    return say(ctx, `🍀 Vía Lành: ${player.name} được mời vào miễn phí`, 'good');
  }

  let dice = ctx.state.dice;
  if (info.type === 'plant') {
    dice = rollDie(rng);
    ctx.log.push({ type: 'roll', player: player.id, dice });
  }
  let rent = baseRent(state, cell, dice);
  if (player.halfOff > 0) {
    player.halfOff -= 1;
    rent *= 0.5;
  }
  if (player.shieldTurns > 0) rent *= 1 - Math.min(0.8, 0.5 * powerOf(player));
  if (hasSignature(player, 'tea')) rent *= 0.85;
  rent = Math.round(rent);
  say(ctx, `${player.name} trả ${formatMoney(rent)} cho ${owner.name} tại ${info.name}`, 'bad');
  pay(ctx, player, rent, owner);
}

const canUpgrade = (state: GameState, player: Player, cell: number) =>
  BOARD[cell].type === 'street' &&
  state.lots[cell].owner === player.id &&
  state.lots[cell].level < MAX_LEVEL &&
  player.cash >= upgradeCost(state, player, cell);

/** Applies the effect of the cell the player stands on. Sets a decision phase or leaves it for endTurn. */
function land(ctx: Ctx, player: Player) {
  const { state } = ctx;
  const cell = BOARD[player.position];
  const lot = state.lots[cell.index];

  if (isLot(cell)) {
    if (lot.owner === null) {
      if (player.cash >= buyPrice(state, player, cell.index)) state.phase = 'buy';
    } else if (lot.owner === player.id) {
      if (canUpgrade(state, player, cell.index)) state.phase = 'upgrade';
    } else {
      chargeRent(ctx, player, cell.index);
    }
    return;
  }

  switch (cell.type) {
    case 'jail':
      sendToIsland(ctx, player);
      break;
    case 'metro':
      player.metroReady = true;
      say(ctx, `🚇 ${player.name} được đi Metro tới bất kỳ đâu ở lượt sau`, 'good');
      break;
    case 'festival':
      if (state.lots.some((l) => l.owner === player.id)) state.phase = 'festival';
      break;
    case 'tax': {
      let tax = player.cash * 0.1;
      if (player.loadout.jewel === 'bloodmoon') tax *= 0.9;
      tax = Math.round(tax);
      say(ctx, `🧾 ${player.name} đóng thuế phố ${formatMoney(tax)}`, 'bad');
      pay(ctx, player, tax, null);
      break;
    }
    case 'chance': {
      drawChance(ctx, player);
      break;
    }
    case 'minigame':
      if (player.cash >= MINIGAME_BETS[0]) state.phase = 'minigame';
      break;
  }
}

function travel(ctx: Ctx, player: Player, steps: number) {
  moveTo(ctx, player, (player.position + steps) % BOARD_SIZE, false);
  land(ctx, player);
}

// ---------------------------------------------------------------- rounds and turns

function startRound(ctx: Ctx) {
  const { state, rng } = ctx;
  state.round += 1;
  if (state.round > MAX_ROUNDS) return finishByWealth(ctx);

  for (const lot of state.lots) if (lot.outageRounds > 0) lot.outageRounds -= 1;
  state.events = state.events.filter((e) => e.untilRound >= state.round);

  if (state.round % EVENT_EVERY === 0) {
    const group = pick(rng, Object.keys(GROUPS));
    const kind = rng() < 0.65 ? 'trend' : 'weather';
    const name = pick(rng, kind === 'trend' ? TRENDS : WEATHER);
    state.events = state.events.filter((e) => e.group !== group);
    state.events.push({ kind, group, name, untilRound: state.round + EVENT_DURATION - 1 });
    say(
      ctx,
      kind === 'trend'
        ? `📈 Hot Trend "${name}": ${GROUPS[group].name} x2 tiền thuê, nâng cấp rẻ hơn 20%`
        : `🌧️ "${name}": ${GROUPS[group].name} giảm 30% tiền thuê`,
      kind === 'trend' ? 'good' : 'bad',
    );
  }
}

function endTurn(ctx: Ctx) {
  const { state } = ctx;
  if (state.phase === 'over') return;
  const current = state.players[state.turn];
  if (current.shieldTurns > 0) current.shieldTurns -= 1;
  current.nightStepArmed = false;

  let next = state.turn;
  do {
    next = (next + 1) % state.players.length;
    if (next === 0) {
      startRound(ctx);
      if ((state.phase as Phase) === 'over') return;
    }
  } while (state.players[next].bankrupt);

  state.turn = next;
  state.phase = 'roll';
  const player = state.players[next];
  for (const key of Object.keys(player.cooldowns) as ActiveId[]) {
    player.cooldowns[key] = Math.max(0, (player.cooldowns[key] ?? 0) - 1);
  }
  if (player.metroReady) state.phase = 'metro';
}

// ---------------------------------------------------------------- skills

function useSkill(ctx: Ctx, player: Player, skill: ActiveId) {
  const { state } = ctx;
  if (!player.loadout.actives.includes(skill)) throw new GameError('Bạn chưa mở khóa kỹ năng này');
  if ((player.cooldowns[skill] ?? 0) > 0) throw new GameError('Kỹ năng đang hồi chiêu');
  if (state.phase !== 'roll' && !(skill === 'hotDeal' && state.phase === 'upgrade')) {
    throw new GameError('Chỉ dùng kỹ năng trước khi tung xúc xắc');
  }
  const power = powerOf(player);

  if (skill === 'hotDeal') player.hotDealReady = true;
  if (skill === 'nightStep') player.nightStepArmed = true;
  if (skill === 'amulet') player.shieldTurns = 2;
  if (skill === 'trendWave') {
    const best = Object.keys(GROUPS)
      .map((g) => ({
        g,
        value: groupCells(g)
          .filter((i) => state.lots[i].owner === player.id)
          .reduce((sum, i) => sum + BOARD[i].price! * state.lots[i].level, 0),
      }))
      .sort((a, b) => b.value - a.value)[0];
    if (best.value === 0) throw new GameError('Bạn cần sở hữu ít nhất 1 lô phố trong cụm màu');
    state.events = state.events.filter((e) => e.group !== best.g);
    state.events.push({ kind: 'trend', group: best.g, name: 'Sóng Trend Tự Tạo', untilRound: state.round + 1 });
    say(ctx, `🌊 ${GROUPS[best.g].name} thành Hot Trend!`, 'good');
  }
  if (skill === 'vibeSteal') {
    for (const rival of state.players) {
      if (rival.id === player.id || rival.bankrupt || rival.shieldTurns > 0) continue;
      // Stealing never bankrupts anyone: it only takes cash on hand.
      const amount = Math.min(rival.cash, Math.round(150 * power));
      pay(ctx, rival, amount, player);
    }
  }

  const reduction = (player.loadout.rank !== 'D' && player.loadout.rank !== 'C' ? 1 : 0) +
    (hasSignature(player, 'hunter') ? 1 : 0);
  player.cooldowns[skill] = Math.max(2, ACTIVES[skill].cooldown - reduction);
  say(ctx, `${ACTIVES[skill].icon} ${player.name} dùng ${ACTIVES[skill].name}`, 'info');
}

// ---------------------------------------------------------------- actions

function expect(state: GameState, phase: Phase) {
  if (state.phase !== phase) throw new GameError('Hành động không hợp lệ ở thời điểm này');
}

/** Applies one action for the player whose turn it is. */
function perform(ctx: Ctx, action: Action) {
  const { state, rng } = ctx;
  const player = state.players[state.turn];

  switch (action.type) {
    case 'skill':
      useSkill(ctx, player, action.skill);
      return;

    case 'roll': {
      expect(state, 'roll');
      state.dice = rollDie(rng);
      ctx.log.push({ type: 'roll', player: player.id, dice: state.dice });
      if (player.jailTurns > 0) {
        if (state.dice === 6 || player.islandTickets > 0) {
          if (state.dice !== 6) player.islandTickets -= 1;
          player.jailTurns = 0;
          say(ctx, `${player.name} thoát khỏi Đảo Xa`, 'good');
        } else {
          player.jailTurns -= 1;
          say(ctx, `${player.name} vẫn kẹt ở Đảo Xa`, 'bad');
          endTurn(ctx);
          return;
        }
      }
      if (player.nightStepArmed) {
        state.phase = 'adjust';
        return;
      }
      let steps = state.dice;
      if (state.dice === 1 && player.loadout.pet === 'owl') {
        steps += 2;
        say(ctx, `🦉 Cú Trắng đưa ${player.name} đi thêm 2 bước`, 'good');
      }
      travel(ctx, player, steps);
      break;
    }

    case 'adjust': {
      expect(state, 'adjust');
      if (![0, 1, 2, 3].includes(action.steps)) throw new GameError('Số bước không hợp lệ');
      state.phase = 'roll';
      player.nightStepArmed = false;
      travel(ctx, player, state.dice + action.steps);
      break;
    }

    case 'fly': {
      expect(state, 'metro');
      const target = action.cell;
      if (!BOARD[target] || target === player.position) throw new GameError('Ô đến không hợp lệ');
      player.metroReady = false;
      state.phase = 'roll';
      state.dice = 0;
      moveTo(ctx, player, target, true);
      // Flying onto the metro cell again would loop forever.
      if (BOARD[target].type !== 'metro') land(ctx, player);
      break;
    }

    case 'buy': {
      expect(state, 'buy');
      const cell = player.position;
      const price = buyPrice(state, player, cell);
      if (player.cash < price) throw new GameError('Không đủ tiền');
      player.cash -= price;
      ctx.log.push({ type: 'cash', player: player.id, amount: -price });
      state.lots[cell] = { owner: player.id, level: 1, outageRounds: 0 };
      say(ctx, `${player.name} mua ${BOARD[cell].name}`, 'good');
      state.phase = 'roll';
      checkMonopoly(ctx, player);
      break;
    }

    case 'upgrade': {
      expect(state, 'upgrade');
      const cell = player.position;
      if (!canUpgrade(state, player, cell)) throw new GameError('Không thể nâng cấp');
      const cost = upgradeCost(state, player, cell);
      if (player.hotDealReady) player.hotDealReady = false;
      else if (player.halfOff > 0) player.halfOff -= 1;
      player.cash -= cost;
      ctx.log.push({ type: 'cash', player: player.id, amount: -cost });
      state.lots[cell].level += 1;
      const landmark = state.lots[cell].level === MAX_LEVEL;
      say(ctx, `${player.name} nâng ${BOARD[cell].name} lên ${landmark ? 'Landmark' : `cấp ${state.lots[cell].level}`}`, 'good');
      if (landmark && player.loadout.jewel === 'redbook') {
        say(ctx, `📕 Sổ Đỏ Mạ Vàng hoàn 10%`, 'good');
        gain(ctx, player, Math.round(cost * 0.1));
      }
      state.phase = 'roll';
      break;
    }

    case 'skip':
      if (!['buy', 'upgrade', 'festival', 'minigame'].includes(state.phase)) {
        throw new GameError('Không có gì để bỏ qua');
      }
      state.phase = 'roll';
      break;

    case 'festival': {
      expect(state, 'festival');
      if (state.lots[action.cell]?.owner !== player.id) throw new GameError('Chọn một ô đất của bạn');
      state.festival[player.id] = action.cell;
      say(ctx, `🎉 ${BOARD[action.cell].name} mở Lễ Hội: x2 tiền thuê`, 'good');
      state.phase = 'roll';
      break;
    }

    case 'minigame': {
      expect(state, 'minigame');
      if (!MINIGAME_BETS.includes(action.bet) || action.bet > player.cash) throw new GameError('Mức cược không hợp lệ');
      const result = rng() < 0.5 ? 'red' : 'black';
      const label = result === 'red' ? 'ĐỎ 🔴' : 'ĐEN ⚫';
      if (result === action.color) {
        say(ctx, `Ra ${label} — ${player.name} thắng ${formatMoney(action.bet)}`, 'good');
        gain(ctx, player, action.bet);
      } else {
        say(ctx, `Ra ${label} — ${player.name} mất ${formatMoney(action.bet)}`, 'bad');
        pay(ctx, player, action.bet, null);
      }
      state.phase = 'roll';
      break;
    }
  }

  // Every branch that falls through here has finished the player's turn unless a decision is pending.
  if ((state.phase as Phase) === 'roll' || player.bankrupt) endTurn(ctx);
}

// ---------------------------------------------------------------- bots

export function botAction(state: GameState): Action {
  const player = state.players[state.turn];
  const reserve = 300;

  switch (state.phase) {
    case 'roll': {
      const ready = player.loadout.actives.find((s) => (player.cooldowns[s] ?? 0) === 0);
      if (ready === 'vibeSteal' || ready === 'nightStep' || ready === 'amulet') return { type: 'skill', skill: ready };
      if (ready === 'trendWave' && state.lots.some((l, i) => l.owner === player.id && BOARD[i].group)) {
        return { type: 'skill', skill: ready };
      }
      return { type: 'roll' };
    }
    case 'adjust': {
      const score = (steps: number) => {
        const cell = BOARD[(player.position + state.dice + steps) % BOARD_SIZE];
        const lot = state.lots[cell.index];
        if (isLot(cell) && lot.owner === null) return 3;
        if (isLot(cell) && lot.owner !== player.id) return -baseRent(state, cell.index, 3) / 100;
        return cell.type === 'jail' ? -3 : 1;
      };
      return { type: 'adjust', steps: [0, 1, 2, 3].sort((a, b) => score(b) - score(a))[0] };
    }
    case 'metro': {
      const free = BOARD.filter(
        (c) => isLot(c) && state.lots[c.index].owner === null && buyPrice(state, player, c.index) <= player.cash,
      ).sort((a, b) => b.price! - a.price!)[0];
      return { type: 'fly', cell: free ? free.index : 0 };
    }
    case 'buy':
      return player.cash - buyPrice(state, player, player.position) >= reserve / 2 ? { type: 'buy' } : { type: 'skip' };
    case 'upgrade':
      return player.cash - upgradeCost(state, player, player.position) >= reserve ? { type: 'upgrade' } : { type: 'skip' };
    case 'festival': {
      const best = state.lots
        .map((lot, cell) => ({ lot, cell }))
        .filter(({ lot }) => lot.owner === player.id)
        .sort((a, b) => baseRent(state, b.cell, 3) - baseRent(state, a.cell, 3))[0];
      return { type: 'festival', cell: best.cell };
    }
    case 'minigame':
      return player.cash > 800 ? { type: 'minigame', color: 'red', bet: 100 } : { type: 'skip' };
    default:
      return { type: 'skip' };
  }
}

/**
 * Applies a human action, then plays every bot turn until the human has to decide again.
 * The input state is not mutated.
 */
export function step(input: GameState, action: Action, rng: Rng): { state: GameState; events: GameEvent[] } {
  if (input.phase === 'over') throw new GameError('Ván đấu đã kết thúc');
  const ctx: Ctx = { state: structuredClone(input), rng, log: [] };
  const snapshot = () => ctx.log.push({ type: 'board', lots: structuredClone(ctx.state.lots) });
  perform(ctx, action);
  snapshot();
  let guard = 0;
  while ((ctx.state.phase as Phase) !== 'over' && ctx.state.players[ctx.state.turn].isBot) {
    if (++guard > 2000) throw new Error('Bot loop did not terminate');
    perform(ctx, botAction(ctx.state));
    snapshot();
  }
  return { state: ctx.state, events: ctx.log };
}

export { PASSIVES, CHARACTERS };
