import { Fragment, type ReactNode } from 'react';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { routing, type AppLocale } from '@/i18n/routing';
import {
  NEWS_SITE,
  fetchBroadcastsCheckedAt,
  fetchCalendar,
  fetchIndicator,
  fetchIndicators,
  fetchNewsHome,
  fetchPolicyDocuments,
  fetchRecoveryAll,
  fetchReleases,
  fetchSources,
  fetchSourcesSummary,
  fetchTimeline,
  type Indicator,
  type Observation,
  type Source,
} from '@/lib/api';
import { dayText, isProvisional, timeText, withoutShown } from '@/lib/asOf';
import { yearAges } from '@/lib/observationText';
import { loadAddedCards, newCardsOfType } from '@/lib/newCards';
import { MINISTRY_MAP } from '@/data/ministry-map';
import { pageOpens, standingSections } from '@/lib/policyMap';
import { pickTodaysNumber } from '@/lib/todayNumber';
import {
  broadcastLineLabels,
  cityLabel,
  orgLabel,
  recoveryNameLabel,
  unitLabel,
} from '@/lib/enLabels';
import {
  ADDICTION_TYPES,
  NOT_ADDICTION_INDICATORS,
  TYPE_REPRESENTATIVE,
  indicatorType,
  sourceType,
  titleType,
  typeColorVarDark,
  type AddictionType,
} from '@/lib/addictionTypes';
import { seriesBreakYears } from '@/lib/seriesBreaks';
import { changeFromPrevious, threeFrom } from '@/lib/homeV2';
import { pickHero, ratioText } from '@/lib/homeV3';
import { showTypeLabel } from '@/lib/homeV4';
import { groupBroadcasts } from '@/lib/recentFive';
import { TILE_TYPES, cardTotals, loadStatoryExport } from '@/lib/statoryEvidence';
import { homeV3Text, homeV4Text } from '@/lib/previewMessages';
import CountriesGlobe from '../../countries/CountriesGlobe';
import { GLOBE_POINTS_URL, GLOBE_SHAPES_URL, globeModel } from '../../countries/globeModel';
import HeroBoard, { type SeriesPanel } from './HeroBoard';
import StatorySection from './StatorySection';
import NewCardsList from './NewCardsList';
import BookBand from './BookBand';
import ReleaseNote from '@/components/ReleaseNote';
import { serifKr } from './serifFont';
import d from './v3.module.css';
import v from './v4.module.css';

/**
 * 홈 v4 · 전체 파랑 (SOC-R21 지음 · R22 ■2 대문으로) — 한 컴포넌트를 두 길이 부른다.
 *   mode 'home'    = / · /en (공개 대문) — 글 = messages 본 글 · Statory 는 실물 묶음만(견본 0 · 실물 없으면 구간 0)
 *   mode 'preview' = /preview/home (noindex) — 글 = messages/preview · Statory 는 대문과 같은 실물만(견본 길 SOC-R23 지움)
 * 맨 위(SOC-ADDICT-2 ■3): 세계 지구본 — 제목 · 파일에서 센 나라 수 한 줄 · 지구본(늦게 불러옴). 「한국의 중독은…」은 그 아래.
 * 구간(위 → 아래 · 파랑의 단만 한 칸씩): blue-down 세계 지구본 | blue-0 한국 10년 · 서재 | blue-up 누가 맡고 있나 | blue-down 무엇이 나왔나 |
 *   (그 앞에 blue-0 중독뉴스에서 온 소식 · SOC-ADDICT-8 ■3 — 받아 둔 것이 없으면 구간 0) |
 *   blue-0 어디서 도움을 받나 | blue-deep 바닥 한 줄.
 * 수는 모두 운영 API · Statory 묶음의 저장된 값 그대로. 화면용으로 만드는 것은 「앞 조사 대비 ±」 · 「n배」 · 지수 토글 ·
 * 연구 카드 수(카드 파일에서 센다)뿐. 모델 호출 0.
 */

export type HomeMode = 'home' | 'preview';

const isTotal = (o: Observation) => !o.qualifier || o.qualifier === 'total';

/** 전체값 시계열(기간 오름차순 · 기간이 겹치면 하나) */
function totalSeries(observations: Observation[]): Observation[] {
  const byPeriod = new Map<string, Observation>();
  for (const o of observations.filter(isTotal)) byPeriod.set(o.period, o);
  return [...byPeriod.values()].sort((a, b) => a.period.localeCompare(b.period));
}

function currentMonthKst(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
  })
    .format(new Date())
    .slice(0, 7);
}

/** 「a · b · c」 — 빈 칸은 빼고 가운데점으로 잇는다(R22 ■4) */
function dotJoin(parts: ReactNode[]): ReactNode {
  const kept = parts.filter((p) => p !== null && p !== false && p !== '' && p !== undefined);
  return kept.map((p, i) => (
    <Fragment key={i}>
      {i > 0 && ' · '}
      {p}
    </Fragment>
  ));
}

/** 구간 하나 — 꼬리말 → 제목 → 한 줄 설명 → 내용 (R21 ■7 문법) */
function Section({
  id,
  tone,
  kicker,
  title,
  desc,
  children,
}: {
  id: string;
  tone: string;
  kicker: string;
  title: string;
  desc?: string;
  children: ReactNode;
}) {
  return (
    <section className={`${v.section} ${tone}`} aria-labelledby={id}>
      <div className={v.inner}>
        <div className={v.kicker}>{kicker}</div>
        <h2 id={id} className={v.title}>
          {title}
        </h2>
        {desc && <p className={v.desc}>{desc}</p>}
        <div className={v.body}>{children}</div>
      </div>
    </section>
  );
}

export default async function HomeV4({ locale, mode }: { locale: AppLocale; mode: HomeMode }) {
  const l = locale;
  const source = mode === 'home' ? 'main' : 'preview';
  const t = await getTranslations();
  const tv = await getTranslations('homeV2');
  const t3 = homeV3Text(l, source);
  const t4 = homeV4Text(l, source);
  const fmt = (n: number) => n.toLocaleString(l);

  const [
    summary,
    indicatorList,
    policy,
    timeline,
    calendar,
    sourceList,
    recoveryAll,
    releases,
    news,
    broadcastsCheckedAt,
  ] = await Promise.all([
      fetchSourcesSummary(),
      fetchIndicators(),
      fetchPolicyDocuments({ page: 1 }),
      // 사건 대부분은 「변경」이라 50 이면 지난달 발표가 잘려 나간다(SOC-ADDICT-6 ■3)
      fetchTimeline({ limit: 200 }),
      fetchCalendar(),
      fetchSources({}),
      fetchRecoveryAll(),
      fetchReleases(),
      fetchNewsHome(),
      fetchBroadcastsCheckedAt(),
    ]);

  const indicators = indicatorList?.data ?? [];
  const seriesMeta = indicators.filter((i) => (i.observationCount ?? 0) >= 2);
  const repCodes = Object.values(TYPE_REPRESENTATIVE);
  const detailCodes = [
    ...new Set([...seriesMeta.map((i) => i.code), ...repCodes]),
  ].filter((c) => indicators.some((i) => i.code === c));
  const details = new Map(
    (await Promise.all(detailCodes.map((c) => fetchIndicator(c))))
      .filter((x) => x !== null)
      .map((x) => [x.indicator.code, x]),
  );

  const indicatorName = (i: Indicator) => (l === 'en' && i.nameEn ? i.nameEn : i.nameKo);
  const typeLabel = (type: AddictionType) => t(`addictionType.${type}`);
  const sourceById = new Map<string, Source>((sourceList?.data ?? []).map((s) => [s.id, s]));

  // 단위 꼬리 — ko 는 붙여 쓰고(11,916명 · 12.6%) en 은 띄움(23,403 persons)
  const unitSuffix = (unit: string | null) => {
    const u = unitLabel(unit, l);
    if (!u) return '';
    return u === '%' || l === 'ko' ? u : ` ${u}`;
  };
  const fmtValue = (val: string) => (val.includes('.') || Number(val) < 1000 ? val : fmt(Number(val)));

  // ① 유형별 대표 지표(값이 있는 것만 · 빈 그림 0)
  const panels: Array<SeriesPanel & { indicator: Indicator; provisional: boolean; ages: string | null }> = [];
  for (const type of ADDICTION_TYPES) {
    const det = details.get(TYPE_REPRESENTATIVE[type]);
    if (!det) continue;
    const series = totalSeries(det.observations);
    if (series.length < 2) continue;
    panels.push({
      type,
      typeLabel: typeLabel(type),
      code: det.indicator.code,
      name: indicatorName(det.indicator),
      unit: unitSuffix(det.indicator.unit),
      series: series.map((o) => ({ period: o.period, value: o.value })),
      breakYears: det.indicator.breakYears ?? null,
      href: `/indicators/${det.indicator.code}`,
      indicator: det.indicator,
      provisional: isProvisional(series[series.length - 1]),
      ages: yearAges(series[series.length - 1], l),
    });
  }

  // 주인공 — 첫 값 대비 바뀐 폭이 가장 큰 유형(설계 단절 계열은 후보 아님 · R20 규칙 그대로)
  const heroRow = pickHero(panels);
  const hero = heroRow ? (panels.find((p) => p.type === heroRow.type) ?? null) : null;
  const strips = panels.filter((p) => p !== hero);

  // 오늘의 큰 수 셋 — 주인공 유형을 뺀 오늘의 숫자 셋(R20 그대로)
  const candidates = seriesMeta
    .map((m) => details.get(m.code))
    .filter((det) => det !== undefined)
    .filter((det) => !hero || indicatorType(det.indicator.code) !== hero.type)
    .map((det) => {
      const series = totalSeries(det.observations);
      return { code: det.indicator.code, points: series.length, indicator: det.indicator, series };
    });
  const todayPick = pickTodaysNumber(candidates, new Date());
  const pool = candidates
    .filter((c) => c.points >= 2)
    .sort((a, b) => (a.code < b.code ? -1 : a.code > b.code ? 1 : 0));
  const tiles = todayPick ? threeFrom(pool, todayPick.index) : [];

  // 발표는 나왔고 값은 아직인 지표 — 같은 유형의 그래프 아래에 한 줄(SOC-ADDICT-8 ■2)
  const pending = releases?.items ?? [];
  const tileCodes = new Set(tiles.map((c) => c.code));
  const noteOf = (r: (typeof pending)[number], withName: boolean) => (
    <ReleaseNote
      key={r.code}
      item={r}
      locale={l}
      withName={withName}
      className={v.releaseNote}
      linkClassName={`${d.darkLink} tap`}
    />
  );
  // 큰 수 칸에 선 지표는 그 칸에 적으므로 그래프 아래에서는 뺀다
  const releaseNotes = (p: SeriesPanel) =>
    pending
      .filter((r) => indicatorType(r.code) === p.type && !tileCodes.has(r.code))
      .map((r) => noteOf(r, r.code !== p.code));

  // ② Statory 카드 — 대문 · 미리보기 모두 실물만(실물 없으면 구간 0 · 견본 길 R23 지움) · 카드 수도 같은 파일에서(SOC-ADDICT-6 ■5)
  const statory = loadStatoryExport();
  const totals = statory ? cardTotals(statory.data) : null;
  // 가장 최근에 실은 판에서 새로 들어온 카드 — 유형마다 하나(SOC-ADDICT-8 ■5)
  const added = loadAddedCards();
  // 고친 것만 있는 판은 새 카드 목록을 바꾸지 않으므로 파일의 날이 더 새로우면 그것을 적는다
  const cardsLoadedOn = [added?.loaded_at ?? '', statory?.data.exported_at.slice(0, 10) ?? ''].sort()[1];
  const newCards =
    statory && added
      ? TILE_TYPES.flatMap((type) =>
          newCardsOfType(statory.data, added, type, 1, l).cards.map((card) => ({ type, card })),
        )
      : [];

  // ⓪ 세계 지구본 — 나라 수와 분야별 나라 수는 실린 자료 파일에서 센다
  const world = await globeModel(l);

  // ④ 연대기 최근 다섯 — 손님 사건만(발간 감지 · 방송) · R19 규칙 그대로
  type GuestEvent = {
    key: string;
    date: string;
    type: AddictionType | null;
    kind: string;
    org: string;
    title: string;
    url: string | null;
    /** 같은 방송의 영상 수(방송만) */
    clips?: number;
  };
  const guestEvents: GuestEvent[] = [
    ...(timeline?.data ?? [])
      .filter((e) => e.eventType === 'published' && !e.notRelease)
      .map((e) => ({
        key: `e${e.id}`,
        // 기관이 낸 날(알면) — 감시가 늦게 알아챘어도 낸 날로 적는다
        date: (e.newPublishedAt ?? e.detectedAt).slice(0, 10),
        type: sourceType(sourceById.get(e.sourceId) ?? { id: e.sourceId }),
        kind: tv('eventPublished'),
        org: orgLabel({ id: e.sourceId, org: e.org, orgKo: e.orgKo }, l),
        title: (l === 'en' ? e.titleEn || e.titleKo : e.titleKo || e.titleEn) || e.sourceId,
        url: e.url,
      })),
    ...groupBroadcasts(timeline?.broadcasts ?? []).map(({ lead: b, clips, publishedAt }) => {
      const line = broadcastLineLabels(b, l);
      return {
        key: `b${b.id}`,
        date: (publishedAt ?? '').slice(0, 10),
        type: [b, ...clips].map((c) => titleType(c.title)).find((x) => x !== null) ?? null,
        clips: clips.length,
        kind: tv('eventBroadcast'),
        org: line.org,
        title: line.title,
        url: b.url,
      };
    }),
  ]
    .filter((e) => e.date)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 5);

  // 중독뉴스 — 위 「최근 5건」과 겹치는 줄은 빼고 다섯(SOC-ADDICT-8 ■3)
  const newsLines = withoutShown((l === 'ko' ? news?.ko : news?.en) ?? [], guestEvents, 5).sort((a, b) =>
    b.date.localeCompare(a.date),
  );

  // ④ 다음 발표 — 발표 달력(이번 달) + 관측소 「다음 발표 예정」(R19 목록 그대로)
  const month = currentMonthKst();
  const nextRows: Array<{ key: string; ym: string; title: string; org: string; url: string | null }> = [];
  const seen = new Set<string>();
  for (const s of (calendar ?? []).filter((s) => String(s.nextExpectedAt ?? '').startsWith(month))) {
    seen.add(s.id);
    nextRows.push({
      key: s.id,
      ym: String(s.nextExpectedAt).slice(0, 7),
      title: l === 'en' && s.titleEn ? s.titleEn : s.titleKo,
      org: orgLabel(s, l),
      url: s.url,
    });
  }
  for (const it of summary?.upcoming ?? []) {
    if (seen.has(it.id)) continue;
    seen.add(it.id);
    const src = sourceById.get(it.id);
    nextRows.push({
      key: it.id,
      ym: it.date.slice(0, 7),
      title: l === 'en' ? it.labelEn || it.label : it.label,
      org: src ? orgLabel(src, l) : l === 'en' ? '' : it.org,
      url: src?.url ?? null,
    });
  }
  nextRows.sort((a, b) => a.ym.localeCompare(b.ym));

  // ⑤ 회복자원 — 지역별 곳 수 · 상위 6 + 펼침 · 상담전화(저장된 hotline 행 그대로 · 지금 0)
  const resources = recoveryAll?.data ?? [];
  const byCity = new Map<string, number>();
  for (const r of resources) if (r.city) byCity.set(r.city, (byCity.get(r.city) ?? 0) + 1);
  const cityRows = [...byCity.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ko'));
  const cityMax = Math.max(1, ...cityRows.map(([, n]) => n));
  const TOP = 6;
  const hotlines = resources.filter((r) => r.type === 'hotline' && r.phone);
  const recoveryAction = l === routing.defaultLocale ? '/recovery' : `/${l}/recovery`;
  const bars = (rows: Array<[string, number]>) => (
    <ul className={v.bars}>
      {rows.map(([city, n]) => (
        <li key={city} className={v.bar}>
          <span className={v.barLabel}>{cityLabel(city, l)}</span>
          <span className={v.barTrack} aria-hidden>
            <span className={v.barFill} style={{ width: `${(n / cityMax) * 100}%` }} />
          </span>
          <span className={v.barValue}>{fmt(n)}</span>
        </li>
      ))}
    </ul>
  );

  const KoreaTitle = world.coverage ? 'h2' : 'h1';

  return (
    <main className={`${v.page} ${serifKr.variable} blue-preview`}>
      {/* ⓪ 맨 위 — 세계 지구본 (SOC-ADDICT-2 ■3). 자료 파일이 없으면 이 구간은 없고 아래 구간이 맨 위다. */}
      {world.coverage && (
        <section className={`${v.section} ${v.worldSection} ${v.toneDown}`} aria-labelledby="world-title">
          <div className={`${v.inner} ${v.world}`}>
            <div className={v.worldText}>
              <div className={v.kicker}>{t('countries.homeKicker')}</div>
              <h1 id="world-title" className={v.worldTitle}>
                {t('countries.homeTitle')}
              </h1>
              <p className={v.worldLine}>
                <strong>{t('countries.homeTotal', { n: fmt(world.coverage.total) })}</strong>
                {world.coverage.fields.map((f) => (
                  <Fragment key={f.code}>
                    {' · '}
                    {t(f.filling ? 'countries.homeFieldFilling' : 'countries.homeField', {
                      field: f.label,
                      n: fmt(f.countries),
                    })}
                  </Fragment>
                ))}
              </p>
              <p className={v.worldSource}>
                {t('countries.homeSource', { date: (world.model.exportedAt ?? '').slice(0, 10) })}
              </p>
            </div>
            <CountriesGlobe
              variant="home"
              locale={l}
              shapesUrl={GLOBE_SHAPES_URL}
              pointsUrl={GLOBE_POINTS_URL}
              // 대문은 가볍게: 분야 전체와 여러 나라가 가진 지표만 싣는다 — 한 나라만 가진 지표는 /countries 의 지구본에 있다
              datasets={world.datasets.filter((x) => x.bucket !== 'single')}
              linkable={world.linkable}
              labels={world.labels}
              scopes={world.scopes}
            />
            <div className={v.worldMore}>
              <p className={v.worldHint}>{t('countries.homeHint')}</p>
              <p className={v.worldSource}>
                {t('countries.homeSource', { date: (world.model.exportedAt ?? '').slice(0, 10) })}
              </p>
              <p className={v.more}>
                <Link href="/countries" className={`${v.link} tap`}>
                  {t('countries.homeMore')}
                </Link>
              </p>
            </div>
          </div>
        </section>
      )}

      {/* 책 띠 — 지구본 바로 아래(SOC-ADDICT-11 ■3). 파일에 든 글만 쓰므로 다시 구워도 그대로 선다 */}
      <BookBand locale={l} />

      {/* ① 한국 10년 — 지구본이 있으면 둘째 구간(제목은 h2), 없으면 맨 위(h1) */}
      <section className={`${v.section} ${v.tone0}`} aria-labelledby="v3-title">
        <div className={v.inner}>
          <div className={d.kicker}>{t3('kicker')}</div>
          <KoreaTitle id="v3-title" className={d.title}>
            {t3('title')}
          </KoreaTitle>
          <p className={d.lead}>{t3('lead')}</p>

          {!hero ? (
            <p className={d.lead}>{t('common.unavailable')}</p>
          ) : (
            <HeroBoard
              hero={hero}
              heroHead={(() => {
                const first = hero.series[0];
                const last = hero.series[hero.series.length - 1];
                const ratio = ratioText(first.value, last.value);
                const src = hero.indicator.sourceId ? sourceById.get(hero.indicator.sourceId) : undefined;
                return (
                  <>
                    <span className={d.heroMeta}>
                      <span
                        className={d.typeDot}
                        style={{ background: typeColorVarDark(hero.type) }}
                        aria-hidden
                      />
                      <span>
                        {dotJoin([
                          showTypeLabel(hero.typeLabel, hero.name) ? (
                            <span className={d.heroType}>{hero.typeLabel}</span>
                          ) : null,
                          <Link key="n" href={hero.href} className={d.darkLink}>
                            {hero.name}
                          </Link>,
                          src ? orgLabel(src, l) : null,
                          t3('heroMeta', { points: hero.series.length, from: first.period, to: last.period }),
                        ])}
                      </span>
                    </span>
                    <span className={d.heroNumberRow}>
                      <span className={d.heroNumber}>
                        {fmtValue(last.value)}
                        {hero.unit && <span className={d.heroUnit}>{hero.unit.trim()}</span>}
                      </span>
                      {ratio && (
                        <span className={d.heroRatio}>
                          {t3('heroRatio', {
                            lastYear: last.period,
                            firstYear: first.period,
                            firstValue: fmtValue(first.value),
                            unit: hero.unit,
                            ratio,
                          })}
                        </span>
                      )}
                      {hero.provisional && <span className={d.heroRatio}>({t('releases.provisional')})</span>}
                    </span>
                    {releaseNotes(hero)}
                  </>
                );
              })()}
              heroMaxLabel={(period, value) => t3('heroMax', { period, value, unit: hero.unit })}
              heroIndexMaxLabel={(period, value) => t3('heroIndexMax', { period, value })}
              strips={strips}
              stripNote={(p) => {
                const breaks = seriesBreakYears(p.series.map((s) => s.period), p.breakYears);
                const base =
                  breaks.length > 0
                    ? t3('stripBreak', { points: p.series.length })
                    : t3('stripPoints', {
                        points: p.series.length,
                        from: p.series[0].period,
                        to: p.series[p.series.length - 1].period,
                      });
                const last = panels.find((x) => x.code === p.code);
                return [
                  NOT_ADDICTION_INDICATORS.has(p.code) ? t3('stripNotAddiction') : '',
                  base,
                  // 그 해만 대상 나이가 다르면 값의 해와 함께 적는다
                  last?.ages ? `${last.series[last.series.length - 1].period} ${last.ages}` : '',
                  last?.provisional
                    ? `${last.series[last.series.length - 1].period} ${t('releases.provisional')}`
                    : '',
                ]
                  .filter(Boolean)
                  .join(' · ');
              }}
              stripExtra={releaseNotes}
              tiles={tiles.map((c) => {
                const last = c.series[c.series.length - 1];
                const type = indicatorType(c.code);
                const name = indicatorName(c.indicator);
                const change = changeFromPrevious(
                  c.series.map((o) => ({ period: o.period, value: o.value })),
                  c.indicator.breakYears,
                );
                const src = c.indicator.sourceId ? sourceById.get(c.indicator.sourceId) : undefined;
                const pointUnit = c.indicator.unit === '%' ? tv('pointUnit') : unitSuffix(c.indicator.unit);
                return (
                  <div key={c.code} className={d.tile}>
                    <div className={d.tileHead}>
                      <span
                        className={d.typeDot}
                        style={{ background: typeColorVarDark(type) }}
                        aria-hidden
                      />
                      <span>
                        {dotJoin([
                          type && showTypeLabel(typeLabel(type), name) ? (
                            <span className={d.tileType}>{typeLabel(type)}</span>
                          ) : null,
                          <Link key="n" href={`/indicators/${c.code}`} className={d.darkLink}>
                            {name}
                          </Link>,
                        ])}
                      </span>
                    </div>
                    <div className={d.tileValue}>
                      {fmtValue(last.value)}
                      {c.indicator.unit ? (
                        <span className={d.tileUnit}>{unitLabel(c.indicator.unit, l)}</span>
                      ) : null}
                    </div>
                    <p className={d.tileChange}>
                      {change.kind === 'delta'
                        ? t3('tileChange', {
                            year: last.period,
                            from: change.fromPeriod,
                            delta: `${change.text}${pointUnit}`,
                          })
                        : change.kind === 'break'
                          ? t3('tileChangeBreak', { year: last.period, from: change.fromPeriod })
                          : t3('tileChangeNone', { year: last.period })}
                      {yearAges(last, l) && ` · ${yearAges(last, l)}`}
                      {isProvisional(last) && ` (${t('releases.provisional')})`}
                    </p>
                    {NOT_ADDICTION_INDICATORS.has(c.code) && (
                      <p className={d.tileMeta}>{t3('stripNotAddiction')}</p>
                    )}
                    <p className={d.tileMeta}>
                      {dotJoin([
                        src ? orgLabel(src, l) : null,
                        <a
                          key="o"
                          href={last.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={d.darkLink}
                        >
                          {t('common.viewOriginal')}
                        </a>,
                      ])}
                    </p>
                    {pending.filter((r) => r.code === c.code).map((r) => noteOf(r, false))}
                  </div>
                );
              })}
              labels={{
                scaleRaw: tv('scaleRaw'),
                scaleIndex: tv('scaleIndex'),
                scaleIndexNote: t3('scaleIndexNote'),
                tilesLabel: t3('tilesLabel'),
                stripsLabel: t3('stripsLabel'),
              }}
            />
          )}
          <p className={d.trust}>{tv('trust')}</p>
          <p className={d.rule}>{t3('heroRule')}</p>
          {releases?.valuesUpdatedAt && releases.monitoredAt && (
            <p className={d.trust} data-as-of="korea">
              {t('releases.asOf', {
                values: dayText(releases.valuesUpdatedAt, l) ?? '',
                monitored: timeText(releases.monitoredAt, l) ?? '',
              })}
            </p>
          )}
        </div>
      </section>

      {/* ② 연구는 무엇을 말하나 · Statory 서재 — 묶음이 없으면 구간 자체가 없다(대문 = 실물만) */}
      {statory && (
        <div className={`${v.section} ${v.tone0}`}>
          <div className={v.inner}>
            <StatorySection
              loaded={statory}
              locale={l}
              className=""
              footer={
                <>
                  {totals ? (
                    <>
                      <p className={v.scaleLine}>
                        {t4('scaleLine', {
                          cards: fmt(totals.cards),
                          korea: fmt(totals.korea),
                          countries: fmt(totals.countries),
                        })}
                      </p>
                      <p className={v.scaleNote}>
                        {t4('scaleNote', { date: cardsLoadedOn })}
                      </p>
                    </>
                  ) : null}
                  {added && newCards.length > 0 && (
                    <div className={v.newBlock} data-new-cards>
                      <h3 className={v.colTitle}>{t('newCards.title')}</h3>
                      <p className={v.asOf}>
                        {t('newCards.asOf', { date: added.loaded_at, n: fmt(added.card_ids.length) })}
                      </p>
                      <NewCardsList rows={newCards} locale={l} showType />
                    </div>
                  )}
                  {/* SOC-ADDICT-1 ■3: 대문에서 나라 목록으로 가는 길 하나 */}
                  <p className={v.more}>
                    <Link href="/countries" className={`${v.link} tap`}>
                      {t('countries.homeLink')}
                    </Link>
                  </p>
                </>
              }
            />
          </div>
        </div>
      )}

      {/* ③ 누가 맡고 있나 */}
      <Section
        id="v4-who"
        tone={v.toneUp}
        kicker={t4('whoKicker')}
        title={t4('whoTitle')}
        desc={t('ministry.desc')}
      >
        <div className={v.tableWrap}>
          <table className={v.table} aria-label={t('ministry.tableLabel')}>
            <thead>
              <tr>
                <th>{t('ministry.colType')}</th>
                <th>{t('ministry.colMinistry')}</th>
                <th>{t('ministry.colAgency')}</th>
              </tr>
            </thead>
            <tbody>
              {MINISTRY_MAP.map((row) => (
                <tr key={row.type.ko}>
                  <td>{row.type[l]}</td>
                  <td>{row.ministry[l]}</td>
                  <td>{row.agency[l]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <blockquote className={v.quote}>
          {t('ministry.quote')}
          <footer className={v.quoteBy}>{t('ministry.quoteBy')}</footer>
        </blockquote>
        <p className={v.footnote}>{t('ministry.footnote')}</p>
        {/* SOC-R24 ■4: 이 표에서 정책 쪽으로(표 · 인용 · 각주는 그대로) */}
        {pageOpens(standingSections()) && (
          <p className={v.more}>
            <Link href="/policy-map" className={`${v.link} tap`}>
              {t('ministry.more')}
            </Link>
          </p>
        )}
      </Section>

      {/* ④-앞 중독뉴스에서 온 소식 — 서버가 하루 두 번 받아 둔 것(SOC-ADDICT-8 ■3). 받아 둔 것이 없으면 구간 자체가 없다 */}
      {newsLines.length > 0 && (
        <Section id="v4-news" tone={v.tone0} kicker={t('news.kicker')} title={t('news.title')} desc={t('news.desc')}>
          <p className={v.asOf} data-as-of="news">
            {t('news.asOf', { at: timeText(news?.fetchedAt, l) ?? '' })}
          </p>
          <ul className={v.list}>
            {newsLines.map((n) => (
              <li key={n.id} className={v.event} data-news={n.id}>
                <span className={v.date}>{n.date}</span>
                <span className={v.dot} style={{ background: 'var(--blue-accent)' }} aria-hidden />
                <span className={v.eventBody}>
                  <a href={n.url} target="_blank" rel="noopener noreferrer" className={v.link}>
                    {n.title}
                  </a>
                  <span className={v.meta}>
                    {[
                      n.top ? t('news.top') : '',
                      n.field ? t(`news.field.${n.field as 'policy'}`) : '',
                      n.source ?? '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
              </li>
            ))}
          </ul>
          <p className={v.more}>
            <a href={NEWS_SITE} target="_blank" rel="noopener noreferrer" className={`${v.link} tap`}>
              {t('news.more')}
            </a>
          </p>
        </Section>
      )}

      {/* ④ 무엇이 나왔나 — 최근 다섯 | 다음 발표 */}
      <Section
        id="v4-what"
        tone={v.toneDown}
        kicker={t4('whatKicker')}
        title={t4('whatTitle')}
        desc={t4('whatDesc')}
      >
        {releases?.monitoredAt && (
          <p className={v.asOf} data-as-of="releases">
            {broadcastsCheckedAt
              ? t('checked.releases', {
                  releases: timeText(releases.monitoredAt, l) ?? '',
                  broadcasts: timeText(broadcastsCheckedAt, l) ?? '',
                })
              : t('checked.releasesOnly', { releases: timeText(releases.monitoredAt, l) ?? '' })}
          </p>
        )}
        <div className={v.twoCol}>
          <div>
            <h3 className={v.colTitle}>{t4('recentTitle')}</h3>
            {guestEvents.length === 0 ? (
              <p className={v.empty}>{timeline === null ? t('common.unavailable') : tv('timelineEmpty')}</p>
            ) : (
              <ul className={v.list}>
                {guestEvents.map((e) => (
                  <li key={e.key} className={v.event}>
                    <span className={v.date}>{e.date}</span>
                    <span
                      className={v.dot}
                      style={{ background: typeColorVarDark(e.type) }}
                      aria-hidden
                    />
                    <span className={v.eventBody}>
                      {e.url ? (
                        <a href={e.url} target="_blank" rel="noopener noreferrer" className={v.link}>
                          {e.title}
                        </a>
                      ) : (
                        e.title
                      )}
                      <span className={v.meta}>
                        {[
                          e.kind,
                          e.type ? typeLabel(e.type) : '',
                          e.org,
                          (e.clips ?? 1) > 1 ? t4('sameBroadcast', { n: e.clips ?? 1 }) : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <p className={v.more}>
              <Link href="/timeline" className={`${v.link} tap`}>
                {tv('timelineMore')}
              </Link>
            </p>
          </div>
          <div>
            <h3 className={v.colTitle}>{t4('nextTitle')}</h3>
            {calendar === null && summary === null ? (
              <p className={v.empty}>{t('common.unavailable')}</p>
            ) : nextRows.length === 0 ? (
              <p className={v.empty}>{tv('nextEmpty')}</p>
            ) : (
              <ul className={v.list}>
                {nextRows.map((r) => (
                  <li key={r.key} className={v.nextItem}>
                    <span className={v.date}>{r.ym}</span>
                    <span className={v.eventBody}>
                      {r.url ? (
                        <a href={r.url} target="_blank" rel="noopener noreferrer" className={v.link}>
                          {r.title}
                        </a>
                      ) : (
                        r.title
                      )}
                      {r.org && <span className={v.meta}>{r.org}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <p className={v.more}>
              <Link href="/calendar" className={`${v.link} tap`}>
                {t('home.monthMore')}
              </Link>
            </p>
          </div>
        </div>
      </Section>

      {/* ⑤ 어디서 도움을 받나 */}
      <Section
        id="v4-help"
        tone={v.tone0}
        kicker={t4('helpKicker')}
        title={
          recoveryAll
            ? t4('helpTitle', { total: fmt(recoveryAll.total), regions: fmt(cityRows.length) })
            : tv('recoveryTitle')
        }
        desc={t4('helpDesc')}
      >
        <div className={v.helpGrid}>
          <div>
            <form method="get" action={recoveryAction} className={v.search}>
              <input
                type="text"
                name="search"
                placeholder={t('home.recoverySearch')}
                aria-label={t('home.recoverySearch')}
              />
              <button type="submit" className={v.searchButton}>
                {t('common.searchButton')}
              </button>
            </form>
            {recoveryAll === null ? (
              <p className={v.empty}>{t('common.unavailable')}</p>
            ) : (
              <>
                <div aria-label={t4('topRegions', { n: Math.min(TOP, cityRows.length) })} role="group">
                  {bars(cityRows.slice(0, TOP))}
                </div>
                {cityRows.length > TOP && (
                  <details className={v.allRegions}>
                    <summary>{t4('allRegions', { n: cityRows.length })}</summary>
                    {bars(cityRows)}
                  </details>
                )}
              </>
            )}
          </div>
          <aside className={v.helpCard} aria-labelledby="v4-help-card">
            <h3 id="v4-help-card" className={v.helpTitle}>
              {t4('helpCardTitle')}
            </h3>
            <p className={v.helpText}>{t('recoveryPage.desc')}</p>
            {hotlines.length > 0 && (
              <ul className={v.helpList} aria-label={t('home.recoveryType.hotline')}>
                {hotlines.map((r) => (
                  <li key={r.id}>
                    <span className={v.meta}>{t('home.recoveryType.hotline')}</span>
                    {recoveryNameLabel(r.name, l)}
                    <a href={`tel:${r.phone}`} className={`${v.link} ${v.phone}`}>
                      {r.phone}
                    </a>
                  </li>
                ))}
              </ul>
            )}
            <p className={v.more}>
              <Link href="/recovery" className={`${v.link} tap`}>
                {t4('helpAll')}
              </Link>
            </p>
          </aside>
        </div>
      </Section>

      {/* ⑥ 바닥 한 줄 */}
      <footer className={v.bottom}>
        <div className={v.bottomInner}>
          <span>{t4('bottomLeft')}</span>
          <span>{t4('bottomRight')}</span>
        </div>
        <p className={v.stats}>
          {tv('footerStats', {
            sources: summary ? fmt(summary.total) : '—',
            indicators: indicatorList ? fmt(indicatorList.total) : '—',
            policy: policy ? fmt(policy.total) : '—',
            recovery: recoveryAll ? fmt(recoveryAll.total) : '—',
          })}
        </p>
      </footer>
    </main>
  );
}
