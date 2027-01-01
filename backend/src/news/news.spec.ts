import { readFileSync } from 'fs';
import { join } from 'path';
import {
  DailyJobsScheduler,
  FIRST_RUN_STEPS,
  NEWS_STEPS,
} from '../scheduler/daily-jobs.scheduler';
import { collectNews } from './collect-news';
import type { NewsSnapshot } from './entities/news-snapshot.entity';
import {
  cleanTitle,
  countriesToFetch,
  homeLines,
  isEnglishTitle,
  isUsable,
  toArticles,
} from './news.util';

const art = (id: number, over: Record<string, unknown> = {}) => ({
  id,
  title: `제목 ${id}`,
  originalTitle: `제목 ${id}`,
  category: '중독정책',
  source: `매체${id}`,
  sourceUrl: `https://news.test/${id}`,
  origin: 'crawler',
  isForeign: false,
  judgeStatus: null,
  sourceType: 'aggregator',
  scale: null,
  createdAt: '2026-12-31T03:20:00.000Z',
  publishedAt: '2026-12-31T00:00:00.000Z',
  clusterId: null,
  ...over,
});

const memory = (rows: NewsSnapshot[] = []) => {
  const m = new Map(rows.map((r) => [r.key, r]));
  return {
    m,
    all: () => Promise.resolve([...m.values()]),
    put: (r: NewsSnapshot) => Promise.resolve(m.set(r.key, r)),
    remove: (keys: string[]) =>
      Promise.resolve(keys.forEach((k) => m.delete(k))),
  };
};

describe('news rules (SOC-ADDICT-8 ■3 · ■4)', () => {
  it('drops archived articles, the second collector, and broadcasts', () => {
    const [ok, archived, second, tube, noUrl] = toArticles([
      art(1),
      art(2, { judgeStatus: 'intake_archived' }),
      art(3, { origin: 'statory' }),
      art(4, { sourceUrl: 'https://www.youtube.com/watch?v=a' }),
      art(5, { sourceUrl: 'javascript:alert(1)' }),
    ]);
    expect([ok, archived, second, tube, noUrl].map(isUsable)).toEqual([
      true,
      false,
      false,
      false,
      false,
    ]);
  });

  it('keeps only titles that are really English', () => {
    for (const s of [
      'Your insurer denied rehab. Here’s how to fight it',
      'Hawaiʻi expands free quitting resources to address concerns over nicotine',
      'Las Vegas casino opens recovery clinic',
      'Kuwait to ban nicotine pouches from 1 January 2027',
    ])
      expect([s, isEnglishTitle(s)]).toEqual([s, true]);
    for (const s of [
      'Argentina y Chile ponen límites a las apuestas online con dos leyes muy distintas',
      'Domare vill stoppa nedklassning av cannabis',
      'Las salas de consumo supervisado podrían reducir los daños asociados',
      '澳門 casino ban',
      '도박 중독 ban',
      null,
    ])
      expect([s, isEnglishTitle(s)]).toEqual([s, false]);
  });

  it('cuts only a trailing outlet name that equals the source', () => {
    expect(cleanTitle('A clinic opens - KOKI FOX 23', 'KOKI FOX 23')).toBe(
      'A clinic opens',
    );
    expect(cleanTitle('A - B', 'C')).toBe('A - B');
  });

  it('home: newest first, top counts a day newer, one line per event, two per outlet, only policy · recovery · top', () => {
    const list = toArticles([
      art(1, { createdAt: '2026-12-30T03:00:00Z' }),
      art(2, { createdAt: '2026-12-31T03:00:00Z', clusterId: 7 }),
      art(3, { createdAt: '2026-12-31T04:00:00Z', clusterId: 7 }),
      art(4, { createdAt: '2026-12-30T05:00:00Z', category: '도박중독' }),
      art(5, { createdAt: '2026-12-31T05:00:00Z', category: '도박중독' }),
      art(6, { createdAt: '2026-12-29T01:00:00Z', source: 'S' }),
      art(7, { createdAt: '2026-12-29T02:00:00Z', source: 'S' }),
      art(8, { createdAt: '2026-12-29T03:00:00Z', source: 'S' }),
    ]);
    const ids = homeLines(list, new Set([4]), 'ko').map((x) => x.id);
    // 4(주요 · 하루 더) → 3(같은 사건 2 는 빠짐) → 1 → 8 · 7(S 는 두 줄까지) · 5 는 도박이라 없음
    expect(ids).toEqual([4, 3, 1, 8, 7]);
  });

  it('asks again only for countries whose count changed or whose copy is older than 7 days', () => {
    const now = new Date('2027-01-02T00:00:00Z');
    const d = (s: string) => new Date(s);
    expect(
      countriesToFetch(
        [
          { iso3: 'KOR', count: 10 },
          { iso3: 'USA', count: 5 },
          { iso3: 'GBR', count: 3 },
          { iso3: 'VNM', count: 1 },
        ],
        new Map([
          ['KOR', { total: 10, fetchedAt: d('2027-01-01T00:00:00Z') }],
          ['USA', { total: 4, fetchedAt: d('2027-01-01T00:00:00Z') }],
          ['GBR', { total: 3, fetchedAt: d('2026-12-20T00:00:00Z') }],
        ]),
        now,
      ),
    ).toEqual(['USA', 'GBR', 'VNM']);
  });
});

describe('collectNews', () => {
  const pages: Record<string, unknown> = {
    '/articles/latest?limit=1000': [
      art(1),
      art(2, {
        isForeign: true,
        originalTitle: 'New law on vaping - BBC',
        source: 'BBC',
      }),
    ],
    '/articles/top': [art(1)],
    '/articles/countries?days=90': { countries: [{ iso3: 'GBR', count: 2 }] },
    '/articles/country/GBR?days=90&page=1': { items: [{ id: 2 }, { id: 99 }] },
    '/articles/99': art(99, { judgeStatus: 'intake_archived' }),
  };
  const get = (p: string) =>
    p in pages ? Promise.resolve(pages[p]) : Promise.reject(new Error('404'));

  it('stores home and country bundles; an article the list does not know is checked and dropped when archived', async () => {
    const s = memory();
    const r = await collectNews(get, s, new Date(), 0);
    expect(r).toMatchObject({
      calls: 5,
      homeOk: true,
      inserted: 2,
      failed: [],
    });
    expect(s.m.get('home')?.payload).toMatchObject({
      ko: [{ id: 1, top: true }, { id: 2 }],
      en: [{ id: 2, title: 'New law on vaping', source: 'BBC' }],
    });
    expect(s.m.get('country:GBR')?.payload).toMatchObject({
      total: 2,
      ko: [{ id: 2 }],
      en: [{ id: 2 }],
    });
    // 다음 회차: 수가 그대로면 나라를 다시 부르지 않는다
    expect((await collectNews(get, s, new Date(), 0)).calls).toBe(3);
  });

  it('does not overwrite a country when a single article could not be checked; a removed article (404) is not a failure', async () => {
    const s = memory();
    await collectNews(get, s, new Date('2027-01-01T00:00:00Z'), 0);
    const before = JSON.stringify(s.m.get('country:GBR'));
    const changed = (error: string) => (p: string) =>
      p === '/articles/countries?days=90'
        ? Promise.resolve({ countries: [{ iso3: 'GBR', count: 3 }] })
        : p === '/articles/99'
          ? Promise.reject(new Error(error))
          : get(p);
    const later = new Date('2027-01-02T00:00:00Z');
    await collectNews(changed('HTTP 503'), s, later, 0);
    expect(JSON.stringify(s.m.get('country:GBR'))).toBe(before);
    await collectNews(changed('HTTP 404'), s, later, 0);
    expect(s.m.get('country:GBR')?.payload.total).toBe(3);
    // 처음부터 덜 확인했으면 다음 회차에 다시 받는다
    const fresh = memory();
    await collectNews(changed('HTTP 503'), fresh, later, 0);
    expect(fresh.m.get('country:GBR')?.payload.total).toBe(-1);
  });

  it('keeps the last copy and its date when the news site cannot be read', async () => {
    const s = memory();
    await collectNews(get, s, new Date('2027-01-01T00:00:00Z'), 0);
    const before = JSON.stringify([...s.m.values()]);
    const r = await collectNews(
      () => Promise.reject(new Error('down')),
      s,
      new Date('2027-01-02T00:00:00Z'),
      0,
    );
    expect(r.homeOk).toBe(false);
    expect(JSON.stringify([...s.m.values()])).toBe(before);
  });
});

describe('schedule', () => {
  it('runs at 13:30 KST (after the noon collection) and once after boot when nothing is stored yet', async () => {
    expect(NEWS_STEPS.map((s) => s.name)).toEqual([
      'collect:news',
      'refresh:home',
    ]);
    expect(FIRST_RUN_STEPS.map((s) => s.name)).toEqual([
      'collect:indicators',
      'collect:news',
      'refresh:home',
    ]);
    const src = readFileSync(
      join(__dirname, '..', 'scheduler', 'daily-jobs.scheduler.ts'),
      'utf8',
    );
    expect(src).toContain(
      "@Cron('30 13 * * *', { name: 'middayNews', timeZone: 'Asia/Seoul' })",
    );
    for (const [n, ran] of [
      [0, true],
      [3, false],
    ] as const) {
      const s = new DailyJobsScheduler(
        { notifyText: jest.fn() } as never,
        undefined,
        { count: () => Promise.resolve(n) },
      );
      const run = jest.spyOn(s, 'runAll').mockResolvedValue([]);
      expect(await s.firstRun()).toBe(ran);
      expect(run).toHaveBeenCalledTimes(ran ? 1 : 0);
    }
  });
});
