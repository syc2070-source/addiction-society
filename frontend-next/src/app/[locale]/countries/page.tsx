import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { byContinent, labelText } from '@/lib/countryPages';
import { selfAlternates } from '@/lib/pageMeta';
import { TILE_TYPES } from '@/lib/statoryEvidence';
import CountriesGlobe from './CountriesGlobe';
import { GLOBE_POINTS_URL, GLOBE_SHAPES_URL, globeModel } from './globeModel';
import styles from './countries.module.css';

/**
 * 나라 목록 (/countries · SOC-ADDICT-1 ■3 · ■4 · SOC-ADDICT-2) — 맨 위 지구본, 아래 대륙별 나라 목록.
 * 자료 = 나라별 자료 파일(addict_store_export_v1 · 파일 운반 · 나눠 실은 머리 파일만 읽는다). 없으면 「자료 준비 중」.
 * 연구 카드 수는 두 상태 모두 이 사이트의 연구 카드에서 나라 부호로 센 수다.
 * 나라 목록은 서버가 그린다 — 지구본이 뜨기 전에도, 못 떠도 보이고, 키보드(Tab · Enter)로 나라 페이지에 갈 수 있다.
 * 빌드 때 정적(API 0).
 */

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'countries' });
  return { title: t('title'), description: t('desc'), alternates: selfAlternates(locale, '/countries') };
}

export default async function CountriesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('countries');
  const tt = await getTranslations('addictionType');
  const fmt = (n: number) => n.toLocaleString(locale);

  const { model, datasets, koreanOnly, labels, scopes, linkable, dots, fieldN } = await globeModel(locale);
  const groups = byContinent(model.rows);

  return (
    <main className="page-container page-boxes">
      {/* 맨 위 칸: 왼쪽 제목과 고르는 칸 · 오른쪽 지구본 — 지구본 전체가 첫 화면에 든다(SOC-ADDICT-3 ■6) */}
      <section aria-label={t('globeTitle')} className={styles.top}>
        <div className={styles.topText}>
          <div className="page-kicker">{t('kicker')}</div>
          <h1 className="page-title">{t('title')}</h1>
          <p className={`page-desc ${styles.topDesc}`}>{t('desc')}</p>
          {model.mode === 'store' && (
            <p className={`${styles.head} ${styles.topDesc}`}>
              {t('storeHead', { n: fmt(model.rows.length), date: (model.exportedAt ?? '').slice(0, 10) })}
            </p>
          )}
        </div>
        <CountriesGlobe
          locale={locale}
          shapesUrl={GLOBE_SHAPES_URL}
          pointsUrl={GLOBE_POINTS_URL}
          datasets={datasets}
          linkable={linkable}
          labels={labels}
          scopes={scopes}
        />
        <div className={styles.topMore}>
          <p className={styles.hint}>{t('globeHint')}</p>
          {koreanOnly > 0 && <p className={styles.hint}>{t('koreanOnlyIndicators', { n: fmt(koreanOnly) })}</p>}
          <p className={styles.source}>
            {t('shapeSource', { n: fmt(dots) })}{' '}
            <a href="https://www.naturalearthdata.com/" target="_blank" rel="noopener noreferrer">
              naturalearthdata.com ↗
            </a>
          </p>
        </div>
      </section>

      {model.mode === 'preparing' && (
        <div className={styles.notice} role="status">
          <strong>{t('preparingTitle')}</strong>
          <p>{t('preparingBody')}</p>
        </div>
      )}

      <section aria-labelledby="countries-list" className={styles.section}>
        <h2 id="countries-list" className={styles.h2}>
          {t('listTitle')} <span className={styles.count}>{t('listCount', { n: fmt(model.rows.length) })}</span>
        </h2>
        {model.rows.length === 0 ? (
          <p className="status-note">{t('listEmpty')}</p>
        ) : (
          groups.map((g) => (
            <div key={g.continent} className={styles.continent}>
              <h3 className={styles.h3}>
                {t(`continent.${g.continent}`)}{' '}
                <span className={styles.count}>{t('listCount', { n: fmt(g.rows.length) })}</span>
              </h3>
              <ul className={styles.list}>
                {g.rows.map((r) => (
                  <li key={r.iso3}>
                    <Link href={`/countries/${r.iso3}`} className={styles.country}>
                      <span className={styles.countryName}>
                        {r.name} <span className={styles.code}>{r.iso3}</span>
                      </span>
                      <span className={styles.countryMeta}>
                        {[
                          ...r.fields.map((f) =>
                            t('rowField', {
                              field: labelText(model.fields, f.code, locale, fieldN),
                              n: fmt(f.withValue),
                            }),
                          ),
                          ...(model.mode === 'preparing'
                            ? TILE_TYPES.filter((type) => (r.cards[type] ?? 0) > 0).map((type) =>
                                t('rowField', { field: tt(type), n: fmt(r.cards[type] ?? 0) }),
                              )
                            : []),
                          t('rowCards', { n: fmt(r.cardsTotal) }),
                        ].join(' · ')}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))
        )}
        <p className={styles.hint}>{model.mode === 'store' ? t('listNoteStore') : t('listNotePreparing')}</p>
      </section>
    </main>
  );
}
