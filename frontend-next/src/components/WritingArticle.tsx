import { Fragment, type ReactNode } from 'react';
import { Link } from '@/i18n/navigation';
import { headingIds, imageAlt, imageSrc, type WritingBlock, type WritingImage, type WritingPage, type WritingRun } from '@/lib/writingBlocks';
import s from '@/app/[locale]/book/book.module.css';

/** 글 화면의 본문 (SOC-ADDICT-11 ■1 · SOC-ADDICT-12 ■3) — 책의 장과 「도박중독과 정책」의 편이 같은 꼴로 선다. 글은 그대로 그린다. */

function Figure({ b }: { b: WritingImage }) {
  const src = imageSrc(b.file);
  return (
    <figure className={s.figure}>
      {/* 미리 줄여 둔 크기를 그대로 쓴다(화면에 가까워질 때 받는다) */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        srcSet={b.small ? `${src.replace(/\.webp$/, '-s.webp')} ${b.small}w, ${src} ${b.w}w` : undefined}
        sizes={b.small ? '(max-width: 744px) 92vw, 680px' : undefined}
        width={b.w}
        height={b.h}
        alt={imageAlt(b.cap)}
        loading="lazy"
        decoding="async"
      />
      {b.cap && <figcaption>{b.cap}</figcaption>}
    </figure>
  );
}

export function WritingBody({ blocks, headings = true }: { blocks: readonly WritingBlock[]; headings?: boolean }) {
  const ids = headings ? headingIds(blocks) : [];
  const notes: string[] = [];
  const runs = (b: { s: string; r?: WritingRun[] }): ReactNode =>
    b.r
      ? b.r.map((r, i) => {
          if (r.fn !== undefined) {
            notes.push(r.fn);
            const n = notes.length;
            return (
              <sup key={i}>
                <a href={`#note-${n}`} id={`ref-${n}`} aria-label={`각주 ${n}`}>
                  {n}
                </a>
              </sup>
            );
          }
          const x = r.b ? <strong>{r.s}</strong> : r.s;
          return r.href ? (
            <a key={i} href={r.href} target="_blank" rel="noopener noreferrer">
              {x}
            </a>
          ) : (
            <Fragment key={i}>{x}</Fragment>
          );
        })
      : b.s;

  const out: ReactNode[] = [];
  for (let i = 0; i < blocks.length; i += 1) {
    const b = blocks[i];
    if (b.t === 'img') out.push(<Figure key={i} b={b} />);
    else if (b.t === 'table')
      out.push(
        <div key={i} className={s.tableWrap} tabIndex={0} role="group" aria-label="표">
          <table className={s.table}>
            <thead>
              <tr>
                {b.rows[0].map((c, k) => (
                  <th key={k} scope="col">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {b.rows.slice(1).map((r, k) => (
                <tr key={k}>
                  {r.map((c, j) => (
                    <td key={j}>{c}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
    else if (b.t === 'li') {
      // 이어진 목록 문단은 한 목록으로
      const from = i;
      const items: ReactNode[] = [];
      for (let x = blocks[i]; x?.t === 'li' && !!x.o === !!b.o; x = blocks[(i += 1)]) items.push(<li key={i}>{runs(x)}</li>);
      i -= 1;
      out.push(b.o ? <ol key={from}>{items}</ol> : <ul key={from}>{items}</ul>);
    } else {
      const Tag = b.t;
      out.push(
        <Tag key={i} id={ids[i]}>
          {runs(b)}
        </Tag>,
      );
    }
  }
  return (
    <>
      <div className={s.body} data-book-text>
        {out}
      </div>
      {notes.length > 0 && (
        <section className={s.notes} aria-label="각주">
          <ol>
            {notes.map((n, i) => (
              <li key={i} id={`note-${i + 1}`}>
                {n}{' '}
                <a href={`#ref-${i + 1}`} aria-label="본문으로">
                  ↩
                </a>
              </li>
            ))}
          </ol>
        </section>
      )}
    </>
  );
}

interface Near {
  href: string;
  title: string;
}

export default function WritingArticle({
  page,
  slug,
  top,
  by,
  tocTitle,
  prev,
  next,
  jsonLd,
  unit,
  foot,
}: {
  page: WritingPage;
  slug: string;
  top: Near;
  by: { author: string; date: string };
  tocTitle: string;
  prev?: Near;
  next?: Near;
  jsonLd?: string;
  /** 앞뒤로 가는 단위의 이름: 장 · 편 */
  unit: string;
  /** 본문 아래 — 출처로 가는 줄 */
  foot?: React.ReactNode;
}) {
  const ids = headingIds(page.blocks);
  const sections = page.blocks.flatMap((b, i) => (b.t === 'h2' ? [{ id: ids[i]!, s: b.s }] : []));
  return (
    <>
      {jsonLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />}
      <div className={s.top}>
        <Link href={top.href} className={s.link}>
          {top.title}
        </Link>
        <Link href={top.href} className={s.link}>
          차례로
        </Link>
      </div>
      <article data-book={slug}>
        {page.part && (
          <div className={s.part}>
            <p className={s.partTitle} data-book-text>
              {page.part.title}
            </p>
            <div className={s.body} data-book-text>
              <p>{page.part.intro}</p>
            </div>
          </div>
        )}
        <h1 className={s.title} data-book-text>
          {page.title}
        </h1>
        <p className={s.by}>
          {by.author} · <time dateTime={by.date}>{by.date}</time>
        </p>
        {sections.length > 0 && (
          <nav className={s.toc} aria-labelledby="toc-title">
            <p id="toc-title" className={s.tocTitle}>
              {tocTitle}
            </p>
            <ul className={s.sections}>
              {sections.map((x) => (
                <li key={x.id}>
                  <a href={`#${x.id}`}>{x.s}</a>
                </li>
              ))}
            </ul>
          </nav>
        )}
        <WritingBody blocks={page.blocks} />
      </article>
      {foot}
      <nav className={s.pager} aria-label={`앞뒤 ${unit}`}>
        {prev ? (
          <Link href={prev.href} rel="prev">
            <span>← 앞</span>
            {prev.title}
          </Link>
        ) : (
          <span />
        )}
        <Link href={top.href} className={s.pagerTop}>
          차례로
        </Link>
        {next ? (
          <Link href={next.href} rel="next" className={s.next}>
            <span>다음 →</span>
            {next.title}
          </Link>
        ) : (
          <span />
        )}
      </nav>
    </>
  );
}
