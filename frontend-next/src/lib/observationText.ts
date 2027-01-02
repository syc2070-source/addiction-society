/** 값 옆에 붙이는 말 — 그 해만 다른 대상 나이 · 고친 값 (SOC-ADDICT-9 ■1 · ■2). 의존 없음. */
import type { ObservationRevision } from './api';

/** 그 해의 대상이 계열의 다른 해와 다를 때 단서 글에 적은 「이 해의 대상 10~69세」 → 값 옆의 말 */
export function yearAges(o: { note?: string | null }, locale: string): string | null {
  const m = /이 해의 대상 (\d+)~(\d+)세/.exec(o.note ?? '');
  if (!m) return null;
  return locale === 'ko' ? `${m[1]}~${m[2]}세` : `ages ${m[1]}–${m[2]}`;
}

/** 까닭을 적고 고친 값인가 */
export const isCorrected = (o: { revisions?: ObservationRevision[] | null }): boolean =>
  (o.revisions ?? []).some((r) => r.changedAt);

export interface Correction {
  key: string;
  qualifier: string | null;
  period: string;
  on: { year: string; month: string; day: string };
  from: string;
  fromProvisional: boolean;
  to: string;
  /** 값은 그대로이고 잠정만 확정으로 바뀜 */
  sameValue: boolean;
  reason: string | null;
  oldUrl: string;
}

/** 고침 기록 → 화면에 적을 것(새 것이 위). 바꾼 날이 적힌 기록만 · 값도 잠정 표시도 그대로인 것(원문 주소만 바뀜)은 뺀다 */
export function corrections(
  rows: ReadonlyArray<{ period: string; qualifier?: string | null; provisional?: boolean; revisions: ObservationRevision[] | null }>,
  locale: string,
): Correction[] {
  return rows
    .flatMap((o) => (o.revisions ?? []).map((r) => ({ o, r })))
    .filter(({ r }) => r.changedAt && Number.isFinite(Date.parse(r.changedAt)) && r.newValue)
    .filter(({ o, r }) => Number(r.value) !== Number(r.newValue) || (r.provisional === true && !o.provisional))
    .sort((a, b) => b.r.changedAt!.localeCompare(a.r.changedAt!))
    .map(({ o, r }) => {
      const d = new Date(Date.parse(r.changedAt!) + 9 * 3600_000);
      const reason = (locale === 'ko' ? r.reason : r.reasonEn) ?? null;
      return {
        key: `${o.period}|${o.qualifier ?? ''}|${r.changedAt}`,
        qualifier: o.qualifier ?? null,
        period: o.period,
        on: {
          year: String(d.getUTCFullYear()),
          month: String(d.getUTCMonth() + 1),
          day: String(d.getUTCDate()),
        },
        from: r.value,
        fromProvisional: r.provisional === true,
        to: r.newValue!,
        sameValue: Number(r.value) === Number(r.newValue),
        reason: reason && (locale === 'ko' || !/[가-힣]/.test(reason)) ? reason : null,
        oldUrl: r.sourceUrl,
      };
    });
}

/** 단서 글의 「p.13」 · 「n=3,045」 → 「13쪽」 · 「응답자 3,045명」 (SOC-ADDICT-11 ■5). 「 」 안은 원문을 옮긴 글이라 그대로 둔다. 영어 글은 바꾸지 않는다. */
export const plainNoteKo = (note: string): string =>
  note
    .split(/(「[^」]*」)/)
    .map((s) =>
      s.startsWith('「') ? s : s.replace(/\bp\.\s?(\d+)/g, '$1쪽').replace(/\b[nN]\s?=\s?([\d,]*\d)/g, '응답자 $1명'),
    )
    .join('');
