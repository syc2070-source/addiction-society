import { getTranslations } from 'next-intl/server';
import { typeColorVarDark } from '@/lib/addictionTypes';
import { statoryText } from '@/lib/previewMessages';
import { doiHref, type EvidenceCard, type TileType } from '@/lib/statoryEvidence';
import { citeLine } from './StatorySection';
import v from './v4.module.css';

/** 「새로 실린 연구」 줄 — 제목(원문으로) · 저자 · 해 · 나라. 제목은 카드 그대로(SOC-ADDICT-8 ■5). */
export default async function NewCardsList({
  rows,
  locale,
  showType,
}: {
  rows: Array<{ type: TileType; card: EvidenceCard }>;
  locale: string;
  showType: boolean;
}) {
  const t = statoryText(locale, 'main');
  const tt = await getTranslations({ locale, namespace: 'addictionType' });
  return (
    <ul className={v.list}>
      {rows.map(({ type, card }) => {
        const href = card.doi ? doiHref(card.doi) : card.url && /^https?:\/\//i.test(card.url) ? card.url : null;
        return (
          <li key={card.card_id} className={v.newCard} data-new-card={card.card_id}>
            <span className={v.dot} style={{ background: typeColorVarDark(type) }} aria-hidden />
            <span className={v.eventBody}>
              {href ? (
                <a href={href} target="_blank" rel="noopener noreferrer" className={v.link}>
                  {card.title}
                </a>
              ) : (
                card.title
              )}
              <span className={v.meta}>
                {[showType ? tt(type) : '', citeLine(card, locale, t('koreanAuthors'), t('countryUnknown'))]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
