import { MigrationInterface, QueryRunner } from 'typeorm';
import official from '../recovery/seed/recovery-official.data.json';

/**
 * SOC-ADDICT-12 — 표 여섯과 recovery_resources 의 칸 셋을 더한다(지우는 것 없음).
 *  - writing_versions · writing_images · writing_pdfs: 관리자 화면에서 고친 글의 판 · 그림 · PDF
 *  - admin_setup_tokens: 비밀번호 정하기 주소의 지문(주소의 글자는 저장소에도 DB 에도 없다)
 *  - policy_updates · policy_watch_states: 중독정책 화면의 갱신 후보와 공식 화면의 마지막 모습
 *  - recovery_resources.kind · contact_source_url · checked_on, 공식 목록의 기관 89줄
 * 기관 자료는 이미 있는 줄(이름과 유형이 같음)이면 넣지 않는다.
 */
export const OWNER_TOKEN_EXPIRES = '2027-01-09T06:28:22Z';
export const TRIAL_TOKEN_EXPIRES = '2027-01-03T06:28:22Z';
const CENTER_LIST = 'https://www.mohw.go.kr/menu.es?mid=a10706040400';
const REST_LIST = 'https://www.iapc.or.kr/agencyList.do?idx=124&type=A';

export class WritingsAdminPolicyRecovery1789600000000 implements MigrationInterface {
  name = 'WritingsAdminPolicyRecovery1789600000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE TABLE "writing_versions" (
      "id" SERIAL PRIMARY KEY,
      "writing" character varying(40) NOT NULL,
      "slug" character varying(60) NOT NULL,
      "title" text NOT NULL,
      "part" jsonb,
      "blocks" jsonb NOT NULL,
      "chars" integer NOT NULL,
      "images" integer NOT NULL,
      "action" character varying(10) NOT NULL,
      "restored_from" integer,
      "created_by" integer,
      "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now())`);
    await q.query(
      `CREATE INDEX "IDX_writing_versions_page" ON "writing_versions" ("writing", "slug", "id")`,
    );
    await q.query(`CREATE TABLE "writing_images" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      "writing" character varying(40) NOT NULL,
      "mime" character varying(30) NOT NULL,
      "bytes" bytea NOT NULL,
      "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now())`);
    await q.query(`CREATE TABLE "writing_pdfs" (
      "writing" character varying(40) PRIMARY KEY,
      "bytes" bytea NOT NULL,
      "size" integer NOT NULL,
      "created_at" TIMESTAMP WITH TIME ZONE NOT NULL)`);
    await q.query(`CREATE TABLE "admin_setup_tokens" (
      "token_hash" character varying(64) PRIMARY KEY,
      "purpose" character varying(10) NOT NULL,
      "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL,
      "used_at" TIMESTAMP WITH TIME ZONE)`);
    await q.query(
      `INSERT INTO "admin_setup_tokens" ("token_hash", "purpose", "expires_at") VALUES ($1, 'owner', $2), ($3, 'trial', $4)`,
      [
        'b27890a4167a690691620adfd751e91a09dc0dc1a9a3ea6e95f06b6c16e4517d',
        OWNER_TOKEN_EXPIRES,
        'c310010d922804ed0a97486a04f0c927d94b0196e6f744442f69d614394d7aa3',
        TRIAL_TOKEN_EXPIRES,
      ],
    );
    await q.query(`CREATE TABLE "policy_updates" (
      "id" SERIAL PRIMARY KEY,
      "key" character varying(200) NOT NULL UNIQUE,
      "kind" character varying(10) NOT NULL,
      "title" text NOT NULL,
      "url" text NOT NULL,
      "source" character varying(200),
      "date" date,
      "status" character varying(10) NOT NULL DEFAULT 'pending',
      "public_title" text,
      "official_url" text,
      "official_org" character varying(100),
      "effective_on" date,
      "decided_at" TIMESTAMP WITH TIME ZONE,
      "decided_by" integer,
      "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now())`);
    await q.query(`CREATE TABLE "policy_watch_states" (
      "key" character varying(60) PRIMARY KEY,
      "value" character varying(200) NOT NULL,
      "checked_at" TIMESTAMP WITH TIME ZONE NOT NULL,
      "changed_at" TIMESTAMP WITH TIME ZONE)`);

    await q.query(`ALTER TABLE "recovery_resources"
      ADD "kind" character varying(30),
      ADD "contact_source_url" character varying(500),
      ADD "checked_on" date`);
    // 이미 실린 73곳 — 2027-01-02 에 두 목록과 한 줄씩 맞추어 보았다(다른 것은 아래 두 곳뿐)
    for (const [url, kind] of [
      [CENTER_LIST, 'addiction_center'],
      [REST_LIST, 'smart_rest_center'],
    ])
      await q.query(
        `UPDATE "recovery_resources" SET "kind" = $2, "checked_on" = '2027-01-02' WHERE "source_url" = $1`,
        [url, kind],
      );
    await q.query(
      `UPDATE "recovery_resources" SET "phone" = '042-270-3224' WHERE "name" = '대전스마트쉼센터' AND "phone" = '042-270-3223'`,
    );
    await q.query(
      `UPDATE "recovery_resources" SET "address" = '전남광주통합특별시 서구 내방로 111(치평동 1200) 광주광역시청 3층' WHERE "name" = '광주스마트쉼센터' AND "address" = '광주광역시 서구 내방로 111(치평동 1200) 광주광역시청 3층'`,
    );
    for (const r of official.resources)
      await q.query(
        `INSERT INTO "recovery_resources"
          ("name", "type", "description", "address", "city", "region", "phone", "website", "domains", "source_url", "contact_source_url", "kind", "checked_on", "is_verified", "is_active")
         SELECT $1::varchar, $2, $3, $4, $5, 'KR', $6, $7, $8, $9, $10, $11::varchar, $12, true, true
         WHERE NOT EXISTS (SELECT 1 FROM "recovery_resources" WHERE "name" = $1::varchar AND "kind" = $11::varchar)`,
        [
          r.name,
          r.type,
          r.description,
          r.address,
          r.city,
          r.phone,
          r.website,
          r.domains.length ? r.domains : null,
          r.sourceUrl,
          r.contactSourceUrl,
          r.kind,
          r.checkedOn,
        ],
      );
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(
      `DELETE FROM "recovery_resources" WHERE "kind" IS NOT NULL AND "kind" NOT IN ('addiction_center', 'smart_rest_center')`,
    );
    await q.query(`ALTER TABLE "recovery_resources"
      DROP COLUMN "kind", DROP COLUMN "contact_source_url", DROP COLUMN "checked_on"`);
    for (const t of [
      'policy_watch_states',
      'policy_updates',
      'admin_setup_tokens',
      'writing_pdfs',
      'writing_images',
      'writing_versions',
    ])
      await q.query(`DROP TABLE "${t}"`);
  }
}
