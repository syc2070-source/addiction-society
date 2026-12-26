import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getTranslations } from 'next-intl/server';
import { loadStoreIndex } from '@/lib/addictStore';
import { countriesModel, fieldCoverage, globeDatasets } from '@/lib/countryPages';
import { loadStatoryExport } from '@/lib/statoryEvidence';
import type { GlobeLabels } from './CountriesGlobe';

/**
 * 지구본에 넘길 것 한 벌 (SOC-ADDICT-2 ■3 · ■4) — 대문과 /countries 가 같은 것을 쓴다(서버 · 빌드 때 정적 · API 0).
 * 나라 수와 분야별 나라 수는 실린 자료 파일에서 센다(글에 박지 않는다).
 */

export const GLOBE_SHAPES_URL = '/globe/ne110m-countries.json';
export const GLOBE_POINTS_URL = '/globe/small-countries.json';

/** 점으로 그리는 작은 나라(ISO3) — public/globe/small-countries.json */
function smallCountries(): string[] {
  const file = join(process.cwd(), 'public', 'globe', 'small-countries.json');
  if (!existsSync(file)) return [];
  try {
    const body = JSON.parse(readFileSync(file, 'utf8')) as { points?: Array<{ iso3?: string }> };
    return (body.points ?? []).map((p) => p.iso3 ?? '').filter(Boolean);
  } catch {
    return [];
  }
}

export async function globeModel(locale: string) {
  const t = await getTranslations({ locale, namespace: 'countries' });
  const tt = await getTranslations({ locale, namespace: 'addictionType' });
  const index = loadStoreIndex();
  const cards = loadStatoryExport();
  const model = countriesModel(index, cards?.data.cards ?? null, locale);
  const fieldN = (n: number) => t('fieldN', { n });
  const layerN = (n: number) => t('layerN', { n });
  const { datasets, koreanOnly } = globeDatasets(model, index, locale, {
    cardsGroup: t('cardsGroup'),
    cardsUnit: t('cardsUnit'),
    cardsNote: t('cardsNote'),
    typeLabel: (type) => tt(type),
    latestNote: (area) => t('latestNote', { area }),
    categoryNote: t('categoryNote'),
    allLabel: (n) => t('allLabel', { n }),
    allTitle: (field) => t('allTitle', { field }),
    allUnit: t('allUnit'),
    allValue: t('allValue', { v: '{v}' }),
    cardsValue: t('cardsValue', { v: '{v}' }),
    allNote: t('allNote'),
    manyLabel: (name, n) => t('manyLabel', { name, n }),
    singleLabel: (name, country) => t('singleLabel', { name, country }),
    fieldN,
    layerN,
  });
  const labels: GlobeLabels = {
    aria: t('globeAria'),
    noData: t('noData'),
    field: t('globeField'),
    indicator: t('globeIndicator'),
    none: t('globeNone'),
    many: t('globeMany'),
    single: t('globeSingle'),
    partial: t('partial'),
    partialNote: t('partialNote'),
    open: t('openCountry'),
    loading: t('globeLoading'),
    failed: t('globeFailed'),
    valuesFailed: t('valuesFailed'),
  };
  const linkable = model.rows.map((r) => r.iso3);
  const linkSet = new Set(linkable);
  return {
    index,
    model,
    datasets,
    koreanOnly,
    labels,
    linkable,
    /** 점으로 그린 작은 나라 가운데 나라 페이지가 있는 것의 수 */
    dots: smallCountries().filter((c) => linkSet.has(c)).length,
    coverage: index ? fieldCoverage(index, locale, fieldN) : null,
    fieldN,
    layerN,
  };
}
