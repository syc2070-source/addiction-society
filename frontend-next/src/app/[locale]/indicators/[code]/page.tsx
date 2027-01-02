import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import type { AppLocale } from '@/i18n/routing';
import { Link } from '@/i18n/navigation';
import { fetchIndicator, fetchReleases, type Observation } from '@/lib/api';
import ReleaseNote from '@/components/ReleaseNote';
import { isProvisional, monthName } from '@/lib/asOf';
import { corrections, isCorrected, yearAges } from '@/lib/observationText';
import { changeCells } from '@/lib/changeColumn';
import { seriesBreakYears, splitAtBreaks } from '@/lib/seriesBreaks';
import {
  definitionLabel,
  groupLabel,
  methodNoteLabel,
  observationNoteLabel,
  unitLabel,
} from '@/lib/enLabels';
import { indicatorType } from '@/lib/addictionTypes';
import { selfAlternates } from '@/lib/pageMeta';

/** 지표 상세 (/indicators/{code}) — 정의·읽는 법 + 추이(시계열 차트) + 분해 + 원본 딥링크(원칙3). */

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; code: string }>;
}): Promise<Metadata> {
  const { locale, code } = await params;
  const result = await fetchIndicator(code);
  if (result?.indicator) {
    const title =
      locale === 'en' && result.indicator.nameEn
        ? result.indicator.nameEn
        : result.indicator.nameKo;
    return { title, alternates: selfAlternates(locale, `/indicators/${encodeURIComponent(code)}`) };
  }
  const t = await getTranslations({ locale, namespace: 'indicatorsPage' });
  // 없는 코드 · API 장애: 제 canonical 을 달지 않고 색인 0(R24 리뷰 — 200 짜리 빈 쪽이 색인되지 않게)
  return { title: t('title'), robots: { index: false, follow: true } };
}

/** 관측치 정렬(기간 오름차순) */
function byPeriod(a: Observation, b: Observation) {
  return a.period.localeCompare(b.period);
}

/**
 * 전체 시계열(qualifier='total')로 초소형 SVG 라인차트. 2점 이상일 때만 호출.
 * SOC-R6 ■2: 조사 설계 변경 해(breakYears)에서 실선을 끊고 토막 사이를 점선으로 잇는다.
 */
function Sparkline({
  series,
  breakYears,
}: {
  series: Observation[];
  breakYears?: number[] | null;
}) {
  const W = 560;
  const H = 180;
  const PAD = 28;
  const vals = series.map((o) => Number(o.value));
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const span = max - min || 1;
  const n = series.length;
  const x = (i: number) => PAD + (i * (W - 2 * PAD)) / (n - 1);
  const y = (v: number) => H - PAD - ((v - min) / span) * (H - 2 * PAD);
  const pt = (i: number) => `${x(i)},${y(vals[i])}`;
  const segs = splitAtBreaks(
    series.map((o) => o.period),
    breakYears,
  );

  return (
    <svg
      className="spark"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      preserveAspectRatio="xMidYMid meet"
    >
      {segs.slice(1).map((seg, k) => (
        <polyline
          key={`b${seg[0]}`}
          className="spark-break"
          points={`${pt(segs[k][segs[k].length - 1])} ${pt(seg[0])}`}
        />
      ))}
      {segs
        .filter((seg) => seg.length > 1)
        .map((seg) => (
          <polyline
            key={`s${seg[0]}`}
            className="spark-line"
            points={seg.map(pt).join(' ')}
            fill="none"
          />
        ))}
      {series.map((o, i) => {
        const cx = x(i);
        const cy = y(Number(o.value));
        return (
          <g key={o.id}>
            <circle className="spark-dot" cx={cx} cy={cy} r={3.5} />
            <text className="spark-val" x={cx} y={cy - 8} textAnchor="middle">
              {o.value}
            </text>
            <text
              className="spark-x"
              x={cx}
              y={H - 8}
              textAnchor="middle"
            >
              {o.period}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export default async function IndicatorDetailPage({
  params,
}: PageProps<'/[locale]/indicators/[code]'>) {
  const { locale, code } = await params;
  setRequestLocale(locale);
  const l = locale as AppLocale;

  const t = await getTranslations('indicatorsPage');
  const tc = await getTranslations('common');
  // 안에서 쓰는 분야 부호 대신 중독 유형의 이름(SOC-ADDICT-4 ■4)
  const ta = await getTranslations('addictionType');
  const tr = await getTranslations('releases');
  const [result, releases] = await Promise.all([fetchIndicator(code), fetchReleases()]);
  const pending = releases?.items.find((r) => r.code === result?.indicator.code);
  // 값 옆의 말 — 그 해만 다른 대상 나이 · 잠정
  const beside = (o: Observation) =>
    [yearAges(o, l), isProvisional(o) ? tr('provisional') : null].filter(Boolean).map((s) => ` (${s})`).join('');
  const indicator = result?.indicator ?? null;
  const observations = result?.observations ?? [];

  const totalSeries = observations
    .filter((o) => o.qualifier === 'total')
    .sort(byPeriod);
  const decomposed = observations
    .filter((o) => o.qualifier && o.qualifier !== 'total')
    .sort(byPeriod);

  // 분해: qualifier별로 묶기 ('group=남학생' → '남학생')
  const qualLabel = (q: string) =>
    q === 'total' ? t('qualTotal') : groupLabel(q.replace(/^group=/, ''), l);
  const groups = new Map<string, Observation[]>();
  for (const o of decomposed) {
    const key = o.qualifier ?? 'total';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(o);
  }

  // 「앞 해 대비」 — 한국어의 「명」만 수에 붙이고 나머지 단위는 띄운다
  const unitText = indicator?.unit ? unitLabel(indicator.unit, l) : '';
  const changes = changeCells(
    observations,
    indicator?.breakYears,
    indicator?.unit,
    unitText && (unitText === '명' ? unitText : ` ${unitText}`),
  );
  // 사람 수는 세 자리마다 쉼표 — 옆의 「앞 해 대비」와 같은 꼴
  const valueText = (v: string) =>
    indicator?.unit === '명' ? `${Number(v).toLocaleString('en-US')}${unitText === '명' ? '명' : ` ${unitText}`}` : `${v}${unitText ? ` ${unitText}` : ''}`;
  const changeCell = (o: Observation) => {
    const c = changes.get(o.id);
    if (!c || c.kind === 'none') return null;
    if (c.kind === 'break') return <small className="cell-small">{t('notCompared')}</small>;
    return (
      <>
        {c.text}
        {c.from && <small className="cell-small">{t('changeFrom', { period: c.from })}</small>}
      </>
    );
  };

  const hasTrend = totalSeries.length >= 2;
  // 회차마다 조사대상(note)이 다르면 추이 비교에 주의가 필요하다(AS-PDF-RUN).
  // 확정값으로 고친 줄의 새 단서(쪽 · 책 이름)도 마찬가지다
  // 잠정치라는 단서는 조사대상이 달라진 것이 아니다 — 비교 주의에서 뺀다
  const seriesNotes = new Set(
    totalSeries.filter((o) => !isProvisional(o) && !isCorrected(o)).map((o) => o.note ?? '').filter(Boolean),
  );
  const seriesBreak = hasTrend && seriesNotes.size > 1;
  // SOC-R6 ■2: 지표 메타의 조사 설계 변경 해 중 이 시계열 안에 드는 것
  const designBreaks = hasTrend
    ? seriesBreakYears(
        totalSeries.map((o) => o.period),
        indicator?.breakYears,
      )
    : [];

  return (
    <main className="page-container page-boxes">
      <div className="page-header">
        <Link href="/indicators" className="ext-link">
          {t('backToList')}
        </Link>

        {!result ? (
          <p className="status-note">{tc('unavailable')}</p>
        ) : !indicator ? (
          <p className="status-note">{t('notFound')}</p>
        ) : (
          <>
            <div className="page-kicker" style={{ marginTop: 'var(--space-2)' }}>
              {[
                indicatorType(indicator.code) && ta(indicatorType(indicator.code)!),
                indicator.unit && unitLabel(indicator.unit, l),
              ]
                .filter(Boolean)
                .join(' · ')}
            </div>
            <h1 className="page-title">
              {l === 'en' && indicator.nameEn
                ? indicator.nameEn
                : indicator.nameKo}
            </h1>
            {pending && (
              <ReleaseNote item={pending} locale={l} className="release-note" linkClassName="ext-link" />
            )}
          </>
        )}
      </div>

      {indicator && (
          <>
            {/* 정의 + 이 지표 읽는 법 */}
            <section className="report-section">
              <h2>{t('definition')}</h2>
              <p>{definitionLabel(indicator, l)}</p>
              <h3 className="read-guide-title">{t('readGuide')}</h3>
              {methodNoteLabel(indicator, l) ? (
                <p className="list-item-meta">
                  {methodNoteLabel(indicator, l)}
                </p>
              ) : null}
              {!hasTrend && (
                <p className="status-note">{t('trendPending')}</p>
              )}
            </section>

            {/* 추이(시계열) */}
            {hasTrend && (
              <section className="report-section">
                <h2>{t('trend')}</h2>
                {/*
                  회차 간 조사대상이 다르면 추이선을 그대로 읽으면 안 된다
                  (AS-PDF-RUN). 예: kcgp 청소년 도박 실태조사는 고3·초등 포함
                  여부가 회차마다 달라 급감·급증처럼 보이는 구간이 생긴다.
                  선을 감추는 대신 경고를 붙인다 — 숨기면 정보가 사라지고,
                  경고 없이 그리면 오독을 부른다.
                */}
                {seriesBreak && (
                  <p className="status-note">{t('comparabilityWarning')}</p>
                )}
                <Sparkline
                  series={totalSeries}
                  breakYears={indicator.breakYears}
                />
                {totalSeries.some((o) => beside(o)) && (
                  <p className="status-note">
                    {totalSeries.filter((o) => beside(o)).map((o) => `${o.period} ${o.value}${indicator.unit ? unitLabel(indicator.unit, l) : ''}${beside(o)}`).join(' · ')}
                  </p>
                )}
                {designBreaks.length > 0 && (
                  <p className="status-note">
                    {tc('designChange', { years: designBreaks.join(' · ') })}
                  </p>
                )}
                {seriesBreak && (
                  <ul className="series-notes">
                    {totalSeries
                      .filter((o) => observationNoteLabel(indicator.code, o, l))
                      .map((o) => (
                        <li key={o.id}>
                          <b>{o.period}</b>{' '}
                          {observationNoteLabel(indicator.code, o, l)}
                        </li>
                      ))}
                  </ul>
                )}
              </section>
            )}

            {/* 분해 */}
            {groups.size > 0 && (
              <section className="report-section">
                <h2>{t('breakdown')}</h2>
                <div style={{ overflowX: 'auto' }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>{t('colGroup')}</th>
                        <th>{t('colPeriod')}</th>
                        <th>{t('colValue')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...groups.entries()].flatMap(([q, rows]) =>
                        rows.map((o) => (
                          <tr key={o.id}>
                            <td>{qualLabel(q)}</td>
                            <td>{o.period}</td>
                            <td>
                              {o.value}
                              {indicator.unit
                                ? ` ${unitLabel(indicator.unit, l)}`
                                : ''}
                            </td>
                          </tr>
                        )),
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* 전체 관측치 (원본 딥링크) */}
            <section className="report-section">
              <h2>{t('series')}</h2>
              {corrections(observations, l).map((c) => {
                const u = indicator.unit ? unitLabel(indicator.unit, l) : '';
                const unit = u && u !== '%' && l !== 'ko' ? ` ${u}` : u;
                return (
                  <p key={c.key} className="status-note" data-corrected={c.period}>
                    {tr(c.sameValue ? 'confirmed' : 'corrected', {
                      period: c.qualifier && c.qualifier !== 'total' ? `${c.period} (${qualLabel(c.qualifier)})` : c.period,
                      year: c.on.year,
                      month: l === 'ko' ? c.on.month : monthName(Number(c.on.month)),
                      day: c.on.day,
                      from: `${c.from}${unit}${c.fromProvisional ? ` (${tr('provisional')})` : ''}`,
                      to: `${c.to}${unit}`,
                    })}
                    {c.reason ? ` · ${c.reason}` : ''}{' · '}
                    <a href={c.oldUrl} target="_blank" rel="noopener noreferrer" className="ext-link">
                      {tr('oldOriginal')}
                    </a>
                  </p>
                );
              })}
              {observations.length === 0 ? (
                <p className="status-note">{tc('collectingEmpty')}</p>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>{t('colGeo')}</th>
                        <th>{t('colPeriod')}</th>
                        <th>{t('colGroup')}</th>
                        <th>{t('colValue')}</th>
                        <th>{t('colChange')}</th>
                        <th>{t('colNote')}</th>
                        <th>{t('colSource')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...observations].sort(byPeriod).map((o) => (
                        <tr key={o.id}>
                          <td>{o.geo}</td>
                          <td>{o.period}</td>
                          <td>{qualLabel(o.qualifier ?? 'total')}</td>
                          <td>
                            {valueText(o.value)}
                            {o.valueLow && o.valueHigh
                              ? ` (${o.valueLow}–${o.valueHigh})`
                              : ''}
                            {beside(o)}
                          </td>
                          <td className="cell-change" data-change={o.period}>{changeCell(o)}</td>
                          <td className="cell-note">
                            {observationNoteLabel(indicator.code, o, l)}
                          </td>
                          <td>
                            <a
                              href={o.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="ext-link"
                            >
                              {tc('viewOriginal')}
                            </a>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
      )}
    </main>
  );
}
