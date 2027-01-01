/**
 * 대문 「최근 5건」의 줄 고르기 (SOC-ADDICT-6 ■3) — 같은 방송의 토막 영상은 한 줄로 묶는다.
 *
 * 같은 방송 = 제목에 적힌 방송 날짜(261211 · 20261124 · 26.11.24)와 방송국 · 프로그램이 모두 같은 것.
 * 제목에 방송 날짜가 없으면 묶지 않는다(같은 편인지 글만으로는 알 수 없다).
 * 의존 없음(시험: recentFive.test.mts).
 */
export interface ClipLike {
  url: string;
  title: string;
  broadcaster: string | null;
  publishedAt: string | null;
}

const DATE = /(?<!\d)(?:20)?(\d{2})([.\-/]?)(0[1-9]|1[0-2])\2(0[1-9]|[12]\d|3[01])(?!\d)/;
const squash = (s: string) => s.replace(/[^\p{L}\p{N}]/gu, '');
const networkOf = (b: string) => /^[A-Za-z]+/.exec(b.trim())?.[0].toUpperCase() ?? squash(b);
/** 「KBS 시사기획 창」 → 「시사기획창」 */
const programOf = (b: string) => squash(b.trim().replace(/^[A-Za-z]+\s+/, ''));

/** 방송 한 편의 열쇠 — 제목에 방송 날짜가 없으면 null */
export function episodeKey(c: Pick<ClipLike, 'title' | 'broadcaster'>): { key: string; program: string } | null {
  const m = DATE.exec(c.title);
  if (!m || !c.broadcaster) return null;
  const network = networkOf(c.broadcaster);
  const own = programOf(c.broadcaster);
  let program = own;
  if (!squash(c.title).includes(own)) {
    // 한 채널이 여러 프로그램을 올린다 — 날짜가 적힌 토막(| ㅣ ｜ 사이)에서 프로그램 이름을 읽는다
    const part = c.title.split(/[|ㅣ｜]/).find((p) => DATE.test(p)) ?? '';
    const name = squash(part.replace(DATE, '').replace(/방송/g, '').replace(new RegExp(network, 'gi'), ''));
    program = /^창\d+회$/.test(name) ? '시사기획창' : name || own;
  }
  return { key: [network, program, m[1] + m[3] + m[4]].join('|'), program };
}

export interface BroadcastLine<T> {
  /** 줄에 보일 영상 — 그 프로그램의 채널이 올린 것 가운데 가장 새 것 · 없으면 가장 새 것 */
  lead: T;
  /** 묶은 영상(새 것부터) */
  clips: T[];
  /** lead 가 올라온 때 — 줄의 날짜와 고리가 같은 영상을 가리킨다 */
  publishedAt: string | null;
}

export function groupBroadcasts<T extends ClipLike>(items: readonly T[]): BroadcastLine<T>[] {
  const sorted = [...items].sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''));
  const groups = new Map<string, { clips: T[]; program: string | null }>();
  for (const c of sorted) {
    const ep = episodeKey(c);
    const key = ep?.key ?? c.url;
    const g = groups.get(key);
    if (g) g.clips.push(c);
    else groups.set(key, { clips: [c], program: ep?.program ?? null });
  }
  return [...groups.values()]
    .map(({ clips, program }) => {
      const lead = clips.find((c) => c.broadcaster && programOf(c.broadcaster) === program) ?? clips[0];
      return { lead, clips, publishedAt: lead.publishedAt };
    })
    .sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''));
}
