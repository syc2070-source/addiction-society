import {
  Controller,
  Get,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { JobRun } from './scheduler/entities/job-run.entity';
import { PDF_CHECK_STEP } from './indicators/indicators.scheduler';
import { SourcesNotifier } from './sources/discord.notifier';
import { WatchHealthService } from './sources/watch-health.service';
import { nightlySummary, NightlySummary } from './scheduler/job-runs';
import { Source } from './sources/entities/source.entity';
import { SourceEvent } from './sources/entities/source-event.entity';
import {
  monitorCounts,
  rollSummary,
  type RollSummary,
} from './sources/missed-releases';
import { SourcesService } from './sources/sources.service';
import { visibilityCounts, type VisibilitySummary } from './health-visibility';

const startedAt = new Date().toISOString();

/** SOC-R1 migration 이 넣은 research 검수 칸. 여섯 개가 모두 있어야 true. */
const REVIEW_COLUMNS = [
  'reviewed_by',
  'reviewed_at',
  'review_decision',
  'relevance_score',
  'relevance_reason',
  'relevance_checked_at',
];

/**
 * 배포 확인 길 (SOC-0). Render 가 주입하는 RENDER_GIT_COMMIT 으로 지금 떠 있는
 * 커밋을 돌려준다. 인증·비밀 값은 없다.
 * SOC-R1: schema.review_columns — 검수 칸 migration 이 적용됐는지(열 이름만 조회).
 * (Render 헬스체크는 기존대로 /api/sources/summary — DB 까지 확인.)
 */
@Controller('api/health')
export class HealthController {
  constructor(
    @Optional() private readonly dataSource?: DataSource,
    @Optional() private readonly watchHealth?: WatchHealthService,
    @Optional() private readonly notifier?: SourcesNotifier,
  ) {}

  /**
   * 사흘 넘게 잇달아 실패한 감시 · 받기 (SOC-ADDICT-9 ■4) — 관리자 화면의 붉은 줄이 읽는다.
   * 이름 · 날짜만. 오류 글은 내보내지 않는다. channel = 알림 통로가 있는가.
   */
  @Get('watch')
  async watch() {
    if (!this.watchHealth) throw new ServiceUnavailableException('not ready');
    const rows = await this.watchHealth.failing();
    return {
      channel: this.notifier?.hasChannel() ?? false,
      items: rows.map((r) => ({
        label: r.label,
        days: r.days,
        since: r.firstFailedOn,
        notified: r.alertedAt !== null,
      })),
    };
  }

  /** PDF 점검 결과(SOC-ADDICT-9 ■5) — 한 번 돈 기록. 없으면 null. */
  @Get('pdf')
  async pdf() {
    if (!this.dataSource?.isInitialized)
      throw new ServiceUnavailableException('db not ready');
    const row = await this.dataSource.getRepository(JobRun).findOne({
      where: { step: PDF_CHECK_STEP },
      order: { startedAt: 'DESC' },
    });
    return { checkedAt: row?.startedAt ?? null, result: row?.counts ?? null };
  }

  @Get()
  async get() {
    return {
      ok: true,
      commit: process.env.RENDER_GIT_COMMIT ?? 'local',
      startedAt,
      schema: { review_columns: await this.reviewColumns() },
    };
  }

  /**
   * 밤 예약 기록 (SOC-R3 ■1) — 마지막 회차(시작·끝·단계 표) + 최근 7일 회차·실패 수.
   * 숫자·시각·단계 이름만. 출력 원문(error)·사람 칸은 내보내지 않는다.
   * SOC-R23 ■3: visibility = 숨김 · 보관 수(health-visibility.ts · COUNT 만).
   * job_runs 표가 없으면(migration 전) 503.
   */
  @Get('nightly')
  async nightly(): Promise<
    NightlySummary & {
      monitor: ReturnType<typeof monitorCounts> | null;
      roll: RollSummary | null;
      visibility: VisibilitySummary;
    }
  > {
    if (!this.dataSource?.isInitialized) {
      throw new ServiceUnavailableException('db not ready');
    }
    let summary: NightlySummary;
    try {
      summary = await nightlySummary(this.dataSource.getRepository(JobRun));
    } catch {
      throw new ServiceUnavailableException('job_runs not ready');
    }
    return {
      ...summary,
      monitor: await this.monitor(),
      roll: await this.roll(),
      // SOC-R23 ■3: 숨김 · 보관 수(세기만 · 칸마다 실패하면 null)
      visibility: await visibilityCounts(this.dataSource),
    };
  }

  /**
   * 09:00 이월 줄 (SOC-R18 ■3) — 「지난 예정」 줄(달력 페이지와 같은 길)의 표기별 수 + 마지막 이월 시각.
   * 읽기만 · 실패하면 null(밤 기록은 그대로).
   */
  private async roll(): Promise<RollSummary | null> {
    try {
      const sources = this.dataSource!.getRepository(Source);
      const events = this.dataSource!.getRepository(SourceEvent);
      const [rows, rescheduled] = await Promise.all([
        new SourcesService(sources, events).findMissed(),
        events.find({
          where: { eventType: 'rescheduled' },
          order: { detectedAt: 'DESC' },
          take: 50,
          select: {
            sourceId: true,
            eventType: true,
            detectedAt: true,
            detail: true,
          },
        }),
      ]);
      return rollSummary(rows, rescheduled);
    } catch {
      return null;
    }
  }

  /** 발표 감시 건강 (SOC-R4 ■2) — stale·읽지 못한 소스 수. 실패하면 null(밤 기록은 그대로). */
  private async monitor(): Promise<ReturnType<typeof monitorCounts> | null> {
    try {
      const rows = await this.dataSource!.getRepository(Source).find({
        select: { id: true, status: true, failCount: true },
      });
      return monitorCounts(rows);
    } catch {
      return null;
    }
  }

  private async reviewColumns(): Promise<boolean> {
    if (!this.dataSource?.isInitialized) return false;
    try {
      const rows: { column_name: string }[] = await this.dataSource.query(
        `SELECT column_name FROM information_schema.columns
          WHERE table_schema = current_schema()
            AND table_name = 'research' AND column_name = ANY($1)`,
        [REVIEW_COLUMNS],
      );
      return rows.length === REVIEW_COLUMNS.length;
    } catch {
      return false;
    }
  }
}
