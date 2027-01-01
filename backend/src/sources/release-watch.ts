import { load } from 'cheerio';
import type { LatestRelease } from './entities/source.entity';
import { KOCCA_GAME_BOARD_A8, KOCCA_GAME_URL_A8 } from './source-url-fixes';

/**
 * 지표가 걸린 조사의 「몇 년 결과까지 나왔나」 (SOC-ADDICT-8 ■2).
 *
 * 발표 감시(sources.scheduler)는 「바뀌었나」만 알고 몇 년 결과인지는 모르며, 예정일이 먼 출처는 읽지 않는다 —
 * 그래서 2026-12-29 청소년 도박 실태조사(예정 2월 · data.go.kr 만 봄)와 2026-12-22 게임 이용자 조사(이름 바뀜)를 놓쳤다.
 * 여기서는 기관의 게시판을 날마다 한 번 읽어 제목이 맞는 줄 가운데 가장 새 해를 찾는다.
 * 값을 읽거나 싣지 않는다 — 제목 · 날 · 주소만.
 *
 * 세계보건기구 · 유엔마약범죄사무소 지표는 넣지 않았다: 보고서 이름의 해와 값의 해가 달라(2026 보고서 = 2024 값)
 * 제목의 해로 「아직 안 옮긴 값」을 말할 수 없다.
 */
export interface ReleaseWatch {
  sourceId: string;
  url: string;
  row: string;
  title: string;
  date: string;
  /** 제목 꼴 — 첫 괄호가 조사 해 */
  match: string;
  /** 줄의 고리(href · onclick)에서 글 번호를 뽑아 주소를 짓는다. 없으면 href 그대로 */
  link?: { re: string; to: string };
  /**
   * 잠정 결과 뒤에 나오는 확정 통계집의 제목 꼴(같은 게시판). 제목에 해가 없어도 되도록
   * 「잠정 결과 발표보다 뒤에 올라온 것」을 그 해의 확정으로 읽는다(SOC-ADDICT-9 ■2).
   */
  finalMatch?: string;
  /** 다른 발표(월간)를 보는 출처에 얹힌 연간 조사 — 발간일 · 예정일 · 연대기는 건드리지 않는다 */
  yearOnly?: boolean;
}

/** 조사 이름이 들어 있어도 결과가 아닌 글 */
const NOT_RESULT =
  /공고|입찰|용역|모집|채용|발표회|개최|안내|착수|계획|설명회|공청회|토론회|의견|사전규격/;

export const RELEASE_WATCHES: readonly ReleaseWatch[] = [
  {
    sourceId: 'kdca_knhanes',
    url: 'https://www.kdca.go.kr/bbs/kdca/42/artclList.do?findType=sj&findWord=%EA%B5%AD%EB%AF%BC%EA%B1%B4%EA%B0%95%EC%98%81%EC%96%91%EC%A1%B0%EC%82%AC',
    row: 'table tbody tr',
    title: 'td.td-title strong',
    date: 'td.td-date',
    match: '(20\\d\\d)년 국민건강영양조사」?\\s*결과 발표',
    // 실측: 「국민건강영양조사·청소년건강행태조사 통계집 발간 및 원시자료 공개(12.31.수)」(2025-12-31 · 2024년 결과의 확정)
    finalMatch: '국민건강영양조사.*통계집.*(발간|공개)',
    link: {
      re: "jf_viewArtcl\\('kdca', '42', '(\\d+)'\\)",
      to: 'https://www.kdca.go.kr/bbs/kdca/42/$1/artclView.do',
    },
  },
  {
    sourceId: 'kcgp_youth',
    url: 'https://www.kcgp.or.kr/portal/bbs/B0000063/list.do?menuNo=200240',
    row: 'table tbody tr',
    title: 'td.title a',
    date: 'td.date',
    match: '^(20\\d\\d)년?\\s*청소년 도박\\s?(문제\\s?)?실태조사',
    link: {
      re: 'nttId=(\\d+)',
      to: 'https://www.kcgp.or.kr/portal/bbs/B0000063/view.do?nttId=$1&menuNo=200240',
    },
  },
  {
    sourceId: 'kocca_game',
    url: KOCCA_GAME_URL_A8,
    ...KOCCA_GAME_BOARD_A8,
    link: {
      re: 'view/B0000147/(\\d+)\\.do',
      to: 'https://www.kocca.kr/kocca/bbs/view/B0000147/$1.do?menuNo=204153',
    },
  },
  {
    sourceId: 'nia_smartphone',
    url: 'https://www.nia.or.kr/site/nia_kor/ex/bbs/List.do?cbIdx=65914',
    row: 'li',
    title: '.subject',
    date: '.src em',
    match: '^(20\\d\\d)년 스마트폰 과의존 실태조사',
    link: {
      re: "doBbsFView\\('65914','(\\d+)'",
      to: 'https://www.nia.or.kr/site/nia_kor/ex/bbs/View.do?cbIdx=65914&bcIdx=$1&parentSeq=$1',
    },
  },
  {
    sourceId: 'spo_drug_monthly',
    url: 'https://www.spo.go.kr/site/spo/ex/board/List.do?cbIdx=1204',
    row: 'li',
    title: 'dl.title dd',
    date: 'dl.date dd',
    match: '^(20\\d\\d)년 마약류 범죄백서',
    yearOnly: true,
    link: {
      re: "doBbsContentView\\('(\\d+)'\\)",
      to: 'https://www.spo.go.kr/site/spo/ex/board/View.do?cbIdx=1204&bcIdx=$1',
    },
  },
];

const clean = (s: string) =>
  s
    .replace(/\s+/g, ' ')
    .replace(/\s*첨부파일 있음\s*$/, '')
    .trim();

interface BoardRow {
  title: string;
  date: string | null;
  url: string;
}

/** 목록 글의 줄들 — 제목 · 날 · 주소 */
function boardRows(html: string, w: ReleaseWatch): BoardRow[] {
  const $ = load(html);
  const out: BoardRow[] = [];
  $(w.row).each((_, el) => {
    const row = $(el);
    const title = clean(row.find(w.title).first().text());
    if (!title) return;
    const d = /(\d{4})[.\-/]\s*(\d{1,2})[.\-/]\s*(\d{1,2})/.exec(
      row.find(w.date).text(),
    );
    const date = d
      ? `${d[1]}-${d[2].padStart(2, '0')}-${d[3].padStart(2, '0')}`
      : null;
    let url = w.url;
    if (w.link) {
      const link = new RegExp(w.link.re);
      for (const a of row.find('a').toArray()) {
        const m = link.exec(`${$(a).attr('href')} ${$(a).attr('onclick')}`);
        if (m) {
          url = w.link.to.replaceAll('$1', m[1]);
          break;
        }
      }
    }
    out.push({ title, date, url });
  });
  return out;
}

/** 목록 글 → 가장 새 해의 결과 한 줄(같은 해가 여럿이면 가장 늦게 올라온 것). 맞는 줄이 없으면 null */
export function latestRelease(
  html: string,
  w: ReleaseWatch,
  now: Date = new Date(),
): LatestRelease | null {
  const rows = boardRows(html, w);
  const re = new RegExp(w.match);
  let best: LatestRelease | null = null;
  for (const r of rows) {
    const year = Number(re.exec(r.title)?.[1]);
    // 올 수 없는 해(잘못 적힌 제목)는 「새 발표」로 읽지 않는다
    if (!year || year > now.getUTCFullYear() || NOT_RESULT.test(r.title))
      continue;
    if (
      !best ||
      year > best.year ||
      (year === best.year && (r.date ?? '') > (best.date ?? ''))
    ) {
      best = {
        year,
        title: r.title.slice(0, 200),
        date: r.date,
        url: r.url,
        checkedAt: now.toISOString(),
      };
    }
  }
  if (!best || !w.finalMatch) return best;
  const final = new RegExp(w.finalMatch);
  const since = best.date;
  const hit = rows
    .filter((r) => final.test(r.title) && !NOT_RESULT.test(r.title))
    .filter((r) => !!since && !!r.date && r.date > since)
    .sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''))[0];
  return hit
    ? {
        ...best,
        final: { title: hit.title.slice(0, 200), date: hit.date, url: hit.url },
      }
    : best;
}

/** 이 안에 올라온 것만 연대기에 「새 발표」로 남긴다 — 처음 읽을 때 옛 발표가 새 것으로 뜨지 않게 */
export const FRESH_RELEASE_DAYS = 45;

/** 연대기에 남길 새 발표인가 — 얼마 전에 올라왔고, 우리가 아는 마지막 발간일보다 뒤 */
export function isFreshRelease(
  r: LatestRelease,
  lastPublishedAt: string | null,
  now: Date,
): boolean {
  if (!r.date) return false;
  const age = now.getTime() - Date.parse(`${r.date}T00:00:00+09:00`);
  return (
    age <= FRESH_RELEASE_DAYS * 24 * 3600_000 &&
    (lastPublishedAt == null || lastPublishedAt.slice(0, 10) < r.date)
  );
}
