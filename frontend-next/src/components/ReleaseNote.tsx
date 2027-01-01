import { getTranslations } from 'next-intl/server';
import type { PendingRelease } from '@/lib/api';

/**
 * 「○○○○년 결과가 발표되었습니다 · 값은 확인 뒤 싣습니다 · 원문 ↗」 (SOC-ADDICT-8 ■2).
 * 실린 잠정값의 확정 통계집이 나오면 「확정 결과가 발표되었습니다 · 값은 확인 뒤 바꿉니다」(SOC-ADDICT-9 ■2).
 * 발표 감시가 알려 준 해가 실은 값보다 새 것일 때만 서버가 목록에 넣는다 — 값이 옮겨지면 저절로 없어진다.
 */
export default async function ReleaseNote({
  item,
  locale,
  withName = false,
  className,
  linkClassName,
}: {
  item: PendingRelease;
  locale: string;
  withName?: boolean;
  className?: string;
  linkClassName?: string;
}) {
  const t = await getTranslations({ locale, namespace: 'releases' });
  const name = locale === 'en' ? item.nameEn : item.nameKo;
  return (
    <p className={className} data-release={item.code}>
      {withName && name ? `${name} · ` : ''}
      {t(item.kind === 'final' ? 'final' : 'note', { year: String(item.releaseYear) })}{' · '}
      <a href={item.url} target="_blank" rel="noopener noreferrer" className={linkClassName}>
        {t('original')}
      </a>
    </p>
  );
}
