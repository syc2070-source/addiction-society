/**
 * 나라 부호 대응 — 프런트가 읽는 한 곳 (SOC-ADDICT-1 ■2 · CTO 결정: 나라 부호는 세 글자 ISO3).
 *
 * DB 값(지표 관측치의 geo: KR · WORLD)과 근거 카드의 country(두 글자)는 그대로 둔다 — 여기서 읽을 때만 세 글자로 바꾼다.
 * 화면 글자는 바꾸지 않는다(이 표는 나라 쪽 주소와 지구본 칠하기에만 쓴다).
 *   KR → KOR · WORLD → WLD · 그 밖의 두 글자 = countryCodes.data.ts(Natural Earth 10m 나라 표에서 지은 239쌍 · 코소보 XK → XKX 포함)
 */
import { ISO2_TABLE, type ContinentCode } from './countryCodes.data.ts';

export type { ContinentCode };

/** 나라가 아닌 묶음 부호 — DB 의 WORLD */
export const WORLD_ISO3 = 'WLD';
const SPECIAL: Record<string, string> = { WORLD: WORLD_ISO3 };

/** 대륙 차례(나라 목록) */
export const CONTINENTS: readonly ContinentCode[] = ['AS', 'EU', 'AF', 'NA', 'SA', 'OC', 'AN', 'XX'];

/** DB · 카드의 부호 → 세 글자. 모르는 부호 · 빈 글 = null. 이미 세 글자면 그대로. */
export function toIso3(code: string | null | undefined): string | null {
  const c = (code ?? '').trim().toUpperCase();
  if (!c) return null;
  if (SPECIAL[c]) return SPECIAL[c];
  if (c.length === 2) return ISO2_TABLE[c]?.[0] ?? null;
  return /^[A-Z]{3}$/.test(c) ? c : null;
}

const BACK = new Map<string, string>(Object.entries(ISO2_TABLE).map(([a2, [a3]]) => [a3, a2]));

/** 세 글자 → 두 글자(이름을 Intl 로 읽을 때) · 없으면 null */
export const toIso2 = (iso3: string): string | null => BACK.get(iso3.toUpperCase()) ?? null;

/** 세 글자 → 대륙 · 표에 없으면 null */
export function continentOf(iso3: string): ContinentCode | null {
  const a2 = toIso2(iso3);
  return a2 ? ISO2_TABLE[a2][1] : null;
}
