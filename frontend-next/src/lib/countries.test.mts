// SOC-ADDICT-1 — 카드 연도 검사 · 나라 부호 대응 · 곳간 내보내기 읽기와 나눠 싣기 · 나라 쪽 글(en 한글 0) · 지구본 셈.
// 시계에 기대지 않는다(날짜는 모두 시험 안의 글). 모델 0 · 망 0.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import {
  REAL_FILE,
  YEAR_MIN,
  cardsOfType,
  exportYear,
  parseExport,
  typeTiles,
  yearInRange,
} from './statoryEvidence.ts';
import { WORLD_ISO3, continentOf, toIso2, toIso3 } from './countryCodes.ts';
import { ISO2_TABLE } from './countryCodes.data.ts';
import {
  STORE_INDEX_FILE,
  cardCountsByCountry,
  cellView,
  fieldType,
  labelOf,
  loadStoreCountry,
  loadStoreIndex,
  parseStore,
  partialScope,
  splitStore,
  storeCardCounts,
  valueText,
} from './addictStore.ts';
import {
  STORE_UNIT_EN,
  byContinent,
  countriesModel,
  countryNameOf,
  fieldCoverage,
  globeDatasets,
  labelText,
  unitText,
} from './countryPages.ts';
import {
  indexShapes,
  makeScale,
  pickCountry,
  pointInRings,
  pressAction,
  project,
  rampColor,
  readValue,
  unproject,
} from '../globe/addict-globe.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const HANGUL = /[가-힣ㄱ-ㆎ]/;

// ── ■1 카드 연도 ─────────────────────────────────────────────

const rawCard = (id: string, year: number, o: Record<string, unknown> = {}) => ({
  card_id: id,
  type: '스마트폰',
  title: `t ${id}`,
  year,
  country: 'KR',
  approved_at: '2026-11-01',
  license: 'cc_by',
  ...o,
});

test('card year: below 1900 or after the export year reads as none; the card stays; ranges skip it', () => {
  const parsed = parseExport({
    version: 'evidence_export_v1',
    exported_at: '2026-12-26T02:37:07Z',
    cards: [
      rawCard('a', 1998),
      rawCard('b', 2094),
      rawCard('c', 2027),
      rawCard('d', 2026),
      rawCard('e', 1899),
      rawCard('f', 1900),
    ],
  });
  assert.ok(parsed);
  assert.equal(parsed.dropped, 0);
  assert.equal(parsed.data.cards.length, 6); // 카드는 싣는다
  assert.equal(parsed.yearless, 3);
  assert.deepEqual(
    parsed.data.cards.map((c) => [c.card_id, c.year]),
    [['a', 1998], ['b', null], ['c', null], ['d', 2026], ['e', null], ['f', 1900]],
  );
  const tile = typeTiles(parsed.data).find((x) => x.type === 'smartphone');
  assert.deepEqual([tile?.n, tile?.yearFrom, tile?.yearTo], [6, 1900, 2026]);
  // 목록: 연도 내림 · 해 없는 카드는 맨 뒤
  assert.deepEqual(
    cardsOfType(parsed.data, 'smartphone').map((c) => c.year),
    [2026, 1998, 1900, null, null, null],
  );
});

test('card year: the upper bound is the year in exported_at, never the clock', () => {
  assert.equal(exportYear('2026-12-26T02:37:07Z'), 2026);
  assert.equal(exportYear('x'), null);
  assert.equal(YEAR_MIN, 1900);
  assert.ok(yearInRange(2030, null)); // 내보낸 해를 모르면 위쪽 검사 없음
  assert.ok(!yearInRange(1899, null));
  // 같은 카드가 내보낸 해에 따라 달리 읽힌다(시계와 무관)
  const at = (exported_at: string) =>
    parseExport({ version: 'evidence_export_v1', exported_at, cards: [rawCard('a', 2027)] })?.data.cards[0].year;
  assert.equal(at('2026-12-26'), null);
  assert.equal(at('2027-01-02'), 2027);
  const src = readFileSync(join(root, 'src', 'lib', 'statoryEvidence.ts'), 'utf8');
  assert.ok(!/Date\.now|new Date\(/.test(src), 'statoryEvidence.ts must not read the clock');
  // 해 있는 카드가 하나도 없는 유형 — 범위 0 · 0(화면은 범위를 적지 않는다)
  const none = parseExport({ version: 'evidence_export_v1', exported_at: '2026-01-01', cards: [rawCard('z', 2094)] });
  const tile = none ? typeTiles(none.data)[0] : null;
  assert.deepEqual([tile?.n, tile?.yearFrom, tile?.yearTo], [1, 0, 0]);
});

test('real card file (if present): every tile range sits inside 1900..export year', (t) => {
  const f = join(root, 'data', 'statory', REAL_FILE);
  if (!existsSync(f)) {
    t.skip('no real export');
    return;
  }
  const parsed = parseExport(JSON.parse(readFileSync(f, 'utf8')));
  assert.ok(parsed);
  const max = exportYear(parsed.data.exported_at);
  assert.ok(max !== null);
  for (const tile of typeTiles(parsed.data)) {
    assert.ok(tile.yearFrom >= YEAR_MIN && tile.yearTo <= max, `${tile.type}: ${tile.yearFrom}~${tile.yearTo}`);
  }
  // ■2: 카드에 든 두 글자 나라 부호는 모두 세 글자로 바뀐다
  const codes = new Set(parsed.data.cards.map((c) => c.country).filter(Boolean));
  for (const c of codes) assert.match(toIso3(c) ?? '', /^[A-Z]{3}$/, `card country ${c}`);
});

// ── ■2 나라 부호 ─────────────────────────────────────────────

test('country codes: KR → KOR, WORLD → WLD, unknown and empty → null, alpha-3 passes through', () => {
  assert.equal(toIso3('KR'), 'KOR');
  assert.equal(toIso3('kr'), 'KOR');
  assert.equal(toIso3('WORLD'), 'WLD');
  assert.equal(WORLD_ISO3, 'WLD');
  assert.equal(toIso3('US'), 'USA');
  assert.equal(toIso3('GB'), 'GBR');
  assert.equal(toIso3('HK'), 'HKG');
  assert.equal(toIso3('KOR'), 'KOR');
  assert.equal(toIso3(''), null);
  assert.equal(toIso3(null), null);
  assert.equal(toIso3('ZZ'), null);
  assert.equal(toIso3('한국'), null);
  assert.equal(toIso2('KOR'), 'KR');
  assert.equal(toIso2('WLD'), null);
  assert.equal(continentOf('KOR'), 'AS');
  assert.equal(continentOf('WLD'), null);
  // 표: 두 글자 → 세 글자가 하나씩 · 거꾸로도 하나씩
  const a3 = Object.values(ISO2_TABLE).map((x) => x[0]);
  assert.equal(new Set(a3).size, a3.length);
  for (const [a2, [x]] of Object.entries(ISO2_TABLE)) {
    assert.match(a2, /^[A-Z]{2}$/);
    assert.match(x, /^[A-Z]{3}$/);
  }
});

// ── ■3 곳간 내보내기 ─────────────────────────────────────────

const ind = (code: string, o: Record<string, unknown> = {}) => ({
  code,
  name: `지표 ${code}`,
  name_en: null,
  value: 1,
  value_text: null,
  unit: '%',
  year: 2022,
  population: '성인',
  source: '시험 출처',
  source_url: 'https://example.org/x',
  measures: '무엇을 잰 수',
  our_reading: false,
  ...o,
});

/** 합성 묶음 — 실제 나라 값이 아니다(시험 자리에만) */
const STORE = {
  version: 1,
  contract: 'addict_store_export_v1',
  exported_at: '2026-12-26T03:00:00Z',
  source: 'statory',
  fields: ['알코올', '도박', '마약', '디지털', '담배'],
  layers: ['유병', '피해', '정책', '서비스'],
  countries: [
    {
      iso3: 'KOR',
      name_ko: '대한민국',
      name_en: 'South Korea',
      continent: 'Asia',
      cells: [
        {
          field: '알코올',
          layer: '유병',
          indicators: [
            ind('alc_a', { name_en: 'Indicator A', value: 12.5, year: 2021 }),
            ind('alc_a', { name_en: 'Indicator A', value: 13.5, year: 2023 }),
            ind('alc_b', { value: null, value_text: '자료 없음', our_reading: true }),
            ind('alc_c', { value: null, value_text: null, name_en: 'Indicator C', source: 'WHO', year: null }),
            { name: '부호 없는 줄' },
          ],
        },
        { field: '도박', layer: '유병', indicators: [] },
      ],
      policy_summary: [{ field: '알코올', items_total: 10, items_with_value: 4 }],
      card_counts: { 알코올: 3, 디지털: 2, total: 5 },
      news_counts: { 알코올: 7 },
    },
    {
      iso3: 'USA',
      name_ko: '미국',
      name_en: 'United States',
      continent: '북아메리카',
      cells: [{ field: '알코올', layer: '유병', indicators: [ind('alc_a', { name_en: 'Indicator A', value: 9, year: 2020 })] }],
      policy_summary: [],
      card_counts: {},
      news_counts: {},
    },
    { iso3: 'usa', cells: [] }, // 겹친 부호 → 뺀다
    { iso3: '한국', cells: [] }, // 꼴 틀림 → 뺀다
  ],
};

test('store export: header checked, bad rows dropped one by one, wrong contract → null', () => {
  assert.equal(parseStore({ ...STORE, contract: 'other' }), null);
  assert.equal(parseStore({ ...STORE, countries: 'x' }), null);
  assert.equal(parseStore(null), null);
  const p = parseStore(STORE);
  assert.ok(p);
  assert.equal(p.countries.length, 2);
  assert.equal(p.droppedCountries, 2);
  assert.equal(p.droppedIndicators, 1);
  assert.deepEqual(p.meta.fields.map((f) => f.code), ['알코올', '도박', '마약', '디지털', '담배']);
  assert.equal(p.meta.layers.length, 4);
  const kor = p.countries[0];
  assert.equal(kor.continent, 'AS');
  assert.equal(p.countries[1].continent, 'NA');
  assert.equal(kor.cells[0].indicators.length, 4);
  assert.equal(kor.cells[0].indicators[2].our_reading, true);
  // 분야 · 겹을 이름표 객체로 줘도 읽는다
  const o = parseStore({ ...STORE, fields: [{ code: 'alcohol', name_ko: '알코올', name_en: 'Alcohol' }] });
  assert.deepEqual(o?.meta.fields, [{ code: 'alcohol', name_ko: '알코올', name_en: 'Alcohol' }]);
});

test('store export: split per country — index, one file per country, one values file per indicator (latest year)', () => {
  const p = parseStore(STORE);
  assert.ok(p);
  const s = splitStore(p, { bytes: 10, sha256: 'x' });
  assert.deepEqual(s.index.countries.map((c) => c.iso3), ['KOR', 'USA']);
  assert.deepEqual(s.index.countries[0].fields, { 알코올: [3, 4], 도박: [0, 0] });
  assert.deepEqual(s.index.indicators.map((i) => [i.id, i.code, i.countries]), [[0, 'alc_a', 2], [1, 'alc_b', 0], [2, 'alc_c', 0]]);
  // 한 나라에 같은 지표가 두 해 → 늦은 해
  assert.deepEqual(s.values[0].body.values, { KOR: [13.5, 2023], USA: [9, 2020] });
  // 머리 파일에는 지표 줄이 없다(나라 쪽만 제 파일을 읽는다)
  assert.ok(!JSON.stringify(s.index).includes('무엇을 잰 수'));

  const dir = mkdtempSync(join(tmpdir(), 'soc-addict-'));
  assert.equal(loadStoreIndex({ dir }), null); // 없으면 「자료 준비 중」
  mkdirSync(join(dir, 'countries'));
  writeFileSync(join(dir, STORE_INDEX_FILE), JSON.stringify(s.index));
  for (const c of s.countries) writeFileSync(join(dir, 'countries', `${c.iso3}.json`), JSON.stringify(c));
  assert.equal(loadStoreIndex({ dir })?.countries.length, 2);
  assert.equal(loadStoreCountry('KOR', { dir })?.cells.length, 2);
  assert.equal(loadStoreCountry('JPN', { dir }), null);
  assert.equal(loadStoreCountry('../x', { dir }), null);
});

test('country page text: ko shows every row; en lists only rows with an English name and counts the rest; no Hangul in en', () => {
  const p = parseStore(STORE);
  assert.ok(p);
  const cell = p.countries[0].cells[0];
  const ko = cellView(cell, 'ko');
  assert.deepEqual([ko.rows.length, ko.koreanOnly], [4, 0]);
  const en = cellView(cell, 'en');
  assert.deepEqual([en.rows.length, en.koreanOnly], [3, 1]);
  for (const r of en.rows) assert.doesNotMatch(r.name_en ?? '', HANGUL);
  // 값 글: 수 → 그대로 · 값 글 → ko 그대로 · en 은 한글이면 꼬리표 · 둘 다 없으면 null(「공식 수 없음」)
  const [a, , b, c] = cell.indicators;
  assert.equal(valueText(a, 'ko'), '12.5');
  assert.equal(valueText(a, 'en'), '12.5');
  assert.equal(valueText(b, 'ko'), '자료 없음');
  assert.equal(valueText(b, 'en'), 'korean');
  assert.equal(valueText(c, 'ko'), null);
  assert.equal(valueText(c, 'en'), null);
  // 분야 이름: en 은 아는 이름 · 모르는 한글 code 는 차례 번호
  assert.equal(labelOf(p.meta.fields, '알코올', 'en'), 'Alcohol');
  assert.equal(labelOf(p.meta.fields, '알코올', 'ko'), '알코올');
  assert.equal(labelText(p.meta.layers, '유병', 'en', (n) => `Layer ${n}`), 'Layer 1');
  assert.equal(labelText(p.meta.layers, '유병', 'ko', (n) => `겹 ${n}`), '유병');
  assert.equal(unitText('명', 'en'), 'persons');
  assert.equal(unitText('건', 'en'), 'cases');
  assert.equal(unitText('건', 'ko'), '건');
  assert.equal(unitText('모르는 단위', 'en'), ''); // 표에 없는 한글 단위는 en 에서 빈 글
  assert.equal(unitText('億円', 'en'), '100 million yen');
  assert.equal(unitText('%', 'en'), '%');
  assert.equal(fieldType('알코올'), 'alcohol');
  assert.equal(fieldType('디지털'), null);
  assert.deepEqual(storeCardCounts({ 알코올: 3, 디지털: 2, total: 5 }), { byType: { alcohol: 3 }, other: 2 });
});

test('country list: store mode from the index; preparing mode from card country codes; globe datasets carry no Hangul in en', () => {
  const p = parseStore(STORE);
  assert.ok(p);
  const { index } = splitStore(p);
  const text = (locale: string) => ({
    cardsGroup: locale === 'ko' ? '연구 카드' : 'Research cards',
    cardsUnit: locale === 'ko' ? '장' : 'cards',
    cardsNote: 'note',
    typeLabel: (t: string) => (locale === 'ko' ? `유형 ${t}` : t),
    latestNote: (layer: string) => layer,
    categoryNote: 'category note',
    allLabel: (n: number) => `all [${n}]`,
    allTitle: (field: string) => `${field} all`,
    allUnit: 'n',
    allValue: '{v} n',
    cardsValue: '{v} c',
    allNote: 'note',
    manyLabel: (name: string, n: number) => `${name} [${n}]`,
    singleLabel: (name: string, country: string) => `${name} <${country}>`,
    fieldN: (n: number) => `Field ${n}`,
    layerN: (n: number) => `Layer ${n}`,
  });
  for (const locale of ['ko', 'en']) {
    // 연구 카드 수는 자료 파일의 card_counts(3 + 2)가 아니라 이 사이트의 카드에서 센 수(KR 알코올 한 장)
    const siteCards = parseExport({
      version: 'evidence_export_v1',
      exported_at: '2026-12-26',
      cards: [rawCard('s1', 2020, { country: 'KR', type: '알코올' })],
    })!.data.cards;
    const m = countriesModel(index, siteCards, locale);
    assert.equal(m.mode, 'store');
    assert.equal(m.rows.length, 2);
    const kor = m.rows.find((r) => r.iso3 === 'KOR');
    assert.deepEqual(kor?.fields[0], { code: '알코올', withValue: 3, total: 4 });
    assert.equal(kor?.cardsTotal, 1);
    assert.deepEqual(kor?.cards, { alcohol: 1 });
    assert.deepEqual(byContinent(m.rows).map((g) => g.continent), ['AS', 'NA']);
    const g = globeDatasets(m, index, locale, text(locale));
    // 분야의 첫 벌 = 자료가 있는 나라 모두(값 = 값이 있는 지표 수) — 분야를 고르면 이것부터 칠한다
    assert.deepEqual(
      g.datasets.filter((d) => d.bucket === 'all').map((d) => [d.key, d.label, d.values]),
      [['f0', 'all [2]', { KOR: 3, USA: 1 }]],
    );
    assert.equal(g.datasets[0].bucket, 'all');
    // 수 값이 있는 지표만 · en 은 영어 이름이 있는 것만 · 이름 옆에 나라 수
    assert.deepEqual(g.datasets.filter((d) => d.url).map((d) => [d.label, d.bucket]), [
      [locale === 'ko' ? '지표 alc_a [2]' : 'Indicator A [2]', 'many'],
    ]);
    assert.equal(g.koreanOnly, 0);
    if (locale === 'en') {
      for (const r of m.rows) assert.doesNotMatch(r.name, HANGUL);
      assert.doesNotMatch(JSON.stringify(g.datasets), HANGUL);
    }
  }
  // 곳간 파일이 없을 때 — 근거 카드에서 센다(나라 미상 · 「기타」 · 모르는 부호는 뺀다)
  const cards = parseExport({
    version: 'evidence_export_v1',
    exported_at: '2026-12-26',
    cards: [
      rawCard('a', 2020, { country: 'KR', type: '알코올' }),
      rawCard('b', 2020, { country: 'KR', type: '도박' }),
      rawCard('c', 2020, { country: 'US', type: '알코올' }),
      rawCard('d', 2020, { country: '', type: '알코올' }),
      rawCard('e', 2020, { country: 'ZZ', type: '알코올' }),
      rawCard('f', 2020, { country: 'KR', type: '기타' }),
    ],
  })!.data.cards;
  assert.deepEqual([...cardCountsByCountry(cards)], [['KOR', { alcohol: 1, gambling: 1 }], ['USA', { alcohol: 1 }]]);
  const prep = countriesModel(null, cards, 'en');
  assert.equal(prep.mode, 'preparing');
  assert.deepEqual(prep.rows.map((r) => [r.iso3, r.cardsTotal, r.continent]), [['KOR', 2, 'AS'], ['USA', 1, 'NA']]);
  for (const r of prep.rows) assert.doesNotMatch(r.name, HANGUL);
  const g = globeDatasets(prep, null, 'en', text('en'));
  assert.deepEqual(g.datasets.map((d) => [d.key, d.values]), [
    ['c-alcohol', { KOR: 1, USA: 1 }],
    ['c-gambling', { KOR: 1 }],
  ]);
  assert.deepEqual(g.datasets.map((d) => [d.bucket, d.label]), [
    ['many', 'alcohol [2]'],
    ['single', 'gambling <South Korea>'],
  ]);
  assert.equal(countryNameOf({ iso3: 'KOR', name_ko: '대한민국', name_en: '대한민국' }, 'en'), 'South Korea');
  assert.equal(countryNameOf({ iso3: 'QQQ' }, 'en'), 'QQQ');
});

test('pages: both locales carry the same message keys for the country pages; home and indicators link to the list', () => {
  const keys = (o: unknown, p = ''): string[] =>
    o && typeof o === 'object'
      ? Object.entries(o as Record<string, unknown>).flatMap(([k, v]) => keys(v, `${p}${k}.`))
      : [p.slice(0, -1)];
  const ko = JSON.parse(readFileSync(join(root, 'messages', 'ko.json'), 'utf8')).countries;
  const en = JSON.parse(readFileSync(join(root, 'messages', 'en.json'), 'utf8')).countries;
  assert.deepEqual(keys(ko).sort(), keys(en).sort());
  assert.doesNotMatch(JSON.stringify(en), HANGUL);
  for (const f of ['src/app/[locale]/preview/home/HomeV4.tsx', 'src/app/[locale]/indicators/page.tsx']) {
    assert.match(readFileSync(join(root, f), 'utf8'), /href="\/countries"/, f);
  }
  // 나라 쪽은 통째 파일을 읽지 않는다 — 머리 파일과 나라 파일만
  for (const f of ['src/app/[locale]/countries/page.tsx', 'src/app/[locale]/countries/[iso3]/page.tsx']) {
    const src = readFileSync(join(root, f), 'utf8');
    assert.ok(!src.includes('addict_store_export_v1.json'), f);
  }
});

test('shipped store (if present): index and country files agree with the original; en text has no Hangul; every Hangul unit has an English label', (t) => {
  const index = loadStoreIndex({ dir: join(root, 'data', 'statory', 'addict_store') });
  if (!index) {
    t.skip('no shipped store');
    return;
  }
  const dir = join(root, 'data', 'statory', 'addict_store');
  // 원 파일이 같이 실려 있으면 나눠 실은 것과 맞는지 본다
  const original = join(dir, 'addict_store_export_v1.json');
  if (existsSync(original)) {
    const parsed = parseStore(JSON.parse(readFileSync(original, 'utf8')));
    assert.ok(parsed);
    const again = splitStore(parsed, index.source_file);
    assert.deepEqual(again.index, index);
  }
  assert.equal(index.meta.fields.length, 5);
  assert.equal(index.meta.layers.length, 4);
  let rows = 0;
  let enRows = 0;
  const hangulUnits = new Set<string>();
  for (const c of index.countries) {
    const country = loadStoreCountry(c.iso3, { dir });
    assert.ok(country, c.iso3);
    assert.doesNotMatch(countryNameOf(c, 'en'), HANGUL, c.iso3);
    for (const cell of country.cells) {
      // 분야 · 겹 이름은 두 말 모두 있다
      for (const [labels, code] of [[index.meta.fields, cell.field], [index.meta.layers, cell.layer]] as const) {
        assert.ok(labelOf(labels, code, 'en'), code);
        assert.match(labelOf(labels, code, 'ko') ?? '', HANGUL, code);
      }
      rows += cell.indicators.length;
      const view = cellView(cell, 'en');
      enRows += view.rows.length;
      assert.equal(view.rows.length + view.koreanOnly, cell.indicators.length);
      for (const i of cell.indicators) {
        // 수 옆에는 늘 출처 — 값이 있는 줄은 출처 글이 있다
        assert.ok(i.source, `${c.iso3} ${i.code}: source`);
        if (i.unit && HANGUL.test(i.unit)) hangulUnits.add(i.unit);
        assert.doesNotMatch(unitText(i.unit, 'en'), /[가-힣ㄱ-ㆎ\u3040-\u30ff\u3400-\u9fff]/, i.unit ?? '');
      }
      for (const i of view.rows) {
        assert.doesNotMatch(i.name_en ?? '', HANGUL);
        const v = valueText(i, 'en');
        if (v !== null && v !== 'korean') assert.doesNotMatch(v, HANGUL);
      }
    }
  }
  assert.ok(rows > 0 && enRows > 0);
  // 「글」(값이 글인 줄)만 빈 글 — 나머지 한글 단위는 모두 영어 이름표가 있다
  for (const u of hangulUnits) {
    assert.ok(u in STORE_UNIT_EN || unitText(u, 'en') !== '', `unit without an English label: ${u}`);
  }
  // 지구본 값 파일: 머리 파일의 지표마다 하나
  for (const ind of index.indicators) {
    const f = join(root, 'public', 'addict-store', 'values', `${ind.id}.json`);
    assert.ok(existsSync(f), f);
  }
  const first = index.indicators.find((i) => i.countries > 0);
  assert.ok(first);
  const body = JSON.parse(readFileSync(join(root, 'public', 'addict-store', 'values', `${first.id}.json`), 'utf8'));
  assert.equal(body.code, first.code);
  assert.equal(Object.keys(body.values).length, first.countries);
});

// ── ■4 지구본 ────────────────────────────────────────────────

test('globe math: orthographic projection round trip, back side, point in rings, classes', () => {
  // 보는 곳의 가운데 = (0, 0, 1)
  const c = project(127, 37, 127, 37);
  assert.ok(Math.abs(c[0]) < 1e-9 && Math.abs(c[1]) < 1e-9 && Math.abs(c[2] - 1) < 1e-9);
  // 지구 반대편은 뒤쪽
  assert.ok(project(-53, -37, 127, 37)[2] < -0.99);
  for (const [lon, lat] of [[100, 10], [140, 60], [127, 37], [160, -20]]) {
    const [x, y, z] = project(lon, lat, 127, 30);
    assert.ok(z > 0);
    const back = unproject(x, y, 127, 30);
    assert.ok(back && Math.abs(back[0] - lon) < 1e-6 && Math.abs(back[1] - lat) < 1e-6, `${lon},${lat}`);
  }
  assert.equal(unproject(0.9, 0.9, 0, 0), null); // 원판 밖
  // 네모 + 구멍
  const rings = [
    [0, 0, 10, 0, 10, 10, 0, 10, 0, 0],
    [4, 4, 6, 4, 6, 6, 4, 6, 4, 4],
  ];
  assert.ok(pointInRings(2, 2, rings));
  assert.ok(!pointInRings(5, 5, rings));
  assert.ok(!pointInRings(12, 5, rings));
  // 단: 값이 다섯 가지 이하면 값마다 · 넘으면 분위
  const few = makeScale([3, 1, 2, 2]);
  assert.deepEqual(few.bins, [[1, 1], [2, 2], [3, 3]]);
  assert.equal(few.classOf(2), 1);
  const many = makeScale([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.deepEqual(many.bins, [[1, 2], [3, 4], [5, 6], [7, 8], [9, 10]]);
  assert.equal(many.classOf(10), 4);
  assert.equal(many.classOf(999), 4);
  assert.notEqual(rampColor(0, 5), rampColor(4, 5));
  assert.deepEqual(readValue([8.1, 2022]), { value: 8.1, year: 2022, scope: null });
  assert.deepEqual(readValue(3), { value: 3, year: null, scope: null });
  assert.equal(readValue(null), null);
});

test('globe shapes: the slim Natural Earth file names its source and a click on Seoul picks KOR', () => {
  const shapes = JSON.parse(readFileSync(join(root, 'public', 'globe', 'ne110m-countries.json'), 'utf8'));
  assert.equal(shapes.source, 'Natural Earth');
  assert.equal(shapes.scale, '110m');
  assert.equal(shapes.countries.length, 177);
  // 필요한 칸만
  for (const c of shapes.countries) {
    assert.deepEqual(Object.keys(c).filter((k) => k !== 'iso').sort(), ['continent', 'iso3', 'name_en', 'name_ko', 'rings']);
    assert.match(c.iso3, /^[A-Z]{3}$/);
  }
  const indexed = indexShapes(shapes);
  assert.equal(pickCountry(indexed, 126.98, 37.57)?.iso3, 'KOR');
  assert.equal(pickCountry(indexed, -77.04, 38.9)?.iso3, 'USA');
  assert.equal(pickCountry(indexed, 2.35, 48.86)?.iso3, 'FRA'); // ISO_A3 가 -99 인 나라
  assert.equal(pickCountry(indexed, -150, 20), null); // 바다
  // 레소토는 남아프리카의 구멍
  assert.equal(pickCountry(indexed, 28.2, -29.6)?.iso3, 'LSO');
});

test('globe file: framework-free single file that says it is the canonical copy', () => {
  const src = readFileSync(join(root, 'src', 'globe', 'addict-globe.mjs'), 'utf8');
  assert.ok(src.includes('정본은 이 파일'));
  assert.ok(!/^\s*import\s/m.test(src), 'no imports');
  assert.ok(!/\brequire\(/.test(src));
  assert.ok(!/from ['"](react|next)/.test(src));
  assert.ok(src.includes('Natural Earth'));
});

// ── SOC-ADDICT-2 ─────────────────────────────────────────────

test('globe list: per field — all countries first, then indicators by country count, one-country indicators last', () => {
  const raw = (iso3: string, cells: unknown[]) => ({ iso3, cells, policy_summary: [], card_counts: {}, news_counts: {} });
  const cell = (field: string, indicators: unknown[]) => ({ field, layer: 'use', indicators });
  const parsed = parseStore({
    version: 1,
    contract: 'addict_store_export_v1',
    exported_at: '2026-12-26T00:00:00Z',
    fields: ['alcohol', 'gambling'],
    layers: ['use'],
    countries: [
      raw('KOR', [
        cell('alcohol', [ind('rare', { name_en: 'Rare', value: 1 }), ind('wide', { name_en: 'Wide', value: 2 })]),
        cell('gambling', [ind('g_kor', { name_en: 'G Korea', value: 5, population: 'Nevada 주만(미국 전국이 아님)' })]),
      ]),
      raw('USA', [cell('alcohol', [ind('wide', { name_en: 'Wide', value: 3 })]), cell('gambling', [ind('g_usa', { name_en: 'G USA', value: 7 })])]),
      raw('JPN', [cell('alcohol', [ind('wide', { name_en: 'Wide', value: 4 }), ind('mid', { name_en: 'Mid', value: 4 })])]),
      raw('FRA', [cell('alcohol', [ind('mid', { name_en: 'Mid', value: 6 })])]),
    ],
  });
  assert.ok(parsed);
  const { index, values } = splitStore(parsed);
  // 한 나라만 가진 지표는 그 나라를 적는다 · 좁은 범위가 적힌 값은 셋째 칸에 그 글
  assert.equal(index.indicators.find((i) => i.code === 'g_kor')?.only, 'KOR');
  assert.equal(index.indicators.find((i) => i.code === 'wide')?.only, null);
  assert.deepEqual(values.find((v) => v.body.code === 'g_kor')?.body.values, { KOR: [5, 2022, 'Nevada 주만(미국 전국이 아님)'] });
  assert.deepEqual(values.find((v) => v.body.code === 'g_usa')?.body.values, { USA: [7, 2022] });
  const text = {
    cardsGroup: 'Cards',
    cardsUnit: 'cards',
    cardsNote: 'note',
    typeLabel: (t: string) => t,
    latestNote: (layer: string) => layer,
    categoryNote: 'category note',
    allLabel: (n: number) => `all [${n}]`,
    allTitle: (field: string) => `${field} all`,
    allUnit: 'n',
    allValue: '{v} n',
    cardsValue: '{v} c',
    allNote: 'note',
    manyLabel: (name: string, n: number) => `${name} [${n}]`,
    singleLabel: (name: string, country: string) => `${name} <${country}>`,
    fieldN: (n: number) => `Field ${n}`,
    layerN: (n: number) => `Area ${n}`,
  };
  const m = countriesModel(index, null, 'en');
  const g = globeDatasets(m, index, 'en', text);
  assert.deepEqual(g.datasets.map((d) => [d.group, d.bucket, d.label]), [
    ['Alcohol', 'all', 'all [4]'],
    ['Alcohol', 'many', 'Wide [3]'],
    ['Alcohol', 'many', 'Mid [2]'],
    ['Alcohol', 'single', 'Rare <South Korea>'],
    ['Gambling', 'all', 'all [2]'],
    ['Gambling', 'single', 'G Korea <South Korea>'],
    ['Gambling', 'single', 'G USA <United States>'],
  ]);
  // 도박처럼 지표가 모두 「한 나라만」이어도 분야를 고르면 자료가 있는 나라가 모두 칠해진다
  assert.deepEqual(g.datasets.find((d) => d.key === 'f1')?.values, { KOR: 1, USA: 1 });
  // 대문 한 줄 — 파일에서 센 나라 수 · 전체의 4분의 1 보다 적으면 「채워 가는 중」
  const cov = fieldCoverage(index, 'en', text.fieldN);
  assert.equal(cov.total, 4);
  assert.deepEqual(cov.fields.map((f) => [f.label, f.countries, f.filling]), [['Alcohol', 4, false], ['Gambling', 2, false]]);
});

test('partial scope: one state, one licensed group, one body, part of a year, one branch — and nothing else', () => {
  for (const s of [
    'Nevada 주만(미국 전국이 아님) · 회계연도 2026',
    '브라질 · 고정 배당 베팅의 허가 업체만 · 2025년 한 해',
    '필리핀 · PAGCOR 한 기관 · 2025년',
    '마카오 · 2026년 1~3분기 누계(한 해 전체가 아님)',
    'Great Britain(북아일랜드는 이 기관의 범위가 아니다)',
    'Great Britain · 기준일 원문 31/03/2026p',
    '남아프리카공화국 · 회계연도 FY2025/26 · 갈래: Casinos',
    '中央競馬(JRA · 전국 10개 경마장)',
    'Country: X | Sex: Total | Coverage: Sub-national coverage. Data relates to',
  ]) {
    assert.equal(partialScope(s), s, s);
  }
  for (const s of [
    null,
    '',
    '15세 이상 · 남녀 합(SEX_BTSX)',
    '호주 전체(AUSTRALIA 칸 · 주와 준주의 합) · 회계연도 2024–25',
    '계(일곱 업종 합)',
    '남아프리카공화국 · 회계연도 FY2025/26 · 갈래: Total(네 갈래 합)',
    'Country: Libya | Sex: Total | Reference year(원문): 2021',
  ]) {
    assert.equal(partialScope(s), null, String(s));
  }
});

test('globe press: mouse goes straight to the page unless the value is partial; touch shows the note first', () => {
  assert.equal(pressAction({ touch: false, partial: false, sameAsSelected: false }), 'go');
  assert.equal(pressAction({ touch: false, partial: true, sameAsSelected: false }), 'show');
  assert.equal(pressAction({ touch: true, partial: false, sameAsSelected: false }), 'show');
  assert.equal(pressAction({ touch: true, partial: true, sameAsSelected: true }), 'go');
  assert.equal(pressAction({ touch: false, partial: true, sameAsSelected: true }), 'go');
  assert.deepEqual(readValue([3, 2025, '범위']), { value: 3, year: 2025, scope: '범위' });
  assert.deepEqual(readValue([3, null]), { value: 3, year: null, scope: null });
});

test('shipped globe (if present): every country page can be reached on the globe; gambling shades more than one country; home counts come from the file', (t) => {
  const index = loadStoreIndex({ dir: join(root, 'data', 'statory', 'addict_store') });
  if (!index) return t.skip('no store file shipped');
  const shapes = JSON.parse(readFileSync(join(root, 'public', 'globe', 'ne110m-countries.json'), 'utf8'));
  const small = JSON.parse(readFileSync(join(root, 'public', 'globe', 'small-countries.json'), 'utf8'));
  const drawn = new Set<string>(shapes.countries.map((c: { iso3: string }) => c.iso3));
  const dots = new Set<string>();
  for (const p of small.points) {
    assert.match(p.iso3, /^[A-Z]{3}$/);
    assert.ok(!drawn.has(p.iso3), `${p.iso3} already has a shape`);
    assert.ok(Math.abs(p.lon) <= 180 && Math.abs(p.lat) <= 90, p.iso3);
    assert.ok(p.name_en && !HANGUL.test(p.name_en), p.iso3);
    dots.add(p.iso3);
  }
  assert.equal(dots.size, small.points.length);
  // 나라 페이지가 있는 나라는 모두 모양이나 점으로 지구본에 있다
  for (const c of index.countries) assert.ok(drawn.has(c.iso3) || dots.has(c.iso3), `not on the globe: ${c.iso3}`);
  // 홍콩 · 싱가포르 · 마카오는 점
  for (const c of ['HKG', 'SGP', 'MAC']) assert.ok(dots.has(c), c);

  const text = {
    cardsGroup: 'Cards',
    cardsUnit: 'cards',
    cardsNote: 'note',
    typeLabel: (x: string) => x,
    latestNote: (layer: string) => layer,
    categoryNote: 'category note',
    allLabel: (n: number) => `all [${n}]`,
    allTitle: (field: string) => `${field} all`,
    allUnit: 'n',
    allValue: '{v} n',
    cardsValue: '{v} c',
    allNote: 'note',
    manyLabel: (name: string, n: number) => `${name} [${n}]`,
    singleLabel: (name: string, country: string) => `${name} <${country}>`,
    fieldN: (n: number) => `Field ${n}`,
    layerN: (n: number) => `Area ${n}`,
  };
  for (const locale of ['ko', 'en']) {
    const m = countriesModel(index, null, locale);
    const g = globeDatasets(m, index, locale, text);
    const cov = fieldCoverage(index, locale, text.fieldN);
    assert.equal(cov.total, index.countries.length);
    for (const f of cov.fields) {
      const expected = index.countries.filter((c) => (c.fields[f.code]?.[0] ?? 0) > 0).map((c) => c.iso3).sort();
      assert.equal(f.countries, expected.length, f.code);
      if (expected.length === 0) continue;
      // 분야를 고르면 먼저 칠해지는 벌 = 그 분야에 자료가 있는 나라 모두
      const first = g.datasets.find((d) => d.group === f.label);
      assert.equal(first?.bucket, 'all', f.code);
      assert.deepEqual(Object.keys(first?.values ?? {}).sort(), expected, f.code);
      // 그 뒤는 나라가 많은 지표부터 · 「한 나라만」은 맨 아래
      const rest = g.datasets.filter((d) => d.group === f.label && d.bucket !== 'all').map((d) => d.bucket);
      assert.deepEqual(rest, [...rest].sort(), f.code); // 'many' < 'single'
    }
    const gambling = cov.fields.find((f) => f.code === 'gambling');
    if (gambling) {
      assert.ok(gambling.countries > 1, 'gambling shades more than one country');
      if (locale === 'en') assert.doesNotMatch(JSON.stringify(g.datasets), HANGUL);
    }
  }
  // 값 파일의 셋째 칸(좁은 범위 글)은 글일 때만 있다
  for (const ind of index.indicators.filter((i) => i.field === 'gambling')) {
    const body = JSON.parse(readFileSync(join(root, 'public', 'addict-store', 'values', `${ind.id}.json`), 'utf8'));
    for (const v of Object.values(body.values) as unknown[][]) assert.ok(v.length === 2 || typeof v[2] === 'string');
    if (ind.only) assert.deepEqual(Object.keys(body.values), [ind.only]);
  }
});

test('home: the globe section comes first, loads its code late, and the header has Countries', () => {
  const home = readFileSync(join(root, 'src/app/[locale]/preview/home/HomeV4.tsx'), 'utf8');
  assert.ok(home.indexOf('id="world-title"') > 0);
  assert.ok(home.indexOf('id="world-title"') < home.indexOf('id="v3-title"'), 'globe before the Korea section');
  assert.ok(home.includes("t3('title')"), 'the Korea section stays');
  const globe = readFileSync(join(root, 'src/app/[locale]/countries/CountriesGlobe.tsx'), 'utf8');
  assert.match(globe, /import\('@\/globe\/addict-globe\.mjs'\)/);
  assert.doesNotMatch(globe, /from '@\/globe\/addict-globe\.mjs'/);
  assert.match(readFileSync(join(root, 'src/components/SiteHeader.tsx'), 'utf8'), /href="\/countries"/);
  for (const f of ['ko', 'en']) {
    const m = JSON.parse(readFileSync(join(root, 'messages', `${f}.json`), 'utf8'));
    assert.ok(m.nav.countries);
    // 수는 글에 박지 않는다 — 대문 한 줄의 글에는 숫자가 없다
    for (const k of ['homeTitle', 'homeTotal', 'homeField', 'homeFieldFilling']) assert.doesNotMatch(m.countries[k], /\d/, k);
  }
});
