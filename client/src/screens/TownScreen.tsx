import { useCallback, useEffect, useRef, useState } from 'react';
import { BOARD, BOARD_SIZE, GROUPS, formatMoney, isLot } from '../../../shared/board';
import { ACTIVES, CHARACTERS } from '../../../shared/catalog';
import type { Profile } from '../../../shared/profile';
import {
  MAX_LEVEL,
  MAX_ROUNDS,
  MINIGAME_BETS,
  baseRent,
  buyPrice,
  netWorth,
  upgradeCost,
  type Action,
  type GameEvent,
  type GameState,
} from '../../../shared/town';
import { api, type ScreenProps } from '../api';

const PLAYER_COLORS = ['#ffd23f', '#4fc3f7', '#ff6b81', '#8bd17c'];
const DICE_FACES: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

/** Cell 0 sits bottom-right and play runs clockwise around the 9x9 grid. */
function gridPosition(index: number) {
  if (index <= 8) return { gridRow: 9, gridColumn: 9 - index };
  if (index <= 16) return { gridRow: 17 - index, gridColumn: 1 };
  if (index <= 24) return { gridRow: 1, gridColumn: index - 15 };
  return { gridRow: index - 23, gridColumn: 9 };
}

interface LogLine {
  id: number;
  text: string;
  tone: string;
}

export function TownScreen({ session, setProfile, toast, back }: ScreenProps) {
  const [state, setState] = useState<GameState | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState<LogLine[]>([]);
  const [dice, setDice] = useState(0);
  const [rolling, setRolling] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [bots, setBots] = useState(2);
  const [fairRoom, setFairRoom] = useState(false);
  const [bet, setBet] = useState(MINIGAME_BETS[0]);
  const fast = useRef(false);
  const alive = useRef(true);
  const logId = useRef(0);

  useEffect(() => {
    alive.current = true;
    api<{ state: GameState | null }>('/town')
      .then((data) => {
        setState(data.state);
        setDice(data.state?.dice ?? 0);
      })
      .catch((error: Error) => toast(error.message))
      .finally(() => setLoading(false));
    return () => {
      alive.current = false;
    };
  }, [toast]);

  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, fast.current ? 0 : ms));

  /** Replays the server's events on top of the previous state so bot turns are visible. */
  const replay = useCallback(async (from: GameState, events: GameEvent[]) => {
    const view = structuredClone(from);
    const paint = () => setState(structuredClone(view));
    for (const event of events) {
      if (!alive.current) return;
      if (event.type === 'log') {
        setLog((lines) => [{ id: ++logId.current, text: event.text, tone: event.tone ?? 'info' }, ...lines].slice(0, 40));
        await wait(380);
      } else if (event.type === 'roll') {
        view.turn = event.player;
        paint();
        setRolling(true);
        await wait(450);
        setRolling(false);
        setDice(event.dice);
        await wait(350);
      } else if (event.type === 'move') {
        const player = view.players[event.player];
        if (event.fly) {
          player.position = event.to;
          paint();
          await wait(300);
        } else {
          while (player.position !== event.to) {
            player.position = (player.position + 1) % BOARD_SIZE;
            paint();
            await wait(110);
          }
        }
      } else if (event.type === 'cash') {
        view.players[event.player].cash += event.amount;
        paint();
      } else {
        view.lots = event.lots;
        paint();
      }
    }
  }, []);

  async function act(action: Action) {
    if (!state || busy) return;
    setBusy(true);
    setSelected(null);
    fast.current = false;
    try {
      const data = await api<{ state: GameState; events: GameEvent[]; profile: Profile }>('/town/action', action);
      await replay(state, data.events);
      setState(data.state);
      setProfile(data.profile);
    } catch (error) {
      toast((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function start() {
    setBusy(true);
    try {
      const data = await api<{ state: GameState }>('/town/new', { bots, fairRoom });
      setState(data.state);
      setLog([]);
      setDice(0);
    } catch (error) {
      toast((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function quit() {
    if (!window.confirm('Bỏ ván đang chơi?')) return;
    try {
      await api('/town/quit', {});
      setState(null);
      setLog([]);
    } catch (error) {
      toast((error as Error).message);
    }
  }

  const header = (
    <header className="bar">
      <button className="ghost small" onClick={back}>
        ← Về
      </button>
      <h2>Phố Thị</h2>
      {state && (
        <>
          <span className="muted grow right">
            Vòng {Math.min(state.round, MAX_ROUNDS)}/{MAX_ROUNDS}
          </span>
          {state.phase !== 'over' && (
            <button className="ghost small" onClick={quit} disabled={busy}>
              Bỏ ván
            </button>
          )}
        </>
      )}
    </header>
  );

  if (loading) return <main className="page">{header}Đang tải…</main>;

  if (!state) {
    return (
      <main className="page">
        {header}
        <section className="card">
          <h3>Ván mới</h3>
          <label>
            Số đối thủ (máy)
            <div className="row">
              {[1, 2, 3].map((n) => (
                <button key={n} className={`grow ${bots === n ? 'selected' : ''}`} onClick={() => setBots(n)}>
                  {n}
                </button>
              ))}
            </div>
          </label>
          <label className="check">
            <input type="checkbox" checked={fairRoom} onChange={(e) => setFairRoom(e.target.checked)} />
            Phòng Công Bằng (mọi người chuẩn cấp B 1★)
          </label>
          <button className="primary" onClick={start} disabled={busy}>
            Bắt đầu
          </button>
        </section>
        <section className="card rules">
          <h3>Cách thắng</h3>
          <ul>
            <li>Đối thủ phá sản hết</li>
            <li>Độc chiếm 1 cạnh (đủ 6 ô đất)</li>
            <li>Sở hữu trọn 3 cụm màu</li>
            <li>Nắm cả 2 nhà máy điện và 4 khu du lịch</li>
            <li>Tài sản cao nhất sau {MAX_ROUNDS} vòng</li>
          </ul>
          <p className="muted">Chạm vào ô bất kỳ trên bàn để xem giá và tiền thuê.</p>
        </section>
      </main>
    );
  }

  const me = state.players[0];
  const myTurn = !busy && state.turn === 0 && state.phase !== 'over';
  const phase = myTurn ? state.phase : null;
  const here = BOARD[me.position];
  const picking = phase === 'metro' || phase === 'festival';

  function tapCell(index: number) {
    setSelected(selected === index ? null : index);
  }

  const detail = selected === null ? null : BOARD[selected];
  const detailLot = selected === null ? null : state.lots[selected];

  return (
    <main className="page town">
      {header}

      <div className="players">
        {state.players.map((p) => (
          <div key={p.id} className={`player ${state.turn === p.id ? 'turn' : ''} ${p.bankrupt ? 'out' : ''}`}>
            <span className="token" style={{ background: PLAYER_COLORS[p.id] }}>
              {CHARACTERS[p.loadout.character].icon}
            </span>
            <span className="player-text">
              <small>{p.id === 0 ? 'Bạn' : p.name}</small>
              <strong>{p.bankrupt ? 'Phá sản' : formatMoney(p.cash)}</strong>
              <small className="muted">
                TS {formatMoney(netWorth(state, p.id))}
                {p.jailTurns > 0 && ' 🏝️'}
                {p.shieldTurns > 0 && ' 🧿'}
              </small>
            </span>
          </div>
        ))}
      </div>

      <div className="board" onPointerDown={() => (fast.current = busy)}>
        {BOARD.map((cell) => {
          const lot = state.lots[cell.index];
          const festive = lot.owner !== null && state.festival[lot.owner] === cell.index;
          const hot = state.events.find((e) => e.group === cell.group);
          const choosable =
            (phase === 'metro' && cell.index !== me.position) || (phase === 'festival' && lot.owner === 0);
          return (
            <button
              key={cell.index}
              className={`cell ${cell.type} ${selected === cell.index ? 'picked' : ''} ${choosable ? 'choosable' : ''}`}
              style={{
                ...gridPosition(cell.index),
                ...(lot.owner !== null && { boxShadow: `inset 0 0 0 3px ${PLAYER_COLORS[lot.owner]}` }),
              }}
              onClick={() => tapCell(cell.index)}
              aria-label={cell.name}
            >
              {cell.group && <i className="band" style={{ background: GROUPS[cell.group].color }} />}
              <span className="cell-icon">{lot.level === MAX_LEVEL ? '🏯' : lot.level === 3 ? '🏢' : cell.icon}</span>
              <span className="cell-label">
                {isLot(cell) ? (lot.owner === null ? cell.price : '●'.repeat(lot.level)) : cell.name}
              </span>
              <span className="cell-flags">
                {festive && '🎉'}
                {lot.outageRounds > 0 && '🔌'}
                {hot && (hot.kind === 'trend' ? '🔥' : '🌧️')}
              </span>
              <span className="tokens">
                {state.players
                  .filter((p) => !p.bankrupt && p.position === cell.index)
                  .map((p) => (
                    <b key={p.id} style={{ background: PLAYER_COLORS[p.id] }}>
                      {CHARACTERS[p.loadout.character].icon}
                    </b>
                  ))}
              </span>
            </button>
          );
        })}

        <div className="board-center">
          <div className={`die ${rolling ? 'rolling' : ''}`} aria-label={`Xúc xắc ${dice}`}>
            {Array.from({ length: 9 }, (_, i) => (
              <i key={i} className={DICE_FACES[dice || 1].includes(i) ? 'pip' : ''} />
            ))}
          </div>
          {state.events.map((e) => (
            <div key={e.group} className={`banner ${e.kind}`}>
              {e.kind === 'trend' ? '🔥' : '🌧️'} {e.name}
              <small>{GROUPS[e.group].name}</small>
            </div>
          ))}
          <div className="log">
            {log.slice(0, 5).map((line) => (
              <p key={line.id} className={line.tone}>
                {line.text}
              </p>
            ))}
          </div>
        </div>
      </div>

      {detail && detailLot && (
        <section className="card detail">
          <div className="row">
            <strong className="grow">
              {detail.icon} {detail.name}
              {detail.group && <small className="muted"> · {GROUPS[detail.group].name}</small>}
            </strong>
            <button className="ghost small" onClick={() => setSelected(null)}>
              ✕
            </button>
          </div>
          {isLot(detail) && (
            <p className="muted">
              Giá {formatMoney(buyPrice(state, me, detail.index))} ·{' '}
              {detailLot.owner === null
                ? 'Chưa có chủ'
                : `Của ${state.players[detailLot.owner].name}, thuê ${
                    detail.type === 'plant'
                      ? 'theo xúc xắc'
                      : formatMoney(baseRent(state, detail.index, 3))
                  }`}
            </p>
          )}
          {phase === 'metro' && detail.index !== me.position && (
            <button className="primary" onClick={() => act({ type: 'fly', cell: detail.index })}>
              🚇 Bay tới đây
            </button>
          )}
          {phase === 'festival' && detailLot.owner === 0 && (
            <button className="primary" onClick={() => act({ type: 'festival', cell: detail.index })}>
              🎉 Mở Lễ Hội ở đây
            </button>
          )}
        </section>
      )}

      <div className="actions">
        {state.phase === 'over' && !busy && (
          <>
            <p className="result">
              {state.winner === 0 ? '🏆 Bạn thắng!' : `${state.players[state.winner!].name} thắng`}
              <small>{state.winReason}</small>
              <small>Thưởng: {state.winner === 0 ? '+8 EXP · +1 phôi' : '+3 EXP'}</small>
            </p>
            <button className="primary big" onClick={() => setState(null)}>
              Ván mới
            </button>
          </>
        )}

        {busy && <p className="muted">Đang diễn ra… chạm bàn cờ để tua nhanh</p>}

        {phase === 'roll' && (
          <>
            <button className="primary big" onClick={() => act({ type: 'roll' })}>
              🎲 Tung xúc xắc
            </button>
            <div className="row">
              {me.loadout.actives.map((id) => {
                const cooldown = me.cooldowns[id] ?? 0;
                return (
                  <button
                    key={id}
                    className="grow small"
                    disabled={cooldown > 0 || (id === 'nightStep' && me.nightStepArmed)}
                    onClick={() => act({ type: 'skill', skill: id })}
                  >
                    {ACTIVES[id].icon} {ACTIVES[id].name}
                    {cooldown > 0 && ` (${cooldown})`}
                  </button>
                );
              })}
            </div>
          </>
        )}

        {phase === 'adjust' && (
          <>
            <p>Đổ {state.dice}. Đi thêm mấy bước?</p>
            <div className="row">
              {[0, 1, 2, 3].map((n) => (
                <button key={n} className="grow" onClick={() => act({ type: 'adjust', steps: n })}>
                  +{n}
                  <small>{BOARD[(me.position + state.dice + n) % BOARD_SIZE].name}</small>
                </button>
              ))}
            </div>
          </>
        )}

        {picking && (
          <>
            <p>
              {phase === 'metro'
                ? '🚇 Chạm vào ô muốn bay tới rồi xác nhận'
                : '🎉 Chạm vào ô đất của bạn để x2 tiền thuê'}
            </p>
            {phase === 'festival' && (
              <button onClick={() => act({ type: 'skip' })}>Bỏ qua</button>
            )}
          </>
        )}

        {phase === 'buy' && (
          <div className="row">
            <button className="primary grow big" onClick={() => act({ type: 'buy' })}>
              Mua {here.name} · {formatMoney(buyPrice(state, me, here.index))}
            </button>
            <button onClick={() => act({ type: 'skip' })}>Bỏ qua</button>
          </div>
        )}

        {phase === 'upgrade' && (
          <>
            <div className="row">
              <button className="primary grow big" onClick={() => act({ type: 'upgrade' })}>
                Nâng {here.name} · {formatMoney(upgradeCost(state, me, here.index))}
              </button>
              <button onClick={() => act({ type: 'skip' })}>Bỏ qua</button>
            </div>
            {me.loadout.actives.includes('hotDeal') && !me.hotDealReady && !me.cooldowns.hotDeal && (
              <button onClick={() => act({ type: 'skill', skill: 'hotDeal' })}>
                {ACTIVES.hotDeal.icon} Dùng {ACTIVES.hotDeal.name}
              </button>
            )}
          </>
        )}

        {phase === 'minigame' && (
          <>
            <p>Đoán Đỏ hay Đen — đúng ăn gấp đôi</p>
            <div className="row">
              {MINIGAME_BETS.map((value) => (
                <button
                  key={value}
                  className={`grow small ${bet === value ? 'selected' : ''}`}
                  disabled={value > me.cash}
                  onClick={() => setBet(value)}
                >
                  {formatMoney(value)}
                </button>
              ))}
            </div>
            <div className="row">
              <button className="grow red" onClick={() => act({ type: 'minigame', color: 'red', bet })}>
                Đỏ
              </button>
              <button className="grow black" onClick={() => act({ type: 'minigame', color: 'black', bet })}>
                Đen
              </button>
              <button onClick={() => act({ type: 'skip' })}>Bỏ qua</button>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
