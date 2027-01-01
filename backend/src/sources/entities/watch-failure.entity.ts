import { Column, Entity, PrimaryColumn } from 'typeorm';

/** 잇달아 실패하고 있는 감시 · 받기(SOC-ADDICT-9 ■4) — 성공하면 줄이 없어진다. */
@Entity('watch_failures')
export class WatchFailure {
  /** 'release:<출처>' · 'monitor:<출처>' · 'news' */
  @PrimaryColumn({ type: 'varchar', length: 80 })
  key: string;

  @Column({ type: 'text' })
  label: string;

  /** 첫 실패부터 며칠째인가(한국 날짜 · 첫날 포함 · 사이에 성공한 적 없음) */
  @Column({ type: 'int' })
  days: number;

  @Column({ type: 'date', name: 'first_failed_on' })
  firstFailedOn: string;

  @Column({ type: 'date', name: 'last_failed_on' })
  lastFailedOn: string;

  @Column({ type: 'text', name: 'last_error', nullable: true })
  lastError: string | null;

  /** 알림을 보낸 때 — 한 번 보내면 풀릴 때까지 다시 보내지 않는다 */
  @Column({ type: 'timestamptz', name: 'alerted_at', nullable: true })
  alertedAt: Date | null;
}
