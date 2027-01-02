/** 검색 기계가 읽는 책 정보(schema.org) — 글쓴이 · 날짜 · 아홉 화면 (SOC-ADDICT-11 ■1) */
import { BOOK, BOOK_PAGES, bookHref, bookTitleEn } from './book';

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000').replace(/\/+$/, '');
const url = (slug?: string) => `${SITE_URL}${bookHref(slug)}`;
/** script 안에 들어가므로 < 를 글자 그대로 두지 않는다 */
const json = (o: unknown) => JSON.stringify(o).replace(/</g, '\\u003c');
const author = (en = false) => ({ '@type': 'Person', name: en ? BOOK.authorEn : BOOK.author });

export function bookJsonLd(locale: string): string {
  const en = locale === 'en';
  return json({
    '@context': 'https://schema.org',
    '@type': 'Book',
    '@id': url(),
    url: url(),
    name: en ? BOOK.titleEn : `${BOOK.title}: ${BOOK.subtitle}`,
    ...(en ? { alternativeHeadline: BOOK.subtitleEn } : { alternateName: BOOK.titleEn }),
    author: author(en),
    datePublished: BOOK.date,
    inLanguage: 'ko',
    description: en ? BOOK.introEn : BOOK.intro,
    hasPart: BOOK_PAGES.map((p, i) => ({ '@type': 'Chapter', position: i + 1, name: en ? bookTitleEn(p.slug) : p.title, url: url(p.slug) })),
  });
}

export function chapterJsonLd(p: { slug: string; title: string; desc: string }): string {
  return json({
    '@context': 'https://schema.org',
    '@type': 'Chapter',
    url: url(p.slug),
    name: p.title,
    headline: p.title,
    author: author(),
    datePublished: BOOK.date,
    inLanguage: 'ko',
    description: p.desc,
    isPartOf: { '@type': 'Book', '@id': url(), name: `${BOOK.title}: ${BOOK.subtitle}` },
  });
}
