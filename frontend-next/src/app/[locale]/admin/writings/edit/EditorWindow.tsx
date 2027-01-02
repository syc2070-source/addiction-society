'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { EditorContent, NodeViewWrapper, ReactNodeViewRenderer, useEditor, useEditorState, type NodeViewProps } from '@tiptap/react';
import { Node, type Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { TableKit } from '@tiptap/extension-table';
import { Link } from '@/i18n/navigation';
import { blocksToDoc, docToBlocks, type DocNode } from '@/lib/editorDoc';
import { countPage, imageAlt, imageSrc, type WritingPage } from '@/lib/writingBlocks';
import { WritingBody } from '@/components/WritingArticle';
import { errorText, useAdmin } from '../../adminClient';
import { WRITINGS, isWriting, loadPage, webp, type Loaded, type Writing } from '../store';
import s from '../../admin.module.css';

function FigureView({ node, updateAttributes, deleteNode }: NodeViewProps) {
  const { file, cap } = node.attrs as { file: string; cap: string };
  return (
    <NodeViewWrapper className={s.figure} data-drag-handle contentEditable={false}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={imageSrc(file)} alt={imageAlt(cap)} />
      <label className={s.small}>
        그림 설명(번호 · 설명 · 출처)
        <textarea value={cap} onChange={(e) => updateAttributes({ cap: e.target.value })} />
      </label>
      <span>
        <button type="button" className={s.plain} onClick={deleteNode}>
          그림 빼기
        </button>
      </span>
    </NodeViewWrapper>
  );
}
function FootnoteView({ node, updateAttributes, deleteNode }: NodeViewProps) {
  const text = node.attrs.text as string;
  const [open, setOpen] = useState(!text);
  return (
    <NodeViewWrapper as="span" contentEditable={false}>
      <button type="button" className={s.noteMark} title={text} onClick={() => setOpen(!open)}>
        각주
      </button>
      {open && (
        <span className={s.note}>
          <textarea aria-label="각주 글" placeholder="각주에 적을 글" value={text} onChange={(e) => updateAttributes({ text: e.target.value })} />
          <button type="button" className={s.plain} onClick={() => setOpen(false)}>
            닫기
          </button>{' '}
          <button type="button" className={s.plain} onClick={deleteNode}>
            각주 빼기
          </button>
        </span>
      )}
    </NodeViewWrapper>
  );
}
const Figure = Node.create({
  name: 'figure',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes: () => ({ file: { default: '' }, cap: { default: '' }, w: { default: 0 }, h: { default: 0 }, small: { default: null } }),
  parseHTML: () => [{ tag: 'figure[data-file]', getAttrs: (e) => ({ ...(JSON.parse((e as HTMLElement).dataset.file!) as object) }) }],
  renderHTML: ({ node }) => ['figure', { 'data-file': JSON.stringify(node.attrs) }],
  addNodeView: () => ReactNodeViewRenderer(FigureView),
});
const Footnote = Node.create({
  name: 'footnote',
  group: 'inline',
  inline: true,
  atom: true,
  addAttributes: () => ({ text: { default: '' } }),
  parseHTML: () => [{ tag: 'sup[data-note]', getAttrs: (e) => ({ text: (e as HTMLElement).dataset.note }) }],
  renderHTML: ({ node }) => ['sup', { 'data-note': String(node.attrs.text) }],
  addNodeView: () => ReactNodeViewRenderer(FootnoteView, { as: 'span' }),
});

function Tools({ editor, addImage }: { editor: Editor; addImage: (f: File) => void }) {
  const file = useRef<HTMLInputElement>(null);
  const on = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      p: e.isActive('paragraph') && !e.isActive('bulletList') && !e.isActive('orderedList'),
      h2: e.isActive('heading', { level: 2 }),
      h3: e.isActive('heading', { level: 3 }),
      b: e.isActive('bold'),
      ul: e.isActive('bulletList'),
      ol: e.isActive('orderedList'),
      undo: e.can().undo(),
      redo: e.can().redo(),
    }),
  });
  const b = (label: string, act: () => unknown, pressed?: boolean, disabled = false) => (
    <button type="button" className={s.plain} aria-pressed={pressed} disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={act}>
      {label}
    </button>
  );
  const c = () => editor.chain().focus();
  return (
    <div className={s.tools} role="toolbar" aria-label="편집 도구">
      {b('문단', () => c().clearNodes().run(), on.p)}
      {b('소제목', () => c().clearNodes().setHeading({ level: 2 }).run(), on.h2)}
      {b('작은 소제목', () => c().clearNodes().setHeading({ level: 3 }).run(), on.h3)}
      {b('굵게', () => c().toggleBold().run(), on.b)}
      {b('목록', () => c().toggleBulletList().run(), on.ul)}
      {b('번호 목록', () => c().toggleOrderedList().run(), on.ol)}
      {b('각주', () => c().insertContent({ type: 'footnote', attrs: { text: '' } }).run())}
      <button type="button" className={s.plain} onClick={() => file.current?.click()}>
        그림
      </button>
      <input
        ref={file}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        hidden
        data-image-file
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) addImage(f);
        }}
      />
      {b('취소', () => c().undo().run(), undefined, !on.undo)}
      {b('다시', () => c().redo().run(), undefined, !on.redo)}
    </div>
  );
}

interface Version {
  id: number;
  title: string;
  chars: number;
  images: number;
  action: 'base' | 'edit' | 'word' | 'restore';
  restoredFrom: number | null;
  createdAt: string;
}
const ACTION: Record<Version['action'], string> = { base: '처음 실린 글', edit: '고침', word: 'Word 파일로 갈아 끼움', restore: '되돌림' };

function Versions({ w, slug, current, onRestored }: { w: Writing; slug: string; current: number | null; onRestored: () => void }) {
  const { call, publish } = useAdmin();
  const [rows, setRows] = useState<Version[] | null>(null);
  const [shown, setShown] = useState<(WritingPage & { id: number }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    call<Version[]>(`admin/writings/${w}/${slug}/versions`)
      .then(setRows)
      .catch((e: unknown) => setError(errorText(e)));
  }, [call, w, slug, current]);
  return (
    <section className={s.section} aria-labelledby="versions">
      <h2 id="versions" className="section-title">
        이전 글
      </h2>
      {error && (
        <p role="alert" className={s.error}>
          {error}
        </p>
      )}
      {rows?.length === 0 && <p className="status-note">아직 고친 적이 없습니다.</p>}
      <ul className={s.versions}>
        {rows?.map((v) => (
          <li key={v.id}>
            <span>
              {new Date(v.createdAt).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' })} · {ACTION[v.action]} · 글자{' '}
              {v.chars.toLocaleString('ko-KR')} · 그림 {v.images}
              {v.id === current && ' · 지금 실린 글'}
            </span>
            <span className={s.row}>
              <button
                type="button"
                className={s.plain}
                onClick={() =>
                  shown?.id === v.id
                    ? setShown(null)
                    : void call<WritingPage & { id: number }>(`admin/writings/versions/${v.id}`)
                        .then(setShown)
                        .catch((e: unknown) => setError(errorText(e)))
                }
              >
                {shown?.id === v.id ? '닫기' : '보기'}
              </button>
              {v.id !== current && (
                <button
                  type="button"
                  className={s.plain}
                  data-restore={v.id}
                  onClick={() => {
                    if (!confirm('이 글로 되돌릴까요? 지금 글도 목록에 남아 있습니다.')) return;
                    void call(`admin/writings/versions/${v.id}/restore`, { method: 'POST' })
                      .then(publish)
                      .then(onRestored)
                      .catch((e: unknown) => setError(errorText(e)));
                  }}
                >
                  이 글로 되돌리기
                </button>
              )}
            </span>
          </li>
        ))}
      </ul>
      {shown && (
        <div className={s.preview}>
          <h3>{shown.title}</h3>
          <WritingBody blocks={shown.blocks} headings={false} />
        </div>
      )}
    </section>
  );
}

function EditPage({ w, slug, start, reload }: { w: Writing; slug: string; start: Loaded; reload: (note: string) => void }) {
  const { call, publish } = useAdmin();
  const info = WRITINGS[w];
  const [title, setTitle] = useState(start.page.title);
  const [part, setPart] = useState(start.page.part ?? null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3, 4, 5] },
        blockquote: false,
        code: false,
        codeBlock: false,
        horizontalRule: false,
        italic: false,
        strike: false,
        underline: false,
        trailingNode: false,
        link: { openOnClick: false, autolink: false, protocols: ['http', 'https'] },
      }),
      TableKit.configure({ table: { resizable: false } }),
      Figure,
      Footnote,
    ],
    content: blocksToDoc(start.page.blocks),
    onUpdate: () => setDirty(true),
  });

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener('beforeunload', warn);
    return () => removeEventListener('beforeunload', warn);
  }, [dirty]);

  async function addImage(f: File) {
    setBusy(true);
    setError(null);
    try {
      const img = await webp(f);
      const { file } = await call<{ file: string }>(`admin/writings/${w}/images`, { method: 'POST', body: img.blob, type: 'image/webp' });
      editor!.chain().focus().insertContent({ type: 'figure', attrs: { file, cap: '', w: img.w, h: img.h, small: null } }).run();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    const page: WritingPage = { title: title.trim(), part, blocks: docToBlocks(editor!.getJSON() as DocNode) };
    setBusy(true);
    setError(null);
    try {
      await call(`admin/writings/${w}`, { method: 'PUT', json: { action: 'edit', items: [{ slug, page, base: start.base, from: start.from }] } });
      const shown = await publish();
      setDirty(false);
      const c = countPage(page);
      reload(`저장했습니다(글자 ${c.chars.toLocaleString('ko-KR')} · 그림 ${c.images}). ${shown ? '사이트에 바로 실렸습니다.' : '1분 안에 사이트에 실립니다.'}`);
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }

  return (
    <>
      <div className={s.row}>
        <Link href={info.href(slug)} className="ext-link">
          화면 보기
        </Link>
        <Link href="/admin/writings" className="ext-link">
          글 목록
        </Link>
      </div>
      <div className={s.section}>
        {part && (
          <>
            <label className={s.field}>
              편 이름
              <input className="search-input" value={part.title} onChange={(e) => (setPart({ ...part, title: e.target.value }), setDirty(true))} />
            </label>
            <label className={s.field}>
              편 머리글
              <textarea className="search-input" rows={4} value={part.intro} onChange={(e) => (setPart({ ...part, intro: e.target.value }), setDirty(true))} />
            </label>
          </>
        )}
        <label className={s.field}>
          제목
          <input className={`search-input ${s.title}`} value={title} onChange={(e) => (setTitle(e.target.value), setDirty(true))} data-edit-title />
        </label>
      </div>
      {editor && <Tools editor={editor} addImage={(f) => void addImage(f)} />}
      <div className={s.editor}>
        <EditorContent editor={editor} />
      </div>
      <div className={s.tools}>
        <button type="button" className="btn-submit" disabled={busy || !dirty || !editor} onClick={() => void save()} data-save>
          저장
        </button>
        {dirty && <span className={s.small}>아직 저장하지 않은 내용이 있습니다.</span>}
      </div>
      {error && (
        <p role="alert" className={s.error}>
          {error}
        </p>
      )}
    </>
  );
}

export default function EditorWindow() {
  const [where, setWhere] = useState<{ w: Writing; slug: string } | null | undefined>(undefined);
  const [start, setStart] = useState<(Loaded & { at: number }) | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const w = q.get('writing');
    const slug = q.get('page');
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setWhere(isWriting(w) && WRITINGS[w].pages.some((p) => p.slug === slug) ? { w, slug: slug! } : null);
  }, []);
  const load = useCallback(async () => {
    if (!where) return;
    try {
      setStart({ ...(await loadPage(where.w, where.slug)), at: Date.now() });
      setError(null);
    } catch (e) {
      setError(errorText(e));
    }
  }, [where]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => void load(), [load]);

  if (where === null) return <p className={s.error}>고칠 글을 찾지 못했습니다. 글 목록에서 다시 골라 주세요.</p>;
  return (
    <>
      {note && (
        <p role="status" className={s.done}>
          {note}
        </p>
      )}
      {error && (
        <p role="alert" className={s.error}>
          {error}
        </p>
      )}
      {!where || !start ? (
        <p className="status-note">불러오는 중입니다.</p>
      ) : (
        <>
          <EditPage
            key={start.at}
            w={where.w}
            slug={where.slug}
            start={start}
            reload={(text) => {
              setNote(text);
              void load();
            }}
          />
          <Versions
            w={where.w}
            slug={where.slug}
            current={start.from}
            onRestored={() => {
              setNote('되돌렸습니다. 사이트에도 실렸습니다.');
              void load();
            }}
          />
        </>
      )}
    </>
  );
}
