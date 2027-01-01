// SOC-ADDICT-7 ■2 — 나라 자료의 한국어 글을 영어 화면에 보이는 글 표. 시계 · 망 0.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fingerprint, storeTextEn, templateOf, toTable, wdrParts, type StoreTextRow } from './storeTextEn.ts';
import { middleDots, scopeFull } from './storeText.ts';
import { NAME_WITH_NUMBER } from './storeTextEn.ts';
import type { StoreCountry } from './addictStore.ts';

const read = (p: string) => JSON.parse(readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8'));
const ROWS = read('data/statory/store_text_en.json') as StoreTextRow[];
const TABLE = toTable(ROWS);
const HANGUL = /[가-힣ㄱ-ㆎ]/;
const dir = new URL('../../data/statory/addict_store/countries/', import.meta.url);
const TEXTS = readdirSync(dir).flatMap((f) =>
  (JSON.parse(readFileSync(new URL(f, dir), 'utf8')) as StoreCountry).cells
    .flatMap((c) => c.indicators)
    .filter((i) => i.name_en)
    .flatMap((i) => (['population', 'measures', 'source'] as const).map((kind) => ({ kind, code: i.code, ko: i[kind] ?? '' })))
    .filter((x) => HANGUL.test(x.ko)),
);

test('every Korean text has an English text; changed Korean wording turns this red', () => {
  const hidden = TEXTS.filter((x) => storeTextEn(TABLE, x.code, x.ko) === null).map((x) => `${x.code} ${x.kind} ${x.ko.slice(0, 60)}`);
  // 자료가 바뀌어 여기가 붉으면: node tools/store-text-en.mts missing 으로 새 글을 보고 add 로 넣는다
  assert.deepEqual([...new Set(hidden)], []);
});

test('no stale rows: each row still matches a text in the data, and its key is the fingerprint of its Korean', () => {
  const used = new Set<string>();
  for (const x of TEXTS) {
    const scope = x.code.startsWith('WDR2026') && /Country(?:\/Territory)?: /.test(x.ko) ? wdrParts(x.ko)[0] : x.ko;
    if (scope) used.add(`${x.code}|${fingerprint(templateOf(scope).template)}`);
  }
  for (const r of ROWS) {
    assert.equal(r.fp, fingerprint(r.ko), r.code);
    assert.ok(used.has(`${r.code}|${r.fp}`), `not in the data: ${r.code} ${r.ko.slice(0, 60)}`);
  }
  assert.equal(TABLE.size, ROWS.length);
});

test('numbers, years, ages and units come from the Korean text, none added and none lost', () => {
  const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  // 한국어 글의 수: 달은 영어 이름으로, 「2만 3403명」은 23,403 으로 바꿔 세고 「1인당」은 말로 본다
  const numsKo = (s: string) =>
    (s
      .replace(/1인당/g, '')
      .replace(/(\d+)만(?: (\d+))?(?= ?명)/g, (_, a, b) => String(Number(a) * 10000 + Number(b ?? 0)))
      .replace(/(\d{1,2})월/g, (_, m) => MONTH[Number(m) - 1])
      .replace(/(?<=\d),(?=\d{3})/g, '')
      .match(new RegExp(`\\d+(?:\\.\\d+)?|${MONTH.join('|')}`, 'g')) ?? []).sort();
  // 기관 이름 속의 수(스페인 부처 「… Agenda 2030」)는 자료의 수가 아니다
  const numsEn = (s: string) => (s.replaceAll(NAME_WITH_NUMBER, '').replace(/(?<=\d),(?=\d{3})/g, '').match(new RegExp(`\\d+(?:\\.\\d+)?|${MONTH.join('|')}`, 'g')) ?? []).sort();
  for (const x of TEXTS) {
    const en = storeTextEn(TABLE, x.code, x.ko)!;
    assert.ok(!HANGUL.test(en), en);
    assert.deepEqual(numsEn(en), numsKo(x.ko), `${x.ko}\n${en}`);
  }
});

test('the fingerprint ignores numbers and follows words', () => {
  const t = toTable([{ code: 'X', fp: fingerprint(templateOf('2024년 3월 31일에 카지노 3곳').template), ko: '', en: '{1} casinos on {0}' }]);
  assert.equal(storeTextEn(t, 'X', '2024년 3월 31일에 카지노 3곳'), '3 casinos on 31 March 2024');
  assert.equal(storeTextEn(t, 'X', '2025년 1월 2일에 카지노 1,204곳'), '1,204 casinos on 2 January 2025');
  assert.equal(storeTextEn(t, 'X', '2024년 3월 31일에 도박장 3곳'), null);
  assert.equal(storeTextEn(t, 'Y', '2024년 3월 31일에 카지노 3곳'), null);
  assert.equal(storeTextEn(t, 'Y', 'English already'), 'English already');
});

test('WDR population: the source columns are kept and the scope is translated', () => {
  const ko = '일부만 잰 값: 도시 지역 — Country/Territory: Panama | Age: 12-65 | Year(원문): 2015 | Measure: Best';
  assert.equal(storeTextEn(TABLE, 'WDR2026-1.2:Cannabis', ko), 'urban areas — Country/Territory: Panama | Age: 12-65 | Year: 2015 | Measure: Best');
  assert.equal(storeTextEn(TABLE, 'WDR2026-1.2:Cannabis', ko.replace('도시 지역', '산골 지역')), null);
  assert.equal(scopeFull('urban areas — Country: Panama'), 'urban areas\nCountry: Panama');
});

test('one Korean scope has one English text, so the globe can look it up by fingerprint alone', () => {
  const seen = new Map<string, string>();
  for (const x of TEXTS.filter((y) => y.kind === 'population' && y.ko.startsWith('일부만 잰 값'))) {
    const k = fingerprint(x.ko);
    const en = storeTextEn(TABLE, x.code, x.ko)!;
    assert.equal(seen.get(k) ?? en, en, x.ko);
    seen.set(k, en);
  }
});

test('quoted source text keeps its dashes in English too', () => {
  assert.equal(middleDots('A — b. Source text: “x — “y” — z” Meaning — m'), 'A · b. Source text: “x — “y” — z” Meaning · m');
});
