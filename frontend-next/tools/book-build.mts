// SOC-ADDICT-11 ■1 — 책의 Word 파일을 화면 자료로 옮긴다. 글은 한 글자도 바꾸지 않는다(문단 · 제목 수준 · 그림 자리 그대로).
//
//   node tools/book-build.mts
//     읽는 것: ../docs/book-source/위험사회에서_중독사회로_2027-01-02.docx (읽기만)
//     쓰는 것: data/book/<화면>.json 아홉과 index.json · public/book-files/*.webp(사진마다 두 크기)
//
// 그림 줄이기는 next 에 딸려 온 sharp 를 쓴다(새 꾸러미 0).
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { DOCX_NAME, bookFromDocx, type BookImage } from '../src/lib/bookDocx.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { pages, contents, media } = bookFromDocx(readFileSync(join(root, '..', 'docs', 'book-source', DOCX_NAME)));
const dataDir = join(root, 'data', 'book');
const fileDir = join(root, 'public', 'book-files');
mkdirSync(dataDir, { recursive: true });
rmSync(join(fileDir, 'img'), { recursive: true, force: true });
mkdirSync(join(fileDir, 'img'), { recursive: true });

const WIDE = 1360; // 글 너비 680 의 두 배(선명한 화면)
const SMALL = 720;
const images = pages.flatMap((p) => p.blocks).filter((b): b is BookImage => b.t === 'img');
let bytes = 0;
await Promise.all(
  images.map(async (b) => {
    const src = media(b.file);
    const meta = await sharp(src).metadata();
    const quality = b.file.endsWith('.png') ? 90 : 82;
    const make = async (width: number, name: string) => {
      const out = await sharp(src).resize({ width, withoutEnlargement: true }).webp({ quality }).toBuffer({ resolveWithObject: true });
      writeFileSync(join(fileDir, 'img', name), out.data);
      bytes += out.data.length;
      return out.info;
    };
    const name = b.file.replace(/\.\w+$/, '');
    const big = await make(Math.min(WIDE, meta.width!), `${name}.webp`);
    b.file = `${name}.webp`;
    b.w = big.width;
    b.h = big.height;
    if (big.width > SMALL) {
      await make(SMALL, `${name}-s.webp`);
      b.small = SMALL;
    }
  }),
);
for (const p of pages) writeFileSync(join(dataDir, `${p.slug}.json`), `${JSON.stringify(p)}\n`);
writeFileSync(
  join(dataDir, 'index.json'),
  `${JSON.stringify({ contents, pages: pages.map((p) => ({ slug: p.slug, title: p.title, desc: p.desc })) }, null, 1)}\n`,
);
const ns = (s: string) => s.replace(/\s/g, '').length;
for (const p of pages) {
  const text = [p.part?.title, p.part?.intro, p.title, ...p.blocks.map((b) => (b.t === 'img' ? b.cap : b.s))].join('');
  console.log(p.slug, p.title, '글자', ns(text), '그림', p.blocks.filter((b) => b.t === 'img').length);
}
console.log('그림 파일', (bytes / 1e6).toFixed(1), 'MB');
