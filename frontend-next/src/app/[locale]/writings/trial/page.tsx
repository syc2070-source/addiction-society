import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { setRequestLocale } from 'next-intl/server';
import WritingArticle from '@/components/WritingArticle';
import { ESSAYS } from '@/lib/essays';
import { livePage } from '@/lib/writings';
import s from '../../book/book.module.css';

/** 시험용 글 (SOC-ADDICT-12 ■4) — 관리자 화면의 저장과 되돌리기를 시험할 때만 글이 있다. 글이 없으면 404 · 어디에서도 잇지 않는다. */

export const dynamic = 'force-static';
export const revalidate = 60;
export const metadata: Metadata = { title: '시험용 글', robots: { index: false, follow: false } };

export default async function TrialPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const page = locale === 'ko' ? await livePage('trial', 'page') : null;
  if (!page) notFound();
  return (
    <main className={s.book}>
      <WritingArticle page={page} slug="trial" top={{ href: '/lab', title: '중독사회론' }} by={ESSAYS} tocTitle="이 글의 순서" unit="편" />
    </main>
  );
}
