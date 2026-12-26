import { STATUS_VALUES } from './addictStore.ts';

/**
 * 온라인 도박의 법적 지위 줄에서 값 바로 아래에 적는 사정 (SOC-ADDICT-4 ■8).
 * ko: 표의 「대상」 칸에 자료 파일의 글이 그대로 보이므로 되풀이하지 않는다(null).
 * en: 「대상」이 한국어뿐이라 아래에 옮겨 둔 것만. 자료의 글이 바뀌면(열쇠가 글 전체다) 옛 옮긴 글은 저절로 빠진다.
 */
export const LEGAL_NOTE_EN: Record<string, string> = {
  '고정 배당 베팅(스포츠 베팅과 온라인 게임 · 나라 밖 사업자가 브라질 사람에게 내는 것 포함) — 2026년 9월 25일의 임시 조치가 금지했다. 그 전에는 면허제였고 순수입 값(2025년)은 그때의 것이다. 임시 조치를 의회가 법으로 바꿨는지는 받아 둔 글로 알 수 없다. 법이 허가한 다른 복권은 금지 대상이 아니다':
    'Fixed-odds betting (sports betting and online games, including offers from operators abroad to people in Brazil) was prohibited by a provisional measure of 25 September 2026. It was licensed before that, and the 2025 revenue figures date from that period. The documents consulted do not show whether Congress has turned the provisional measure into law. Other lotteries authorised by law are not covered by the prohibition.',
};

export function legalStatusNote(
  i: { value_text: string | null; population: string | null },
  locale: string,
): string | null {
  if (!i.value_text || !i.population || !(STATUS_VALUES as readonly string[]).includes(i.value_text)) return null;
  return locale === 'ko' ? null : (LEGAL_NOTE_EN[i.population] ?? null);
}
