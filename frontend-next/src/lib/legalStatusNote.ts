import { middleDots } from './storeText.ts';

/**
 * 온라인 도박의 법적 지위 줄에 딸린 글 (SOC-ADDICT-4 ■8 · SOC-ADDICT-5 ■2).
 * ko: 자료 파일의 「대상」 글을 그대로 쓴다. en: 「대상」이 한국어뿐이라 아래에 옮겨 둔 글을 쓴다.
 * 옮긴 글의 열쇠는 「나라 부호 지표 부호」다. 자료의 글이 바뀌면 옮긴 글도 고쳐야 한다 — 시험이 날짜와 뜻을 자료와 맞댄다.
 */
export const LEGAL_STATUS_CODE = 'CMP-GAMB:online_legal_status';
export const legalKey = (iso3: string, code: string) => `${iso3} ${code}`;

export interface LegalText {
  /** 값 자리에 적는 짧은 글 — 값이 빈 줄에만 있다 */
  label?: string;
  text: string;
}

export const LEGAL_TEXT_EN: Record<string, LegalText> = {
  [legalKey('BRA', LEGAL_STATUS_CODE)]: {
    text: 'Fixed-odds betting (sports betting and online games, including offers from operators abroad to people in Brazil) was prohibited by a provisional measure of 25 September 2026. The measure stays in force only if Congress turns it into law within a set period; the congressional progress table gives 4 March 2027 as the deadline, and it was still under consideration on 27 December 2026. Betting was licensed before that, and the 2025 revenue figures date from that period. Other lotteries authorised by law are not covered by the prohibition.',
  },
  [legalKey('USA', LEGAL_STATUS_CODE)]: {
    label: 'Varies by state',
    text: 'Some states have made online gambling legal and others have made it illegal, so no single value is given.',
  },
};

interface Row {
  code: string;
  value: number | null;
  value_text: string | null;
  population: string | null;
}

/** en: 값 아래에 적는 사정. ko 는 표의 「대상」 칸에 글이 보이므로 되풀이하지 않는다(null). */
export const legalStatusNote = (iso3: string, i: Row, locale: string): string | null =>
  locale === 'ko' ? null : (LEGAL_TEXT_EN[legalKey(iso3, i.code)]?.text ?? null);

/** 값을 비우고 까닭을 「대상」에 적은 법적 지위 줄인가 — 나라를 가리지 않는다 */
export const isStatusGap = (i: Row): boolean =>
  i.code === LEGAL_STATUS_CODE && i.value === null && !i.value_text && !!i.population;

/** 그 줄의 짧은 글(첫 마디)과 풀이. en 에 옮긴 글이 없으면 null(부른 쪽이 「값 없음」). */
export function statusGap(iso3: string, code: string, population: string, locale: string): Required<LegalText> | null {
  if (locale !== 'ko') {
    const en = LEGAL_TEXT_EN[legalKey(iso3, code)];
    return en?.label ? { label: en.label, text: en.text } : null;
  }
  const [label, ...rest] = population.split(/\s+—\s+/);
  return { label, text: middleDots(rest.join(' — ')) };
}
