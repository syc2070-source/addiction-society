'use client';

import { Link, usePathname } from '@/i18n/navigation';
import { useLocale } from 'next-intl';

/** 현재 페이지를 유지한 채 ko ↔ en 전환 (클라이언트 — 현재 경로 필요) */
export default function LocaleSwitch() {
  const pathname = usePathname();
  const locale = useLocale();

  return (
    <nav className="locale-switch" aria-label={locale === 'en' ? 'Language' : '언어'}>
      <Link
        href={pathname}
        locale="ko"
        className={locale === 'ko' ? 'active' : undefined}
      >
        {/* SOC-R9: 영어 화면은 한글 0 — en 에서는 영어 이름 */}
        {locale === 'en' ? 'Korean' : '한국어'}
      </Link>
      <span aria-hidden>·</span>
      <Link
        href={pathname}
        locale="en"
        className={locale === 'en' ? 'active' : undefined}
      >
        English
      </Link>
    </nav>
  );
}
