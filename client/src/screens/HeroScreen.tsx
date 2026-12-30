import { useState } from 'react';
import {
  ACTIVES,
  ACTIVE_IDS,
  CHARACTERS,
  CHARACTER_IDS,
  JEWELS,
  PASSIVES,
  PASSIVE_IDS,
  PETS,
  RANK_SLOTS,
  skillPower,
  type ActiveId,
  type CharacterId,
  type ItemInfo,
  type PassiveId,
} from '../../../shared/catalog';
import { upgradePlan, type Profile } from '../../../shared/profile';
import { api, type ScreenProps } from '../api';

export function HeroScreen({ session, setProfile, toast, back }: ScreenProps) {
  const { profile } = session;
  const [viewing, setViewing] = useState<CharacterId>(profile.character);
  const [useCharm, setUseCharm] = useState(false);
  const [useExtraCard, setUseExtraCard] = useState(false);
  const [bookPassive, setBookPassive] = useState<PassiveId>('broker');
  const [bookActive, setBookActive] = useState<ActiveId>('hotDeal');
  const [busy, setBusy] = useState(false);

  const hero = profile.heroes[viewing];
  const info = CHARACTERS[viewing];
  const power = skillPower(hero.rank, hero.stars);
  const slots = RANK_SLOTS[hero.rank];
  const plan = upgradePlan(hero, useCharm, useExtraCard);

  async function send<T extends { profile: Profile }>(path: string, body: unknown, done?: (data: T) => string) {
    setBusy(true);
    try {
      const data = await api<T>(path, body);
      setProfile(data.profile);
      if (done) toast(done(data));
    } catch (error) {
      toast((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const skills = [
    { kind: 'Nội tại', skill: PASSIVES[hero.passive], open: slots >= 1, at: 'D' },
    { kind: 'Chủ động', skill: ACTIVES[hero.active], open: slots >= 2, at: 'C' },
    { kind: 'Nội tại 2', skill: PASSIVES[hero.passive2], open: slots >= 3, at: 'B' },
    { kind: 'Chủ động hiếm', skill: ACTIVES[hero.active2], open: slots >= 4, at: 'A' },
  ];

  const items = <T extends string>(
    slot: 'jewel' | 'pet',
    catalog: Record<T, ItemInfo>,
    owned: T[],
    equipped: T | null,
  ) =>
    (Object.keys(catalog) as T[]).map((id) => {
      const item = catalog[id];
      const has = owned.includes(id);
      return (
        <button
          key={id}
          className={`item ${equipped === id ? 'selected' : ''}`}
          disabled={!has || busy}
          onClick={() => send('/hero/equip', { slot, item: equipped === id ? null : id })}
        >
          <span className="item-icon">{item.icon}</span>
          <span>
            <strong>{item.name}</strong>
            <small>{item.describe}</small>
            {!has && <small className="lock">🔒 Nhận từ {item.source === 'ngoma' ? 'Ngõ Ma' : 'nhiệm vụ'}</small>}
            {equipped === id && <small className="equipped">Đang trang bị · chạm để tháo</small>}
          </span>
        </button>
      );
    });

  return (
    <main className="page">
      <header className="bar">
        <button className="ghost small" onClick={back}>
          ← Về
        </button>
        <h2>Nhân vật &amp; Kho đồ</h2>
      </header>

      <div className="resources">
        <span>🔮 Đá {profile.inventory.stones}</span>
        <span>📘 Sổ {profile.inventory.books}</span>
        <span>🎴 EXP {profile.inventory.exp}</span>
        <span>🃏 Phôi {profile.inventory.cards}</span>
        <span>🛡️ Bùa {profile.inventory.charms}</span>
      </div>

      <div className="heroes">
        {CHARACTER_IDS.map((id) => (
          <button key={id} className={`hero-tab ${viewing === id ? 'selected' : ''}`} onClick={() => setViewing(id)}>
            <span className="avatar" style={{ background: CHARACTERS[id].color }}>
              {CHARACTERS[id].icon}
            </span>
            <small>{CHARACTERS[id].name}</small>
            <small className="muted">
              {profile.heroes[id].rank} · {profile.heroes[id].stars}★
            </small>
            {profile.character === id && <small className="equipped">Đang chọn</small>}
          </button>
        ))}
      </div>

      <section className="card">
        <h3>
          {info.icon} {info.name} — Cấp {hero.rank} {'★'.repeat(hero.stars)}
          {'☆'.repeat(5 - hero.stars)}
        </h3>
        <p className="muted">
          Hiệu ứng đặc trưng (cấp R): {info.signature} {hero.rank === 'R' ? '✅' : '🔒'}
        </p>
        {profile.character !== viewing && (
          <button className="primary" disabled={busy} onClick={() => send('/hero/select', { character: viewing })}>
            Chọn nhân vật này
          </button>
        )}
        {skills.map(({ kind, skill, open, at }) => (
          <div key={kind} className={`skill ${open ? '' : 'locked'}`}>
            <span className="item-icon">{open ? skill.icon : '🔒'}</span>
            <span>
              <strong>
                {kind}: {skill.name}
              </strong>
              <small>{open ? skill.describe(power) : `Mở khóa ở cấp ${at}`}</small>
            </span>
          </div>
        ))}
        <button
          disabled={busy || profile.inventory.stones < 1}
          onClick={() => send('/hero/reroll', { character: viewing }, () => 'Đã quay bộ kỹ năng mới')}
        >
          🔮 Quay skill ngẫu nhiên (1 đá)
        </button>
      </section>

      <section className="card">
        <h3>📘 Chọn skill bằng Sổ Kỹ Năng</h3>
        <label>
          Nội tại
          <select value={bookPassive} onChange={(e) => setBookPassive(e.target.value as PassiveId)}>
            {PASSIVE_IDS.map((id) => (
              <option key={id} value={id}>
                {PASSIVES[id].icon} {PASSIVES[id].name} — {PASSIVES[id].describe(power)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Chủ động
          <select value={bookActive} onChange={(e) => setBookActive(e.target.value as ActiveId)}>
            {ACTIVE_IDS.map((id) => (
              <option key={id} value={id}>
                {ACTIVES[id].icon} {ACTIVES[id].name} — {ACTIVES[id].describe(power)}
              </option>
            ))}
          </select>
        </label>
        <button
          disabled={busy || profile.inventory.books < 1}
          onClick={() =>
            send('/hero/book', { character: viewing, passive: bookPassive, active: bookActive }, () => 'Đã học skill')
          }
        >
          Dùng 1 Sổ Kỹ Năng
        </button>
      </section>

      <section className="card">
        <h3>⬆️ Nâng cấp</h3>
        {plan ? (
          <>
            <p>
              {plan.breakthrough ? `Đột phá lên cấp ${plan.nextRank} 1★` : `Nâng lên ${plan.nextStars}★`}
              <br />
              <span className="muted">
                Cần {plan.exp} EXP{plan.cards > 0 && ` + ${plan.cards} phôi`} · Tỉ lệ{' '}
                <b>{Math.round(plan.chance * 100)}%</b>
                {hero.pity > 0 && ` (đã cộng may mắn ${hero.pity} lần)`}
              </span>
            </p>
            <label className="check">
              <input type="checkbox" checked={useCharm} onChange={(e) => setUseCharm(e.target.checked)} />
              Dùng Bùa Bảo Vệ (+15%)
            </label>
            <label className="check">
              <input type="checkbox" checked={useExtraCard} onChange={(e) => setUseExtraCard(e.target.checked)} />
              Hiến thêm 1 phôi (+10%)
            </label>
            <button
              className="primary"
              disabled={busy}
              onClick={() =>
                send<{ profile: Profile; success: boolean }>(
                  '/hero/upgrade',
                  { character: viewing, useCharm, useExtraCard },
                  (d) => (d.success ? '✨ Nâng cấp thành công!' : '💨 Thất bại, không tụt sao. May mắn tăng thêm'),
                )
              }
            >
              Nâng cấp
            </button>
          </>
        ) : (
          <p>Đã đạt cấp R 5★ tối đa 👑</p>
        )}
      </section>

      <section className="card">
        <h3>💎 Trang sức / Bảo bối</h3>
        {items('jewel', JEWELS, profile.jewels, profile.jewel)}
        <h3>🐾 Linh thú</h3>
        {items('pet', PETS, profile.pets, profile.pet)}
      </section>
    </main>
  );
}
