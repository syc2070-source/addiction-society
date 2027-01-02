import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { cleanTitle, toArticles } from '../news/news.util';
import { DEFAULT_NEWS_API_URL } from '../sources/broadcast.util';
import { PolicyUpdate, PolicyWatchState } from './policy-updates.entities';
import {
  POLICY_PAGES,
  isOfficialUrl,
  newsDay,
  policyNews,
  type PolicyPage,
} from './policy-watch';

const UA = 'AddictionSociety-Observatory/1.0 (+https://addictionsociety.net)';
const GAP_MS = 2000;
/** 분기 점검을 마친 날을 두는 자리 */
export const REVIEW_KEY = 'quarterly-review';

/** 감시가 쓰는 알림과 실패 기록 — 부르는 쪽(sources)이 넘긴다 */
export interface WatchHooks {
  notify(text: string): Promise<unknown>;
  ok(key: string): Promise<unknown>;
  fail(key: string, label: string, error: string): Promise<unknown>;
}

@Injectable()
export class PolicyUpdatesService {
  private readonly logger = new Logger(PolicyUpdatesService.name);

  constructor(
    @InjectRepository(PolicyUpdate)
    private readonly updates: Repository<PolicyUpdate>,
    @InjectRepository(PolicyWatchState)
    private readonly states: Repository<PolicyWatchState>,
  ) {}

  /** 공식 화면을 한 번이라도 읽었나(분기 점검 날 한 줄은 빼고 센다) */
  hasBaseline(): Promise<boolean> {
    return this.states
      .count()
      .then((n) => n > 1)
      .catch(() => true);
  }

  /** 공식 화면을 읽어 바뀐 것만 알리고 후보에 넣는다. 처음 읽은 화면은 견줄 값만 둔다. */
  async watchPages(
    hooks: WatchHooks,
    get: (p: PolicyPage) => Promise<string> = (p) => this.fetchText(p.url),
    now: Date = new Date(),
    gapMs = GAP_MS,
  ): Promise<{ read: number; changed: string[]; failed: string[] }> {
    const out = { read: 0, changed: [] as string[], failed: [] as string[] };
    for (const p of POLICY_PAGES) {
      try {
        const s = p.read(await get(p));
        if (!s) throw new Error('화면에서 읽을 곳을 찾지 못함');
        const prev = await this.states.findOne({ where: { key: p.key } });
        const changed = !!prev && prev.value !== s.value;
        if (changed) {
          await this.add({
            key: `${p.key}:${s.value}`.slice(0, 200),
            kind: 'official',
            title: s.text,
            url: p.url,
            source: p.org,
            date: s.date,
          });
          await hooks.notify(
            `📢 중독정책 공식 화면이 바뀌었습니다\n${s.text}\n기관: ${p.org}\n링크: ${p.url}`,
          );
          out.changed.push(p.key);
        }
        await this.states.save({
          key: p.key,
          value: s.value,
          checkedAt: now,
          changedAt: changed ? now : (prev?.changedAt ?? null),
        });
        await hooks.ok(`policy:${p.key}`);
        out.read += 1;
      } catch (e: unknown) {
        const why = e instanceof Error ? e.message : String(e);
        out.failed.push(p.key);
        this.logger.warn(`[policy] ${p.key} 못 읽음: ${why}`);
        await hooks.fail(
          `policy:${p.key}`,
          `중독정책 공식 화면 · ${p.label}`,
          why,
        );
      }
      if (gapMs > 0) await new Promise((r) => setTimeout(r, gapMs));
    }
    this.logger.log(
      `[policy] 공식 화면 ${out.read}곳 읽음 · 바뀜 ${out.changed.length} · 못 읽음 ${out.failed.length}`,
    );
    return out;
  }

  /** 월요일 — 중독뉴스의 「중독정책」 기사를 후보에 넣는다(모델을 부르지 않는다) */
  async collectNews(
    get: () => Promise<unknown> = () =>
      this.fetchText(
        `${(process.env.ADDICTION_NEWS_API_URL?.trim() || DEFAULT_NEWS_API_URL).replace(/\/+$/, '')}/articles/latest?limit=1000`,
      ).then((t) => JSON.parse(t) as unknown),
    now: Date = new Date(),
  ): Promise<number> {
    let added = 0;
    for (const a of policyNews(toArticles(await get()), now)) {
      if (
        await this.add({
          key: `news:${a.id}`,
          kind: 'news',
          title: cleanTitle(a.title, a.source),
          url: a.sourceUrl!,
          source: a.source?.slice(0, 200) ?? null,
          date: newsDay(a),
        })
      )
        added += 1;
    }
    this.logger.log(`[policy] 기사 후보 ${added}건을 더함`);
    return added;
  }

  private async add(
    row: Pick<
      PolicyUpdate,
      'key' | 'kind' | 'title' | 'url' | 'source' | 'date'
    >,
  ): Promise<boolean> {
    const r = await this.updates
      .createQueryBuilder()
      .insert()
      .values(row)
      .orIgnore()
      .returning('id')
      .execute();
    return (r.raw as unknown[]).length > 0;
  }

  list(status: string): Promise<PolicyUpdate[]> {
    return this.updates.find({
      where: {
        status:
          status === 'approved' || status === 'dismissed' ? status : 'pending',
      },
      order: { date: { direction: 'DESC', nulls: 'LAST' }, id: 'DESC' },
      take: 300,
    });
  }

  async decide(
    id: number,
    by: number,
    body: Record<string, unknown>,
  ): Promise<PolicyUpdate> {
    const row = await this.updates.findOne({ where: { id } });
    if (!row) throw new NotFoundException('없는 후보입니다.');
    const s = (k: string) => {
      const v = body?.[k];
      return typeof v === 'string' ? v.trim() : '';
    };
    const decision = s('decision');
    if (decision === 'approve') {
      const title = s('publicTitle');
      const url = s('officialUrl');
      const org = s('officialOrg');
      const day = s('effectiveOn');
      if (!title || title.length > 300)
        throw new BadRequestException('화면에 실을 글을 적어 주세요.');
      if (!isOfficialUrl(url))
        throw new BadRequestException(
          '정부 원문 주소를 적어 주세요(go.kr · korea.kr · assembly.kr).',
        );
      if (!org || org.length > 100)
        throw new BadRequestException('원문을 낸 기관을 적어 주세요.');
      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
        Number.isNaN(Date.parse(`${day}T00:00:00Z`))
      )
        throw new BadRequestException('날짜를 적어 주세요.');
      Object.assign(row, {
        status: 'approved',
        publicTitle: title,
        officialUrl: url,
        officialOrg: org,
        effectiveOn: day,
      });
    } else if (decision === 'dismiss') row.status = 'dismissed';
    else if (decision === 'pending') row.status = 'pending';
    else throw new BadRequestException('승인과 버리기 가운데 골라 주세요.');
    row.decidedAt = new Date();
    row.decidedBy = by;
    return this.updates.save(row);
  }

  /** 손님에게 — 승인한 것만, 오너가 적은 글과 정부 원문 주소만 */
  async published() {
    const rows = await this.updates.find({
      where: { status: 'approved' },
      order: { effectiveOn: 'DESC', id: 'DESC' },
      take: 50,
    });
    const review = await this.states.findOne({ where: { key: REVIEW_KEY } });
    return {
      items: rows.map((r) => ({
        id: r.id,
        title: r.publicTitle,
        url: r.officialUrl,
        org: r.officialOrg,
        date: r.effectiveOn,
        checkedOn: r.decidedAt
          ? new Date(r.decidedAt.getTime() + 9 * 3600_000)
              .toISOString()
              .slice(0, 10)
          : null,
      })),
      reviewedOn: review?.value ?? null,
    };
  }

  /** 분기 점검을 마쳤다 — 화면 아래의 마지막 점검 날이 오늘로 바뀐다 */
  async markReviewed(now: Date = new Date()): Promise<{ reviewedOn: string }> {
    const day = new Date(now.getTime() + 9 * 3600_000)
      .toISOString()
      .slice(0, 10);
    await this.states.save({
      key: REVIEW_KEY,
      value: day,
      checkedAt: now,
      changedAt: now,
    });
    return { reviewedOn: day };
  }

  private async fetchText(url: string): Promise<string> {
    const res = await fetch(url, {
      headers: { 'User-Agent': UA },
      signal: AbortSignal.timeout(60_000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.text();
  }
}
