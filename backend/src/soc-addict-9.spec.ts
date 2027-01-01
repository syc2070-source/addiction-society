import { readFileSync } from 'fs';
import { join } from 'path';
import type { QueryRunner } from 'typeorm';
import { SeedInsertOnly } from './common/seed-insert-only';
import { IndicatorsScheduler } from './indicators/indicators.scheduler';
import { pendingReleases } from './indicators/pending-releases';
import { seedIsAhead } from './indicators/seed/data-files';
import {
  resolveObservation,
  seedIndicatorFile,
  type IndicatorDataFile,
  type ObsRow,
  type SeedReport,
} from './indicators/seed/indicator-seed';
import {
  METHOD_2026,
  ProvisionalAndWatchFailures1789300000000,
} from './migrations/1789300000000-ProvisionalAndWatchFailures';
import { countriesToFetch, refreshSlot } from './news/news.util';
import {
  DailyJobsScheduler,
  beforeScheduledRun,
} from './scheduler/daily-jobs.scheduler';
import type { WatchFailure } from './sources/entities/watch-failure.entity';
import type { Source } from './sources/entities/source.entity';
import { RELEASE_WATCHES, latestRelease } from './sources/release-watch';
import { WatchHealthService } from './sources/watch-health.service';

const DAY = 24 * 3600_000;
const T0 = new Date('2027-01-02T00:30:00Z');
const day = (n: number) => new Date(T0.getTime() + n * DAY);

describe('나라 기사 다시 받기가 한 날에 몰리지 않는다 (■0)', () => {
  const isos = JSON.parse(
    readFileSync(
      join(
        __dirname,
        '../../frontend-next/data/statory/addict_store/index.json',
      ),
      'utf8',
    ),
  ) as { countries: Array<{ iso3: string }> };
  const list = isos.countries.slice(0, 54).map((c) => c.iso3);

  it('fetched together, each comes due once within the next seven days, spread out', () => {
    const counts = list.map((iso3) => ({ iso3, count: 3 }));
    const stored = new Map(
      list.map((c) => [c, { total: 3, fetchedAt: new Date(T0) }]),
    );
    const perRun: number[] = [];
    const seen = new Map<string, number>();
    // 하루 두 회차(04:00 · 13:30 KST) × 7일
    for (let d = 1; d <= 7; d++)
      for (const h of [-5.5, 4]) {
        const now = new Date(day(d).getTime() + h * 3600_000);
        const todo = countriesToFetch(counts, stored, now);
        perRun.push(todo.length);
        for (const c of todo) {
          stored.set(c, { total: 3, fetchedAt: now });
          seen.set(c, (seen.get(c) ?? 0) + 1);
        }
      }
    expect(seen.size).toBe(54);
    expect([...seen.values()].every((n) => n === 1)).toBe(true);
    expect(Math.max(...perRun)).toBeLessThanOrEqual(16);
    expect(new Set(list.map(refreshSlot)).size).toBe(7);
  });
});

describe('잠정값을 확정값으로 (■2)', () => {
  const make = (o: Partial<ObsRow>): IndicatorDataFile => ({
    sourceId: 'kdca_knhanes',
    sourceUrl: 'https://www.kdca.go.kr/x',
    indicators: [
      {
        code: 'test_rate',
        domain: 'D0',
        nameKo: '시험',
        nameEn: null,
        unit: '%',
        definitionKo: '정의',
        methodNote: null,
        observations: [{ geo: 'KR', period: '2025', value: '12.6', ...o }],
      },
    ],
  });
  const db = () => {
    const ind: Record<string, unknown>[] = [];
    const obs: Record<string, unknown>[] = [];
    const repo = (rows: Record<string, unknown>[]) => ({
      find: () => Promise.resolve(rows),
      findOne: ({ where }: { where: Record<string, unknown> }) =>
        Promise.resolve(
          rows.find((r) =>
            Object.entries(where).every(
              ([k, v]) => v === undefined || r[k] === v,
            ),
          ) ?? null,
        ),
      create: (r: unknown) => r,
      save: (r: Record<string, unknown>) => {
        const at = rows.findIndex((x) => x.id === r.id && r.id !== undefined);
        if (at >= 0) rows[at] = r;
        else rows.push({ id: rows.length + 1, ...r });
        return Promise.resolve(at >= 0 ? r : rows[rows.length - 1]);
      },
    });
    return {
      ind,
      obs,
      repos: { indicators: repo(ind), observations: repo(obs) },
    };
  };
  const seed = async (
    d: ReturnType<typeof db>,
    o: Partial<ObsRow>,
    now: Date,
  ) => {
    const report: SeedReport = {
      indicators: new SeedInsertOnly('indicators'),
      observations: new SeedInsertOnly('observations'),
      rejected: [],
    };
    await seedIndicatorFile(make(o), d.repos as never, report, now);
    return report;
  };
  const PROV = { provisional: true, note: '보도자료 · 잠정치' };
  const FIX = {
    value: '12.8',
    sourceUrl: 'https://www.kdca.go.kr/final',
    note: '2025 국민건강통계',
    correction: { reason: '확정 통계집', reasonEn: 'final statistics' },
  };

  it('keeps the old value, date, reason and source; drops the provisional mark; runs once', async () => {
    const d = db();
    await seed(d, PROV, T0);
    expect(await seedIsAhead(d.repos as never, [make(PROV)], T0)).toBe(false);
    expect(await seedIsAhead(d.repos as never, [make(FIX)], T0)).toBe(true);
    const r = await seed(d, FIX, day(60));
    expect(r.corrected).toHaveLength(1);
    expect(d.obs).toHaveLength(1);
    expect(d.obs[0]).toMatchObject({
      value: '12.8',
      provisional: false,
      sourceUrl: 'https://www.kdca.go.kr/final',
      revisions: [
        {
          value: '12.6',
          provisional: true,
          sourceUrl: 'https://www.kdca.go.kr/x',
          changedAt: day(60).toISOString(),
          reason: '확정 통계집',
          reasonEn: 'final statistics',
          newValue: '12.8',
          newSourceUrl: 'https://www.kdca.go.kr/final',
        },
      ],
    });
    const again = await seed(d, FIX, day(61));
    expect(again.corrected).toBeUndefined();
    expect(again.observations.diffs).toEqual([]);
    expect(await seedIsAhead(d.repos as never, [make(FIX)], T0)).toBe(false);
  });

  it('confirms an unchanged value too, but never overwrites without a reason or a value awaiting review', async () => {
    const d = db();
    await seed(d, PROV, T0);
    await seed(d, { value: '13.0' }, day(1));
    expect(d.obs[0].value).toBe('12.6');
    await seed(d, { ...FIX, value: '12.6' }, day(2));
    expect(d.obs[0]).toMatchObject({ value: '12.6', provisional: false });
    d.obs[0].status = 'pending';
    await seed(d, { ...FIX, value: '19.9' }, day(3));
    expect(d.obs[0].value).toBe('12.6');
  });

  it('the statistics book posted after the provisional results is read as their final version', () => {
    const w = RELEASE_WATCHES.find((x) => x.sourceId === 'kdca_knhanes')!;
    const row = (id: number, t: string, date: string) =>
      `<tr><td class="td-title"><a href="javascript:jf_viewArtcl('kdca', '42', '${id}')"><strong>${t}</strong></a></td><td class="td-date">${date}</td></tr>`;
    const page = (...r: string[]) =>
      `<table><tbody>${r.join('')}</tbody></table>`;
    const book =
      '국민건강영양조사·청소년건강행태조사 통계집 발간 및 원시자료 공개';
    const r25 = row(
      312791,
      '[9.30.수.석간] 「2025년 국민건강영양조사」 결과 발표',
      '2026.09.30',
    );
    // 지금 게시판 그대로: 통계집은 2024년 결과의 것 → 아직 없음
    const now = latestRelease(
      page(r25, row(309531, book, '2025.12.31')),
      w,
      T0,
    )!;
    expect(now.final).toBeUndefined();
    const later = latestRelease(
      page(row(315000, book, '2027.01.29'), r25),
      w,
      day(40),
    )!;
    expect(later).toMatchObject({
      year: 2025,
      final: {
        date: '2027-01-29',
        url: 'https://www.kdca.go.kr/bbs/kdca/42/315000/artclView.do',
      },
    });
    const ind = [
      { id: 1, code: 'a', nameKo: 'a', nameEn: null, sourceId: 'kdca_knhanes' },
    ] as never;
    const src = [{ id: 'kdca_knhanes', latestRelease: later }] as Source[];
    const last = new Map([[1, '2025']]);
    expect(pendingReleases(ind, last, src, new Set([1]))).toMatchObject([
      { code: 'a', kind: 'final', releaseYear: 2025, releasedAt: '2027-01-29' },
    ]);
    // 확정값으로 고치면 없어진다
    expect(pendingReleases(ind, last, src, new Set())).toEqual([]);
  });
});

describe('사흘 잇달아 실패하면 한 번 알린다 (■4)', () => {
  const setup = (send = () => true) => {
    const rows = new Map<string, WatchFailure>();
    const sent: string[] = [];
    const repo = {
      findOne: ({ where }: { where: { key: string } }) =>
        Promise.resolve(rows.get(where.key) ?? null),
      save: (r: WatchFailure) => Promise.resolve(rows.set(r.key, { ...r })),
      delete: ({ key }: { key: string }) => Promise.resolve(rows.delete(key)),
      update: ({ key }: { key: string }, u: Partial<WatchFailure>) =>
        Promise.resolve(Object.assign(rows.get(key)!, u)),
      find: () =>
        Promise.resolve([...rows.values()].filter((r) => r.days >= 3)),
    };
    const notifier = {
      notifyText: (t: string) => {
        const ok = send();
        if (ok) sent.push(t);
        return Promise.resolve(ok);
      },
    };
    const svc = new WatchHealthService(repo as never, notifier as never);
    return { svc, sent, rows, notifier };
  };

  it('counts days not runs, sends once, stays quiet, and says when it works again', async () => {
    const { svc, sent, rows } = setup();
    const failDay = async (n: number) => {
      await svc.fail('news', '소식 받기', 'down', day(n));
      await svc.fail('news', '소식 받기', 'down', day(n));
      await svc.flush(day(n));
    };
    await failDay(0);
    await failDay(1);
    expect(sent).toHaveLength(0);
    await failDay(2);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toContain('소식 받기 · 3일째');
    await failDay(3);
    await failDay(4);
    expect(sent).toHaveLength(1);
    await svc.ok('news');
    await svc.flush(day(5));
    expect(sent).toHaveLength(2);
    expect(sent[1]).toContain('다시 됩니다');
    expect(rows.size).toBe(0);
  });

  it('a source read only on Mondays alerts at its second failure; a failure months old is not continued', async () => {
    const { svc, sent, rows } = setup();
    await svc.fail('m', 'm', 'x', day(0));
    await svc.flush(day(0));
    expect(sent).toHaveLength(0);
    await svc.fail('m', 'm', 'x', day(7));
    await svc.flush(day(7));
    expect(sent).toHaveLength(1);
    expect(sent[0]).toContain('8일째');
    await svc.fail('m', 'm', 'x', day(300));
    expect(rows.get('m')).toMatchObject({ days: 1, alertedAt: null });
  });

  it('the run after a deploy keeps clear of the scheduled runs', () => {
    const at = (s: string) => beforeScheduledRun(new Date(s));
    expect(at('2027-01-01T18:55:00Z')).toBe(true); // 03:55
    expect(at('2027-01-02T04:25:00Z')).toBe(true); // 13:25
    expect(at('2027-01-02T00:10:00Z')).toBe(false); // 09:10
  });

  it('a success in between starts the count again; without a channel the failure stays listed', async () => {
    const { svc, sent, rows } = setup(() => false);
    await svc.fail('a', 'a', 'x', day(0));
    await svc.fail('a', 'a', 'x', day(1));
    await svc.ok('a');
    await svc.fail('a', 'a', 'x', day(2));
    expect(rows.get('a')?.days).toBe(1);
    await svc.fail('a', 'a', 'x', day(3));
    await svc.fail('a', 'a', 'x', day(4));
    await svc.flush(day(4));
    expect(sent).toHaveLength(0);
    expect(rows.get('a')?.alertedAt).toBeNull();
    expect(await svc.failing(day(4))).toHaveLength(1);
    // 감시 차례가 지난 출처는 여드레 뒤 목록에서 빠진다
    expect(await svc.failing(day(14))).toHaveLength(0);
  });

  it('a failed news step goes to the three-day count, other failed steps alert at once as before', async () => {
    const { svc, sent, notifier, rows } = setup();
    const s = new DailyJobsScheduler(
      notifier as never,
      undefined,
      undefined,
      svc,
    );
    const run = (name: string) =>
      s.runAll([{ name, entry: 'x' }], (st) =>
        Promise.resolve({
          name: st.name,
          ok: false,
          code: 1,
          ms: 1,
          tail: 'x',
        }),
      );
    await run('collect:news');
    expect(sent).toHaveLength(0);
    expect(rows.get('news')?.days).toBe(1);
    await run('collect:research');
    expect(sent).toHaveLength(1);
  });
});

describe('PDF 점검 (■5)', () => {
  it('runs once, marks itself before it starts, and never extracts tables', async () => {
    const rows: Array<Record<string, unknown>> = [];
    const repo = {
      count: () => Promise.resolve(rows.length),
      insert: (r: Record<string, unknown>) => Promise.resolve(rows.push(r)),
      update: (_: unknown, u: object) =>
        Promise.resolve(Object.assign(rows[0], u)),
    };
    let marked = -1;
    const extractAll = jest.fn();
    const pdf = {
      extractAll,
      health: () => {
        marked = rows.length;
        return Promise.resolve({
          ok: true,
          python: { version: 'Python 3' },
          pdfplumber: { version: '0.11' },
          sources: [
            {
              id: 'kcgp_youth',
              rounds: [{ period: '2024', resolvedUrl: null, reason: '없음' }],
            },
          ],
        });
      },
    };
    const s = new IndicatorsScheduler({} as never, pdf as never, repo as never);
    expect(await s.checkOnce()).toBe(true);
    expect(marked).toBe(1);
    expect(rows[0].counts).toMatchObject({
      ok: true,
      rounds: [{ period: '2024', found: false }],
    });
    expect(await s.checkOnce()).toBe(false);
    expect(extractAll).not.toHaveBeenCalled();
  });
});

describe('migration · 2026 값 (■1)', () => {
  const read = (f: string) =>
    JSON.parse(
      readFileSync(join(__dirname, 'indicators/seed', f), 'utf8'),
    ) as IndicatorDataFile;

  it('the method text in the data files is the old text plus what the migration adds', () => {
    for (const f of ['kocca-game.data.json', 'kcgp-youth.data.json'])
      for (const i of read(f).indicators) {
        const m = METHOD_2026[i.code];
        if (!m) continue;
        expect(i.methodNote?.endsWith(m.note)).toBe(true);
        expect(i.breakYears).toEqual(m.to);
      }
  });

  it('the two 2026 values carry page, wording and the basis of that year, and fit the column', () => {
    const at = (f: string, code: string) => {
      const file = read(f);
      const i = file.indicators.find((x) => x.code === code)!;
      const r = resolveObservation(
        file,
        i,
        i.observations.find((o) => o.period === '2026')!,
      );
      if (!r.ok) throw new Error(r.reason);
      return r.row;
    };
    const g = at('kocca-game.data.json', 'kocca_game_usage_rate');
    expect(g.value).toBe('48.2');
    expect(g.note).toMatch(/이 해의 대상 10~69세.*p\.19/);
    const y = at('kcgp-youth.data.json', 'kcgp_youth_v2');
    expect(y.value).toBe('4.9');
    expect(y.note).toMatch(/한 가지 이상 경험한 학생.*21쪽.*p\.33/);
    for (const r of [g, y]) expect(r.note!.length).toBeLessThan(300);
  });

  it('adds only; never writes a value', async () => {
    const sql: string[] = [];
    await new ProvisionalAndWatchFailures1789300000000().up({
      query: (q: string) => Promise.resolve(sql.push(q)),
    } as unknown as QueryRunner);
    expect(sql.join('\n')).not.toMatch(/DROP|DELETE|SET "value"/);
  });
});
