import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import type { AppLocale } from '@/i18n/routing';
import { fetchTimeline, type TimelineEvent } from '@/lib/api';
import { broadcastLineLabels, orgLabel } from '@/lib/enLabels';
import { selfAlternates } from '@/lib/pageMeta';
import { groupBroadcasts } from '@/lib/recentFive';
import PageKicker from '@/components/PageKicker';

/** 관측소 활동 연대기 (/timeline) — 감지·감시 이력(source_events)을 시간순으로.
 *  발표달력이 "언제 나올까"라면 연대기는 "언제 무엇이 일어났나"의 집적. */

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'timelinePage' });
  return { title: t('title'), alternates: selfAlternates(locale, '/timeline') };
}

export default async function TimelinePage({
  params,
}: PageProps<'/[locale]/timeline'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const l = locale as AppLocale;

  const t = await getTranslations('timelinePage');
  const tc = await getTranslations('common');
  const result = await fetchTimeline({ limit: 200 });

  const sourceName = (e: TimelineEvent) =>
    l === 'en' ? e.titleEn || e.titleKo || e.sourceId : e.titleKo || e.sourceId;
  const fmt = (iso: string) => iso.slice(0, 10);

  return (
    <main className="page-container page-boxes">
      <div className="page-header">
        <PageKicker text={t('kicker')} title={t('title')} />
        <h1 className="page-title">{t('title')}</h1>
        <p className="page-desc">{t('desc')}</p>
      </div>

      {/*
        활동 요약 (AS-FIX-1, 감사 문제 #8).
        의미 있는 사건이 없는 달에도 "확인은 돌고 있다"가 화면에 드러나야
        크론이 도는 중인지 죽었는지 구분된다. 값이 없으면 아무것도 그리지 않는다.
      */}
      {result?.summary && result.summary.total > 0 && (
        <p className="status-note">
          {t('activity', {
            days: result.summary.periodDays,
            checks: result.summary.total,
            sources: result.summary.sourcesChecked,
          })}
          {result.summary.lastEventAt
            ? ` · ${t('lastCheck', { date: fmt(result.summary.lastEventAt) })}`
            : ''}
        </p>
      )}

      {/* 「방송」 줄 (SOC-R1) — 중독뉴스 방송. 0건이면 줄 자체를 그리지 않는다.
          같은 방송의 영상은 한 줄로 묶고, 누르면 펼친다(SOC-ADDICT-7 ■5 · 대문 「최근 5건」과 같은 규칙). */}
      {result?.broadcasts && result.broadcasts.length > 0 && (
        <section aria-label={t('broadcastTitle')}>
          <h2 className="group-heading">{t('broadcastTitle')}</h2>
          <ul className="timeline-list">
            {groupBroadcasts(result.broadcasts).map(({ lead: b, clips }) => {
              // SOC-R14 ■1: en 에서 제목 자리의 프로그램 이름이 방송사를 품으면 방송사 칸을 비운다
              const line = broadcastLineLabels(b, l);
              return (
                <li key={`b-${b.id}`} className="timeline-item">
                  <span className="timeline-date">
                    {b.publishedAt ? fmt(b.publishedAt) : '—'}
                  </span>
                  <span className="timeline-badge">
                    {t('event.broadcast')}
                  </span>
                  <span className="timeline-body">
                    {clips.length > 1 ? (
                      <details className="clip-group">
                        <summary className="clip-toggle">
                          {line.org && (
                            <span className="timeline-org">{line.org}</span>
                          )}
                          <span className="timeline-source">{line.title}</span>
                          <span className="clip-count">
                            {t('sameBroadcast', { n: clips.length })}
                          </span>
                        </summary>
                        <ul className="clip-list">
                          {clips.map((c, i) => (
                            <li key={c.id}>
                              <span className="timeline-date">
                                {c.publishedAt ? fmt(c.publishedAt) : '—'}
                              </span>
                              <a
                                href={c.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="timeline-source"
                              >
                                {broadcastLineLabels(c, l).title}
                                {/* en: 프로그램 이름만 보여 글이 모두 같다 — 번호로 가른다 */}
                                {l === 'en' ? ` · ${t('clipN', { n: i + 1 })}` : ''}
                              </a>
                            </li>
                          ))}
                        </ul>
                      </details>
                    ) : (
                    <>
                    {line.org && (
                      <span className="timeline-org">{line.org}</span>
                    )}
                    <a
                      href={b.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="timeline-source"
                    >
                      {line.title}
                    </a>
                    </>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {!result ? (
        <p className="status-note">{tc('unavailable')}</p>
      ) : result.data.length === 0 ? (
        <p className="status-note">
          {result.summary && result.summary.total > 0
            ? t('quiet')
            : tc('collectingEmpty')}
        </p>
      ) : (
        <ul className="timeline-list">
          {result.data.map((e) => (
            <li key={e.id} className="timeline-item">
              <span className="timeline-date">{fmt(e.detectedAt)}</span>
              <span className={`timeline-badge badge-${e.eventType}`}>
                {t(`event.${e.eventType}`)}
                {e.notRelease ? ` · ${t('notRelease')}` : ''}
              </span>
              <span className="timeline-body">
                <span className="timeline-org">
                  {orgLabel({ id: e.sourceId, org: e.org, orgKo: e.orgKo }, l)}
                </span>
                {e.url ? (
                  <a
                    href={e.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="timeline-source"
                  >
                    {sourceName(e)}
                  </a>
                ) : (
                  <span className="timeline-source">{sourceName(e)}</span>
                )}
                {e.newPublishedAt && (
                  <span className="timeline-pub">
                    {t('publishedAt', { date: e.newPublishedAt })}
                  </span>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
