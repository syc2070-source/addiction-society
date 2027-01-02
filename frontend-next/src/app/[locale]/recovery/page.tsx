import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { fetchRecoveryAll } from '@/lib/api';
import ListPagination from '@/components/ListPagination';
import { cityLabel, recoveryAddressLabel, recoveryDescLabel, recoveryNameLabel } from '@/lib/enLabels';
import { selfMeta } from '@/lib/pageMeta';
import { RECOVERY_KINDS, filterRecovery, isKind, kindOf, provinceOf, telHref, webLink } from '@/lib/recoveryView';

/** 회복 지원 기관 (/recovery) — 유형과 시 · 도로 고르고, 기관마다 출처와 확인한 날을 적는다 (SOC-ADDICT-12 ■6) */

const PER_PAGE = 24;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'recoveryPage' });
  return { title: t('title'), description: t('desc'), ...selfMeta(locale, '/recovery') };
}

export default async function RecoveryPage({ params, searchParams }: PageProps<'/[locale]/recovery'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === 'string' && sp[k] ? (sp[k] as string) : undefined);
  const search = one('search');
  const kind = isKind(one('kind')) ? one('kind') : undefined;
  const region = one('region');
  const page = Math.max(1, parseInt(String(sp.page || '1'), 10) || 1);

  const t = await getTranslations('recoveryPage');
  const tc = await getTranslations('common');
  const all = (await fetchRecoveryAll())?.data ?? null;
  const order = new Map(RECOVERY_KINDS.map((k, i) => [k, i]));
  const rows = all
    ? filterRecovery(all, { kind, region, search }).sort(
        (a, b) =>
          order.get(kindOf(a))! - order.get(kindOf(b))! ||
          (a.city ?? '').localeCompare(b.city ?? '', 'ko') ||
          a.name.localeCompare(b.name, 'ko'),
      )
    : [];
  const count = (k: string) => all?.filter((r) => kindOf(r) === k).length ?? 0;
  const regions = [...new Set((all ?? []).map((r) => provinceOf(r.city)).filter((x) => x !== null))].sort((a, b) =>
    a.localeCompare(b, 'ko'),
  );
  const totalPages = Math.ceil(rows.length / PER_PAGE);
  const shown = rows.slice((page - 1) * PER_PAGE, page * PER_PAGE);

  return (
    <main className="page-container page-boxes">
      <div className="page-header">
        <h1 className="page-title">{t('title')}</h1>
        <p className="page-desc">{t('desc')}</p>
      </div>

      <form method="get" className="search-form search-form-wrap">
        <label className="search-field">
          <span>{t('kindLabel')}</span>
          <select name="kind" className="search-input" defaultValue={kind ?? ''}>
            <option value="">{t('allKinds')}</option>
            {RECOVERY_KINDS.filter((k) => count(k) > 0).map((k) => (
              <option key={k} value={k}>
                {t(`kind.${k}`)} ({count(k)})
              </option>
            ))}
          </select>
        </label>
        <label className="search-field">
          <span>{t('regionLabel')}</span>
          <select name="region" className="search-input" defaultValue={region ?? ''}>
            <option value="">{t('allRegions')}</option>
            {regions.map((r) => (
              <option key={r} value={r}>
                {cityLabel(r, locale)}
              </option>
            ))}
          </select>
        </label>
        <label className="search-field search-field-grow">
          <span>{t('searchLabel')}</span>
          <input
            type="text"
            name="search"
            className="search-input"
            defaultValue={search}
            placeholder={t('searchPlaceholder')}
          />
        </label>
        <button type="submit" className="btn-submit">
          {tc('searchButton')}
        </button>
      </form>

      {!all ? (
        <p className="status-note">{tc('unavailable')}</p>
      ) : shown.length === 0 ? (
        <p className="status-note">{tc('empty')}</p>
      ) : (
        <>
          <div className="list-grid">
            <p className="list-count" data-recovery-count={rows.length}>
              {t('count', { n: rows.length })}
            </p>
            {shown.map((r) => {
              const k = kindOf(r);
              const site = webLink(r.website);
              const src = webLink(r.sourceUrl);
              const contact = webLink(r.contactSourceUrl);
              return (
                <div key={r.id} className="list-item" data-recovery-item={k}>
                  <div className="list-item-meta">
                    {r.city && <span className="tag tag-org">{cityLabel(provinceOf(r.city), locale)}</span>}
                    <span className="tag">{t(`kind.${k}`)}</span>
                  </div>
                  <h2 className="list-item-title">{recoveryNameLabel(r.name, locale)}</h2>
                  {recoveryDescLabel(r.description, locale) && (
                    <p className="list-item-desc">{recoveryDescLabel(r.description, locale)}</p>
                  )}
                  <div className="meta-col">
                    {r.address && <span>{recoveryAddressLabel(r.address, locale)}</span>}
                    {r.phone && (
                      <span>
                        <a href={telHref(r.phone)} className="ext-link">
                          ☎ {r.phone}
                        </a>
                      </span>
                    )}
                  </div>
                  {site && (
                    <p>
                      <a href={site} target="_blank" rel="noopener noreferrer" className="ext-link">
                        {t(k === 'selfhelp_link' ? 'openGuide' : 'openSite')}
                      </a>
                    </p>
                  )}
                  {src && (
                    <p className="source-line" data-recovery-source>
                      {t('source')}:{' '}
                      <a href={src} target="_blank" rel="noopener noreferrer">
                        {t('officialList')}
                      </a>
                      {contact && contact !== src && (
                        <>
                          {' · '}
                          <a href={contact} target="_blank" rel="noopener noreferrer">
                            {t('contactSource')}
                          </a>
                        </>
                      )}
                      {r.checkedOn && <> · {t('checkedOn', { date: String(r.checkedOn).slice(0, 10) })}</>}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
          <ListPagination
            basePath="/recovery"
            page={page}
            totalPages={totalPages}
            search={search}
            query={{ ...(kind ? { kind } : {}), ...(region ? { region } : {}) }}
          />
        </>
      )}
    </main>
  );
}
