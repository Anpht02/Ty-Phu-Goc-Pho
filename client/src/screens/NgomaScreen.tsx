import { useEffect, useRef, useState } from 'react';
import { PASSIVES, skillPower } from '../../../shared/catalog';
import { LOCATIONS, maxSanity, type NgomaRun } from '../../../shared/ngoma';
import { loadoutOf, type Profile, type Reward } from '../../../shared/profile';
import { api, type ScreenProps } from '../api';
import { createNgomaScene, type NgomaScene } from '../ngoma/scene';
import { describeReward } from '../rewards';

const GHOST_DAMAGE = 25;
const FOX_REGEN = 4;
const FOX_INTERVAL_MS = 3000;

type Status = 'loading' | 'playing' | 'rolling' | 'escaped' | 'fainted' | 'failed';

interface RollResponse {
  dice: number;
  run: NgomaRun;
  escaped: boolean;
  profile: Profile;
  reward: Reward | null;
}

/** Damage per ghost touch after the player's charm and passive skill. */
function ghostDamage(profile: Profile): number {
  const loadout = loadoutOf(profile);
  let damage = GHOST_DAMAGE;
  if (loadout.passives.includes('steadyMind')) {
    damage *= 1 - Math.min(0.8, 0.3 * skillPower(loadout.rank, loadout.stars));
  }
  if (loadout.jewel === 'jadering') damage *= 0.8;
  return Math.round(damage);
}

export default function NgomaScreen({ session, setProfile, toast, back }: ScreenProps) {
  const [status, setStatus] = useState<Status>('loading');
  const [location, setLocation] = useState(0);
  const [sanity, setSanity] = useState(100);
  const [dieFound, setDieFound] = useState(false);
  const [distance, setDistance] = useState<number | null>(null);
  const [hurt, setHurt] = useState(false);
  const [reward, setReward] = useState<Reward | null>(null);
  const [error, setError] = useState('');

  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<NgomaScene | null>(null);
  const sanityRef = useRef(100);
  // Scene callbacks are created once, so they read the latest profile through a ref.
  const profile = useRef(session.profile);
  profile.current = session.profile;

  const maximum = maxSanity(session.profile);

  const changeSanity = (value: number) => {
    sanityRef.current = value;
    setSanity(value);
  };

  useEffect(() => {
    let disposed = false;
    let hurtTimer = 0;
    try {
      scene.current = createNgomaScene(host.current!, {
        onDistance: setDistance,
        onDie: () => setDieFound(true),
        onHit: () => {
          const left = Math.max(0, sanityRef.current - ghostDamage(profile.current));
          changeSanity(left);
          setHurt(true);
          window.clearTimeout(hurtTimer);
          hurtTimer = window.setTimeout(() => setHurt(false), 400);
          navigator.vibrate?.(150);
          if (left === 0) {
            scene.current?.setPaused(true);
            setStatus('fainted');
            api('/ngoma/leave', {}).catch((e: Error) => toast(e.message));
          }
        },
        onLoot: (id) => {
          api<{ reward: Reward | null; profile: Profile }>('/ngoma/loot', { id })
            .then((data) => {
              setProfile(data.profile);
              if (data.reward) toast(describeReward(data.reward));
            })
            .catch((e: Error) => toast(e.message));
        },
      });
    } catch {
      setError('Thiết bị hoặc trình duyệt này không bật được WebGL nên không vào được Ngõ Ma.');
      setStatus('failed');
      return;
    }

    api<{ run: NgomaRun; profile: Profile }>('/ngoma/enter', {})
      .then((data) => {
        if (disposed) return;
        setProfile(data.profile);
        setLocation(data.run.location);
        changeSanity(data.run.sanity);
        scene.current!.load(data.run.location, data.run.loot);
        scene.current!.setPaused(false);
        setStatus('playing');
      })
      .catch((e: Error) => {
        if (disposed) return;
        setError(e.message);
        setStatus('failed');
      });

    return () => {
      disposed = true;
      window.clearTimeout(hurtTimer);
      scene.current?.destroy();
      scene.current = null;
    };
  }, [setProfile, toast]);

  const hasFox = session.profile.pet === 'fox';
  useEffect(() => {
    if (!hasFox || status !== 'playing') return;
    const timer = window.setInterval(
      () => changeSanity(Math.min(maximum, sanityRef.current + FOX_REGEN)),
      FOX_INTERVAL_MS,
    );
    return () => window.clearInterval(timer);
  }, [hasFox, status, maximum]);

  async function roll() {
    setStatus('rolling');
    scene.current?.setPaused(true);
    try {
      const data = await api<RollResponse>('/ngoma/roll', { sanity: sanityRef.current });
      setProfile(data.profile);
      setLocation(data.run.location);
      setDieFound(false);
      changeSanity(data.run.sanity);
      scene.current?.load(data.run.location, data.run.loot);
      toast(`🎲 Đổ ${data.dice} — tới ${LOCATIONS[data.run.location].name}`);
      if (data.escaped) {
        setReward(data.reward);
        setStatus('escaped');
        return;
      }
    } catch (e) {
      toast((e as Error).message);
    }
    scene.current?.setPaused(false);
    setStatus('playing');
  }

  async function giveUp() {
    if (!window.confirm('Bỏ cuộc? Bạn sẽ phải đi lại từ Cổng Vào.')) return;
    try {
      await api('/ngoma/leave', {});
      back();
    } catch (e) {
      toast((e as Error).message);
    }
  }

  const info = LOCATIONS[location];
  const over = status === 'escaped' || status === 'fainted' || status === 'failed';

  return (
    <div className="ngoma">
      <div ref={host} style={{ position: 'absolute', inset: 0 }} />
      {hurt && <div className="hurt" />}

      <div className="hud">
        <button className="small" onClick={back}>
          ← Về
        </button>
        <div className="hud-info grow">
          <strong>
            Ô {location} · {info.name}
          </strong>
          <small className="muted">{info.description}</small>
          <div className="sanity" aria-label={`Tinh thần ${sanity}/${maximum}`}>
            <i style={{ width: `${(sanity / maximum) * 100}%` }} />
          </div>
          <small>
            🧠 {sanity}/{maximum}
            {distance !== null && ` · 🎲 cách ~${distance}m`}
            {loadoutOf(session.profile).passives.includes('steadyMind') && ` · ${PASSIVES.steadyMind.icon}`}
          </small>
        </div>
        <button className="small" onClick={() => scene.current?.toggleView()} aria-label="Đổi góc nhìn">
          👁️ 1P/3P
        </button>
      </div>

      {!over && (
        <div className="ngoma-bottom">
          {status === 'loading' && <span className="hint">Đang mở cổng…</span>}
          {status !== 'loading' &&
            (dieFound ? (
              <button className="primary big" onClick={roll} disabled={status === 'rolling'}>
                🎲 Tung Xúc Xắc Bị Nguyền
              </button>
            ) : (
              <span className="hint">
                Tìm xúc xắc đỏ, né hồn ma. Nửa trái: đi · Nửa phải: xoay (PC: WASD, Q/E, C)
              </span>
            ))}
          <button className="small ghost" onClick={giveUp}>
            Bỏ cuộc
          </button>
        </div>
      )}

      {over && (
        <div className="overlay">
          <div className="card">
            {status === 'escaped' && (
              <>
                <h2>🌅 Thoát khỏi Ngõ Ma!</h2>
                {reward && <p>{describeReward(reward)}</p>}
              </>
            )}
            {status === 'fainted' && (
              <>
                <h2>😵 Tinh thần cạn kiệt</h2>
                <p>Bạn ngất đi và tỉnh dậy ngoài đầu ngõ. Đồ đã nhặt vẫn còn.</p>
              </>
            )}
            {status === 'failed' && <p className="error">{error}</p>}
            <button className="primary" onClick={back}>
              Về trang chính
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
