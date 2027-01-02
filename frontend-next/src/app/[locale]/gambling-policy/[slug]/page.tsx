import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { setRequestLocale } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import WritingArticle from '@/components/WritingArticle';
import { ESSAYS, ESSAY_PAGES, SOURCES_NOTE, essayHref, firstSentences } from '@/lib/essays';
import { essayJsonLd } from '@/lib/bookMeta';
import { essayContents, livePage } from '@/lib/writings';
import { serifKr } from '../../preview/home/serifFont';
import s from '../../book/book.module.css';

/** 「도박중독과 정책」 열한 편 (SOC-ADDICT-12 ■3) — 책의 본문 화면과 같은 꼴. 영어 주소는 next.config 가 영어 차례로 넘긴다. */

export const dynamicParams = false;
export const dynamic = 'force-static';
export const revalidate = 60;

/** 책과 같은 까닭으로 언어와 상관없이 늘 한국어 열한 편 */
export function generateStaticParams() {
  return ESSAY_PAGES.map((p) => ({ locale: 'ko', slug: p.slug }));
}

type Props = { params: Promise<{ locale: string; slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  if (!ESSAY_PAGES.some((x) => x.slug === slug)) return {};
  const p = await livePage('gambling-policy', slug);
  if (!p) return {};
  const title = `${p.title} · ${ESSAYS.title}`;
  const description = firstSentences(p);
  return {
    title,
    description,
    authors: [{ name: ESSAYS.author }],
    alternates: { canonical: essayHref(slug) },
    openGraph: { type: 'article', url: essayHref(slug), title, description, publishedTime: ESSAYS.date, authors: [ESSAYS.author], siteName: 'Addiction Society', locale: 'ko_KR' },
  };
}

export default async function EssayPage({ params }: Props) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const page = locale === 'ko' ? await livePage('gambling-policy', slug) : null;
  if (!page) notFound();
  const { pages } = await essayContents();
  const at = pages.findIndex((p) => p.slug === slug);
  const near = (i: number) => (pages[i] ? { href: essayHref(pages[i].slug), title: pages[i].title } : undefined);
  return (
    <main className={`${s.book} ${serifKr.variable}`}>
      <WritingArticle
        page={page}
        slug={slug}
        top={{ href: essayHref(), title: ESSAYS.title }}
        by={ESSAYS}
        tocTitle="이 글의 순서"
        prev={near(at - 1)}
        next={near(at + 1)}
        jsonLd={essayJsonLd({ slug, title: page.title, desc: firstSentences(page) })}
        unit="편"
        foot={
          <aside className={s.sourcesNote} data-sources-note>
            <p>{SOURCES_NOTE}</p>
            <Link href={`${essayHref()}#sources`} className={s.link}>
              출처
            </Link>
          </aside>
        }
      />
    </main>
  );
}
