/**
 * 「새로 실린 연구」 (SOC-ADDICT-8 ■5) — 가장 최근에 실은 판에서 처음 들어온 카드만.
 * 목록 파일(data/statory/cards_added.json)은 카드 싣는 도구(npm run cards:load)가 실을 때마다 갈아 쓴다.
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { cardsOfType, enSafe, statoryDir, type EvidenceCard, type EvidenceExport, type TileType } from './statoryEvidence.ts';

export const ADDED_FILE = 'cards_added.json';

export interface AddedCards {
  /** 실은 날 YYYY-MM-DD(한국 시각) */
  loaded_at: string;
  card_ids: string[];
}

export function parseAdded(body: unknown): AddedCards | null {
  const o = body as Partial<AddedCards> | null;
  if (!o || typeof o.loaded_at !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.loaded_at)) return null;
  if (!Array.isArray(o.card_ids) || !o.card_ids.every((x) => typeof x === 'string')) return null;
  return { loaded_at: o.loaded_at, card_ids: o.card_ids };
}

let cache: { key: string; value: AddedCards | null } | null = null;
export function loadAddedCards(dir: string = statoryDir()): AddedCards | null {
  const file = join(dir, ADDED_FILE);
  if (!existsSync(file)) return null;
  const st = statSync(file);
  const key = `${file}|${st.mtimeMs}|${st.size}`;
  if (cache?.key !== key) {
    try {
      cache = {
        key,
        value: parseAdded(JSON.parse(readFileSync(file, 'utf8'))),
      };
    } catch {
      cache = { key, value: null };
    }
  }
  return cache.value;
}

/** 새 판에만 있는 카드 번호 — 파일에 나온 차례 */
export function addedIds(now: unknown, next: unknown): string[] {
  const ids = (b: unknown) =>
    ((b as { cards?: Array<{ card_id?: unknown }> } | null)?.cards ?? []).map((c) => String(c.card_id).trim());
  const had = new Set(ids(now));
  return ids(next).filter((id) => !had.has(id));
}

/**
 * 이 해까지의 연구만 올린다 — 실은 날보다 한 달 앞의 해. 1월에 실은 판의 「올해」 연구는
 * 정식 호수가 앞날로 적힌 것이라 새 연구처럼 맨 앞에 서지 않게 한다. 해를 모르는 카드도 올리지 않는다.
 */
export function newestYear(loadedAt: string): number {
  const d = new Date(`${loadedAt}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 31);
  return d.getUTCFullYear();
}

export interface NewCards {
  /** 이 유형에 새로 들어온 카드 모두(올릴 수 없는 해 포함) */
  total: number;
  cards: EvidenceCard[];
}

/** 유형마다 새 것 n장(연도 내림 · 유형 페이지와 같은 차례). en 은 영어 제목이 있는 카드만 */
export function newCardsOfType(data: EvidenceExport, added: AddedCards, type: TileType, n: number, locale: string): NewCards {
  const ids = new Set(added.card_ids);
  const max = newestYear(added.loaded_at);
  const all = cardsOfType(data, type).filter((c) => ids.has(c.card_id));
  return {
    total: all.length,
    cards: all
      .filter((c) => c.year !== null && c.year <= max)
      .filter((c) => locale === 'ko' || enSafe(c.title) !== null)
      .slice(0, n),
  };
}
