'use client';

import { useCallback, useEffect, useState } from 'react';
import { BASE_INTRO, type Intro } from '@/lib/writings';
import type { WritingPage } from '@/lib/writingBlocks';
import { API, errorText, useAdmin } from '../adminClient';
import s from '../admin.module.css';

interface Version {
  id: number;
  title: string;
  createdAt: string;
}
const toPage = (x: Intro): WritingPage => ({ title: x.ko, part: null, blocks: [{ t: 'p', s: x.en }] });

/** 소개 글 고치기 (SOC-ADDICT-13 ■4) — 대문 · 중독사회론 · 차례 화면 · 공유용 설명에 함께 쓰인다. 저장할 때마다 이전 글이 남는다. */
export default function IntroBox({ w }: { w: 'book' | 'gambling-policy' }) {
  const { call, publish } = useAdmin();
  const [text, setText] = useState<Intro | null>(null);
  const [from, setFrom] = useState<number | null>(null);
  const [versions, setVersions] = useState<Version[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    const [res, list] = await Promise.all([
      fetch(`${API}/api/writings/${w}/intro`, { cache: 'no-store' }),
      call<Version[]>(`admin/writings/${w}/intro/versions`),
    ]);
    if (!res.ok && res.status !== 404) throw new Error('소개 글을 불러오지 못했습니다. 잠시 뒤 다시 해 주세요.');
    const v = res.ok ? ((await res.json()) as WritingPage & { version: number }) : null;
    const first = v?.blocks[0];
    setText(v ? { ko: v.title, en: first && 's' in first ? first.s : '' } : BASE_INTRO[w]);
    setFrom(v?.version ?? null);
    setVersions(list);
  }, [w, call]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 받아 온 뒤에만 바뀐다
    load().catch((e: unknown) => setNote({ ok: false, text: errorText(e) }));
  }, [load]);

  async function run(f: () => Promise<unknown>, done: string) {
    setBusy(true);
    setNote(null);
    try {
      await f();
      const shown = await publish();
      await load();
      setNote({ ok: true, text: `${done} ${shown ? '사이트에도 실렸습니다.' : '1분 안에 사이트에 실립니다.'}` });
    } catch (e) {
      setNote({ ok: false, text: errorText(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className={s.intro}
      data-intro={w}
      onSubmit={(e) => {
        e.preventDefault();
        if (!text) return;
        const page = toPage({ ko: text.ko.trim(), en: text.en.trim() });
        void run(
          () => call(`admin/writings/${w}`, { method: 'PUT', json: { action: 'edit', items: [{ slug: 'intro', page, base: toPage(BASE_INTRO[w]), from }] } }),
          '저장했습니다.',
        );
      }}
    >
      <h3 className={s.small}>소개 글</h3>
      {text && (
        <>
          <label>
            한국어
            <textarea name="ko" className="search-input" rows={3} maxLength={300} required value={text.ko} onChange={(e) => setText({ ...text, ko: e.target.value })} />
          </label>
          <label>
            영어
            <textarea name="en" className="search-input" rows={3} maxLength={500} required value={text.en} onChange={(e) => setText({ ...text, en: e.target.value })} />
          </label>
          <div className={s.row}>
            <button type="submit" className="btn-submit" disabled={busy}>
              소개 글 저장
            </button>
          </div>
        </>
      )}
      {note && (
        <p role={note.ok ? 'status' : 'alert'} className={note.ok ? s.done : s.error}>
          {note.text}
        </p>
      )}
      {versions.length > 1 && (
        <details>
          <summary>이전 소개 글</summary>
          <ul className={s.pages}>
            {versions.map((v) => (
              <li key={v.id}>
                <span>
                  {v.title}
                  <span className={s.small}> · {new Date(v.createdAt).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' })}</span>
                </span>
                {v.id === from ? (
                  <span className={s.small}>지금 글</span>
                ) : (
                  <button
                    type="button"
                    className={s.plain}
                    disabled={busy}
                    data-restore-intro={v.id}
                    onClick={() => void run(() => call(`admin/writings/versions/${v.id}/restore`, { method: 'POST' }), '되돌렸습니다.')}
                  >
                    이 글로 되돌리기
                  </button>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </form>
  );
}
