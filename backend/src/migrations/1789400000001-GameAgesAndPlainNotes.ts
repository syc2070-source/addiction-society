import { MigrationInterface, QueryRunner } from 'typeorm';

/** 게임 이용률 — 2024년부터 10~69세 값으로 잇는다. 값은 collect:indicators 가 고침 기록과 함께 바꾼다. */
export const GAME_2024 = {
  code: 'kocca_game_usage_rate',
  breakYears: [2023, 2024],
  nameKo: '게임 이용률 (최근 1년 · 만 10~69세 · 2023년까지 만 10~64·65세)',
  nameEn: 'Game usage rate, past year (ages 10–69; ages 10–64/65 through 2023)',
  methodNote:
    '한국콘텐츠진흥원 「게임이용자 실태조사」(국가승인통계). 2016~2022 만 10~65세(2022 보고서 안에 10~64 표기도 있음) · 2023 만 10~64세 · 2024년부터 만 10~69세. 대상 나이가 넓어져 2023년과 2024년 사이는 비교하지 않는다. 2024년부터의 해끼리는 대상 나이가 같아 비교한다. 10~64세만 보면 2024년 62.8%, 2025년 52.7%였다(2025 보고서 15쪽). 2024년까지는 조사 방식도 해마다 조금씩 바뀌어 비교에 주의가 필요하다(2023 표본 3,000→10,000 · 2024 온라인 비중 확대). 2023 의 −11.5%p 는 설계 변경과 같은 해. 다만 2026년부터 아케이드 게임 보기에 인형뽑기 등 크레인 기기가 들어간다고 적어, 2025년과 2026년을 견줄 때는 이 점을 함께 보아야 한다(2026 보고서 19쪽).',
};

/** 읽는 법 · 단서 글에 보이던 안쪽 이름과 표 부호 → 읽을 수 있는 이름 (값은 그대로) */
export const PLAIN_METHOD: ReadonlyArray<
  [code: string, from: string, to: string]
> = [
  [
    'kcgp_youth_v2',
    'kcgp_youth_gambling_* 와 다른 지표로 둔다',
    '「청소년 도박문제 수준 · 위험군 · 문제군 비율」과 다른 지표로 둔다',
  ],
  [
    'kcgp_youth_gambling_problem_rate',
    '정의·분류는 조사 조사개요(kcgp.or.kr menuNo=200238)와',
    '정의·분류는 한국도박문제예방치유원 누리집의 조사개요와',
  ],
  [
    'knhanes_high_risk_drinking_rate',
    '(orgId=177, tblId=DT_11702_N018) 19세이상',
    ' 표의 19세이상',
  ],
  [
    'knhanes_current_smoking_rate',
    '「음주 및 흡연현황」(idx_cd=2771) 통계표 「현재흡연율」(stts_cd=277103) 전체 행',
    '「음주 및 흡연현황」 통계표 「현재흡연율」 전체 행',
  ],
  [
    'who_alcohol_per_capita_kr',
    'GHO 지표 SA_0000001688 · 남녀 전체(SEX_BTSX)',
    'GHO 지표 「1인당 알코올 소비량(15세 이상)」 · 남녀 전체',
  ],
  [
    'nia_smartphone_overdependence_rate',
    '보도자료·보고서가 적은 전체값만, 계산 0.',
    '보도자료와 보고서가 적은 전체 값을 그대로 옮겼다.',
  ],
];
export const PLAIN_NOTE: ReadonlyArray<
  [code: string, from: string, to: string]
> = [
  [
    'knhanes_high_risk_drinking_rate',
    'KOSIS 표 DT_11702_N018',
    'KOSIS 「고위험음주율 추이」 표',
  ],
  [
    'knhanes_current_smoking_rate',
    'e-나라지표 표 277103 「현재흡연율」',
    'e-나라지표 「현재흡연율」 표',
  ],
  [
    'who_alcohol_per_capita_kr',
    'WHO GHO 표 SA_0000001688 · 대한민국 · Both sexes · 3년 평균 · 값+링크만',
    'WHO GHO 「1인당 알코올 소비량(15세 이상)」 표 · 대한민국 · 남녀 전체 · 3년 평균',
  ],
];

/**
 * SOC-ADDICT-10 ■2 · ■3 — 글과 끊김 자리만 고친다. 지표 값은 한 줄도 바꾸지 않는다.
 */
export class GameAgesAndPlainNotes1789400000001 implements MigrationInterface {
  name = 'GameAgesAndPlainNotes1789400000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "indicators" SET "break_years" = $2::integer[], "name_ko" = $3, "name_en" = $4, "method_note" = $5
        WHERE "code" = $1`,
      [
        GAME_2024.code,
        GAME_2024.breakYears,
        GAME_2024.nameKo,
        GAME_2024.nameEn,
        GAME_2024.methodNote,
      ],
    );
    for (const row of PLAIN_METHOD)
      await queryRunner.query(
        `UPDATE "indicators" SET "method_note" = replace("method_note", $2::text, $3::text) WHERE "code" = $1`,
        [...row],
      );
    for (const row of PLAIN_NOTE)
      await queryRunner.query(
        `UPDATE "observations" SET "note" = replace("note", $2::text, $3::text)
          WHERE "indicator_id" IN (SELECT "id" FROM "indicators" WHERE "code" = $1)`,
        [...row],
      );
  }

  /** 글만 고쳤으므로 되돌리지 않는다 */
  public async down(): Promise<void> {}
}
