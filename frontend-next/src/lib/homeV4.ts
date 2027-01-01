/**
 * 지표 줄 「유형 · 지표 이름 · 출처」 (SOC-R22 ■4) — 지표 이름이 유형 이름으로 시작하면 유형을 생략한다
 * (「게임 · 게임 이용률」 → 「게임 이용률」 · 「Smartphone · Smartphone overdependence …」 → 이름만). 대소문자·앞뒤 빈칸 무시.
 */
export function showTypeLabel(typeLabel: string, indicatorName: string): boolean {
  const a = typeLabel.trim().toLowerCase();
  const b = indicatorName.trim().toLowerCase();
  return !(a && b.startsWith(a));
}
