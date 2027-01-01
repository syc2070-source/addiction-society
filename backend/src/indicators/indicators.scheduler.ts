import {
  Injectable,
  Logger,
  Optional,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import type { Repository } from 'typeorm';
import { Cron } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import { JobRun } from '../scheduler/entities/job-run.entity';
import { IndicatorPdfService } from './indicator-pdf.service';

/** 점검 기록의 단계 이름 — 이 줄이 있으면 다시 돌지 않는다 */
export const PDF_CHECK_STEP = 'pdf:check-1';
const CHECK_DELAY_MS = 180_000;

/**
 * 지표 PDF 자동추출 크론 (AS-M3-2b) — 셸 수동 실행 제거.
 *
 * 매월 1일 04:00 KST에 **sources.access_detail.pdf=true인 소스 전부**를 순회 추출해
 * observations(pending)로 적재한다(AS-M3-2d: 대상은 env가 아니라 DB에서 온다).
 * 발간 주기가 연/격년이라 월 1회면 새 회차를 한 달 내 포착하기 충분하고,
 * 멱등(이미 approved면 보호, pending이면 갱신)이라 재실행이 안전하다.
 *
 * 기본 비활성: INDICATOR_PDF_CRON_ENABLED='true'일 때만 동작한다. 운영에서 Render의
 * Python 런타임·gov egress를 실측 확인한 뒤 켠다. 크론은 절대 throw 하지 않는다(격리).
 *
 * SOC-ADDICT-9 ■5(2027-01-02): 켜지 않는다. 이 컴퓨터에서 재니
 *  - 2024년부터의 보고서에는 이 어댑터가 찾는 표(위험군 · 문제군)가 없고,
 *  - 정해 둔 세 회차의 파일 주소를 찾지 못하며,
 *  - 300쪽 안팎 보고서를 읽는 데 메모리를 4GB 넘게 쓴다(서버는 512MB — 돌리면 사이트가 내려간다).
 * 서버에서는 표를 읽지 않고 프로그램과 기관 사이트에 닿는지만 기동 뒤 한 번 본다(GET /api/health/pdf).
 */
@Injectable()
export class IndicatorsScheduler implements OnApplicationBootstrap {
  private readonly logger = new Logger(IndicatorsScheduler.name);

  constructor(
    private readonly config: ConfigService,
    private readonly pdf: IndicatorPdfService,
    @Optional()
    @InjectRepository(JobRun)
    private readonly jobRuns?: Pick<
      Repository<JobRun>,
      'count' | 'insert' | 'update'
    >,
  ) {}

  onApplicationBootstrap(): void {
    if (!process.env.RENDER) return;
    setTimeout(() => void this.checkOnce(), CHECK_DELAY_MS).unref();
  }

  /** 서버에서 PDF 프로그램이 도는지 · 기관 사이트에 닿는지 한 번만 본다. 표를 읽거나 값을 만들지 않는다. */
  async checkOnce(): Promise<boolean> {
    try {
      if (
        !this.jobRuns ||
        (await this.jobRuns.count({ where: { step: PDF_CHECK_STEP } })) > 0
      )
        return false;
      // 먼저 적는다 — 도중에 서버가 꺼져도 켜질 때마다 되풀이하지 않는다
      const runId = randomUUID();
      await this.jobRuns.insert({
        runId,
        startedAt: new Date(),
        finishedAt: null,
        step: PDF_CHECK_STEP,
        status: 'fail',
        counts: null,
        error: null,
      });
      const h = await this.pdf.health();
      await this.jobRuns.update(
        { runId },
        {
          finishedAt: new Date(),
          status: h.ok ? 'ok' : 'fail',
          counts: brief(h) as never,
        },
      );
      return true;
    } catch (e: unknown) {
      this.logger.error(`[pdf:check] 예외(무시): ${String(e)}`);
      return false;
    }
  }

  @Cron('0 4 1 * *', { name: 'indicatorKcgpPdf', timeZone: 'Asia/Seoul' })
  async handleMonthly(): Promise<void> {
    if (this.config.get<string>('INDICATOR_PDF_CRON_ENABLED') !== 'true') {
      return; // 기본 비활성
    }
    try {
      const r = await this.pdf.extractAll();
      this.logger.log(`[cron:pdf] 추출 ${JSON.stringify(r)}`);
    } catch (e: unknown) {
      // extractAll은 throw 안 하지만 이중 격리.
      const msg = e instanceof Error ? e.message : String(e);
      this.logger.error(`[cron:pdf] 최상위 예외(무시): ${msg}`);
    }
  }
}

/** 공개 끝점에 둘 만큼만 — 판 · 회차마다 파일 주소를 찾았나와 까닭 */
function brief(h: Record<string, unknown>) {
  const o = h as {
    ok: boolean;
    python: { version?: string; error?: string };
    pdfplumber: { version?: string; error?: string };
    sources: Array<{
      id: string;
      rounds: Array<{
        period: string;
        resolvedUrl: string | null;
        reason: string | null;
      }>;
    }>;
  };
  return {
    ok: o.ok,
    python: o.python.version ?? null,
    pdfplumber: o.pdfplumber.version ?? null,
    rounds: o.sources.flatMap((s) =>
      s.rounds.map((r) => ({
        source: s.id,
        period: r.period,
        found: r.resolvedUrl !== null,
        reason: r.reason,
      })),
    ),
  };
}
