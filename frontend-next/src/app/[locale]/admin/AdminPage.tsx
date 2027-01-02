import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Link } from '@/i18n/navigation';
import AdminGate from './adminClient';

/** 관리자 화면의 틀 — 오너만 쓰므로 한국어로만 두고, 검색에 나오지 않게 한다 (SOC-ADDICT-12 ■4) */
export const adminMeta = (locale: string, title: string): Metadata => ({
  title: locale === 'en' ? 'Site administration' : title,
  robots: { index: false, follow: false },
});

export default function AdminPage({
  locale,
  path,
  title,
  desc,
  gate = true,
  children,
}: {
  locale: string;
  path: string;
  title: string;
  desc?: string;
  /** 로그인 없이 여는 화면(비밀번호 정하기)은 false */
  gate?: boolean;
  children: ReactNode;
}) {
  if (locale === 'en')
    return (
      <main className="page-container">
        <div className="page-header">
          <h1 className="page-title">Site administration</h1>
          <p className="page-desc">This page is for the site owner and is available in Korean only.</p>
          <Link href={path} locale="ko" className="ext-link">
            Open (Korean)
          </Link>
        </div>
      </main>
    );
  return (
    <main className="page-container">
      <div className="page-header">
        {path !== '/admin' && (
          <p>
            <Link href="/admin" className="ext-link">
              ← 관리자 첫 화면
            </Link>
          </p>
        )}
        <h1 className="page-title">{title}</h1>
        {desc && <p className="page-desc">{desc}</p>}
      </div>
      {gate ? <AdminGate>{children}</AdminGate> : children}
    </main>
  );
}
