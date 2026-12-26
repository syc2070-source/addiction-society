// SOC-ADDICT-3 — 고른 분야를 나라 페이지로 잇기 · 지구본의 색 · 구획. 실행: node --test src/lib/fieldFocus.test.mts
// 시계 · 시간대 · 요일에 기대지 않는다(주어진 글과 파일만 본다).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PARTIAL_PREFIX, STATUS_KEY, STATUS_VALUES, parseStore, partialScope, splitStore } from './addictStore.ts';
import { fieldFocus, fieldToken, focusQuery } from './countryFocus.ts';
import { STATUS_COLORS } from './countryPages.ts';
import { makeScale, readValue } from '../globe/addict-globe.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (...p: string[]) => readFileSync(join(root, ...p), 'utf8').replace(/\r\n/g, '\n');

const SECTIONS = [
  { code: 'alcohol', rows: 9 },
  { code: 'tobacco', rows: 17 },
  { code: 'gambling', rows: 15 },
  { code: 'gaming', rows: 0 },
];

test('field focus: a chosen field opens first and alone; the others fold below in their own order', () => {
  const f = fieldFocus('?field=gambling&ind=33', SECTIONS);
  assert.equal(f.field, 'gambling');
  assert.equal(f.indicator, '33');
  assert.equal(f.missing, false);
  assert.deepEqual(f.order, ['gambling', 'alcohol', 'tobacco', 'gaming']);
  assert.deepEqual(f.open, ['gambling']);
});

test('field focus: no field, or a field this page does not have, opens every field in the page order', () => {
  for (const q of ['', '?ind=33', '?field=coffee', '?field=']) {
    const f = fieldFocus(q, SECTIONS);
    assert.equal(f.field, null, q);
    assert.equal(f.indicator, null, q);
    assert.equal(f.missing, false, q);
    assert.deepEqual(f.order, ['alcohol', 'tobacco', 'gambling', 'gaming'], q);
    assert.deepEqual(f.open, f.order, q);
  }
});

test('field focus: a chosen field without rows is reported missing and the other fields open', () => {
  const f = fieldFocus('?field=gaming&ind=5', SECTIONS);
  assert.equal(f.field, 'gaming');
  assert.equal(f.missing, true);
  assert.equal(f.indicator, null);
  assert.deepEqual(f.order, ['gaming', 'alcohol', 'tobacco', 'gambling']);
  assert.deepEqual(f.open, ['alcohol', 'tobacco', 'gambling']);
});

test('field address: tokens carry no Hangul; the query round-trips through fieldFocus', () => {
  assert.equal(fieldToken('gambling', 3), 'gambling');
  assert.equal(fieldToken('도박', 3), 'f3');
  assert.equal(focusQuery(null), '');
  assert.equal(focusQuery(undefined, 4), '');
  assert.equal(focusQuery('gambling'), '?field=gambling');
  assert.equal(focusQuery('gambling', 0), '?field=gambling&ind=0');
  const f = fieldFocus(focusQuery('f3', 12), [{ code: 'f3', rows: 1 }]);
  assert.equal(f.field, 'f3');
  assert.equal(f.indicator, '12');
});

test('partial values: the file\'s own marker is the rule; partial values stay out of the colour classes', () => {
  assert.ok(partialScope(`${PARTIAL_PREFIX} — 카지노만`));
  assert.equal(partialScope('나라 전체 — 모든 주의 합'), null);
  assert.equal(partialScope(null), null);
  // 값 칸: 수 · 갈래 글 · 범위 글
  assert.deepEqual(readValue([3, 2024, '범위']), { value: 3, year: 2024, scope: '범위' });
  assert.deepEqual(readValue(['licensed', null]), { value: 'licensed', year: null, scope: null });
  assert.equal(readValue(['', 2020]), null);
  assert.equal(readValue([null, 2020]), null);
});

test('colour classes: values are ranked into five groups of equal size, so one large value does not flatten the rest', () => {
  const values = [1, 2, 3, 4, 5, 6, 7, 8, 9, 100000];
  const { bins, classOf } = makeScale(values);
  assert.equal(bins.length, 5);
  assert.deepEqual(bins, [
    [1, 2],
    [3, 4],
    [5, 6],
    [7, 8],
    [9, 100000],
  ]);
  // 아홉 작은 값이 한 색으로 눌리지 않는다 — 네 묶음에 나뉜다
  assert.deepEqual([...new Set(values.slice(0, 9).map(classOf))], [0, 1, 2, 3, 4]);
  // 서로 다른 값이 다섯 아래면 값마다 한 묶음
  assert.equal(makeScale([4, 4, 9]).bins.length, 2);
});

test('category indicator: text values from the five-status list ship as keys; anything else is not shaded', () => {
  const indicator = (value_text: string) => ({
    code: 'status',
    name: '온라인 도박의 법적 지위',
    name_en: 'Legal status of online gambling',
    value: null,
    value_text,
    year: 2024,
  });
  const store = (texts: string[]) =>
    parseStore({
      version: '1',
      contract: 'addict_store_export_v1',
      exported_at: '2026-01-01T00:00:00Z',
      fields: ['gambling'],
      layers: ['policy'],
      countries: texts.map((t, i) => ({
        iso3: ['AAA', 'BBB', 'CCC'][i],
        cells: [{ field: 'gambling', layer: 'policy', indicators: [indicator(t)] }],
      })),
    });
  const good = splitStore(store(['면허제', '금지', '국영 독점'])!);
  assert.equal(good.index.indicators[0].category, true);
  assert.equal(good.index.indicators[0].countries, 3);
  assert.deepEqual(good.values[0].body.values, {
    AAA: ['licensed', 2024],
    BBB: ['prohibited', 2024],
    CCC: ['monopoly', 2024],
  });
  assert.ok(!/[가-힣]/.test(JSON.stringify(good.values[0].body.values)));
  const other = splitStore(store(['면허제', 'Yes', '금지'])!);
  assert.equal(other.index.indicators[0].category, undefined);
  assert.equal(other.index.indicators[0].countries, 0);
  // 다섯 갈래마다 표와 색이 있고 색은 서로 다르다
  assert.equal(STATUS_VALUES.length, 5);
  assert.equal(new Set(STATUS_VALUES.map((v) => STATUS_KEY[v])).size, 5);
  assert.equal(new Set(STATUS_VALUES.map((v) => STATUS_COLORS[v])).size, 5);
});

test('frame: colour is not laid to the screen edge — one column width, boxed sections, boxed footer', () => {
  const globals = read('src', 'app', 'globals.css');
  const v4 = read('src', 'app', '[locale]', 'preview', 'home', 'v4.module.css');
  // 화면 바탕을 파랑으로 바꾸는 규칙이 없다(바탕은 모든 페이지에서 --bg 하나)
  assert.ok(!/body:has\(\.blue-preview\)\s*\{/.test(globals), 'body background override');
  const plate = globals.match(/body:has\(\.blue-preview\) \.content-plate \{[^}]*\}/)?.[0] ?? '';
  assert.ok(plate && !/max-width|width:/.test(plate), 'the plate keeps the column width on blue pages');
  // 글 줄기 너비는 하나
  assert.equal([...globals.matchAll(/--content-max:/g)].length, 1);
  assert.ok(!/max-width:\s*1240px/.test(v4), 'no second column width on the home page');
  const footer = globals.match(/\.site-footer \{[^}]*\}/)?.[0] ?? '';
  assert.match(footer, /max-width: var\(--content-max\)/);
  const section = v4.match(/\n\.section \{[^}]*\}/)?.[0] ?? '';
  assert.match(section, /border: 1px solid/);
  assert.match(section, /border-radius/);
});

test('shipped data (if present): the online-gambling legal status ships as a category on the globe; the country page marks rows by number', (t) => {
  const file = join(root, 'data', 'statory', 'addict_store', 'index.json');
  if (!existsSync(file)) {
    t.skip('no shipped data');
    return;
  }
  const index = JSON.parse(readFileSync(file, 'utf8')) as {
    indicators: Array<{ id: number; field: string; countries: number; category?: true }>;
  };
  const cats = index.indicators.filter((i) => i.category);
  for (const c of cats) {
    const body = JSON.parse(readFileSync(join(root, 'public', 'addict-store', 'values', `${c.id}.json`), 'utf8')) as {
      values: Record<string, [string, number | null]>;
    };
    const keys = new Set(Object.values(STATUS_KEY));
    for (const [iso3, v] of Object.entries(body.values)) assert.ok(keys.has(v[0]), `${iso3}: ${v[0]}`);
    assert.equal(Object.keys(body.values).length, c.countries);
  }
  const page = read('src', 'app', '[locale]', 'countries', '[iso3]', 'page.tsx');
  assert.match(page, /data-ind=\{indId\.get\(/);
  assert.match(page, /<FieldSections/);
});
