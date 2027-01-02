import type { Metadata } from 'next';
import { setRequestLocale } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { selfAlternates } from '@/lib/pageMeta';
import { BOOK, PART_2, bookHref, bookTitleEn, isPart2 } from '@/lib/book';
import { bookContents, liveIntro } from '@/lib/writings';
import { bookJsonLd } from '@/lib/bookMeta';
import { serifKr } from '../preview/home/serifFont';
import s from './book.module.css';

/** 책 첫 화면 (SOC-ADDICT-11 ■1 · ■4) — 제목 · 소개 · 차례 · PDF. 영어는 소개와 차례만 싣고 본문은 한국어 화면으로 보낸다. */

export const dynamic = 'force-static';
export const revalidate = 60;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const en = locale === 'en';
  const title = en ? `${BOOK.titleEn}: ${BOOK.subtitleEn}` : `${BOOK.title}: ${BOOK.subtitle}`;
  const description = (await liveIntro('book'))[en ? 'en' : 'ko'];
  const alternates = selfAlternates(locale, bookHref());
  return {
    title,
    description,
    authors: [{ name: en ? BOOK.authorEn : BOOK.author }],
    alternates,
    openGraph: { type: 'book', url: alternates.canonical, title, description, releaseDate: BOOK.date, siteName: 'Addiction Society', locale: en ? 'en_US' : 'ko_KR' },
  };
}

export default async function BookFrontPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const en = locale === 'en';
  const { pages, part2, pdf } = await bookContents();
  const intro = (await liveIntro('book'))[en ? 'en' : 'ko'];
  const name = (slug: string, title: string) => (en ? bookTitleEn(slug) : title);
  // 영어 화면에서도 본문은 한국어 주소로(링크의 hreflang 으로 알린다)
  const to = (slug: string, hash = '') => `${bookHref(slug)}${hash}`;
  const pageItem = (p: (typeof pages)[number]) => (
    <li key={p.slug}>
      <a href={to(p.slug)} className={s.pageLink} {...(en ? { hrefLang: 'ko' } : {})}>
        {name(p.slug, p.title)}
      </a>
      {!en && p.sections.length > 0 && (
        <ul className={s.sections}>
          {p.sections.map((x, i) => (
            <li key={i}>
              <a href={to(p.slug, `#s${i + 1}`)}>{x}</a>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
  const before = pages.filter((p, i) => !isPart2(p.slug) && i === 0);
  const inside = pages.filter((p) => isPart2(p.slug));
  const after = pages.filter((p, i) => !isPart2(p.slug) && i > 0);

  return (
    <main className={`${s.book} ${serifKr.variable}`}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: bookJsonLd(locale, intro) }} />
      <div className={s.kicker}>
        <Link href="/lab">{en ? 'On the Addiction Society' : '중독사회론'}</Link>
      </div>
      <h1 className={s.title}>{en ? BOOK.titleEn : BOOK.title}</h1>
      <p className={s.subtitle}>{en ? BOOK.subtitleEn : BOOK.subtitle}</p>
      <p className={s.by}>
        {en ? BOOK.authorEn : BOOK.author} · <time dateTime={BOOK.date}>{BOOK.date}</time>
      </p>
      <p className={s.intro}>{intro}</p>
      {en && <p className={s.by}>The book is in Korean. The links below open the Korean pages.</p>}
      <div className={s.actions}>
        <a href={to('part-1')} className={s.button} {...(en ? { hrefLang: 'ko' } : {})}>
          {en ? 'Read (in Korean)' : '처음부터 읽기'}
        </a>
        <a
          href={pdf ? '/book-files/pdf/book.pdf' : BOOK.pdf}
          className={s.link}
          download={en ? '' : pdf ? `위험사회에서_중독사회로_${pdf}.pdf` : BOOK.pdfName}
          type="application/pdf"
        >
          {en ? `Download the whole book (PDF, in Korean, ${pdf ?? BOOK.date})` : `책 전체 내려받기 (PDF, ${pdf ?? BOOK.date})`}
        </a>
      </div>

      <nav className={s.contents} aria-labelledby="contents-title">
        <h2 id="contents-title" className={s.contentsTitle}>
          {en ? 'Contents' : '차례'}
        </h2>
        <ul className={s.contentsList}>
          {before.map(pageItem)}
          <li>
            <div className={s.partName}>{en ? bookTitleEn('part-2') : (part2 ?? PART_2)}</div>
            <ul className={s.nested}>{inside.map(pageItem)}</ul>
          </li>
          {after.map(pageItem)}
        </ul>
      </nav>
    </main>
  );
}
