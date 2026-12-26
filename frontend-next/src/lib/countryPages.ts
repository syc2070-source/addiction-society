/**
 * 나라 쪽 두 곳(/countries · /countries/<ISO3>)의 자료 꼴 (SOC-ADDICT-1 ■3 · ■4).
 *
 * 두 상태:
 *   store     곳간 내보내기(addict_store_export_v1)가 실려 있다 — 나라 · 분야 · 지표는 그 파일 그대로.
 *   preparing 아직 없다(「자료 준비 중」) — 이 사이트의 근거 카드에서 나라 부호로 센 수만 보인다.
 * 순수 함수(파일을 읽지 않는다) — 읽은 것을 받아 화면 꼴로 바꾼다. 시험이 en 글의 한글 0 을 본다.
 */
import {
  STORE_VALUES_PATH,
  cardCountsByCountry,
  cardTotal,
  enSafe,
  labelOf,
  storeCardCounts,
  type CardCounts,
  type StoreIndex,
  type StoreLabel,
} from './addictStore.ts';
import { CONTINENTS, WORLD_ISO3, continentOf, toIso2, type ContinentCode } from './countryCodes.ts';
import { UNIT_EN } from './enLabels.ts';
import { TILE_TYPES, type EvidenceCard, type TileType } from './statoryEvidence.ts';

/** 나라 이름 — 파일의 이름 → 브라우저 · 서버의 지역 이름(Intl) → 부호 */
export function countryNameOf(
  c: { iso3: string; name_ko?: string | null; name_en?: string | null },
  locale: string,
): string {
  const own = locale === 'ko' ? c.name_ko : enSafe(c.name_en);
  if (own) return own;
  const a2 = toIso2(c.iso3);
  if (a2) {
    try {
      const n = new Intl.DisplayNames([locale], { type: 'region' }).of(a2);
      if (n && n !== a2) return n;
    } catch {
      /* 이름을 모르면 부호 */
    }
  }
  return c.iso3;
}

export interface FieldCount {
  code: string;
  withValue: number;
  total: number;
}

export interface CountryRow {
  iso3: string;
  name: string;
  continent: ContinentCode;
  /** store: 분야마다 지표 줄 수(meta.fields 차례) · preparing: 빈 목록 */
  fields: FieldCount[];
  cards: CardCounts;
  /** 유형으로 읽히지 않는 분야의 카드 수(store 만) */
  cardsOther: number;
  cardsTotal: number;
}

export interface CountriesModel {
  mode: 'store' | 'preparing';
  exportedAt: string | null;
  fields: StoreLabel[];
  layers: StoreLabel[];
  rows: CountryRow[];
}

/** 나라 목록의 자료 — 곳간 머리 파일이 있으면 그것, 없으면 근거 카드에서 센 나라들 */
export function countriesModel(
  index: StoreIndex | null,
  cards: EvidenceCard[] | null,
  locale: string,
): CountriesModel {
  const sort = (rows: CountryRow[]) =>
    rows.sort((a, b) => a.name.localeCompare(b.name, locale) || a.iso3.localeCompare(b.iso3));
  if (index) {
    const rows = index.countries.map((c) => {
      const { byType, other } = storeCardCounts(c.card_counts);
      return {
        iso3: c.iso3,
        name: countryNameOf(c, locale),
        continent: c.continent,
        fields: index.meta.fields.map((f) => ({
          code: f.code,
          withValue: c.fields[f.code]?.[0] ?? 0,
          total: c.fields[f.code]?.[1] ?? 0,
        })),
        cards: byType,
        cardsOther: other,
        cardsTotal: cardTotal(byType) + other,
      };
    });
    return {
      mode: 'store',
      exportedAt: index.meta.exported_at,
      fields: index.meta.fields,
      layers: index.meta.layers,
      rows: sort(rows),
    };
  }
  const rows: CountryRow[] = [];
  for (const [iso3, counts] of cardCountsByCountry(cards ?? [])) {
    if (iso3 === WORLD_ISO3) continue;
    rows.push({
      iso3,
      name: countryNameOf({ iso3 }, locale),
      continent: continentOf(iso3) ?? 'XX',
      fields: [],
      cards: counts,
      cardsOther: 0,
      cardsTotal: cardTotal(counts),
    });
  }
  return { mode: 'preparing', exportedAt: null, fields: [], layers: [], rows: sort(rows) };
}

/** 대륙별 묶음(CONTINENTS 차례 · 빈 대륙은 뺀다) */
export function byContinent(rows: CountryRow[]): Array<{ continent: ContinentCode; rows: CountryRow[] }> {
  return CONTINENTS.map((continent) => ({
    continent,
    rows: rows.filter((r) => r.continent === continent),
  })).filter((g) => g.rows.length > 0);
}

/** 분야 · 겹 이름 — en 에서 이름을 모르면 차례 번호 글(fallback)로 */
export function labelText(
  labels: StoreLabel[],
  code: string,
  locale: string,
  fallback: (n: number) => string,
): string {
  const own = labelOf(labels, code, locale);
  if (own) return own;
  const i = labels.findIndex((x) => x.code === code);
  return fallback(i < 0 ? labels.length + 1 : i + 1);
}

/**
 * 곳간 파일의 단위 글(한국어) → en 화면 글. 12-26 판에 든 단위 27가지 가운데 한글이 든 것 모두.
 * 값이 아니라 단위 이름표만 옮긴다(값 · 지표 이름은 파일 그대로). 표에 없는 한글 단위는 en 에서 빈 글.
 * 「글」(값이 글인 줄)은 단위가 아니라 빈 글로 둔다.
 */
export const STORE_UNIT_EN: Record<string, string> = {
  '순알코올 L(15세 이상 1인당 · 한 해)': 'litres of pure alcohol per person aged 15+ per year',
  '% (인구 대비)': '% of population',
  '10만 명당 명': 'per 100,000 population',
  글: '',
  '등급(수)': 'grade (number)',
  '명(표의 value 칸 — 표에 단위 글이 없다)': 'persons (value column; the source table states no unit)',
  '백만 호주달러($ million)': 'A$ million',
  '헤알(R$)': 'Brazilian reais (R$)',
  '백만 유로(Millionen Euro)': 'million euros',
  '백만 파운드(£m)': '£ million',
  곳: 'sites',
  '나이(세) 또는 글': 'age in years, or text',
  億円: '100 million yen',
  개소: 'establishments',
  건: 'cases',
  '개/정': 'units or tablets',
  'mg/일/천명': 'mg per day per 1,000 population',
  '억 원': '100 million won',
  '百萬澳門元(백만 파타카)': 'million patacas (MOP)',
  '곳(unidades económicas)': 'establishments (unidades económicas)',
  '백만 멕시코 페소($M MX)': 'million Mexican pesos',
  '필리핀 페소': 'Philippine pesos',
  '십억 필리핀 페소(Php billion)': 'Php billion',
  '미국 달러': 'US dollars',
  '랜드(R)': 'South African rand (R)',
};

/** 한글 · 한자 · 가나가 없는 글인가(en 화면에 그대로 실을 수 있는 단위) */
const CJK = /[가-힣ㄱ-ㆎ\u3040-\u30ff\u3400-\u9fff]/;

/** 단위 — en: 곳간 단위 표 → 아는 단위 표 → 한글 · 한자 없는 단위 → 빈 글 */
export function unitText(unit: string | null, locale: string): string {
  // 「글」 = 값이 글인 줄이라는 표시(단위가 아님) — 두 말 모두 값 옆에 적지 않는다
  if (!unit || unit === '글') return '';
  if (locale === 'ko') return unit;
  return STORE_UNIT_EN[unit] ?? UNIT_EN[unit] ?? (CJK.test(unit) ? '' : (enSafe(unit) ?? ''));
}

/** 지구본이 칠하는 한 벌 — values 가 있으면 바로, url 이면 고를 때 받는다 */
export interface GlobeDataset {
  key: string;
  group: string;
  label: string;
  unit: string;
  note: string;
  values?: Record<string, number>;
  url?: string;
}

export interface GlobeText {
  cardsGroup: string;
  cardsUnit: string;
  /** 연구 카드 수의 풀이 — 곳간이 센 수인지(store) 이 사이트 카드에서 센 수인지(preparing)는 부른 쪽이 고른다 */
  cardsNote: string;
  typeLabel: (t: TileType) => string;
  latestNote: (layer: string) => string;
  fieldN: (n: number) => string;
  layerN: (n: number) => string;
}

/**
 * 지구본의 분야 · 지표 목록.
 *  store: 곳간 지표 가운데 수 값이 한 나라라도 있는 것(en 은 영어 이름이 있는 것만 — 빠진 수는 koreanOnly) + 연구 카드 수
 *  preparing: 연구 카드 수(유형마다)뿐
 */
export function globeDatasets(
  model: CountriesModel,
  index: StoreIndex | null,
  locale: string,
  text: GlobeText,
): { datasets: GlobeDataset[]; koreanOnly: number } {
  const datasets: GlobeDataset[] = [];
  let koreanOnly = 0;
  if (index) {
    // 머리의 분야 차례 → 겹 차례 → 파일에 나온 차례
    const pos = (labels: StoreLabel[], code: string) => {
      const i = labels.findIndex((x) => x.code === code);
      return i < 0 ? labels.length : i;
    };
    const ordered = [...index.indicators].sort(
      (a, b) =>
        pos(index.meta.fields, a.field) - pos(index.meta.fields, b.field) ||
        pos(index.meta.layers, a.layer) - pos(index.meta.layers, b.layer) ||
        a.id - b.id,
    );
    for (const ind of ordered) {
      if (ind.countries === 0) continue;
      const label = locale === 'ko' ? ind.name : ind.name_en;
      if (!label) {
        koreanOnly += 1;
        continue;
      }
      datasets.push({
        key: `s${ind.id}`,
        group: labelText(index.meta.fields, ind.field, locale, text.fieldN),
        label,
        unit: unitText(ind.unit, locale),
        note: text.latestNote(labelText(index.meta.layers, ind.layer, locale, text.layerN)),
        url: `${STORE_VALUES_PATH}/${ind.id}.json`,
      });
    }
  }
  for (const type of TILE_TYPES) {
    const values: Record<string, number> = {};
    for (const r of model.rows) {
      const n = r.cards[type] ?? 0;
      if (n > 0) values[r.iso3] = n;
    }
    if (Object.keys(values).length === 0) continue;
    datasets.push({
      key: `c-${type}`,
      group: text.cardsGroup,
      label: text.typeLabel(type),
      unit: text.cardsUnit,
      note: text.cardsNote,
      values,
    });
  }
  return { datasets, koreanOnly };
}
