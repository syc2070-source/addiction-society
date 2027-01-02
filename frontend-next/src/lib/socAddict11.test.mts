// SOC-ADDICT-11 — 책의 글이 Word 파일과 같은가 · 「앞 해 대비」 칸 · 참고 글의 쪽과 응답자 수 · 기관의 영어 이름. 망 0.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { DOCX_NAME, SLUGS, bookFromDocx, type BookPage } from './bookDocx.ts';
import { changeCells } from './changeColumn.ts';
import { plainNoteKo } from './observationText.ts';
import { withAgencyEn } from './storeTextEn.ts';

const at = (p: string) => new URL(`../../${p}`, import.meta.url);
const pages = SLUGS.map((s) => JSON.parse(readFileSync(at(`data/book/${s}.json`), 'utf8')) as BookPage);
const ns = (s: string) => s.replace(/\s/g, '');

test('book: the nine pages carry the Word text exactly, in order, with every picture and caption', () => {
  const { paras, bodyFrom } = bookFromDocx(readFileSync(at(`../docs/book-source/${DOCX_NAME}`)));
  const body = paras.slice(bodyFrom);
  const shown = pages.flatMap((p) => [
    ...(p.part ? [p.part.title, p.part.intro] : []),
    p.title,
    ...p.blocks.map((b) => (b.t === 'img' ? b.cap : b.s)),
  ]);
  assert.deepEqual(shown, body.map((p) => p.text).filter(Boolean));
  assert.equal(ns(shown.join('')).length, 237993);
  const imgs = pages.flatMap((p) => p.blocks).filter((b) => b.t === 'img');
  assert.equal(imgs.length, body.filter((p) => p.image).length);
  assert.equal(imgs.length, 71);
  for (const b of imgs) {
    assert.ok(b.w > 0 && b.h > 0, b.file);
    assert.ok(existsSync(at(`public/book-files/img/${b.file}`)), b.file);
    if (b.small) assert.ok(existsSync(at(`public/book-files/img/${b.file.replace('.webp', '-s.webp')}`)), b.file);
  }
});

const inds = readdirSync(at('../backend/src/indicators/seed/'))
  .filter((f) => f.endsWith('.data.json'))
  .flatMap(
    (f) =>
      (
        JSON.parse(readFileSync(at(`../backend/src/indicators/seed/${f}`), 'utf8')) as {
          indicators: Array<{
            code: string;
            unit: string;
            breakYears?: number[];
            observations: Array<{ period: string; value: string; note?: string }>;
          }>;
        }
      ).indicators,
  );

test('change column: blank first year, no comparison across a method change, %p for rates', () => {
  assert.equal(inds.length, 11);
  const cells = (code: string, unit: string) => {
    const i = inds.find((x) => x.code === code)!;
    const rows = i.observations.map((o) => ({ ...o, id: o.period, value: String(o.value) }));
    return changeCells(rows, i.breakYears, i.unit, unit);
  };
  const game = cells('kocca_game_usage_rate', '%');
  assert.deepEqual(game.get('2016'), { kind: 'none' });
  assert.deepEqual(game.get('2022'), { kind: 'delta', text: '+3.1%p', from: null });
  assert.deepEqual(game.get('2023'), { kind: 'break' });
  assert.deepEqual(game.get('2024'), { kind: 'break' });
  assert.deepEqual(game.get('2026'), { kind: 'delta', text: '−2.0%p', from: null });
  const drug = cells('spo_drug_offenders_total', '명');
  assert.deepEqual(drug.get('2024'), { kind: 'delta', text: '−4,589명 (−16.6%)', from: null });
  const youth = cells('kcgp_youth_gambling_problem_rate', '%');
  assert.deepEqual(youth.get('2018'), { kind: 'delta', text: '+1.3%p', from: '2015' });
  assert.deepEqual(youth.get('2022'), { kind: 'break' });
});

test('notes: pages and respondents are written out in Korean, quotations stay as they are', () => {
  assert.equal(
    plainNoteKo('만 10~65세 n=3,045 · p.13 · (PDF 31쪽) 「국민(n=3,045)을 대상으로」'),
    '만 10~65세 응답자 3,045명 · 13쪽 · (PDF 31쪽) 「국민(n=3,045)을 대상으로」',
  );
  for (const i of inds)
    for (const o of i.observations)
      assert.doesNotMatch(plainNoteKo(o.note ?? '').replace(/「[^」]*」/g, ''), /\bp\.\s?\d|\b[nN]\s?=/, `${i.code} ${o.period}`);
});

test('agency names given only in German or Spanish get an English name once', () => {
  const s = withAgencyEn('Superintendencia de Casinos de Juego (SCJ) — Preguntas Frecuentes');
  assert.equal(s, 'Superintendency of Casinos (Superintendencia de Casinos de Juego, SCJ) — Preguntas Frecuentes');
  assert.equal(withAgencyEn(s), s);
});
