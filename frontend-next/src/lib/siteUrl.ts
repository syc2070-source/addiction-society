/**
 * 사이트의 대표 주소 (SOC-ADDICT-12 ■7) — 대표 주소 · 공유용 주소 · 사이트 지도가 모두 이것을 쓴다.
 * 환경 값이 없거나 배포 회사가 준 주소(vercel.app)이면 우리 주소를 쓴다.
 */
export const PUBLIC_SITE_URL = 'https://www.addictionsociety.net';

export function siteUrl(env: string | undefined = process.env.NEXT_PUBLIC_SITE_URL): string {
  const v = (env ?? '').trim().replace(/\/+$/, '');
  return !v || /\.vercel\.app$/i.test(v) || /^https?:\/\/addictionsociety\.net$/i.test(v) ? PUBLIC_SITE_URL : v;
}

export const SITE_URL = siteUrl();
