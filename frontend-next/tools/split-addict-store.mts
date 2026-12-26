// SOC-ADDICT-1 ■3 — 곳간 내보내기 한 파일을 나라별로 나눠 싣는다(읽기만 · 지우기 0 · 새 꾸러미 0).
//
//   node tools/split-addict-store.mts [내보내기 파일]        (frontend-next 에서)
//     기본 파일: D:/statory-library/export/addict_store_export_v1.json (읽기만)
//
//   data/statory/addict_store/index.json              머리 · 나라 한 줄씩 · 지표 목록 · 원 파일 크기와 sha256
//   data/statory/addict_store/countries/<ISO3>.json   나라 하나
//   public/addict-store/values/<n>.json               지표 하나의 나라별 값(지구본)
//
// 꼴이 계약(addict_store_export_v1)과 다르면 아무것도 쓰지 않고 멈춘다.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStore, splitStore, STORE_DIR, STORE_INDEX_FILE } from '../src/lib/addictStore.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = process.argv[2] ?? 'D:/statory-library/export/addict_store_export_v1.json';

const bytes = readFileSync(src);
const parsed = parseStore(JSON.parse(bytes.toString('utf8')));
if (!parsed) {
  console.error(`not an addict_store_export_v1 file: ${src} — nothing written`);
  process.exit(1);
}
const split = splitStore(parsed, {
  bytes: bytes.length,
  sha256: createHash('sha256').update(bytes).digest('hex'),
});

const dataDir = join(root, 'data', 'statory', STORE_DIR);
const valuesDir = join(root, 'public', 'addict-store', 'values');
mkdirSync(join(dataDir, 'countries'), { recursive: true });
mkdirSync(valuesDir, { recursive: true });

let out = 0;
const write = (path: string, body: unknown) => {
  const text = JSON.stringify(body);
  writeFileSync(path, text);
  out += Buffer.byteLength(text);
};
write(join(dataDir, STORE_INDEX_FILE), split.index);
for (const c of split.countries) write(join(dataDir, 'countries', `${c.iso3}.json`), c);
for (const v of split.values) write(join(valuesDir, `${v.id}.json`), v.body);

const rows = parsed.countries.reduce(
  (s, c) => s + c.cells.reduce((n, cell) => n + cell.indicators.length, 0),
  0,
);
console.log(`source      ${src}  ${bytes.length} bytes  sha256 ${split.index.source_file?.sha256}`);
console.log(`exported_at ${parsed.meta.exported_at}  fields ${parsed.meta.fields.length}  layers ${parsed.meta.layers.length}`);
console.log(`countries   ${parsed.countries.length} (dropped ${parsed.droppedCountries})  indicator rows ${rows} (dropped ${parsed.droppedIndicators})`);
console.log(`indicators  ${split.index.indicators.length} value files  written ${out} bytes in ${1 + split.countries.length + split.values.length} files`);
