// SOC-ADDICT-4 — 색 띠의 셈 · 일부만 잰 값의 표시 · 한국어 머리말 · 처음 그려질 때의 분야 · 좁은 화면의 차림표.
// 실행: node --test src/lib/socAddict4.test.mts — 시계 · 시간대 · 요일에 기대지 않는다(주어진 글과 파일만 본다).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { PARTIAL_PREFIX, STATUS_EN, STATUS_VALUES, partialScope, valueText, type StoreIndicator } from './addictStore.ts';
import { columnAt, gutterAt, wideBands } from './bandCount.ts';
import { EARLY_STYLE_ID, earlyFieldCss, earlyFieldScript } from './countryFocus.ts';
import { withoutFieldCodes } from './policyText.ts';
import { LEGAL_TEXT_EN, legalStatusNote } from './legalStatusNote.ts';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (...p: string[]) => readFileSync(join(root, ...p), 'utf8').replace(/\r\n/g, '\n');
const STORE = join(root, 'data', 'statory', 'addict_store', 'addict_store_export_v1.json');

test('bands: the box the owner saw at a 1130 window counts as too wide; the old fixed 1120 rule could not see it', () => {
  // 고치기 전 실제 사이트에서 잰 값: 창 1130 · 보이는 너비 1115 · 칸 1083
  const before = [{ left: 16, width: 1083 }];
  assert.equal(before.filter((p) => p.width > 1120).length, 0);
  assert.equal(wideBands(before, 1130, 1115).length, 1);
  assert.equal(columnAt(1130, 1115), 1019);
  assert.equal(wideBands([{ left: 48, width: 1019 }], 1130, 1115).length, 0);
  // 넓은 창에서는 1200(SOC-ADDICT-5 에서 1120 → 1200)
  assert.equal(columnAt(1366, 1351), 1200);
  assert.equal(columnAt(1920, 1905), 1200);
  assert.equal(wideBands([{ left: 0, width: 1905 }, { left: 353, width: 1200 }], 1920, 1905).length, 1);
});

test('bands: the page gutter in the stylesheet is the one the counter uses; the header lets nothing show through', () => {
  const css = read('src', 'app', 'globals.css');
  assert.match(css, new RegExp(`--gutter: ${gutterAt(1130)}px`));
  assert.equal([...css.matchAll(/--gutter:/g)].length, 2);
  assert.match(css, new RegExp(`max-width: 599px\\) \\{\\n  :root \\{\\n    --gutter: ${gutterAt(599)}px`));
  for (const name of ['content-plate', 'site-header-inner', 'site-footer']) {
    const rule = css.match(new RegExp(`\\n\\.${name} \\{[^}]*\\}`))?.[0] ?? '';
    assert.match(rule, /width: calc\(100% - 2 \* var\(--gutter\)\)/, name);
  }
  const header = css.match(/\n\.site-header \{[^}]*\}/)?.[0] ?? '';
  assert.match(header, /background: var\(--bg\)/);
  assert.ok(!/backdrop-filter/.test(header));
});

test('partial values: words in the population text no longer decide; only the marker of the data file does', () => {
  for (const s of ['Nevada 주만(미국 전국이 아님)', '갈래: Casinos', 'Great Britain', 'Coverage: Sub-national coverage', '필리핀 · PAGCOR 한 기관']) {
    assert.equal(partialScope(s), null, s);
  }
  assert.equal(partialScope(`${PARTIAL_PREFIX} — 카지노만`), `${PARTIAL_PREFIX} — 카지노만`);
});

test('partial values: marks on the globe = marks in the data file, one by one', (t) => {
  if (!existsSync(STORE)) return t.skip('no shipped data');
  const file = JSON.parse(readFileSync(STORE, 'utf8')) as {
    countries: Array<{ iso3: string; cells: Array<{ field: string; layer: string; indicators: Array<{ code: string; population?: string }> }> }>;
  };
  const inFile = file.countries.flatMap((c) =>
    c.cells.flatMap((x) =>
      x.indicators.filter((i) => i.population?.trim().startsWith(PARTIAL_PREFIX)).map((i) => `${c.iso3} ${x.field} ${x.layer} ${i.code}`),
    ),
  );
  const dir = join(root, 'public', 'addict-store', 'values');
  const onGlobe = readdirSync(dir).flatMap((n) => {
    const v = JSON.parse(readFileSync(join(dir, n), 'utf8')) as { code: string; field: string; layer: string; values: Record<string, unknown[]> };
    return Object.entries(v.values).filter(([, x]) => x.length > 2).map(([iso3]) => `${iso3} ${v.field} ${v.layer} ${v.code}`);
  });
  assert.ok(inFile.length > 0);
  assert.deepEqual(onGlobe.sort(), inFile.sort());
});

test('Korean page heads: every kicker and title in the Korean messages is written in Korean', () => {
  for (const f of ['messages/ko.json', 'messages/preview/ko.json']) {
    const bad: string[] = [];
    const walk = (o: unknown, path: string) => {
      if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) walk(v, path ? `${path}.${k}` : k);
      else if (typeof o === 'string' && /(kicker|title)$/i.test(path) && !/[가-힣]/.test(o)) bad.push(`${f} ${path}: ${o}`);
    };
    walk(JSON.parse(read(f)), '');
    assert.deepEqual(bad, []);
  }
});

const SECTIONS = [
  { code: 'alcohol', rows: 9 },
  { code: 'gambling', rows: 15 },
  { code: 'gaming', rows: 0 },
];
function runEarly(search: string): string | null {
  const added: Array<{ id: string; textContent: string }> = [];
  const document = { createElement: () => ({ id: '', textContent: '' }), head: { appendChild: (e: never) => added.push(e) } };
  vm.runInNewContext(earlyFieldScript(SECTIONS), { document, location: { search }, URLSearchParams });
  if (added.length) assert.equal(added[0].id, EARLY_STYLE_ID);
  return added[0]?.textContent ?? null;
}

test('first paint: the chosen field is open and first, the others folded, before the page code wakes up', () => {
  const css = runEarly('?field=gambling&ind=33')!;
  assert.match(css, /\[data-field="gambling"\]\{order:-1\}/);
  assert.match(css, /\[data-field="alcohol"\]>\[data-field-body\]\{display:none\}/);
  assert.ok(!/\[data-field="gambling"\]>\[data-field-body\]\{display:none\}/.test(css));
  assert.match(css, /tr\[data-ind="33"\]/);
  // 자료가 없는 분야: 알림을 보이고 다른 분야는 펼쳐 둔다
  const none = earlyFieldCss(SECTIONS).gaming;
  assert.match(none, /\[data-field-missing\]\{display:block\}/);
  assert.ok(!/\[data-field="alcohol"\]>\[data-field-body\]\{display:none\}/.test(none));
});

test('first paint: an address without a field, or with anything not on the list, adds nothing', () => {
  for (const q of ['', '?ind=33', '?field=coffee', '?field=constructor', '?field=__proto__', '?field=%7D*%7Bdisplay:none']) {
    assert.equal(runEarly(q), null, q);
  }
  const css = runEarly('?field=gambling&ind=1"]{}*{display:none}')!;
  assert.ok(!css.includes('{}*'));
  assert.match(css, /tr\[data-ind="none"\]/);
  assert.ok(!/<\/script/i.test(earlyFieldScript([{ code: '</script>', rows: 1 }])));
});

test('narrow header: one button opens and closes the menu, says so, and Esc closes it', () => {
  const menu = read('src', 'components', 'HeaderMenu.tsx');
  for (const re of [/aria-expanded=\{open\}/, /aria-controls="site-nav"/, /'Escape'/, /\.focus\(\)/, /type="button"/]) assert.match(menu, re);
  assert.match(read('src', 'components', 'SiteHeader.tsx'), /<nav id="site-nav"/);
  assert.match(read('src', 'app', 'globals.css'), /\.site-menu \.site-nav \{\n    display: none;/);
});

test('legal status: the circumstances written in the data file travel with the value, in Korean and English', (t) => {
  if (!existsSync(STORE)) return t.skip('no shipped data');
  const bra = JSON.parse(read('data', 'statory', 'addict_store', 'countries', 'BRA.json')) as {
    cells: Array<{ indicators: Array<{ code: string; value: number | null; value_text: string | null; population: string | null }> }>;
  };
  const row = bra.cells.flatMap((c) => c.indicators).find((i) => i.code === 'CMP-GAMB:online_legal_status')!;
  // ko 는 「대상」 칸에 글이 그대로 보인다(칸을 접지 않는다)
  assert.match(row.population ?? '', /임시 조치/);
  assert.equal(legalStatusNote('BRA', row, 'ko'), null);
  const page = read('src', 'app', '[locale]', 'countries', '[iso3]', 'page.tsx');
  assert.match(page, /const showPopulation = locale === 'ko'/);
  assert.match(page, /i\.year \?\? t\('yearUnknown'\)/);
  for (const v of STATUS_VALUES) assert.equal(valueText({ ...row, value: null, value_text: v } as StoreIndicator, 'en'), STATUS_EN[v]);
  assert.match(legalStatusNote('BRA', row, 'en') ?? '', /provisional measure/);
  for (const en of Object.values(LEGAL_TEXT_EN)) assert.ok(!/[가-힣]/.test(`${en.label ?? ''}${en.text}`));
  assert.equal(legalStatusNote('BRA', { ...row, code: 'x' }, 'en'), null);
});

test('policy list: the field codes used inside are not shown; the words beside them stay', () => {
  assert.equal(withoutFieldCodes('소관 여성가족부 · D1/D2 (청소년 도박·게임·디지털)'), '소관 여성가족부 · 청소년 도박·게임·디지털');
  assert.equal(withoutFieldCodes('소관 보건복지부 · D0/D1/D2 (중독 포함 정신건강 일반)'), '소관 보건복지부 · 중독 포함 정신건강 일반');
  assert.equal(withoutFieldCodes('소관 식품의약품안전처 · D0'), '소관 식품의약품안전처');
  assert.equal(withoutFieldCodes('비타민 D3000 이야기'), '비타민 D3000 이야기');
});
