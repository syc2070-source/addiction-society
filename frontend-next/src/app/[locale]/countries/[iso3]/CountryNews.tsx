import { getTranslations } from 'next-intl/server';
import { NEWS_SITE, fetchNewsCountries } from '@/lib/api';
import { timeText } from '@/lib/asOf';
import styles from '../countries.module.css';

/** 이 나라가 붙은 기사 줄(그 언어로 보일 수 있는 것) — 머리의 바로 가기와 칸이 같은 것을 읽는다 */
export async function countryNews(iso3: string, locale: string) {
  const own = (await fetchNewsCountries())?.countries[iso3];
  const lines = (locale === 'ko' ? own?.ko : own?.en) ?? [];
  return own && lines.length > 0 ? { fetchedAt: own.fetchedAt, lines } : null;
}

/**
 * 「이 나라의 최근 중독 기사」 (SOC-ADDICT-8 ■4) — 서버가 하루 두 번 받아 둔 것만 읽는다(222곳이 한 번 받은 것을 나눠 쓴다).
 * 이 나라가 붙은 기사가 없으면 칸을 그리지 않는다. en 은 원문 제목이 영어인 해외 기사만.
 */
export default async function CountryNews({ iso3, locale }: { iso3: string; locale: string }) {
  const own = await countryNews(iso3, locale);
  if (!own) return null;
  const t = await getTranslations({ locale, namespace: 'news' });
  return (
    <section className={styles.fieldBox} aria-labelledby="c-news" data-country-news>
      <h2 id="c-news" className={styles.h2}>
        {t('countryTitle')}
      </h2>
      <p className={styles.hint}>
        {t('asOf', { at: timeText(own.fetchedAt, locale) ?? '' })}
        {locale !== 'ko' && ` · ${t('englishOnly')}`}
      </p>
      <ul className={styles.newsList}>
        {own.lines.map((n) => (
          <li key={n.id}>
            <a href={n.url} target="_blank" rel="noopener noreferrer">
              {n.title}
            </a>
            <span className={styles.newsMeta}>
              {[n.source, n.date, n.field ? t(`field.${n.field}`) : null].filter(Boolean).join(' · ')}
            </span>
          </li>
        ))}
      </ul>
      <p>
        <a href={`${NEWS_SITE}/countries.html?c=${iso3}`} target="_blank" rel="noopener noreferrer" className="ext-link tap">
          {t('countryMore')}
        </a>
      </p>
    </section>
  );
}
