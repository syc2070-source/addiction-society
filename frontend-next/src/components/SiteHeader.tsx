import Image from 'next/image';
import { getLocale, getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import HeaderMenu from './HeaderMenu';
import LocaleSwitch from './LocaleSwitch';
import { pageOpens, standingSections } from '@/lib/policyMap';

/**
 * 공용 헤더 — 블루프린트 제2장 4그룹 내비.
 */
export default async function SiteHeader() {
  const t = await getTranslations('nav');
  const locale = await getLocale();

  return (
    <header className="site-header">
      <div className="site-header-inner">
        {/* 로고에 국·영문이 모두 포함되어 있으므로 영문 병기 텍스트는 두지 않는다. ko/en 동일. */}
        <Link href="/" className="site-logo">
          <Image
            src="/logo-dark-ink.png"
            alt={locale === 'en' ? 'addiction society' : '중독사회 addiction society'}
            width={97}
            height={40}
            priority
          />
        </Link>

        <HeaderMenu label={t('menu')}>
        <nav id="site-nav" className="site-nav" aria-label={t('main')}>
          <span className="nav-group">
            <span className="nav-group-label">{t('groupData')}</span>
            <Link href="/sources">{t('sources')}</Link>
            <Link href="/calendar">{t('calendar')}</Link>
            <Link href="/indicators">{t('indicators')}</Link>
            {/* SOC-ADDICT-2 ■3: 나라별 자료(지구본 · 나라 목록) */}
            <Link href="/countries">{t('countries')}</Link>
            <Link href="/timeline">{t('timeline')}</Link>
          </span>
          <span className="nav-sep" aria-hidden="true" />
          <span className="nav-group">
            <span className="nav-group-label">{t('groupAnalysis')}</span>
            <Link href="/evidence-map">{t('evidenceMap')}</Link>
            <Link href="/lab">{t('lab')}</Link>
            {/* SOC-R24 ■4: 정책 쪽 — 칸 넷 이상이 서서 쪽이 열릴 때만(결정 7) */}
            {pageOpens(standingSections()) && <Link href="/policy-map">{t('policyMap')}</Link>}
          </span>
          <span className="nav-sep" aria-hidden="true" />
          <span className="nav-group">
            <span className="nav-group-label">{t('groupArchive')}</span>
            <Link href="/policy">{t('policy')}</Link>
            <Link href="/research">{t('research')}</Link>
          </span>
          <span className="nav-sep" aria-hidden="true" />
          <span className="nav-group">
            <Link href="/recovery" className="nav-group-label">{t('recovery')}</Link>
          </span>
          <span className="nav-sep" aria-hidden="true" />
          {/* 생태계 외부 링크 — 내부 nav와 시각 구분(↗ + 앞의 금) */}
          <a
            href="https://addictionnews.net"
            target="_blank"
            rel="noopener noreferrer"
            className="nav-external"
          >
            {t('addictionNews')}
          </a>
        </nav>
        </HeaderMenu>

        <LocaleSwitch />
      </div>
    </header>
  );
}
