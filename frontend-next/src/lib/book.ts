/** 책 「위험사회에서 중독사회로」 — 화면 자료(data/book · tools/book-build.mts 가 Word 파일에서 만든다)와 영어 차례 (SOC-ADDICT-11). */
import index from '../../data/book/index.json';
import type { BookBlock, BookPage } from './bookDocx';

export type { BookBlock, BookImage, BookPage } from './bookDocx';

export const BOOK = {
  title: '위험사회에서 중독사회로',
  subtitle: '혁명의 전개와 위험, 중독',
  author: '송용찬',
  date: '2027-01-02',
  intro:
    '인지혁명에서 지식혁명까지, 혁명이 만든 위험과 중독의 역사를 따라가며 우리가 지금 어디에 서 있고 어디로 가고 있는지를 묻습니다.',
  titleEn: 'From Risk Society to Addiction Society',
  subtitleEn: 'Revolutions, Risk, and Addiction',
  authorEn: 'Song Yongchan',
  introEn:
    'Following the history of the risks and addictions that revolutions have made, from the Cognitive Revolution to the Knowledge Revolution, this book asks where we stand now and where we are going.',
  pdf: '/book-files/risk-society-to-addiction-society-2027-01-02.pdf',
  pdfName: '위험사회에서_중독사회로_2027-01-02.pdf',
} as const;

const TITLE_EN: Record<string, string> = {
  'part-1': 'Part 1. Where Are We Now?',
  'part-2': 'Part 2. Revolutions, Risk, and Addiction',
  'chapter-1': 'Chapter 1. The Cognitive Revolution',
  'chapter-2': 'Chapter 2. The Agricultural Revolution',
  'chapter-3': 'Chapter 3. The First Industrial Revolution',
  'chapter-4': 'Chapter 4. The Second Industrial Revolution: Between Abundance and Catastrophe',
  'chapter-5': 'Chapter 5. The Information Revolution: The Threshold of the Knowledge Revolution',
  'chapter-6': 'Chapter 6. The Unfolding of the Knowledge Revolution',
  'part-3': 'Part 3. Where Are We Going?',
  references: 'References',
};
export const bookTitleEn = (slug: string) => TITLE_EN[slug];

/** 책으로 갈아 끼운 옛 글 「중독의 과거와 미래」 — 자료는 남아 있고 화면에서만 내렸다 */
export const OLD_ESSAY_ID = 'b1000002-0002-4002-8002-000000000002';

/** 아홉 화면(차례 순) */
export const BOOK_PAGES = index.pages;
export const PART_2 = index.contents.find((c) => c.text.startsWith('제2편'))!.text;
export const isPart2 = (slug: string) => slug.startsWith('chapter-');

export const bookHref = (slug?: string) => (slug ? `/book/${slug}` : '/book');

export async function bookPage(slug: string): Promise<BookPage | null> {
  if (!BOOK_PAGES.some((p) => p.slug === slug)) return null;
  return (await import(`../../data/book/${slug}.json`)).default as BookPage;
}

/** 차례: 화면마다 그 화면의 절 이름(Word 파일의 차례 그대로)과 본문 안 자리 */
export function sectionsOf(slug: string): string[] {
  const title = BOOK_PAGES.find((p) => p.slug === slug)!.title;
  const at = index.contents.findIndex((c) => c.text === title);
  if (at < 0) return [];
  const out: string[] = [];
  for (let i = at + 1; i < index.contents.length && index.contents[i].level > index.contents[at].level; i += 1) out.push(index.contents[i].text);
  return out;
}

/** 제목마다 자리 이름 — 절은 s1, 그 아래는 s1-2 … */
export function headingIds(blocks: readonly BookBlock[]): (string | undefined)[] {
  const n = [0, 0, 0, 0];
  return blocks.map((b) => {
    if (b.t === 'img' || b.t === 'p' || b.t === 'li') return undefined;
    const d = Number(b.t[1]) - 2;
    n[d] += 1;
    n.fill(0, d + 1);
    return `s${n.slice(0, d + 1).join('-')}`;
  });
}

/** 사진의 대신 읽을 글 — 사진 글에서 번호와 출처를 뺀 설명 */
export const imageAlt = (cap: string) => cap.replace(/^<[^>]*>\s*/, '').replace(/\s*출처: [\s\S]*$/, '');
