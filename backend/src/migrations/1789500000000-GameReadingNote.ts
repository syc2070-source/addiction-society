import { MigrationInterface, QueryRunner } from 'typeorm';

/** 게임 이용률의 「이 지표 읽는 법」 — 메모 말투를 문장으로(뜻과 수는 그대로 · seed 의 글과 같다) */
export const GAME_READING_NOTE =
  '한국콘텐츠진흥원의 「게임이용자 실태조사」(국가승인통계)에서 옮긴 값이다. 조사 대상은 2016~2022년에 만 10~65세(2022년 보고서에는 10~64세로 적은 곳도 있다), 2023년에 만 10~64세, 2024년부터 만 10~69세이다. 대상 나이가 넓어졌으므로 2023년과 2024년은 비교하지 않는다. 2024년부터는 대상 나이가 같아 해끼리 비교할 수 있다. 만 10~64세만 보면 2024년은 62.8%, 2025년은 52.7%였다(2025년 보고서 15쪽). 2024년까지는 조사 방식도 해마다 조금씩 바뀌었으므로 비교할 때 주의가 필요하다. 표본은 2021년까지 3,000명 안팎, 2022년에 6,000명이다가 2023년에 10,000명이 되었고, 2024년에는 온라인으로 조사한 비중이 커졌다. 2023년의 이용률은 앞 해보다 11.5%p 낮은데, 이 해는 조사 설계가 바뀐 해이기도 하다. 2026년부터는 아케이드 게임의 보기에 인형뽑기 같은 크레인 기기가 들어간다고 적혀 있으므로, 2025년과 2026년을 비교할 때는 이 점을 함께 보아야 한다(2026년 보고서 19쪽).';

/** SOC-ADDICT-11 ■5 — 읽는 법 글 하나만 고친다. 지표 값은 바꾸지 않는다. */
export class GameReadingNote1789500000000 implements MigrationInterface {
  name = 'GameReadingNote1789500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "indicators" SET "method_note" = $2 WHERE "code" = $1`,
      ['kocca_game_usage_rate', GAME_READING_NOTE],
    );
  }

  /** 글만 고쳤으므로 되돌리지 않는다 */
  public async down(): Promise<void> {}
}
