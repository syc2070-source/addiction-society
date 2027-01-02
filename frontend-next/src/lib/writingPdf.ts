/** 지금 실린 글을 PDF 로 (SOC-ADDICT-12 ■4) — 브라우저에서 만든다. 글자는 글자로 들어가 찾고 베낄 수 있다. */
import type { LoadedImage } from './writingFiles';
import type { WritingBlock, WritingPage, WritingRun } from './writingBlocks';

const WIDE = 451; // A4 에서 양쪽 72pt 를 뺀 너비
const HIGH = 560;

/* eslint-disable @typescript-eslint/no-explicit-any */
export async function pdfDefinition(
  pages: readonly WritingPage[],
  meta: { title: string; author: string; date: string },
  image: (file: string) => Promise<LoadedImage>,
): Promise<any> {
  const images: Record<string, string> = {};
  const content: any[] = [
    { text: meta.title, style: 'cover', margin: [0, 180, 0, 16] },
    { text: meta.author, alignment: 'center' },
    { text: meta.date, alignment: 'center', margin: [0, 4, 0, 0] },
  ];
  for (const p of pages) {
    const notes: string[] = [];
    const runs = (b: { s: string; r?: WritingRun[] }) =>
      (b.r ?? [{ s: b.s }]).map((r) => {
        if (r.fn !== undefined) {
          notes.push(r.fn);
          return { text: String(notes.length), sup: true, fontSize: 8 };
        }
        return { text: r.s, bold: !!r.b, ...(r.href ? { link: r.href, decoration: 'underline' } : {}) };
      });
    const one = async (b: WritingBlock): Promise<any> => {
      if (b.t === 'img') {
        const x = await image(b.file);
        const key = `i${Object.keys(images).length}`;
        images[key] = `data:image/${x.type === 'jpg' ? 'jpeg' : 'png'};base64,${base64(x.data)}`;
        return {
          stack: [{ image: key, fit: [WIDE, HIGH], alignment: 'center' }, ...(b.cap ? [{ text: b.cap, style: 'cap' }] : [])],
          unbreakable: true,
          margin: [0, 6, 0, 12],
        };
      }
      if (b.t === 'table') {
        const cols = Math.max(...b.rows.map((r) => r.length));
        return {
          table: {
            headerRows: 1,
            widths: Array.from({ length: cols }, () => '*'),
            body: b.rows.map((r, i) => Array.from({ length: cols }, (_, k) => ({ text: r[k] ?? '', bold: i === 0, fontSize: 9 }))),
          },
          layout: 'lightHorizontalLines',
          margin: [0, 4, 0, 12],
        };
      }
      if (b.t === 'p') return { text: runs(b), style: 'p' };
      return { text: runs(b), style: b.t, headlineLevel: 1 };
    };
    if (p.part) content.push({ text: p.part.title, style: 'h1', pageBreak: 'before' }, { text: p.part.intro, style: 'p' });
    content.push({ text: p.title, style: 'h1', ...(p.part ? {} : { pageBreak: 'before' }) });
    for (let i = 0; i < p.blocks.length; i += 1) {
      const b = p.blocks[i];
      if (b.t !== 'li') {
        content.push(await one(b));
        continue;
      }
      const items: any[] = [];
      for (let x: WritingBlock | undefined = b; x?.t === 'li' && !!x.o === !!b.o; x = p.blocks[(i += 1)]) items.push({ text: runs(x), margin: [0, 0, 0, 4] });
      i -= 1;
      content.push({ [b.o ? 'ol' : 'ul']: items, margin: [0, 0, 0, 8] });
    }
    if (notes.length) content.push({ text: '각주', style: 'h3' }, { ol: notes.map((n) => ({ text: n, fontSize: 9, margin: [0, 0, 0, 3] })) });
    // 쪽 끝에 걸린 아래 여백이 빈 쪽을 만들지 않게
    const last = content[content.length - 1];
    last.margin = [0, last.margin?.[1] ?? 0, 0, 0];
  }
  return {
    pageSize: 'A4',
    pageMargins: [72, 72, 72, 72],
    info: { title: meta.title, author: meta.author },
    images,
    content,
    footer: (n: number) => (n === 1 ? '' : { text: String(n - 1), alignment: 'center', fontSize: 9, margin: [0, 28, 0, 0] }),
    // 제목이 쪽의 맨 아래에 홀로 남지 않게
    pageBreakBefore: (node: any, near: any) => {
      if (node.headlineLevel !== 1) return false;
      const rest = typeof near?.getFollowingNodesOnPage === 'function' ? near.getFollowingNodesOnPage() : near;
      return Array.isArray(rest) && rest.length === 0;
    },
    defaultStyle: { font: 'NotoSansKR', fontSize: 10.5, lineHeight: 1.45 },
    styles: {
      cover: { fontSize: 26, bold: true, alignment: 'center' },
      h1: { fontSize: 20, bold: true, margin: [0, 0, 0, 16] },
      h2: { fontSize: 15, bold: true, margin: [0, 16, 0, 8] },
      h3: { fontSize: 12.5, bold: true, margin: [0, 12, 0, 6] },
      h4: { fontSize: 11.5, bold: true, margin: [0, 8, 0, 4] },
      h5: { fontSize: 10.5, bold: true, margin: [0, 8, 0, 4] },
      p: { margin: [0, 0, 0, 8] },
      cap: { fontSize: 8.5, color: '#555555', alignment: 'center', margin: [0, 4, 0, 0] },
    },
  };
}

function base64(u: Uint8Array): string {
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}

export async function makePdf(def: any): Promise<Blob> {
  const mod: any = await import('pdfmake/build/pdfmake');
  const pdfMake = mod.default ?? mod;
  const at = (f: string) => `${location.origin}/fonts/${f}`;
  const files = { normal: at('NotoSansKR-Regular.otf'), bold: at('NotoSansKR-Bold.otf') };
  pdfMake.addFonts({ NotoSansKR: { ...files, italics: files.normal, bolditalics: files.bold } });
  return pdfMake.createPdf(def).getBlob();
}
/* eslint-enable @typescript-eslint/no-explicit-any */
