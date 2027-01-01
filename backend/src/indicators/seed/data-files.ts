import type { Repository } from 'typeorm';
import { Indicator } from '../entities/indicator.entity';
import { Observation } from '../entities/observation.entity';
import {
  correctionFor,
  resolveObservation,
  type IndicatorDataFile,
} from './indicator-seed';
import kcgp from './kcgp-youth.data.json';
import knhanes from './knhanes.data.json';
import drugOffenders from './drug-offenders.data.json';
import whoAlcohol from './who-alcohol.data.json';
import niaSmartphone from './nia-smartphone.data.json';
import koccaGame from './kocca-game.data.json';
import unodcWdr from './unodc-wdr.data.json';

/** 사람이 원문에서 옮긴 지표 값 파일들 */
export const DATA_FILES = [
  kcgp,
  knhanes,
  drugOffenders,
  whoAlcohol,
  niaSmartphone,
  koccaGame,
  unodcWdr,
] as unknown as IndicatorDataFile[];

/**
 * 파일에는 있는데 아직 안 실린 값(또는 아직 안 고친 값)이 있나 (SOC-ADDICT-9) —
 * 새 값을 실은 배포가 다음 04:00 을 기다리지 않게 기동 뒤 한 번 본다. 읽기만.
 */
export async function seedIsAhead(
  repos: {
    indicators: Pick<Repository<Indicator>, 'find'>;
    observations: Pick<Repository<Observation>, 'find'>;
  },
  files: readonly IndicatorDataFile[] = DATA_FILES,
  now: Date = new Date(),
): Promise<boolean> {
  const ids = new Map(
    (await repos.indicators.find()).map((i) => [i.code, i.id]),
  );
  const keyOf = (o: Partial<Observation>, indicatorId: number | undefined) =>
    [indicatorId, o.sourceId ?? '', o.geo, o.period, o.qualifier].join('|');
  const stored = new Map(
    (await repos.observations.find()).map((o) => [keyOf(o, o.indicatorId), o]),
  );
  for (const file of files)
    for (const ind of file.indicators)
      for (const o of ind.observations) {
        const r = resolveObservation(file, ind, o);
        if (!r.ok) continue;
        const have = stored.get(keyOf(r.row, ids.get(ind.code)));
        if (!have) return true;
        if (o.correction && correctionFor(have, r.row, o.correction, now))
          return true;
      }
  return false;
}
