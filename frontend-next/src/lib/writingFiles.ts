/**
 * 올린 Word 파일을 화면으로 나누고, 실린 글을 Word 파일로 만든다 (SOC-ADDICT-12 ■4). 브라우저와 시험에서 함께 쓴다.
 */
import { AlignmentType, Document, ExternalHyperlink, FootnoteReferenceRun, HeadingLevel, ImageRun, Packer, Paragraph, Table, TableCell, TableRow, TextRun, WidthType, type IParagraphOptions } from 'docx';
import { readDocx, toBlocks, type Docx, type DocxItem } from './docxRead.ts';
import { essaysFromDocx } from './essaysDocx.ts';
import type { WritingBlock, WritingPage, WritingRun } from './writingBlocks.ts';

/** 한 글이 한 덩어리 — 가장 큰 제목에서 나눈다. 「제2편」처럼 이름과 머리글만 있는 것은 다음 글의 앞머리가 된다 */
function splitPages(items: readonly DocxItem[]): WritingPage[] {
  const heads = items.flatMap((x, i) => (x.kind === 'p' && x.level === 1 && x.text.trim() ? [i] : []));
  const pages: WritingPage[] = [];
  let part: WritingPage['part'] = null;
  heads.forEach((h, k) => {
    const head = items[h];
    const title = head.kind === 'p' ? head.text : '';
    const blocks = toBlocks(items.slice(h + 1, heads[k + 1] ?? items.length));
    if (/^제\s*\d+편/.test(title) && blocks.length === 1 && blocks[0].t === 'p' && k + 1 < heads.length) {
      part = { title, intro: blocks[0].s };
      return;
    }
    pages.push({ title, part, blocks });
    part = null;
  });
  return pages;
}

export interface Upload {
  pages: Record<string, WritingPage>;
  media: Docx['media'];
}

/** 한 편만 갈아 끼우기 — 맨 앞의 제목이 글의 제목이 된다(제목이 없으면 지금 제목 그대로) */
export async function onePageFromDocx(buf: Uint8Array<ArrayBuffer>, slug: string, now: WritingPage): Promise<Upload> {
  const doc = await readDocx(buf);
  const pages = splitPages(doc.items);
  if (pages.length > 1) throw new Error(`이 파일에는 글이 ${pages.length}편 들어 있습니다. 한 편만 든 파일을 올리거나 「전체 갈아 끼우기」를 쓰세요.`);
  let page = pages[0];
  if (!page) {
    const first = doc.items.findIndex((x) => x.kind === 'table' || x.text.trim() || x.images.length);
    const head = doc.items[first];
    const titled = head?.kind === 'p' && head.level > 0;
    page = { title: titled ? head.text : now.title, blocks: toBlocks(titled ? doc.items.slice(first + 1) : doc.items) };
  }
  if (page.blocks.length === 0) throw new Error('파일에 본문이 없습니다.');
  return { pages: { [slug]: { ...page, part: page.part ?? now.part ?? null } }, media: doc.media };
}

/** 전체 갈아 끼우기 — 글의 수가 지금과 같아야 한다 */
export async function allPagesFromDocx(buf: Uint8Array<ArrayBuffer>, writing: string, slugs: readonly string[]): Promise<Upload> {
  const doc = await readDocx(buf);
  if (writing === 'gambling-policy' && doc.items.some((x) => x.kind === 'p' && x.text === '출처와 확인하지 못한 것')) {
    return { pages: (await essaysFromDocx(buf)).pages, media: doc.media };
  }
  let pages = splitPages(doc.items);
  // 원고의 맨 앞(책 제목과 차례)은 화면이 아니다
  if (pages.length === slugs.length + 1) pages = pages.slice(1);
  if (pages.length !== slugs.length) {
    throw new Error(`이 파일에는 가장 큰 제목(제목 1)이 ${pages.length}개입니다. 지금 실린 글은 ${slugs.length}편이라 짝이 맞지 않습니다.`);
  }
  return { pages: Object.fromEntries(slugs.map((s, i) => [s, pages[i]])), media: doc.media };
}

export type LoadedImage = { data: Uint8Array; type: 'png' | 'jpg'; w: number; h: number };
const WIDE = 560;

export async function pagesToDocx(pages: readonly WritingPage[], image: (file: string) => Promise<LoadedImage>): Promise<Document> {
  const footnotes: Record<string, { children: Paragraph[] }> = {};
  const runs = (b: { s: string; r?: WritingRun[] }) =>
    (b.r ?? [{ s: b.s }]).map((r) => {
      if (r.fn !== undefined) {
        const id = Object.keys(footnotes).length + 1;
        footnotes[id] = { children: [new Paragraph({ children: [new TextRun(r.fn)] })] };
        return new FootnoteReferenceRun(id);
      }
      const text = new TextRun({ text: r.s, bold: r.b });
      return r.href ? new ExternalHyperlink({ link: r.href, children: [text] }) : text;
    });
  const HEAD = { h2: HeadingLevel.HEADING_2, h3: HeadingLevel.HEADING_3, h4: HeadingLevel.HEADING_4, h5: HeadingLevel.HEADING_5 } as const;
  const one = async (b: WritingBlock): Promise<(Paragraph | Table)[]> => {
    if (b.t === 'table') {
      const cols = Math.max(...b.rows.map((r) => r.length));
      return [
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          columnWidths: Array.from({ length: cols }, () => Math.floor(9000 / cols)),
          rows: b.rows.map(
            (r, i) =>
              new TableRow({
                tableHeader: i === 0,
                children: r.map((c) => new TableCell({ children: c.split('\n').map((s) => new Paragraph({ children: [new TextRun({ text: s, bold: i === 0 })] })) })),
              }),
          ),
        }),
      ];
    }
    if (b.t === 'img') {
      const x = await image(b.file);
      const k = Math.min(1, WIDE / x.w);
      return [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          keepNext: !!b.cap,
          children: [new ImageRun({ type: x.type, data: x.data, transformation: { width: Math.round(x.w * k), height: Math.round(x.h * k) } })],
        }),
        ...(b.cap ? [new Paragraph({ style: 'Caption', children: [new TextRun(b.cap)] })] : []),
      ];
    }
    const o: IParagraphOptions = { children: runs(b) };
    if (b.t === 'li') return [new Paragraph({ ...o, numbering: { reference: b.o ? 'number' : 'bullet', level: 0 } })];
    return [new Paragraph(b.t === 'p' ? o : { ...o, heading: HEAD[b.t] })];
  };
  const children: (Paragraph | Table)[] = [];
  for (const [i, p] of pages.entries()) {
    if (p.part) {
      children.push(new Paragraph({ heading: HeadingLevel.HEADING_1, pageBreakBefore: i > 0, children: [new TextRun(p.part.title)] }));
      children.push(new Paragraph({ children: [new TextRun(p.part.intro)] }));
    }
    children.push(new Paragraph({ heading: HeadingLevel.HEADING_1, pageBreakBefore: i > 0 && !p.part, children: [new TextRun(p.title)] }));
    for (const b of p.blocks) children.push(...(await one(b)));
  }
  const level = (format: 'bullet' | 'decimal', text: string) => [
    { level: 0, format, text, alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 480, hanging: 280 } } } },
  ];
  return new Document({
    styles: {
      default: { document: { run: { font: '맑은 고딕', size: 21 }, paragraph: { spacing: { after: 140, line: 340 } } } },
      paragraphStyles: [
        { id: 'Caption', name: 'caption', basedOn: 'Normal', next: 'Normal', run: { size: 18, color: '555555' }, paragraph: { alignment: AlignmentType.CENTER } },
      ],
    },
    numbering: { config: [{ reference: 'bullet', levels: level('bullet', '•') }, { reference: 'number', levels: level('decimal', '%1.') }] },
    footnotes,
    sections: [{ children }],
  });
}
export const docxBlob = (d: Document): Promise<Blob> => Packer.toBlob(d);
