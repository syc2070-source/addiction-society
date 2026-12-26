import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import {
  cardCountsByCountry,
  cellView,
  enSafe,
  fieldType,
  indicatorName,
  loadStoreCountry,
  loadStoreIndex,
  storeCardCounts,
  valueText,
  type CardCounts,
  type StoreIndicator,
} from '@/lib/addictStore';
import { countriesModel, countryNameOf, labelText, unitText } from '@/lib/countryPages';
import { selfAlternates } from '@/lib/pageMeta';
import { TILE_TYPES, loadStatoryExport } from '@/lib/statoryEvidence';
import styles from '../countries.module.css';

/**
 * 나라 쪽 (/countries/<ISO3> · SOC-ADDICT-1 ■3).
 * 분야 × 겹 칸마다 지표: 값 · 단위 · 해 · 대상 · 출처 · 「무엇을 잰 수인가」. 수 옆에는 늘 해와 출처.
 * our_reading 이 참인 줄은 「우리 풀이」 · 값이 없는 줄과 지표가 없는 칸은 「공식 수 없음」(빈 칸 0).
 * en: 영어 이름이 있는 지표만 줄로 · 나머지는 수로만 · 한국어 글은 꼬리표로(한글 0 관문).
 * 나라 파일 하나만 읽는다(통째 파일 0). 곳간 파일이 없으면 「자료 준비 중」 — 근거 카드 수만.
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

  const store = country ? storeCardCounts(country.card_counts) : null;
  const cards: CardCounts = store ? store.byType : (fromCards ?? {});
  const typesWithEvidence = new Set(evidence ? evidence.data.cards.map((c) => c.type) : []);
  const hasEvidencePage = (type: (typeof TILE_TYPES)[number]) =>
    [...typesWithEvidence].some((ko) => fieldType(ko) === type);

  const sourceCell = (i: StoreIndicator) => {
    const label = locale === 'ko' ? i.source : enSafe(i.source);
    const text = label ?? (i.source ? t('koreanTag') : null);
    if (i.source_url) {
      return (
        <a href={i.source_url} target="_blank" rel="noopener noreferrer">
          {text ?? t('sourceLink')} ↗
        </a>
      );
    }
    return text ?? t('sourceUnknown');
  };
  // en: 대상 · 「무엇을 잰 수인가」 열을 접은 칸이 하나라도 있으면 쪽 끝에 한 줄로 적는다
  const koreanNotes =
    locale !== 'ko' &&
    !!country?.cells.some((cell) => {
      const r = cellView(cell, locale).rows;
      return r.length > 0 && (!r.some((i) => enSafe(i.population)) || !r.some((i) => enSafe(i.measures)));
    });
  const textCell = (s: string | null) => {
    if (!s) return '—';
    if (locale === 'ko') return s;
    return enSafe(s) ?? t('koreanTag');
  };

  return (
    <main className="page-container">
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
      </div>

      {!country && (
        <div className={styles.notice} role="status">
          <strong>{t('preparingTitle')}</strong>
          <p>{t('preparingCountry')}</p>
        </div>
      )}

      {country &&
        fieldCodes.map((field, fi) => {
          const fieldLabel = labelText(fields, field, locale, fieldN);
          const policy = country.policy_summary.find((p) => p.field === field);
          const type = fieldType(field);
          const n = type ? (cards[type] ?? 0) : (country.card_counts[field] ?? 0);
          return (
            <section key={field} className={styles.section} aria-labelledby={`f-${fi + 1}`}>
              <h2 id={`f-${fi + 1}`} className={styles.h2}>
                {fieldLabel}
              </h2>
              {layerCodes.map((layer) => {
                const cell = country.cells.find((c) => c.field === field && c.layer === layer);
                const view = cell ? cellView(cell, locale) : { rows: [], koreanOnly: 0 };
                // en: 대상 · 「무엇을 잰 수인가」가 그 칸의 모든 줄에서 한국어뿐이면 그 열을 접는다(쪽 끝에 한 줄로 적는다)
                const showPopulation = locale === 'ko' || view.rows.some((i) => enSafe(i.population));
                const showMeasures = locale === 'ko' || view.rows.some((i) => enSafe(i.measures));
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
                            <table className={styles.table}>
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
                                  return (
                                    <tr key={`${i.code}-${k}`}>
                                      <th scope="row">
                                        {indicatorName(i, locale)}
                                        {i.our_reading && <span className={styles.reading}>{t('ourReading')}</span>}
                                      </th>
                                      <td className={styles.value}>
                                        {v === null ? (
                                          <span className={styles.none}>{t('noOfficial')}</span>
                                        ) : v === 'korean' ? (
                                          t('koreanTag')
                                        ) : (
                                          <>
                                            <span className={i.value_text ? undefined : styles.num}>{v}</span>
                                            {unit && <span className={styles.unit}> {unit}</span>}
                                          </>
                                        )}
                                      </td>
                                      <td>{i.year ?? t('yearUnknown')}</td>
                                      {showPopulation && <td>{textCell(i.population)}</td>}
                                      <td>{sourceCell(i)}</td>
                                      {showMeasures && <td>{textCell(i.measures)}</td>}
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        )}
                        {view.koreanOnly > 0 && (
                          <p className={styles.hint}>{t('koreanOnlyIndicators', { n: fmt(view.koreanOnly) })}</p>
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
                  ? t('policyLine', { total: fmt(policy.items_total), n: fmt(policy.items_with_value) })
                  : t('policyNone')}
              </p>
              <p className={styles.summary}>
                {t('storeCardsLine', { n: fmt(n) })}
                {type && hasEvidencePage(type) && (
                  <>
                    {' · '}
                    <Link href={`/evidence/${type}`}>{t('cardsLink', { type: tt(type) })}</Link>
                  </>
                )}
                {country.news_counts[field] !== undefined &&
                  ` · ${t('newsLine', { n: fmt(country.news_counts[field]) })}`}
              </p>
            </section>
          );
        })}

      {!country && (
        <section className={styles.section} aria-labelledby="c-cards">
          <h2 id="c-cards" className={styles.h2}>
            {t('cardsGroup')}
          </h2>
          <ul className={styles.plain}>
            {TILE_TYPES.filter((type) => (cards[type] ?? 0) > 0).map((type) => (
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
          <p className={styles.hint}>{t('cardsNote')}</p>
        </section>
      )}

      {country && country.not_carried_indicators > 0 && (
        <p className={styles.hint}>{t('notCarriedCountry', { n: fmt(country.not_carried_indicators) })}</p>
      )}
      {koreanNotes && <p className={styles.hint}>{t('koreanNotes')}</p>}
      {country && <p className={styles.hint}>{t('storeCardsNote')}</p>}
      <p className={styles.hint}>{t('evidenceNote')}</p>
    </main>
  );
}
