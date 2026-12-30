import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { CHARACTERS, JEWELS, PETS } from '../../shared/catalog';
import { MISSIONS, isClaimed, missionProgress, type Profile } from '../../shared/profile';
import { ApiError, api, type Session } from './api';
import { AuthScreen } from './screens/AuthScreen';
import { HeroScreen } from './screens/HeroScreen';
import { MissionsScreen } from './screens/MissionsScreen';
import { TownScreen } from './screens/TownScreen';

// three.js is only downloaded when the player actually enters the alley.
const NgomaScreen = lazy(() => import('./screens/NgomaScreen'));

type Screen = 'home' | 'town' | 'ngoma' | 'hero' | 'missions';

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [screen, setScreen] = useState<Screen>('home');
  const [message, setMessage] = useState('');
  const timer = useRef(0);

  const toast = useCallback((text: string) => {
    setMessage(text);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setMessage(''), 3200);
  }, []);

  const refresh = useCallback(async () => {
    try {
      setSession(await api<Session>('/me'));
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) setSession(null);
      else toast((error as Error).message);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const setProfile = useCallback((profile: Profile) => {
    setSession((current) => current && { ...current, profile });
  }, []);

  const back = useCallback(() => {
    setScreen('home');
    void refresh();
  }, [refresh]);

  if (loading) return <div className="center-page">Đang mở phố…</div>;

  let content;
  if (!session) {
    content = <AuthScreen onSignedIn={refresh} toast={toast} />;
  } else {
    const props = { session, setProfile, toast, back };
    if (screen === 'town') content = <TownScreen {...props} />;
    else if (screen === 'hero') content = <HeroScreen {...props} />;
    else if (screen === 'missions') content = <MissionsScreen {...props} />;
    else if (screen === 'ngoma') {
      content = (
        <Suspense fallback={<div className="center-page">Đang vào Ngõ Ma…</div>}>
          <NgomaScreen {...props} />
        </Suspense>
      );
    } else {
      content = (
        <Home
          session={session}
          open={setScreen}
          logout={async () => {
            await api('/auth/logout', {}).catch(() => undefined);
            setSession(null);
          }}
        />
      );
    }
  }

  return (
    <>
      {content}
      {message && (
        <div className="toast" role="status">
          {message}
        </div>
      )}
    </>
  );
}

function Home({ session, open, logout }: { session: Session; open: (s: Screen) => void; logout: () => void }) {
  const { user, profile } = session;
  const hero = profile.heroes[profile.character];
  const character = CHARACTERS[profile.character];
  const claimable = MISSIONS.filter((m) => !isClaimed(profile, m) && missionProgress(profile, m) >= m.goal).length;

  return (
    <main className="page">
      <header className="home-head">
        <div className="avatar" style={{ background: character.color }}>
          {character.icon}
        </div>
        <div className="grow">
          <strong>{user.displayName}</strong>
          <div className="muted">
            {character.name} · Cấp {hero.rank} {'★'.repeat(hero.stars)}
          </div>
        </div>
        <button className="ghost small" onClick={logout}>
          Đăng xuất
        </button>
      </header>

      <div className="resources">
        <span>🔮 {profile.inventory.stones}</span>
        <span>📘 {profile.inventory.books}</span>
        <span>🎴 EXP {profile.inventory.exp}</span>
        <span>🃏 {profile.inventory.cards}</span>
        <span>🛡️ {profile.inventory.charms}</span>
        {profile.jewel && <span>{JEWELS[profile.jewel].icon}</span>}
        {profile.pet && <span>{PETS[profile.pet].icon}</span>}
      </div>

      <h1 className="title">
        Tỷ Phú Góc Phố
        <small>&amp; Ngõ Ma</small>
      </h1>

      <button className="mode town-mode" onClick={() => open('town')}>
        <span className="mode-icon">🎲</span>
        <span>
          <strong>Phố Thị</strong>
          <small>Cờ tỷ phú 32 ô · 1 xúc xắc · 24 vòng</small>
        </span>
      </button>
      <button className="mode ghost-mode" onClick={() => open('ngoma')}>
        <span className="mode-icon">👻</span>
        <span>
          <strong>Ngõ Ma</strong>
          <small>Tìm Xúc Xắc Bị Nguyền, né hồn ma, thoát thân</small>
        </span>
      </button>

      <div className="row">
        <button className="grow" onClick={() => open('hero')}>
          🧑‍🎤 Nhân vật &amp; Kho đồ
        </button>
        <button className="grow" onClick={() => open('missions')}>
          📜 Nhiệm vụ {claimable > 0 && <b className="badge">{claimable}</b>}
        </button>
      </div>
    </main>
  );
}
