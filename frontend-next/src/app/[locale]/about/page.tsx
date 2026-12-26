import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { selfAlternates } from '@/lib/pageMeta';
import PageKicker from '@/components/PageKicker';

/** 소개 (/about) — 발행처 명칭·주소 + 플레이스홀더. 상세 소개문은 후속. */

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'aboutPage' });
  return { title: t('title'), alternates: selfAlternates(locale, '/about') };
}

export default async function AboutPage({
  params,
}: PageProps<'/[locale]/about'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('aboutPage');

  return (
    <main className="page-container page-boxes">
      <div className="page-header">
        <PageKicker text={t('kicker')} title={t('title')} />
        <h1 className="page-title">{t('title')}</h1>
      </div>

      <section className="report-section">
        <h2>{t('orgName')}</h2>
        <p className="list-item-meta">
          {t('addressLabel')}: {t('address')}
        </p>
        <p className="page-desc">{t('placeholder')}</p>
      </section>
    </main>
  );
}
