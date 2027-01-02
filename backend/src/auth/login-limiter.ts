import { HttpException, HttpStatus, Injectable } from '@nestjs/common';

const WINDOW_MS = 15 * 60_000;
/** 한 곳에서 틀릴 수 있는 횟수 · 한 계정에 모든 곳을 더해 틀릴 수 있는 횟수(15분마다) */
export const MAX_PER_PLACE = 5;
export const MAX_PER_ACCOUNT = 30;
const MAX_KEYS = 5000;

/** 로그인 · 비밀번호 정하기의 시도 횟수 제한(SOC-ADDICT-12 ■4). 이 서버는 한 대라 기억에 둔다. */
@Injectable()
export class LoginLimiter {
  private readonly fails = new Map<string, number[]>();

  private recent(key: string, now: number): number[] {
    return (this.fails.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  }

  check(place: string, account: string, now = Date.now()): void {
    if (
      this.recent(`p:${place}`, now).length >= MAX_PER_PLACE ||
      this.recent(`a:${account}`, now).length >= MAX_PER_ACCOUNT
    )
      throw new HttpException(
        '여러 번 틀려 잠시 막았습니다. 15분 뒤에 다시 해 주세요.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
  }

  /** 확인하기 전에 먼저 적는다 — 한꺼번에 여러 번 보내도 횟수를 넘지 못한다 */
  take(place: string, account: string, now = Date.now()): void {
    this.check(place, account, now);
    if (this.fails.size > MAX_KEYS)
      for (const k of this.fails.keys())
        if (this.recent(k, now).length === 0) this.fails.delete(k);
    for (const k of [`p:${place}`, `a:${account}`])
      this.fails.set(k, [...this.recent(k, now), now]);
  }

  clear(place: string, account: string): void {
    this.fails.delete(`p:${place}`);
    this.fails.delete(`a:${account}`);
  }
}

/** 부른 곳 — Render 앞단(Cloudflare)이 적어 주는 주소 · 없으면 연결 주소 */
export const placeOf = (req: {
  headers: Record<string, unknown>;
  ip?: string;
}): string => {
  const cf = req.headers['cf-connecting-ip'];
  return (typeof cf === 'string' && cf) || req.ip || 'unknown';
};
