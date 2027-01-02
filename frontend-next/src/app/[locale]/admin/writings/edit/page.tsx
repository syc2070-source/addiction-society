import { setRequestLocale } from 'next-intl/server';
import AdminPage, { adminMeta } from '../../AdminPage';
import EditorWindow from './EditorWindow';

type Props = { params: Promise<{ locale: string }> };
export const generateMetadata = async ({ params }: Props) => adminMeta((await params).locale, '글 편집');

export default async function Page({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <AdminPage locale={locale} path="/admin/writings" title="글 편집" desc="저장하면 바로 사이트에 실립니다. 이전 글은 모두 남아 있어 언제든 되돌릴 수 있습니다.">
      <EditorWindow />
    </AdminPage>
  );
}
