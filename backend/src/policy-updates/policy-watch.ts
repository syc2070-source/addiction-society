import { createHash } from 'node:crypto';
import { load } from 'cheerio';
import { isUsable, kstDay, type NewsArticle } from '../news/news.util';

/** 「09:00 발표 감시」가 날마다 보는 공식 화면(SOC-ADDICT-12 ■5) — 읽는 규칙만. 망 · DB 없음. */
export interface PolicyPage {
  key: string;
  label: string;
  org: string;
  url: string;
  read: (html: string) => PageState | null;
}
export interface PageState {
  /** 견줄 값 — 이것이 바뀔 때만 알린다 */
  value: string;
  /** 사람이 읽을 한 줄 */
  text: string;
  date: string | null;
}

const ymd = (s: string | undefined) =>
  s && /^\d{8}$/.test(s)
    ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6)}`
    : null;

/** 국가법령정보센터의 법령 화면 — 지금 법의 공포번호와 공포일 */
export function readLaw(html: string): PageState | null {
  const $ = load(html);
  const v = (id: string) => $(`input#${id}`).first().attr('value')?.trim();
  const name = v('lsNm');
  const no = v('ancNo');
  const day = ymd(v('ancYd'));
  if (!name || !no || !day) return null;
  return {
    value: `${no}|${day}`,
    text: `${name} (법률 제${no}호, ${day} 공포)`,
    date: day,
  };
}

/** 보건복지부 「중독관리통합지원센터 운영 및 현황」 — 센터 표의 글과 그 수 */
export function readCenters(html: string): PageState | null {
  const $ = load(html);
  const table = $('table')
    .filter((_, el) => /센터명/.test($(el).find('th').text()))
    .filter((_, el) => $(el).text().includes('중독관리통합지원센터'))
    .first();
  const rows = table
    .find('tr')
    .toArray()
    .map((tr) => $(tr).find('td').text().replace(/\s+/g, ''))
    .filter(Boolean);
  if (rows.length < 20) return null;
  return {
    value: `${rows.length}|${createHash('sha256').update(rows.join('\n')).digest('hex').slice(0, 16)}`,
    text: `중독관리통합지원센터 현황 (${rows.length}곳)`,
    date: null,
  };
}

const law = (key: string, label: string, path: string): PolicyPage => ({
  key: `law:${key}`,
  label,
  org: '국가법령정보센터',
  url: `https://www.law.go.kr/${encodeURIComponent('법령')}/${encodeURIComponent(path)}`,
  read: readLaw,
});

export const POLICY_PAGES: PolicyPage[] = [
  law(
    'mental-health',
    '정신건강복지법',
    '정신건강증진및정신질환자복지서비스지원에관한법률',
  ),
  law('health-promotion', '국민건강증진법', '국민건강증진법'),
  law('narcotics', '마약류 관리에 관한 법률', '마약류관리에관한법률'),
  law('gambling', '사행산업통합감독위원회법', '사행산업통합감독위원회법'),
  law('digital', '지능정보화 기본법', '지능정보화기본법'),
  {
    key: 'page:mohw-centers',
    label: '중독관리통합지원센터 현황',
    org: '보건복지부',
    url: 'https://www.mohw.go.kr/menu.es?mid=a10706040400',
    read: readCenters,
  },
];

const DAY_MS = 24 * 3600_000;
/** 월요일마다 모으므로 이레보다 조금 넉넉히 본다(같은 기사는 열쇠로 한 번만 들어간다) */
export const NEWS_DAYS = 9;

/** 중독뉴스의 「중독정책」 기사 가운데 우리나라 것 — 같은 사건으로 묶인 기사는 하나만 */
export function policyNews(all: NewsArticle[], now: Date): NewsArticle[] {
  const seen = new Set<string>();
  const since = now.getTime() - NEWS_DAYS * DAY_MS;
  return all.filter((a) => {
    if (a.category !== '중독정책' || a.isForeign || !isUsable(a)) return false;
    const t = Date.parse(a.createdAt);
    if (!Number.isFinite(t) || t < since) return false;
    const keys = [a.sourceUrl!, a.title];
    if (a.clusterId != null) keys.push(`c${a.clusterId}`);
    if (keys.some((k) => seen.has(k))) return false;
    keys.forEach((k) => seen.add(k));
    return true;
  });
}

export const newsDay = (a: NewsArticle) =>
  kstDay(a.publishedAt) || kstDay(a.createdAt) || null;

/** 정부 원문 주소인가 — 정부 · 국회 · 법원 누리집만 */
export function isOfficialUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return (
      /^https?:$/.test(u.protocol) &&
      !u.username &&
      /(^|\.)(go\.kr|korea\.kr|assembly\.kr|scourt\.go\.kr)$/.test(u.hostname)
    );
  } catch {
    return false;
  }
}
