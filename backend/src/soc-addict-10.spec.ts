import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import type { QueryRunner } from 'typeorm';
import { DropPdfReading1789400000000 } from './migrations/1789400000000-DropPdfReading';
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
      /status: 'pending'(?! \} \})|IndicatorPdf|extract-pdf/,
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
