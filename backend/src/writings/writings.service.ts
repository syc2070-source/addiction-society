import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { UserRole } from '../common/enums';
import { WritingImage, WritingPdf, WritingVersion } from './writings.entities';
import {
  cleanBlocks,
  cleanPart,
  countWriting,
  type WritingBlock,
  type WritingPart,
} from './writing-blocks';

/** 고칠 수 있는 글과 그 화면. trial 은 시험용 — 사이트 어디에도 연결하지 않는다 */
export const WRITINGS: Record<string, readonly string[]> = {
  // intro = 목록과 차례에 보이는 소개 글(제목 자리 한국어 · 첫 문단 영어 · SOC-ADDICT-13 ■4)
  book: [
    'intro',
    'part-1',
    'chapter-1',
    'chapter-2',
    'chapter-3',
    'chapter-4',
    'chapter-5',
    'chapter-6',
    'part-3',
    'references',
  ],
  'gambling-policy': [
    'intro',
    ...Array.from({ length: 11 }, (_, i) => `part-${i + 1}`),
    'sources',
  ],
  trial: ['page'],
};
export const TRIAL = 'trial';
const IMAGE_MIME = new Set(['image/webp', 'image/jpeg', 'image/png']);
const MAX_IMAGE = 6 * 1024 * 1024;

export interface Editor {
  id: number;
  role: UserRole;
}

interface PageInput {
  title: string;
  part: WritingPart | null;
  blocks: WritingBlock[];
}

export function readPage(body: unknown): PageInput {
  const o = (body ?? {}) as Record<string, unknown>;
  const title = typeof o.title === 'string' ? o.title.trim() : '';
  if (!title || title.length > 300)
    throw new BadRequestException('제목을 적어 주세요.');
  return { title, part: cleanPart(o.part), blocks: cleanBlocks(o.blocks) };
}

@Injectable()
export class WritingsService {
  constructor(
    @InjectRepository(WritingVersion)
    private readonly versions: Repository<WritingVersion>,
    @InjectRepository(WritingImage)
    private readonly images: Repository<WritingImage>,
    @InjectRepository(WritingPdf)
    private readonly pdfs: Repository<WritingPdf>,
  ) {}

  private known(writing: string, slug?: string): void {
    const pages = Object.hasOwn(WRITINGS, writing) ? WRITINGS[writing] : null;
    if (!pages || (slug !== undefined && !pages.includes(slug)))
      throw new NotFoundException('없는 글입니다.');
  }

  /** 시험용 계정은 시험용 글만 다룬다 */
  private allowed(by: Editor, writing: string, slug?: string): void {
    this.known(writing, slug);
    if (by.role !== UserRole.ADMIN && writing !== TRIAL)
      throw new ForbiddenException('이 글을 고칠 권한이 없습니다.');
  }

  private latest(writing: string, slug: string, em?: EntityManager) {
    return (em?.getRepository(WritingVersion) ?? this.versions).findOne({
      where: { writing, slug },
      order: { id: 'DESC' },
    });
  }

  /** 고친 화면만의 목록 — 차례에 쓸 제목과 소제목까지 */
  async summary(writing: string) {
    this.known(writing);
    const rows = await this.versions
      .createQueryBuilder('v')
      .distinctOn(['v.slug'])
      .where('v.writing = :writing', { writing })
      .orderBy('v.slug')
      .addOrderBy('v.id', 'DESC')
      .getMany();
    const pdf = await this.pdfs.findOne({ where: { writing } });
    return {
      pages: rows.map((v) => ({
        slug: v.slug,
        version: v.id,
        title: v.title,
        part: v.part?.title ?? null,
        sections: v.blocks.flatMap((b) => (b.t === 'h2' ? [b.s] : [])),
        chars: v.chars,
        images: v.images,
        updatedAt: v.createdAt,
      })),
      pdf: pdf ? { createdAt: pdf.createdAt, size: pdf.size } : null,
    };
  }

  async page(writing: string, slug: string) {
    this.known(writing, slug);
    const v = await this.latest(writing, slug);
    if (!v) throw new NotFoundException('고친 적이 없는 화면입니다.');
    return {
      version: v.id,
      title: v.title,
      part: v.part,
      blocks: v.blocks,
      updatedAt: v.createdAt,
    };
  }

  async history(by: Editor, writing: string, slug: string) {
    this.allowed(by, writing, slug);
    const rows = await this.versions.find({
      where: { writing, slug },
      order: { id: 'DESC' },
      select: {
        id: true,
        title: true,
        chars: true,
        images: true,
        action: true,
        restoredFrom: true,
        createdAt: true,
      },
    });
    return rows;
  }

  async version(by: Editor, id: number) {
    const v = await this.versions.findOne({ where: { id } });
    if (!v) throw new NotFoundException('없는 판입니다.');
    this.allowed(by, v.writing, v.slug);
    return v;
  }

  /**
   * 저장 — 앞 판은 그대로 남고 새 판이 쌓인다. 처음 고치는 화면이면 사이트에 실려 있던 글(base)을 첫 판으로 먼저 남긴다.
   * 여러 화면을 함께 저장하면(Word 전체 올리기) 모두 되거나 모두 안 된다.
   */
  async save(
    by: Editor,
    writing: string,
    items: Array<{
      slug: string;
      page: unknown;
      base?: unknown;
      /** 고치기 시작할 때의 판(없었으면 null) */
      from: number | null;
    }>,
    action: 'edit' | 'word',
  ) {
    for (const x of items) this.allowed(by, writing, x.slug);
    const ready = items.map((x) => ({ ...x, page: readPage(x.page) }));
    return this.versions.manager.transaction(async (em) => {
      const out: Array<{
        slug: string;
        version: number;
        chars: number;
        images: number;
      }> = [];
      for (const x of ready) {
        // 같은 화면을 두 창에서 함께 저장해도 차례로
        await em.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
          `writing:${writing}:${x.slug}`,
        ]);
        const now = await this.latest(writing, x.slug, em);
        if ((now?.id ?? null) !== (x.from ?? null))
          throw new ConflictException(
            '그 사이 다른 창에서 이 글을 저장했습니다. 화면을 새로 연 뒤 다시 고쳐 주세요.',
          );
        if (!now && x.base)
          await this.put(em, by, writing, x.slug, readPage(x.base), 'base');
        const v = await this.put(em, by, writing, x.slug, x.page, action);
        out.push({
          slug: x.slug,
          version: v.id,
          chars: v.chars,
          images: v.images,
        });
      }
      return out;
    });
  }

  private put(
    em: EntityManager,
    by: Editor,
    writing: string,
    slug: string,
    page: PageInput,
    action: string,
    restoredFrom: number | null = null,
  ): Promise<WritingVersion> {
    return em.getRepository(WritingVersion).save({
      writing,
      slug,
      ...page,
      ...countWriting(page.title, page.part, page.blocks),
      action,
      restoredFrom,
      createdBy: by.id,
    });
  }

  /** 되돌리기 — 고른 판의 글로 새 판을 쌓는다(지우는 판 없음) */
  async restore(by: Editor, id: number) {
    const v = await this.version(by, id);
    const saved = await this.put(
      this.versions.manager,
      by,
      v.writing,
      v.slug,
      { title: v.title, part: v.part, blocks: v.blocks },
      'restore',
      v.id,
    );
    return { version: saved.id, chars: saved.chars, images: saved.images };
  }

  async addImage(by: Editor, writing: string, mime: string, body: unknown) {
    this.allowed(by, writing);
    if (!IMAGE_MIME.has(mime) || !Buffer.isBuffer(body) || body.length === 0)
      throw new BadRequestException('그림 파일(WebP · JPG · PNG)만 됩니다.');
    if (body.length > MAX_IMAGE)
      throw new BadRequestException('그림이 너무 큽니다(6MB까지).');
    const row = await this.images.save({ writing, mime, bytes: body });
    return { file: `up/${row.id}` };
  }

  async image(id: string): Promise<{ mime: string; bytes: Buffer }> {
    const row = await this.images.findOne({
      where: { id },
      select: { id: true, mime: true, bytes: true },
    });
    if (!row) throw new NotFoundException();
    return row;
  }

  async putPdf(by: Editor, writing: string, body: unknown) {
    this.allowed(by, writing);
    if (
      !Buffer.isBuffer(body) ||
      body.subarray(0, 5).toString('latin1') !== '%PDF-'
    )
      throw new BadRequestException('PDF 파일이 아닙니다.');
    const row = {
      writing,
      bytes: body,
      size: body.length,
      createdAt: new Date(),
    };
    await this.pdfs.upsert(row, ['writing']);
    return { createdAt: row.createdAt, size: row.size };
  }

  async pdf(writing: string): Promise<Buffer> {
    this.known(writing);
    const row = await this.pdfs.findOne({
      where: { writing },
      select: { writing: true, bytes: true },
    });
    if (!row) throw new NotFoundException();
    return row.bytes;
  }

  /** 시험이 끝난 뒤 시험용 글의 판 · 그림 · PDF 를 지운다(다른 글은 지우는 길이 없다) */
  async clearTrial(): Promise<number> {
    const r = await this.versions.delete({ writing: TRIAL });
    await this.images.delete({ writing: TRIAL });
    await this.pdfs.delete({ writing: TRIAL });
    return r.affected ?? 0;
  }
}
