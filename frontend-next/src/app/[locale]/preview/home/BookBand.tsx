import { Link } from '@/i18n/navigation';
import type { AppLocale } from '@/i18n/routing';
import { BOOK, BOOK_PAGES, bookHref } from '@/lib/book';
import { ESSAYS, ESSAY_PAGES, essayHref } from '@/lib/essays';
import type { Intro } from '@/lib/writings';
import v from './v4.module.css';

/** 대문의 「중독사회론」 띠 (SOC-ADDICT-11 ■3 · SOC-ADDICT-12 ■3) — 책과 「도박중독과 정책」. 영어는 소개와 차례로 가는 길만(본문은 한국어). */
export default function BookBand({ locale, intros }: { locale: AppLocale; intros: Record<'book' | 'gambling-policy', Intro> }) {
  const en = locale === 'en';
  const works = [
    {
      key: 'book',
      title: en ? BOOK.titleEn : BOOK.title,
      sub: en ? BOOK.subtitleEn : BOOK.subtitle,
      intro: intros.book[locale],
      by: `${en ? BOOK.authorEn : BOOK.author} · ${BOOK.date}`,
      front: bookHref(),
      first: bookHref(BOOK_PAGES[0].slug),
      all: en ? 'Contents in English' : '차례와 PDF',
    },
    {
      key: 'essays',
      title: en ? ESSAYS.titleEn : ESSAYS.title,
      sub: en ? 'Eleven essays' : `글 ${ESSAY_PAGES.length}편`,
      intro: intros['gambling-policy'][locale],
      by: `${en ? ESSAYS.authorEn : ESSAYS.author} · ${ESSAYS.date}`,
      front: essayHref(),
      first: essayHref(ESSAY_PAGES[0].slug),
      all: en ? 'Contents in English' : '차례 보기',
    },
  ];
  return (
    <section className={`${v.section} ${v.toneUp} ${v.bookBand}`} aria-labelledby="book-title" data-book-band>
      <div className={v.inner}>
        <h2 id="book-title" className={v.title}>
          <Link href="/lab">{en ? 'On the Addiction Society' : '중독사회론'}</Link>
        </h2>
        <ul className={v.works}>
          {works.map((w) => (
            <li key={w.key} className={v.work}>
              <h3 className={v.workTitle}>
                <Link href={w.front}>{w.title}</Link>
              </h3>
              <p className={v.bookBy}>
                {w.sub} · {w.by}
              </p>
              <p className={v.workIntro}>{w.intro}</p>
              <p className={v.bookActions}>
                <a href={w.first} className={v.bookButton} {...(en ? { hrefLang: 'ko' } : {})}>
                  {en ? 'Read (in Korean)' : '처음부터 읽기'}
                </a>
                <Link href={w.front} className={`${v.link} tap`}>
                  {w.all}
                </Link>
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
