import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import type { AppLocale } from '@/i18n/routing';
import { Link } from '@/i18n/navigation';
import { fetchIndicators, fetchReleases } from '@/lib/api';
import ReleaseNote from '@/components/ReleaseNote';
import { dayText, timeText } from '@/lib/asOf';
import { definitionLabel, unitLabel } from '@/lib/enLabels';
import { ADDICTION_TYPES, indicatorType } from '@/lib/addictionTypes';
import { selfAlternates } from '@/lib/pageMeta';
import PageKicker from '@/components/PageKicker';

/** 지표 목록 (/indicators) — 블루프린트 제2장: "숫자는 무엇인가". 지표당 1페이지(SEO). */

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'indicatorsPage' });
  return { title: t('title'), alternates: selfAlternates(locale, '/indicators') };
}

export default async function IndicatorsPage({
  params,
  searchParams,
}: PageProps<'/[locale]/indicators'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const l = locale as AppLocale;
  const sp = await searchParams;
  const domain = typeof sp.domain === 'string' ? sp.domain : undefined;

  const t = await getTranslations('indicatorsPage');
  const tc = await getTranslations('common');
  // 안에서 쓰는 분야 부호 대신 중독 유형의 이름으로 묶는다 — 유형마다 칸 하나(SOC-ADDICT-4 ■4 · ■7)
  const ta = await getTranslations('addictionType');
  const tn = await getTranslations('countries');
  const tr = await getTranslations('releases');
  const [result, releases] = await Promise.all([fetchIndicators({ domain }), fetchReleases()]);
  const pending = new Map((releases?.items ?? []).map((r) => [r.code, r]));

  const groups = [...ADDICTION_TYPES, null]
    .map((type) => ({ type, items: (result?.data ?? []).filter((i) => indicatorType(i.code) === type) }))
    .filter((g) => g.items.length > 0);

  return (
    <main className="page-container page-boxes">
      <div className="page-header">
        <PageKicker text={t('kicker')} title={t('title')} />
        <h1 className="page-title">{t('title')}</h1>
        <p className="page-desc">{t('desc')}</p>
        {releases?.valuesUpdatedAt && releases.monitoredAt && (
          <p className="page-desc">
            {tr('asOf', {
              values: dayText(releases.valuesUpdatedAt, l) ?? '',
              monitored: timeText(releases.monitoredAt, l) ?? '',
            })}
          </p>
        )}
        {/* SOC-ADDICT-1 ■3: 지표 쪽에서 나라 목록으로 가는 길 하나 */}
        <p className="page-desc">
          <Link href="/countries" style={{ color: 'var(--link)', textDecoration: 'underline' }}>
            {tn('indicatorsLink')}
          </Link>
        </p>
      </div>

      {!result ? (
        <p className="status-note">{tc('unavailable')}</p>
      ) : result.data.length === 0 ? (
        <p className="status-note">{tc('collectingEmpty')}</p>
      ) : (
        groups.map((g) => (
        <section key={g.type ?? 'other'}>
        {g.type && <h2 className="group-heading">{ta(g.type)}</h2>}
        <div className="list-grid">
          {g.items.map((ind) => (
            <div key={ind.id}>
            <Link
              href={`/indicators/${ind.code}`}
              className="list-item"
            >
              <div className="list-item-meta">
                {ind.unit && <span className="tag">{unitLabel(ind.unit, l)}</span>}
                {typeof ind.observationCount === 'number' && (
                  <span>{t('obsCount', { count: ind.observationCount })}</span>
                )}
              </div>
              <h3 className="list-item-title">
                {l === 'en' && ind.nameEn ? ind.nameEn : ind.nameKo}
              </h3>
              {definitionLabel(ind, l) && (
                <p className="list-item-desc">
                  {definitionLabel(ind, l).slice(0, 140)}
                  {definitionLabel(ind, l).length > 140 ? '…' : ''}
                </p>
              )}
            </Link>
            {pending.has(ind.code) && (
              <ReleaseNote item={pending.get(ind.code)!} locale={l} className="release-note" linkClassName="ext-link" />
            )}
            </div>
          ))}
        </div>
        </section>
        ))
      )}
    </main>
  );
}
