'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from '@/i18n/navigation';
import { countPage, type WritingPage } from '@/lib/writingBlocks';
import type { Upload } from '@/lib/writingFiles';
import { API, errorText, useAdmin } from '../adminClient';
import { WRITINGS, download, fileImage, fileName, loadPage, today, withUploadedImages, type Loaded, type Writing } from './store';
import IntroBox from './IntroBox';
import s from '../admin.module.css';

interface Live {
  pages: Array<{ slug: string; version: number; title: string; chars: number; images: number; updatedAt: string }>;
  pdf: { createdAt: string; size: number } | null;
}
interface Ready {
  up: Upload;
  now: Record<string, Loaded>;
}
const day = (iso: string) => new Date(iso).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' });
const n = (x: number) => x.toLocaleString('ko-KR');

function One({ w }: { w: Writing }) {
  const { call, publish } = useAdmin();
  const info = WRITINGS[w];
  const slugs: string[] = info.pages.map((p) => p.slug);
  const [live, setLive] = useState<Live | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [ready, setReady] = useState<Ready | null>(null);
  const [target, setTarget] = useState('');
  const file = useRef<HTMLInputElement>(null);

  const load = useCallback(
    () =>
      fetch(`${API}/api/writings/${w}`, { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error('목록을 불러오지 못했습니다.'))))
        .then((x: Live) => setLive(x))
        .catch((e: unknown) => setNote({ ok: false, text: errorText(e) })),
    [w],
  );
  useEffect(() => void load(), [load]);
  const titleOf = (slug: string) => live?.pages.find((p) => p.slug === slug)?.title ?? info.pages.find((p) => p.slug === slug)!.title;

  async function run(label: string, f: () => Promise<string | null>) {
    setBusy(label);
    setNote(null);
    try {
      const text = await f();
      if (text) setNote({ ok: true, text });
    } catch (e) {
      setNote({ ok: false, text: errorText(e) });
    } finally {
      setBusy(null);
    }
  }
  const current = async (list: readonly string[] = slugs) =>
    Object.fromEntries(await Promise.all(list.map(async (x) => [x, await loadPage(w, x)] as const)));

  /** 올리기 전에 지금 글과 글자 수 · 그림 수를 견주어 보인다 */
  const pick = (f: File) =>
    run('파일을 읽는 중입니다.', async () => {
      const { allPagesFromDocx, onePageFromDocx } = await import('@/lib/writingFiles');
      const buf = new Uint8Array(await f.arrayBuffer());
      const now = await current(target ? [target] : slugs);
      const up = target ? await onePageFromDocx(buf, target, now[target].page) : await allPagesFromDocx(buf, w, slugs);
      setReady({ up, now });
      return null;
    });
  const putWord = () =>
    run('올리는 중입니다.', async () => {
      const { up, now } = ready!;
      const pages = await withUploadedImages(
        up,
        (blob) => call<{ file: string }>(`admin/writings/${w}/images`, { method: 'POST', body: blob, type: 'image/webp' }).then((x) => x.file),
        (i, all) => setBusy(`그림을 올리는 중입니다(${i + 1}/${all}).`),
      );
      await call(`admin/writings/${w}`, {
        method: 'PUT',
        json: { action: 'word', items: Object.entries(pages).map(([slug, page]) => ({ slug, page, base: now[slug].base, from: now[slug].from })) },
      });
      const shown = await publish();
      setReady(null);
      await load();
      return `갈아 끼웠습니다. ${shown ? '사이트에 바로 실렸습니다.' : '1분 안에 사이트에 실립니다.'} 이전 글은 각 글의 「고치기」 화면에서 되돌릴 수 있습니다.`;
    });
  const allPages = async (): Promise<WritingPage[]> => {
    const now = await current();
    return slugs.map((x) => now[x].page);
  };
  const pdfBlob = async () => {
    const { makePdf, pdfDefinition } = await import('@/lib/writingPdf');
    return makePdf(await pdfDefinition(await allPages(), { title: info.name, author: info.author, date: today() }, fileImage));
  };

  const lastEdit = live?.pages.filter((p) => p.slug !== 'intro').map((p) => p.updatedAt).sort().at(-1);
  const pdfOld = !!lastEdit && w !== 'trial' && (!live?.pdf || live.pdf.createdAt < lastEdit);
  const total = (pages: Record<string, WritingPage>) =>
    Object.values(pages).map(countPage).reduce((a, b) => ({ chars: a.chars + b.chars, images: a.images + b.images }), { chars: 0, images: 0 });

  return (
    <section className={s.section} aria-labelledby={`w-${w}`}>
      <h2 id={`w-${w}`} className="section-title">
        {info.name}
      </h2>
      {w !== 'trial' && <IntroBox w={w} />}
      <ul className={s.pages}>
        {slugs.map((slug) => {
          const v = live?.pages.find((p) => p.slug === slug);
          return (
            <li key={slug}>
              <span>
                {titleOf(slug)}
                {v && <span className={s.small}> · {day(v.updatedAt)} 고침</span>}
              </span>
              <span className={s.row}>
                <Link href={`/admin/writings/edit?writing=${w}&page=${slug}`} className="btn-submit">
                  고치기
                </Link>
                <Link href={info.href(slug)} className="ext-link">
                  화면 보기
                </Link>
              </span>
            </li>
          );
        })}
      </ul>

      <h3 className={s.small}>Word 파일로 갈아 끼우기</h3>
      <div className={s.row}>
        {slugs.length > 1 && (
          <select
            className="filter-select"
            aria-label="갈아 끼울 범위"
            value={target}
            onChange={(e) => {
              setTarget(e.target.value);
              setReady(null);
            }}
          >
            <option value="">전체 갈아 끼우기</option>
            {slugs.map((x) => (
              <option key={x} value={x}>
                {titleOf(x)}
              </option>
            ))}
          </select>
        )}
        <input
          ref={file}
          type="file"
          accept=".docx"
          hidden
          data-word-file={w}
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void pick(f);
          }}
        />
        <button type="button" className={s.plain} disabled={!!busy} onClick={() => file.current?.click()}>
          Word 파일 고르기
        </button>
      </div>
      {ready && (
        <div data-word-compare>
          <table className={s.compare}>
            <thead>
              <tr>
                <th>글</th>
                <th>지금 글자 수</th>
                <th>올릴 글자 수</th>
                <th>지금 그림</th>
                <th>올릴 그림</th>
              </tr>
            </thead>
            <tbody>
              {[
                ...Object.entries(ready.up.pages).map(([slug, p]) => [p.title, countPage(ready.now[slug].page), countPage(p)] as const),
                ...(Object.keys(ready.up.pages).length > 1
                  ? [['합계', total(Object.fromEntries(Object.entries(ready.now).map(([k, v]) => [k, v.page]))), total(ready.up.pages)] as const]
                  : []),
              ].map(([title, a, b]) => (
                <tr key={title}>
                  <td>{title}</td>
                  <td>{n(a.chars)}</td>
                  <td>{n(b.chars)}</td>
                  <td>{a.images}</td>
                  <td>{b.images}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className={s.small}>글자 수는 빈칸을 빼고 세었습니다. 아직 아무것도 바뀌지 않았습니다.</p>
          <div className={s.row}>
            <button type="button" className="btn-submit" disabled={!!busy} onClick={() => void putWord()}>
              이대로 갈아 끼우기
            </button>
            <button type="button" className={s.plain} disabled={!!busy} onClick={() => setReady(null)}>
              그만두기
            </button>
          </div>
        </div>
      )}

      <h3 className={s.small}>지금 실린 글 내려받기</h3>
      <div className={s.row}>
        <button
          type="button"
          className={s.plain}
          disabled={!!busy}
          onClick={() =>
            void run('Word 파일을 만드는 중입니다.', async () => {
              const { docxBlob, pagesToDocx } = await import('@/lib/writingFiles');
              download(await docxBlob(await pagesToDocx(await allPages(), fileImage)), fileName(info.title, 'docx'));
              return 'Word 파일을 내려받았습니다.';
            })
          }
        >
          Word 로 내려받기
        </button>
        <button
          type="button"
          className={s.plain}
          disabled={!!busy}
          onClick={() =>
            void run('PDF 를 만드는 중입니다. 긴 책은 1분쯤 걸립니다.', async () => {
              download(await pdfBlob(), fileName(info.title, 'pdf'));
              return 'PDF 를 내려받았습니다.';
            })
          }
        >
          PDF 로 내려받기
        </button>
        {w !== 'trial' && (
          <button
            type="button"
            className={s.plain}
            disabled={!!busy}
            onClick={() =>
              void run('사이트의 PDF 를 새로 만드는 중입니다. 긴 책은 1분쯤 걸립니다.', async () => {
                await call(`admin/writings/${w}/pdf`, { method: 'PUT', body: await pdfBlob(), type: 'application/pdf' });
                await publish();
                await load();
                return '사이트에서 손님이 내려받는 PDF 를 지금 글로 바꾸었습니다.';
              })
            }
          >
            사이트의 PDF 를 지금 글로 바꾸기
          </button>
        )}
      </div>
      {pdfOld && <p className={s.small}>사이트에 걸린 PDF 는 마지막으로 고치기 전의 글입니다. 다 고친 뒤 「사이트의 PDF 를 지금 글로 바꾸기」를 눌러 주세요.</p>}
      {busy && (
        <p role="status" className={s.done}>
          {busy}
        </p>
      )}
      {note && (
        <p role={note.ok ? 'status' : 'alert'} className={note.ok ? s.done : s.error}>
          {note.text}
        </p>
      )}
    </section>
  );
}

export default function WritingsWindow() {
  const { role } = useAdmin();
  return role === 'admin' ? (
    <>
      <One w="book" />
      <One w="gambling-policy" />
    </>
  ) : (
    <One w="trial" />
  );
}
