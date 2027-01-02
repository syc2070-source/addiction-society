/**
 * 지금 실린 글 (SOC-ADDICT-12 ■4) — 관리자 화면에서 고친 판이 있으면 그것을, 없으면 사이트에 딸려 온 처음 글을 쓴다.
 * 저장하면 관리자 화면이 곧바로 비우고(/api/revalidate/writings), 비우지 못해도 60초 안에 새 글이 실린다.
 * 서버를 읽지 못하면: 빌드 때는 처음 글로 그리고, 실행 중에는 던져서 앞서 그린 화면을 그대로 둔다(옛 글로 되돌아가지 않게).
 */
import { BOOK, BOOK_PAGES, bookPage, sectionsOf } from './book';
import { ESSAYS, ESSAY_PAGES, essayPage } from './essays';
import type { WritingPage } from './writingBlocks';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
export const WRITINGS_TAG = 'writings';
export type WritingKey = 'book' | 'gambling-policy' | 'trial';

interface LiveSummary {
  pages: Array<{ slug: string; version: number; title: string; part: string | null; sections: string[]; updatedAt: string }>;
  pdf: { createdAt: string; size: number } | null;
}

async function read<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${API_URL}/api/writings/${path}`, {
      next: { revalidate: 60, tags: [WRITINGS_TAG] },
      signal: AbortSignal.timeout(20_000),
    });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as T;
  } catch (e) {
    if (process.env.NEXT_PHASE === 'phase-production-build' || process.env.NODE_ENV !== 'production') return null;
    throw e;
  }
}

export const basePage = (w: WritingKey, slug: string): Promise<WritingPage | null> =>
  w === 'book' ? bookPage(slug) : w === 'gambling-policy' ? essayPage(slug) : Promise.resolve(null);

export async function livePage(w: WritingKey, slug: string): Promise<(WritingPage & { updatedAt?: string }) | null> {
  return (await read<WritingPage & { updatedAt: string }>(`${w}/${slug}`)) ?? (await basePage(w, slug));
}

/** 두 글의 소개 — 관리자 화면에서 고친 것이 있으면 그것을(제목 자리 = 한국어 · 첫 문단 = 영어). 서버를 읽지 못하면 처음 소개로 그린다. */
export interface Intro {
  ko: string;
  en: string;
}
export const BASE_INTRO: Record<'book' | 'gambling-policy', Intro> = {
  book: { ko: BOOK.intro, en: BOOK.introEn },
  'gambling-policy': { ko: ESSAYS.intro, en: ESSAYS.introEn },
};
export async function liveIntro(w: 'book' | 'gambling-policy'): Promise<Intro> {
  const v = await read<WritingPage>(`${w}/intro`).catch(() => null);
  const first = v?.blocks[0];
  return v ? { ko: v.title, en: first && 's' in first ? first.s : BASE_INTRO[w].en } : BASE_INTRO[w];
}
export async function liveIntros(): Promise<Record<'book' | 'gambling-policy', Intro>> {
  const [book, essays] = await Promise.all([liveIntro('book'), liveIntro('gambling-policy')]);
  return { book, 'gambling-policy': essays };
}

const pdfDate = (iso: string) => new Date(Date.parse(iso) + 9 * 3600_000).toISOString().slice(0, 10);

/** 책의 차례 — 고친 화면은 고친 제목과 소제목으로 */
export async function bookContents() {
  const live = await read<LiveSummary>('book');
  return {
    pages: BOOK_PAGES.map((p) => {
      const x = live?.pages.find((v) => v.slug === p.slug);
      return { slug: p.slug, title: x?.title ?? p.title, sections: x?.sections ?? sectionsOf(p.slug) };
    }),
    part2: live?.pages.find((v) => v.slug === 'chapter-1')?.part ?? null,
    /** 고친 글로 다시 만든 PDF 의 날(없으면 처음 PDF) */
    pdf: live?.pdf ? pdfDate(live.pdf.createdAt) : null,
  };
}

export async function essayContents() {
  const live = await read<LiveSummary>('gambling-policy');
  return {
    pages: ESSAY_PAGES.map((p) => ({ ...p, title: live?.pages.find((v) => v.slug === p.slug)?.title ?? p.title })),
    pdf: live?.pdf ? pdfDate(live.pdf.createdAt) : null,
  };
}
