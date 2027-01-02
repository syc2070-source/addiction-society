import { setRequestLocale } from 'next-intl/server';
import AdminPage, { adminMeta } from '../AdminPage';
import WritingsWindow from './WritingsWindow';

type Props = { params: Promise<{ locale: string }> };
export const generateMetadata = async ({ params }: Props) => adminMeta((await params).locale, '글 고치기');

export default async function Page({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <AdminPage locale={locale} path="/admin/writings" title="글 고치기" desc="고칠 글을 고르거나, Word 파일로 갈아 끼우거나, 지금 실린 글을 내려받습니다.">
      <WritingsWindow />
    </AdminPage>
  );
}
