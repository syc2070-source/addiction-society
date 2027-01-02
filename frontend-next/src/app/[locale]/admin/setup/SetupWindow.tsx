'use client';

import { useEffect, useState } from 'react';
import { Link } from '@/i18n/navigation';
import { API, errorText } from '../adminClient';
import s from '../admin.module.css';

/** 비밀번호 정하기 (/admin/setup#…) — 주소의 # 뒤는 서버로 가는 방문 기록에 남지 않는다 */
export default function SetupWindow() {
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setToken(location.hash.slice(1));
  }, []);

  async function save(form: FormData) {
    const email = String(form.get('email') ?? '');
    const password = String(form.get('password') ?? '');
    if (password.length < 10) return setError('비밀번호는 10자 이상으로 정해 주세요.');
    if (password !== form.get('again')) return setError('두 칸의 비밀번호가 서로 다릅니다.');
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`${API}/api/auth/setup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, email, password }),
      });
      if (!res.ok) {
        const m = ((await res.json().catch(() => null)) as { message?: string | string[] } | null)?.message;
        const text = Array.isArray(m) ? m.join(' ') : m;
        throw new Error(text && /[가-힣]/.test(text) ? text : '비밀번호를 정하지 못했습니다. 이미 쓴 주소이거나 기한이 지난 주소입니다.');
      }
      history.replaceState(null, '', location.pathname);
      setDone(true);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  if (done)
    return (
      <p className={s.done} role="status">
        비밀번호를 정했습니다. 이제{' '}
        <Link href="/admin" className="ext-link">
          관리자 화면에 로그인
        </Link>
        할 수 있습니다.
      </p>
    );
  if (token === '') return <p className={s.error}>주소가 완전하지 않습니다. 안내 파일에 적힌 주소를 처음부터 끝까지 복사해 열어 주세요.</p>;
  return (
    <form
      className={s.form}
      onSubmit={(e) => {
        e.preventDefault();
        void save(new FormData(e.currentTarget));
      }}
    >
      <label>
        로그인에 쓸 이메일
        <input name="email" type="email" autoComplete="username" required className="search-input" />
      </label>
      <label>
        비밀번호(10자 이상)
        <input name="password" type="password" autoComplete="new-password" required className="search-input" />
      </label>
      <label>
        비밀번호 한 번 더
        <input name="again" type="password" autoComplete="new-password" required className="search-input" />
      </label>
      <button type="submit" className="btn-submit" disabled={busy || !token}>
        정하기
      </button>
      {error && (
        <p role="alert" className={s.error}>
          {error}
        </p>
      )}
    </form>
  );
}
