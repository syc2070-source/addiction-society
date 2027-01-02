import { setRequestLocale } from 'next-intl/server';
import AdminPage, { adminMeta } from '../AdminPage';
import SetupWindow from './SetupWindow';

type Props = { params: Promise<{ locale: string }> };
export const generateMetadata = async ({ params }: Props) => adminMeta((await params).locale, '비밀번호 정하기');

export default async function Page({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <AdminPage locale={locale} path="/admin/setup" title="비밀번호 정하기" desc="이 화면은 한 번만 쓸 수 있습니다. 로그인할 이메일과 비밀번호를 직접 정합니다." gate={false}>
      <SetupWindow />
    </AdminPage>
  );
}
