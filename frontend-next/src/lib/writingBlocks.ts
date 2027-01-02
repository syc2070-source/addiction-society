/**
 * 글의 꼴 (SOC-ADDICT-12 ■3 · ■4) — 책과 「도박중독과 정책」의 모든 화면이 쓴다.
 * 서버(backend/src/writings/writing-blocks.ts)와 같은 꼴 · 같은 셈이다.
 */
export interface WritingRun {
  s: string;
  b?: true;
  href?: string;
  /** 각주의 글(이 조각은 번호로 보인다) */
  fn?: string;
}
export interface WritingText {
  t: 'p' | 'h2' | 'h3' | 'h4' | 'h5' | 'li';
  s: string;
  /** 굵게 · 연결 · 각주가 있을 때만 */
  r?: WritingRun[];
  /** 번호 목록 */
  o?: true;
}
export interface WritingImage {
  t: 'img';
  /** 처음부터 실린 그림은 파일 이름 · 올린 그림은 up/<번호> */
  file: string;
  cap: string;
  w: number;
  h: number;
  /** 작은 크기의 너비(있으면 <이름>-s.webp) */
  small?: number;
}
export interface WritingTable {
  t: 'table';
  /** 첫 줄이 머리 줄 */
  rows: string[][];
}
export type WritingBlock = WritingText | WritingImage | WritingTable;
export interface WritingPage {
  title: string;
  /** 책의 제2편 이름과 머리글은 제1장 화면의 맨 위에 선다 */
  part?: { title: string; intro: string } | null;
  blocks: WritingBlock[];
}

export const noSpace = (s: string): number => s.replace(/\s/g, '').length;

/** 화면에 실리는 본문의 글(빈칸까지 그대로 · 각주 글은 따로라 넣지 않는다) */
export const pageText = (p: WritingPage): string[] => [
  ...(p.part ? [p.part.title, p.part.intro] : []),
  p.title,
  ...p.blocks.flatMap((b) => (b.t === 'img' ? [b.cap] : b.t === 'table' ? b.rows.flat() : [b.s])),
];
export const countPage = (p: WritingPage) => ({
  chars: noSpace(pageText(p).join('')),
  images: p.blocks.filter((b) => b.t === 'img').length,
});

/** 제목마다 자리 이름 — 절은 s1, 그 아래는 s1-2 … */
export function headingIds(blocks: readonly WritingBlock[]): (string | undefined)[] {
  const n = [0, 0, 0, 0];
  return blocks.map((b) => {
    if (!/^h[2-5]$/.test(b.t)) return undefined;
    const d = Number(b.t[1]) - 2;
    n[d] += 1;
    n.fill(0, d + 1);
    return `s${n.slice(0, d + 1).join('-')}`;
  });
}

/** 사진의 대신 읽을 글 — 사진 글에서 번호와 출처를 뺀 설명 */
export const imageAlt = (cap: string) => cap.replace(/^<[^>]*>\s*/, '').replace(/\s*출처: [\s\S]*$/, '');

export const imageSrc = (file: string) => `/book-files/${file.startsWith('up/') ? '' : 'img/'}${file}`;

/** 조각을 합쳐 꼴을 고른다 — 꾸밈이 하나도 없으면 글만 남긴다 */
export function withRuns(t: WritingText['t'], runs: WritingRun[], ordered = false): WritingText {
  const r: WritingRun[] = [];
  for (const x of runs) {
    const last = r[r.length - 1];
    if (!x.s && x.fn === undefined) continue;
    if (last && x.fn === undefined && last.fn === undefined && !!last.b === !!x.b && last.href === x.href) last.s += x.s;
    else r.push({ ...x });
  }
  const plain = r.every((x) => !x.b && !x.href && x.fn === undefined);
  return { t, s: r.map((x) => x.s).join(''), ...(plain ? {} : { r }), ...(ordered ? { o: true as const } : {}) };
}
