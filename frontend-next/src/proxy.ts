import type { NextRequest } from 'next/server';
import createMiddleware from 'next-intl/middleware';
import { routing } from './i18n/routing';

/**
 * locale 라우팅 프록시 (Next 16에서 middleware.ts의 새 이름).
 * '/'는 ko(무접두사), '/en/...'만 영어. api·정적 자산은 제외.
 */
const handle = createMiddleware(routing);

export default function proxy(request: NextRequest) {
  const response = handle(request);
  // 책 본문은 한국어뿐이다 — 없는 영어 짝을 검색 기계에 알리는 머리글을 뺀다(SOC-ADDICT-11)
  if (/^\/(?:book|gambling-policy|writings)\/./.test(request.nextUrl.pathname)) response.headers.delete('link');
  return response;
}

export const config = {
  matcher: '/((?!api|trpc|_next|_vercel|book-files/|.*\\..*).*)',
};
