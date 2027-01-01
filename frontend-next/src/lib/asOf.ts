/** 「언제 기준」 글에 쓰는 한국 시각의 날과 때 (SOC-ADDICT-8 ■6). 의존 없음. */
const kst = (iso: string) => {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? new Date(t + 9 * 3600_000) : null;
};
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** 달의 영어 이름(1~12) */
export const monthName = (m: number): string => MONTHS[m - 1];

/** ko 「1월 2일」 · en 「2 January」 */
export function dayText(iso: string | null | undefined, locale: string): string | null {
  const d = iso ? kst(iso) : null;
  if (!d) return null;
  return locale === 'ko' ? `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일` : `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

/** ko 「1월 2일 13:30」 · en 「2 January, 13:30 KST」 */
export function timeText(iso: string | null | undefined, locale: string): string | null {
  const day = dayText(iso, locale);
  if (!day) return null;
  const hm = kst(iso!)!.toISOString().slice(11, 16);
  return locale === 'ko' ? `${day} ${hm}` : `${day}, ${hm} KST`;
}

/** 값이 잠정치인가 — 값의 속성(provisional). 서버가 옛 판이면 단서 글의 「잠정」으로 읽는다 */
export const isProvisional = (o: { note?: string | null; provisional?: boolean }): boolean =>
  o.provisional ?? /잠정/.test(o.note ?? '');

/** 이미 보이는 줄(주소 · 제목)과 겹치지 않는 것만 n줄 */
export function withoutShown<T extends { url: string; title: string }>(
  items: readonly T[],
  shown: ReadonlyArray<{ url: string | null; title: string }>,
  n: number,
): T[] {
  const squash = (s: string) => s.replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();
  const urls = new Set(shown.map((s) => s.url));
  const titles = new Set(shown.map((s) => squash(s.title)));
  return items.filter((i) => !urls.has(i.url) && !titles.has(squash(i.title))).slice(0, n);
}
