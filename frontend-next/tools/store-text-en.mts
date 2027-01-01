// SOC-ADDICT-7 ■2 — 영어 글 표(data/statory/store_text_en.json) 돌보기. 모델을 부르지 않는다.
//
//   node tools/store-text-en.mts missing            아직 영어가 없는 글을 [{ code, kind, ko }] 로 적는다
//   node tools/store-text-en.mts add <파일.json>    [{ code, ko, en }] 을 표에 넣는다
//     en 에는 한국어 글의 수와 날짜를 그대로 적는다(2026년 9월 25일 → 25 September 2026). 도구가 자리로 바꾼다.
//     한국어 글에 있는 수가 빠지거나, 없는 수가 들면 그 줄을 넣지 않고 알린다.
//   node tools/store-text-en.mts prune              지금 자료에 없는 글을 표에서 뺀다
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NAME_WITH_NUMBER, fingerprint, storeTextEn, templateOf, toTable, wdrParts, type StoreTextRow } from '../src/lib/storeTextEn.ts';
import type { StoreCountry } from '../src/lib/addictStore.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const file = join(root, 'data', 'statory', 'store_text_en.json');
const dir = join(root, 'data', 'statory', 'addict_store', 'countries');
const HANGUL = /[가-힣ㄱ-ㆎ]/;
const M = 'January|February|March|April|May|June|July|August|September|October|November|December';
const EN_TOKEN = new RegExp(`\\d{1,2} (?:${M}) \\d{4}|(?:${M}) \\d{4}|\\d{1,2} (?:${M})|\\d+(?:,\\d{3})*(?:\\.\\d+)?`, 'g');
let rows: StoreTextRow[] = [];
try {
  rows = JSON.parse(readFileSync(file, 'utf8'));
} catch {
  /* 첫 판 */
}
const save = (r: StoreTextRow[]) =>
  writeFileSync(file, `[\n${[...r].sort((a, b) => (a.code + a.ko < b.code + b.ko ? -1 : 1)).map((x) => JSON.stringify(x)).join(',\n')}\n]\n`);

function texts() {
  const out: Array<{ code: string; kind: 'population' | 'measures' | 'source'; ko: string }> = [];
  for (const f of readdirSync(dir)) {
    const c = JSON.parse(readFileSync(join(dir, f), 'utf8')) as StoreCountry;
    for (const i of c.cells.flatMap((x) => x.indicators)) {
      if (!i.name_en) continue;
      for (const kind of ['population', 'measures', 'source'] as const) {
        const ko = i[kind];
        if (ko && HANGUL.test(ko)) out.push({ code: i.code, kind, ko });
      }
    }
  }
  return out;
}
/** 표에서 찾는 글 — WDR 「대상」은 범위 글만 */
const lookedUp = (code: string, ko: string) => (code.startsWith('WDR2026') && /Country(?:\/Territory)?: /.test(ko) ? wdrParts(ko)[0] : ko);

/** 영어 글의 수 · 날짜를 자리로 — 어긋나면 글로 까닭 */
function toSlots(ko: string, en: string): { en: string } | { error: string } {
  const { template, slots } = templateOf(ko);
  let out = en.replaceAll(NAME_WITH_NUMBER, '\u0001');
  const left = slots.map((v, i) => ({ v, i }));
  // 출처 원문 인용(한글이 든 인용은 자리가 아니라 옮긴 글이다)
  const q = template.includes('「{q}」') ? (template.slice(0, template.indexOf('{q}')).match(/\{[a-z]\}/g) ?? []).length : -1;
  let quote = '';
  if (q >= 0) {
    quote = slots[q];
    if (!out.includes(quote)) return { error: 'quotation missing' };
    out = out.replace(quote, () => '\u0000');
    left.splice(q, 1);
  }
  let extra = '';
  const take = (v: string) => {
    const k = left.findIndex((x) => x.v === v);
    return k < 0 ? null : `{${left.splice(k, 1)[0].i}}`;
  };
  out = out.replace(EN_TOKEN, (all) => {
    // 「October 2026」가 한국어 글에도 영어로 적혀 있으면 수만 자리다
    const whole = take(all) ?? (/[A-Z]/.test(all) ? all.replace(/\d+/g, (n) => take(n) ?? ((extra ||= n), n)) : null);
    if (whole === null) extra ||= all;
    return whole ?? all;
  });
  if (extra) return { error: `number not in the Korean text: ${extra}` };
  if (left.length) return { error: `missing: ${left.map((x) => x.v).join(' / ')}` };
  return { en: out.replace('\u0000', `{${q}}`).replaceAll('\u0001', NAME_WITH_NUMBER) };
}

const [cmd, arg] = process.argv.slice(2);
if (cmd === 'missing') {
  const table = toTable(rows);
  const seen = new Map<string, unknown>();
  for (const t of texts()) {
    if (storeTextEn(table, t.code, t.ko) !== null) continue;
    const ko = lookedUp(t.code, t.ko) ?? t.ko;
    const key = `${t.code}|${templateOf(ko).template}`;
    if (!seen.has(key)) seen.set(key, { ...t, ko });
  }
  console.log(JSON.stringify([...seen.values()], null, 1));
} else if (cmd === 'add' && arg) {
  const have = new Map(rows.map((r) => [`${r.code}|${r.fp}`, r]));
  let bad = 0;
  for (const p of JSON.parse(readFileSync(arg, 'utf8')) as Array<{ code: string; ko: string; en: string }>) {
    const r = toSlots(p.ko, p.en);
    if ('error' in r || HANGUL.test(p.en)) {
      bad += 1;
      console.error(`not added  ${p.code}  ${'error' in r ? r.error : 'Hangul in English text'}\n  ${p.ko.slice(0, 200)}\n  ${p.en.slice(0, 200)}`);
      continue;
    }
    const { template } = templateOf(p.ko);
    const fp = fingerprint(template);
    // 같은 수가 두 번 나오고 차례도 바뀌었으면 자리가 엇갈렸을 수 있다 — 넣되 눈으로 보라고 알린다
    const { slots } = templateOf(p.ko);
    const order = (r.en.match(/\{\d+\}/g) ?? []).map((x) => Number(x.slice(1, -1)));
    if (new Set(slots).size < slots.length && order.some((n, i) => i > 0 && n < order[i - 1])) {
      console.error(`check by eye (a repeated number and a changed order)  ${p.code}\n  ${template.slice(0, 200)}\n  ${r.en.slice(0, 200)}`);
    }
    have.set(`${p.code}|${fp}`, { code: p.code, fp, ko: template, en: r.en });
  }
  save([...have.values()]);
  console.log(`rows ${have.size}  not added ${bad}`);
  process.exit(bad ? 1 : 0);
} else if (cmd === 'prune') {
  const used = new Set(texts().map((t) => `${t.code}|${fingerprint(templateOf(lookedUp(t.code, t.ko) ?? '').template)}`));
  const kept = rows.filter((r) => used.has(`${r.code}|${r.fp}`));
  save(kept);
  console.log(`rows ${kept.length}  removed ${rows.length - kept.length}`);
} else {
  console.error('usage: node tools/store-text-en.mts missing | add <file.json> | prune');
  process.exit(2);
}
