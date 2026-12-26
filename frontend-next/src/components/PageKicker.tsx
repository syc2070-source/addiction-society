/** 페이지 제목 위의 작은 머리말 — 제목과 같은 말이면 그리지 않는다(「지표 / 지표」처럼 두 번 나오지 않게 · SOC-ADDICT-4 ■4) */
export default function PageKicker({ text, title }: { text: string; title: string }) {
  if (text.trim() === title.trim()) return null;
  return <div className="page-kicker">{text}</div>;
}
