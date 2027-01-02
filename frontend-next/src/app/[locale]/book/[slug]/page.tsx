import { Fragment, type ReactNode } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { setRequestLocale } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { BOOK, BOOK_PAGES, bookHref, bookPage, headingIds, imageAlt, type BookImage } from '@/lib/book';
import { chapterJsonLd } from '@/lib/bookMeta';
import { serifKr } from '../../preview/home/serifFont';
import s from '../book.module.css';

/** 책 본문 아홉 화면 (SOC-ADDICT-11 ■1) — 글은 Word 파일 그대로. 영어 주소(/en/book/…)는 next.config 가 영어 책 첫 화면으로 넘긴다. */

export const dynamicParams = false;
export const dynamic = 'force-static';

/** 부모(언어)와 상관없이 늘 한국어 아홉을 돌려준다 — 영어일 때 빈 목록을 돌려주면 Next 가 이 길의 목록을 통째로 비워 모두 404 가 된다 */
export function generateStaticParams() {
  return BOOK_PAGES.map((p) => ({ locale: 'ko', slug: p.slug }));
}

type Props = { params: Promise<{ locale: string; slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const p = BOOK_PAGES.find((x) => x.slug === slug);
  if (!p) return {};
  const title = `${p.title} · ${BOOK.title}`;
  return {
    title,
    description: p.desc,
    authors: [{ name: BOOK.author }],
    alternates: { canonical: bookHref(slug) },
    openGraph: { type: 'article', title, description: p.desc, publishedTime: BOOK.date, authors: [BOOK.author], siteName: 'Addiction Society', locale: 'ko_KR' },
  };
}

function Figure({ b }: { b: BookImage }) {
  const src = `/book-files/img/${b.file}`;
  return (
    <figure className={s.figure}>
      {/* 미리 줄여 둔 두 크기를 그대로 쓴다(화면에 가까워질 때 받는다) */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        srcSet={b.small ? `${src.replace(/\.webp$/, '-s.webp')} ${b.small}w, ${src} ${b.w}w` : undefined}
        sizes={b.small ? '(max-width: 744px) 92vw, 680px' : undefined}
        width={b.w}
        height={b.h}
        alt={imageAlt(b.cap)}
        loading="lazy"
        decoding="async"
      />
      <figcaption>{b.cap}</figcaption>
    </figure>
  );
}

export default async function BookChapterPage({ params }: Props) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const page = locale === 'ko' ? await bookPage(slug) : null;
  if (!page) notFound();

  const ids = headingIds(page.blocks);
  const sections = page.blocks.flatMap((b, i) => (b.t === 'h2' ? [{ id: ids[i]!, s: b.s }] : []));
  const at = BOOK_PAGES.findIndex((p) => p.slug === slug);
  const prev = BOOK_PAGES[at - 1];
  const next = BOOK_PAGES[at + 1];

  // 이어진 목록 문단은 한 목록으로
  const body: ReactNode[] = [];
  for (let i = 0; i < page.blocks.length; i += 1) {
    const b = page.blocks[i];
    if (b.t === 'img') body.push(<Figure key={i} b={b} />);
    else if (b.t === 'li') {
      const from = i;
      const items: string[] = [];
      for (let x = page.blocks[i]; x?.t === 'li'; x = page.blocks[(i += 1)]) items.push(x.s);
      i -= 1;
      body.push(
        <ul key={from}>
          {items.map((x, k) => (
            <li key={k}>{x}</li>
          ))}
        </ul>,
      );
    } else {
      const Tag = b.t;
      body.push(
        <Tag key={i} id={ids[i]}>
          {b.s}
        </Tag>,
      );
    }
  }

  return (
    <main className={`${s.book} ${serifKr.variable}`}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: chapterJsonLd(page) }} />
      <div className={s.top}>
        <Link href={bookHref()} className={s.link}>
          {BOOK.title}
        </Link>
        <Link href={bookHref()} className={s.link}>
          차례로
        </Link>
      </div>
      <article data-book={slug}>
        {page.part && (
          <div className={s.part}>
            <p className={s.partTitle} role="heading" aria-level={1} data-book-text>
              {page.part.title}
            </p>
            <div className={s.body} data-book-text>
              <p>{page.part.intro}</p>
            </div>
          </div>
        )}
        <h1 className={s.title} data-book-text>
          {page.title}
        </h1>
        <p className={s.by}>
          {BOOK.author} · <time dateTime={BOOK.date}>{BOOK.date}</time>
        </p>
        {sections.length > 0 && (
          <nav className={s.toc} aria-labelledby="toc-title">
            <p id="toc-title" className={s.tocTitle}>
              절 목차
            </p>
            <ul className={s.sections}>
              {sections.map((x) => (
                <li key={x.id}>
                  <a href={`#${x.id}`}>{x.s}</a>
                </li>
              ))}
            </ul>
          </nav>
        )}
        <div className={s.body} data-book-text>
          {body.map((x, i) => (
            <Fragment key={i}>{x}</Fragment>
          ))}
        </div>
      </article>
      <nav className={s.pager} aria-label="앞뒤 장">
        {prev ? (
          <Link href={bookHref(prev.slug)} rel="prev">
            <span>← 앞</span>
            {prev.title}
          </Link>
        ) : (
          <span />
        )}
        <Link href={bookHref()} className={s.pagerTop}>
          차례로
        </Link>
        {next ? (
          <Link href={bookHref(next.slug)} rel="next" className={s.next}>
            <span>다음 →</span>
            {next.title}
          </Link>
        ) : (
          <span />
        )}
      </nav>
    </main>
  );
}
