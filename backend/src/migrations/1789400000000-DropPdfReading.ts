import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * SOC-ADDICT-10 ■1 — PDF 자동 읽기를 걷어내며 그 설정(sources.access_detail 의 세 칸)과 비고 글을 지운다.
 * 발표 감시가 쓰는 칸(board · detect · tls)과 지표 값 · review_batch 칸은 건드리지 않는다.
 */
export class DropPdfReading1789400000000 implements MigrationInterface {
  name = 'DropPdfReading1789400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "sources" SET
         "access_detail" = "access_detail" - 'pdf' - 'parser_adapter' - 'pdf_rounds',
         "notes" = replace("notes", '. PDF 자동추출 대상(AS-M3-2d) · 회차 3종(AS-PDF-RUN)', '')
       WHERE "id" = 'kcgp_youth'`,
    );
  }

  /** 읽는 코드가 없어 되돌릴 것이 없다 */
  public async down(): Promise<void> {}
}
