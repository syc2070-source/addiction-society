import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryColumn,
  PrimaryGeneratedColumn,
} from 'typeorm';

/**
 * 「한국의 중독정책」 화면의 갱신 후보(SOC-ADDICT-12 ■5).
 * 후보는 관리자 화면에만 보인다 — 오너가 정부 원문 주소를 적어 승인한 것만 화면에 실린다.
 */
@Entity('policy_updates')
export class PolicyUpdate {
  @PrimaryGeneratedColumn()
  id: number;

  /** 같은 후보를 두 번 넣지 않는 열쇠: news:<기사 번호> · law:<법>:<공포번호> · page:<화면>:<지문> */
  @Column({ type: 'varchar', length: 200, unique: true })
  key: string;

  /** news = 중독뉴스 기사 · official = 공식 화면이 바뀜 */
  @Column({ type: 'varchar', length: 10 })
  kind: 'news' | 'official';

  @Column({ type: 'text' })
  title: string;

  @Column({ type: 'text' })
  url: string;

  /** 매체나 기관 */
  @Column({ type: 'varchar', length: 200, nullable: true })
  source: string | null;

  /** 기사 날 · 공포한 날 */
  @Column({ type: 'date', nullable: true })
  date: string | null;

  @Column({ type: 'varchar', length: 10, default: 'pending' })
  status: 'pending' | 'approved' | 'dismissed';

  /** 승인하며 오너가 적은 글 — 화면에는 이것만 실린다 */
  @Column({ name: 'public_title', type: 'text', nullable: true })
  publicTitle: string | null;

  @Column({ name: 'official_url', type: 'text', nullable: true })
  officialUrl: string | null;

  @Column({
    name: 'official_org',
    type: 'varchar',
    length: 100,
    nullable: true,
  })
  officialOrg: string | null;

  @Column({ name: 'effective_on', type: 'date', nullable: true })
  effectiveOn: string | null;

  @Column({ name: 'decided_at', type: 'timestamptz', nullable: true })
  decidedAt: Date | null;

  @Column({ name: 'decided_by', type: 'int', nullable: true })
  decidedBy: number | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

/** 공식 화면의 마지막 모습(바뀌었는지 견줄 값) */
@Entity('policy_watch_states')
export class PolicyWatchState {
  @PrimaryColumn({ type: 'varchar', length: 60 })
  key: string;

  @Column({ type: 'varchar', length: 200 })
  value: string;

  @Column({ name: 'checked_at', type: 'timestamptz' })
  checkedAt: Date;

  @Column({ name: 'changed_at', type: 'timestamptz', nullable: true })
  changedAt: Date | null;
}
