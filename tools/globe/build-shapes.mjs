// SOC-ADDICT-1 ■2 · ■4 — Natural Earth 파일에서 프런트가 싣는 두 파일을 짓는다(읽기만 · 새 꾸러미 0).
//
//   node tools/globe/build-shapes.mjs [Natural Earth 폴더]
//     기본 폴더: D:/statory-library/addict-map/naturalearth (읽기만)
//
//   ① frontend-next/public/globe/ne110m-countries.json
//        110m 나라 모양에서 필요한 칸만: 부호(ISO3) · 이름(영 · 한) · 대륙 · 모양(고리마다 [경도, 위도, …] 한 줄 · 소수 둘째 자리)
//   ② frontend-next/src/lib/countryCodes.data.ts
//        10m 나라 표의 두 글자 부호 → 세 글자 부호 · 대륙 (모양은 읽지 않는다)
//
// 부호 칸은 ISO_A3_EH · ISO_A2_EH 를 쓴다(ISO_A3 는 프랑스 · 노르웨이가 -99).
// ISO 부호가 없는 곳(110m: 북키프로스 · 소말릴란드)은 Natural Earth 의 ADM0_A3 을 쓰고 iso 를 false 로 적는다. 코소보는 XKX.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const src = process.argv[2] ?? 'D:/statory-library/addict-map/naturalearth';
const read = (f) => JSON.parse(readFileSync(join(src, f), 'utf8'));
const version = readFileSync(join(src, 'VERSION.txt'), 'utf8').trim();

const CONTINENT = {
  Africa: 'AF',
  Asia: 'AS',
  Europe: 'EU',
  'North America': 'NA',
  'South America': 'SA',
  Oceania: 'OC',
  Antarctica: 'AN',
  'Seven seas (open ocean)': 'XX',
};
// 코소보: Natural Earth 는 ISO_A3_EH 를 비우고 두 글자만 XK 로 준다 — 곳간 파일이 쓰는 세 글자 XKX 로 맞춘다(둘 다 ISO 의 사용자 지정 부호)
const iso3 = (p) => (/^[A-Z]{3}$/.test(p.ISO_A3_EH) ? p.ISO_A3_EH : p.ISO_A2_EH === 'XK' ? 'XKX' : null);
const iso2 = (p) => (/^[A-Z]{2}$/.test(p.ISO_A2_EH) ? p.ISO_A2_EH : null);
const r2 = (n) => Math.round(n * 100) / 100;

// ① 110m 모양
const g110 = read('ne_110m_admin_0_countries.geojson');
let points = 0;
const countries = g110.features
  .map((f) => {
    const p = f.properties;
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    const rings = [];
    for (const poly of polys) {
      for (const ring of poly) {
        const flat = [];
        for (const [lon, lat] of ring) flat.push(r2(lon), r2(lat));
        points += ring.length;
        rings.push(flat);
      }
    }
    return {
      iso3: iso3(p) ?? p.ADM0_A3,
      ...(iso3(p) ? {} : { iso: false }),
      name_en: p.NAME_EN,
      name_ko: p.NAME_KO,
      continent: CONTINENT[p.CONTINENT] ?? 'XX',
      rings,
    };
  })
  .sort((a, b) => a.iso3.localeCompare(b.iso3));

const ids = countries.map((c) => c.iso3);
if (new Set(ids).size !== ids.length) throw new Error('duplicate country code in the 110m file');

const shapes = {
  contract: 'globe_shapes_v1',
  source: 'Natural Earth',
  source_url: 'https://www.naturalearthdata.com/',
  scale: '110m',
  file: 'ne_110m_admin_0_countries',
  version,
  license: 'public domain',
  countries,
};
const shapesPath = join(root, 'frontend-next', 'public', 'globe', 'ne110m-countries.json');
mkdirSync(dirname(shapesPath), { recursive: true });
writeFileSync(shapesPath, JSON.stringify(shapes));

// ② 10m 표 → 두 글자 → 세 글자 · 대륙
const g10 = read('ne_10m_admin_0_countries.geojson');
const pairs = new Map();
for (const f of g10.features) {
  const p = f.properties;
  const a2 = iso2(p);
  const a3 = iso3(p);
  if (!a2 || !a3) continue;
  const row = [a3, CONTINENT[p.CONTINENT] ?? 'XX'];
  // 같은 부호가 여러 줄이면(본토 + 딸린 땅) 처음 것 — 세 글자가 다르면 멈춘다
  if (pairs.has(a2) && pairs.get(a2)[0] !== a3) throw new Error(`alpha-2 ${a2} maps to two alpha-3 codes`);
  if (!pairs.has(a2)) pairs.set(a2, row);
}
const sorted = [...pairs.entries()].sort((a, b) => a[0].localeCompare(b[0]));
const lines = sorted.map(([a2, [a3, c]]) => `  ${a2}: ['${a3}', '${c}'],`).join('\n');
const codesPath = join(root, 'frontend-next', 'src', 'lib', 'countryCodes.data.ts');
writeFileSync(
  codesPath,
  `// 지은 파일 — 손으로 고치지 않는다. tools/globe/build-shapes.mjs 가 Natural Earth ${version} 10m 나라 표(ISO_A2_EH · ISO_A3_EH · CONTINENT)에서 짓는다.
// 두 글자 부호 → [세 글자 부호, 대륙]. 대륙: AF 아프리카 · AS 아시아 · EU 유럽 · NA 북아메리카 · SA 남아메리카 · OC 오세아니아 · AN 남극 · XX 대양의 섬.
export type ContinentCode = 'AF' | 'AS' | 'EU' | 'NA' | 'SA' | 'OC' | 'AN' | 'XX';
export const ISO2_TABLE: Record<string, readonly [string, ContinentCode]> = {
${lines}
};
`,
);

console.log(`shapes  ${shapesPath}  countries ${countries.length}  points ${points}  bytes ${JSON.stringify(shapes).length}`);
console.log(`codes   ${codesPath}  pairs ${sorted.length}`);
