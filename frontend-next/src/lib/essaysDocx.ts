/** 「도박중독과 정책」의 Word 파일을 열한 편과 출처로 나눈다 — 만들 때(tools/essays-build.mts)와 시험에서만 쓴다. */
import { readDocx, toBlocks, type DocxItem } from './docxRead.ts';
import type { WritingPage } from './writingBlocks.ts';

export const ESSAYS_DOCX = '도박중독과_정책_글_2027-01-02.docx';
const isEssay = (s: string) => /^\S+째 글\. /.test(s);

export async function essaysFromDocx(buf: Uint8Array<ArrayBuffer>) {
  const { items } = await readDocx(buf);
  const at = (f: (x: DocxItem) => boolean, from = 0) => {
    const i = items.findIndex((x, k) => k >= from && f(x));
    if (i < 0) throw new Error('원고의 짜임이 다릅니다.');
    return i;
  };
  const heads = items.flatMap((x, i) => (x.kind === 'p' && x.level === 2 && isEssay(x.text) ? [i] : []));
  const end = at((x) => x.kind === 'p' && x.text === '출처와 확인하지 못한 것');
  const from = at((x) => x.kind === 'p' && x.text === '찾아서 확인한 것', end) + 1;
  const to = at((x) => x.kind === 'p' && x.level > 0, from);
  const pages: Record<string, WritingPage> = {};
  heads.forEach((h, k) => {
    const head = items[h];
    pages[`part-${k + 1}`] = { title: head.kind === 'p' ? head.text : '', blocks: toBlocks(items.slice(h + 1, heads[k + 1] ?? end)) };
  });
  pages.sources = { title: '출처', blocks: toBlocks(items.slice(from, to)) };
  const table = items.find((x) => x.kind === 'table');
  if (!table || table.rows[0][1] !== '제목(임시)' || table.rows.length !== heads.length + 1) throw new Error('차례 표의 짜임이 다릅니다.');
  const index = {
    pages: table.rows.slice(1).map((r, i) => {
      const slug = `part-${i + 1}`;
      if (!pages[slug].title.endsWith(r[1])) throw new Error(`차례와 제목이 다름: ${r[1]}`);
      return { slug, title: pages[slug].title, line: r[2] };
    }),
  };
  return { items, pages, index, ranges: { essays: [heads[0], end] as const, sources: [from, to] as const } };
}
