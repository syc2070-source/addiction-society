'use client';

import { useLayoutEffect, useReducer, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { EARLY_STYLE_ID, earlyFieldScript, fieldFocus, type FieldFocus } from '@/lib/countryFocus';
import styles from '../countries.module.css';

/**
 * 나라 페이지의 분야 묶음 (SOC-ADDICT-3 ■2).
 * 주소의 ?field=<분야 부호>&ind=<지표 부호> 를 읽는다(지구본이 붙여 보낸다):
 *   - 분야가 있으면 그 분야를 맨 위에 펼치고, 다른 분야는 그 아래에 접는다(제목을 누르면 펼쳐진다 · 제목 옆에 지표 수).
 *   - 그 분야에 이 나라 자료가 없으면 맨 위에 알리고 다른 분야를 모두 펼친다.
 *   - 분야가 없으면(나라 목록 · 바깥 고리) 모든 분야를 펼친다.
 * 페이지는 빌드 때 지은 정적 파일이라 주소의 물음표 뒤는 브라우저에서만 읽는다 — 서버가 지은 것은 「모두 펼침」이다.
 * 그래서 처음 그려지기 전에 짧은 글(earlyFieldScript)이 주소를 읽어 고른 분야만 펼친 꾸밈을 붙이고(SOC-ADDICT-4 ■5),
 * 화면이 깨어나 주소대로 다시 그린 바로 그때 그 꾸밈을 뗀다 — 모두 펼친 모습은 한 번도 보이지 않는다.
 * 분야의 속(표)은 서버가 지은 것을 그대로 받는다(접혀도 문서에는 남는다).
 */

export interface FieldSection {
  code: string;
  label: string;
  /** 이 나라의 그 분야 지표 줄 수 */
  rows: number;
  body: ReactNode;
}

export interface FieldSectionLabels {
  /** 분야 단추 줄의 이름(읽어 주는 글) */
  nav: string;
  all: string;
  /** 「지표 {n}개」 — {n} 자리에 수 */
  count: string;
  /** 「이 나라는 이 분야의 자료가 아직 없습니다」 */
  none: string;
}

const EVENT = 'addict-field-change';
const subscribe = (fn: () => void) => {
  window.addEventListener('popstate', fn);
  window.addEventListener(EVENT, fn);
  return () => {
    window.removeEventListener('popstate', fn);
    window.removeEventListener(EVENT, fn);
  };
};
const search = () => window.location.search;
const noSearch = () => '';

export default function FieldSections({ sections, labels }: { sections: FieldSection[]; labels: FieldSectionLabels }) {
  const query = useSyncExternalStore(subscribe, search, noSearch);
  const focus: FieldFocus = fieldFocus(
    query,
    sections.map((s) => ({ code: s.code, rows: s.rows })),
  );
  // 깨어날 때(서버가 지은 「모두 펼침」)와 지구본에서 넘어온 순간, 화면에 그려지기 전에 주소를 다시 읽는다
  const [, reread] = useReducer((n: number) => n + 1, 0);
  useLayoutEffect(() => {
    if (search() !== query) reread();
    else document.getElementById(EARLY_STYLE_ID)?.remove();
  }, [query]);
  // 손으로 펼치거나 접은 것 — 분야를 바꾸면 처음으로
  const [manual, setManual] = useState<{
    key: string;
    open: Record<string, boolean>;
  }>({ key: '', open: {} });
  const open = manual.key === query ? manual.open : {};
  const isOpen = (code: string) => open[code] ?? focus.open.includes(code);
  const root = useRef<HTMLDivElement>(null);

  // 지구본에서 고른 지표의 줄에 표시(그 줄은 서버가 지은 표 안에 있다)
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const marked: Element[] = [];
    if (focus.indicator) {
      for (const row of el.querySelectorAll('tr[data-ind]')) {
        if (row.getAttribute('data-ind') === focus.indicator) {
          row.setAttribute('data-picked', 'true');
          marked.push(row);
        }
      }
    }
    return () => marked.forEach((row) => row.removeAttribute('data-picked'));
  }, [focus.indicator, query]);

  const choose = (code: string | null) => {
    const url = new URL(window.location.href);
    if (code) url.searchParams.set('field', code);
    else url.searchParams.delete('field');
    url.searchParams.delete('ind');
    window.history.replaceState(window.history.state, '', url);
    window.dispatchEvent(new Event(EVENT));
  };
  const toggle = (code: string) => setManual({ key: query, open: { ...open, [code]: !isOpen(code) } });

  const byCode = new Map(sections.map((s) => [s.code, s]));
  const ordered = focus.order.map((code) => byCode.get(code)!);
  const count = (n: number) => labels.count.replace('{n}', String(n));

  return (
    <div ref={root} className={styles.fields} data-fields>
      <script
        type={typeof window === 'undefined' ? 'text/javascript' : 'text/plain'}
        suppressHydrationWarning
        dangerouslySetInnerHTML={{ __html: earlyFieldScript(sections.map((s) => ({ code: s.code, rows: s.rows }))) }}
      />
      <nav className={styles.fieldNav} aria-label={labels.nav}>
        <button
          type="button"
          className={styles.fieldButton}
          data-field-button=""
          aria-pressed={focus.field === null}
          onClick={() => choose(null)}
        >
          {labels.all}
        </button>
        {sections.map((s) => (
          <button
            key={s.code}
            type="button"
            className={styles.fieldButton}
            data-field-button={s.code}
            aria-pressed={focus.field === s.code}
            onClick={() => choose(s.code)}
          >
            {s.label}
            <span className={styles.fieldCount}>{s.rows}</span>
          </button>
        ))}
      </nav>
      <p className={styles.notice} role="status" data-field-missing hidden={!focus.missing}>
        {labels.none}
      </p>
      {ordered.map((s) => {
        const shown = isOpen(s.code);
        return (
          <section
            key={s.code}
            className={styles.fieldBox}
            data-field={s.code}
            data-open={shown}
            data-picked-field={focus.field === s.code && !focus.missing ? 'true' : undefined}
          >
            <h2 className={styles.fieldHead}>
              <button
                type="button"
                className={styles.fieldToggle}
                aria-expanded={shown}
                aria-controls={`field-${s.code}`}
                onClick={() => toggle(s.code)}
              >
                <span className={styles.fieldMark} data-mark aria-hidden="true">
                  {shown ? '−' : '+'}
                </span>
                <span>{s.label}</span>
                <span className={styles.fieldRows}>{count(s.rows)}</span>
              </button>
            </h2>
            <div id={`field-${s.code}`} data-field-body hidden={!shown}>
              {s.body}
            </div>
          </section>
        );
      })}
      <span data-fields-end hidden />
    </div>
  );
}
