// SOC-ADDICT-5 — 새 자료 파일의 표시와 범위 글 · 글 너비 1200 · 차림표의 묶음 이름.
// 실행: node --test src/lib/socAddict5.test.mts — 시계 · 시간대 · 요일에 기대지 않는다(주어진 글과 파일만 본다).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONTENT_MAX, gutterAt } from './bandCount.ts';
import type { StoreIndex } from './addictStore.ts';
import { LEGAL_STATUS_CODE, LEGAL_TEXT_EN, isStatusGap, legalStatusNote, statusGap } from './legalStatusNote.ts';
import { middleDots, scopeBrief, scopeFull, withoutPartialPrefix } from './storeText.ts';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (...p: string[]) => readFileSync(join(root, ...p), 'utf8').replace(/\r\n/g, '\n');
const VALUES = join(root, 'public', 'addict-store', 'values');

interface Row { code: string; value: number | null; value_text: string | null; population: string | null }
const statusOf = (iso3: string): Row =>
  (JSON.parse(read('data', 'statory', 'addict_store', 'countries', `${iso3}.json`)) as { cells: Array<{ indicators: Row[] }> }).cells
    .flatMap((c) => c.indicators)
    .find((i) => i.code === 'CMP-GAMB:online_legal_status')!;

test('partial text: the marker goes with its colon or dash, the scope stays', () => {
  assert.equal(scopeFull('일부만 잰 값: 네바다주 — Nevada 주만'), '네바다주\nNevada 주만');
  assert.equal(scopeBrief('일부만 잰 값: 네바다주 — Nevada 주만'), '네바다주');
  assert.equal(scopeFull('일부만 잰 값 — 카지노만 — 복권은 빠진다'), '카지노만\n복권은 빠진다');
  assert.equal(scopeBrief('일부만 잰 값 — 카지노만 — 복권은 빠진다'), '카지노만');
  assert.equal(scopeFull('일부만 잰 값'), '');
  assert.equal(withoutPartialPrefix('전국 · 일부만 잰 값: x'), '전국 · 일부만 잰 값: x');
});

test('partial text: every scope shipped for the globe starts with its own words', (t) => {
  if (!existsSync(VALUES)) return t.skip('no shipped data');
  const scopes = readdirSync(VALUES).flatMap((n) =>
    Object.values((JSON.parse(readFileSync(join(VALUES, n), 'utf8')) as { values: Record<string, unknown[]> }).values)
      .filter((v) => v.length > 2)
      .map((v) => String(v[2])),
  );
  assert.ok(scopes.length > 0);
  for (const f of [scopeFull, scopeBrief]) {
    assert.deepEqual(scopes.map(f).filter((s) => !/^[\p{L}\p{N}(「]/u.test(s) || /일부만 잰 값|—/.test(s)), []);
  }
});

test('dashes: shown as middle dots, except inside the words quoted from a source', () => {
  assert.equal(middleDots('가 — 나 — 다'), '가 · 나 · 다');
  assert.equal(middleDots('앞 — 뒤. 출처의 글: 「A — B 「C — D」 E — F」 풀이 — 끝'), '앞 · 뒤. 출처의 글: 「A — B 「C — D」 E — F」 풀이 · 끝');
  assert.equal(middleDots('2025 – 2026 · 10-20'), '2025 – 2026 · 10-20');
  assert.equal(middleDots('출처의 글: 「닫히지 않은 — 글'), '출처의 글: 「닫히지 않은 — 글');
});

test('legal status: English notes are keyed by country and indicator and agree with the shipped Korean text', (t) => {
  if (!existsSync(VALUES)) return t.skip('no shipped data');
  for (const k of Object.keys(LEGAL_TEXT_EN)) {
    const [iso3, code] = k.split(' ');
    assert.equal(code, LEGAL_STATUS_CODE);
    assert.ok(statusOf(iso3), k);
  }
  // 열쇠가 글이 아니므로 자료의 글이 바뀌면 여기서 걸린다
  const bra = statusOf('BRA');
  const en = legalStatusNote('BRA', bra, 'en') ?? '';
  for (const [ko, e] of [['2026년 9월 25일', '25 September 2026'], ['2027년 3월 4일', '4 March 2027'], ['2026년 12월 27일', '27 December 2026']]) {
    assert.ok(bra.population?.includes(ko), ko);
    assert.ok(en.includes(e), e);
  }
});

test('legal status: a row without a value tells why, whatever the country; the globe keeps it unpainted', (t) => {
  const row = { code: LEGAL_STATUS_CODE, value: null, value_text: null, population: '곳마다 다르다 — 까닭 — 더' };
  assert.equal(isStatusGap(row), true);
  assert.deepEqual(statusGap('XYZ', row.code, row.population, 'ko'), { label: '곳마다 다르다', text: '까닭 · 더' });
  assert.equal(statusGap('XYZ', row.code, row.population, 'en'), null);
  assert.equal(isStatusGap({ ...row, value_text: '금지' }), false);
  assert.equal(isStatusGap({ ...row, code: 'x' }), false);
  if (!existsSync(VALUES)) return t.skip('no shipped data');
  const index = JSON.parse(read('data', 'statory', 'addict_store', 'index.json')) as StoreIndex;
  const ind = index.indicators.find((i) => i.code === LEGAL_STATUS_CODE)!;
  const gaps = Object.keys(ind.gaps ?? {});
  assert.ok(gaps.includes('USA'));
  const values = (JSON.parse(readFileSync(join(VALUES, `${ind.id}.json`), 'utf8')) as { values: Record<string, unknown> }).values;
  for (const iso3 of gaps) assert.ok(!(iso3 in values), iso3);
  for (const iso3 of gaps) assert.ok(statusGap(iso3, ind.code, ind.gaps![iso3].population, 'en'), `${iso3}: English text`);
});

test('years: the field view carries the years of the values it counts', (t) => {
  if (!existsSync(VALUES)) return t.skip('no shipped data');
  const index = JSON.parse(read('data', 'statory', 'addict_store', 'index.json')) as StoreIndex;
  assert.deepEqual(index.countries.find((c) => c.iso3 === 'CAN')?.years?.gambling, [2010, 2010]);
});

test('width: the column is 1200 wide, with 48 beside it down to 600 and 16 below', () => {
  assert.match(read('src', 'app', 'globals.css'), new RegExp(`--content-max: ${CONTENT_MAX}px`));
  assert.equal(CONTENT_MAX, 1200);
  assert.deepEqual([390, 599, 600, 1023, 1130, 1880].map(gutterAt), [16, 16, 48, 48, 48, 48]);
});

const channel = (hex: string, i: number) => {
  const v = parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16) / 255;
  return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
const lum = (hex: string) => 0.2126 * channel(hex, 0) + 0.7152 * channel(hex, 1) + 0.0722 * channel(hex, 2);
const contrast = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

test('menu: group names are bold and stand out more than the items; Recovery follows the group names; a rule between groups', () => {
  const css = read('src', 'app', 'globals.css');
  const token = (n: string) => css.match(new RegExp(`--${n}: (#[0-9a-f]{6})`))![1];
  const rule = css.match(/\.nav-group-label,\n\.site-nav a\.nav-group-label \{[^}]*\}/)?.[0] ?? '';
  assert.match(rule, /font-weight: var\(--fw-strong\)/);
  assert.match(rule, /color: var\(--text-main\)/);
  assert.match(css, /--fw-strong: 700;/);
  assert.match(css.match(/\n\.site-nav \{[^}]*\}/)?.[0] ?? '', /color: var\(--text-muted\)/);
  assert.ok(contrast(token('text-main'), token('bg')) > contrast(token('text-muted'), token('bg')));
  const header = read('src', 'components', 'SiteHeader.tsx');
  assert.match(header, /<Link href="\/recovery" className="nav-group-label">/);
  assert.equal([...header.matchAll(/<span className="nav-group-label">/g)].length, 3);
  assert.equal([...header.matchAll(/className="nav-sep" aria-hidden="true"/g)].length, 3);
});
