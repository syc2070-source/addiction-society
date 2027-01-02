/**
 * Word 파일 읽기 (SOC-ADDICT-12 ■3 · ■4) — 「도박중독과 정책」을 만들 때와 관리자 화면의 「Word 올리기」가 쓴다.
 * 브라우저와 node 에서 모두 돈다(꾸러미 0). 글 · 제목 수준 · 굵게 · 연결 · 각주 · 목록 · 표 · 그림만 읽는다.
 */
import { withRuns, type WritingBlock, type WritingRun } from './writingBlocks.ts';

export interface DocxParagraph {
  kind: 'p';
  /** 제목 수준(제목이 아니면 0) */
  level: number;
  list: { ordered: boolean } | null;
  caption: boolean;
  runs: WritingRun[];
  text: string;
  /** 그림 파일 이름(word/media 아래) */
  images: string[];
}
export interface DocxTable {
  kind: 'table';
  rows: string[][];
}
export type DocxItem = DocxParagraph | DocxTable;
export interface Docx {
  items: DocxItem[];
  media: (name: string) => Promise<Uint8Array<ArrayBuffer>>;
}

// ── zip ──
async function inflate(raw: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const s = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

export function openZip(buf: Uint8Array<ArrayBuffer>) {
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let end = buf.length - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end -= 1;
  if (end < 0) throw new Error('Word 파일(.docx)이 아닙니다.');
  const files = new Map<string, { at: number; size: number; method: number }>();
  let p = v.getUint32(end + 16, true);
  for (let i = v.getUint16(end + 10, true); i > 0; i -= 1) {
    const n = v.getUint16(p + 28, true);
    files.set(new TextDecoder().decode(buf.subarray(p + 46, p + 46 + n)), {
      method: v.getUint16(p + 10, true),
      size: v.getUint32(p + 20, true),
      at: v.getUint32(p + 42, true),
    });
    p += 46 + n + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return {
    has: (name: string) => files.has(name),
    async read(name: string): Promise<Uint8Array<ArrayBuffer>> {
      const f = files.get(name);
      if (!f) throw new Error(`파일 안에 없음: ${name}`);
      const from = f.at + 30 + v.getUint16(f.at + 26, true) + v.getUint16(f.at + 28, true);
      const raw = buf.slice(from, from + f.size);
      return f.method === 8 ? inflate(raw) : raw;
    },
  };
}

// ── xml ──
interface Node {
  n: string;
  a: Record<string, string>;
  c: Node[];
  t: string;
}
const unescapeXml = (s: string) =>
  s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (m, h, d, w) =>
    h ? String.fromCodePoint(parseInt(h, 16)) : d ? String.fromCodePoint(Number(d)) : (({ lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' }) as Record<string, string>)[w] ?? m,
  );

function parseXml(xml: string): Node {
  const root: Node = { n: '', a: {}, c: [], t: '' };
  const stack = [root];
  const re = /<(\/?)([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)|<[^>]*>/g;
  for (let m = re.exec(xml); m; m = re.exec(xml)) {
    const top = stack[stack.length - 1];
    if (m[5] !== undefined) top.t += unescapeXml(m[5]);
    else if (m[2] === undefined) continue;
    else if (m[1]) stack.pop();
    else {
      const a: Record<string, string> = {};
      for (const x of m[3].matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) a[x[1]] = unescapeXml(x[2] ?? x[3]);
      const node: Node = { n: m[2], a, c: [], t: '' };
      top.c.push(node);
      if (!m[4]) stack.push(node);
    }
  }
  return root;
}
const kid = (x: Node | undefined, n: string) => x?.c.find((c) => c.n === n);
function all(x: Node, n: string, out: Node[] = []): Node[] {
  for (const c of x.c) {
    if (c.n === n) out.push(c);
    all(c, n, out);
  }
  return out;
}
const isOn = (x: Node | undefined) => !!x && !/^(0|false|off)$/.test(x.a['w:val'] ?? '');

export async function readDocx(buf: Uint8Array<ArrayBuffer>): Promise<Docx> {
  const zip = openZip(buf);
  const xml = async (name: string) => (zip.has(name) ? parseXml(new TextDecoder().decode(await zip.read(name))) : parseXml(''));
  if (!zip.has('word/document.xml')) throw new Error('Word 파일(.docx)이 아닙니다.');
  const [doc, styles, numbering, notes, rels] = await Promise.all(
    ['word/document.xml', 'word/styles.xml', 'word/numbering.xml', 'word/footnotes.xml', 'word/_rels/document.xml.rels'].map(xml),
  );
  const target = new Map(all(rels, 'Relationship').map((r) => [r.a.Id, r.a.Target]));
  const style = new Map(all(styles, 'w:style').map((s) => [s.a['w:styleId'], s]));
  const abstract = new Map(all(numbering, 'w:abstractNum').map((x) => [x.a['w:abstractNumId'], x]));
  const num = new Map(all(numbering, 'w:num').map((x) => [x.a['w:numId'], abstract.get(kid(x, 'w:abstractNumId')?.a['w:val'] ?? '')]));
  const textOf = (x: Node) => all(x, 'w:t').map((t) => t.t).join('');
  const note = new Map(all(notes, 'w:footnote').map((f) => [f.a['w:id'], textOf(f).trim()]));

  const para = (p: Node): DocxParagraph => {
    const pr = kid(p, 'w:pPr');
    const st = style.get(kid(pr, 'w:pStyle')?.a['w:val'] ?? '');
    const name = kid(st, 'w:name')?.a['w:val'] ?? '';
    const spr = kid(st, 'w:pPr');
    const outline = kid(pr, 'w:outlineLvl') ?? kid(spr, 'w:outlineLvl');
    const named = /^heading ([1-9])$/i.exec(name)?.[1];
    const lvl = outline ? Number(outline.a['w:val']) + 1 : 0;
    const level = named ? Number(named) : lvl >= 1 && lvl <= 9 ? lvl : 0;
    const np = kid(pr, 'w:numPr') ?? kid(spr, 'w:numPr');
    const numId = kid(np, 'w:numId')?.a['w:val'];
    let list: DocxParagraph['list'] = null;
    if (numId && numId !== '0' && !level) {
      const ilvl = kid(np, 'w:ilvl')?.a['w:val'] ?? '0';
      const fmt = kid(num.get(numId)?.c.find((l) => l.n === 'w:lvl' && l.a['w:ilvl'] === ilvl), 'w:numFmt')?.a['w:val'];
      list = { ordered: !!fmt && fmt !== 'bullet' && fmt !== 'none' };
    }
    const runs: WritingRun[] = [];
    const images: string[] = [];
    const walk = (x: Node, href?: string) => {
      for (const c of x.c) {
        if (c.n === 'w:r') {
          const b = isOn(kid(kid(c, 'w:rPr'), 'w:b')) && !level;
          const put = (s: string) => runs.push({ s, ...(b ? { b: true as const } : {}), ...(href ? { href } : {}) });
          for (const r of c.c) {
            if (r.n === 'w:t') put(r.t);
            else if (r.n === 'w:tab' || r.n === 'w:br' || r.n === 'w:cr') put(' ');
            else if (r.n === 'w:noBreakHyphen') put('-');
            else if (r.n === 'w:footnoteReference') runs.push({ s: '', fn: note.get(r.a['w:id']) ?? '' });
            else if (r.n === 'w:drawing' || r.n === 'mc:AlternateContent') {
              const from = r.n === 'w:drawing' ? r : (kid(r, 'mc:Choice') ?? r);
              for (const bl of all(from, 'a:blip')) {
                const f = target.get(bl.a['r:embed'] ?? '');
                if (f) images.push(f.replace(/^\/?(?:word\/)?media\//, ''));
              }
            }
          }
        } else if (c.n === 'w:hyperlink') {
          const to = target.get(c.a['r:id'] ?? '');
          walk(c, to && /^https?:\/\//i.test(to) ? to : undefined);
        } else if (c.n !== 'w:del' && c.n !== 'w:moveFrom' && c.n !== 'w:pPr') walk(c, href);
      }
    };
    walk(p);
    return { kind: 'p', level, list, caption: /^caption$/i.test(name), runs, text: runs.map((r) => r.s).join(''), images };
  };

  const items: DocxItem[] = [];
  const body = (x: Node) => {
    for (const c of x.c) {
      if (c.n === 'w:p') items.push(para(c));
      else if (c.n === 'w:tbl')
        items.push({
          kind: 'table',
          rows: c.c.filter((r) => r.n === 'w:tr').map((r) => r.c.filter((k) => k.n === 'w:tc').map((k) => all(k, 'w:p').map(textOf).join(' ').trim())),
        });
      else if (c.n === 'w:sdt' || c.n === 'w:sdtContent') body(c);
    }
  };
  body(all(doc, 'w:body')[0] ?? doc);
  return { items, media: (name) => zip.read(`word/media/${name}`) };
}

/** 읽은 것을 글의 꼴로 — 그림의 너비와 높이는 아직 모른다(0). 그림 바로 아래의 「<사진 …>」나 설명 문단은 그림의 글이 된다. */
export function toBlocks(items: readonly DocxItem[]): WritingBlock[] {
  const out: WritingBlock[] = [];
  for (let i = 0; i < items.length; i += 1) {
    const x = items[i];
    if (x.kind === 'table') {
      if (x.rows.some((r) => r.some(Boolean))) out.push({ t: 'table', rows: x.rows });
      continue;
    }
    if (x.text.trim() || x.runs.some((r) => r.fn !== undefined)) {
      const h = x.level ? Math.min(5, Math.max(2, x.level)) : 0;
      out.push(h ? withRuns(`h${h}` as 'h2', x.runs) : withRuns(x.list ? 'li' : 'p', x.runs, x.list?.ordered));
    }
    x.images.forEach((file, k) => {
      const next = items[i + 1];
      const cap = k === x.images.length - 1 && next?.kind === 'p' && !next.images.length && (next.caption || /^<(?:사진|그림|표) [^>]*>/.test(next.text)) ? next.text : null;
      out.push({ t: 'img', file, cap: cap ?? '', w: 0, h: 0 });
      if (cap !== null) i += 1;
    });
  }
  return out;
}
