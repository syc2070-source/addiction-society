/** 「도박중독과 정책」 열한 편 — 화면 자료(data/gambling-policy · tools/essays-build.mts 가 Word 파일에서 만든다)와 영어 차례 (SOC-ADDICT-12 ■3). */
import index from '../../data/gambling-policy/index.json';
import type { WritingPage } from './writingBlocks.ts';

export const ESSAYS = {
  title: '도박중독과 정책',
  author: '송용찬',
  date: '2027-01-02',
  intro: '도박중독은 무엇이고 왜 빠지는지, 처벌과 치료 사이에서 정책은 무엇을 놓치고 있는지를 열한 편의 글로 묻습니다.',
  titleEn: 'Gambling Addiction and Policy',
  authorEn: 'Song Yongchan',
  introEn:
    'Eleven essays asking what gambling addiction is, why people fall into it, and what policy misses between punishment and treatment.',
} as const;

const TITLE_EN = [
  'What Is Gambling Addiction?',
  'Why Do People Fall into It?',
  'A Country That Bans Gambling, or One That Sells It?',
  'The Casino in Your Hand',
  'The Punished Patient',
  'Where Is the Treatment?',
  'What Do Other Countries Do?',
  'Who Pays?',
  'Recovery Has No End',
  'Why Does Nothing Change?',
  'What Has to Change?',
];

/** 열한 편(차례 순) — line 은 차례 표의 「하는 말 한 줄」 */
export const ESSAY_PAGES = index.pages;
export const essayTitleEn = (i: number) => `${i + 1}. ${TITLE_EN[i]}`;
export const essayHref = (slug?: string) => (slug ? `/gambling-policy/${slug}` : '/gambling-policy');

export async function essayPage(slug: string): Promise<WritingPage | null> {
  if (slug !== 'sources' && !ESSAY_PAGES.some((p) => p.slug === slug)) return null;
  return (await import(`../../data/gambling-policy/${slug}.json`)).default as WritingPage;
}

/** 검색 설명 = 첫 문단의 앞 문장 */
export function firstSentences(page: WritingPage): string {
  let out = '';
  for (const b of page.blocks) {
    if (b.t !== 'p') continue;
    for (const s of b.s.split(/(?<=\.) /)) {
      if (out && out.length + s.length > 150) return out;
      out = out ? `${out} ${s}` : s;
    }
    if (out.length > 60) break;
  }
  return out;
}
