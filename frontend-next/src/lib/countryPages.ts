/**
 * 나라 쪽 두 곳(/countries · /countries/<ISO3>)의 자료 꼴 (SOC-ADDICT-1 ■3 · ■4).
 *
 * 두 상태:
 *   store     나라별 자료 파일(addict_store_export_v1)이 실려 있다 — 나라 · 분야 · 지표는 그 파일 그대로 · 연구 카드 수는 이 사이트의 카드에서 센다.
 *   preparing 아직 없다(「자료 준비 중」) — 이 사이트의 근거 카드에서 나라 부호로 센 수만 보인다.
 * 순수 함수(파일을 읽지 않는다) — 읽은 것을 받아 화면 꼴로 바꾼다. 시험이 en 글의 한글 0 을 본다.
 */
import { readableIndicatorEn } from './indicatorNameEn.ts';
import { readableIndicatorKo } from './drugNameKo.ts';
import {
  STATUS_EN,
  STATUS_KEY,
  STATUS_VALUES,
  STORE_VALUES_PATH,
  cardCountsByCountry,
  cardTotal,
  enSafe,
  labelOf,
  type CardCounts,
  type StoreIndex,
  type StoreLabel,
} from './addictStore.ts';
import { fieldToken } from './countryFocus.ts';
import { CONTINENTS, WORLD_ISO3, continentOf, toIso2, type ContinentCode } from './countryCodes.ts';
import { UNIT_EN } from './enLabels.ts';
import { statusGap } from './legalStatusNote.ts';
import { TILE_TYPES, type EvidenceCard, type TileType } from './statoryEvidence.ts';
import { middleDots } from './storeText.ts';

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
  /** 이 사이트의 연구 카드에서 나라 부호로 센 수(두 상태 모두 · SOC-ADDICT-2 ■5) */
  cards: CardCounts;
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
  const siteCards = cardCountsByCountry(cards ?? []);
  if (index) {
    const rows = index.countries.map((c) => {
      const byType = siteCards.get(c.iso3) ?? {};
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
        cardsTotal: cardTotal(byType),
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
  for (const [iso3, counts] of siteCards) {
    if (iso3 === WORLD_ISO3) continue;
    rows.push({
      iso3,
      name: countryNameOf({ iso3 }, locale),
      continent: continentOf(iso3) ?? 'XX',
      fields: [],
      cards: counts,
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
  '미국 달러(1인당)': 'US$ per person',
  '건(인구 100명당)': 'subscriptions per 100 people',
  '백만 칠레 페소': 'million Chilean pesos',
  '억 위안': '100 million yuan',
  '십억 체코 코루나': 'billion Czech koruna',
  '백만 유로': 'million euros',
  '십억 유로': 'billion euros',
  '백만 노르웨이 크로네': 'million Norwegian kroner',
  '백만 뉴질랜드 달러': 'million New Zealand dollars',
  '천 발보아': 'thousand balboas',
  '십억 스웨덴 크로나': 'billion Swedish kronor',
  '십억 미국 달러': 'billion US dollars',
  '십억 캐나다 달러': 'billion Canadian dollars',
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

/** 분야 하나에 자료가 있는 나라 수(대문 한 줄 · 지구본의 분야 고르기) */
export interface FieldCoverage {
  code: string;
  label: string;
  /** 그 분야에 값이 있는 지표가 하나라도 있는 나라 수 */
  countries: number;
  /** 나라가 적어 「채워 가는 중」이라고 적는 분야인가 */
  filling: boolean;
}

/** 「채워 가는 중」의 선 — 자료가 있는 나라가 전체 나라의 이 몫보다 적으면 */
export const FILLING_SHARE = 0.25;

/** 파일에서 센다 — 나라 수와 분야마다 자료가 있는 나라 수(머리의 분야 차례) */
export function fieldCoverage(
  index: StoreIndex,
  locale: string,
  fieldN: (n: number) => string,
): { total: number; fields: FieldCoverage[] } {
  const total = index.countries.length;
  const fields = index.meta.fields.map((f) => {
    const countries = index.countries.filter((c) => (c.fields[f.code]?.[0] ?? 0) > 0).length;
    return {
      code: f.code,
      label: labelText(index.meta.fields, f.code, locale, fieldN),
      countries,
      filling: countries < total * FILLING_SHARE,
    };
  });
  return { total, fields };
}

/**
 * 지구본이 칠하는 한 벌 — values 가 있으면 바로, url 이면 고를 때 받는다.
 * bucket: all = 그 분야의 자료가 있는 나라 모두(지표 수로 짙기) · many = 두 나라 넘게 가진 지표 · single = 한 나라만 가진 지표
 */
/**
 * 갈래 글의 색 (SOC-ADDICT-3 ■3). 넷은 dataviz validate_palette(light · 바탕 #eef2f4 · 모든 쌍) PASS —
 * 색각 ΔE 8.5 · 정상 16.5. 바탕 대비는 초록 2.5 · 주황 2.84 로 3:1 아래(WARN)여서 범례 글과 누르면 뜨는 글이 같이 간다.
 * 「규정 없음」은 갈래가 아니라 「정한 것이 없다」는 뜻이라 채도 없는 회색으로 둔다(값 없음의 빗금과는 무늬로 갈린다).
 */
export const STATUS_COLORS: Record<string, string> = {
  허용: '#1baf7a',
  면허제: '#2a78d6',
  '국영 독점': '#c44a8a',
  금지: '#eb6834',
  '규정 없음': '#8a8f96',
};

export interface GlobeCategory {
  /** 값 파일에 든 갈래 표 */
  value: string;
  /** 화면 글 */
  label: string;
  color: string;
}

export interface GlobeDataset {
  key: string;
  /** 분야 표(나라 페이지로 이어 줄 때 주소에 싣는다 — countryFocus.fieldToken) · 연구 카드 벌은 없다 */
  field?: string;
  /** 지표 번호(나라 페이지에서 그 줄을 표시한다) */
  ind?: number;
  /** 값이 갈래 글인 벌 — 갈래마다 다른 색 */
  categories?: GlobeCategory[];
  group: string;
  bucket: 'all' | 'many' | 'single';
  /** 고르는 칸의 글(이름 + 나라 수 또는 나라 이름) */
  label: string;
  /** 범례 머리 글 */
  title: string;
  unit: string;
  /** 나라 이름 옆에 값을 적는 틀(「지표 {v}개」) — 없으면 「값 단위」 */
  valueLabel?: string;
  note: string;
  /** 수 · 또는 [수, 해 글] */
  values?: Record<string, number | [number, string]>;
  /** 값은 없고 까닭만 있는 나라(ISO3) — 「값 없음」 무늬로 두고 글로 알린다 */
  notes?: Record<string, { label: string; text: string; year: number | null }>;
  url?: string;
}

export interface GlobeText {
  cardsGroup: string;
  cardsUnit: string;
  /** 연구 카드 수의 풀이 */
  cardsNote: string;
  typeLabel: (t: TileType) => string;
  /** 지표 값으로 칠할 때의 풀이(영역 이름을 받는다) */
  latestNote: (layer: string) => string;
  /** 갈래 글로 칠할 때의 풀이 */
  categoryNote: string;
  /** 「자료가 있는 나라 모두 (n개 나라)」 */
  allLabel: (n: number) => string;
  /** 범례 머리 — 「알코올 · 자료가 있는 나라」 */
  allTitle: (field: string) => string;
  allUnit: string;
  /** 「지표 {v}개」 */
  allValue: string;
  /** 「{v}장」 */
  cardsValue: string;
  allNote: string;
  /** 「이름 (n개 나라)」 */
  manyLabel: (name: string, n: number) => string;
  /** 「이름 (나라 이름)」 */
  singleLabel: (name: string, country: string) => string;
  fieldN: (n: number) => string;
  layerN: (n: number) => string;
}

/**
 * 지구본의 분야 · 지표 목록 (SOC-ADDICT-2 ■4).
 *  분야마다: ① 자료가 있는 나라 모두(값 = 그 나라에서 값이 있는 지표 수) ② 지표 — 나라가 많은 것부터 ③ 한 나라만 가진 지표.
 *  en 은 영어 이름이 있는 지표만(빠진 수는 koreanOnly). 끝에 연구 카드 수(이 사이트의 카드에서 센 수 · 유형마다).
 *  자료 파일이 없으면 연구 카드 수뿐.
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
    const nameOf = new Map(model.rows.map((r) => [r.iso3, r.name]));
    const layerPos = (code: string) => {
      const i = index.meta.layers.findIndex((x) => x.code === code);
      return i < 0 ? index.meta.layers.length : i;
    };
    for (const [fi, f] of index.meta.fields.entries()) {
      const group = labelText(index.meta.fields, f.code, locale, text.fieldN);
      const all: Record<string, number | [number, string]> = {};
      for (const c of index.countries) {
        const n = c.fields[f.code]?.[0] ?? 0;
        // 지표 수 옆에 그 값들의 해를 적는다(하나면 그 해 · 여럿이면 가장 이른 해–가장 늦은 해)
        const y = c.years?.[f.code];
        if (n > 0) all[c.iso3] = y ? [n, y[0] === y[1] ? String(y[0]) : `${y[0]}–${y[1]}`] : n;
      }
      const allN = Object.keys(all).length;
      if (allN === 0) continue;
      datasets.push({
        // 열쇠는 분야의 차례 번호(분야 부호가 한글이어도 열쇠에 한글이 들지 않게)
        key: `f${fi}`,
        field: fieldToken(f.code, fi),
        group,
        bucket: 'all',
        label: text.allLabel(allN),
        title: text.allTitle(group),
        unit: text.allUnit,
        valueLabel: text.allValue,
        note: text.allNote,
        values: all,
      });
      // 나라가 많은 지표가 위 · 같으면 영역 차례 · 파일에 나온 차례
      const own = index.indicators
        .filter((i) => i.field === f.code && i.countries > 0)
        .sort((a, b) => b.countries - a.countries || layerPos(a.layer) - layerPos(b.layer) || a.id - b.id);
      for (const ind of own) {
        const raw = locale === 'ko' ? readableIndicatorKo(ind.name, ind.name_en, true) : ind.name_en && readableIndicatorEn(ind.name_en, true);
        if (!raw) {
          koreanOnly += 1;
          continue;
        }
        const name = middleDots(raw);
        const notes: NonNullable<GlobeDataset['notes']> = {};
        for (const [iso3, g] of Object.entries(ind.gaps ?? {})) {
          const gap = statusGap(iso3, ind.code, g.population, locale);
          if (gap) notes[iso3] = { ...gap, year: g.year };
        }
        const single = ind.countries === 1;
        datasets.push({
          key: `s${ind.id}`,
          field: fieldToken(f.code, fi),
          ind: ind.id,
          ...(ind.category
            ? {
                categories: STATUS_VALUES.map((value) => ({
                  value: STATUS_KEY[value],
                  label: locale === 'ko' ? value : STATUS_EN[value],
                  color: STATUS_COLORS[value],
                })),
              }
            : {}),
          ...(Object.keys(notes).length ? { notes } : {}),
          group,
          bucket: single ? 'single' : 'many',
          label: single
            ? text.singleLabel(name, (ind.only && nameOf.get(ind.only)) || ind.only || '')
            : text.manyLabel(name, ind.countries),
          title: `${group} · ${name}`,
          unit: unitText(ind.unit, locale),
          note: ind.category
            ? text.categoryNote
            : text.latestNote(labelText(index.meta.layers, ind.layer, locale, text.layerN)),
          url: `${STORE_VALUES_PATH}/${ind.id}.json`,
        });
      }
    }
  }
  for (const type of TILE_TYPES) {
    const values: Record<string, number> = {};
    for (const r of model.rows) {
      const n = r.cards[type] ?? 0;
      if (n > 0) values[r.iso3] = n;
    }
    const n = Object.keys(values).length;
    if (n === 0) continue;
    const name = text.typeLabel(type);
    datasets.push({
      key: `c-${type}`,
      group: text.cardsGroup,
      bucket: n === 1 ? 'single' : 'many',
      label: n === 1 ? text.singleLabel(name, model.rows.find((r) => values[r.iso3])?.name ?? '') : text.manyLabel(name, n),
      title: `${text.cardsGroup} · ${name}`,
      unit: text.cardsUnit,
      valueLabel: text.cardsValue,
      note: text.cardsNote,
      values,
    });
  }
  return { datasets, koreanOnly };
}
