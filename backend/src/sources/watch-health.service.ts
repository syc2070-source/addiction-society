import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThanOrEqual, Repository } from 'typeorm';
import { SourcesNotifier } from './discord.notifier';
import { WatchFailure } from './entities/watch-failure.entity';

/** 첫 실패부터 한 번도 되지 않은 채 이만큼의 날이 되면 알린다(첫날 포함) */
export const ALERT_AFTER_DAYS = 3;
/** 이보다 오래 읽어 보지 않은 실패는 이어진 것으로 보지 않는다(월요일 감시는 이레마다) */
const STALE_DAYS = 8;
const dayNo = (ymd: string) => Date.parse(`${ymd}T00:00:00Z`) / (24 * 3600_000);

export const kstDate = (d: Date): string =>
  new Date(d.getTime() + 9 * 3600_000).toISOString().slice(0, 10);

/**
 * 감시 · 받기의 잇단 실패 (SOC-ADDICT-9 ■4).
 *
 * fail() 과 ok() 로 결과만 적고, 한 회차가 끝나면 flush() 가 새로 사흘이 된 것과 다시 된 것을 한 글로 보낸다.
 * 같은 실패는 풀릴 때까지 한 번만 보낸다. 통로가 없거나 못 보냈으면 관리자 화면의 붉은 줄이 대신하고,
 * 다음 회차에 다시 보내 본다. 기록이 실패해도 감시를 멈추지 않는다.
 */
@Injectable()
export class WatchHealthService {
  private readonly logger = new Logger(WatchHealthService.name);
  private recovered: string[] = [];

  constructor(
    @InjectRepository(WatchFailure)
    private readonly repo: Repository<WatchFailure>,
    private readonly notifier: SourcesNotifier,
  ) {}

  async fail(
    key: string,
    label: string,
    error: string,
    now: Date = new Date(),
  ): Promise<void> {
    await this.safe(async () => {
      const today = kstDate(now);
      const found = await this.repo.findOne({ where: { key } });
      const row =
        found && dayNo(today) - dayNo(found.lastFailedOn) <= STALE_DAYS
          ? found
          : null;
      await this.repo.save({
        key,
        label,
        // 첫 실패부터 며칠째인가 — 하루에 여러 번 실패해도 하루, 이레마다 보는 출처는 둘째 실패에 8일째
        days: row ? dayNo(today) - dayNo(row.firstFailedOn) + 1 : 1,
        firstFailedOn: row?.firstFailedOn ?? today,
        lastFailedOn: today,
        lastError: error.slice(0, 300),
        alertedAt: row?.alertedAt ?? null,
      });
    });
  }

  async ok(key: string): Promise<void> {
    await this.safe(async () => {
      const row = await this.repo.findOne({ where: { key } });
      if (!row) return;
      if (row.alertedAt) this.recovered.push(row.label);
      await this.repo.delete({ key });
    });
  }

  /** 새로 사흘이 된 실패와 다시 된 것을 한 번에 알린다. */
  async flush(now: Date = new Date()): Promise<void> {
    await this.safe(async () => {
      const due = (await this.failing(now)).filter((r) => !r.alertedAt);
      const back = this.recovered;
      if (due.length === 0 && back.length === 0) return;
      const sent = await this.notifier.notifyText(
        [
          ...(due.length
            ? [
                `🔴 중독사회: 사흘 넘게 잇달아 실패 ${due.length}건`,
                ...due.map(
                  (r) =>
                    `- ${r.label} · ${r.days}일째(${r.firstFailedOn}부터): ${(r.lastError ?? '').slice(0, 120)}`,
                ),
                '다시 될 때까지 이 알림은 되풀이하지 않습니다.',
              ]
            : []),
          ...(back.length
            ? [`🟢 중독사회: 다시 됩니다 — ${back.join(' · ')}`]
            : []),
        ].join('\n'),
        'watch-health',
      );
      if (!sent) return;
      this.recovered = [];
      for (const r of due)
        await this.repo.update({ key: r.key }, { alertedAt: now });
    });
  }

  /** 사흘 넘게 잇달아 실패하고 있는 것 — 감시 차례가 지나 여드레 넘게 읽지 않은 것은 뺀다(월요일 감시는 이레마다) */
  async failing(now: Date = new Date()): Promise<WatchFailure[]> {
    const since = kstDate(new Date(now.getTime() - STALE_DAYS * 24 * 3600_000));
    const rows = await this.repo.find({
      where: { days: MoreThanOrEqual(ALERT_AFTER_DAYS) },
      order: { firstFailedOn: 'ASC', key: 'ASC' },
    });
    return rows.filter((r) => r.lastFailedOn >= since);
  }

  private async safe(fn: () => Promise<void>): Promise<void> {
    try {
      await fn();
    } catch (e: unknown) {
      this.logger.warn(`[watch-health] 기록 실패(무시): ${String(e)}`);
    }
  }
}
