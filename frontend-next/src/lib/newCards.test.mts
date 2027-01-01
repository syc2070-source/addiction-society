// SOC-ADDICT-8 ■5 — 「새로 실린 연구」: 번호 차이 · 올리지 않는 해 · 커밋된 목록. 시계 · 망 0.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addedIds, loadAddedCards, newCardsOfType, newestYear, parseAdded } from './newCards.ts';
import { TILE_TYPES, enSafe, loadStatoryExport, type EvidenceCard, type EvidenceExport } from './statoryEvidence.ts';

const card = (card_id: string, year: number | null, title = 'A study') =>
  ({ card_id, year, title, type: '알코올', approved_at: '2026-12-01', country: 'KR' }) as unknown as EvidenceCard;

test('added = cards in the new file that the committed file did not have', () => {
  const now = { cards: [{ card_id: 'a' }, { card_id: 'b' }] };
  assert.deepEqual(addedIds(now, { cards: [{ card_id: 'b' }, { card_id: 'c' }, { card_id: 'd' }] }), ['c', 'd']);
  assert.deepEqual(addedIds(now, now), []);
});

test('a broken list file is treated as no list', () => {
  assert.equal(parseAdded(null), null);
  assert.equal(parseAdded({ loaded_at: '1 Jan', card_ids: [] }), null);
  assert.equal(parseAdded({ loaded_at: '2027-01-01', card_ids: [1] }), null);
});

test('the year allowed is the year one month before loading', () => {
  assert.equal(newestYear('2027-01-01'), 2026);
  assert.equal(newestYear('2027-01-31'), 2026);
  assert.equal(newestYear('2027-03-01'), 2027);
});

test('unknown, impossible and next-issue years stay out; only this batch is shown; English needs an English title', () => {
  const data = { cards: [card('x', null), card('f', 2027), card('n', 2026), card('k', 2026, '한국어 제목'), card('old', 2026), card('m', 2020)] } as EvidenceExport;
  const added = { loaded_at: '2027-01-01', card_ids: ['x', 'f', 'n', 'k', 'm'] };
  const ko = newCardsOfType(data, added, 'alcohol', 5, 'ko');
  assert.equal(ko.total, 5);
  assert.deepEqual(ko.cards.map((c) => c.card_id).sort(), ['k', 'm', 'n']);
  assert.deepEqual(newCardsOfType(data, added, 'alcohol', 5, 'en').cards.map((c) => c.card_id), ['n', 'm']);
});

test('the committed list matches the committed cards and shows only allowed years in both languages', () => {
  const added = loadAddedCards();
  const loaded = loadStatoryExport();
  assert.ok(added && loaded);
  assert.equal(new Set(added.card_ids).size, added.card_ids.length);
  const known = new Set(loaded.data.cards.map((c) => c.card_id));
  // 사이트가 읽지 않는 카드(유형 밖)가 조금 있을 수 있어 아흔 몫까지 본다
  assert.ok(added.card_ids.filter((id) => known.has(id)).length >= added.card_ids.length * 0.9);
  for (const l of ['ko', 'en']) {
    const rows = TILE_TYPES.flatMap((t) => newCardsOfType(loaded.data, added, t, 5, l).cards);
    // 판이 작으면 줄이 없을 수 있다(그때는 칸을 그리지 않는다)
    for (const c of rows) {
      assert.ok(c.year !== null && c.year <= newestYear(added.loaded_at), c.card_id);
      if (l === 'en') assert.ok(enSafe(c.title));
    }
  }
});
