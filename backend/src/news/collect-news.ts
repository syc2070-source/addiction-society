/**
 * 중독뉴스 기사 받아 두기 (SOC-ADDICT-8 ■3 · ■4) — 04:00 회차와 13:30 회차가 돌린다.
 * (중독뉴스는 낮 12:15~12:30 에 기사를 모은다.)
 *
 * 실행: npm run collect:news
 * 공개 문을 GET 으로만 읽는다(열쇠 0 · 기사 글을 만들거나 옮기지 않음). 한 회차에 부르는 것:
 *   주요 뉴스 1 + 최근 기사 목록 1 + 나라별 수 1 + 기사 수가 바뀐 나라와 오늘이 제 날인 나라마다 1
 *   (이레에 한 번 · 나라마다 다른 날 · 첫 회는 기사 있는 나라 모두)
 *   + 목록에 없는 기사 낱개(많아야 LOOKUP_MAX).
 * 사이트는 이 표만 읽는다 — 손님이 와도 중독뉴스를 부르지 않는다.
 * 못 받은 묶음은 건드리지 않아 마지막 것이 날짜와 함께 남는다.
 * 수: inserted = 새 묶음 · updated = 갈아 끼운 묶음 · skipped = 그대로 둔 나라.
 */
import 'reflect-metadata';
import { AppDataSource } from '../data-source';
import { printJobCounts } from '../common/job-counts';
import { DEFAULT_NEWS_API_URL } from '../sources/broadcast.util';
import { NewsSnapshot } from './entities/news-snapshot.entity';
import {
  countriesToFetch,
  countryLines,
  homeLines,
  toArticles,
  toCountryCounts,
  type NewsArticle,
} from './news.util';

export const LATEST_LIMIT = 1000;
export const COUNTRY_DAYS = 90;
export const LOOKUP_MAX = 40;
const GAP_MS = 250;

export const HOME_KEY = 'home';
export const COUNTRY_PREFIX = 'country:';

type GetJson = (path: string) => Promise<unknown>;

export interface SnapshotStore {
  all(): Promise<NewsSnapshot[]>;
  put(row: NewsSnapshot): Promise<unknown>;
  remove(keys: string[]): Promise<unknown>;
}

export interface CollectResult {
  calls: number;
  homeOk: boolean;
  /** 나라별 수를 읽었나 — 못 읽으면 나라 칸이 모두 그대로 남는다 */
  countriesOk: boolean;
  inserted: number;
  updated: number;
  kept: number;
  removed: number;
  failed: string[];
}

export async function collectNews(
  getJson: GetJson,
  store: SnapshotStore,
  now: Date = new Date(),
  gapMs = GAP_MS,
): Promise<CollectResult> {
  const res: CollectResult = {
    calls: 0,
    homeOk: false,
    countriesOk: false,
    inserted: 0,
    updated: 0,
    kept: 0,
    removed: 0,
    failed: [],
  };
  const call = async (path: string): Promise<unknown> => {
    if (res.calls > 0 && gapMs > 0)
      await new Promise((r) => setTimeout(r, gapMs));
    res.calls++;
    try {
      return await getJson(path);
    } catch (e: unknown) {
      res.failed.push(`${path} ${e instanceof Error ? e.message : String(e)}`);
      return null;
    }
  };

  const stored = new Map((await store.all()).map((r) => [r.key, r]));
  const put = async (key: string, payload: Record<string, unknown>) => {
    await store.put({ key, payload, fetchedAt: now });
    if (stored.has(key)) res.updated++;
    else res.inserted++;
  };

  const latest = toArticles(
    await call(`/articles/latest?limit=${LATEST_LIMIT}`),
  );
  // 목록을 못 읽었거나 비었으면 여기서 멈춘다 — 마지막 것을 그대로 둔다
  if (latest.length === 0) return res;
  const top = toArticles(await call('/articles/top'));
  const byId = new Map<number, NewsArticle>();
  for (const a of [...top, ...latest]) byId.set(a.id, a);

  const topIds = new Set(top.map((a) => a.id));
  const all = [...byId.values()];
  const ko = homeLines(all, topIds, 'ko');
  if (ko.length > 0) {
    await put(HOME_KEY, { ko, en: homeLines(all, topIds, 'en') });
    res.homeOk = true;
  }

  const counts = toCountryCounts(
    await call(`/articles/countries?days=${COUNTRY_DAYS}`),
  );
  if (counts.length === 0) return res;
  res.countriesOk = true;
  const storedCountries = new Map(
    [...stored.values()]
      .filter((r) => r.key.startsWith(COUNTRY_PREFIX))
      .map((r) => [
        r.key.slice(COUNTRY_PREFIX.length),
        { total: Number(r.payload.total ?? -1), fetchedAt: r.fetchedAt },
      ]),
  );
  const todo = countriesToFetch(counts, storedCountries, now);
  res.kept = counts.length - todo.length;
  const countOf = new Map(counts.map((c) => [c.iso3, c.count]));
  let lookups = 0;
  for (const iso3 of todo) {
    const body = (await call(
      `/articles/country/${iso3}?days=${COUNTRY_DAYS}&page=1`,
    )) as { items?: unknown } | null;
    if (!Array.isArray(body?.items)) continue;
    const ids = body.items
      .map((x) => (x as { id?: unknown } | null)?.id)
      .filter((x): x is number => typeof x === 'number');
    // 목록(최근 1,000건)보다 오래된 기사는 낱개로 확인한다 — 다섯 줄이 찰 때까지만
    let incomplete = false;
    for (const id of ids) {
      if (countryLines(ids, byId, 'ko').length >= 5) break;
      if (byId.has(id)) continue;
      if (lookups >= LOOKUP_MAX) {
        incomplete = true;
        break;
      }
      lookups++;
      const failedBefore = res.failed.length;
      const [a] = toArticles([await call(`/articles/${id}`)]);
      if (a) byId.set(id, a);
      // 404 는 내려간 기사 — 그 밖의 실패는 「모름」이다
      else if (
        res.failed.length > failedBefore &&
        !/HTTP 404/.test(res.failed[res.failed.length - 1])
      )
        incomplete = true;
    }
    // 다 확인하지 못했으면 마지막 것을 덮지 않는다(다음 회차에 다시)
    if (incomplete && storedCountries.has(iso3)) {
      res.kept++;
      continue;
    }
    await put(`${COUNTRY_PREFIX}${iso3}`, {
      // 덜 확인한 첫 묶음은 수를 -1 로 적어 다음 회차에 다시 받는다
      total: incomplete ? -1 : (countOf.get(iso3) ?? ids.length),
      ko: countryLines(ids, byId, 'ko'),
      en: countryLines(ids, byId, 'en'),
    });
  }
  // 90일 안에 기사가 없어진 나라는 칸을 내린다(나라별 수를 읽은 회차에만)
  const gone = [...storedCountries.keys()].filter((c) => !countOf.has(c));
  if (gone.length > 0) {
    await store.remove(gone.map((c) => `${COUNTRY_PREFIX}${c}`));
    res.removed = gone.length;
  }
  return res;
}

async function main() {
  const base = (
    process.env.ADDICTION_NEWS_API_URL?.trim() || DEFAULT_NEWS_API_URL
  ).replace(/\/+$/, '');
  await AppDataSource.initialize();
  const repo = AppDataSource.getRepository(NewsSnapshot);
  const res = await collectNews(
    async (path) => {
      const r = await fetch(`${base}${path}`, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(60_000),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    },
    {
      all: () => repo.find(),
      put: (row) => repo.save(row),
      remove: (keys) => repo.delete(keys),
    },
  );
  console.log(
    `[collect:news] 부름 ${res.calls}번 · 대문 ${res.homeOk ? '갈아 끼움' : '그대로(못 받음)'} · ` +
      `새 묶음 ${res.inserted} · 갈아 끼움 ${res.updated} · 그대로 둔 나라 ${res.kept} · 내린 나라 ${res.removed}` +
      (res.failed.length ? ` · 못 읽음 ${res.failed.join(' | ')}` : ''),
  );
  printJobCounts({
    inserted: res.inserted,
    updated: res.updated,
    skipped: res.kept,
  });
  await AppDataSource.destroy();
  // 못 받은 것은 회차 실패로 남긴다 — 사흘 잇달으면 알린다(watch-health)
  if (!res.homeOk || !res.countriesOk) process.exit(1);
}

if (require.main === module) {
  main().catch((e) => {
    console.error('[collect:news] 실패:', e);
    process.exit(1);
  });
}
