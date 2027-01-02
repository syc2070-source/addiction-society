import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import type { AppLocale } from '@/i18n/routing';
import { Link } from '@/i18n/navigation';
import { fetchReport, type ReportSection } from '@/lib/api';
import PoweredByStatory from '@/components/PoweredByStatory';
import {
  englishOrEmpty,
  labSummaryLabel,
  reportTitleLabel,
} from '@/lib/enLabels';
import { INTRO_ESSAY_ID, INTRO_ESSAY_PATH } from '@/lib/introEssay';
import { selfMeta } from '@/lib/pageMeta';

/** 연구 자료의 「중독 입문 자료」 — sections_json(텍스트 섹션) 단순 렌더 */

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const result = await fetchReport(INTRO_ESSAY_ID);
  if (result?.item) {
    return { title: reportTitleLabel(result.item, locale), ...selfMeta(locale, INTRO_ESSAY_PATH) };
  }
  const t = await getTranslations({ locale, namespace: 'researchPage' });
  // 없는 보고 · API 장애: 제 canonical 을 달지 않고 색인 0(R24 리뷰)
  return { title: t('title'), robots: { index: false, follow: true } };
}

export default async function LabDetailPage({
  params,
}: PageProps<'/[locale]/research/what-is-addiction'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const l = locale as AppLocale;

  const t = await getTranslations('labPage');
  const tr = await getTranslations('researchPage');
  const tc = await getTranslations('common');
  const result = await fetchReport(INTRO_ESSAY_ID);
  const report = result?.item ?? null;

  const sectionTitle = (s: ReportSection) =>
    l === 'en' && s.title_en ? s.title_en : englishOrEmpty(s.title, l);
  // SOC-R9: en 은 영어 본문만(한국어뿐인 칸은 비움)
  const sectionText = (s: ReportSection) => {
    const c = s.content;
    if (!c) return null;
    return l === 'en'
      ? englishOrEmpty(c.text_en, l) || null
      : c.text_ko || c.text_en;
  };

  return (
    <main className="page-container page-boxes">
      <div className="page-header">
        <Link href="/research" className="ext-link">
          {t('backToList')}
        </Link>

        {!result ? (
          <p className="status-note">{tc('unavailable')}</p>
        ) : !report ? (
          <p className="status-note">{t('notFound')}</p>
        ) : (
          <>
            <div className="page-kicker" style={{ marginTop: 'var(--space-2)' }}>
              {tr('title')}
            </div>
            <h1 className="page-title">
              {reportTitleLabel(report, l)}
            </h1>
            {report.published_at && (
              <p className="list-item-meta">
                <span className="tag">{report.published_at.slice(0, 10)}</span>
              </p>
            )}
            {labSummaryLabel(report, l) && (
              <p className="page-desc">{labSummaryLabel(report, l)}</p>
            )}

          </>
        )}
      </div>

      {report && (
          <>
            {(report.sections_json ?? []).map((s, i) => {
              const text = sectionText(s);
              if (!text) return null;
              return (
                <section key={i} className="report-section">
                  <h2>{sectionTitle(s)}</h2>
                  <p>{text}</p>
                </section>
              );
            })}

            {englishOrEmpty(report.conclusion_ko, l) && (
              <section className="report-section">
                <p>{englishOrEmpty(report.conclusion_ko, l)}</p>
              </section>
            )}
          </>
      )}

      <PoweredByStatory />
    </main>
  );
}
