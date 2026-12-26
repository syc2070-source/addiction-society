// 지구본의 작은 나라 점 짓기 (SOC-ADDICT-2 ■4).
//
// 110m 나라 모양(public/globe/ne110m-countries.json)에 없는데 나라 페이지가 있는 나라를 점으로 그리려고,
// Natural Earth 10m 나라 표의 이름표 자리(LABEL_X · LABEL_Y)를 읽어 public/globe/small-countries.json 을 짓는다.
// 10m 나라 표에 따로 없는 곳(프랑스 해외 레지옹: 과들루프 · 마르티니크 · 프랑스령 기아나 · 레위니옹)은
// 10m 행정구역 표(admin_1)의 그 구역 자리(latitude · longitude)를 쓴다.
// 자리를 찾지 못한 나라는 점을 짓지 않고 이름을 찍는다(지어내지 않는다).
//
// 쓰는 법: node tools/build-globe-points.mts [Natural Earth 폴더]
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const src = process.argv[2] ?? 'D:/statory-library/addict-map/naturalearth';
const read = (f: string) => JSON.parse(readFileSync(f, 'utf8'));

const CONTINENT: Record<string, string> = {
  Africa: 'AF', Antarctica: 'AN', Asia: 'AS', Europe: 'EU', 'North America': 'NA', Oceania: 'OC', 'South America': 'SA',
};
/** 10m 나라 표에 따로 없는 곳 → 10m 행정구역 표의 ISO 3166-2 부호 */
const ADMIN1: Record<string, { code: string; continent: string }> = {
  GLP: { code: 'FR-GP', continent: 'NA' },
  MTQ: { code: 'FR-MQ', continent: 'NA' },
  GUF: { code: 'FR-GF', continent: 'SA' },
  REU: { code: 'FR-RE', continent: 'AF' },
  MYT: { code: 'FR-YT', continent: 'AF' },
};

const shapes = read(join(root, 'public', 'globe', 'ne110m-countries.json'));
const index = read(join(root, 'data', 'statory', 'addict_store', 'index.json'));
const drawn = new Set<string>(shapes.countries.map((c: { iso3: string }) => c.iso3));
const wanted: string[] = index.countries.map((c: { iso3: string }) => c.iso3).filter((c: string) => !drawn.has(c));

type P = Record<string, string | number | null>;
const g10: { features: Array<{ properties: P }> } = read(join(src, 'ne_10m_admin_0_countries.geojson'));
const byCode = new Map<string, P>();
for (const f of g10.features) {
  const p = f.properties;
  const a3 = /^[A-Z]{3}$/.test(String(p.ISO_A3_EH)) ? String(p.ISO_A3_EH) : p.ISO_A2_EH === 'XK' ? 'XKX' : String(p.ADM0_A3);
  if (!byCode.has(a3)) byCode.set(a3, p);
}
let admin1: { features: Array<{ properties: P }> } | null = null;

const r2 = (n: number) => Math.round(n * 100) / 100;
const points: Array<{ iso3: string; name_en: string; name_ko: string; continent: string; lon: number; lat: number }> = [];
const missing: string[] = [];
for (const iso3 of wanted) {
  const p = byCode.get(iso3);
  if (p && Number.isFinite(p.LABEL_X) && Number.isFinite(p.LABEL_Y)) {
    points.push({
      iso3,
      name_en: String(p.NAME_EN ?? p.NAME),
      name_ko: String(p.NAME_KO ?? ''),
      continent: CONTINENT[String(p.CONTINENT)] ?? 'XX',
      lon: r2(Number(p.LABEL_X)),
      lat: r2(Number(p.LABEL_Y)),
    });
    continue;
  }
  const a = ADMIN1[iso3];
  if (a) {
    admin1 ??= read(join(src, 'ne_10m_admin_1_states_provinces.geojson'));
    const q = admin1!.features.find((f) => f.properties.iso_3166_2 === a.code)?.properties;
    if (q && Number.isFinite(q.longitude) && Number.isFinite(q.latitude)) {
      points.push({
        iso3,
        name_en: String(q.name_en ?? q.name),
        name_ko: String(q.name_ko ?? ''),
        continent: a.continent,
        lon: r2(Number(q.longitude)),
        lat: r2(Number(q.latitude)),
      });
      continue;
    }
  }
  missing.push(iso3);
}
points.sort((a, b) => a.iso3.localeCompare(b.iso3));
const out = {
  source: 'Natural Earth',
  version: readFileSync(join(src, 'VERSION.txt'), 'utf8').trim(),
  note: 'label positions of countries that have no shape in the 110m file (10m admin_0 LABEL_X/LABEL_Y; admin_1 for French overseas regions)',
  points,
};
const file = join(root, 'public', 'globe', 'small-countries.json');
const text = JSON.stringify(out);
writeFileSync(file, text);
console.log(`points ${points.length} of ${wanted.length} wanted · ${text.length} chars · ${file}`);
console.log(`no position found: ${missing.length} ${missing.join(' ')}`);
console.log(points.map((p) => `${p.iso3} ${p.name_ko || p.name_en} ${p.lon},${p.lat}`).join(' | '));
