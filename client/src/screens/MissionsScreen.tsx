import { useState } from 'react';
import { MISSIONS, isClaimed, missionProgress, type Mission, type Profile } from '../../../shared/profile';
import { api, type ScreenProps } from '../api';
import { describeReward } from '../rewards';

const SECTIONS: { scope: Mission['scope']; title: string }[] = [
  { scope: 'day', title: 'Hằng ngày' },
  { scope: 'week', title: 'Hằng tuần' },
  { scope: 'once', title: 'Thành tựu' },
];

export function MissionsScreen({ session, setProfile, toast, back }: ScreenProps) {
  const { profile } = session;
  const [busy, setBusy] = useState(false);

  async function claimReward(mission: Mission) {
    setBusy(true);
    try {
      const data = await api<{ profile: Profile }>('/missions/claim', { id: mission.id });
      setProfile(data.profile);
      toast(describeReward(mission.reward));
    } catch (error) {
      toast((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="page">
      <header className="bar">
        <button className="ghost small" onClick={back}>
          ← Về
        </button>
        <h2>Nhiệm vụ</h2>
      </header>

      {SECTIONS.map(({ scope, title }) => (
        <section key={scope} className="card">
          <h3>{title}</h3>
          {MISSIONS.filter((m) => m.scope === scope).map((mission) => {
            const value = missionProgress(profile, mission);
            const claimed = isClaimed(profile, mission);
            return (
              <div key={mission.id} className="mission">
                <div className="grow">
                  <strong>{mission.title}</strong>
                  <small>{describeReward(mission.reward)}</small>
                  <progress value={value} max={mission.goal} />
                  <small className="muted">
                    {value}/{mission.goal}
                  </small>
                </div>
                <button
                  className={value >= mission.goal && !claimed ? 'primary small' : 'small'}
                  disabled={busy || claimed || value < mission.goal}
                  onClick={() => claimReward(mission)}
                >
                  {claimed ? '✓ Đã nhận' : 'Nhận'}
                </button>
              </div>
            );
          })}
        </section>
      ))}
    </main>
  );
}
