// SOC-ADDICT-8 — 기준 날 글 · 잠정 · 소식 겹침 · 「새 발표」 글. 시계 · 망 0.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dayText, isProvisional, timeText, withoutShown } from './asOf.ts';
import { observationNoteLabel } from './enLabels.ts';
import { OBSERVATION_NOTE_EN } from './enIndicators.ts';

test('dates are Korean time in both languages', () => {
  assert.equal(dayText('2027-01-01T19:05:00.000Z', 'ko'), '1월 2일');
  assert.equal(timeText('2027-01-02T04:30:00.000Z', 'ko'), '1월 2일 13:30');
  assert.equal(timeText('2027-01-02T04:30:00.000Z', 'en'), '2 January, 13:30 KST');
  assert.equal(timeText(null, 'ko'), null);
  assert.equal(dayText('not a date', 'en'), null);
});

test('provisional comes from the note', () => {
  assert.equal(isProvisional({ note: '보도자료 · 잠정치' }), true);
  assert.equal(isProvisional({ note: null }), false);
});

test('a story already listed above is not repeated, by address or by title', () => {
  const n = (url: string, title: string) => ({ url, title });
  const items = [n('a', 'One'), n('b', '같은 소식, 둘'), n('c', 'Three'), n('d', 'Four')];
  assert.deepEqual(withoutShown(items, [n('a', 'x'), { url: null, title: '같은 소식 둘' }], 1), [n('c', 'Three')]);
});

test('every value in the KNHANES data file has an English note (provisional ones say so)', () => {
  const data = JSON.parse(readFileSync(new URL('../../../backend/src/indicators/seed/knhanes.data.json', import.meta.url), 'utf8')) as {
    indicators: Array<{ code: string; observations: Array<{ period: string; note?: string }> }>;
  };
  for (const i of data.indicators) {
    for (const o of i.observations) {
      const en = OBSERVATION_NOTE_EN[i.code]?.[o.period];
      assert.ok(en && !/[가-힣]/.test(en), `${i.code} ${o.period}`);
      if (isProvisional(o)) assert.match(en, /provisional/);
    }
  }
  assert.equal(typeof observationNoteLabel, 'function');
});
