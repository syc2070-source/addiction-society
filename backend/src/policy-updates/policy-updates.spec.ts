import { Repository } from 'typeorm';
import type { NewsArticle } from '../news/news.util';
import { PolicyUpdate, PolicyWatchState } from './policy-updates.entities';
import { PolicyUpdatesService } from './policy-updates.service';
import {
  POLICY_PAGES,
  isOfficialUrl,
  policyNews,
  readCenters,
  readLaw,
} from './policy-watch';

const lawPage = (no: string, day: string) =>
  `<input type="hidden" id="ancYd" value="${day}"/><input id="ancNo" value="${no}"/><input id="lsNm" value="국민건강증진법"/>`;
const centers = (phone: string) =>
  `<table><tr><th>시도명</th><th>센터명</th></tr>${Array.from({ length: 25 }, (_, i) => `<tr><td>곳${i}중독관리통합지원센터</td><td>${phone}</td></tr>`).join('')}</table>`;

describe('policy pages (SOC-ADDICT-12 ■5)', () => {
  it('watches five laws and the centre list', () => {
    expect(POLICY_PAGES).toHaveLength(6);
    for (const p of POLICY_PAGES) expect(isOfficialUrl(p.url)).toBe(true);
  });

  it('reads the law number and the day it was promulgated', () => {
    expect(readLaw(lawPage('21607', '20260430'))).toEqual({
      value: '21607|2026-04-30',
      text: '국민건강증진법 (법률 제21607호, 2026-04-30 공포)',
      date: '2026-04-30',
    });
    expect(readLaw('<html></html>')).toBeNull();
  });

  it('reads the centre table and sees a changed phone number', () => {
    const a = readCenters(centers('02-1'));
    expect(a?.text).toContain('25곳');
    expect(readCenters(centers('02-1'))?.value).toBe(a?.value);
    expect(readCenters(centers('02-2'))?.value).not.toBe(a?.value);
    expect(readCenters('<table></table>')).toBeNull();
  });

  it('accepts only government addresses', () => {
    expect(isOfficialUrl('https://www.mohw.go.kr/x')).toBe(true);
    expect(isOfficialUrl('https://go.kr.evil.com/')).toBe(false);
    expect(isOfficialUrl('https://mohw.go.kr@evil.com/')).toBe(false);
    expect(isOfficialUrl('javascript:alert(1)//.go.kr')).toBe(false);
  });
});

describe('policy candidates', () => {
  const make = () => {
    const added: Partial<PolicyUpdate>[] = [];
    const states = new Map<string, PolicyWatchState>();
    const row = { id: 1, status: 'pending' } as PolicyUpdate;
    const updates = {
      createQueryBuilder: () => {
        let v: Partial<PolicyUpdate> = {};
        const qb = {
          insert: () => qb,
          values: (x: Partial<PolicyUpdate>) => ((v = x), qb),
          orIgnore: () => qb,
          returning: () => qb,
          execute: () => {
            const isNew = !added.some((a) => a.key === v.key);
            if (isNew) added.push(v);
            return Promise.resolve({ raw: isNew ? [{ id: 1 }] : [] });
          },
        };
        return qb;
      },
      findOne: () => Promise.resolve(row),
      save: (r: PolicyUpdate) => Promise.resolve(r),
    };
    const service = new PolicyUpdatesService(
      updates as unknown as Repository<PolicyUpdate>,
      {
        findOne: ({ where }: { where: { key: string } }) =>
          Promise.resolve(states.get(where.key) ?? null),
        save: (s: PolicyWatchState) => {
          states.set(s.key, s);
          return Promise.resolve(s);
        },
      } as unknown as Repository<PolicyWatchState>,
    );
    return { added, service, row };
  };

  it('stays quiet on the first reading and tells only what changed', async () => {
    const { added, service } = make();
    const sent: string[] = [];
    const failed: string[] = [];
    const hooks = {
      notify: (t: string) => Promise.resolve(sent.push(t)),
      ok: () => Promise.resolve(),
      fail: (k: string) => Promise.resolve(failed.push(k)),
    };
    const run = (no: string, c: string) =>
      service.watchPages(
        hooks,
        (p) =>
          Promise.resolve(
            p.key === 'law:digital'
              ? '<html>고침</html>'
              : p.key.startsWith('law:')
                ? lawPage(p.key === 'law:gambling' ? no : '1', '20260101')
                : centers(c),
          ),
        new Date(),
        0,
      );
    await run('1', '02-1');
    expect(sent).toHaveLength(0);
    await run('2', '02-1');
    await run('2', '02-1');
    expect(sent).toHaveLength(1);
    expect(added.map((a) => a.kind)).toEqual(['official']);
    expect(failed).toEqual(Array(3).fill('policy:law:digital'));
  });

  it('collects Korean policy articles once', async () => {
    const now = new Date('2027-01-04T00:00:00Z');
    const a = (id: number, x: Partial<NewsArticle> = {}): NewsArticle => ({
      id,
      title: `기사 ${id}`,
      originalTitle: null,
      category: '중독정책',
      source: '매체',
      sourceUrl: `https://n.kr/${id}`,
      origin: null,
      isForeign: false,
      judgeStatus: null,
      sourceType: null,
      scale: null,
      createdAt: '2027-01-02T00:00:00Z',
      publishedAt: null,
      clusterId: null,
      ...x,
    });
    const list = [
      a(1, { clusterId: 7 }),
      a(2, { clusterId: 7 }),
      a(3, { isForeign: true }),
      a(4, { category: '도박중독' }),
      a(5, { createdAt: '2026-12-01T00:00:00Z' }),
      a(6),
    ];
    expect(policyNews(list, now).map((x) => x.id)).toEqual([1, 6]);
    const { service } = make();
    expect(await service.collectNews(() => Promise.resolve(list), now)).toBe(2);
    expect(await service.collectNews(() => Promise.resolve(list), now)).toBe(0);
  });

  it('approves only with a government source', async () => {
    const { service } = make();
    const ok = {
      decision: 'approve',
      publicTitle: '법이 바뀌었다',
      officialUrl: 'https://www.law.go.kr/x',
      officialOrg: '국가법령정보센터',
      effectiveOn: '2027-01-02',
    };
    for (const bad of [
      { officialUrl: 'https://news.example.com/' },
      { officialUrl: '' },
      { publicTitle: '' },
      { officialOrg: '' },
      { effectiveOn: '2027' },
    ])
      await expect(
        service.decide(1, 1, { ...ok, ...bad }),
      ).rejects.toMatchObject({ status: 400 });
    expect((await service.decide(1, 1, ok)).status).toBe('approved');
  });
});
