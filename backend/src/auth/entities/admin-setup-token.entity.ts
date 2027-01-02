import { Column, Entity, PrimaryColumn } from 'typeorm';

/**
 * 비밀번호 정하기 주소(SOC-ADDICT-12 ■4) — 한 번만 쓰고 기한이 지나면 못 쓴다.
 * 주소에 든 글자는 어디에도 두지 않고 그 지문(sha256)만 둔다.
 */
@Entity('admin_setup_tokens')
export class AdminSetupToken {
  @PrimaryColumn({ name: 'token_hash', type: 'varchar', length: 64 })
  tokenHash: string;

  /** owner = 관리자 한 사람 · trial = 시험용 계정(시험용 글만 고칠 수 있다) */
  @Column({ type: 'varchar', length: 10 })
  purpose: 'owner' | 'trial';

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt: Date;

  @Column({ name: 'used_at', type: 'timestamptz', nullable: true })
  usedAt: Date | null;
}
