/**
 * 정책문서 설명에서 안에서 쓰는 분야 부호(D0~D3)를 떼고 괄호 안의 말만 남긴다 (SOC-ADDICT-4 · 작업 말 0).
 *   「소관 문화체육관광부 · D1/D2 (게임)」 → 「소관 문화체육관광부 · 게임」
 */
export const withoutFieldCodes = (s: string): string =>
  s
    .replace(/\bD[0-3](?:\s*[/·,]\s*D[0-3])*\s*\(([^)]*)\)/g, '$1')
    .replace(/\s*·?\s*\bD[0-3]\b(?:\s*[/·,]\s*D[0-3]\b)*/g, '')
    .trim();
