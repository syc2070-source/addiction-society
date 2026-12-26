import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { fetchPolicyDocuments } from '@/lib/api';
import ListPagination from '@/components/ListPagination';
import {
  countryLabel,
  documentTitleLabel,
  englishOrEmpty,
} from '@/lib/enLabels';
import { withoutFieldCodes } from '@/lib/policyText';
import { selfAlternates } from '@/lib/pageMeta';
import PageKicker from '@/components/PageKicker';

/** 정책문서 목록 (/policy) — 카드 + 검색 수준 이식 (관리자 기능 제외) */

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'policyPage' });
  return { title: t('title'), alternates: selfAlternates(locale, '/policy') };
}

export default async function PolicyPage({
  params,
  searchParams,
}: PageProps<'/[locale]/policy'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const search = typeof sp.search === 'string' ? sp.search : undefined;
  const page = Math.max(1, parseInt(String(sp.page || '1'), 10) || 1);

  const t = await getTranslations('policyPage');
  const tc = await getTranslations('common');
  const result = await fetchPolicyDocuments({ page, search });
  const totalPages = result ? Math.ceil(result.total / result.limit) : 0;
  const docDesc = (d: { summary?: string | null; description?: string | null }) =>
    locale === 'en'
      ? englishOrEmpty(d.description, locale)
      : withoutFieldCodes(d.summary || d.description || '');

  return (
    <main className="page-container page-boxes">
      <div className="page-header">
        <PageKicker text={t('kicker')} title={t('title')} />
        <h1 className="page-title">{t('title')}</h1>
        <p className="page-desc">{t('desc')}</p>
      </div>

      <form method="get" className="search-form">
        <input
          type="text"
          name="search"
          className="search-input"
          defaultValue={search}
          placeholder={t('searchPlaceholder')}
        />
        <button type="submit" className="btn-submit">
          {tc('searchButton')}
        </button>
      </form>

      {!result ? (
        <p className="status-note">{tc('unavailable')}</p>
      ) : result.data.length === 0 ? (
        <p className="status-note">
          {search ? tc('empty') : tc('collectingEmpty')}
        </p>
      ) : (
        <>
          <div className="list-grid">
            {result.data.map((d) => (
              <div key={d.id} className="list-item">
                <div className="list-item-meta">
                  {d.country && (
                    <span className="tag tag-org">
                      {countryLabel(d.country, locale)}
                    </span>
                  )}
                  {d.year && <span className="tag">{d.year}</span>}
                </div>
                <h3 className="list-item-title">
                  {documentTitleLabel(d, locale)}
                </h3>
                {/* SOC-R9: en 제목이 summary(출처 영어 제목)라 en 은 설명만 — 한국어뿐이면 숨김 */}
                {docDesc(d) && (
                  <p className="list-item-desc">{docDesc(d).slice(0, 140)}{docDesc(d).length > 140 ? '…' : ''}</p>
                )}
                {d.sourceUrl && (
                  <a
                    href={d.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ext-link"
                  >
                    {tc('viewOriginal')}
                  </a>
                )}
              </div>
            ))}
          </div>
          <ListPagination
            basePath="/policy"
            page={page}
            totalPages={totalPages}
            search={search}
          />
        </>
      )}
    </main>
  );
}
