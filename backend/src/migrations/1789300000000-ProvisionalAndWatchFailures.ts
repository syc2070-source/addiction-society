import { MigrationInterface, QueryRunner } from 'typeorm';

/** 지표 메타만 고친다 — 2026 값의 기준이 앞 해와 다르다는 것(값은 collect:indicators 가 넣는다) */
export const METHOD_2026: Record<
  string,
  { from: number[] | null; to: number[]; note: string }
> = {
  kocca_game_usage_rate: {
    from: [2023],
    to: [2023, 2026],
    note: ' 2026 은 보고서에 10~64세 값이 없어 10~69세 값을 실었다 — 앞 해와 비교하지 않는다.',
  },
  kcgp_youth_v2: {
    from: null,
    to: [2026],
    note: ' 2026년부터 평생 경험을 묻는 방식이 바뀌었다(해 본 적이 있는지 한 번에 묻던 것 → 도박 유형별로 묻고 한 가지 이상이면 경험자로 셈) — 앞 해와 비교하지 않는다(2026 보고서 21쪽).',
  },
};

/**
 * SOC-ADDICT-9 — 덧붙이기만(지움 0 · 실린 값 변경 0).
 *  - observations.provisional: 잠정치 표시를 값의 속성으로(지금은 단서 글에 「잠정치」가 있는 줄만 참)
 *  - indicators: 게임 이용률 · 청소년 평생 도박 경험률의 2026 끊김과 읽는 법 한 줄
 *  - watch_failures: 감시 · 소식 받기가 며칠 잇달아 실패했나(성공하면 줄이 없어진다)
 */
export class ProvisionalAndWatchFailures1789300000000 implements MigrationInterface {
  name = 'ProvisionalAndWatchFailures1789300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "observations" ADD COLUMN IF NOT EXISTS "provisional" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `UPDATE "observations" SET "provisional" = true WHERE "note" LIKE '%잠정치%' AND "provisional" = false`,
    );
    for (const [code, m] of Object.entries(METHOD_2026)) {
      await queryRunner.query(
        `UPDATE "indicators" SET "break_years" = $2::integer[]
          WHERE "code" = $1 AND "break_years" IS NOT DISTINCT FROM $3::integer[]`,
        [code, m.to, m.from],
      );
      await queryRunner.query(
        `UPDATE "indicators" SET "method_note" = "method_note" || $2::text
          WHERE "code" = $1 AND position($2::text in "method_note") = 0`,
        [code, m.note],
      );
    }
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "watch_failures" (
         "key" varchar(80) PRIMARY KEY,
         "label" text NOT NULL,
         "days" integer NOT NULL,
         "first_failed_on" date NOT NULL,
         "last_failed_on" date NOT NULL,
         "last_error" text NULL,
         "alerted_at" timestamptz NULL
       )`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "watch_failures"`);
    await queryRunner.query(
      `ALTER TABLE "observations" DROP COLUMN IF EXISTS "provisional"`,
    );
  }
}
