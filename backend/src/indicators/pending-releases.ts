import type { Source } from '../sources/entities/source.entity';
import type { Indicator } from './entities/indicator.entity';

export interface PendingRelease {
  code: string;
  nameKo: string;
  nameEn: string | null;
  sourceId: string;
  /** 우리가 실은 마지막 값의 해 */
  valueYear: number;
  /** 발표된 결과의 해 */
  releaseYear: number;
  releasedAt: string | null;
  title: string;
  url: string;
  /** new = 새 해의 결과 · final = 실린 잠정값의 확정 결과 */
  kind: 'new' | 'final';
}

const yearOf = (period: string | undefined) =>
  Number(/^(20\d\d|19\d\d)/.exec(period ?? '')?.[1] ?? 0);

/**
 * 발표된 결과의 해 > 실은 값의 마지막 해인 지표.
 * 한 조사에 지표가 여럿이면 가장 최근까지 이어진 지표만 — 기준이 바뀌어 멈춘 옛 계열
 * (청소년 도박 위험집단 비율 · 2022 까지)에 「곧 싣는다」고 말하지 않는다.
 */
export function pendingReleases(
  indicators: Pick<
    Indicator,
    'id' | 'code' | 'nameKo' | 'nameEn' | 'sourceId'
  >[],
  lastPeriod: ReadonlyMap<number, string>,
  sources: Pick<Source, 'id' | 'latestRelease'>[],
  /** 마지막 값이 잠정치인 지표 */
  provisional: ReadonlySet<number> = new Set(),
): PendingRelease[] {
  const out: PendingRelease[] = [];
  for (const s of sources) {
    const r = s.latestRelease;
    if (!r) continue;
    const own = indicators
      .filter((i) => i.sourceId === s.id)
      .map((i) => ({ i, year: yearOf(lastPeriod.get(i.id)) }))
      .filter((x) => x.year > 0);
    const newest = Math.max(0, ...own.map((x) => x.year));
    // 확정 통계집이 나왔고 그 해의 값이 아직 잠정이면 「확정 결과」 줄 — 값을 확정으로 고치면 없어진다
    if (r.final && r.year === newest) {
      for (const { i, year } of own) {
        if (year !== newest || !provisional.has(i.id)) continue;
        out.push({
          code: i.code,
          nameKo: i.nameKo,
          nameEn: i.nameEn ?? null,
          sourceId: s.id,
          valueYear: year,
          releaseYear: r.year,
          releasedAt: r.final.date,
          title: r.final.title,
          url: r.final.url,
          kind: 'final',
        });
      }
    }
    if (newest === 0 || r.year <= newest) continue;
    for (const { i, year } of own) {
      if (year !== newest) continue;
      out.push({
        code: i.code,
        nameKo: i.nameKo,
        nameEn: i.nameEn ?? null,
        sourceId: s.id,
        valueYear: year,
        releaseYear: r.year,
        releasedAt: r.date,
        title: r.title,
        url: r.url,
        kind: 'new',
      });
    }
  }
  return out.sort((a, b) =>
    (b.releasedAt ?? '').localeCompare(a.releasedAt ?? ''),
  );
}
