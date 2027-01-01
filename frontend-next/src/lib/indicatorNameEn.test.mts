// SOC-ADDICT-8 ■7 — 영어 지표 이름의 부호 꼬리. 시계 · 망 0.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { readableIndicatorEn, unknownCodes } from './indicatorNameEn.ts';
import type { StoreCountry } from './addictStore.ts';

const dir = new URL('../../data/statory/addict_store/countries/', import.meta.url);
// 같은 지표라도 나라마다 이름의 꼬리가 다를 수 있다 — 이름을 모두 본다
const NAMES: Array<{ code: string; ko: string; en: string }> = [];
const seenRaw = new Set<string>();
for (const f of readdirSync(dir)) {
  const c = JSON.parse(readFileSync(new URL(f, dir), 'utf8')) as StoreCountry;
  for (const i of c.cells.flatMap((x) => x.indicators)) {
    if (!i.name_en || seenRaw.has(`${i.code}|${i.name_en}`)) continue;
    seenRaw.add(`${i.code}|${i.name_en}`);
    NAMES.push({ code: i.code, ko: i.name, en: i.name_en });
  }
}

test('no source codes are left in any indicator name, English or Korean', () => {
  for (const { code, ...n } of NAMES) {
    assert.deepEqual(unknownCodes(n.en), [], code);
    for (const s of [readableIndicatorEn(n.en), n.ko]) {
      assert.doesNotMatch(s, /\||[A-Z0-9]+_[A-Z0-9_]+|\b(sheet|source|topic|Drug|DrugGroup):|^Annex|^SUMMARY TABLE/, `${code}: ${s}`);
    }
  }
});

test('two different indicators never end up with the same English name', () => {
  const seen = new Map<string, string>();
  for (const { code, ...n } of NAMES) {
    const s = readableIndicatorEn(n.en);
    assert.equal(seen.get(s), undefined, `${s}: ${seen.get(s)} / ${code}`);
    seen.set(s, code);
  }
});

test('one name for many countries uses the drug group; a country page also says what that country recorded', () => {
  const lsd = 'Annex 5.1 | X | DrugGroup: Hallucinogens | Drug: LSD';
  assert.equal(readableIndicatorEn(lsd, true), 'People treated for drug problems, by primary drug: hallucinogens');
  assert.equal(readableIndicatorEn(lsd), 'People treated for drug problems, by primary drug: hallucinogens (recorded as LSD)');
  const index = JSON.parse(readFileSync(new URL('../index.json', dir), 'utf8')) as { indicators: Array<{ name_en: string | null }> };
  const names = index.indicators.flatMap((i) => (i.name_en ? [readableIndicatorEn(i.name_en, true)] : []));
  assert.equal(new Set(names).size, names.length);
});

test('tails that carry meaning become words; plain names are untouched', () => {
  assert.equal(readableIndicatorEn('Tobacco use (%) | SEX_BTSX'), 'Tobacco use (%), both sexes');
  assert.equal(readableIndicatorEn('Recorded consumption | ALCOHOLTYPE_SA_TOTAL'), 'Recorded consumption, all beverage types');
  assert.equal(readableIndicatorEn('Deaths | SEX_BTSX | AGEGROUP_YEARSALL'), 'Deaths, both sexes, all ages');
  assert.equal(readableIndicatorEn('Deaths (15+) | AGEGROUP_YEARSALL'), 'Deaths (15+)');
  assert.equal(readableIndicatorEn('Ads | ADVERTISINGTYPE_SA_SPIRITS_ADS'), 'Ads, spirits');
  assert.deepEqual(unknownCodes('Ads | NEW_CODE_X'), ['NEW_CODE_X']);
  assert.equal(readableIndicatorEn('Number of casinos'), 'Number of casinos');
});
