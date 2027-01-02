import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import type { QueryRunner } from 'typeorm';
import {
  correctionFor,
  resolveObservation,
} from './indicators/seed/indicator-seed';
import { DATA_FILES } from './indicators/seed/data-files';
import type { Observation } from './indicators/entities/observation.entity';
import { DropPdfReading1789400000000 } from './migrations/1789400000000-DropPdfReading';
import {
  GAME_2024,
  GameAgesAndPlainNotes1789400000001,
  PLAIN_METHOD,
  PLAIN_NOTE,
} from './migrations/1789400000001-GameAgesAndPlainNotes';
import { GAME_READING_NOTE } from './migrations/1789500000000-GameReadingNote';
import { DAILY_STEPS, NEWS_STEPS } from './scheduler/daily-jobs.scheduler';

const sources = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return e.name === 'migrations' ? [] : sources(p);
    return /(?<!\.spec)\.ts$/.test(e.name) ? [p] : [];
  });

describe('PDF 자동 읽기를 걷어낸 뒤 (■1)', () => {
  const code = sources(__dirname)
    .map((p) => readFileSync(p, 'utf8'))
    .join('\n');

  it('every other scheduled run is still there, and the monthly one is gone', () => {
    const crons = [
      ...code.matchAll(/@Cron\('([^']+)',\s*\{\s*name: '([^']+)'/g),
    ].map((m) => `${m[2]} ${m[1]}`);
    expect(crons.sort()).toEqual([
      'dailyDataJobs 0 4 * * *',
      'middayNews 30 13 * * *',
      'midnightHomeRefresh 5 0 * * *',
      'sourcesDailyMonitor 0 9 * * *',
      'sourcesWeeklyIrregular 0 9 * * 1',
    ]);
  });

  it('the 04:00 run keeps its ten steps in order; the midday run its two', () => {
    expect(DAILY_STEPS.map((s) => s.name)).toEqual([
      'seed:sources',
      'backfill:next',
      'seed:recovery',
      'collect:indicators',
      'seed:documents',
      'collect:research',
      'backfill:relevance',
      'collect:broadcasts',
      'collect:news',
      'refresh:home',
    ]);
    expect(NEWS_STEPS.map((s) => s.name)).toEqual([
      'collect:news',
      'refresh:home',
    ]);
  });

  it('nothing writes a value awaiting review any more', () => {
    expect(code).not.toMatch(
      /status: 'pending'(?! \} \}| \|)|IndicatorPdf|extract-pdf/,
    );
  });

  it('the migration drops only the reading settings of one source', async () => {
    const sql: string[] = [];
    await new DropPdfReading1789400000000().up({
      query: (q: string) => Promise.resolve(sql.push(q)),
    } as unknown as QueryRunner);
    expect(sql).toHaveLength(1);
    expect(sql[0]).toMatch(/^UPDATE "sources"[\s\S]*WHERE "id" = 'kcgp_youth'/);
    expect(sql[0]).not.toMatch(/board|detect|tls|DELETE|DROP/);
  });
});

const inds = DATA_FILES.flatMap((file) =>
  file.indicators.map((i) => ({ file, i })),
);
const texts = (code: string) => {
  const { file, i } = inds.find((x) => x.i.code === code)!;
  return {
    i,
    notes: i.observations.map((o) => {
      const r = resolveObservation(file, i, o);
      if (!r.ok) throw new Error(r.reason);
      return r.row.note ?? '';
    }),
  };
};

describe('게임 이용률 (■2)', () => {
  const { file, i } = inds.find((x) => x.i.code === GAME_2024.code)!;

  it('file and migration agree; the break sits between 2023 and 2024, none before 2026', () => {
    expect({
      code: i.code,
      breakYears: i.breakYears,
      nameKo: i.nameKo,
      nameEn: i.nameEn,
      // 읽는 법 글은 SOC-ADDICT-11 이 다시 다듬었다
      methodNote: GAME_2024.methodNote,
    }).toEqual(GAME_2024);
    expect(i.methodNote).toBe(GAME_READING_NOTE);
    expect(i.breakYears).toEqual([2023, 2024]);
  });

  it('2024 on are ages 10–69 values; the old ones go into the correction record once', () => {
    const old: Record<string, string> = {
      '2024': '62.8',
      '2025': '52.7',
      '2026': '48.2',
    };
    const now = new Date('2027-01-02T03:00:00Z');
    const got = Object.entries(old).map(([period, value]) => {
      const o = i.observations.find((x) => x.period === period)!;
      const r = resolveObservation(file, i, o);
      if (!r.ok) throw new Error(r.reason);
      expect(r.row.note).toMatch(/^만 10~69세 기준/);
      expect(r.row.note!.length).toBeLessThan(300);
      const have = {
        ...r.row,
        value,
        note: '앞 단서',
        status: 'approved',
        revisions: null,
        fetchedAt: now,
      } as unknown as Observation;
      const fix = correctionFor(have, r.row, o.correction!, now)!;
      expect(fix.revisions![0].value).toBe(value);
      expect(
        correctionFor({ ...have, ...fix }, r.row, o.correction!, now),
      ).toBeNull();
      return fix.value;
    });
    expect(got).toEqual(['59.9', '50.2', '48.2']);
    expect(
      i.observations.filter((o) => o.correction).map((o) => o.period),
    ).toEqual(['2024', '2025', '2026']);
  });
});

describe('읽는 법과 단서 글의 안쪽 이름 (■3)', () => {
  it('no key name, table code or address parameter is left in any text a reader sees', () => {
    for (const { i } of inds) {
      const all = [i.nameKo, i.nameEn, i.definitionKo, i.methodNote];
      for (const t of [...all, ...texts(i.code).notes])
        expect(t ?? '').not.toMatch(
          /[A-Za-z0-9]+_[A-Za-z0-9_*]+|\b(?![Nn]=)\w+=\w+|표 \d{6}|\.json|값\+링크/,
        );
    }
  });

  it('what the migration writes is what the files say, and it writes no value', async () => {
    for (const [code, from, to] of PLAIN_METHOD) {
      expect(texts(code).i.methodNote).toContain(to);
      expect(texts(code).i.methodNote).not.toContain(from);
    }
    for (const [code, from, to] of PLAIN_NOTE) {
      expect(
        texts(code).notes.filter((n) => n.includes(to)).length,
      ).toBeGreaterThan(9);
      expect(texts(code).notes.join()).not.toContain(from);
    }
    const sql: string[] = [];
    await new GameAgesAndPlainNotes1789400000001().up({
      query: (q: string) => Promise.resolve(sql.push(q)),
    } as unknown as QueryRunner);
    expect(sql.join('\n')).not.toMatch(/"value"|DELETE|DROP|"revisions"/);
  });
});
