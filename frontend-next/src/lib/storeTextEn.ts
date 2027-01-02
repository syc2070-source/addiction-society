/**
 * 나라 자료의 한국어 글(대상 · 무엇을 잰 수인가 · 출처 이름)을 영어 화면에 보이는 법 (SOC-ADDICT-7 ■2). 순수 함수.
 *
 * 글 표(data/statory/store_text_en.json)의 열쇠 = 「지표 부호 | 한국어 글의 지문」.
 *   지문은 글의 틀에서 낸다 — 틀 = 한국어 글에서 수 · 날짜 · 출처 원문 인용을 자리(slot)로 바꾼 것.
 *   자리의 값은 늘 지금의 한국어 글에서 옮겨 끼운다(영어 글에 수를 적어 두지 않는다).
 *   한국어 글의 말이 바뀌면 지문이 달라져 영어가 나오지 않고(다시 가려짐) 시험이 붉어진다.
 * 세계마약보고서(WDR2026)의 「대상」은 출처 표의 영어 칸을 이은 글이라, 범위 글(일부만 잰 값: …)만 표에서 찾고 나머지는 규칙으로 바꾼다.
 */
const HANGUL = /[가-힣ㄱ-ㆎ]/;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const PARTIAL = /^일부만 잰 값(?:\s*[:：]\s*|\s+—\s+)/;

/** 수가 든 공식 기관 이름 — 수 검사에서 뺀다(스페인 부처의 영어 이름 · portal-cec.consumo.gob.es/en) */
export const NAME_WITH_NUMBER = 'Consumer Affairs and Agenda 2030';

export interface StoreTextRow {
  code: string;
  fp: string;
  /** 한국어 틀(사람이 읽고 고치기 위한 것 · 지문의 바탕) */
  ko: string;
  /** 영어 글 — {0} {1} … 은 한국어 글에서 옮길 값 */
  en: string;
}

/** 53비트 지문(cyrb53) — 브라우저에서도 같은 값이 나온다 */
export function fingerprint(s: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < s.length; i += 1) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

const QUOTE = /출처의 글: 「([\s\S]*)」(?= 풀이:)/;
// 1인당 은 수가 아니라 말이다(per person) — 자리로 만들지 않는다
const TOKEN =
  /1인당|(\d{4})년 (\d{1,2})월 (\d{1,2})일|(\d{4})년 (\d{1,2})월|(\d{1,2})월 (\d{1,2})일|(\d+)만(?: (\d{1,4}))?(?= ?명)|\d+(?:,\d{3})*(?:\.\d+)?/g;

/** 한국어 글 → 틀과 자리의 값(영어 꼴) */
export function templateOf(ko: string): { template: string; slots: string[] } {
  const slots: string[] = [];
  const month = (m: string) => MONTHS[Number(m) - 1];
  const put = (kind: string, value: string) => {
    slots.push(value);
    return `{${kind}}`;
  };
  const tokens = (s: string) =>
    s.replace(TOKEN, (all, y, m, d, y2, m2, m3, d3, man, rest) => {
      if (all === '1인당') return all;
      if (y && month(m)) return put('d', `${Number(d)} ${month(m)} ${y}`);
      if (y2 && month(m2)) return put('m', `${month(m2)} ${y2}`);
      if (m3 && month(m3)) return put('a', `${Number(d3)} ${month(m3)}`);
      if (man) return put('k', (Number(man) * 10000 + Number(rest ?? 0)).toLocaleString('en-US'));
      return put('n', all);
    });
  const q = QUOTE.exec(ko);
  if (!q || HANGUL.test(q[1])) return { template: tokens(ko), slots };
  const head = tokens(ko.slice(0, q.index));
  slots.push(q[1]);
  return { template: `${head}출처의 글: 「{q}」${tokens(ko.slice(q.index + q[0].length))}`, slots };
}

export const textKey = (code: string, template: string) => `${code}|${fingerprint(template)}`;
export type StoreTextTable = ReadonlyMap<string, string>;
export const toTable = (rows: readonly StoreTextRow[]): StoreTextTable => new Map(rows.map((r) => [`${r.code}|${r.fp}`, r.en]));

function lookup(table: StoreTextTable, code: string, ko: string): string | null {
  const { template, slots } = templateOf(ko);
  const en = table.get(textKey(code, template));
  if (en === undefined) return null;
  const out = en.replace(/\{(\d+)\}/g, (_, i) => slots[Number(i)] ?? '');
  return HANGUL.test(out) ? null : out;
}

/** WDR2026 「대상」 → [범위 글(없으면 null), 출처 표의 칸을 이은 글] */
export function wdrParts(ko: string): [string | null, string] {
  const at = ko.search(/Country(?:\/Territory)?: /);
  if (at < 0) return [null, ko];
  const scope = ko.slice(0, at).replace(/\s*—\s*$/, '');
  return [scope || null, ko.slice(at).replace(/\((?:원문)\)/g, '')];
}

/** 영어 화면에 실을 글 — 한글이 없으면 그대로 · 표에 있으면 영어 · 없으면 null(가린다) */
export function storeTextEn(table: StoreTextTable, code: string, ko: string | null): string | null {
  if (!ko) return null;
  if (!HANGUL.test(ko)) return ko;
  if (code.startsWith('WDR2026')) {
    const [scope, rest] = wdrParts(ko);
    if (rest !== ko && !HANGUL.test(rest)) {
      if (!scope) return rest;
      const en = lookup(table, code, scope);
      return en && `${en} — ${rest}`;
    }
  }
  return lookup(table, code, ko);
}

/** 범위 글의 영어에는 「일부만 잰 값」 머리말이 없다(화면의 표시가 그 말을 적는다) */
export const isPartial = (ko: string | null): boolean => !!ko && PARTIAL.test(ko);

/** 자료에 원래 이름만 적힌 기관의 영어 이름 — 기관이 정한 영어 이름을 찾지 못해 뜻을 그대로 옮겼다(SOC-ADDICT-11 ■5) */
const AGENCY_EN: ReadonlyArray<[own: string, short: string, en: string]> = [
  ['Gemeinsame Glücksspielbehörde der Länder', 'GGL', 'Joint Gambling Authority of the Federal States'],
  ['Superintendencia de Casinos de Juego', 'SCJ', 'Superintendency of Casinos'],
];

/** 「원래 이름 (약칭)」 → 「영어 이름 (원래 이름, 약칭)」. 이미 영어 이름이 붙은 글은 그대로 */
export const withAgencyEn = (label: string): string =>
  AGENCY_EN.reduce((s, [own, short, en]) => s.replace(`${own} (${short})`, `${en} (${own}, ${short})`), label);
