import { MigrationInterface, QueryRunner } from 'typeorm';
import {
  SOURCE_URL_FIXES_A8,
  fixEventSql,
  fixUpdateSql,
  updatedCount,
} from '../sources/source-url-fixes';

/**
 * SOC-ADDICT-8 — 덧붙이기만(기존 칸 · 행 지움 0).
 *  - news_snapshots: 중독뉴스에서 받아 둔 기사 묶음(열쇠마다 한 줄 · 새로 받으면 통째로 갈아 끼움)
 *  - sources.latest_release: 지표가 걸린 조사의 가장 새 결과(몇 년 결과 · 제목 · 날 · 주소)
 *  - kocca_game 감시 주소: 이름이 바뀐 조사(게임 이용자 조사)를 알아보게(옛 주소일 때만 · 사건 남김)
 */
export class NewsAndReleases1789200000000 implements MigrationInterface {
  name = 'NewsAndReleases1789200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "news_snapshots" (
         "key" varchar(40) PRIMARY KEY,
         "payload" jsonb NOT NULL,
         "fetched_at" timestamptz NOT NULL
       )`,
    );
    await queryRunner.query(
      `ALTER TABLE "sources" ADD COLUMN IF NOT EXISTS "latest_release" jsonb NULL`,
    );
    for (const f of SOURCE_URL_FIXES_A8) {
      const [sql, params] = fixUpdateSql(f);
      const res: unknown = await queryRunner.query(sql, params);
      if (updatedCount(res) === 0) continue;
      const [ev, evParams] = fixEventSql(f, 'SOC-ADDICT-8');
      await queryRunner.query(ev, evParams);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "sources" DROP COLUMN IF EXISTS "latest_release"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "news_snapshots"`);
  }
}
