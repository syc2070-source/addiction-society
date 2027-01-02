/** 지표 값 표의 「앞 해 대비」 칸 (SOC-ADDICT-11 ■5). 저장된 두 값의 차이만 셈한다 · 조사 방법이 바뀐 곳은 건너지 않는다. */
import { changeFromPrevious } from './homeV2.ts';
import { periodYear } from './seriesBreaks.ts';

export type ChangeCell =
  | { kind: 'none' }
  | { kind: 'break' }
  /** from = 바로 앞 해가 아닌 앞 조사와 견줄 때의 그 해 */
  | { kind: 'delta'; text: string; from: string | null };

interface Row {
  id: number | string;
  geo?: string | null;
  qualifier?: string | null;
  period: string;
  value: string;
}

/** 줄 번호(id) → 칸. 같은 지역 · 같은 분류의 바로 앞 값과 견준다 */
export function changeCells(
  rows: readonly Row[],
  breakYears: number[] | null | undefined,
  unit: string | null | undefined,
  unitText: string,
): Map<Row['id'], ChangeCell> {
  const out = new Map<Row['id'], ChangeCell>();
  const before = new Map<string, Row>();
  for (const o of [...rows].sort((a, b) => a.period.localeCompare(b.period))) {
    const key = `${o.geo ?? ''}|${o.qualifier ?? 'total'}`;
    const prev = before.get(key);
    before.set(key, o);
    const c = prev ? changeFromPrevious([prev, o], breakYears) : { kind: 'none' as const };
    if (c.kind !== 'delta') {
      out.set(o.id, { kind: c.kind });
      continue;
    }
    const gap = periodYear(o.period) - periodYear(prev!.period);
    const from = gap === 1 ? null : prev!.period;
    if (unit === '%') {
      out.set(o.id, { kind: 'delta', text: `${c.text}%p`, from });
      continue;
    }
    const a = Number(prev!.value);
    const pct = a ? ((Number(o.value) - a) / a) * 100 : null;
    const rate = pct === null ? '' : ` (${c.sign === 0 ? '0.0' : `${c.sign > 0 ? '+' : '−'}${Math.abs(pct).toFixed(1)}`}%)`;
    const n = c.text.replace(/\d+/, (d) => Number(d).toLocaleString('en-US'));
    out.set(o.id, { kind: 'delta', text: `${n}${unitText}${rate}`, from });
  }
  return out;
}
