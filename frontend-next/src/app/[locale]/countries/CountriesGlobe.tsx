'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from '@/i18n/navigation';
import type { GlobeDataset } from '@/lib/countryPages';
import { createGlobe } from '@/globe/addict-globe.mjs';
import styles from './countries.module.css';

/**
 * 지구본을 이 사이트에 다는 얇은 껍데기 (SOC-ADDICT-1 ■4).
 * 그리는 일은 모두 src/globe/addict-globe.mjs(틀에 기대지 않는 한 파일 · 정본)가 한다 — 여기는 모양 파일 받기 ·
 * 분야와 지표 고르기 · 누른 나라로 가기뿐. 나라 목록은 서버가 이미 그렸으므로 이것이 뜨기 전에도, 못 떠도 보인다.
 */

export interface GlobeLabels {
  aria: string;
  noData: string;
  field: string;
  indicator: string;
  none: string;
  loading: string;
  failed: string;
  valuesFailed: string;
}

type Globe = ReturnType<typeof createGlobe>;

export default function CountriesGlobe({
  locale,
  shapesUrl,
  datasets,
  linkable,
  labels,
}: {
  locale: string;
  shapesUrl: string;
  datasets: GlobeDataset[];
  /** 나라 쪽이 있는 나라(ISO3) */
  linkable: string[];
  labels: GlobeLabels;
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

  useEffect(() => {
    let live = true;
    fetch(shapesUrl)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((shapes) => {
        if (!live || !mount.current) return;
        globe.current = createGlobe(mount.current, {
          shapes,
          locale,
          linkable: (iso3: string) => linkSet.has(iso3),
          onPick: (iso3: string) => router.push(`/countries/${iso3}`),
          // 모양 출처(Natural Earth) 줄은 서버가 쪽에 그려 둔다(지구본이 못 떠도 보이게) — 범례에는 겹쳐 적지 않는다
          labels: { aria: labels.aria, noData: labels.noData, source: '' },
        });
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
  }, [shapesUrl, locale]);

  useEffect(() => {
    if (state !== 'ready' || !globe.current) return;
    const d = datasets.find((x) => x.key === key);
    if (!d) {
      globe.current.setData(null);
      return;
    }
    let live = true;
    const paint = (values: Record<string, unknown>) =>
      live && globe.current?.setData({ title: `${d.group} · ${d.label}`, unit: d.unit, note: d.note, values });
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

  return (
    <div className={styles.globe}>
      {datasets.length > 0 && (
        <div className={styles.globeControls}>
          <label>
            <span>{labels.field}</span>
            <select
              className="filter-select"
              value={group}
              onChange={(e) => {
                setGroup(e.target.value);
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
              <option value="">{labels.none}</option>
              {inGroup.map((d) => (
                <option key={d.key} value={d.key}>
                  {d.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      <div ref={mount} className={styles.globeMount} />
      {state === 'loading' && <p className="status-note">{labels.loading}</p>}
      {state === 'failed' && <p className="status-note">{labels.failed}</p>}
      {valuesFailed && <p className="status-note">{labels.valuesFailed}</p>}
    </div>
  );
}
