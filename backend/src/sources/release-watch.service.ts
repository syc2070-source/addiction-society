import {
  Injectable,
  Logger,
  Optional,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Not, Repository } from 'typeorm';
import { Source } from './entities/source.entity';
import { SourceEventsService } from './source-events.service';
import { SourcesNotifier } from './discord.notifier';
import { WatchHealthService } from './watch-health.service';
import { computeNextExpected } from './next-expected.util';
import {
  RELEASE_WATCHES,
  isFreshRelease,
  latestRelease,
  type ReleaseWatch,
} from './release-watch';

const UA = 'AddictionSociety-Observatory/1.0 (+https://addictionsociety.net)';
const GAP_MS = 2000;
/** 처음 한 번 읽기 — 앱이 뜬 뒤 이만큼 기다린다(기동 검사를 늦추지 않게) */
const FIRST_RUN_DELAY_MS = 20_000;

/**
 * 해마다 한 번 나오는 조사다 — 예정 달보다 일찍 나온 해(12월 29일 · 예정 2월)에
 * 바로 다음 달을 「다음 발표」로 잡지 않게, 여섯 달 안이면 한 해 미룬다.
 */
export function afterRelease(
  next: string | null,
  released: string | null,
): string | null {
  if (!next || !released) return next;
  const days = (Date.parse(next) - Date.parse(released)) / 86_400_000;
  return days < 183 ? `${Number(next.slice(0, 4)) + 1}${next.slice(4)}` : next;
}

/**
 * 조사 결과 감시(SOC-ADDICT-8 ■2) — 09:00 발표 감시가 끝에 부른다. 규칙은 release-watch.ts.
 * 읽은 적이 한 번도 없으면(새 칸이 생긴 배포 뒤) 기동하고 한 번 돈다.
 */
@Injectable()
export class ReleaseWatchService implements OnApplicationBootstrap {
  private readonly logger = new Logger(ReleaseWatchService.name);

  constructor(
    @InjectRepository(Source) private readonly repo: Repository<Source>,
    private readonly events: SourceEventsService,
    private readonly notifier: SourcesNotifier,
    @Optional() private readonly health?: WatchHealthService,
  ) {}

  onApplicationBootstrap(): void {
    if (!process.env.RENDER || process.env.DAILY_JOBS_ENABLED === 'false')
      return;
    setTimeout(() => {
      this.repo
        .count({ where: { latestRelease: Not(IsNull()) } })
        .then((n) => (n === 0 ? this.runSafe() : undefined))
        .catch((e: unknown) =>
          this.logger.error(`[release] 첫 읽기 실패(무시): ${String(e)}`),
        );
    }, FIRST_RUN_DELAY_MS).unref();
  }

  async runSafe(): Promise<void> {
    try {
      await this.run();
    } catch (e: unknown) {
      this.logger.error(`[release] 예외(무시): ${String(e)}`);
    }
  }

  async run(
    get: (w: ReleaseWatch) => Promise<string> = (w) => this.page(w),
    now: Date = new Date(),
    gapMs = GAP_MS,
  ): Promise<{ read: string[]; failed: string[]; published: string[] }> {
    const out = {
      read: [] as string[],
      failed: [] as string[],
      published: [] as string[],
    };
    const sources = new Map(
      (
        await this.repo.find({
          where: { id: In(RELEASE_WATCHES.map((w) => w.sourceId)) },
        })
      ).map((s) => [s.id, s]),
    );
    for (const w of RELEASE_WATCHES) {
      const s = sources.get(w.sourceId);
      if (!s) continue;
      try {
        const r = latestRelease(await get(w), w, now);
        if (!r) throw new Error('제목이 맞는 줄이 없음');
        const fresh =
          !w.yearOnly && isFreshRelease(r, s.lastPublishedAt ?? null, now);
        const update: Partial<Source> = { latestRelease: r };
        if (fresh) {
          update.lastPublishedAt = r.date;
          update.nextExpectedAt = afterRelease(
            computeNextExpected(
              {
                cadence: s.cadence,
                expectedMonth: s.expectedMonth,
                lastPublishedAt: r.date,
              },
              now,
            ),
            r.date,
          );
        }
        await this.repo.update(s.id, update);
        out.read.push(s.id);
        await this.health?.ok(`release:${s.id}`);
        if (fresh) {
          await this.events.record({
            sourceId: s.id,
            eventType: 'published',
            prevPublishedAt: s.lastPublishedAt ?? null,
            newPublishedAt: r.date,
            detail: {
              method: 'release-board',
              year: r.year,
              title: r.title,
              url: r.url,
              prevExpectedAt: s.nextExpectedAt ?? null,
              newExpectedAt: update.nextExpectedAt ?? null,
            },
            notified: true,
          });
          await this.notifier.notify(s, 'change');
          out.published.push(s.id);
        }
        this.logger.log(
          `[release] ${s.id} ${r.year}년 결과 · ${r.date ?? '날짜 없음'}${fresh ? ' → 새 발표' : ''}`,
        );
      } catch (e: unknown) {
        // 못 읽으면 앞서 읽은 것을 그대로 둔다
        out.failed.push(w.sourceId);
        await this.health?.fail(
          `release:${w.sourceId}`,
          `결과 게시판 읽기 · ${s.titleKo}`,
          e instanceof Error ? e.message : String(e),
          now,
        );
        this.logger.warn(
          `[release] ${w.sourceId} 못 읽음: ${e instanceof Error ? e.message : String(e)}`,
        );
      }
      if (gapMs > 0) await new Promise((r) => setTimeout(r, gapMs));
    }
    return out;
  }

  private async page(w: ReleaseWatch): Promise<string> {
    const res = await fetch(w.url, {
      headers: { 'User-Agent': UA },
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.text();
  }
}
