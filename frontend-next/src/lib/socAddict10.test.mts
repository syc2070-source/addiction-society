// SOC-ADDICT-10 — 게임 이용률의 끊김 · 고친 값의 영어 단서 · 안쪽 이름. 망 0.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFINITION_EN, METHOD_NOTE_EN, OBSERVATION_NOTE_EN } from './enIndicators.ts';
import { observationNoteLabel } from './enLabels.ts';
import { changeFromPrevious } from './homeV2.ts';

const game = (
  JSON.parse(
    readFileSync(new URL('../../../backend/src/indicators/seed/kocca-game.data.json', import.meta.url), 'utf8'),
  ) as { indicators: Array<{ breakYears: number[]; observations: Array<{ period: string; value: string; note: string }> }> }
).indicators[0];

test('game usage: 2024 on are compared with each other, 2023 → 2024 is not', () => {
  const upTo = (y: string) => changeFromPrevious(game.observations.filter((o) => o.period <= y), game.breakYears);
  assert.equal(upTo('2024').kind, 'break');
  for (const [y, d] of [['2025', '9.7'], ['2026', '2.0']] as const) {
    const c = upTo(y);
    assert.equal(c.kind, 'delta', y);
    assert.match(c.kind === 'delta' ? c.text : '', new RegExp(d.replace('.', '\\.')), y);
  }
});

test('a corrected value shows its English note only while the note is the one it was written for', () => {
  const revisions = [{ changedAt: '2027-01-02T03:00:00Z', value: '62.8', newValue: '59.9' }] as never;
  for (const o of game.observations.filter((x) => x.period >= '2024'))
    assert.match(observationNoteLabel('kocca_game_usage_rate', { ...o, revisions }, 'en'), /^Ages 10–69/, o.period);
  assert.equal(observationNoteLabel('kocca_game_usage_rate', { period: '2024', note: '또 고친 글', revisions }, 'en'), '');
});

test('no key names or table codes in the English reading notes', () => {
  const all = [DEFINITION_EN, METHOD_NOTE_EN, ...Object.values(OBSERVATION_NOTE_EN)].flatMap((m) => Object.values(m));
  for (const s of all) assert.doesNotMatch(s, /[A-Za-z0-9]+_[A-Za-z0-9_*]+|\b(?![Nn]=)\w+=\w+|table \d{6}|link only/, s.slice(0, 80));
});
