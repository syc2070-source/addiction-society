import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import {
  cardCountsByCountry,
  cellView,
  fieldType,
  indicatorName,
  loadStoreCountry,
  loadStoreIndex,
  partialScope,
  valueText,
  type CardCounts,
  type StoreIndicator,
} from '@/lib/addictStore';
import { fieldToken } from '@/lib/countryFocus';
import { countriesModel, countryNameOf, labelText, unitText } from '@/lib/countryPages';
import { isStatusGap, legalStatusNote, statusGap } from '@/lib/legalStatusNote';
import { selfAlternates } from '@/lib/pageMeta';
import { TILE_TYPES, loadStatoryExport } from '@/lib/statoryEvidence';
import { middleDots, scopeFull } from '@/lib/storeText';
import { storeTextEn, withAgencyEn } from '@/lib/storeTextEn';
import { storeTextTable } from '@/lib/storeTextTable';
import styles from '../countries.module.css';
import CountryNews, { countryNews } from './CountryNews';
import FieldSections, { type FieldSection } from './FieldSections';

/**
 * 나라 페이지 (/countries/<ISO3> · SOC-ADDICT-1 ■3 · SOC-ADDICT-2 ■5).
 * 연구 카드 수는 이 사이트의 연구 카드에서 나라 부호로 센 수다(자료 파일의 card_counts 는 화면에 쓰지 않는다).
 * 분야 × 영역마다 지표: 값 · 단위 · 해 · 대상 · 출처 · 「무엇을 잰 수인가」. 수 옆에는 늘 해와 출처.
 * our_reading 이 참인 줄은 「우리 풀이」 · 값이 없는 줄과 지표가 없는 칸은 「공식 수 없음」(빈 칸 0).
 * en: 영어 이름이 있는 지표만 줄로 · 나머지는 수로만 · 대상 · 출처 · 「무엇을 잰 수인가」는 영어 글 표에서(SOC-ADDICT-7 ■2 · 표에 없으면 꼬리표 · 한글 0 관문).
 * 분야 묶음은 FieldSections 가 놓는다(SOC-ADDICT-3 ■2): 지구본에서 분야를 고르고 온 사람에게는 그 분야를 맨 위에 펼치고
 * 나머지는 접는다 · 그냥 온 사람에게는 모두 펼친다. 분야의 속(표)은 여기서 짓는다.
 * 나라 파일 하나만 읽는다(통째 파일 0). 곳간 파일이 없으면 「자료 준비 중」 — 근거 카드 수만.
 * 「이 나라의 최근 중독 기사」(CountryNews)만 서버에서 받아 한 시간마다 새로 그린다(SOC-ADDICT-8 ■4).
 * 빌드 때 정적 · 목록에 없는 부호는 404.
 */

type Params = { locale: string; iso3: string };

export const dynamicParams = false;

function rows(locale: string) {
  return countriesModel(loadStoreIndex(), loadStatoryExport()?.data.cards ?? null, locale).rows;
}

export function generateStaticParams() {
  return routing.locales.flatMap((locale) => rows(locale).map((r) => ({ locale, iso3: r.iso3 })));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { locale, iso3 } = await params;
  const t = await getTranslations({ locale, namespace: 'countries' });
  const row = rows(locale).find((r) => r.iso3 === iso3);
  return {
    title: row ? `${row.name} · ${t('title')}` : t('title'),
    alternates: selfAlternates(locale, `/countries/${iso3}`),
    // 「자료 준비 중」인 나라 쪽(카드 수만)은 색인하지 않는다 — 곳간 파일이 실리면 열린다
    ...(loadStoreIndex() ? {} : { robots: { index: false, follow: true } }),
  };
}

export default async function CountryPage({ params }: { params: Promise<Params> }) {
  const { locale, iso3 } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('countries');
  const tt = await getTranslations('addictionType');
  const fmt = (n: number) => n.toLocaleString(locale);

  const index = loadStoreIndex();
  const evidence = loadStatoryExport();
  const country = index ? loadStoreCountry(iso3) : null;
  const fromCards = evidence ? cardCountsByCountry(evidence.data.cards).get(iso3) : undefined;
  if (index ? !country : !fromCards) notFound();

  const name = countryNameOf(country ?? { iso3 }, locale);
  const fieldN = (n: number) => t('fieldN', { n });
  const layerN = (n: number) => t('layerN', { n });
  const fields = index?.meta.fields ?? [];
  const layers = index?.meta.layers ?? [];
  // 머리의 분야 · 겹 차례 + 머리에 없는데 칸에 있는 것(뒤에)
  const fieldCodes = [...new Set([...fields.map((f) => f.code), ...(country?.cells.map((c) => c.field) ?? [])])];
  const layerCodes = [...new Set([...layers.map((l) => l.code), ...(country?.cells.map((c) => c.layer) ?? [])])];

  // 지표 줄 → 지표 번호(지구본이 주소에 실어 보내는 번호와 같다)
  const indId = new Map((index?.indicators ?? []).map((i) => [`${i.field}\u0000${i.layer}\u0000${i.code}`, i.id]));

  const cards: CardCounts = fromCards ?? {};
  const cardTypes = TILE_TYPES.filter((type) => (cards[type] ?? 0) > 0);
  const typesWithEvidence = new Set(evidence ? evidence.data.cards.map((c) => c.type) : []);
  const hasEvidencePage = (type: (typeof TILE_TYPES)[number]) =>
    [...typesWithEvidence].some((ko) => fieldType(ko) === type);

  // 자료의 글: ko 는 그대로 · en 은 영어 글 표(storeTextEn) — 표에 없는 글은 null
  const own = (i: StoreIndicator, s: string | null) => (locale === 'ko' ? s : storeTextEn(storeTextTable(), i.code, s));

  const sourceCell = (i: StoreIndicator) => {
    const named = own(i, i.source);
    const label = named && locale !== 'ko' ? withAgencyEn(named) : named;
    const text = (label && middleDots(label)) ?? (i.source ? t('koreanTag') : null);
    if (i.source_url) {
      return (
        <a href={i.source_url} target="_blank" rel="noopener noreferrer">
          {text ?? t('sourceLink')} ↗
        </a>
      );
    }
    return text ?? t('sourceUnknown');
  };
  // en: 영어 글 표에 없어 가린 글이 하나라도 있으면 쪽 끝에 한 줄로 적는다
  const koreanNotes =
    locale !== 'ko' &&
    !!country?.cells.some((cell) => {
      const r = cellView(cell, locale).rows;
      return r.some((i) => (i.population && !own(i, i.population)) || (i.measures && !own(i, i.measures)));
    });
  const textCell = (i: StoreIndicator, s: string | null) => {
    if (!s) return '—';
    const shown = own(i, s);
    return shown ? middleDots(shown) : t('koreanTag');
  };
  // 일부만 잰 값: 자료 글의 앞말 대신 표시 하나 + 무엇만 잰 것인지
  const populationCell = (i: StoreIndicator) => {
    const shown = own(i, i.population);
    return partialScope(i.population) ? (
      <span className={styles.partialText}>
        <span className={styles.partialMark}>{t('partial')}</span> {shown ? scopeFull(shown) : t('koreanTag')}
      </span>
    ) : (
      textCell(i, i.population)
    );
  };

  const tn = await getTranslations({ locale, namespace: 'news' });
  const hasNews = (await countryNews(iso3, locale)) !== null;

  return (
    <main className="page-container page-boxes">
      <div className="page-header">
        <p>
          <Link href="/countries">{t('back')}</Link>
        </p>
        <div className="page-kicker">{t('kicker')}</div>
        <h1 className="page-title">
          {name} <span className={styles.code}>{iso3}</span>
        </h1>
        {index && country ? (
          <p className="page-desc">{t('countryHead', { date: index.meta.exported_at.slice(0, 10) })}</p>
        ) : null}
        {hasNews && (
          <p>
            <a href="#c-news" className="ext-link tap">
              {tn('countryJump')}
            </a>
          </p>
        )}
      </div>

      {!country && (
        <div className={styles.notice} role="status">
          <strong>{t('preparingTitle')}</strong>
          <p>{t('preparingCountry')}</p>
        </div>
      )}

      {country && (
        <FieldSections
          labels={{
            nav: t('fieldNav'),
            all: t('fieldAll'),
            count: t('fieldRows', { n: '{n}' }),
            none: t('fieldNone'),
          }}
          sections={fieldCodes.map((field, fi): FieldSection => {
            const policy = country.policy_summary.find((p) => p.field === field);
            return {
              code: fieldToken(field, fi),
              label: labelText(fields, field, locale, fieldN),
              rows: country.cells.filter((c) => c.field === field).reduce((n, c) => n + c.indicators.length, 0),
              body: (
                <>
                  {layerCodes.map((layer) => {
                    const cell = country.cells.find((c) => c.field === field && c.layer === layer);
                    const view = cell ? cellView(cell, locale) : { rows: [], koreanOnly: 0 };
                    // en: 대상 · 「무엇을 잰 수인가」가 그 칸의 모든 줄에서 한국어뿐이면 그 열을 접는다(쪽 끝에 한 줄로 적는다)
                    const showPopulation = locale === 'ko' || view.rows.some((i) => own(i, i.population) || partialScope(i.population));
                    const showMeasures = locale === 'ko' || view.rows.some((i) => own(i, i.measures));
                    return (
                      <div key={layer} className={styles.cell}>
                        <h3 className={styles.h3}>{labelText(layers, layer, locale, layerN)}</h3>
                        {!cell || cell.indicators.length === 0 ? (
                          <p className={styles.none}>
                            {t('noOfficial')}
                            {cell && cell.not_carried > 0 && ` · ${t('notCarried', { n: fmt(cell.not_carried) })}`}
                          </p>
                        ) : (
                          <>
                            {view.rows.length > 0 && (
                              <div className={styles.tableWrap}>
                                <table className={styles.table} role="table">
                                  <thead>
                                    <tr>
                                      <th scope="col">{t('colIndicator')}</th>
                                      <th scope="col">{t('colValue')}</th>
                                      <th scope="col">{t('colYear')}</th>
                                      {showPopulation && <th scope="col">{t('colPopulation')}</th>}
                                      <th scope="col">{t('colSource')}</th>
                                      {showMeasures && <th scope="col">{t('colMeasures')}</th>}
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {view.rows.map((i, k) => {
                                      const v = valueText(i, locale);
                                      const unit = unitText(i.unit, locale);
                                      // en: 대상 칸에 영어 글이 보이면 값 아래에 같은 사정을 되풀이하지 않는다
                                      const note = own(i, i.population) ? null : legalStatusNote(iso3, i, locale);
                                      const gap = isStatusGap(i) ? statusGap(iso3, i.code, i.population!, locale) : null;
                                      return (
                                        <tr key={`${i.code}-${k}`} data-ind={indId.get(`${field}\u0000${layer}\u0000${i.code}`)}>
                                          <th scope="row">
                                            <span className={styles.pickedMark} data-picked-mark>{t('pickedMark')}</span>
                                            {indicatorName(i, locale)}
                                            {i.our_reading && <span className={styles.reading}>{t('ourReading')}</span>}
                                          </th>
                                          <td className={styles.value} data-label={t('colValue')}>
                                            {v === null ? (
                                              <span className={styles.none}>{gap?.label ?? t('noOfficial')}</span>
                                            ) : v === 'korean' ? (
                                              t('koreanTag')
                                            ) : (
                                              <>
                                                <span className={i.value_text ? undefined : styles.num}>{v}</span>
                                                {unit && <span className={styles.unit}> {unit}</span>}
                                              </>
                                            )}
                                            {note && (
                                              <span className={styles.valueNote}>
                                                {note}
                                              </span>
                                            )}
                                          </td>
                                          <td data-label={t('colYear')}>{i.year ?? t('yearUnknown')}</td>
                                          {showPopulation && <td data-label={t('colPopulation')}>{populationCell(i)}</td>}
                                          <td data-label={t('colSource')}>{sourceCell(i)}</td>
                                          {showMeasures && <td data-label={t('colMeasures')}>{textCell(i, i.measures)}</td>}
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>
                            )}
                            {view.koreanOnly > 0 && (
                              <p className={styles.hint}>
                                {t('koreanOnlyIndicators', {
                                  n: fmt(view.koreanOnly),
                                })}
                              </p>
                            )}
                            {cell.not_carried > 0 && (
                              <p className={styles.hint}>{t('notCarried', { n: fmt(cell.not_carried) })}</p>
                            )}
                          </>
                        )}
                      </div>
                    );
                  })}
                  <p className={styles.summary}>
                    {policy
                      ? t('policyLine', {
                          total: fmt(policy.items_total),
                          n: fmt(policy.items_with_value),
                        })
                      : t('policyNone')}
                  </p>
                  {country.news_counts[field] !== undefined && (
                    <p className={styles.summary}>{t('newsLine', { n: fmt(country.news_counts[field]) })}</p>
                  )}
                </>
              ),
            };
          })}
        />
      )}

      <CountryNews iso3={iso3} locale={locale} />

      {/* 연구 카드 — 이 사이트의 카드에서 나라 부호로 센 수(유형마다) */}
      <section className={styles.fieldBox} aria-labelledby="c-cards">
        <h2 id="c-cards" className={styles.h2}>
          {t('cardsHead')}
        </h2>
        {cardTypes.length === 0 ? (
          <p className={styles.none}>{t('cardsNone')}</p>
        ) : (
          <ul className={styles.plain}>
            {cardTypes.map((type) => (
              <li key={type}>
                {tt(type)} · {t('cardsLine', { n: fmt(cards[type] ?? 0) })}
                {hasEvidencePage(type) && (
                  <>
                    {' · '}
                    <Link href={`/evidence/${type}`}>{t('cardsLink', { type: tt(type) })}</Link>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
        <p className={styles.hint}>{t('cardsNote')}</p>
        <p className={styles.hint}>{t('evidenceNote')}</p>
      </section>

      {((country && country.not_carried_indicators > 0) || koreanNotes) && (
        <div>
          {country && country.not_carried_indicators > 0 && (
            <p className={styles.hint}>{t('notCarriedCountry', { n: fmt(country.not_carried_indicators) })}</p>
          )}
          {koreanNotes && <p className={styles.hint}>{t('koreanNotes')}</p>}
        </div>
      )}
    </main>
  );
}
