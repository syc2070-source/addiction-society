// SOC-ADDICT-12 ■4 — 편집기 · Word 로 갔다가 돌아와도 글이 그대로인지. 실린 화면 모두로 본다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Packer } from 'docx';
import { blocksToDoc, docToBlocks } from './editorDoc.ts';
import { allPagesFromDocx, onePageFromDocx, pagesToDocx } from './writingFiles.ts';
import { countPage, type WritingBlock, type WritingPage } from './writingBlocks.ts';

const dir = (n: string) => fileURLToPath(new URL(`../../data/${n}/`, import.meta.url));
const pagesOf = (n: string) =>
  readdirSync(dir(n))
    .filter((f) => f !== 'index.json')
    .map((f) => [f.replace('.json', ''), JSON.parse(readFileSync(dir(n) + f, 'utf8')) as WritingPage] as const);
const SLUGS = {
  book: ['part-1', 'chapter-1', 'chapter-2', 'chapter-3', 'chapter-4', 'chapter-5', 'chapter-6', 'part-3', 'references'],
  'gambling-policy': [...Array.from({ length: 11 }, (_, i) => `part-${i + 1}`), 'sources'],
};
const made: WritingBlock[] = [
  { t: 'h2', s: '소제목' },
  { t: 'p', s: '굵게 연결 끝', r: [{ s: '굵게', b: true }, { s: ' ' }, { s: '연결', href: 'https://example.org/' }, { s: '', fn: '각주 글' }, { s: ' 끝' }] },
  { t: 'li', s: '하나' },
  { t: 'li', s: '둘' },
  { t: 'li', s: '번호', o: true },
  { t: 'img', file: 'up/00000000-0000-4000-8000-000000000000', cap: '<사진 1> 설명', w: 10, h: 5 },
  { t: 'table', rows: [['가', '나'], ['1', '2 3']] },
];

test('the editor keeps every page exactly', () => {
  for (const w of ['book', 'gambling-policy']) {
    for (const [slug, p] of pagesOf(w)) assert.deepEqual(docToBlocks(blocksToDoc(p.blocks)), p.blocks, `${w}/${slug}`);
  }
  assert.deepEqual(docToBlocks(blocksToDoc(made)), made);
  assert.deepEqual(docToBlocks({ type: 'doc', content: [{ type: 'paragraph' }] }), []);
});

const PNG = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));
const fake = async () => ({ data: PNG, type: 'png' as const, w: 1, h: 1 });
const shape = (p: WritingPage) => ({
  title: p.title,
  part: p.part ?? null,
  blocks: p.blocks.map((b) => (b.t === 'img' ? { t: 'img', cap: b.cap } : b)),
});
const word = async (pages: WritingPage[]) => new Uint8Array(await Packer.toBuffer(await pagesToDocx(pages, fake)));

for (const w of ['book', 'gambling-policy'] as const) {
  test(`Word download and upload bring back the same text: ${w}`, async () => {
    const all = new Map(pagesOf(w));
    const pages = SLUGS[w].map((s) => all.get(s)!);
    assert.equal(all.size, pages.length);
    const back = await allPagesFromDocx(await word(pages), w, SLUGS[w]);
    SLUGS[w].forEach((s, i) => {
      assert.deepEqual(countPage(back.pages[s]), countPage(pages[i]), s);
      assert.deepEqual(shape(back.pages[s]), shape(pages[i]), s);
    });
  });
}

test('one page: bold, links, notes, lists and tables survive Word; a whole book is refused for one page', async () => {
  const p: WritingPage = { title: '제목', blocks: made };
  const back = await onePageFromDocx(await word([p]), 'page', p);
  assert.deepEqual(shape(back.pages.page), shape(p));
  await assert.rejects(onePageFromDocx(await word([p, p]), 'page', p), /2편/);
  await assert.rejects(allPagesFromDocx(await word([p, p, p]), 'book', SLUGS.book), /짝이 맞지 않/);
});
