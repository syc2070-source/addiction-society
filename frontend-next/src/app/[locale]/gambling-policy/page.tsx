import type { Metadata } from 'next';
import { setRequestLocale } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { WritingBody } from '@/components/WritingArticle';
import { selfAlternates } from '@/lib/pageMeta';
import { ESSAYS, SOURCES_NOTE, essayHref, essayTitleEn } from '@/lib/essays';
import { essaysJsonLd } from '@/lib/bookMeta';
import { essayContents, liveIntro, livePage } from '@/lib/writings';
import { serifKr } from '../preview/home/serifFont';
import s from '../book/book.module.css';

/** 「도박중독과 정책」 첫 화면 (SOC-ADDICT-12 ■3) — 소개 · 열한 편의 차례 · 출처. 영어는 소개와 차례만. */

export const dynamic = 'force-static';
export const revalidate = 60;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const en = locale === 'en';
  const title = en ? ESSAYS.titleEn : ESSAYS.title;
  const description = (await liveIntro('gambling-policy'))[en ? 'en' : 'ko'];
  const alternates = selfAlternates(locale, essayHref());
  return {
    title,
    description,
    authors: [{ name: en ? ESSAYS.authorEn : ESSAYS.author }],
    alternates,
    openGraph: { type: 'website', url: alternates.canonical, title, description, siteName: 'Addiction Society', locale: en ? 'en_US' : 'ko_KR' },
  };
}

export default async function EssaysFrontPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const en = locale === 'en';
  const [{ pages, pdf }, sources] = await Promise.all([essayContents(), en ? null : livePage('gambling-policy', 'sources')]);
  const intro = (await liveIntro('gambling-policy'))[en ? 'en' : 'ko'];
  const ko = en ? { hrefLang: 'ko' } : {};
  return (
    <main className={`${s.book} ${serifKr.variable}`}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: essaysJsonLd(locale, intro) }} />
      <div className={s.kicker}>
        <Link href="/lab">{en ? 'On the Addiction Society' : '중독사회론'}</Link>
      </div>
      <h1 className={s.title}>{en ? ESSAYS.titleEn : ESSAYS.title}</h1>
      <p className={s.by}>
        {en ? ESSAYS.authorEn : ESSAYS.author} · <time dateTime={ESSAYS.date}>{ESSAYS.date}</time>
      </p>
      <p className={s.intro}>{intro}</p>
      {en && <p className={s.by}>The essays are in Korean. The links below open the Korean pages.</p>}
      <div className={s.actions}>
        <a href={essayHref('part-1')} className={s.button} {...ko}>
          {en ? 'Read (in Korean)' : '처음부터 읽기'}
        </a>
        {pdf && (
          <a href="/book-files/pdf/gambling-policy.pdf" className={s.link} download={en ? '' : `도박중독과_정책_${pdf}.pdf`} type="application/pdf">
            {en ? `Download all essays (PDF, in Korean, ${pdf})` : `전체 내려받기 (PDF, ${pdf})`}
          </a>
        )}
      </div>
      <nav className={s.contents} aria-labelledby="contents-title">
        <h2 id="contents-title" className={s.contentsTitle}>
          {en ? 'Contents' : '차례'}
        </h2>
        <ul className={s.contentsList}>
          {pages.map((p, i) => (
            <li key={p.slug}>
              <a href={essayHref(p.slug)} className={s.pageLink} {...ko}>
                {en ? essayTitleEn(i) : p.title}
              </a>
              {!en && <span className={s.line}>{p.line}</span>}
            </li>
          ))}
        </ul>
      </nav>
      {sources && (
        <section className={s.contents} aria-labelledby="sources-title" id="sources">
          <h2 id="sources-title" className={s.contentsTitle}>
            {sources.title}
          </h2>
          <p className={s.line}>{SOURCES_NOTE}</p>
          <WritingBody blocks={sources.blocks} headings={false} />
        </section>
      )}
    </main>
  );
}
