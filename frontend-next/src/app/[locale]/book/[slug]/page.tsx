import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { setRequestLocale } from 'next-intl/server';
import WritingArticle from '@/components/WritingArticle';
import { BOOK, BOOK_PAGES, bookHref } from '@/lib/book';
import { chapterJsonLd } from '@/lib/bookMeta';
import { bookContents, livePage } from '@/lib/writings';
import { serifKr } from '../../preview/home/serifFont';
import s from '../book.module.css';

/**
 * 책 본문 아홉 화면 (SOC-ADDICT-11 ■1) — 글은 Word 파일 그대로이고, 관리자 화면에서 고치면 고친 글이 선다(SOC-ADDICT-12 ■4).
 * 영어 주소(/en/book/…)는 next.config 가 영어 책 첫 화면으로 넘긴다.
 */

export const dynamicParams = false;
export const dynamic = 'force-static';
export const revalidate = 60;

/** 부모(언어)와 상관없이 늘 한국어 아홉을 돌려준다 — 영어일 때 빈 목록을 돌려주면 Next 가 이 길의 목록을 통째로 비워 모두 404 가 된다 */
export function generateStaticParams() {
  return BOOK_PAGES.map((p) => ({ locale: 'ko', slug: p.slug }));
}

type Props = { params: Promise<{ locale: string; slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const p = BOOK_PAGES.find((x) => x.slug === slug);
  if (!p) return {};
  const live = (await bookContents()).pages.find((x) => x.slug === slug);
  const title = `${live?.title ?? p.title} · ${BOOK.title}`;
  return {
    title,
    description: p.desc,
    authors: [{ name: BOOK.author }],
    alternates: { canonical: bookHref(slug) },
    openGraph: { type: 'article', url: bookHref(slug), title, description: p.desc, publishedTime: BOOK.date, authors: [BOOK.author], siteName: 'Addiction Society', locale: 'ko_KR' },
  };
}

export default async function BookChapterPage({ params }: Props) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const page = locale === 'ko' ? await livePage('book', slug) : null;
  if (!page) notFound();
  const { pages } = await bookContents();
  const at = pages.findIndex((p) => p.slug === slug);
  const near = (i: number) => (pages[i] ? { href: bookHref(pages[i].slug), title: pages[i].title } : undefined);
  return (
    <main className={`${s.book} ${serifKr.variable}`}>
      <WritingArticle
        page={page}
        slug={slug}
        top={{ href: bookHref(), title: BOOK.title }}
        by={BOOK}
        tocTitle="절 목차"
        prev={near(at - 1)}
        next={near(at + 1)}
        jsonLd={chapterJsonLd({ slug, title: page.title, desc: BOOK_PAGES[at].desc })}
        unit="장"
      />
    </main>
  );
}
