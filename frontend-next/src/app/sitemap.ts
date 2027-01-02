import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/siteUrl';
import { evidenceTopics } from '@/lib/evidenceMap';
import { loadStatoryExport, typesWithCards } from '@/lib/statoryEvidence';
import { pageOpens, standingSections } from '@/lib/policyMap';
import { loadStoreIndex } from '@/lib/addictStore';
import { BOOK, BOOK_PAGES, bookHref } from '@/lib/book';
import { INTRO_ESSAY_PATH } from '@/lib/introEssay';
import { ESSAYS, ESSAY_PAGES, essayHref } from '@/lib/essays';

/** 현존 페이지 (locale 무접두사 기준). 새 페이지 추가 시 여기에도 등록할 것 */
const PATHS = [
  '',
  '/sources',
  '/calendar',
  '/indicators',
  '/timeline',
  '/lab',
  // 책 첫 화면(한국어 · 영어) — 본문 아홉은 한국어뿐이라 아래에서 따로 넣는다(SOC-ADDICT-11)
  '/book',
  '/gambling-policy',
  '/policy',
  '/research',
  INTRO_ESSAY_PATH,
  '/recovery',
  '/about',
  '/evidence-map',
  // 나라 목록(SOC-ADDICT-1 ■3) — 나라 쪽은 곳간 파일이 실린 뒤에만(「자료 준비 중」 쪽은 넣지 않는다)
  '/countries',
  ...(loadStoreIndex()?.countries.map((c) => `/countries/${c.iso3}`) ?? []),
  // 정책 쪽 — 칸 일곱 가운데 넷 이상이 설 때만(SOC-R24 결정 7 · 주제 쪽은 noindex 라 넣지 않음)
  ...(pageOpens(standingSections()) ? ['/policy-map'] : []),
  // 근거 지도 주제는 index.json 에서 자동으로 (SOC-R2)
  ...evidenceTopics().map((tp) => `/evidence-map/${tp}`),
  // 연구는 무엇을 말하나 — 실물 Statory 카드가 있는 유형만(SOC-R22 ■3 · /preview 는 넣지 않음)
  ...evidenceTypePaths(),
];

function evidenceTypePaths(): string[] {
  const real = loadStatoryExport();
  return real ? typesWithCards(real.data).map((t) => `/evidence/${t}`) : [];
}

/** sitemap.xml — ko(무접두사)·en 쌍 + hreflang alternate */
export default function sitemap(): MetadataRoute.Sitemap {
  const chapters: MetadataRoute.Sitemap = [
    ...BOOK_PAGES.map((p) => ({ path: bookHref(p.slug), date: BOOK.date })),
    ...ESSAY_PAGES.map((p) => ({ path: essayHref(p.slug), date: ESSAYS.date })),
  ].map((p) => ({
    url: `${SITE_URL}${p.path}`,
    lastModified: p.date,
    changeFrequency: 'yearly',
    priority: 0.7,
  }));
  const pages: MetadataRoute.Sitemap = PATHS.map((p) => ({
    url: `${SITE_URL}${p || '/'}`,
    lastModified: new Date(),
    changeFrequency: 'daily',
    priority: p === '' ? 1 : 0.7,
    alternates: {
      languages: {
        ko: `${SITE_URL}${p || '/'}`,
        en: `${SITE_URL}/en${p}`,
      },
    },
  }));
  return [...pages, ...chapters];
}
