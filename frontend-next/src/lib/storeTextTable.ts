import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { toTable, type StoreTextRow, type StoreTextTable } from './storeTextEn.ts';

/** 영어 글 표 읽기(서버) — 없으면 빈 표(모두 가린다) */
let cached: StoreTextTable | null = null;
export function storeTextTable(): StoreTextTable {
  if (!cached) {
    try {
      cached = toTable(JSON.parse(readFileSync(join(process.cwd(), 'data', 'statory', 'store_text_en.json'), 'utf8')) as StoreTextRow[]);
    } catch {
      cached = new Map();
    }
  }
  return cached;
}
