import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { fetchRecoveryResources } from "@/lib/api";
import ListPagination from "@/components/ListPagination";
import {
  cityLabel,
  recoveryAddressLabel,
  recoveryDescLabel,
  recoveryKindLabel,
  recoveryNameLabel,
} from "@/lib/enLabels";
import { selfAlternates } from '@/lib/pageMeta';
import PageKicker from '@/components/PageKicker';

/** 회복자원 목록 (/recovery) — 카드 + 검색 수준 이식 */

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "recoveryPage" });
  return { title: t("title"), alternates: selfAlternates(locale, '/recovery') };
}

export default async function RecoveryPage({
  params,
  searchParams,
}: PageProps<"/[locale]/recovery">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const search = typeof sp.search === "string" ? sp.search : undefined;
  const page = Math.max(1, parseInt(String(sp.page || "1"), 10) || 1);

  const t = await getTranslations("recoveryPage");
  const tc = await getTranslations("common");
  const result = await fetchRecoveryResources({ page, search });
  const totalPages = result ? Math.ceil(result.total / result.limit) : 0;
  // SOC-R10 ■2: type 원문(counseling) 대신 홈과 같은 말
  const th = await getTranslations("home.recoveryType");
  const typeLabel = (type: string) => (th.has(type) ? th(type) : type);

  return (
    <main className="page-container page-boxes">
      <div className="page-header">
        <PageKicker text={t('kicker')} title={t('title')} />
        <h1 className="page-title">{t("title")}</h1>
        <p className="page-desc">{t("desc")}</p>
      </div>

      <form method="get" className="search-form">
        <input
          type="text"
          name="search"
          className="search-input"
          defaultValue={search}
          placeholder={t("searchPlaceholder")}
        />
        <button type="submit" className="btn-submit">
          {tc("searchButton")}
        </button>
      </form>

      {!result ? (
        <p className="status-note">{tc("unavailable")}</p>
      ) : result.data.length === 0 ? (
        <p className="status-note">{tc("empty")}</p>
      ) : (
        <>
          <div className="list-grid">
            {result.data.map((r) => (
              <div key={r.id} className="list-item">
                <div className="list-item-meta">
                  {r.city && (
                    <span className="tag tag-org">
                      {cityLabel(r.city, locale)}
                    </span>
                  )}
                  {r.type && <span className="tag">{typeLabel(r.type)}</span>}
                  {r.isVerified && (
                    <span className="tag tag-accent">
                      {t("verified")}
                    </span>
                  )}
                </div>
                <h3 className="list-item-title">
                  {recoveryNameLabel(r.name, locale)}
                </h3>
                {recoveryKindLabel(r.name, locale) && (
                  <p className="list-item-meta">
                    {recoveryKindLabel(r.name, locale)}
                  </p>
                )}
                {recoveryDescLabel(r.description, locale) && (
                  <p className="list-item-desc">
                    {/* en 영어 설명은 120 자에서 낱말 중간이 잘려 전부 보인다(SOC-R10) */}
                    {locale === "en"
                      ? recoveryDescLabel(r.description, locale)
                      : recoveryDescLabel(r.description, locale).slice(0, 120)}
                  </p>
                )}
                <div className="meta-col">
                  {r.address && (
                    <span>{recoveryAddressLabel(r.address, locale)}</span>
                  )}
                  {r.phone && <span>☎ {r.phone}</span>}
                </div>
                {r.website && (
                  <a
                    href={r.website}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ext-link"
                  >
                    {tc("viewOriginal")}
                  </a>
                )}
              </div>
            ))}
          </div>
          <ListPagination
            basePath="/recovery"
            page={page}
            totalPages={totalPages}
            search={search}
          />
        </>
      )}
    </main>
  );
}
