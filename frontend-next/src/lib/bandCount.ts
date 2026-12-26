/**
 * 글 너비보다 넓은 색 띠 세기 (SOC-ADDICT-4 ■1) — 순수 함수(시험이 본다).
 *
 * 앞 판의 셈은 「1120 보다 넓은 칠」을 1366 과 1920 창에서만 셌다(그때의 글 너비 1120). 창이 1120 언저리면 무엇도 1120 보다 넓을 수 없어
 * 창을 거의 다 덮은 칸(1130 창에서 1083)도 0 으로 나온다. 그래서 글 너비를 창마다 셈한다:
 *   글 너비 = min(1200, 보이는 너비 − 좌우 여백 둘). 여백은 globals.css 의 --gutter 와 같다.
 */
export const CONTENT_MAX = 1200; // globals.css 의 --content-max 와 같다(SOC-ADDICT-5 ■2)

/** 창 너비(@media 가 보는 값 · 스크롤 막대까지)에서의 한쪽 여백 */
export const gutterAt = (windowWidth: number): number => (windowWidth <= 599 ? 16 : 48);

/** 보이는 너비(스크롤 막대를 뺀 값)에서의 글 너비 */
export const columnAt = (windowWidth: number, visibleWidth: number): number =>
  Math.min(CONTENT_MAX, visibleWidth - 2 * gutterAt(windowWidth));

export interface Painted {
  left: number;
  width: number;
}

/** 머리 띠를 뺀 칠 가운데 글 너비보다 넓은 것(반올림 차이 1px 은 봐준다) */
export const wideBands = <T extends Painted>(painted: T[], windowWidth: number, visibleWidth: number): T[] =>
  painted.filter((p) => p.width > columnAt(windowWidth, visibleWidth) + 1);
