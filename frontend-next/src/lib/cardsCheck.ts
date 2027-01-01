/**
 * 연구 카드 파일 검사 (SOC-ADDICT-7 ■1) — 새 파일을 지금 실린 파일과 맞대고 실어도 되는지 가른다. 순수 함수(파일 · 시계 · 망 0).
 * 부르는 도구: tools/cards-load.mts · 문서: docs/CARDS_LOAD.md
 */
import { CARD_TYPES, DESIGNS, exportYear, parseExport, yearInRange } from './statoryEvidence.ts';

/** 지금 실린 카드 가운데 빠져도 되는 몫 — 넘으면 멈춘다(01-01 판에서 빠진 것은 4,219장 가운데 5장) */
export const MAX_REMOVED_SHARE = 0.02;
/** 지금 실린 카드 가운데 내용이 바뀌어도 되는 몫 — 01-01 판은 4,214장 가운데 10장 */
export const MAX_CHANGED_SHARE = 0.2;
/** 칸마다, 채워진 카드의 몫이 줄어도 되는 만큼(퍼센트포인트 / 100) */
export const MAX_FILLED_DROP = 0.05;
/** 원문 발췌(findings_src)를 실어도 되는 면허 */
export const SOURCE_TEXT_LICENSES = ['cc_by', 'cc_by_sa'];

/** 글의 줄표는 「-」, 괄호는 빈칸으로 바꾼 뒤 본다(plain) */
const PERSONAL: Record<string, RegExp> = {
  resident_number: /(?<![\d.])\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\s?-?\s?[1-8]\d{6}(?!\d)/,
  mobile: /(?<![\d.])(?:\+?82[-. ]{0,2}0?|0)1[016789][-. ]{0,2}\d{3,4}[-. ]{0,2}\d{4}(?!\d)/,
  phone: /(?<![\d.])(?:\+?82[-. ]{0,2}0?|0)(?:2|[3-6]\d|70)[-. ]{1,3}\d{3,4}[-. ]{1,3}\d{4}(?!\d)/,
  // 대표번호(1588-1234) — 뒤가 해면 「1592-1910」 같은 해 범위로 본다
  service_number: /(?<![\d.-])1[568]\d{2}-(?!1[6-9]\d{2}|20\d{2})\d{4}(?![\d-])/,
  email: /[\w.+-]+@[\w-]+\.[\w.]+/,
};
const plain = (s: string) => s.replace(/[\u2010-\u2015\u2212\uff0d]/g, '-').replace(/[()[\]]/g, ' ');
const PERSONAL_NAME: Record<string, string> = { resident_number: '주민번호', mobile: '휴대전화 번호', phone: '전화번호', service_number: '대표번호', email: '이메일 주소' };
/** 글이 아니라 번호인 칸 — 알아볼 값 검사에서 뺀다. 주소(url)는 이메일만 본다 */
const NOT_TEXT = new Set(['card_id', 'doi']);

type Row = Record<string, unknown>;
export interface CardsReport {
  ok: boolean;
  /** 멈춘 까닭(하나라도 있으면 싣지 않는다) */
  stops: Array<{ rule: string; text: string; ids?: string[] }>;
  exported_at: string | null;
  cards: { now: number; next: number; added: number; removed: number; changed: number; removed_share: number };
  /** 올 수 없는 해 — 싣되 화면에서 해를 보이지 않는다 */
  bad_years: Array<{ card_id: string; year: unknown }>;
  notices: {
    /** DOI 가 둘 이상의 카드에 든 것 */
    shared_doi: { dois: number; extra_cards: number };
    no_country: number;
    /** 사이트가 이름을 몰라 「기타」로 보이는 연구 설계 */
    design_as_other: number;
    by_type: Record<string, { now: number; next: number }>;
  };
}

const kind = (v: unknown) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v);
const idOf = (c: Row) => String(c.card_id).trim();
const isRow = (v: unknown): v is Row => !!v && typeof v === 'object' && !Array.isArray(v);
const cardsOf = (body: unknown): Row[] | null =>
  isRow(body) && Array.isArray(body.cards) && body.cards.every(isRow) ? (body.cards as Row[]) : null;
const countBy = (cards: Row[], key: (c: Row) => string) => {
  const m = new Map<string, number>();
  for (const c of cards) m.set(key(c), (m.get(key(c)) ?? 0) + 1);
  return m;
};

function shapes(cards: Row[]): Map<string, Set<string>> {
  const m = new Map<string, Set<string>>();
  for (const c of cards) {
    for (const [k, v] of Object.entries(c)) {
      const s = m.get(k) ?? new Set<string>();
      s.add(kind(v));
      m.set(k, s);
    }
  }
  return m;
}

/** clock: 지금(ms) — 만든 때가 앞날인지 본다. 주지 않으면 보지 않는다 */
export function checkCards(now: unknown, next: unknown, clock?: number): CardsReport {
  const stops: CardsReport['stops'] = [];
  const stop = (rule: string, text: string, ids?: string[]) => stops.push({ rule, text, ...(ids?.length ? { ids: ids.slice(0, 20) } : {}) });
  const a = cardsOf(now);
  const b = cardsOf(next);
  const exportedAt = isRow(next) && typeof next.exported_at === 'string' ? next.exported_at : null;
  const report: CardsReport = {
    ok: false,
    stops,
    exported_at: exportedAt,
    cards: { now: a?.length ?? 0, next: b?.length ?? 0, added: 0, removed: 0, changed: 0, removed_share: 0 },
    bad_years: [],
    notices: { shared_doi: { dois: 0, extra_cards: 0 }, no_country: 0, design_as_other: 0, by_type: {} },
  };
  if (!a || !b || !isRow(now) || !isRow(next)) {
    stop('format', '카드 파일이 아닙니다(카드 목록이 없음)');
    return report;
  }

  // 1. 칸과 형식
  const top = (o: Row) => Object.keys(o).sort().join(',');
  if (top(now) !== top(next)) stop('format', `맨 위 칸이 다릅니다: ${top(now)} → ${top(next)}`);
  for (const k of ['version', 'contract', 'field', 'source']) {
    if (now[k] !== next[k]) stop('format', `${k} 값이 다릅니다: ${String(now[k])} → ${String(next[k])}`);
  }
  if (!exportedAt || Number.isNaN(Date.parse(exportedAt))) stop('format', '만든 때(exported_at)가 날짜가 아닙니다');
  else if (typeof now.exported_at === 'string' && Date.parse(exportedAt) < Date.parse(now.exported_at)) {
    stop('format', `지금 실린 것보다 옛 파일입니다: ${now.exported_at} → ${exportedAt}`);
  }
  if (clock !== undefined && exportedAt && Date.parse(exportedAt) > clock + 24 * 3600 * 1000) stop('format', `만든 때가 앞날입니다: ${exportedAt}`);
  const sa = shapes(a);
  const sb = shapes(b);
  for (const k of new Set([...sa.keys(), ...sb.keys()])) {
    if (!sa.has(k)) stop('format', `카드에 없던 칸이 생겼습니다: ${k}`);
    else if (!sb.has(k)) stop('format', `카드의 칸이 없어졌습니다: ${k}`);
    else {
      const extra = [...sb.get(k)!].filter((t) => !sa.get(k)!.has(t));
      if (extra.length) stop('format', `${k} 칸에 없던 종류의 값이 있습니다: ${extra.join(', ')}`);
    }
  }
  const keysNow = new Set(a.map(top));
  const odd = b.filter((c) => !keysNow.has(top(c)));
  if (odd.length) stop('format', `칸의 짜임이 다른 카드 ${odd.length}장`, odd.map((c) => String(c.card_id)));
  const read = parseExport(next);
  if (!read) stop('format', '사이트가 읽지 못하는 파일입니다');
  else if (read.dropped > 0) stop('format', `사이트가 싣지 못할 카드 ${read.dropped}장(유형 · 제목 · 해 · 승인 날짜 가운데 빈 것이 있음)`);
  const unknownType = b.filter((c) => !Object.hasOwn(CARD_TYPES, String(c.type)));
  if (unknownType.length) stop('format', `모르는 유형의 카드 ${unknownType.length}장`, unknownType.map((c) => String(c.card_id)));

  const named = (c: Row) => !c.design || (DESIGNS as readonly string[]).includes(String(c.design));
  const designsNow = new Set(a.map((c) => String(c.design)));
  const unknownDesign = b.filter((c) => !named(c) && !designsNow.has(String(c.design)));
  // 사이트가 이름을 모르는 설계 — 지금 실린 파일에도 있던 것은 알리기만 한다(화면에는 「기타」)
  report.notices.design_as_other = b.filter((c) => !named(c)).length;
  if (unknownDesign.length) stop('format', `모르는 연구 설계의 카드 ${unknownDesign.length}장`, unknownDesign.map(idOf));
  const noWords = b.filter((c) => !/\p{L}{2}/u.test(String(c.title ?? '')));
  if (noWords.length) stop('emptied', `제목에 글자가 없는 카드 ${noWords.length}장`, noWords.map(idOf));
  // 칸이 비워졌는가 — 채워진 카드의 몫을 맞댄다
  const filled = (cards: Row[], k: string) =>
    cards.filter((c) => c[k] !== null && c[k] !== undefined && String(c[k]).trim() !== '').length / Math.max(1, cards.length);
  for (const k of sa.keys()) {
    const [fa, fb] = [filled(a, k), filled(b, k)];
    if (fa - fb > MAX_FILLED_DROP || (fa > 0 && fb === 0)) stop('emptied', `${k} 칸이 비었습니다: 채워진 카드 ${(fa * 100).toFixed(0)}% → ${(fb * 100).toFixed(0)}%`);
  }

  // 2. 카드 번호 겹침(앞뒤 빈칸은 떼고 본다 — 사이트도 그렇게 읽는다)
  const dup = [...countBy(b, idOf)].filter(([, n]) => n > 1).map(([id]) => id);
  if (dup.length) stop('duplicate_id', `두 번 넘게 나오는 카드 번호 ${dup.length}개`, dup);

  // 3. 사람을 알아볼 값 — 글은 적지 않고 카드 번호와 칸만 적는다
  for (const [name, re] of Object.entries(PERSONAL)) {
    const hit: string[] = [];
    for (const c of b) {
      for (const [k, v] of Object.entries(c)) {
        const texts = NOT_TEXT.has(k) || (k === 'url' && name !== 'email') ? [] : Array.isArray(v) ? v : [v];
        if (texts.some((t) => typeof t === 'string' && re.test(plain(t)))) hit.push(`${String(c.card_id)}:${k}`);
      }
    }
    if (hit.length) stop('personal_data', `${PERSONAL_NAME[name]}처럼 보이는 글이 든 칸 ${hit.length}개`, hit);
  }

  // 4. 허락 밖의 원문
  const beyond = b.filter((c) => c.findings_src && !SOURCE_TEXT_LICENSES.includes(String(c.license)));
  if (beyond.length) stop('license', `면허가 허락하지 않는 원문이 든 카드 ${beyond.length}장`, beyond.map((c) => String(c.card_id)));

  // 5. 줄어듦 · 빠짐
  const ia = new Map(a.map((c) => [idOf(c), c]));
  const ib = new Map(b.map((c) => [idOf(c), c]));
  const gone = [...ia.keys()].filter((id) => !ib.has(id));
  report.cards.added = [...ib.keys()].filter((id) => !ia.has(id)).length;
  report.cards.removed = gone.length;
  report.cards.changed = [...ia].filter(([id, c]) => ib.has(id) && JSON.stringify(c) !== JSON.stringify(ib.get(id))).length;
  report.cards.removed_share = ia.size ? gone.length / ia.size : 0;
  if (b.length < a.length) stop('fewer_cards', `카드가 지금보다 줄었습니다: ${a.length}장 → ${b.length}장`);
  if (report.cards.removed_share > MAX_REMOVED_SHARE) {
    stop('removed', `지금 실린 ${ia.size}장 가운데 ${gone.length}장이 빠졌습니다(${(report.cards.removed_share * 100).toFixed(1)}% · 한도 ${MAX_REMOVED_SHARE * 100}%)`, gone);
  }

  const stayed = ia.size - gone.length;
  if (stayed && report.cards.changed / stayed > MAX_CHANGED_SHARE) {
    stop('changed', `지금 실린 카드 가운데 ${report.cards.changed}장의 내용이 바뀌었습니다(${((report.cards.changed / stayed) * 100).toFixed(1)}% · 한도 ${MAX_CHANGED_SHARE * 100}%)`);
  }

  // 알림 — 멈추지 않는다
  const max = exportedAt ? exportYear(exportedAt) : null;
  report.bad_years = b
    .filter((c) => typeof c.year === 'number' && !yearInRange(c.year, max))
    .map((c) => ({ card_id: String(c.card_id), year: c.year }));
  const dois = [...countBy(b.filter((c) => typeof c.doi === 'string' && c.doi.trim()), (c) => String(c.doi).trim().toLowerCase())].filter(([, n]) => n > 1);
  report.notices.shared_doi = { dois: dois.length, extra_cards: dois.reduce((s, [, n]) => s + n - 1, 0) };
  report.notices.no_country = b.filter((c) => !String(c.country ?? '').trim()).length;
  const [ta, tb] = [a, b].map((x) => countBy(x, (c) => String(c.type)));
  for (const t of new Set([...ta.keys(), ...tb.keys()])) report.notices.by_type[t] = { now: ta.get(t) ?? 0, next: tb.get(t) ?? 0 };
  report.ok = stops.length === 0;
  return report;
}
