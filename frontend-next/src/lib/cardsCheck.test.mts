// SOC-ADDICT-7 ■1 — 카드 파일 검사. 지금 실린 파일은 통과하고, 망가뜨린 것은 멈춘다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkCards } from './cardsCheck.ts';

interface File {
  exported_at: string;
  cards: Array<Record<string, unknown>>;
  [k: string]: unknown;
}
const NOW = JSON.parse(readFileSync(new URL('../../data/statory/evidence_export_v1.json', import.meta.url), 'utf8')) as File;
const broken = (f: (x: File) => void) => {
  const x = { ...NOW, cards: NOW.cards.map((c) => ({ ...c })) };
  f(x);
  return [...new Set(checkCards(NOW, x).stops.map((s) => s.rule))];
};

test('the file in use passes', () => {
  const r = checkCards(NOW, NOW);
  assert.deepEqual(r.stops, []);
  assert.equal(r.ok, true);
  assert.equal(r.cards.next, NOW.cards.length);
});

test('each stop rule fires on its own', () => {
  assert.deepEqual(broken((x) => x.cards.push({ ...x.cards[0] })), ['duplicate_id']);
  for (const v of ['write to a.b@example.org', '010-1234-5678', '02-123-4567', '900101-1234567', '+82-10-1234-5678', '(02)123-4567', '02 123 4567', '02.123.4567', '1588-1234', '9001011234567', '010–1234–5678']) {
    assert.deepEqual(broken((x) => (x.cards[3].findings_ko = v)), ['personal_data'], v);
  }
  assert.deepEqual(broken((x) => (x.cards[3].url = 'mailto:a.b@example.org')), ['personal_data']);
  assert.deepEqual(broken((x) => (x.cards[3].findings_ko = '1992–2009년, 1610-1920년 자료')), []);
  assert.deepEqual(broken((x) => Object.assign(x.cards[3], { findings_src: 'text', license: 'quote_only' })), ['license']);
  assert.deepEqual(broken((x) => x.cards.pop()), ['fewer_cards']);
  assert.deepEqual(broken((x) => x.cards.splice(0, 300)), ['fewer_cards', 'removed']);
  // 장 수는 그대로여도 많이 갈렸으면 멈춘다
  assert.deepEqual(broken((x) => x.cards.slice(0, 300).forEach((c, i) => (c.card_id = `new${i}`))), ['removed']);
  assert.ok(broken((x) => (x.cards[0].extra = 1)).includes('format'));
  assert.ok(broken((x) => (x.cards[0].title = 5)).includes('format'));
  assert.ok(broken((x) => (x.exported_at = '2020-01-01T00:00:00Z')).includes('format'));
  assert.deepEqual(broken((x) => x.cards.push({ ...x.cards[0], card_id: `${String(x.cards[0].card_id)} ` })), ['duplicate_id']);
  assert.ok(broken((x) => (x.cards[0].type = 'toString')).includes('format'));
  assert.deepEqual(broken((x) => (x.cards[0].design = 'rct_new')), ['format']);
  // 속이 빈 파일 · 통째로 바뀐 파일
  assert.deepEqual(broken((x) => x.cards.forEach((c) => (c.findings_ko = ''))), ['emptied', 'changed']);
  assert.deepEqual(broken((x) => x.cards.forEach((c) => (c.title = '????'))), ['emptied', 'changed']);
  // 앞날에 만든 파일
  const at = Date.parse(NOW.exported_at);
  assert.equal(checkCards(NOW, NOW, at).ok, true);
  assert.equal(checkCards(NOW, { ...NOW, exported_at: new Date(at + 3 * 86400000).toISOString() }, at).ok, false);
  assert.deepEqual(checkCards(NOW, {}).ok, false);
});

test('an impossible year, a shared DOI or an empty country is reported, not stopped', () => {
  const x = { ...NOW, cards: NOW.cards.map((c) => ({ ...c })) };
  const before = checkCards(NOW, NOW);
  x.cards[0].year = 2999;
  const r = checkCards(NOW, x);
  assert.equal(r.ok, true);
  assert.equal(r.bad_years.length, before.bad_years.length + (before.bad_years.some((y) => y.card_id === x.cards[0].card_id) ? 0 : 1));
  assert.ok(r.bad_years.some((y) => y.year === 2999));
});
