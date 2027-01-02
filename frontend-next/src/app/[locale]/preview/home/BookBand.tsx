import { Link } from '@/i18n/navigation';
import type { AppLocale } from '@/i18n/routing';
import { BOOK, BOOK_PAGES, bookHref } from '@/lib/book';
import v from './v4.module.css';

/** 대문의 책 띠 (SOC-ADDICT-11 ■3 · ■4) — 서버 자료를 읽지 않는다. 영어 대문은 소개와 길만(본문은 한국어). */
export default function BookBand({ locale }: { locale: AppLocale }) {
  const en = locale === 'en';
  return (
    <section className={`${v.section} ${v.toneUp} ${v.bookBand}`} aria-labelledby="book-title" data-book-band>
      <div className={v.inner}>
        <div className={v.kicker}>{en ? 'On the Addiction Society' : '중독사회론'}</div>
        <h2 id="book-title" className={v.title}>
          <Link href={bookHref()}>{en ? BOOK.titleEn : BOOK.title}</Link>
        </h2>
        <p className={v.bookSubtitle}>{en ? BOOK.subtitleEn : BOOK.subtitle}</p>
        <p className={v.bookBy}>
          {en ? BOOK.authorEn : BOOK.author} · {BOOK.date}
        </p>
        <p className={v.desc}>{en ? BOOK.introEn : BOOK.intro}</p>
        <p className={v.bookActions}>
          <a href={bookHref(BOOK_PAGES[0].slug)} className={v.bookButton} {...(en ? { hrefLang: 'ko' } : {})}>
            {en ? 'Read (in Korean)' : '처음부터 읽기'}
          </a>
          <Link href={bookHref()} className={`${v.link} tap`}>
            {en ? 'Contents in English' : '차례와 PDF'}
          </Link>
        </p>
        {!en && (
          <nav aria-label="책의 아홉 화면">
            <ul className={v.bookChips}>
              {BOOK_PAGES.map((p) => (
                <li key={p.slug}>
                  <Link href={bookHref(p.slug)} className={v.chip}>
                    {p.title}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </div>
    </section>
  );
}
