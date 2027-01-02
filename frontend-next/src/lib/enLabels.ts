/**
 * 영어 화면의 단위·출처 이름 (SOC-R8 ■4).
 *
 * 지표 단위(indicators.unit)와 출처 짧은 이름(sources.org)은 한국어로 저장된 것이 있어
 * en 홈 「오늘의 숫자」에 「23,403 명 · Source 대검찰청」처럼 나왔다(10-17 실측).
 * DB 값은 그대로 두고(값 변경 0) en 에서만 여기 표로 바꿔 보인다.
 *  - 단위: 한국어 단위만 표에 둔다('%' · 'L' 은 그대로).
 *  - 출처: org 가 한글인 출처만 영어 공식 이름. 그 밖은 org(이미 영어 약칭).
 * 표에 없는 한글 값은 원래 값 그대로(지어내지 않음) — 시험이 seed 의 한글 org 를 모두 덮는지 본다.
 *
 * SOC-R9 ■1: 지표 정의·읽는 법·관측치 단서(enIndicators) · 정책 문서 · 회복 기관(romanize) ·
 * 연구실 요약까지. en 에서 표에 없는 한국어는 빈칸으로 둔다(한국어를 내보내지 않음) —
 * 단, 출처 짧은 이름은 위 규칙 그대로.
 *
 * 의존 없음(시험: node --test src/lib/enLabels.test.mts).
 */
import {
  CORRECTED_NOTE_EN,
  DEFINITION_EN,
  METHOD_NOTE_EN,
  OBSERVATION_NOTE_EN,
} from './enIndicators.ts';
import { BROADCAST_NAMES_EN } from './broadcastNamesEn.ts';
import { romanizeAddress } from './romanize.ts';
import { isCorrected, plainNoteKo } from './observationText.ts';
import type { ObservationRevision } from './api';

const HANGUL = /[가-힣ㄱ-ㆎ]/;

/** en: 한글이 없으면 그대로, 있으면 빈칸 */
function englishOnly(text: string | null | undefined): string {
  return text && !HANGUL.test(text) ? text : '';
}

export const UNIT_EN: Record<string, string> = {
  명: 'persons',
  '백만 명': 'million people',
};

/** 출처 id → 영어 공식 이름(org 가 한글인 출처만). */
export const ORG_EN: Record<string, string> = {
  mohw_addiction_center: 'Ministry of Health and Welfare',
  spo_drug_monthly: "Supreme Prosecutors' Office",
  drugfree_stats: 'Korean Association Against Drug Abuse',
  kcgp_youth: 'Korea Problem Gambling Agency',
  kcgp_rehab: 'Korea Problem Gambling Agency',
  ncmh_mhs: 'National Center for Mental Health',
  ngcc_gambling: 'National Gambling Control Commission',
};

export function unitLabel(
  unit: string | null | undefined,
  locale: string,
): string {
  if (!unit) return '';
  return locale === 'en' ? (UNIT_EN[unit] ?? unit) : unit;
}

/** en: 영어 이름 → org → orgKo · ko: orgKo → org. */
export function orgLabel(
  src: {
    id?: string | null;
    org?: string | null;
    orgKo?: string | null;
  },
  locale: string,
): string {
  if (locale === 'en') {
    return (src.id ? ORG_EN[src.id] : undefined) ?? src.org ?? src.orgKo ?? '';
  }
  return src.orgKo || src.org || '';
}

// ── SOC-R9 ■1 지표 ────────────────────────────────────────────

type IndicatorText = {
  code: string;
  definitionKo?: string | null;
  methodNote?: string | null;
};

/** 지표 정의 — en: 영어 표 → (한글 없는 원문) → 빈칸 */
export function definitionLabel(ind: IndicatorText, locale: string): string {
  if (locale !== 'en') return ind.definitionKo ?? '';
  return DEFINITION_EN[ind.code] ?? englishOnly(ind.definitionKo);
}

/** 이 지표 읽는 법(methodNote) */
export function methodNoteLabel(ind: IndicatorText, locale: string): string {
  if (locale !== 'en') return plainNoteKo(ind.methodNote ?? '');
  return METHOD_NOTE_EN[ind.code] ?? englishOnly(ind.methodNote);
}

/** 관측치 단서 — 지표 code · 기간으로 찾는다 */
export function observationNoteLabel(
  code: string,
  obs: { period: string; note?: string | null; revisions?: ObservationRevision[] | null },
  locale: string,
): string {
  if (locale !== 'en') return plainNoteKo(obs.note ?? '');
  if (!obs.note) return '';
  // 고친 값의 단서는 새 글이라, 영어 표가 그 새 글에 맞춰진 것으로 적혀 있고 지금 글이 그것일 때만 표를 쓴다
  const fixed = CORRECTED_NOTE_EN[code]?.[obs.period];
  if (fixed ? !obs.note.startsWith(fixed) : isCorrected(obs)) return englishOnly(obs.note);
  return OBSERVATION_NOTE_EN[code]?.[obs.period] ?? englishOnly(obs.note);
}

// ── 정책 문서 ────────────────────────────────────────────────

/** documents.seed SCOPE_COUNTRY 의 한국어 값 → 영어 */
export const COUNTRY_EN: Record<string, string> = {
  대한민국: 'Republic of Korea',
  국제: 'International',
  '지역(EU 등)': 'Regional (EU etc.)',
};

/** documents.data.json 법률 6 — 법제처 영문 법령 이름 */
export const LAW_TITLE_EN: Record<string, string> = {
  '정신건강증진 및 정신질환자 복지서비스 지원에 관한 법률':
    'Act on the Improvement of Mental Health and the Support for Welfare Services for Mental Patients',
  사행산업통합감독위원회법: 'National Gambling Control Commission Act',
  '마약류 관리에 관한 법률': 'Act on the Control of Narcotics, etc.',
  '지능정보화 기본법': 'Framework Act on Intelligent Informatization',
  '게임산업진흥에 관한 법률': 'Game Industry Promotion Act',
  '청소년 보호법': 'Juvenile Protection Act',
};

export function countryLabel(
  country: string | null | undefined,
  locale: string,
): string {
  if (!country) return '';
  if (locale !== 'en') return country;
  return COUNTRY_EN[country] ?? englishOnly(country);
}

/**
 * 문서 제목. 출처 대표 문서는 seed 가 summary 에 출처 영어 제목(titleEn)을 넣는다.
 * en: 법률 영문 이름 → (출처 문서면 summary) → 한글 없는 제목 → 빈칸.
 */
export function documentTitleLabel(
  d: { title: string; summary?: string | null; sourceId?: string | null },
  locale: string,
): string {
  if (locale !== 'en') return d.title;
  if (LAW_TITLE_EN[d.title]) return LAW_TITLE_EN[d.title];
  if (d.sourceId && d.summary && !HANGUL.test(d.summary)) return d.summary;
  return englishOnly(d.title);
}

// ── 회복 기관 ────────────────────────────────────────────────

export const CITY_EN: Record<string, string> = {
  서울: 'Seoul',
  부산: 'Busan',
  대구: 'Daegu',
  인천: 'Incheon',
  광주: 'Gwangju',
  대전: 'Daejeon',
  울산: 'Ulsan',
  세종: 'Sejong',
  경기: 'Gyeonggi',
  경기남부: 'Gyeonggi South',
  경기북부: 'Gyeonggi North',
  강원: 'Gangwon',
  충북: 'Chungbuk',
  충남: 'Chungnam',
  전북: 'Jeonbuk',
  전남: 'Jeonnam',
  경북: 'Gyeongbuk',
  경남: 'Gyeongnam',
  제주: 'Jeju',
};

/** recovery-directory 의 설명 2 종 */
export const RECOVERY_DESC_EN: Record<string, string> = {
  '알코올 등 4대 중독 문제의 통합 상담·재활 지원 (보건복지부 지정 중독관리통합지원센터)':
    'Integrated counseling and rehabilitation for the four major addictions, including alcohol (Addiction Management Center designated by the Ministry of Health and Welfare)',
  '인터넷·스마트폰 과의존 예방 및 상담 (한국지능정보사회진흥원 스마트쉼센터)':
    'Prevention and counseling for internet and smartphone overdependence (Smart Shim Center, National Information Society Agency)',
  '도박문제 예방과 상담, 치유와 재활 지원 (한국도박문제예방치유원 지역센터)':
    'Prevention, counseling, treatment and rehabilitation support for gambling problems (regional center of the Korea Problem Gambling Agency)',
  '마약류 중독 상담과 재활 지원 (한국마약퇴치운동본부)':
    'Counseling and rehabilitation support for drug addiction (Korean Association Against Drug Abuse)',
  '마약류 중독자 치료보호기관 (정부 지정)': 'Government-designated treatment institution for drug addiction',
  '마약류 중독자 치료보호기관 (정부 지정, 권역 치료보호기관)':
    'Government-designated treatment institution for drug addiction (regional lead institution)',
  '보건복지부 지정 알코올 전문병원 (2027~2029년)':
    'Specialty hospital for alcohol disorders, designated by the Ministry of Health and Welfare (2027–2029)',
  '보건복지부 지정 알코올 전문병원 (2026~2028년)':
    'Specialty hospital for alcohol disorders, designated by the Ministry of Health and Welfare (2026–2028)',
  '게임 과몰입 상담과 치료 (게임문화재단 게임과몰입힐링센터)':
    'Counseling and treatment for game overuse (Game Culture Foundation)',
  '도박문제 상담전화. 국번 없이 무료, 연중무휴 09:00~22:00':
    'Gambling problems. Free within Korea, every day 09:00–22:00',
  '마약류 상담전화. 연중무휴 24시간': 'Drug problems. 24 hours, every day',
  '정신건강 위기 상담전화. 24시간': 'Mental health crisis. 24 hours',
  '스마트폰 과의존 대표 상담전화': 'Smartphone overdependence',
  '자살예방 상담전화': 'Suicide prevention',
  '단도박모임과 가족모임을 안내하는 공공기관 화면': 'Public agency page listing meetings for gamblers and families',
  '마약류 자조모임을 안내하는 공공기관 화면': 'Public agency page on self-help groups for drug recovery',
  '알코올 자조모임을 안내하는 공공기관 화면': 'Public hospital page on self-help meetings for alcohol',
};

/** 기관 종류 — 이름 끝(긴 것부터) */
const CENTER_KIND_EN: [string, string][] = [
  ['도박문제예방치유센터', 'Problem Gambling Prevention and Healing Center'],
  ['게임과몰입힐링센터', 'Game Overuse Healing Center'],
  ['광역중독관리통합지원센터', 'Metropolitan Addiction Management Center'],
  ['중독관리통합지원센터', 'Addiction Management Center'],
  ['스마트쉼센터', 'Smart Shim Center'],
];

/**
 * 기관 유형 뜻 (SOC-R10 ■2) — 73 곳의 type 은 모두 counseling 이라 이름 끝으로 가른다
 * (10-21 실측: 중독관리통합지원센터 57 · 광역 6 · 스마트쉼센터 10). 이름은 로마자 그대로 두고
 * en 에서만 이 뜻을 붙인다(「Shim」 같은 로마자만 남는 자리를 없앰).
 */
export const RECOVERY_KIND_EN: [string, string][] = [
  [
    '광역중독관리통합지원센터',
    'Metropolitan addiction center — coordinates the local centers of its province (Ministry of Health and Welfare)',
  ],
  [
    '중독관리통합지원센터',
    'Community addiction center — counseling and rehabilitation for alcohol, drugs, gambling and internet (Ministry of Health and Welfare)',
  ],
  [
    '스마트쉼센터',
    'Smart Rest Center ("shim" = rest) — internet and smartphone overdependence (National Information Society Agency)',
  ],
];

/** en: 기관 유형 뜻 · ko: 빈칸(이름에 이미 한국어 유형이 있음) */
export function recoveryKindLabel(name: string, locale: string): string {
  if (locale !== 'en') return '';
  return RECOVERY_KIND_EN.find(([ko]) => name.endsWith(ko))?.[1] ?? '';
}

export function cityLabel(city: string | null | undefined, locale: string) {
  if (!city) return '';
  if (locale !== 'en') return city;
  return CITY_EN[city] ?? romanizeAddress(city);
}

/** 「광주광산구」 → Gwangju Gwangsan-gu · 「경기남부」 → Gyeonggi South */
function regionPrefix(prefix: string): string {
  if (CITY_EN[prefix]) return CITY_EN[prefix];
  for (const metro of Object.keys(CITY_EN)) {
    if (metro.length === 2 && prefix.startsWith(metro) && prefix.length > 2) {
      return `${CITY_EN[metro]} ${romanizeAddress(prefix.slice(2))}`;
    }
  }
  return romanizeAddress(prefix);
}

/** 이름 규칙으로 옮길 수 없는 기관 — 공식 영어 이름이 있으면 그것으로 */
const RECOVERY_NAME_EN: Record<string, string> = {
  중앙센터: 'Central Center (Korea Problem Gambling Agency)',
  정선센터: 'Jeongseon Center (Korea Problem Gambling Agency)',
  '중앙 함께한걸음센터': 'Central Hamkke Han-georeum Center',
  '게임과몰입힐링센터 허브센터': 'Game Overuse Healing Center (hub)',
  국립정신건강센터: 'National Center for Mental Health',
  국립춘천병원: 'Chuncheon National Hospital',
  국립공주병원: 'Gongju National Hospital',
  국립나주병원: 'Naju National Hospital',
  국립부곡병원: 'Bugok National Hospital',
  충북대학교병원: 'Chungbuk National University Hospital',
  원광대학교병원: 'Wonkwang University Hospital',
  원주세브란스기독병원: 'Wonju Severance Christian Hospital',
  서울특별시립은평병원: 'Seoul Metropolitan Eunpyeong Hospital',
  인천광역시의료원: 'Incheon Medical Center',
  경기도의료원의정부병원: 'Gyeonggi Provincial Medical Center Uijeongbu Hospital',
  경기도립정신병원: 'Gyeonggi Provincial Psychiatric Hospital',
  부산시립정신병원: 'Busan Municipal Psychiatric Hospital',
  광주시립정신병원: 'Gwangju Municipal Psychiatric Hospital',
  용인정신병원: 'Yongin Psychiatric Hospital',
  '전북특별자치도 마음사랑병원': 'Maeumsarang Hospital (Jeonbuk)',
  천주의성요한병원: 'St. John of God Hospital',
  '의료법인 보람의료재단 보람병원': 'Boram Hospital',
  '한국도박문제예방치유원 헬프라인': 'Problem gambling helpline (Korea Problem Gambling Agency)',
  용기한걸음1342: 'Drug helpline 1342',
  '정신건강 위기상담전화': 'Mental health crisis line',
  스마트쉼센터: 'Smartphone overdependence helpline (Smart Shim Center)',
  자살예방상담전화: 'Suicide prevention line',
  '한국도박문제예방치유원 단도박모임 안내': 'Gamblers Anonymous meetings: guide by the Korea Problem Gambling Agency',
  '한국마약퇴치운동본부 함께한걸음센터 안내(자조모임)': 'Drug recovery self-help groups: guide by the Korean Association Against Drug Abuse',
  '국립부곡병원 AA모임 안내': 'Alcoholics Anonymous meetings: guide by Bugok National Hospital',
};

export function recoveryNameLabel(name: string, locale: string): string {
  if (locale !== 'en') return name;
  if (RECOVERY_NAME_EN[name]) return RECOVERY_NAME_EN[name];
  const branch = /^함께한걸음센터 (.+?)(지부|센터)$/.exec(name);
  if (branch) return `Hamkke Han-georeum Center, ${regionPrefix(branch[1])}`;
  for (const [ko, en] of CENTER_KIND_EN) {
    if (name.endsWith(ko)) {
      const prefix = name.slice(0, -ko.length).trim();
      return prefix ? `${regionPrefix(prefix)} ${en}` : en;
    }
  }
  const hospital = /^(.+?)(의료원|병원)$/.exec(name);
  if (hospital) return `${regionPrefix(hospital[1])} ${hospital[2] === '병원' ? 'Hospital' : 'Medical Center'}`;
  return romanizeAddress(name);
}

export function recoveryAddressLabel(
  address: string | null | undefined,
  locale: string,
): string {
  if (!address) return '';
  return locale === 'en' ? romanizeAddress(address) : address;
}

export function recoveryDescLabel(
  desc: string | null | undefined,
  locale: string,
): string {
  if (!desc) return '';
  if (locale !== 'en') return desc;
  return RECOVERY_DESC_EN[desc] ?? englishOnly(desc);
}

// ── 연구실(Statory 보고서) ─────────────────────────────────────

/** 보고서 id → 영어 요약 (summary_ko 뿐인 것) */
export const LAB_SUMMARY_EN: Record<string, string> = {
  'b1000002-0002-4002-8002-000000000002':
    'From risk society to addiction society — addiction read through the history of civilization, from the cognitive revolution to AGI. (Material compiled and reviewed with AI)',
  'b1000001-0001-4001-8001-000000000001':
    'An introduction by topic — from the concept of addiction to gambling, substance and behavioral addictions, psychology, policy and recovery. (Material compiled and reviewed with AI)',
};

export function labSummaryLabel(
  r: { id: string; summary_ko?: string | null },
  locale: string,
): string {
  if (locale !== 'en') return r.summary_ko ?? '';
  return LAB_SUMMARY_EN[r.id] ?? englishOnly(r.summary_ko);
}

// ── 분해 집단(observations.qualifier 'group=…') — 리뷰 수리 ──────────

/** PDF 추출 분해 집단의 흔한 이름(entity 주석 예: 남학생 · 중학교) */
export const GROUP_EN: Record<string, string> = {
  전체: 'Total',
  남자: 'Men',
  여자: 'Women',
  남성: 'Male',
  여성: 'Female',
  남학생: 'Boys',
  여학생: 'Girls',
  초등학교: 'Elementary school',
  중학교: 'Middle school',
  고등학교: 'High school',
  초등학생: 'Elementary students',
  중학생: 'Middle school students',
  고등학생: 'High school students',
  청소년: 'Youth',
  성인: 'Adults',
};

/** en: 표의 영어 → 한글 없는 원래 이름 → 「Subgroup」(한국어를 내보내지 않음) */
export function groupLabel(group: string, locale: string): string {
  if (locale !== 'en') return group;
  if (GROUP_EN[group]) return GROUP_EN[group];
  if (!HANGUL.test(group)) return group;
  return 'Subgroup';
}

/** 연구실 보고서 제목 — en: title_en → 한글 없는 title_ko → 「Lab report」 (리뷰 수리) */
export function reportTitleLabel(
  r: { title_ko: string; title_en?: string | null },
  locale: string,
): string {
  if (locale !== 'en') return r.title_ko;
  return englishOnly(r.title_en) || englishOnly(r.title_ko) || 'Lab report';
}

// ── 연대기 「방송」 줄 (SOC-R10 ■2 — 10-21 04:00 첫 방송 1 건이 /en 에 한국어로 보임 · SOC-R11 ■3 이름 표) ──

/**
 * 중독뉴스 내보내기의 영어 이름 칸 `sourceEn`(NEWS-Q12 ■4 · 값 = 채널 설정 program_en · 방송사가 앞에 붙음
 * 「MBC PD Notebook」). 연대기 응답의 sourceEn(SOC-R12 source_en 칸)이 실려 오면 표보다 먼저 읽는다.
 */
export interface BroadcastExportedEn {
  sourceEn?: string | null;
}

/**
 * 방송사 — en: 표(SOC-R11) → 한글 없는 이름 → 한글 낱말을 뺀 라틴 부분(「KBS 다큐인사이트」 → KBS)
 * → 내보내기 sourceEn 의 첫 낱말 → 빈칸
 */
export function broadcasterLabel(
  name: string | null | undefined,
  locale: string,
  exported?: BroadcastExportedEn,
): string {
  if (!name) return '';
  if (locale !== 'en') return name;
  return (
    BROADCAST_NAMES_EN[name.trim()]?.broadcaster ||
    englishOnly(name) ||
    name
      .split(/\s+/)
      .filter((w) => w && !HANGUL.test(w))
      .join(' ') ||
    englishOnly(exported?.sourceEn).split(/\s+/)[0] ||
    ''
  );
}

/**
 * 방송 제목 — en: 한글 없는 제목 → 「정본 프로그램 영어 이름 (Korean)」(sourceEn → 표 programEn ·
 * 둘 다 중독뉴스 program_en 글자 그대로 · SOC-R13 공유 채널 넷도 같은 규칙) → 「Korean-language programme」.
 * 제목은 번역하지 않는다(원문 제목은 지어내지 않음).
 */
export function broadcastTitleLabel(
  title: string,
  locale: string,
  broadcaster?: string | null,
  exported?: BroadcastExportedEn,
): string {
  if (locale !== 'en') return title;
  const row = broadcaster ? BROADCAST_NAMES_EN[broadcaster.trim()] : undefined;
  const program =
    englishOnly(exported?.sourceEn).trim() || (row?.programEn ?? '');
  return (
    englishOnly(title) ||
    (program ? `${program} (Korean)` : 'Korean-language programme')
  );
}

/**
 * 방송 줄 두 칸(방송사 · 제목)을 함께 정한다 (SOC-R14 ■1 · CTO 10-24).
 * en: 제목 자리가 정본 프로그램 이름이고 그 이름이 방송사 이름을 품으면(「KBS Docu Insight」 ⊃ 「KBS」 ·
 * 「Newstapa」 = 「Newstapa」) 방송사 칸을 비운다 — 같은 이름이 두 번 나오지 않게. 영어 원제가 제목이면 방송사 칸은 그대로.
 * ko: 그대로(방송사 · 원제).
 */
export function broadcastLineLabels(
  b: {
    title: string;
    broadcaster?: string | null;
    sourceEn?: string | null;
  },
  locale: string,
): { org: string; title: string } {
  const org = broadcasterLabel(b.broadcaster, locale, b);
  const title = broadcastTitleLabel(b.title, locale, b.broadcaster, b);
  if (locale !== 'en' || !org || englishOnly(b.title)) return { org, title };
  const program = title.replace(/ \(Korean\)$/, '');
  const holds = program === org || program.startsWith(`${org} `);
  return { org: holds ? '' : org, title };
}

/** en 에서 한국어만 있는 글(결론 등)은 빈칸 */
export function englishOrEmpty(
  text: string | null | undefined,
  locale: string,
): string {
  if (locale !== 'en') return text ?? '';
  return englishOnly(text);
}
