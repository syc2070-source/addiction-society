import { middleDots } from './storeText.ts';

/**
 * 「약물 문제로 치료받은 사람 — 주 사용 약물별」에 어느 약물인지를 붙인다 (SOC-ADDICT-9 ■3).
 * 자료의 한국어 이름은 모두 같고 약물은 영어 이름의 「DrugGroup: 묶음 | Drug: 적힌 것」에만 있다.
 * 자료 파일은 고치지 않는다(보일 때만). 표에 없는 글이면 붙이지 않는다 — 그런 줄은 시험이 목록으로 알린다.
 */
const DRUG_KO: Record<string, string> = {
  'Any drug': '모든 약물',
  'Cannabis-type drugs': '대마류',
  'Cocaine-type drugs': '코카인류',
  'Amphetamine-type stimulants': '암페타민류 각성제',
  '“Ecstasy”-type substances': '엑스터시류',
  Hallucinogens: '환각제',
  'New psychoactive substances': '신종 향정신성 물질',
  'Opioids, including opiates and synthetic opioids': '오피오이드류(아편류 · 합성 오피오이드 포함)',
  'Non-medical use of pharmaceutical sedatives and tranquillizers': '진정제 · 안정제(의료 목적 밖 사용)',
  'Solvents and inhalants': '용매 · 흡입제',
  'Other drugs / psychoactive substances / pharmaceutical products not listed above': '그 밖의 약물',
  'No primary drug': '주 사용 약물 없음',
  'sedatives and tranquillizers': '진정제 · 안정제',
  'other stimulants (amphetamine, metamphetamine, MDMA and related (Ecstasy), synthetic cathinones)':
    '그 밖의 각성제(암페타민 · 메스암페타민 · 엑스터시 · 합성 카티논)',
  pregabalin: '프레가발린',
  Stimulants: '각성제',
  Alcohol: '알코올',
  'Polydrug use disorders': '여러 약물 함께 사용',
  Amphetamine: '암페타민',
  'Amphetamines (amphetamine/methamphetamine)': '암페타민 · 메스암페타민',
  Methamphetamine: '메스암페타민',
  'Stimulants other than cocaine': '코카인이 아닌 각성제',
  'Cannabis herb (marijuana)': '대마초',
  'Cannabis resin (hashish)': '대마 수지(해시시)',
  'Cocaine hydrochloride': '염산 코카인',
  '“Crack” cocaine, freebase cocaine': '크랙 코카인',
  LSD: 'LSD',
  'Other hallucinogens': '그 밖의 환각제',
  'Other stimulants and hallucinogens': '그 밖의 각성제와 환각제',
  Ketamine: '케타민',
  'Other new psychoactive substances': '그 밖의 신종 물질',
  'Synthetic cannabinoid receptor agonists ("spice")': '합성 대마',
  Benzodiazepines: '벤조디아제핀',
  'Other sedatives and tranquillizers': '그 밖의 진정제 · 안정제',
  Heroin: '헤로인',
  Opiates: '아편류',
  Opium: '아편',
  'Other opioids': '그 밖의 오피오이드',
  Tramadol: '트라마돌',
  Carisoprodol: '카리소프로돌',
  Kush: '쿠시',
  'Multiple substances and other psychoactive substances': '여러 물질과 그 밖의 향정신성 물질',
  'Poly drug use': '여러 약물 함께 사용',
  'Sin dato': '기록 없음',
  MDMA: 'MDMA',
};

const ko = (s: string): string | undefined => {
  if (Object.hasOwn(DRUG_KO, s)) return DRUG_KO[s];
  // 출처가 괄호로 덧붙인 별명이 다르게 적혀도 같은 물질이다
  if (/^Synthetic cannabinoid receptor agonists\b/.test(s)) return '합성 대마';
  return undefined;
};

const TREATED = /^약물 문제로 치료받은 사람\s*[—–-]\s*주 사용 약물별$/;

/** 이 이름이 약물을 가려 적어야 하는 줄인가 */
export const isTreatedByDrug = (name: string): boolean => TREATED.test(name.trim());

/**
 * 한국어 지표 이름. acrossCountries — 여러 나라를 한 이름으로 부르는 자리(지구본 · 지표 목록)에서는 묶음만,
 * 한 나라의 줄에서는 그 나라가 더 좁게 적었으면 함께 적는다(영어 이름과 같은 규칙).
 */
export function readableIndicatorKo(name: string, nameEn: string | null, acrossCountries = false): string {
  if (!isTreatedByDrug(name)) return name;
  const drug = treatedDrugKo(nameEn, acrossCountries);
  return drug ? `약물 문제로 치료받은 사람 — 주 사용 약물: ${drug}` : name;
}

/** 약물 이름(한국어). 못 읽으면 null */
export function treatedDrugKo(nameEn: string | null, acrossCountries = false): string | null {
  const m = /DrugGroup:\s*(.+?)\s*\|\s*Drug:\s*(.+?)\s*$/.exec(nameEn ?? '');
  const group = m && ko(m[1]);
  const own = m && ko(m[2]);
  if (!m || !group || (!own && !acrossCountries)) return null;
  const narrower =
    acrossCountries || m[1] === m[2] ? '' : m[2] === 'Sin dato' ? ' (약물 기록 없음)' : ` (적힌 것: ${own})`;
  return middleDots(`${group}${narrower}`);
}
