'use client';

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { readToken, writeToken } from './review/ReviewWindow';
import s from './admin.module.css';

/** 관리자 화면이 함께 쓰는 로그인과 서버 부르기 (SOC-ADDICT-12 ■4). 로그인은 이 창이 열려 있는 동안만 남는다. */
export const API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

export class CallError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}
interface Admin {
  role: 'admin' | 'trial';
  call: <T>(path: string, init?: { method?: string; json?: unknown; body?: Blob; type?: string }) => Promise<T>;
  /** 저장한 것을 사이트에 바로 싣는다 */
  publish: () => Promise<boolean>;
  logout: () => void;
}
const Ctx = createContext<Admin | null>(null);
export const useAdmin = (): Admin => useContext(Ctx)!;

const messageOf = async (res: Response): Promise<string> => {
  const body = (await res.json().catch(() => null)) as { message?: string | string[] } | null;
  const m = Array.isArray(body?.message) ? body.message.join(' ') : body?.message;
  return m && /[가-힣]/.test(m) ? m : `서버가 요청을 처리하지 못했습니다(${res.status}).`;
};

export default function AdminGate({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [role, setRole] = useState<Admin['role'] | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** 쓰는 사이 로그인 시간이 끝남 — 쓰던 글은 그대로 두고 로그인만 다시 받는다 */
  const [expired, setExpired] = useState(false);

  const logout = useCallback(() => {
    writeToken(null);
    setToken(null);
    setRole(null);
  }, []);

  // 브라우저 저장소는 화면이 뜬 뒤에만 읽을 수 있다
  useEffect(() => {
    const saved = readToken();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setToken(saved);
    if (!saved) setReady(true);
  }, []);

  useEffect(() => {
    if (!token) return;
    let alive = true;
    fetch(`${API}/api/auth/me`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' })
      .then(async (res) => {
        const me = res.ok ? ((await res.json()) as { role?: string }) : null;
        if (!alive) return;
        if (me?.role === 'admin' || me?.role === 'trial') setRole(me.role);
        else {
          // 로그인은 됐지만 관리자가 아니거나 시간이 끝났다
          logout();
          setError(res.status === 401 ? '로그인 시간이 끝났습니다. 다시 로그인해 주세요.' : '관리자만 쓸 수 있는 화면입니다.');
        }
      })
      .catch(() => alive && setError('서버에 연결하지 못했습니다. 잠시 뒤 다시 열어 주세요.'))
      .finally(() => alive && setReady(true));
    return () => {
      alive = false;
    };
  }, [token, logout]);

  async function login(form: FormData) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`${API}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: form.get('email'), password: form.get('password') }),
      });
      if (res.status === 401) throw new Error('이메일이나 비밀번호가 맞지 않습니다.');
      if (!res.ok) throw new Error(await messageOf(res));
      const { accessToken } = (await res.json()) as { accessToken: string };
      writeToken(accessToken);
      setToken(accessToken);
      setExpired(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : '로그인하지 못했습니다.');
    } finally {
      setBusy(false);
    }
  }

  const call = useCallback<Admin['call']>(
    async (path, init = {}) => {
      const res = await fetch(`${API}/api/${path}`, {
        method: init.method ?? 'GET',
        cache: 'no-store',
        headers: {
          Authorization: `Bearer ${token}`,
          ...(init.json !== undefined ? { 'Content-Type': 'application/json' } : init.type ? { 'Content-Type': init.type } : {}),
        },
        body: init.json !== undefined ? JSON.stringify(init.json) : init.body,
      });
      if (res.status === 401) {
        setExpired(true);
        throw new CallError(401, '로그인 시간이 끝났습니다. 위에서 다시 로그인한 뒤 한 번 더 눌러 주세요. 쓰던 글은 그대로 있습니다.');
      }
      if (!res.ok) throw new CallError(res.status, await messageOf(res));
      const text = await res.text();
      return (text ? JSON.parse(text) : null) as never;
    },
    [token],
  );
  const publish = useCallback(
    () =>
      fetch('/api/revalidate/writings', { method: 'POST', headers: { Authorization: `Bearer ${token}` } })
        .then((r) => r.ok)
        .catch(() => false),
    [token],
  );

  if (!ready) return <p className="status-note">불러오는 중입니다.</p>;
  const loginForm = (
    <form
      className={s.form}
      onSubmit={(e) => {
        e.preventDefault();
        void login(new FormData(e.currentTarget));
      }}
    >
      <label>
        이메일
        <input name="email" type="email" autoComplete="username" required className="search-input" />
      </label>
      <label>
        비밀번호
        <input name="password" type="password" autoComplete="current-password" required className="search-input" />
      </label>
      <button type="submit" className="btn-submit" disabled={busy}>
        로그인
      </button>
      {error && (
        <p role="alert" className={s.error}>
          {error}
        </p>
      )}
    </form>
  );
  if (!token || !role) return loginForm;
  return (
    <Ctx.Provider value={{ role, call, publish, logout }}>
      <p className={s.bar}>
        <button type="button" className={s.plain} onClick={logout}>
          로그아웃
        </button>
      </p>
      {expired && loginForm}
      {children}
    </Ctx.Provider>
  );
}

export const errorText = (e: unknown): string => (e instanceof Error ? e.message : '처리하지 못했습니다.');
