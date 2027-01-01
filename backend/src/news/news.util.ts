/**
 * 중독뉴스 공개 문에서 받은 기사를 고르는 규칙 (SOC-ADDICT-8 ■3 · ■4). 읽기 · DB · 시계 없음.
 *
 * 받는 것은 공개된 기사뿐: 보관된 것(judgeStatus intake_archived) · 둘째 수집기(origin statory) ·
 * 방송(대문의 「최근 발표·방송」에 이미 있음)은 뺀다.
 * 영어 화면에는 원문 제목이 영어인 해외 기사만 싣는다 — 문의 lang 은 「한국어가 아님」만 말해
 * 스페인어 · 스웨덴어 제목도 'en' 으로 나온다. 번역하지 않고 제목으로 가린다.
 */
export interface NewsArticle {
  id: number;
  title: string;
  originalTitle: string | null;
  category: string | null;
  source: string | null;
  sourceUrl: string | null;
  origin: string | null;
  isForeign: boolean;
  judgeStatus: string | null;
  sourceType: string | null;
  scale: string | null;
  createdAt: string;
  publishedAt: string | null;
  clusterId: number | string | null;
}

/** 화면에 내주는 한 줄 */
export interface NewsLine {
  id: number;
  title: string;
  source: string | null;
  /** YYYY-MM-DD(KST) — 기사 날짜 · 없으면 중독뉴스에 실린 날 */
  date: string;
  /** 분야 부호: policy · substance · recovery · gambling · digital */
  field: string | null;
  url: string;
  /** 주요 뉴스였는지 */
  top?: boolean;
}

export const FIELD_BY_CATEGORY: Record<string, string> = {
  중독정책: 'policy',
  '알코올·약물중독': 'substance',
  '중독사회와 회복': 'recovery',
  도박중독: 'gambling',
  '게임·디지털중독': 'digital',
};

/** 대문 칸에 올리는 분야(주요 뉴스는 분야와 무관) */
const HOME_CATEGORIES = new Set(['중독정책', '중독사회와 회복']);

/** 대문 묶음의 줄 수 — 화면은 다섯 줄 · 남는 것은 겹친 줄을 뺀 자리를 채운다 */
export const HOME_KEEP = 15;
export const COUNTRY_KEEP = 5;

const HANGUL = /[ᄀ-ᇿ㄰-㆏가-힯]/;

const str = (v: unknown): string | null =>
  typeof v === 'string' && v.trim() ? v.trim() : null;

const httpUrl = (v: unknown): string | null => {
  const s = str(v);
  return s && /^https?:\/\//i.test(s) ? s : null;
};

export function toArticles(body: unknown): NewsArticle[] {
  const list: unknown[] = Array.isArray(body)
    ? body
    : Array.isArray((body as { items?: unknown[] } | null)?.items)
      ? (body as { items: unknown[] }).items
      : [];
  const out: NewsArticle[] = [];
  for (const x of list) {
    const o = (x ?? {}) as Record<string, unknown>;
    const title = str(o.title);
    if (typeof o.id !== 'number' || !title) continue;
    out.push({
      id: o.id,
      title,
      originalTitle: str(o.originalTitle),
      category: str(o.category),
      source: str(o.source),
      sourceUrl: httpUrl(o.sourceUrl),
      origin: str(o.origin),
      isForeign: o.isForeign === true,
      judgeStatus: str(o.judgeStatus),
      sourceType: str(o.sourceType),
      scale: str(o.scale),
      createdAt: str(o.createdAt) ?? '',
      publishedAt: str(o.publishedAt),
      clusterId: (o.clusterId as number | string | null) ?? null,
    });
  }
  return out;
}

export const isUsable = (a: NewsArticle): boolean =>
  !!a.sourceUrl &&
  a.judgeStatus !== 'intake_archived' &&
  a.origin !== 'statory' &&
  !/broadcast|youtube/i.test(a.sourceType ?? '') &&
  !/^https?:\/\/([a-z]+\.)?(youtube\.com|youtu\.be)\//i.test(a.sourceUrl);

/** ISO 시각 → KST 날짜. 날짜만 온 글은 그대로 */
export function kstDay(iso: string | null): string {
  if (!iso) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const t = Date.parse(iso);
  return Number.isFinite(t)
    ? new Date(t + 9 * 3600_000).toISOString().slice(0, 10)
    : '';
}

const EN_WORDS = new Set(
  (
    'the of to in for and on with as is are be was were has have will can may not no an by at from how why what who where when ' +
    'its his her their your our new over after before more than says say said about amid against into up out off ' +
    'addiction addicts gambling betting casino drug drugs alcohol drinking smoking vaping vape tobacco nicotine opioid overdose recovery ' +
    'treatment rehab health ban bans law laws police youth teen teens children study report warns calls launches opens rises falls'
  ).split(' '),
);
const OTHER_WORDS = new Set(
  (
    'de la el los las del y en para por con una un que se su al lo como más entre contra sobre ' +
    'der die das und ist im mit von für auf nicht zu den dem ein eine gegen ' +
    'le les des du et au aux pour dans sur est une qui pas avec ' +
    'di il che per della dei nel sono gli alla ' +
    'da do dos das em não uma com ao ' +
    'och att för med av som till på är ett inte mot vill ' +
    'het een van voor op niet met zijn ' +
    'yang dan untuk dengan dari ini tidak karena pada narkoba ' +
    'ng sa mga ang và của các cho'
  ).split(' '),
);

/** 영어 제목인가 — 한글 · 다른 글자가 없고, 영어 낱말이 다른 말의 낱말보다 많을 때만 */
export function isEnglishTitle(s: string | null): s is string {
  if (!s || HANGUL.test(s)) return false;
  // 라틴 글자가 아닌 글자(한자 · 키릴 · 아랍 · 베트남어 성조 글자)가 있으면 아님
  // 영어 제목에도 드는 글자(é · ʻ)는 둔다
  if (/[^\p{Script=Latin}\p{N}\p{P}\p{S}\p{Z}ʻ]/u.test(s)) return false;
  if (/[\u1ea0-\u1ef9ăđơư]/i.test(s)) return false;
  let en = 0;
  let other = 0;
  for (const w of s.split(/[^\p{L}]+/u)) {
    const k = w.toLowerCase();
    if (EN_WORDS.has(k)) en++;
    // 첫 글자가 큰 것(Las Vegas · De Niro · LA)은 이름일 수 있어 세지 않는다
    else if (w === k && OTHER_WORDS.has(k)) other++;
  }
  return en > 0 && en > other;
}

/** 「제목 - 매체」 꼴에서 매체 꼬리를 뗀다(매체는 따로 적는다) */
export function cleanTitle(title: string, source: string | null): string {
  if (!source) return title;
  const tail = ` - ${source}`;
  return title.endsWith(tail) && title.length > tail.length
    ? title.slice(0, -tail.length).trim()
    : title;
}

const lineOf = (
  a: NewsArticle,
  locale: 'ko' | 'en',
  extra: Partial<NewsLine> = {},
): NewsLine | null => {
  const day = kstDay(a.publishedAt) || kstDay(a.createdAt);
  if (!a.sourceUrl || !day) return null;
  const base = {
    id: a.id,
    date: day,
    field: FIELD_BY_CATEGORY[a.category ?? ''] ?? null,
    url: a.sourceUrl,
    ...extra,
  };
  if (locale === 'ko') {
    return { ...base, title: cleanTitle(a.title, a.source), source: a.source };
  }
  if (!a.isForeign || !isEnglishTitle(a.originalTitle)) return null;
  return {
    ...base,
    title: cleanTitle(a.originalTitle, a.source),
    source: a.source && !HANGUL.test(a.source) ? a.source : null,
  };
};

/**
 * 대문 묶음 — 주요 뉴스 + 정책 + 회복 가운데 새 것.
 * 차례: 중독뉴스에 실린 날(KST) 내림(주요 뉴스는 하루 더 새 것으로 친다) → 주요 뉴스 → 알림(notice)이 아닌 것 → 새 것.
 * 같은 사건으로 묶인 기사(clusterId)는 한 줄 · 한 매체는 두 줄까지(한 매체가 다섯 줄을 다 채우지 않게).
 */
export function homeLines(
  latest: NewsArticle[],
  topIds: ReadonlySet<number>,
  locale: 'ko' | 'en',
  keep = HOME_KEEP,
): NewsLine[] {
  const rank = (a: NewsArticle) => {
    const t = Date.parse(a.createdAt) + (topIds.has(a.id) ? 24 * 3600_000 : 0);
    return Number.isFinite(t) ? kstDay(new Date(t).toISOString()) : '';
  };
  const perSource = new Map<string, number>();
  const pool = latest
    .filter(isUsable)
    .filter((a) => topIds.has(a.id) || HOME_CATEGORIES.has(a.category ?? ''))
    .sort(
      (a, b) =>
        rank(b).localeCompare(rank(a)) ||
        Number(topIds.has(b.id)) - Number(topIds.has(a.id)) ||
        Number(a.scale === 'notice') - Number(b.scale === 'notice') ||
        b.createdAt.localeCompare(a.createdAt) ||
        b.id - a.id,
    );
  const out: NewsLine[] = [];
  const seen = new Set<string>();
  for (const a of pool) {
    const line = lineOf(a, locale, topIds.has(a.id) ? { top: true } : {});
    if (!line) continue;
    const keys = [line.url, line.title];
    if (a.clusterId != null) keys.push(`c${a.clusterId}`);
    if (keys.some((k) => seen.has(k))) continue;
    const n = perSource.get(a.source ?? '') ?? 0;
    if (a.source && n >= 2) continue;
    perSource.set(a.source ?? '', n + 1);
    keys.forEach((k) => seen.add(k));
    out.push(line);
    if (out.length >= keep) break;
  }
  return out;
}

/**
 * 나라 묶음 — 나라 문이 준 차례(새 것부터) 그대로 · 목록(latest)에서 찾은 기사만 싣는다.
 * 나라 문에는 보관 · 수집기 칸이 없어, 목록에서 못 찾은 기사는 가려낼 수 없으므로 싣지 않는다.
 */
export function countryLines(
  ids: readonly number[],
  byId: ReadonlyMap<number, NewsArticle>,
  locale: 'ko' | 'en',
  keep = COUNTRY_KEEP,
): NewsLine[] {
  const out: NewsLine[] = [];
  const seen = new Set<string>();
  for (const id of ids) {
    const a = byId.get(id);
    const line = a && isUsable(a) ? lineOf(a, locale) : null;
    if (!line || seen.has(line.url) || seen.has(line.title)) continue;
    seen.add(line.url);
    seen.add(line.title);
    out.push(line);
  }
  return out.sort((a, b) => b.date.localeCompare(a.date)).slice(0, keep);
}

export interface CountryCount {
  iso3: string;
  count: number;
}

export function toCountryCounts(body: unknown): CountryCount[] {
  const list = (body as { countries?: unknown } | null)?.countries;
  if (!Array.isArray(list)) return [];
  return list.flatMap((x) => {
    const o = (x ?? {}) as Record<string, unknown>;
    return typeof o.iso3 === 'string' &&
      /^[A-Z]{3}$/.test(o.iso3) &&
      typeof o.count === 'number'
      ? [{ iso3: o.iso3, count: o.count }]
      : [];
  });
}

const DAY_MS = 24 * 3600_000;
/** 제 날을 놓쳤을 때(회차 실패) 그래도 다시 받는 나이 */
export const COUNTRY_MAX_AGE_MS = 10 * DAY_MS;

/**
 * 나라마다 다시 받는 날(0~6) — 이레에 한 번, 나라마다 다른 날 (SOC-ADDICT-9 ■0).
 * 「받은 지 7일」로 세면 첫 회에 함께 받은 54곳이 이레 뒤 한 회차에 몰린다.
 */
export const refreshSlot = (iso3: string): number =>
  [...iso3].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 1009, 7) % 7;

/** 한국 날짜의 차례 수(하루에 1씩) */
const kstDayNumber = (d: Date) =>
  Math.floor((d.getTime() + 9 * 3600_000) / DAY_MS);

/** 나라 묶음을 다시 받을 때 — 없거나, 수가 바뀌었거나, 그 나라의 날이거나(하루 한 번), 너무 오래됐을 때만 */

export function countriesToFetch(
  counts: CountryCount[],
  stored: ReadonlyMap<string, { total: number; fetchedAt: Date }>,
  now: Date,
): string[] {
  return counts
    .filter((c) => {
      const s = stored.get(c.iso3);
      if (!s || s.total !== c.count) return true;
      const age = now.getTime() - s.fetchedAt.getTime();
      return (
        age > COUNTRY_MAX_AGE_MS ||
        (age > DAY_MS / 2 && kstDayNumber(now) % 7 === refreshSlot(c.iso3))
      );
    })
    .map((c) => c.iso3);
}
