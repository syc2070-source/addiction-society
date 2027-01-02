import { setRequestLocale } from 'next-intl/server';
import AdminPage, { adminMeta } from '../AdminPage';
import PolicyWindow from './PolicyWindow';

type Props = { params: Promise<{ locale: string }> };
export const generateMetadata = async ({ params }: Props) => adminMeta((await params).locale, '정책 갱신 후보');

export default async function Page({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <AdminPage locale={locale} path="/admin/policy" title="정책 갱신 후보" desc="공식 화면의 변화와 중독정책 기사를 모은 목록입니다. 정부 원문으로 확인해 승인한 것만 「한국의 중독정책」 화면에 실립니다.">
      <PolicyWindow />
    </AdminPage>
  );
}
