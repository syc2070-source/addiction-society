import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import type { AppLocale } from '@/i18n/routing';
import { fetchReport, fetchResearch } from '@/lib/api';
import { labSummaryLabel, reportTitleLabel } from '@/lib/enLabels';
import { INTRO_ESSAY_ID, INTRO_ESSAY_PATH } from '@/lib/introEssay';
import ListPagination from '@/components/ListPagination';
import { selfMeta } from '@/lib/pageMeta';
import { Link } from '@/i18n/navigation';
import { typeColorVar } from '@/lib/addictionTypes';
import { loadStatoryExport, typeTiles } from '@/lib/statoryEvidence';

/** 연구 자료 (/research) — 위는 유형별 연구 논문으로 가는 길, 아래는 새로 나온 학술 연구의 목록. 두 이름을 하나로 합쳤다(SOC-ADDICT-12 ■2) */

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'researchPage' });
  return { title: t('title'), description: t('desc'), ...selfMeta(locale, '/research') };
}

export default async function ResearchPage({
  params,
  searchParams,
}: PageProps<'/[locale]/research'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const search = typeof sp.search === 'string' ? sp.search : undefined;
  const page = Math.max(1, parseInt(String(sp.page || '1'), 10) || 1);

  const t = await getTranslations('researchPage');
  const tc = await getTranslations('common');
  const tl = await getTranslations('labPage');
  const [result, introResult] = await Promise.all([fetchResearch({ page, search }), fetchReport(INTRO_ESSAY_ID)]);
  const intro = introResult?.item ?? null;
  const totalPages = result ? Math.ceil(result.total / result.limit) : 0;
  const tt = await getTranslations('addictionType');
  const papers = loadStatoryExport();
  const tiles = papers ? typeTiles(papers.data, { includeEmpty: false, locale }).filter((x) => x.n > 0) : [];

  return (
    <main className="page-container page-boxes">
      <div className="page-header">
        <h1 className="page-title">{t('title')}</h1>
        <p className="page-desc">{t('desc')}</p>
      </div>

      {tiles.length > 0 && (
        <section className="section-block" aria-labelledby="papers-title">
          <h2 id="papers-title" className="section-title">
            {t('typesTitle')}
          </h2>
          <p className="page-desc">{t('typesDesc')}</p>
          <ul className="type-links">
            {tiles.map((x) => (
              <li key={x.type}>
                <Link href={`/evidence/${x.type}`} className="type-link">
                  <span className="type-link-dot" style={{ background: typeColorVar(x.type) }} aria-hidden />
                  {tt(x.type)}
                  <span className="type-link-n">{t('typeCount', { n: x.n.toLocaleString(locale) })}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="section-block" aria-labelledby="intro-title" data-intro-essay>
        <h2 id="intro-title" className="section-title">
          {t('introTitle')}
        </h2>
        {intro ? (
          <div className="list-grid">
            <Link href={INTRO_ESSAY_PATH} className="list-item">
              <div className="list-item-meta">
                {intro.published_at && <span className="tag">{intro.published_at.slice(0, 10)}</span>}
                {(intro.sections_json?.length ?? 0) > 0 && (
                  <span className="tag">{tl('sections', { count: intro.sections_json!.length })}</span>
                )}
              </div>
              <h3 className="list-item-title">{reportTitleLabel(intro, locale as AppLocale)}</h3>
              <p className="list-item-desc">{labSummaryLabel(intro, locale as AppLocale)}</p>
            </Link>
          </div>
        ) : (
          <p className="status-note">{tc('unavailable')}</p>
        )}
      </section>

      <section className="section-block" aria-labelledby="list-title">
        <h2 id="list-title" className="section-title">
          {t('listTitle')}
        </h2>
        <p className="page-desc">{t('listDesc')}</p>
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
      </section>

      {!result ? (
        <p className="status-note">{tc('unavailable')}</p>
      ) : result.data.length === 0 ? (
        <p className="status-note">
          {search ? tc('empty') : tc('collectingEmpty')}
        </p>
      ) : (
        <>
          <div className="list-grid">
            {result.data.map((r) => (
              <div key={r.id} className="list-item">
                <div className="list-item-meta">
                  {/* 근거 등급 자리(SOC-R2 ■4) — Statory 등급 전까지는 공개 근거만 */}
                  {r.publicBasis && (
                    <span
                      className={
                        r.publicBasis === 'reviewed' ? 'tag tag-accent' : 'tag'
                      }
                      title={t(`basisTitle.${r.publicBasis}`)}
                    >
                      {t(`basis.${r.publicBasis}`)}
                    </span>
                  )}
                  {r.year && <span className="tag">{r.year}</span>}
                  {r.authors && r.authors.length > 0 && (
                    <span>{r.authors.slice(0, 3).join(', ')}</span>
                  )}
                </div>
                <h3 className="list-item-title">{r.title}</h3>
                {(r.summary || r.abstract) && (
                  <p className="list-item-desc">
                    {(r.summary || r.abstract || '').slice(0, 140)}…
                  </p>
                )}
                {r.keywords && r.keywords.length > 0 && (
                  <div className="list-item-meta" style={{ marginTop: 'var(--space-1)' }}>
                    {r.keywords.slice(0, 5).map((k) => (
                      <span key={k} className="tag">
                        {k}
                      </span>
                    ))}
                  </div>
                )}
                {r.sourceUrl && (
                  <a
                    href={r.sourceUrl}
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
            basePath="/research"
            page={page}
            totalPages={totalPages}
            search={search}
          />
        </>
      )}
    </main>
  );
}
