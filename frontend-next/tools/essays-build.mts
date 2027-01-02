// SOC-ADDICT-12 ■3 — 「도박중독과 정책」의 Word 파일을 화면 자료로 옮긴다. 글은 한 글자도 바꾸지 않는다.
//
//   node tools/essays-build.mts
//     읽는 것: ../docs/book-source/도박중독과_정책_글_2027-01-02.docx (읽기만)
//     쓰는 것: data/gambling-policy/{index,part-1…part-11,sources}.json
//
// 싣지 않는 것(지시): 맨 앞의 안내 문단 · 차례 표의 「(임시)」와 「단계」 열 · 확인하지 못한 것의 표 · 쓰지 않은 것 · 출처 앞의 안내 문단.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ESSAYS_DOCX, essaysFromDocx } from '../src/lib/essaysDocx.ts';
import { countPage } from '../src/lib/writingBlocks.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { pages, index } = await essaysFromDocx(new Uint8Array(readFileSync(join(root, '..', 'docs', 'book-source', ESSAYS_DOCX))));
const dir = join(root, 'data', 'gambling-policy');
mkdirSync(dir, { recursive: true });
let chars = 0;
for (const [slug, p] of Object.entries(pages)) {
  writeFileSync(join(dir, `${slug}.json`), `${JSON.stringify(p)}\n`);
  const n = countPage(p).chars;
  chars += n;
  console.log(slug, p.title, '글자', n, '표', p.blocks.filter((b) => b.t === 'table').length);
}
writeFileSync(join(dir, 'index.json'), `${JSON.stringify(index, null, 1)}\n`);
console.log('모두', chars);
