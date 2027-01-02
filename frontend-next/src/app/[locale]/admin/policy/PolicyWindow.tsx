'use client';

import { useCallback, useEffect, useState } from 'react';
import { errorText, useAdmin } from '../adminClient';
import s from '../admin.module.css';

type Status = 'pending' | 'approved' | 'dismissed';
interface Row {
  id: number;
  kind: 'news' | 'official';
  title: string;
  url: string;
  source: string | null;
  date: string | null;
  publicTitle: string | null;
  officialUrl: string | null;
  officialOrg: string | null;
  effectiveOn: string | null;
}
const TABS: Array<[Status, string]> = [
  ['pending', '확인할 것'],
  ['approved', '실은 것'],
  ['dismissed', '버린 것'],
];

export default function PolicyWindow() {
  const { call, publish, role } = useAdmin();
  const [tab, setTab] = useState<Status>('pending');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    (t: Status) =>
      call<Row[]>(`admin/policy-updates?status=${t}`)
        .then(setRows)
        .catch((e: unknown) => setNote({ ok: false, text: errorText(e) })),
    [call],
  );
  useEffect(() => {
    if (role === 'admin') void load(tab);
  }, [load, tab, role]);

  async function act(path: string, json: unknown, text: string) {
    setBusy(true);
    setNote(null);
    try {
      await call(`admin/policy-updates/${path}`, { method: 'PUT', json });
      await publish();
      setNote({ ok: true, text });
      setOpen(null);
      await load(tab);
    } catch (e) {
      setNote({ ok: false, text: errorText(e) });
    } finally {
      setBusy(false);
    }
  }

  if (role !== 'admin') return <p className={s.error}>이 화면을 쓸 권한이 없습니다.</p>;
  return (
    <>
      <div className={s.row} role="tablist">
        {TABS.map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            className={s.plain}
            onClick={() => {
              setRows(null);
              setOpen(null);
              setTab(k);
            }}
          >
            {label}
            {tab === k && rows ? ` (${rows.length})` : ''}
          </button>
        ))}
        <button
          type="button"
          className={s.plain}
          disabled={busy}
          onClick={() => {
            if (confirm('「한국의 중독정책」 화면의 수치와 설명을 모두 원문과 맞추어 보았습니까? 확인을 누르면 마지막 점검 날짜가 오늘로 바뀝니다.'))
              void act('reviewed', {}, '마지막 점검 날짜를 오늘로 바꾸었습니다.');
          }}
        >
          분기 점검 마침
        </button>
      </div>
      {note && (
        <p role={note.ok ? 'status' : 'alert'} className={note.ok ? s.done : s.error}>
          {note.text}
        </p>
      )}
      {!rows ? (
        <p className="status-note">불러오는 중입니다.</p>
      ) : rows.length === 0 ? (
        <p className="status-note">목록이 비어 있습니다.</p>
      ) : (
        <ul className={s.versions}>
          {rows.map((r) => (
            <li key={r.id}>
              <div>
                <a href={r.url} target="_blank" rel="noopener noreferrer" className="ext-link">
                  {r.title}
                </a>
                <p className={s.small}>
                  {[r.kind === 'news' ? '중독뉴스 기사' : '공식 화면', r.source, r.date].filter(Boolean).join(' · ')}
                  {r.publicTitle && tab === 'approved' ? ` · 화면 글: ${r.publicTitle}` : ''}
                </p>
              </div>
              <div className={s.row}>
                {tab === 'pending' ? (
                  <>
                    <button type="button" className={s.plain} onClick={() => setOpen(open === r.id ? null : r.id)}>
                      확인하고 싣기
                    </button>
                    <button type="button" className={s.plain} disabled={busy} onClick={() => void act(String(r.id), { decision: 'dismiss' }, '버렸습니다.')}>
                      버리기
                    </button>
                  </>
                ) : (
                  <button type="button" className={s.plain} disabled={busy} onClick={() => void act(String(r.id), { decision: 'pending' }, '확인할 것으로 되돌렸습니다.')}>
                    {tab === 'approved' ? '화면에서 내리기' : '다시 확인하기'}
                  </button>
                )}
              </div>
              {open === r.id && (
                <form
                  className={s.form}
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget);
                    void act(
                      String(r.id),
                      { decision: 'approve', ...Object.fromEntries(f.entries()) },
                      '「한국의 중독정책」 화면에 실었습니다.',
                    );
                  }}
                >
                  <label>
                    화면에 실을 글(한 문장)
                    <input name="publicTitle" required className="search-input" defaultValue={r.kind === 'official' ? r.title : ''} />
                  </label>
                  <label>
                    정부 원문 주소(go.kr · korea.kr · assembly.kr)
                    <input name="officialUrl" type="url" required className="search-input" defaultValue={r.kind === 'official' ? r.url : ''} />
                  </label>
                  <label>
                    기관 이름
                    <input name="officialOrg" required className="search-input" defaultValue={r.kind === 'official' ? (r.source ?? '') : ''} />
                  </label>
                  <label>
                    시행일이나 발표일
                    <input name="effectiveOn" type="date" required className="search-input" defaultValue={r.date ?? ''} />
                  </label>
                  <button type="submit" className="btn-submit" disabled={busy}>
                    싣기
                  </button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
