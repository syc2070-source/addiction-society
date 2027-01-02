'use client';

import { Link } from '@/i18n/navigation';
import { useAdmin } from './adminClient';

const MENU = [
  ['/admin/writings', '글 고치기', '「위험사회에서 중독사회로」와 「도박중독과 정책」을 고치고, Word 파일을 올리거나 내려받습니다.'],
  ['/admin/policy', '정책 갱신 후보', '법 개정과 중독정책 기사를 확인해 「한국의 중독정책」 화면에 싣거나 버립니다.'],
  ['/admin/review', '연구 자료 검토', '자동으로 걸러진 연구 자료를 살리거나 숨깁니다.'],
  ['/admin/eco', '정책 문서와 기관 검토', '모아 둔 정책 문서와 기관 정보를 검토합니다.'],
  ['/admin/activity', '수집 상태', '자료를 모으는 작업이 잘 돌고 있는지 봅니다.'],
] as const;

export default function AdminHome() {
  const { role } = useAdmin();
  return (
    <div className="list-grid">
      {(role === 'admin' ? MENU : MENU.slice(0, 1)).map(([href, title, desc]) => (
        <Link key={href} href={href} className="list-item">
          <h2 className="list-item-title">{title}</h2>
          <p className="list-item-desc">{desc}</p>
        </Link>
      ))}
    </div>
  );
}
