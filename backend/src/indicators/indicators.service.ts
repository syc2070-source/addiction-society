import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Indicator } from './entities/indicator.entity';
import { Observation } from './entities/observation.entity';
import { Source } from '../sources/entities/source.entity';
import { pendingReleases, type PendingRelease } from './pending-releases';
import { IndicatorQueryDto, ObservationQueryDto } from './dto/indicator.dto';

@Injectable()
export class IndicatorsService {
  constructor(
    @InjectRepository(Indicator)
    private readonly indicatorRepo: Repository<Indicator>,
    @InjectRepository(Observation)
    private readonly observationRepo: Repository<Observation>,
    @Optional()
    @InjectRepository(Source)
    private readonly sourceRepo?: Repository<Source>,
  ) {}

  /**
   * 발표는 나왔는데 값이 아직 안 옮겨진 지표 (SOC-ADDICT-8 ■2) — 값이 옮겨지면 저절로 빠진다.
   * 함께: 값을 마지막으로 옮긴 때 · 발표 감시가 마지막으로 읽은 때(화면의 「언제 기준」 줄).
   */
  async releases(): Promise<{
    items: PendingRelease[];
    valuesUpdatedAt: string | null;
    monitoredAt: string | null;
  }> {
    const [indicators, last, sources, provisional] = await Promise.all([
      this.indicatorRepo.find(),
      this.observationRepo
        .createQueryBuilder('o')
        .select('o.indicator_id', 'indicatorId')
        .addSelect('MAX(o.period)', 'period')
        .addSelect('MAX(o.fetched_at)', 'fetchedAt')
        .where("o.status = 'approved'")
        .groupBy('o.indicator_id')
        .getRawMany<{ indicatorId: number; period: string; fetchedAt: Date }>(),
      this.sourceRepo?.find() ?? Promise.resolve([] as Source[]),
      this.observationRepo.find({
        where: { status: 'approved', provisional: true, qualifier: 'total' },
        select: { id: true, indicatorId: true, period: true },
      }),
    ]);
    const lastPeriod = new Map(
      last.map((r) => [Number(r.indicatorId), r.period]),
    );
    const latest = (v: (Date | string | null | undefined)[]) => {
      const t = v.flatMap((x) => (x ? [new Date(x).getTime()] : []));
      return t.length ? new Date(Math.max(...t)).toISOString() : null;
    };
    return {
      items: pendingReleases(
        indicators,
        lastPeriod,
        sources,
        new Set(
          provisional
            .filter((o) => lastPeriod.get(o.indicatorId) === o.period)
            .map((o) => o.indicatorId),
        ),
      ),
      valuesUpdatedAt: latest(last.map((r) => r.fetchedAt)),
      // 실제로 읽어 낸 때만 센다(lastCheckedAt 은 읽기에 실패해도 바뀐다)
      monitoredAt: latest(sources.map((s) => s.latestRelease?.checkedAt)),
    };
  }

  /** 지표 목록(+관측치 개수). domain 필터. */
  async findAll(query: IndicatorQueryDto): Promise<{
    data: Array<Indicator & { observationCount: number }>;
    total: number;
  }> {
    const qb = this.indicatorRepo
      .createQueryBuilder('i')
      .orderBy('i.domain', 'ASC')
      .addOrderBy('i.nameKo', 'ASC');
    if (query.domain) {
      qb.andWhere('i.domain = :domain', { domain: query.domain });
    }
    const indicators = await qb.getMany();

    // 관측치 개수 집계(지표별). 공개는 approved만 카운트(원칙8 — 검수 전 비공개).
    const counts = await this.observationRepo
      .createQueryBuilder('o')
      .select('o.indicator_id', 'indicatorId')
      .addSelect('COUNT(*)', 'count')
      .where("o.status = 'approved'")
      .groupBy('o.indicator_id')
      .getRawMany<{ indicatorId: number; count: string }>();
    const countMap = new Map(
      counts.map((c) => [Number(c.indicatorId), parseInt(c.count, 10)]),
    );

    const data = indicators.map((i) => ({
      ...i,
      observationCount: countMap.get(i.id) ?? 0,
    }));
    return { data, total: data.length };
  }

  /** 지표 상세 + 관측치 시계열(기간 오름차순). id 또는 code로 조회. */
  async findOne(
    idOrCode: string,
  ): Promise<{ indicator: Indicator; observations: Observation[] }> {
    const numeric = /^\d+$/.test(idOrCode);
    const indicator = await this.indicatorRepo.findOne({
      where: numeric ? { id: Number(idOrCode) } : { code: idOrCode },
    });
    if (!indicator) {
      throw new NotFoundException(`Indicator '${idOrCode}' not found`);
    }
    // 공개는 approved만(검수 대기 pending은 노출 안 함, 원칙8).
    const observations = await this.observationRepo.find({
      where: { indicatorId: indicator.id, status: 'approved' },
      order: { geo: 'ASC', period: 'ASC' },
    });
    return { indicator, observations };
  }

  /** 관측치 목록. indicator(code/id)·geo 필터. */
  async findObservations(
    query: ObservationQueryDto,
  ): Promise<{ data: Observation[]; total: number }> {
    const qb = this.observationRepo
      .createQueryBuilder('o')
      .where("o.status = 'approved'")
      .orderBy('o.indicatorId', 'ASC')
      .addOrderBy('o.geo', 'ASC')
      .addOrderBy('o.period', 'ASC');

    if (query.indicator) {
      if (/^\d+$/.test(query.indicator)) {
        qb.andWhere('o.indicator_id = :iid', { iid: Number(query.indicator) });
      } else {
        qb.andWhere(
          'o.indicator_id IN (SELECT id FROM indicators WHERE code = :code)',
          { code: query.indicator },
        );
      }
    }
    if (query.geo) {
      qb.andWhere('o.geo = :geo', { geo: query.geo });
    }

    const [data, total] = await qb.getManyAndCount();
    return { data, total };
  }
}
