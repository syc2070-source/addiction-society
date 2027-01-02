import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

// next-intl 요청 설정(src/i18n/request.ts)을 빌드에 연결
const withNextIntl = createNextIntlPlugin();

/** 책으로 갈아 끼운 옛 글 「중독의 과거와 미래」의 주소(SOC-ADDICT-11 ■2) */
const OLD_ESSAY = "/lab/b1000002-0002-4002-8002-000000000002";

/** 연구 자료로 옮긴 입문 글 「중독이란?」의 옛 주소(SOC-ADDICT-14 ■1) */
const OLD_INTRO = "/lab/b1000001-0001-4001-8001-000000000001";
const INTRO = "/research/what-is-addiction";

const nextConfig: NextConfig = {
  async redirects() {
    return [
      { source: `${OLD_ESSAY}/:rest*`, destination: "/book", permanent: true },
      { source: `/ko${OLD_ESSAY}/:rest*`, destination: "/book", permanent: true },
      { source: `/en${OLD_ESSAY}/:rest*`, destination: "/en/book", permanent: true },
      { source: OLD_INTRO, destination: INTRO, permanent: true },
      { source: `/ko${OLD_INTRO}`, destination: INTRO, permanent: true },
      { source: `/en${OLD_INTRO}`, destination: `/en${INTRO}`, permanent: true },
      // 책 본문은 한국어뿐이다 — 영어 주소는 영어 책 첫 화면으로
      { source: "/en/book/:slug", destination: "/en/book", permanent: false },
      { source: "/en/gambling-policy/:slug", destination: "/en/gambling-policy", permanent: false },
      // 연구 자료는 한 곳으로(SOC-ADDICT-12 ■2)
      { source: "/evidence", destination: "/research", permanent: true },
      { source: "/en/evidence", destination: "/en/research", permanent: true },
    ];
  },
  // 관리자 화면에서 올린 그림과 다시 만든 PDF 를 우리 주소로 보인다(SOC-ADDICT-12 ■4)
  async rewrites() {
    const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";
    return [
      { source: "/book-files/up/:id", destination: `${api}/api/writings/images/:id` },
      { source: "/book-files/pdf/:writing.pdf", destination: `${api}/api/writings/:writing/pdf` },
    ];
  },
  // SOC-R20 ■5: Statory 카드 묶음(파일 운반)을 요청 때 다시 그리는 쪽(ISR)에도 싣는다 — 이 폴더의 json 만
  outputFileTracingIncludes: {
    "/*": ["./data/statory/*.json"],
    // SOC-ADDICT-8 ■4: 나라 페이지가 한 시간마다 다시 그려지므로 나라 자료도 싣는다
    "/*/countries/*": [
      "./data/statory/addict_store/**/*.json",
      "./public/addict-store/values/*.json",
      "./public/globe/small-countries.json",
    ],
  },
};

export default withNextIntl(nextConfig);
