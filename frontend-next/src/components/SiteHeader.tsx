import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import HeaderMenu from './HeaderMenu';
import LocaleSwitch from './LocaleSwitch';
import { pageOpens, standingSections } from '@/lib/policyMap';

/**
 * 공용 머리 두 줄 (SOC-ADDICT-12 ■1).
 * 윗줄 = 제호 · 소개 문구 | 관리자 · 언어 · 중독뉴스. 아랫줄 = 차림표(데이터 · 분석 · 자료실 · 회복자원).
 */
export default async function SiteHeader() {
  const t = await getTranslations('nav');

  return (
    <header className="site-header">
      <div className="site-header-inner">
        <div className="site-top">
          <div className="site-brand">
            <Link href="/" className="site-logo">
              <span className="site-name">{t('siteName')}</span>
              {t('siteNameSub') && <span className="site-name-sub">{t('siteNameSub')}</span>}
            </Link>
            <p className="site-tagline">{t('tagline')}</p>
          </div>
          <div className="site-tools">
            <Link href="/admin" locale="ko" className="site-tool" prefetch={false} rel="nofollow">
              {t('admin')}
            </Link>
            <LocaleSwitch />
            <a href="https://addictionnews.net" target="_blank" rel="noopener noreferrer" className="site-tool nav-external">
              {t('addictionNews')}
            </a>
          </div>
        </div>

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
        </nav>
        </HeaderMenu>
      </div>
    </header>
  );
}
