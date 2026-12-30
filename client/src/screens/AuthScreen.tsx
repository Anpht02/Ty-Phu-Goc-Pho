import { useState, type FormEvent } from 'react';
import { api } from '../api';

type Mode = 'login' | 'register' | 'verify' | 'forgot' | 'reset';

const TITLES: Record<Mode, string> = {
  login: 'Đăng nhập',
  register: 'Tạo tài khoản',
  verify: 'Xác nhận Gmail',
  forgot: 'Quên mật khẩu',
  reset: 'Đặt lại mật khẩu',
};

export function AuthScreen({ onSignedIn, toast }: { onSignedIn: () => Promise<void>; toast: (m: string) => void }) {
  const [mode, setMode] = useState<Mode>('login');
  const [form, setForm] = useState({ email: '', password: '', displayName: '', code: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const field = (key: keyof typeof form) => ({
    value: form[key],
    onChange: (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value }),
    required: true,
  });

  const go = (next: Mode) => {
    setError('');
    setForm((f) => ({ ...f, code: '', password: next === 'verify' ? f.password : '' }));
    setMode(next);
  };

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const { email, password, displayName, code } = form;
    try {
      if (mode === 'login') {
        await api('/auth/login', { email, password });
        await onSignedIn();
      } else if (mode === 'register') {
        await api('/auth/register', { email, password, displayName });
        toast('Đã gửi mã 6 số tới Gmail của bạn');
        go('verify');
      } else if (mode === 'verify') {
        await api('/auth/verify', { email, code });
        await onSignedIn();
      } else if (mode === 'forgot') {
        await api('/auth/forgot', { email });
        toast('Nếu email đã đăng ký, mã đã được gửi');
        go('reset');
      } else {
        await api('/auth/reset', { email, code, password });
        await onSignedIn();
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const needsCode = mode === 'verify' || mode === 'reset';

  return (
    <main className="page auth">
      <h1 className="title">
        Tỷ Phú Góc Phố
        <small>&amp; Ngõ Ma</small>
      </h1>
      <form className="card" onSubmit={submit}>
        <h2>{TITLES[mode]}</h2>

        {mode === 'register' && (
          <label>
            Tên trong game
            <input {...field('displayName')} minLength={2} maxLength={24} autoComplete="nickname" />
          </label>
        )}
        {!needsCode && (
          <label>
            Gmail
            <input {...field('email')} type="email" autoComplete="email" placeholder="ten@gmail.com" />
          </label>
        )}
        {needsCode && (
          <>
            <p className="muted">Nhập mã 6 số gửi tới {form.email}. Kiểm tra cả thư rác.</p>
            <label>
              Mã xác nhận
              <input
                {...field('code')}
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="\d{6}"
                maxLength={6}
                className="code"
              />
            </label>
          </>
        )}
        {(mode === 'login' || mode === 'register' || mode === 'reset') && (
          <label>
            {mode === 'reset' ? 'Mật khẩu mới' : 'Mật khẩu'}
            <input
              {...field('password')}
              type="password"
              minLength={mode === 'login' ? 1 : 8}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            />
          </label>
        )}

        {error && <p className="error">{error}</p>}
        <button className="primary" disabled={busy}>
          {busy ? 'Đang xử lý…' : TITLES[mode]}
        </button>

        <div className="links">
          {mode === 'login' && (
            <>
              <button type="button" className="link" onClick={() => go('register')}>
                Tạo tài khoản mới
              </button>
              <button type="button" className="link" onClick={() => go('forgot')}>
                Quên mật khẩu?
              </button>
            </>
          )}
          {mode !== 'login' && (
            <button type="button" className="link" onClick={() => go('login')}>
              ← Về đăng nhập
            </button>
          )}
        </div>
      </form>
    </main>
  );
}
