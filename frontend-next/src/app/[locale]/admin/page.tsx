import { setRequestLocale } from 'next-intl/server';
import AdminPage, { adminMeta } from './AdminPage';
import AdminHome from './AdminHome';

type Props = { params: Promise<{ locale: string }> };
export const generateMetadata = async ({ params }: Props) => adminMeta((await params).locale, '관리자');

export default async function Page({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <AdminPage locale={locale} path="/admin" title="관리자" desc="글을 고치고, 정책 갱신 후보를 확인하고, 모아 둔 자료를 검토합니다.">
      <AdminHome />
    </AdminPage>
  );
}
