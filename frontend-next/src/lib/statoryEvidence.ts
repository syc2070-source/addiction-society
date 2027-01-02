/**
 * Statory 서재 카드 묶음 읽기 — 계약 evidence_export_v1 (SOC-R20 ■5 · docs/governance/EVIDENCE_EXPORT_V1.md).
 *
 * 운반 = 파일. 받는 문(eco inbox)은 꺼진 채(이 판).
 *   실물  frontend-next/data/statory/evidence_export_v1.json (R22 에 들어옴)
 * 견본 카드 길은 SOC-R23 ■1 에서 지움(실물이 들어온 뒤 한 번도 읽히지 않음 · 합성 18장은 시험 자리 src/lib/fixtures 로).
 * 없거나 꼴이 틀리면 null → 부른 쪽은 섹션을 통째로 그리지 않는다(빈 칸 0).
 * 공개 API(백엔드)는 이 모듈을 부르지 않는다(시험이 지킨다).
 *
 * 문장은 카드에 있는 그대로만 — 요약·번역·추정 생성 0 · 모델 호출 0.
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

export const EXPORT_VERSION = 'evidence_export_v1';
export const REAL_FILE = 'evidence_export_v1.json';

/** 계약의 유형 글(한국어) → 경로 이름. 「기타」는 유형 타일에 들지 않는다. */
export const CARD_TYPES = {
  알코올: 'alcohol',
  도박: 'gambling',
  마약: 'drug',
  스마트폰: 'smartphone',
  게임: 'game',
  담배: 'tobacco',
  기타: 'other',
} as const;

export type CardTypeKo = keyof typeof CARD_TYPES;
export type CardTypeSlug = (typeof CARD_TYPES)[CardTypeKo];
export type TileType = Exclude<CardTypeSlug, 'other'>;
export const TILE_TYPES: readonly TileType[] = [
  'alcohol',
  'gambling',
  'drug',
  'smartphone',
  'game',
  'tobacco',
];

/** 면허 — quote_only 는 발췌 0(제목·출처만). */
export const LICENSES = [
  'cc_by',
  'cc_by_sa',
  'cc_by_nc',
  'open_access',
  'quote_only',
  'other',
] as const;
export type License = (typeof LICENSES)[number];

/** 설계 — 화면 이름은 messages statory.design.<code> */
export const DESIGNS = [
  'cross_sectional',
  'cohort',
  'panel',
  'case_control',
  'rct',
  'qualitative',
  'systematic_review',
  'meta_analysis',
  'experimental',
  'longitudinal',
  'quasi_experimental',
  'mixed',
  'other',
] as const;
export type Design = (typeof DESIGNS)[number];

export interface EvidenceCard {
  card_id: string;
  type: CardTypeKo;
  /** v1.1 선택 칸 — 함께 다룬 유형(보조 · 셈은 type 하나로만) */
  types: CardTypeKo[];
  title: string;
  authors_short: string;
  /** null = 해가 어긋나 「없음」으로 읽은 카드(SOC-ADDICT-1 ■1 · yearInRange) — 카드는 싣고 연도 범위 셈 · 출처 줄에서만 뺀다 */
  year: number | null;
  /** ISO 3166-1 alpha-2 (KR · US …) · v1.1: 빈 글 허용 = 나라 미상(한국 셈에서 빠짐) */
  country: string;
  sample_n: number | null;
  design: Design;
  instrument: string | null;
  findings_ko: string | null;
  findings_src: string | null;
  implications_ko: string | null;
  source_grade: string | null;
  license: License;
  doi: string | null;
  url: string | null;
  approved_at: string;
}

export interface EvidenceExport {
  version: typeof EXPORT_VERSION;
  /** v1.1 의 contract 칸("1.1") · 없으면 null(v1) */
  contract: string | null;
  exported_at: string;
  field: 'addiction';
  source: 'statory';
  cards: EvidenceCard[];
}

export interface LoadedExport {
  data: EvidenceExport;
  /** 꼴이 틀려 뺀 카드 수(보고용 · 화면에는 쓰지 않음) */
  dropped: number;
  /** 해가 어긋나 「없음」으로 읽은 카드 수(보고용 · 카드는 실려 있다) */
  yearless: number;
}

const str = (v: unknown): string | null =>
  typeof v === 'string' && v.trim() ? v.trim() : null;

/** 카드의 해가 이보다 작으면 「없음」(SOC-ADDICT-1 ■1) */
export const YEAR_MIN = 1900;

/** 묶음을 내보낸 해 — exported_at 의 앞 네 숫자. 시계는 읽지 않는다. 숫자로 시작하지 않으면 null(위쪽 검사 없음). */
export function exportYear(exportedAt: string): number | null {
  const m = /^(\d{4})/.exec(exportedAt);
  return m ? Number(m[1]) : null;
}

/** 해가 1900 이상이고 묶음을 내보낸 해보다 크지 않은가 */
export function yearInRange(year: number, maxYear: number | null): boolean {
  return year >= YEAR_MIN && (maxYear === null || year <= maxYear);
}

/** 연도 내림 — 해 없는 카드는 맨 뒤 */
export const byYearDesc = (a: { year: number | null }, b: { year: number | null }) =>
  (b.year ?? 0) - (a.year ?? 0);

function toCard(v: unknown, maxYear: number | null): EvidenceCard | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const id = str(o.card_id);
  const type = str(o.type);
  const title = str(o.title);
  const approved = str(o.approved_at);
  const year = typeof o.year === 'number' && Number.isInteger(o.year) ? o.year : null;
  if (!id || !type || !(type in CARD_TYPES) || !title || !approved || year === null) {
    return null;
  }
  const license = str(o.license);
  const design = str(o.design);
  const types = Array.isArray(o.types)
    ? [
        ...new Set(
          o.types.filter(
            (x): x is CardTypeKo => typeof x === 'string' && x in CARD_TYPES,
          ),
        ),
      ]
    : [];
  return {
    card_id: id,
    type: type as CardTypeKo,
    types,
    title,
    authors_short: str(o.authors_short) ?? '',
    year: yearInRange(year, maxYear) ? year : null,
    country: (str(o.country) ?? '').toUpperCase(),
    sample_n:
      typeof o.sample_n === 'number' && Number.isFinite(o.sample_n) ? o.sample_n : null,
    design: (DESIGNS as readonly string[]).includes(design ?? '')
      ? (design as Design)
      : 'other',
    instrument: str(o.instrument),
    findings_ko: str(o.findings_ko),
    findings_src: str(o.findings_src),
    implications_ko: str(o.implications_ko),
    // 「unknown」 은 등급이 아니라 빈 칸 표시(R22 판 2 재실행 · 1,615장 모두) — 없음으로 읽어 줄을 싣지 않는다
    source_grade: /^unknown$/i.test(str(o.source_grade) ?? '') ? null : str(o.source_grade),
    // 모르는 면허는 가장 좁게(인용만) 읽는다
    license: (LICENSES as readonly string[]).includes(license ?? '')
      ? (license as License)
      : 'quote_only',
    doi: str(o.doi),
    url: str(o.url),
    approved_at: approved,
  };
}

/** 묶음 꼴 검사 — 틀리면 null(섹션 0). 카드 하나가 틀리면 그 카드만 뺀다. */
export function parseExport(body: unknown): LoadedExport | null {
  if (!body || typeof body !== 'object') return null;
  const o = body as Record<string, unknown>;
  if (o.version !== EXPORT_VERSION || !Array.isArray(o.cards)) return null;
  const exportedAt = str(o.exported_at);
  if (!exportedAt) return null;
  const maxYear = exportYear(exportedAt);
  const cards = o.cards.map((c) => toCard(c, maxYear));
  const ok = cards.filter((c): c is EvidenceCard => c !== null);
  return {
    data: {
      version: EXPORT_VERSION,
      contract: str(o.contract),
      exported_at: exportedAt,
      field: 'addiction',
      source: 'statory',
      cards: ok,
    },
    dropped: cards.length - ok.length,
    yearless: ok.filter((c) => c.year === null).length,
  };
}

function readJson(path: string): unknown {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return null;
  }
}

/** 기본 자리 = <프런트 뿌리>/data/statory */
export function statoryDir(): string {
  return join(process.cwd(), 'data', 'statory');
}

/**
 * 실물 묶음 → 없거나 꼴이 틀리면 null.
 * R23 ■2: 근거 쪽이 여러 쪽으로 나뉘어 빌드가 수십 번 부른다 → 같은 파일(자리 · 고친 때 · 크기)이면 한 번만 읽는다.
 */
const cache = new Map<string, LoadedExport | null>();
export function loadStatoryExport(opts: { dir?: string } = {}): LoadedExport | null {
  const dir = opts.dir ?? statoryDir();
  const real = join(dir, REAL_FILE);
  if (!existsSync(real)) return null;
  const st = statSync(real);
  const key = `${real}|${st.mtimeMs}|${st.size}`;
  if (!cache.has(key)) {
    cache.clear(); // 고친 파일이 들어오면 옛 묶음은 버린다(한 벌만 둔다)
    cache.set(key, parseExport(readJson(real)));
  }
  return cache.get(key) ?? null;
}

export const slugOf = (c: EvidenceCard): CardTypeSlug => CARD_TYPES[c.type];
export const isKorea = (c: EvidenceCard) => c.country === 'KR';
const HANGUL = /[ᄀ-ᇿ㄰-㆏가-힯]/;
export const hasHangul = (s: string | null | undefined) => !!s && HANGUL.test(s);

/** 발췌 허락 여부 — 인용만 허용이면 거짓(대표 카드에서 빠짐 · 쪽에서는 excerptOf 가 두 문장 · 300자로 자름) */
export const excerptAllowed = (c: EvidenceCard) => c.license !== 'quote_only';

export type Excerpt =
  | { kind: 'text'; text: string; tag: 'source' | null }
  | { kind: 'korean' }
  | { kind: 'none' };

/** quote_only 가 보일 수 있는 길이(R22 판 3 · KCI 인용 잣대) — 첫 두 문장 · 300자까지 */
export const QUOTE_ONLY_MAX_CHARS = 300;
export const QUOTE_ONLY_MAX_SENTENCES = 2;

/**
 * quote_only 카드의 서재 요약(findings_ko)을 두 문장 · 300자 안으로.
 * 두 문장이 300자를 넘으면 첫 문장 · 그래도 넘으면 299자 + 「…」. 자르기만(생성 0).
 */
export function quoteOnlyClip(text: string): string {
  const two = shortQuote(text, QUOTE_ONLY_MAX_SENTENCES);
  if (two.length <= QUOTE_ONLY_MAX_CHARS) return two;
  const one = shortQuote(text, 1);
  if (one.length <= QUOTE_ONLY_MAX_CHARS) return one;
  return `${one.slice(0, QUOTE_ONLY_MAX_CHARS - 1)}…`;
}

/**
 * 화면에 실을 결과 문장(있는 그대로).
 *  ko: findings_ko → 없으면 findings_src + 「(원문)」 꼬리표.
 *  en: findings_src 가 영어면 그대로 · 한글이면 글 없이 「(Korean)」 꼬리표만(en 화면 한글 0 관문).
 *  quote_only(R22 판 3 · 읽기 완화 넷째): 서재 요약 findings_ko 만 · 첫 두 문장 · 300자까지(quoteOnlyClip) ·
 *    findings_src(원문)는 싣지 않음 · en 에서 한글이면 꼬리표.
 */
export function excerptOf(c: EvidenceCard, locale: string): Excerpt {
  if (!excerptAllowed(c)) {
    if (!c.findings_ko) return { kind: 'none' };
    if (locale !== 'ko' && hasHangul(c.findings_ko)) return { kind: 'korean' };
    return { kind: 'text', text: quoteOnlyClip(c.findings_ko), tag: null };
  }
  if (locale === 'ko') {
    if (c.findings_ko) return { kind: 'text', text: c.findings_ko, tag: null };
    if (c.findings_src) return { kind: 'text', text: c.findings_src, tag: 'source' };
    return { kind: 'none' };
  }
  if (c.findings_src && !hasHangul(c.findings_src)) {
    return { kind: 'text', text: c.findings_src, tag: null };
  }
  if (c.findings_src || c.findings_ko) return { kind: 'korean' };
  return { kind: 'none' };
}

/** en 화면에 실을 수 있는 글(한글이 있으면 null → 부른 쪽이 「(Korean)」 꼬리표) */
export const enSafe = (s: string | null | undefined): string | null =>
  s && !hasHangul(s) ? s : null;

export interface TypeTile {
  type: TileType;
  n: number;
  korea: number;
  /** 해가 있는 카드만으로 센 범위 · 해 있는 카드가 없으면 둘 다 0(화면은 범위를 적지 않는다) */
  yearFrom: number;
  yearTo: number;
  /** 대표 카드 — 규칙: findings_ko 있음 · 발췌 허락 → 한국 우선 → approved_at 최신 → card_id */
  lead: EvidenceCard | null;
}

const byLead = (a: EvidenceCard, b: EvidenceCard) =>
  Number(isKorea(b)) - Number(isKorea(a)) ||
  b.approved_at.localeCompare(a.approved_at) ||
  a.card_id.localeCompare(b.card_id);

/**
 * 음독 · 급성 중독을 다룬 논문인가 — 제목만 본다 (SOC-ADDICT-9 ■7 → SOC-ADDICT-10 ■4).
 * 「중독」이라는 같은 글자 때문에 섞여 든 독성학 논문을 대표 자리에서만 건너뛴다. 카드와 목록은 그대로다.
 * 요약에 낱말이 나온 것은 보지 않는다 — 음독 논문이 아닌 여덟 장이 그렇게 걸렸다.
 * 과다복용(overdose) · 오피오이드와 약물 사망 통계의 「poisoning」은 중독 연구가 쓰는 말이라 뺀다(self-poisoning 은 음독이다).
 * 술 · 대마에 취한 상태(acute alcohol intoxication)를 본 실험도 빼고, 음식중독(food addiction)도 식중독이 아니다.
 * deliberate self-harm 은 병원 · 응급실에 온 환자를 다룰 때만 — 그때는 고의 음독 환자를 이르는 진단 이름이다.
 */
const POISONING =
  /(?<![마소])음독|(?<!음)식중독|급성\s*(?:독성\s*)?(?:약물|알코올|니코틴|메탄올|카페인)?\s*중독|(?:농약|살충제|제초제|일산화탄소|메탄올|에틸렌\s*글리콜)\s*중독|약물\s*중독\s*사망|\bpoison(?:ing|ings|ed)\b|(?:carbon monoxide|ethylene glycol|methanol|paraquat|organophosph\w*|pesticide|insecticide|herbicide)\s+(?:toxicity|intoxication|ingestion)|acute (?!(?:\w+ ){0,2}(?:alcohol|ethanol|cannabis|marijuana|thc) )(?:\w+ ){0,2}intoxication|deliberate self-?harm.*\b(?:hospital|emergency)/i;
const ADDICTION_USE =
  /opioid|오피오이드|fentanyl|펜타닐|heroin|헤로인|overdose|과다복용|drug poisoning (?:deaths?|mortality)/i;
export const isPoisoning = (c: Pick<EvidenceCard, 'title'>): boolean =>
  /self-?poisoning/i.test(c.title) || (POISONING.test(c.title) && !ADDICTION_USE.test(c.title));

/**
 * 대표 카드. 음독 · 급성 중독 논문은 건너뛴다(isPoisoning · 그런 카드뿐이면 대표 없음). locale 이 ko 가 아니면(R22 판 2 재실행) 먼저 그 화면에 문장을 실을 수 있는 카드
 * (영어 원문 발췌 · 영어 저자명) 가운데서 같은 순서로 고르고, 없으면 기본 규칙 그대로.
 * — en 타일이 「(Korean)」 꼬리표만 남는 것을 막는다(문장은 카드 그대로 · 생성 0).
 */
export function leadCard(cards: EvidenceCard[], locale?: string): EvidenceCard | null {
  const pool = cards.filter((c) => c.findings_ko && excerptAllowed(c) && !isPoisoning(c));
  if (locale && locale !== 'ko') {
    const shown = pool.filter(
      (c) => excerptOf(c, locale).kind === 'text' && enSafe(c.authors_short) !== null,
    );
    if (shown.length) return [...shown].sort(byLead)[0];
  }
  return pool.length ? [...pool].sort(byLead)[0] : null;
}

/**
 * 유형 타일(TILE_TYPES 순서). 기본은 카드가 한 장 이상인 유형만.
 * includeEmpty(R22 대문 · 실물): 여섯 모두 — 카드 0 인 유형은 n 0 · lead null(화면 「아직 카드 없음」).
 */
export function typeTiles(
  data: EvidenceExport,
  opts: { includeEmpty?: boolean; locale?: string } = {},
): TypeTile[] {
  const out: TypeTile[] = [];
  for (const type of TILE_TYPES) {
    const cards = data.cards.filter((c) => slugOf(c) === type);
    if (cards.length === 0) {
      if (opts.includeEmpty) {
        out.push({ type, n: 0, korea: 0, yearFrom: 0, yearTo: 0, lead: null });
      }
      continue;
    }
    const years = cards.map((c) => c.year).filter((y): y is number => y !== null);
    out.push({
      type,
      n: cards.length,
      korea: cards.filter(isKorea).length,
      yearFrom: years.length ? Math.min(...years) : 0,
      yearTo: years.length ? Math.max(...years) : 0,
      lead: leadCard(cards, opts.locale),
    });
  }
  return out;
}

/** 대문의 「연구 카드 n장」 줄 (SOC-ADDICT-6 ■5) — 파일에 실린 카드에서 센다 */
export function cardTotals(data: EvidenceExport): { cards: number; korea: number; countries: number } {
  return {
    cards: data.cards.length,
    korea: data.cards.filter(isKorea).length,
    countries: new Set(data.cards.map((c) => c.country).filter(Boolean)).size,
  };
}

/** 유형 쪽 카드 목록 — 연도 내림 → approved_at 내림 → card_id */
export function cardsOfType(data: EvidenceExport, type: TileType): EvidenceCard[] {
  return data.cards
    .filter((c) => slugOf(c) === type)
    .sort(
      (a, b) =>
        byYearDesc(a, b) ||
        b.approved_at.localeCompare(a.approved_at) ||
        a.card_id.localeCompare(b.card_id),
    );
}

/**
 * 짧은 인용(R22 ■1) — 카드 문장에서 앞 두 문장까지만(문장 끝 = . ! ? 。 뒤 띄어쓰기 · 「다.」 포함).
 * 자르기만 하고 바꾸거나 잇지 않는다(생성 0). 두 문장보다 짧으면 그대로.
 */
export function shortQuote(text: string, max = 2): string {
  const parts = text.trim().split(/(?<=[.!?。])\s+/);
  return parts.length <= max ? text.trim() : parts.slice(0, max).join(' ');
}

/** 실물 카드가 있는 유형(sitemap · 색인) */
export function typesWithCards(data: EvidenceExport): TileType[] {
  return TILE_TYPES.filter((t) => data.cards.some((c) => slugOf(c) === t));
}

export const doiHref = (doi: string) =>
  /^https?:\/\//i.test(doi) ? doi : `https://doi.org/${doi.replace(/^doi:\s*/i, '')}`;
