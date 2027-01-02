import { BadRequestException } from '@nestjs/common';

/** 글의 꼴(SOC-ADDICT-12 ■4) — 화면(frontend-next/src/lib/writingBlocks.ts)과 같은 꼴이다. */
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
export interface WritingImageBlock {
  t: 'img';
  file: string;
  cap: string;
  w: number;
  h: number;
  small?: number;
}
export interface WritingTable {
  t: 'table';
  rows: string[][];
}
export type WritingBlock = WritingText | WritingImageBlock | WritingTable;
export interface WritingPart {
  title: string;
  intro: string;
}

const TEXT = new Set(['p', 'h2', 'h3', 'h4', 'h5', 'li']);
/** 처음부터 실린 그림 이름 · 올린 그림은 up/<번호> */
const FILE = /^(?:[\w-]+\.webp|up\/[0-9a-f-]{36})$/;
const MAX_BLOCKS = 5000;

const bad = (why: string): never => {
  throw new BadRequestException(why);
};
const text = (v: unknown, max: number): string => {
  if (typeof v !== 'string') return bad('글의 꼴이 맞지 않습니다.');
  if (v.length > max) return bad('한 문단이 너무 깁니다.');
  return v.split(String.fromCharCode(0)).join('');
};
const size = (v: unknown): number =>
  typeof v === 'number' && Number.isFinite(v) && v > 0 && v < 20000
    ? Math.round(v)
    : bad('그림의 크기를 알 수 없습니다.');

function run(x: unknown): WritingRun {
  const o = (x ?? {}) as Record<string, unknown>;
  const out: WritingRun = { s: text(o.s, 100_000) };
  if (o.b === true) out.b = true;
  if (typeof o.href === 'string') {
    if (!/^https?:\/\/\S+$/i.test(o.href))
      bad('연결 주소는 http 로 시작해야 합니다.');
    out.href = o.href;
  }
  if (o.fn !== undefined) out.fn = text(o.fn, 5000);
  return out;
}

/** 아는 칸만 골라 다시 만든다 — 모르는 꼴은 거절한다(조용히 빠뜨리지 않는다) */
export function cleanBlocks(input: unknown): WritingBlock[] {
  if (!Array.isArray(input) || input.length === 0)
    return bad('글이 비어 있습니다.');
  if (input.length > MAX_BLOCKS) bad('문단이 너무 많습니다.');
  return input.map((x): WritingBlock => {
    const o = (x ?? {}) as Record<string, unknown>;
    if (o.t === 'img') {
      const file = text(o.file, 80);
      if (!FILE.test(file)) bad('모르는 그림입니다.');
      return {
        t: 'img',
        file,
        cap: text(o.cap, 5000),
        w: size(o.w),
        h: size(o.h),
        ...(o.small !== undefined ? { small: size(o.small) } : {}),
      };
    }
    if (o.t === 'table') {
      const rows = o.rows;
      if (
        !Array.isArray(rows) ||
        rows.length === 0 ||
        rows.length > 500 ||
        !rows.every((r) => Array.isArray(r) && r.length > 0 && r.length <= 20)
      )
        return bad('표의 꼴이 맞지 않습니다.');
      return {
        t: 'table',
        rows: (rows as unknown[][]).map((r) => r.map((c) => text(c, 5000))),
      };
    }
    if (typeof o.t !== 'string' || !TEXT.has(o.t)) bad('모르는 문단입니다.');
    const out: WritingText = {
      t: o.t as WritingText['t'],
      s: text(o.s, 100_000),
    };
    if (o.r !== undefined) {
      if (!Array.isArray(o.r) || o.r.length > 2000)
        return bad('글의 꼴이 맞지 않습니다.');
      out.r = o.r.map(run);
      if (out.r.map((r) => r.s).join('') !== out.s)
        bad('글의 꼴이 맞지 않습니다.');
    }
    if (o.o === true) out.o = true;
    return out;
  });
}

export function cleanPart(input: unknown): WritingPart | null {
  if (input === null || input === undefined) return null;
  const o = input as Record<string, unknown>;
  return { title: text(o.title, 300), intro: text(o.intro, 20_000) };
}

export const noSpace = (s: string): number => s.replace(/\s/g, '').length;

/** 화면에 실리는 본문의 글자 수(빈칸 뺌 · 제목과 그림 설명과 표 포함 · 각주 글은 따로라 세지 않는다) */
export function countWriting(
  title: string,
  part: WritingPart | null,
  blocks: readonly WritingBlock[],
): { chars: number; images: number } {
  let chars = noSpace(title);
  if (part) chars += noSpace(part.title) + noSpace(part.intro);
  let images = 0;
  for (const b of blocks) {
    if (b.t === 'img') {
      images += 1;
      chars += noSpace(b.cap);
    } else if (b.t === 'table') chars += noSpace(b.rows.flat().join(''));
    else chars += noSpace(b.s);
  }
  return { chars, images };
}
