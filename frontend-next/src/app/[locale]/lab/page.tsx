import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import type { AppLocale } from '@/i18n/routing';
import { Link } from '@/i18n/navigation';
import { fetchReports, type Report } from '@/lib/api';
import { labSummaryLabel, reportTitleLabel } from '@/lib/enLabels';
import { selfMeta } from '@/lib/pageMeta';
import { BOOK, OLD_ESSAY_ID, bookHref } from '@/lib/book';
import { ESSAYS, ESSAY_PAGES, essayHref } from '@/lib/essays';

/**
 * 중독사회론 (/lab) — 책 「위험사회에서 중독사회로」와 글(GET /api/reports)의 목록 (SOC-ADDICT-11 ■2).
 * 옛 글 「중독의 과거와 미래」는 책으로 갈아 끼워 목록에서 뺀다(자료는 남아 있다 · 주소는 next.config 가 책으로 넘긴다).
 */

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'labPage' });
  return { title: t('title'), description: t('desc'), ...selfMeta(locale, '/lab') };
}

export default async function LabPage({ params }: PageProps<'/[locale]/lab'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const l = locale as AppLocale;

  const t = await getTranslations('labPage');
  const tc = await getTranslations('common');
  const result = await fetchReports();

  const title = (r: Report) => reportTitleLabel(r, l);
  const essays = result?.items.filter((r) => r.id !== OLD_ESSAY_ID) ?? [];
  const en = l === 'en';

  return (
    <main className="page-container page-boxes">
      <div className="page-header">
        <h1 className="page-title page-title-large">{t('title')}</h1>
        <p className="page-desc">{t('desc')}</p>
      </div>

      <div className="list-grid list-grid-pair">
        <Link href={bookHref()} className="list-item">
          <div className="list-item-meta">
            <span className="tag">{BOOK.date}</span>
            <span className="tag">{en ? BOOK.authorEn : BOOK.author}</span>
          </div>
          <h2 className="list-item-title">
            {en ? `${BOOK.titleEn}: ${BOOK.subtitleEn}` : `${BOOK.title}: ${BOOK.subtitle}`}
          </h2>
          <p className="list-item-desc">{en ? BOOK.introEn : BOOK.intro}</p>
        </Link>
        <Link href={essayHref()} className="list-item">
          <div className="list-item-meta">
            <span className="tag">{ESSAYS.date}</span>
            <span className="tag">{en ? ESSAYS.authorEn : ESSAYS.author}</span>
            <span className="tag">{en ? `${ESSAY_PAGES.length} essays` : `글 ${ESSAY_PAGES.length}편`}</span>
          </div>
          <h2 className="list-item-title">{en ? ESSAYS.titleEn : ESSAYS.title}</h2>
          <p className="list-item-desc">{en ? ESSAYS.introEn : ESSAYS.intro}</p>
        </Link>
      </div>

      {essays.length > 0 && (
      <div className="list-grid">
          {essays.map((r) => (
            <Link
              key={r.id}
              href={`/lab/${r.id}`}
              className="list-item"
            >
              <div className="list-item-meta">
                {r.published_at && (
                  <span className="tag">{r.published_at.slice(0, 10)}</span>
                )}
                {r.sections_count > 0 && (
                  <span className="tag">
                    {t('sections', { count: r.sections_count })}
                  </span>
                )}
              </div>
              <h3 className="list-item-title">{title(r)}</h3>
              {labSummaryLabel(r, l) && (
                <p className="list-item-desc">{labSummaryLabel(r, l)}</p>
              )}
            </Link>
          ))}
      </div>
      )}

      {!result && <p className="status-note">{tc('unavailable')}</p>}

    </main>
  );
}
