/**
 * 글의 꼴 ↔ 편집기의 꼴 (SOC-ADDICT-12 ■4). 편집기를 열었다가 그대로 저장하면 한 글자도 바뀌지 않아야 한다(시험: editorDoc.test.mts).
 */
import { withRuns, type WritingBlock, type WritingRun, type WritingText } from './writingBlocks.ts';

export interface DocNode {
  type?: string;
  attrs?: Record<string, unknown>;
  content?: DocNode[];
  marks?: Array<{ type: string; attrs?: Record<string, unknown> }>;
  text?: string;
}

const inline = (b: { s: string; r?: WritingRun[] }): DocNode[] =>
  (b.r ?? [{ s: b.s }]).flatMap((r): DocNode[] => {
    if (r.fn !== undefined) return [{ type: 'footnote', attrs: { text: r.fn } }];
    if (!r.s) return [];
    const marks = [
      ...(r.href ? [{ type: 'link', attrs: { href: r.href } }] : []),
      ...(r.b ? [{ type: 'bold' }] : []),
    ];
    return [{ type: 'text', text: r.s, ...(marks.length ? { marks } : {}) }];
  });
const withContent = (type: string, content: DocNode[], attrs?: Record<string, unknown>): DocNode => ({
  type,
  ...(attrs ? { attrs } : {}),
  ...(content.length ? { content } : {}),
});

export function blocksToDoc(blocks: readonly WritingBlock[]): DocNode {
  const out: DocNode[] = [];
  let list = null as DocNode | null;
  for (const b of blocks) {
    if (b.t === 'li') {
      const type = b.o ? 'orderedList' : 'bulletList';
      if (list?.type !== type) {
        list = { type, content: [] };
        out.push(list);
      }
      list.content!.push({ type: 'listItem', content: [withContent('paragraph', inline(b))] });
      continue;
    }
    list = null;
    if (b.t === 'img') out.push({ type: 'figure', attrs: { file: b.file, cap: b.cap, w: b.w, h: b.h, small: b.small ?? null } });
    else if (b.t === 'table')
      out.push({
        type: 'table',
        content: b.rows.map((row, i) => ({
          type: 'tableRow',
          content: row.map((c) => ({
            type: i === 0 ? 'tableHeader' : 'tableCell',
            content: c.split('\n').map((s) => withContent('paragraph', s ? [{ type: 'text', text: s }] : [])),
          })),
        })),
      });
    else if (b.t === 'p') out.push(withContent('paragraph', inline(b)));
    else out.push(withContent('heading', inline(b), { level: Number(b.t[1]) }));
  }
  return { type: 'doc', content: out.length ? out : [{ type: 'paragraph' }] };
}

const runsOf = (n: DocNode): WritingRun[] =>
  (n.content ?? []).map((x): WritingRun => {
    if (x.type === 'footnote') return { s: '', fn: String(x.attrs?.text ?? '') };
    if (x.type === 'hardBreak') return { s: ' ' };
    const href = x.marks?.find((m) => m.type === 'link')?.attrs?.href;
    return {
      s: x.text ?? '',
      ...(x.marks?.some((m) => m.type === 'bold') ? { b: true as const } : {}),
      ...(typeof href === 'string' ? { href } : {}),
    };
  });
const plain = (n: DocNode): string => (n.type === 'text' ? (n.text ?? '') : (n.content ?? []).map(plain).join(''));

export function docToBlocks(doc: DocNode): WritingBlock[] {
  const out: WritingBlock[] = [];
  const add = (b: WritingText) => {
    if (b.s.trim() || b.r?.some((r) => r.fn !== undefined)) out.push(b);
  };
  const walk = (n: DocNode, li: { ordered: boolean } | null) => {
    switch (n.type) {
      case 'paragraph':
        add(withRuns(li ? 'li' : 'p', runsOf(n), li?.ordered ?? false));
        break;
      case 'heading':
        add(withRuns(`h${Math.min(5, Math.max(2, Number(n.attrs?.level ?? 2)))}` as 'h2', runsOf(n)));
        break;
      case 'figure': {
        const a = n.attrs ?? {};
        out.push({
          t: 'img',
          file: String(a.file),
          cap: String(a.cap ?? ''),
          w: Number(a.w),
          h: Number(a.h),
          ...(a.small ? { small: Number(a.small) } : {}),
        });
        break;
      }
      case 'table':
        out.push({
          t: 'table',
          rows: (n.content ?? []).map((r) => (r.content ?? []).map((c) => (c.content ?? []).map(plain).join('\n'))),
        });
        break;
      case 'bulletList':
      case 'orderedList':
        for (const x of n.content ?? []) walk(x, { ordered: n.type === 'orderedList' });
        break;
      default:
        for (const x of n.content ?? []) walk(x, li);
    }
  };
  walk({ type: 'doc', content: doc.content }, null);
  return out;
}
