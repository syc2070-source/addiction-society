'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from '@/i18n/navigation';
import { focusQuery } from '@/lib/countryFocus';
import type { GlobeDataset } from '@/lib/countryPages';
import { scopeBrief, scopeFull } from '@/lib/storeText';
import { fingerprint } from '@/lib/storeTextEn';
import styles from './countries.module.css';

/**
 * 지구본을 이 사이트에 다는 얇은 껍데기 (SOC-ADDICT-1 ■4 · SOC-ADDICT-2 ■3 · ■4).
 * 그리는 일은 모두 src/globe/addict-globe.mjs(틀에 기대지 않는 한 파일 · 정본)가 한다 — 여기는 모양 파일 받기 ·
 * 분야와 지표 고르기 · 누른 나라로 가기뿐.
 * 가볍게 뜨기: 지구본 코드는 화면이 뜬 뒤에 불러온다(dynamic import). 뜨기 전에는 같은 크기의 둥근 자리를 잡아
 * 화면이 밀리지 않는다. 대문(variant home)과 /countries(variant page)가 같이 쓴다 — 두 곳 모두 부른 쪽의 격자
 * (text · controls · more · globe 자리)에 고르는 칸과 지구본을 바로 끼운다.
 */

export interface GlobeLabels {
  aria: string;
  noData: string;
  field: string;
  indicator: string;
  none: string;
  many: string;
  single: string;
  partial: string;
  /** 범위 글을 싣지 못할 때(영어 화면) 안내 칸에 적는 풀이 */
  partialNote: string;
  open: string;
  loading: string;
  failed: string;
  valuesFailed: string;
}

interface Globe {
  setData(next: unknown): void;
  destroy(): void;
}

export default function CountriesGlobe({
  locale,
  shapesUrl,
  pointsUrl,
  datasets,
  linkable,
  labels,
  scopes,
  variant = 'page',
  maxWidth = 440,
}: {
  locale: string;
  shapesUrl: string;
  /** 110m 모양에 없는 작은 나라의 점 */
  pointsUrl: string;
  datasets: GlobeDataset[];
  /** 나라 페이지가 있는 나라(ISO3) */
  linkable: string[];
  labels: GlobeLabels;
  /** 영어 화면의 범위 글 — 열쇠는 한국어 범위 글의 지문 · 없으면 「일부만 잰 값」 알림만 */
  scopes?: Record<string, string>;
  variant?: 'page' | 'home';
  /** 지구본의 가장 큰 너비(px) */
  maxWidth?: number;
}) {
  const mount = useRef<HTMLDivElement>(null);
  const globe = useRef<Globe | null>(null);
  const router = useRouter();
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [valuesFailed, setValuesFailed] = useState(false);
  const groups = useMemo(() => [...new Set(datasets.map((d) => d.group))], [datasets]);
  const [group, setGroup] = useState(groups[0] ?? '');
  const inGroup = datasets.filter((d) => d.group === group);
  const [key, setKey] = useState(inGroup[0]?.key ?? '');
  const linkSet = useMemo(() => new Set(linkable), [linkable]);
  // 지금 고른 벌의 분야와 지표 — 나라를 누르면 나라 페이지 주소에 붙여 보낸다(SOC-ADDICT-3 ■2)
  const picked = useRef('');
  useEffect(() => {
    const d = datasets.find((x) => x.key === key) ?? datasets.find((x) => x.group === group);
    picked.current = focusQuery(d?.field, d && d.key === key ? d.ind : null);
  }, [datasets, key, group]);

  useEffect(() => {
    let live = true;
    const json = (url: string) =>
      fetch(url).then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))));
    Promise.all([
      import('@/globe/addict-globe.mjs'),
      json(shapesUrl),
      // 점 파일은 못 받아도 지구본은 뜬다(작은 나라만 빠진다)
      json(pointsUrl).catch(() => ({ points: [] })),
    ])
      .then(([mod, shapes, small]) => {
        if (!live || !mount.current) return;
        const hrefFor = (iso3: string) => `${locale === 'ko' ? '' : `/${locale}`}/countries/${iso3}${picked.current}`;
        globe.current = mod.createGlobe(mount.current, {
          shapes,
          points: (small as { points?: unknown[] }).points ?? [],
          locale,
          maxWidth,
          linkable: (iso3: string) => linkSet.has(iso3),
          hrefFor,
          onPick: (iso3: string) => router.push(`/countries/${iso3}${picked.current}`),
          // 범위 글(대상)은 한국어다 — 영어 화면은 옮긴 글을 보이고, 없으면 「일부만 잰 값」 알림만 보인다
          scopeText: (scope: string) => scopeFull(locale === 'ko' ? scope : (scopes?.[fingerprint(scope)] ?? '')),
          scopeBrief: (scope: string) => scopeBrief(locale === 'ko' ? scope : (scopes?.[fingerprint(scope)] ?? '')),
          labels: {
            aria: labels.aria,
            noData: labels.noData,
            partial: labels.partial,
            partialNote: labels.partialNote,
            open: labels.open,
          },
        }) as Globe;
        setState('ready');
      })
      .catch(() => live && setState('failed'));
    return () => {
      live = false;
      globe.current?.destroy();
      globe.current = null;
    };
    // 처음 한 번만 짓는다 — 고른 지표는 아래 효과가 넘긴다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shapesUrl, pointsUrl, locale]);

  useEffect(() => {
    if (state !== 'ready' || !globe.current) return;
    const d = datasets.find((x) => x.key === key);
    if (!d) {
      globe.current.setData(null);
      return;
    }
    let live = true;
    const paint = (values: Record<string, unknown>) =>
      live &&
      globe.current?.setData({
        title: d.title,
        unit: d.unit,
        valueLabel: d.valueLabel,
        note: d.note,
        categories: d.categories,
        values,
        notes: d.notes,
      });
    if (d.values) {
      paint(d.values);
    } else if (d.url) {
      fetch(d.url)
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
        .then((body: { values?: Record<string, unknown> }) => {
          if (!live) return;
          setValuesFailed(false);
          paint(body.values ?? {});
        })
        .catch(() => {
          if (!live) return;
          setValuesFailed(true);
          globe.current?.setData(null);
        });
    }
    return () => {
      live = false;
    };
  }, [state, key, datasets]);

  const option = (d: GlobeDataset) => (
    <option key={d.key} value={d.key}>
      {d.label}
    </option>
  );
  const all = inGroup.filter((d) => d.bucket === 'all');
  const many = inGroup.filter((d) => d.bucket === 'many');
  const single = inGroup.filter((d) => d.bucket === 'single');

  return (
    <div className={styles.globeHome} data-variant={variant}>
      {datasets.length > 0 && (
        <div className={styles.globeControls}>
          <label>
            <span>{labels.field}</span>
            <select
              className="filter-select"
              value={group}
              onChange={(e) => {
                setGroup(e.target.value);
                // 분야를 고르면 먼저 그 분야의 자료가 있는 나라 모두를 칠한다(그 분야의 첫 벌)
                setKey(datasets.find((d) => d.group === e.target.value)?.key ?? '');
              }}
            >
              {groups.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>{labels.indicator}</span>
            <select className="filter-select" value={key} onChange={(e) => setKey(e.target.value)}>
              {all.map(option)}
              {many.length > 0 && <optgroup label={labels.many}>{many.map(option)}</optgroup>}
              {single.length > 0 && <optgroup label={labels.single}>{single.map(option)}</optgroup>}
              <option value="">{labels.none}</option>
            </select>
          </label>
        </div>
      )}
      <div className={styles.globeStage}>
        {state !== 'ready' && (
          <div className={styles.globePlaceholder} style={{ maxWidth }} data-variant={variant} role="status">
            <span>{state === 'failed' ? labels.failed : labels.loading}</span>
          </div>
        )}
        <div ref={mount} className={styles.globeMount} data-ready={state === 'ready'} />
        {valuesFailed && <p className="status-note">{labels.valuesFailed}</p>}
      </div>
    </div>
  );
}
