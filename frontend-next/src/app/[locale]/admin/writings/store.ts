import { BOOK, BOOK_PAGES, bookHref, bookPage } from '@/lib/book';
import { ESSAYS, ESSAY_PAGES, essayHref, essayPage } from '@/lib/essays';
import { imageSrc, type WritingImage, type WritingPage } from '@/lib/writingBlocks';
import type { LoadedImage, Upload } from '@/lib/writingFiles';
import { API } from '../adminClient';

/** 관리자 화면에서 고치는 글 */
export const WRITINGS = {
  book: {
    title: BOOK.title,
    name: `${BOOK.title}: ${BOOK.subtitle}`,
    author: BOOK.author as string,
    unit: '장',
    pages: BOOK_PAGES.map((p) => ({ slug: p.slug, title: p.title })),
    href: (slug: string) => bookHref(slug),
  },
  'gambling-policy': {
    title: ESSAYS.title as string,
    name: ESSAYS.title as string,
    author: ESSAYS.author as string,
    unit: '편',
    pages: [...ESSAY_PAGES.map((p) => ({ slug: p.slug, title: p.title })), { slug: 'sources', title: '출처' }],
    href: (slug: string) => essayHref(slug === 'sources' ? undefined : slug),
  },
  trial: {
    title: '시험용 글',
    name: '시험용 글',
    author: '',
    unit: '편',
    pages: [{ slug: 'page', title: '시험용 글' }],
    href: () => '/writings/trial',
  },
} as const;
export type Writing = keyof typeof WRITINGS;
export const isWriting = (v: string | null): v is Writing => v !== null && Object.hasOwn(WRITINGS, v);

export interface Loaded {
  page: WritingPage;
  /** 지금 실린 판(고친 적이 없으면 null) */
  from: number | null;
  /** 고친 적이 없으면 사이트에 처음 실린 글 — 첫 저장 때 이전 글로 함께 남긴다 */
  base?: WritingPage;
}

/** 지금 실린 글 */
export async function loadPage(w: Writing, slug: string): Promise<Loaded> {
  const res = await fetch(`${API}/api/writings/${w}/${slug}`, { cache: 'no-store' });
  if (res.ok) {
    const v = (await res.json()) as WritingPage & { version: number };
    return { page: { title: v.title, part: v.part ?? null, blocks: v.blocks }, from: v.version };
  }
  if (res.status !== 404) throw new Error('지금 실린 글을 불러오지 못했습니다. 잠시 뒤 다시 해 주세요.');
  const base = w === 'book' ? await bookPage(slug) : w === 'gambling-policy' ? await essayPage(slug) : null;
  if (!base) return { page: { title: '시험용 글', part: null, blocks: [] }, from: null };
  const page = { title: base.title, part: base.part ?? null, blocks: base.blocks as WritingPage['blocks'] };
  return { page, from: null, base: page };
}

async function draw(src: Blob, max: number) {
  const bmp = await createImageBitmap(src);
  const k = Math.min(1, max / bmp.width);
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  const g = c.getContext('2d')!;
  return { bmp, c, g };
}
const toBlob = (c: HTMLCanvasElement, type: string, q: number) =>
  new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('그림을 바꾸지 못했습니다.'))), type, q));

/** 올릴 그림 — 화면에 맞는 크기로 줄여 WebP 로 */
export async function webp(src: Blob): Promise<{ blob: Blob; w: number; h: number }> {
  const { bmp, c, g } = await draw(src, 1360).catch(() => {
    throw new Error('읽을 수 없는 그림입니다. JPG · PNG · WebP 그림으로 바꾸어 주세요.');
  });
  g.drawImage(bmp, 0, 0, c.width, c.height);
  return { blob: await toBlob(c, 'image/webp', 0.84), w: c.width, h: c.height };
}

/** Word 와 PDF 에 넣을 그림 */
export async function fileImage(file: string): Promise<LoadedImage> {
  const res = await fetch(imageSrc(file));
  if (!res.ok) throw new Error('그림을 불러오지 못했습니다.');
  const { bmp, c, g } = await draw(await res.blob(), 1360);
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(bmp, 0, 0, c.width, c.height);
  const blob = await toBlob(c, 'image/jpeg', 0.86);
  return { data: new Uint8Array(await blob.arrayBuffer()), type: 'jpg', w: c.width, h: c.height };
}

const TYPE: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp' };

/** Word 파일 안의 그림을 먼저 올리고, 그림 자리에 올린 이름을 넣는다 */
export async function withUploadedImages(
  up: Upload,
  put: (b: Blob) => Promise<string>,
  step: (done: number, all: number) => void,
): Promise<Record<string, WritingPage>> {
  const out = structuredClone(up.pages);
  const list = Object.values(out).flatMap((p) => p.blocks.filter((b): b is WritingImage => b.t === 'img'));
  const made = new Map<string, { file: string; w: number; h: number }>();
  for (const [i, b] of list.entries()) {
    step(i, list.length);
    let x = made.get(b.file);
    if (!x) {
      const type = TYPE[b.file.split('.').pop()!.toLowerCase()];
      if (!type) throw new Error(`「${b.cap || b.file}」 그림은 사이트에 실을 수 없는 형식입니다. Word 에서 PNG 나 JPG 그림으로 바꾸어 주세요.`);
      const img = await webp(new Blob([await up.media(b.file)], { type }));
      x = { file: await put(img.blob), w: img.w, h: img.h };
      made.set(b.file, x);
    }
    Object.assign(b, x);
  }
  return out;
}

export function download(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date());
export const fileName = (title: string, ext: string) => `${title.replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, '_')}_${today()}.${ext}`;
