import { Controller, Get } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Like, Repository } from 'typeorm';
import { NewsSnapshot } from './entities/news-snapshot.entity';
import type { NewsLine } from './news.util';

const lines = (v: unknown): NewsLine[] =>
  Array.isArray(v) ? (v as NewsLine[]) : [];

/**
 * 받아 둔 중독뉴스 기사 (SOC-ADDICT-8 ■3 · ■4) — 공개 읽기 · 표만 읽는다(여기서 중독뉴스를 부르지 않음).
 *  GET /api/news/home       대문 묶음 · 받은 때(없으면 fetchedAt null)
 *  GET /api/news/countries  나라마다 새 것 다섯 줄까지(나라 페이지 222곳이 한 번에 받아 나눠 씀)
 */
@Controller('api/news')
export class NewsController {
  constructor(
    @InjectRepository(NewsSnapshot)
    private readonly repo: Repository<NewsSnapshot>,
  ) {}

  @Get('home')
  async home() {
    const r = await this.repo.findOne({ where: { key: 'home' } });
    return {
      fetchedAt: r?.fetchedAt ?? null,
      ko: lines(r?.payload.ko),
      en: lines(r?.payload.en),
    };
  }

  @Get('countries')
  async countries() {
    const rows = await this.repo.find({ where: { key: Like('country:%') } });
    return {
      countries: Object.fromEntries(
        rows.map((r) => [
          r.key.slice('country:'.length),
          {
            fetchedAt: r.fetchedAt,
            ko: lines(r.payload.ko),
            en: lines(r.payload.en),
          },
        ]),
      ),
    };
  }
}
