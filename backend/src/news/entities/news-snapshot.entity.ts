import { Column, Entity, PrimaryColumn } from 'typeorm';

/**
 * 중독뉴스에서 받아 둔 기사 묶음 (SOC-ADDICT-8 ■3 · ■4).
 * 열쇠: 'home'(대문) · 'country:<ISO3>'(나라마다). 새로 받으면 그 줄을 통째로 갈아 끼운다 —
 * 중독뉴스에서 내려간 기사는 그 묶음을 다시 받을 때 사라지고(대문은 다음 회차 · 나라는 기사 수가 바뀌거나 7일 뒤), 못 받은 회차에는 마지막 것이 날짜와 함께 남는다.
 */
@Entity('news_snapshots')
export class NewsSnapshot {
  @PrimaryColumn({ type: 'varchar', length: 40 })
  key: string;

  @Column({ type: 'jsonb' })
  payload: Record<string, unknown>;

  @Column({ name: 'fetched_at', type: 'timestamptz' })
  fetchedAt: Date;
}
