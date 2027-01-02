import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import type { AppLocale } from '@/i18n/routing';
import { Link } from '@/i18n/navigation';
import { selfMeta } from '@/lib/pageMeta';
import { BOOK, bookHref } from '@/lib/book';
import { liveIntros } from '@/lib/writings';
import { ESSAYS, ESSAY_PAGES, essayHref } from '@/lib/essays';

/** 중독사회론 (/lab) — 오너의 글 두 편의 목록. 「중독이란?」은 연구 자료로 옮겼다(SOC-ADDICT-14 ■1). */

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'labPage' });
  return { title: t('title'), ...selfMeta(locale, '/lab') };
}

export default async function LabPage({ params }: PageProps<'/[locale]/lab'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const l = locale as AppLocale;

  const t = await getTranslations('labPage');
  const intros = await liveIntros();

  const en = l === 'en';

  return (
    <main className="page-container page-boxes">
      <div className="page-header">
        <h1 className="page-title page-title-large">{t('title')}</h1>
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
          <p className="list-item-desc">{intros.book[l]}</p>
        </Link>
        <Link href={essayHref()} className="list-item">
          <div className="list-item-meta">
            <span className="tag">{ESSAYS.date}</span>
            <span className="tag">{en ? ESSAYS.authorEn : ESSAYS.author}</span>
            <span className="tag">{en ? `${ESSAY_PAGES.length} essays` : `글 ${ESSAY_PAGES.length}편`}</span>
          </div>
          <h2 className="list-item-title">{en ? ESSAYS.titleEn : ESSAYS.title}</h2>
          <p className="list-item-desc">{intros['gambling-policy'][l]}</p>
        </Link>
      </div>
    </main>
  );
}
