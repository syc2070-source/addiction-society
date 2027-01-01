/**
 * 곳간 내보내기 읽기 — 계약 addict_store_export_v1 (SOC-ADDICT-1 ■3).
 *
 * 운반 = 파일(받는 문은 꺼 둔다 · observations 에 넣지 않는다). Statory 책상이 한 파일로 내보낸다:
 *   { version, contract, exported_at, source, fields[5], layers[4],
 *     countries[ { iso3, name_ko, name_en, continent, cells[ { field, layer, indicators[…] } ],
 *                  policy_summary[…], card_counts{}, news_counts{} } ] }
 *
 * 한 쪽이 파일을 통째로 읽지 않게 나눠 싣는다(tools/split-addict-store.mts 가 splitStore 로 짓는다):
 *   data/statory/addict_store/index.json            머리 + 나라 한 줄씩 + 지표 목록 (나라 목록 쪽이 읽는다)
 *   data/statory/addict_store/countries/<ISO3>.json 나라 하나 (나라 쪽이 제 것만 읽는다)
 *   public/addict-store/values/<n>.json             지표 하나의 나라별 값 (지구본이 고른 지표만 받는다)
 * index.json 이 없으면 null → 나라 쪽들은 「자료 준비 중」.
 *
 * 값은 파일에 있는 그대로 — 지어내기 · 번역 · 모델 호출 0.
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { continentOf, type ContinentCode } from './countryCodes.ts';
import { CARD_TYPES, TILE_TYPES, type EvidenceCard, type TileType } from './statoryEvidence.ts';
import { toIso3 } from './countryCodes.ts';
import { isStatusGap } from './legalStatusNote.ts';
import { middleDots } from './storeText.ts';
import { readableIndicatorEn } from './indicatorNameEn.ts';
import { readableIndicatorKo } from './drugNameKo.ts';

export const STORE_CONTRACT = 'addict_store_export_v1';
export const STORE_DIR = 'addict_store';
export const STORE_INDEX_FILE = 'index.json';
/** 지구본이 받는 값 파일의 공개 길(public 아래) */
export const STORE_VALUES_PATH = '/addict-store/values';

const HANGUL = /[가-힣ㄱ-ㆎ]/;
export const hasHangul = (s: string | null | undefined) => !!s && HANGUL.test(s);
/** en 화면에 실을 수 있는 글 — 한글이 있으면 null */
export const enSafe = (s: string | null | undefined): string | null => (s && !HANGUL.test(s) ? s : null);

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);
const num = (v: unknown): number | null => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string' && v.trim() && Number.isFinite(Number(v))) return Number(v);
  return null;
};
const obj = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

/** 분야 · 겹의 이름표 — 파일이 글 하나로 주면 code = 그 글 */
export interface StoreLabel {
  code: string;
  name_ko: string | null;
  name_en: string | null;
}

export interface StoreIndicator {
  code: string;
  name: string;
  name_en: string | null;
  value: number | null;
  value_text: string | null;
  unit: string | null;
  year: number | null;
  /** 대상(누구를 잰 수인가) */
  population: string | null;
  source: string | null;
  source_url: string | null;
  /** 「무엇을 잰 수인가」 */
  measures: string | null;
  /** 참 = 공식 수가 아니라 우리 풀이 */
  our_reading: boolean;
}

export interface StoreCell {
  field: string;
  layer: string;
  indicators: StoreIndicator[];
  /** 이 칸에서 내보내기에 실리지 않은 지표 수(파일의 not_carried · 없으면 0) */
  not_carried: number;
}

export interface StorePolicySummary {
  field: string;
  items_total: number;
  items_with_value: number;
}

export interface StoreCountry {
  iso3: string;
  name_ko: string | null;
  name_en: string | null;
  continent: ContinentCode;
  cells: StoreCell[];
  policy_summary: StorePolicySummary[];
  /** 이 나라에서 내보내기에 실리지 않은 지표 수(파일의 not_carried_indicators · 없으면 0) */
  not_carried_indicators: number;
  card_counts: Record<string, number>;
  news_counts: Record<string, number>;
}

export interface StoreMeta {
  version: string | null;
  contract: typeof STORE_CONTRACT;
  exported_at: string;
  source: string | null;
  fields: StoreLabel[];
  layers: StoreLabel[];
}

export interface ParsedStore {
  meta: StoreMeta;
  countries: StoreCountry[];
  /** 꼴이 틀려 뺀 나라 · 지표 줄 수(보고용) */
  droppedCountries: number;
  droppedIndicators: number;
}

function toLabel(v: unknown): StoreLabel | null {
  const s = str(v);
  if (s) return { code: s, name_ko: HANGUL.test(s) ? s : null, name_en: null };
  const o = obj(v);
  if (!o) return null;
  const code = str(o.code) ?? str(o.key) ?? str(o.id) ?? str(o.name) ?? str(o.name_ko);
  if (!code) return null;
  return {
    code,
    name_ko: str(o.name_ko) ?? str(o.name) ?? str(o.label) ?? null,
    name_en: enSafe(str(o.name_en) ?? str(o.label_en)),
  };
}

const CONTINENT_NAMES: Record<string, ContinentCode> = {
  AF: 'AF', AFRICA: 'AF', 아프리카: 'AF',
  AS: 'AS', ASIA: 'AS', 아시아: 'AS',
  EU: 'EU', EUROPE: 'EU', 유럽: 'EU',
  NA: 'NA', 'NORTH AMERICA': 'NA', 북아메리카: 'NA', 북미: 'NA',
  SA: 'SA', 'SOUTH AMERICA': 'SA', 남아메리카: 'SA', 남미: 'SA',
  OC: 'OC', OCEANIA: 'OC', 오세아니아: 'OC',
  AN: 'AN', ANTARCTICA: 'AN', 남극: 'AN',
};

/** 파일의 대륙 글 → 대륙 부호 · 모르는 글이면 나라 부호 표로 · 그래도 없으면 XX */
export function continentCode(v: unknown, iso3: string): ContinentCode {
  const s = str(v);
  return (s && CONTINENT_NAMES[s.toUpperCase()]) || continentOf(iso3) || 'XX';
}

function toIndicator(v: unknown): StoreIndicator | null {
  const o = obj(v);
  if (!o) return null;
  const code = str(o.code);
  const name = str(o.name);
  if (!code || !name) return null;
  const year = num(o.year);
  return {
    code,
    name,
    name_en: enSafe(str(o.name_en)),
    value: num(o.value),
    value_text: str(o.value_text),
    unit: str(o.unit),
    year: year !== null && Number.isInteger(year) ? year : null,
    population: str(o.population),
    source: str(o.source),
    source_url: /^https?:\/\//i.test(str(o.source_url) ?? '') ? str(o.source_url) : null,
    measures: str(o.measures),
    our_reading: o.our_reading === true,
  };
}

function counts(v: unknown): Record<string, number> {
  const o = obj(v);
  const out: Record<string, number> = {};
  if (!o) return out;
  for (const [k, n] of Object.entries(o)) {
    const x = num(n);
    if (x !== null && x >= 0) out[k] = x;
  }
  return out;
}

/** 묶음 꼴 검사 — 머리가 틀리면 null. 나라 · 지표 줄 하나가 틀리면 그 줄만 뺀다. */
export function parseStore(body: unknown): ParsedStore | null {
  const o = obj(body);
  if (!o || o.contract !== STORE_CONTRACT || !Array.isArray(o.countries)) return null;
  const exportedAt = str(o.exported_at);
  if (!exportedAt || !Array.isArray(o.fields) || !Array.isArray(o.layers)) return null;
  const fields = o.fields.map(toLabel).filter((x): x is StoreLabel => x !== null);
  const layers = o.layers.map(toLabel).filter((x): x is StoreLabel => x !== null);
  let droppedCountries = 0;
  let droppedIndicators = 0;
  const seen = new Set<string>();
  const countries: StoreCountry[] = [];
  for (const raw of o.countries) {
    const c = obj(raw);
    const iso3 = (str(c?.iso3) ?? '').toUpperCase();
    if (!c || !/^[A-Z]{3}$/.test(iso3) || seen.has(iso3)) {
      droppedCountries += 1;
      continue;
    }
    seen.add(iso3);
    const cells: StoreCell[] = [];
    for (const rc of Array.isArray(c.cells) ? c.cells : []) {
      const cell = obj(rc);
      const field = str(cell?.field);
      const layer = str(cell?.layer);
      if (!cell || !field || !layer) continue;
      const rows = Array.isArray(cell.indicators) ? cell.indicators : [];
      const indicators = rows.map(toIndicator).filter((x): x is StoreIndicator => x !== null);
      droppedIndicators += rows.length - indicators.length;
      cells.push({ field, layer, indicators, not_carried: Math.max(0, num(cell.not_carried) ?? 0) });
    }
    const policy: StorePolicySummary[] = [];
    for (const rp of Array.isArray(c.policy_summary) ? c.policy_summary : []) {
      const p = obj(rp);
      const field = str(p?.field);
      const total = num(p?.items_total);
      const withValue = num(p?.items_with_value);
      if (field && total !== null && withValue !== null) {
        policy.push({ field, items_total: total, items_with_value: withValue });
      }
    }
    countries.push({
      iso3,
      name_ko: str(c.name_ko),
      name_en: enSafe(str(c.name_en)),
      continent: continentCode(c.continent, iso3),
      cells,
      policy_summary: policy,
      not_carried_indicators: Math.max(0, num(c.not_carried_indicators) ?? 0),
      card_counts: counts(c.card_counts),
      news_counts: counts(c.news_counts),
    });
  }
  return {
    meta: {
      version: str(o.version) ?? (typeof o.version === 'number' ? String(o.version) : null),
      contract: STORE_CONTRACT,
      exported_at: exportedAt,
      source: str(o.source),
      fields,
      layers,
    },
    countries,
    droppedCountries,
    droppedIndicators,
  };
}

/**
 * 자료 파일이 스스로 붙인 표시 — 「대상」이 이 말로 시작하면 일부만 잰 값이다(지구본이 알리고 색 묶음에서 뺀다).
 * 이 표시만 쓴다. 「대상」 글의 낱말을 보고 짐작하던 옛 규칙은 SOC-ADDICT-4 ■3 에서 뺐다.
 */
export const PARTIAL_PREFIX = '일부만 잰 값';
export const partialScope = (population: string | null | undefined): string | null =>
  population && population.startsWith(PARTIAL_PREFIX) ? population : null;

/**
 * 글자 값을 색으로 가르는 지표의 값 갈래(SOC-ADDICT-3 ■3 — 온라인 도박의 법적 지위).
 * 값 글이 모두 이 다섯 가운데 하나인 지표만 지구본에 「갈래」로 싣는다. 차례가 범례의 차례다.
 */
export const STATUS_VALUES = ['허용', '면허제', '국영 독점', '금지', '규정 없음'] as const;
export const STATUS_EN: Record<string, string> = {
  허용: 'Permitted',
  면허제: 'Licensed',
  '국영 독점': 'State monopoly',
  금지: 'Prohibited',
  '규정 없음': 'No regulation',
};
/** 값 파일에는 갈래 글 대신 이 표를 싣는다(영어 화면이 받는 파일에 한글이 들지 않게) */
export const STATUS_KEY: Record<string, string> = {
  허용: 'permitted',
  면허제: 'licensed',
  '국영 독점': 'monopoly',
  금지: 'prohibited',
  '규정 없음': 'unregulated',
};

/** 값이 있는 줄인가 — 수 또는 값 글 */
export const hasValue = (i: StoreIndicator) => i.value !== null || i.value_text !== null;

// ── 나눠 싣기 ────────────────────────────────────────────────

export interface IndexCountry {
  iso3: string;
  name_ko: string | null;
  name_en: string | null;
  continent: ContinentCode;
  /** 분야 code → [값 있는 지표 줄 수, 지표 줄 수] */
  fields: Record<string, [number, number]>;
  /** 분야 code → 값이 있는 줄의 기준 해 [가장 이른 해, 가장 늦은 해] · 해가 적힌 줄이 없으면 빠진다 */
  years?: Record<string, [number, number]>;
  not_carried_indicators: number;
  card_counts: Record<string, number>;
  news_counts: Record<string, number>;
}

export interface IndexIndicator {
  /** 값 파일 번호(public/addict-store/values/<id>.json) */
  id: number;
  code: string;
  field: string;
  layer: string;
  name: string;
  name_en: string | null;
  unit: string | null;
  /** 값(수 · 또는 갈래 글)이 있는 나라 수 */
  countries: number;
  /** 값이 있는 나라가 하나뿐이면 그 나라(ISO3) · 아니면 null */
  only: string | null;
  /** 참 = 값이 수가 아니라 갈래 글(STATUS_VALUES)인 지표 */
  category?: true;
  /** 갈래 지표에서 값을 비우고 까닭만 적은 나라(ISO3 → 해 · 「대상」 글) — 지구본이 「값 없음」 무늬에 까닭을 붙인다 */
  gaps?: Record<string, { year: number | null; population: string }>;
}

export interface StoreIndex {
  meta: StoreMeta;
  /** 내보낸 원 파일의 크기 · 지문(보고 · 대조용) */
  source_file: { bytes: number; sha256: string } | null;
  countries: IndexCountry[];
  indicators: IndexIndicator[];
}

/**
 * 지표 하나의 나라별 값 — ISO3 → [수, 해 또는 null] 또는 [수, 해 또는 null, 대상 글]. 갈래 지표는 수 자리에 갈래 표(STATUS_KEY).
 * 셋째 칸은 그 값의 「대상」이 「일부만 잰 값」으로 시작할 때만(partialScope) — 지구본이 「일부만 잰 값」이라고 알린다.
 * 한 나라에 줄이 여럿이면 해가 가장 늦은 줄(같으면 앞 줄).
 */
export type IndicatorValue = [number | string, number | null] | [number | string, number | null, string];
export interface IndicatorValues {
  code: string;
  field: string;
  layer: string;
  values: Record<string, IndicatorValue>;
}

export interface SplitStore {
  index: StoreIndex;
  countries: StoreCountry[];
  values: Array<{ id: number; body: IndicatorValues }>;
}

export function splitStore(
  parsed: ParsedStore,
  sourceFile: { bytes: number; sha256: string } | null = null,
): SplitStore {
  const order = new Map<string, number>();
  const metaOf = new Map<string, Omit<IndexIndicator, 'id' | 'countries' | 'only' | 'category' | 'gaps'>>();
  const valuesOf = new Map<string, Record<string, IndicatorValue>>();
  // 수가 없는 줄의 값 글 — 지표의 모든 값 글이 STATUS_VALUES 안이면 갈래 지표로 싣는다
  const textsOf = new Map<string, Record<string, IndicatorValue>>();
  const offList = new Set<string>();
  const gapsOf = new Map<string, NonNullable<IndexIndicator['gaps']>>();
  const index: IndexCountry[] = [];
  for (const c of parsed.countries) {
    const fields: Record<string, [number, number]> = {};
    const years: Record<string, [number, number]> = {};
    for (const cell of c.cells) {
      const f = (fields[cell.field] ??= [0, 0]);
      for (const ind of cell.indicators) {
        f[1] += 1;
        if (hasValue(ind)) {
          f[0] += 1;
          if (ind.year !== null) {
            const y = years[cell.field];
            years[cell.field] = y ? [Math.min(y[0], ind.year), Math.max(y[1], ind.year)] : [ind.year, ind.year];
          }
        }
        const key = `${cell.field}\u0000${cell.layer}\u0000${ind.code}`;
        if (!order.has(key)) {
          order.set(key, order.size);
          metaOf.set(key, {
            code: ind.code,
            field: cell.field,
            layer: cell.layer,
            name: ind.name,
            name_en: ind.name_en,
            unit: ind.unit,
          });
          valuesOf.set(key, {});
          textsOf.set(key, {});
        }
        const m = metaOf.get(key)!;
        if (!m.name_en && ind.name_en) m.name_en = ind.name_en;
        if (ind.value === null) {
          if (ind.value_text === null) {
            if (isStatusGap(ind)) {
              gapsOf.set(key, { ...gapsOf.get(key), [c.iso3]: { year: ind.year, population: ind.population! } });
            }
            continue;
          }
          if (!(STATUS_VALUES as readonly string[]).includes(ind.value_text)) {
            offList.add(key);
            continue;
          }
          const texts = textsOf.get(key)!;
          const before = texts[c.iso3];
          if (!before || (ind.year ?? -Infinity) > (before[1] ?? -Infinity)) texts[c.iso3] = [STATUS_KEY[ind.value_text], ind.year];
          continue;
        }
        const vals = valuesOf.get(key)!;
        const prev = vals[c.iso3];
        if (!prev || (ind.year ?? -Infinity) > (prev[1] ?? -Infinity)) {
          const scope = partialScope(ind.population);
          vals[c.iso3] = scope ? [ind.value, ind.year, scope] : [ind.value, ind.year];
        }
      }
    }
    index.push({
      iso3: c.iso3,
      name_ko: c.name_ko,
      name_en: c.name_en,
      continent: c.continent,
      fields,
      ...(Object.keys(years).length ? { years } : {}),
      not_carried_indicators: c.not_carried_indicators,
      card_counts: c.card_counts,
      news_counts: c.news_counts,
    });
  }
  const indicators: IndexIndicator[] = [];
  const values: SplitStore['values'] = [];
  for (const [key, id] of order) {
    const m = metaOf.get(key)!;
    let vals = valuesOf.get(key)!;
    const texts = textsOf.get(key)!;
    const category = Object.keys(vals).length === 0 && Object.keys(texts).length > 0 && !offList.has(key);
    if (category) vals = texts;
    const withValue = Object.keys(vals);
    indicators.push({
      id,
      ...m,
      countries: withValue.length,
      only: withValue.length === 1 ? withValue[0] : null,
      ...(category ? { category: true as const } : {}),
      ...(category && gapsOf.has(key) ? { gaps: gapsOf.get(key) } : {}),
    });
    values.push({ id, body: { code: m.code, field: m.field, layer: m.layer, values: vals } });
  }
  return {
    index: { meta: parsed.meta, source_file: sourceFile, countries: index, indicators },
    countries: parsed.countries,
    values,
  };
}

// ── 읽기(서버) ───────────────────────────────────────────────

/** 기본 자리 = <프런트 뿌리>/data/statory/addict_store */
export function storeDir(): string {
  return join(process.cwd(), 'data', 'statory', STORE_DIR);
}

function readJson(path: string): unknown {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return null;
  }
}

const indexCache = new Map<string, StoreIndex | null>();

/** 나라 목록이 읽는 머리 파일 — 없거나 꼴이 틀리면 null(「자료 준비 중」). 같은 파일이면 한 번만 읽는다. */
export function loadStoreIndex(opts: { dir?: string } = {}): StoreIndex | null {
  const file = join(opts.dir ?? storeDir(), STORE_INDEX_FILE);
  if (!existsSync(file)) return null;
  const st = statSync(file);
  const key = `${file}|${st.mtimeMs}|${st.size}`;
  if (!indexCache.has(key)) {
    indexCache.clear();
    const o = obj(readJson(file));
    const meta = obj(o?.meta);
    const ok =
      o && meta && meta.contract === STORE_CONTRACT && Array.isArray(o.countries) && Array.isArray(o.indicators);
    indexCache.set(key, ok ? (o as unknown as StoreIndex) : null);
  }
  return indexCache.get(key) ?? null;
}

/** 나라 하나 — 제 파일만 읽는다. 없으면 null. */
export function loadStoreCountry(iso3: string, opts: { dir?: string } = {}): StoreCountry | null {
  if (!/^[A-Z]{3}$/.test(iso3)) return null;
  const file = join(opts.dir ?? storeDir(), 'countries', `${iso3}.json`);
  if (!existsSync(file)) return null;
  const o = obj(readJson(file));
  return o && o.iso3 === iso3 && Array.isArray(o.cells) ? (o as unknown as StoreCountry) : null;
}

// ── 화면 글(순수 · 시험이 en 한글 0 을 본다) ───────────────────

/** 분야 글 → 근거 쪽 유형(있을 때만 길을 낸다) */
const FIELD_TYPE: Record<string, TileType> = {
  알코올: 'alcohol', alcohol: 'alcohol',
  도박: 'gambling', gambling: 'gambling',
  마약: 'drug', 마약류: 'drug', drug: 'drug', drugs: 'drug',
  스마트폰: 'smartphone', smartphone: 'smartphone',
  게임: 'game', game: 'game', gaming: 'game',
  담배: 'tobacco', tobacco: 'tobacco',
};
export const fieldType = (field: string): TileType | null => FIELD_TYPE[field.trim().toLowerCase()] ?? null;

const FIELD_EN: Record<string, string> = {
  알코올: 'Alcohol',
  도박: 'Gambling',
  마약: 'Drugs',
  마약류: 'Drugs',
  스마트폰: 'Smartphone',
  게임: 'Gaming',
  담배: 'Tobacco',
  디지털: 'Digital',
};

/**
 * 파일이 부호로 주는 분야 다섯 · 겹 넷의 화면 이름(12-26 판: fields = alcohol · tobacco · drugs · gambling · gaming,
 * layers = supply · use · harm · policy). 분야와 겹의 부호가 겹치지 않아 한 표에 둔다. 표에 없는 부호는 부호 그대로.
 */
export const CODE_LABELS: Record<string, { ko: string; en: string }> = {
  alcohol: { ko: '알코올', en: 'Alcohol' },
  tobacco: { ko: '담배', en: 'Tobacco' },
  drugs: { ko: '마약류', en: 'Drugs' },
  gambling: { ko: '도박', en: 'Gambling' },
  gaming: { ko: '게임', en: 'Gaming' },
  supply: { ko: '공급', en: 'Supply' },
  use: { ko: '사용', en: 'Use' },
  harm: { ko: '피해', en: 'Harm' },
  policy: { ko: '정책', en: 'Policy' },
};

/**
 * 분야 · 겹 이름. ko: 파일의 한국어 이름 → 부호 표 → code. en: 파일의 영어 이름 → 부호 표 → 아는 분야 이름 → 한글 없는 code → null
 * (null 이면 부른 쪽이 차례 번호로 「Field 3」처럼 적는다 — 한국어를 내보내지 않는다).
 */
export function labelOf(labels: StoreLabel[], code: string, locale: string): string | null {
  const l = labels.find((x) => x.code === code);
  const known = CODE_LABELS[code.toLowerCase()];
  if (locale === 'ko') return l?.name_ko ?? known?.ko ?? code;
  return l?.name_en ?? known?.en ?? FIELD_EN[code] ?? FIELD_EN[l?.name_ko ?? ''] ?? enSafe(code);
}

export interface CellView {
  /** 화면에 줄로 싣는 지표 */
  rows: StoreIndicator[];
  /** en: 한국어 이름만 있어 줄로 싣지 않은 지표 수(수로만 적는다) · ko: 0 */
  koreanOnly: number;
}

/** en 은 name_en 이 있는 지표만 줄로 · 나머지는 수로만 (■3-5) */
export function cellView(cell: StoreCell, locale: string): CellView {
  if (locale === 'ko') return { rows: cell.indicators, koreanOnly: 0 };
  const rows = cell.indicators.filter((i) => i.name_en !== null);
  return { rows, koreanOnly: cell.indicators.length - rows.length };
}

export const indicatorName = (i: { name: string; name_en: string | null }, locale: string) =>
  middleDots(locale === 'ko' ? readableIndicatorKo(i.name, i.name_en) : readableIndicatorEn(i.name_en ?? ''));

/**
 * 값 글 — 파일의 값 글(value_text) → 수. 값이 없으면 null(부른 쪽이 「공식 수 없음」).
 * en 에서 값 글에 한글이 있으면 수로, 수도 없으면 null 이 아니라 'korean'(부른 쪽이 꼬리표).
 */
export function valueText(i: StoreIndicator, locale: string): string | 'korean' | null {
  const fmt = (n: number) => n.toLocaleString(locale, { maximumFractionDigits: 4 });
  if (locale === 'ko') return i.value_text ?? (i.value !== null ? fmt(i.value) : null);
  if (i.value_text && !HANGUL.test(i.value_text)) return i.value_text;
  if (i.value !== null) return fmt(i.value);
  // 법적 지위의 다섯 갈래는 영어 이름이 있다(SOC-ADDICT-4 ■8)
  if (i.value_text && Object.hasOwn(STATUS_EN, i.value_text)) return STATUS_EN[i.value_text];
  return i.value_text ? 'korean' : null;
}

// ── 근거 카드에서 센 나라별 수(곳간 파일이 없을 때도 쓴다) ──────

export type CardCounts = Partial<Record<TileType, number>>;

/** 카드의 두 글자 나라 부호를 세 글자로 바꿔 나라 · 유형마다 센다. 나라 미상 · 모르는 부호 · 「기타」 유형은 뺀다. */
export function cardCountsByCountry(cards: EvidenceCard[]): Map<string, CardCounts> {
  const out = new Map<string, CardCounts>();
  for (const c of cards) {
    const iso3 = toIso3(c.country);
    const type = CARD_TYPES[c.type];
    if (!iso3 || type === 'other') continue;
    const row = out.get(iso3) ?? {};
    row[type] = (row[type] ?? 0) + 1;
    out.set(iso3, row);
  }
  return out;
}

export const cardTotal = (c: CardCounts) => TILE_TYPES.reduce((s, t) => s + (c[t] ?? 0), 0);

/** 곳간의 card_counts(열쇠 = 분야 글) → 유형별 수. 유형으로 읽히지 않는 열쇠는 other 에 모은다. */
export function storeCardCounts(counts: Record<string, number>): { byType: CardCounts; other: number } {
  const byType: CardCounts = {};
  let other = 0;
  for (const [k, n] of Object.entries(counts)) {
    if (/^(total|all|합계|전체)$/i.test(k.trim())) continue; // 합계 열쇠는 두 번 세지 않는다
    const t = fieldType(k);
    if (t) byType[t] = (byType[t] ?? 0) + n;
    else other += n;
  }
  return { byType, other };
}
