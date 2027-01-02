/** 회복 지원 기관 화면의 유형 · 시도 (SOC-ADDICT-12 ■6). 의존 없음(시험: recoveryView.test.mts) */
export const RECOVERY_KINDS = [
  'addiction_center',
  'gambling_center',
  'drug_center',
  'drug_hospital',
  'alcohol_hospital',
  'game_center',
  'smart_rest_center',
  'hotline',
  'selfhelp_link',
] as const;
export type RecoveryKind = (typeof RECOVERY_KINDS)[number];

export interface RecoveryRow {
  name: string;
  kind?: string | null;
  city: string | null;
  address?: string | null;
  phone: string | null;
  website?: string | null;
}

/** 기관 수에 넣지 않는 것 — 전화번호와 안내 화면 */
const NOT_A_PLACE = new Set<string>(['hotline', 'selfhelp_link']);

export const isKind = (v: string | undefined): v is RecoveryKind => (RECOVERY_KINDS as readonly string[]).includes(v ?? '');

export function kindOf(r: RecoveryRow): RecoveryKind {
  if (isKind(r.kind ?? undefined)) return r.kind as RecoveryKind;
  return r.name.endsWith('스마트쉼센터') ? 'smart_rest_center' : 'addiction_center';
}

/** 시 · 도 이름 — 「경기남부」 「경기북부」는 경기로 */
export const provinceOf = (city: string | null | undefined): string | null =>
  city ? (city.startsWith('경기') ? '경기' : city) : null;

/** 한 병원이 두 가지로 지정받은 곳은 하나로 · 상담전화와 안내 화면은 뺀다 */
export function uniquePlaces<T extends RecoveryRow>(rows: T[]): T[] {
  const seen = new Set<string>();
  return rows.filter((r) => {
    if (NOT_A_PLACE.has(kindOf(r)) || !r.city) return false;
    const key = `${r.name}|${r.phone ?? ''}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** 누르면 열리는 주소만(목록에 「-」로 적힌 곳이 있다) */
export const webLink = (url: string | null | undefined): string | null => (url && /^https?:\/\//.test(url) ? url : null);

/** 전화 걸기 주소 — 「032-437-7910~4」는 첫 번호로 */
export const telHref = (phone: string) => `tel:${phone.split(/[~,/]/)[0].replace(/[^0-9+]/g, '')}`;

export function filterRecovery<T extends RecoveryRow>(
  rows: T[],
  f: { kind?: string; region?: string; search?: string },
): T[] {
  const q = f.search?.trim().toLowerCase();
  return rows.filter(
    (r) =>
      (!f.kind || kindOf(r) === f.kind) &&
      (!f.region || provinceOf(r.city) === f.region) &&
      (!q || [r.name, r.address, r.city, r.phone].some((x) => x?.toLowerCase().includes(q))),
  );
}
