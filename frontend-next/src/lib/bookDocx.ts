/**
 * 책의 Word 파일 읽기 (SOC-ADDICT-11 ■1) — 만들 때(tools/book-build.mts)와 시험에서만 쓴다. 화면은 만들어 둔 data/book/*.json 을 읽는다.
 * 이 파일에는 표 · 각주 · 굵은 글이 없다(있으면 멈춘다 — 조용히 빠뜨리지 않게).
 */
import { inflateRawSync } from 'node:zlib';

export const DOCX_NAME = '위험사회에서_중독사회로_2027-01-02.docx';

export interface BookText {
  t: 'h2' | 'h3' | 'h4' | 'h5' | 'p' | 'li';
  s: string;
}
export interface BookImage {
  t: 'img';
  file: string;
  /** 사진 바로 아래의 글(번호 · 설명 · 출처 그대로) */
  cap: string;
  w: number;
  h: number;
  /** 작은 크기의 너비(있으면 <이름>-s.webp) */
  small?: number;
}
export type BookBlock = BookText | BookImage;
export interface BookPage {
  slug: string;
  title: string;
  /** 검색 설명 = 첫 문단의 앞 문장(고치지 않은 글) */
  desc: string;
  /** 제2편의 이름과 머리글은 제1장 화면의 맨 위에 선다 */
  part?: { title: string; intro: string };
  blocks: BookBlock[];
}

export const SLUGS = ['part-1', 'chapter-1', 'chapter-2', 'chapter-3', 'chapter-4', 'chapter-5', 'chapter-6', 'part-3', 'references'] as const;

/** zip 안의 파일 하나(목차를 읽어 찾는다) */
export function unzip(buf: Buffer): (name: string) => Buffer {
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  const files = new Map<string, { at: number; size: number; method: number }>();
  let p = buf.readUInt32LE(end + 16);
  for (let i = buf.readUInt16LE(end + 10); i > 0; i -= 1) {
    const n = buf.readUInt16LE(p + 28);
    files.set(buf.toString('utf8', p + 46, p + 46 + n), {
      method: buf.readUInt16LE(p + 10),
      size: buf.readUInt32LE(p + 20),
      at: buf.readUInt32LE(p + 42),
    });
    p += 46 + n + buf.readUInt16LE(p + 30) + buf.readUInt16LE(p + 32);
  }
  return (name) => {
    const f = files.get(name);
    if (!f) throw new Error(`zip 에 없음: ${name}`);
    const from = f.at + 30 + buf.readUInt16LE(f.at + 26) + buf.readUInt16LE(f.at + 28);
    const raw = buf.subarray(from, from + f.size);
    return f.method === 8 ? inflateRawSync(raw) : Buffer.from(raw);
  };
}

const unescapeXml = (s: string) =>
  s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');

export interface DocxParagraph {
  style: string;
  /** 목록의 깊이(목록이 아니면 null) */
  level: number | null;
  text: string;
  /** 그림 파일 이름 */
  image: string | null;
}

export function docxParagraphs(zip: (name: string) => Buffer): DocxParagraph[] {
  const xml = zip('word/document.xml').toString('utf8');
  const bad = xml.match(/<w:(tbl|footnoteReference|endnoteReference|tab|br|sym|noBreakHyphen|ins|del|b|i|u|vertAlign|hyperlink|txbxContent)[ />]/);
  if (bad) throw new Error(`옮길 줄 모르는 꼴: ${bad[0]}`);
  const rels = new Map(
    [...zip('word/_rels/document.xml.rels').toString('utf8').matchAll(/<Relationship [^>]*>/g)].map((m) => [
      /Id="([^"]+)"/.exec(m[0])![1],
      /Target="([^"]+)"/.exec(m[0])![1],
    ]),
  );
  return [...xml.matchAll(/<w:p[ >][\s\S]*?<\/w:p>/g)].map(([p]) => {
    const blips = [...p.matchAll(/<a:blip [^>]*r:embed="([^"]+)"/g)];
    if (blips.length > 1) throw new Error('한 문단에 그림 둘');
    return {
      style: /<w:pStyle w:val="([^"]+)"/.exec(p)?.[1] ?? '',
      level: /<w:numPr>/.test(p) ? Number(/<w:ilvl w:val="(\d+)"/.exec(p)?.[1] ?? 0) : null,
      text: [...p.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map((m) => unescapeXml(m[1])).join(''),
      image: blips[0] ? rels.get(blips[0][1])!.replace(/^media\//, '') : null,
    };
  });
}

/** 첫 문단에서 160자 안에 드는 문장까지 */
function firstSentences(s: string): string {
  let out = '';
  for (const part of s.split(/(?<=\.) /)) {
    // 셈을 여는 문장(「세 가지로 정리할 수 있다」)과 원고 이야기에서는 끊는다
    if (out && (out.length + part.length > 160 || /정리할 수 있다\.$|^이전 원고/.test(part))) break;
    out = out ? `${out} ${part}` : part;
  }
  return out;
}

export function bookFromDocx(buf: Buffer) {
  const zip = unzip(buf);
  const paras = docxParagraphs(zip);
  const heads = paras.flatMap((p, i) => (p.style === 'Heading1' ? [i] : []));
  // 표지(제목 · 날짜 · 차례) 다음부터 본문. 제2편은 이름과 머리글 한 문단뿐이라 제1장 화면의 머리에 싣는다.
  const sections = heads.slice(1).map((from, k) => paras.slice(from, heads[k + 2] ?? paras.length));
  const pages: BookPage[] = [];
  let part: BookPage['part'];
  for (const sec of sections) {
    const [head, ...rest] = sec;
    if (head.text.startsWith('제2편')) {
      const body = rest.filter((p) => p.text || p.image);
      if (body.length !== 1 || body[0].image) throw new Error('제2편의 머리글이 한 문단이 아님');
      part = { title: head.text, intro: body[0].text };
      continue;
    }
    const blocks: BookBlock[] = [];
    for (let i = 0; i < rest.length; i += 1) {
      const p = rest[i];
      if (p.image) {
        const cap = rest[i + 1]?.text ?? '';
        if (p.text || !/^<(사진|그림) \d+-\d+> /.test(cap)) throw new Error(`사진 글이 없음: ${p.image}`);
        blocks.push({ t: 'img', file: p.image, cap, w: 0, h: 0 });
        i += 1;
      } else if (p.text) {
        const h = /^Heading([2-5])$/.exec(p.style)?.[1];
        if (!h && p.style && p.level === null) throw new Error(`모르는 문단 꼴: ${p.style}`);
        blocks.push({ t: h ? (`h${h}` as 'h2') : p.level !== null ? 'li' : 'p', s: p.text });
      }
    }
    const first = blocks.find((b): b is BookText => b.t === 'p')!;
    pages.push({ slug: SLUGS[pages.length], title: head.text, desc: firstSentences(first.s), ...(part ? { part } : {}), blocks });
    part = undefined;
  }
  if (pages.length !== SLUGS.length) throw new Error(`화면 ${pages.length}`);
  const contents = paras.slice(heads[0] + 1, heads[1]).filter((p) => p.level !== null).map((p) => ({ level: p.level!, text: p.text }));
  return { paras, pages, contents, bodyFrom: heads[1], media: (name: string) => zip(`word/media/${name}`) };
}
