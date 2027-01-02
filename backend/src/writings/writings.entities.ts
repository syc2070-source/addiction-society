import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryColumn,
  PrimaryGeneratedColumn,
} from 'typeorm';
import type { WritingBlock, WritingPart } from './writing-blocks';

/**
 * 글 화면의 판(SOC-ADDICT-12 ■4) — 저장할 때마다 한 줄이 쌓이고 가장 새 줄이 화면에 실린다.
 * 한 번도 고치지 않은 화면은 줄이 없다(사이트에 딸려 온 처음 글이 그대로 실린다).
 */
@Entity('writing_versions')
@Index('IDX_writing_versions_page', ['writing', 'slug', 'id'])
export class WritingVersion {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 40 })
  writing: string;

  @Column({ type: 'varchar', length: 60 })
  slug: string;

  @Column({ type: 'text' })
  title: string;

  @Column({ type: 'jsonb', nullable: true })
  part: WritingPart | null;

  @Column({ type: 'jsonb' })
  blocks: WritingBlock[];

  @Column({ type: 'int' })
  chars: number;

  @Column({ type: 'int' })
  images: number;

  /** base(처음 실린 글) · edit(화면에서 고침) · word(Word 올림) · restore(되돌림) */
  @Column({ type: 'varchar', length: 10 })
  action: string;

  @Column({ name: 'restored_from', type: 'int', nullable: true })
  restoredFrom: number | null;

  @Column({ name: 'created_by', type: 'int', nullable: true })
  createdBy: number | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

/** 글에 넣은 그림 — Render 디스크는 다시 배포하면 사라지므로 자료에 둔다 */
@Entity('writing_images')
export class WritingImage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 40 })
  writing: string;

  @Column({ type: 'varchar', length: 30 })
  mime: string;

  @Column({ type: 'bytea', select: false })
  bytes: Buffer;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

/** 고친 글로 다시 만든 내려받기용 PDF(글마다 하나) */
@Entity('writing_pdfs')
export class WritingPdf {
  @PrimaryColumn({ type: 'varchar', length: 40 })
  writing: string;

  @Column({ type: 'bytea', select: false })
  bytes: Buffer;

  @Column({ type: 'int' })
  size: number;

  @Column({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
