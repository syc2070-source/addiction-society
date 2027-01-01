import { pendingReleases } from '../indicators/pending-releases';
import type { Source } from './entities/source.entity';
import {
  RELEASE_WATCHES,
  isFreshRelease,
  latestRelease,
} from './release-watch';
import { ReleaseWatchService, afterRelease } from './release-watch.service';
import { KOCCA_GAME_BOARD_A8 } from './source-url-fixes';

const watch = (id: string) => RELEASE_WATCHES.find((w) => w.sourceId === id)!;
const NOW = new Date('2027-01-02T00:00:00Z');

/** 실측(2027-01-02) 목록 줄 꼴 그대로 */
const KOCCA = `<table><tbody>
<tr><td data-label="번호">25</td><td data-label="제목"><a href="/kocca/bbs/view/B0000147/2013030.do?x=1"> 2026 해외 시장의 한국 게임 이용자 조사 </a></td><td data-label="등록일">2026-12-29</td></tr>
<tr><td data-label="번호">24</td><td data-label="제목"><a href="/kocca/bbs/view/B0000147/2013014.do?x=1"> 2026 게임 이용자 조사 </a></td><td data-label="등록일">2026-12-22</td></tr>
<tr><td data-label="번호">21</td><td data-label="제목"><a href="/kocca/bbs/view/B0000147/2007554.do?x=1"> 2024 게임 이용자 실태조사 </a></td><td data-label="등록일">2024-12-30</td></tr>
</tbody></table>`;
const KCGP = `<table><tbody><tr><td class="no">3</td><td class="title"><a href="/portal/bbs/B0000063/view.do?nttId=1434380&menuNo=200240&pageIndex=1">2026년 청소년 도박 실태조사 보고서</a></td><td class="date">2026-12-29</td></tr></tbody></table>`;
const KDCA = `<table><tbody>
<tr><td class="td-title"><a href="javascript:jf_viewArtcl('kdca', '42', '309860')"><strong>[1.26.월.조간] 국가 건강정책의 근거, 2026년 국민건강영양조사 실시</strong></a></td><td class="td-date">2026.01.25</td></tr>
<tr><td class="td-title"><a href="javascript:jf_viewArtcl('kdca', '42', '312791')"><strong>[9.30.수.석간] 「2025년 국민건강영양조사」 결과 발표</strong></a></td><td class="td-date">2026.09.30</td></tr>
</tbody></table>`;

describe('release watch (SOC-ADDICT-8 ■2)', () => {
  it('reads the renamed game survey and skips the look-alike above it', () => {
    expect(latestRelease(KOCCA, watch('kocca_game'), NOW)).toMatchObject({
      year: 2026,
      title: '2026 게임 이용자 조사',
      date: '2026-12-22',
      url: 'https://www.kocca.kr/kocca/bbs/view/B0000147/2013014.do?menuNo=204153',
    });
    const re = new RegExp(KOCCA_GAME_BOARD_A8.match);
    for (const t of ['2025 게임이용자 실태조사', '2026 게임 이용자 조사'])
      expect(re.test(t)).toBe(true);
    expect(re.test('2026 해외 시장의 한국 게임 이용자 조사')).toBe(false);
  });

  it('reads the youth gambling board and the press release, not the announcement that a survey starts', () => {
    expect(latestRelease(KCGP, watch('kcgp_youth'), NOW)).toMatchObject({
      year: 2026,
      date: '2026-12-29',
    });
    expect(latestRelease(KDCA, watch('kdca_knhanes'), NOW)).toMatchObject({
      year: 2025,
      date: '2026-09-30',
      url: 'https://www.kdca.go.kr/bbs/kdca/42/312791/artclView.do',
    });
    expect(latestRelease('<p/>', watch('kcgp_youth'), NOW)).toBeNull();
  });

  it('does not read a notice, tender or event as a result', () => {
    for (const t of [
      '2026년 청소년 도박 실태조사 연구용역 입찰 공고',
      '2026년 청소년 도박 실태조사 결과 발표회 개최 안내',
      '2026년 청소년 도박 실태조사 조사원 모집',
    ])
      expect(
        latestRelease(
          `<table><tbody><tr><td class="title"><a>${t}</a></td><td class="date">2026-12-29</td></tr></tbody></table>`,
          watch('kcgp_youth'),
          NOW,
        ),
      ).toBeNull();
  });

  it('an annual report read through a monthly source never touches its dates; an early release moves the next one a year on', () => {
    expect(watch('spo_drug_monthly').yearOnly).toBe(true);
    expect(afterRelease('2027-02-01', '2026-12-29')).toBe('2028-02-01');
    expect(afterRelease('2027-09-01', '2026-09-30')).toBe('2027-09-01');
    expect(afterRelease(null, '2026-09-30')).toBeNull();
  });

  it('calls it new only when recent and later than the last known release', () => {
    const r = latestRelease(KCGP, watch('kcgp_youth'), NOW)!;
    expect(isFreshRelease(r, '2025-12-29', NOW)).toBe(true);
    expect(isFreshRelease(r, '2026-12-29', NOW)).toBe(false);
    expect(isFreshRelease(r, null, new Date('2027-06-01'))).toBe(false);
  });

  it('lists only indicators still behind, never a series that ended; gone once the value is in', () => {
    const src = [
      {
        id: 'kcgp_youth',
        latestRelease: latestRelease(KCGP, watch('kcgp_youth'), NOW),
      },
    ] as Source[];
    const ind = [
      {
        id: 1,
        code: 'old',
        nameKo: '옛',
        nameEn: null,
        sourceId: 'kcgp_youth',
      },
      { id: 6, code: 'v2', nameKo: '새', nameEn: null, sourceId: 'kcgp_youth' },
    ];
    const at = (p: string) =>
      pendingReleases(
        ind as never,
        new Map([
          [1, '2022'],
          [6, p],
        ]),
        src,
      ).map((x) => [x.code, x.valueYear, x.releaseYear]);
    expect(at('2025')).toEqual([['v2', 2025, 2026]]);
    expect(at('2026')).toEqual([]);
  });

  it('stores what it read, records one published event, keeps the old copy on failure', async () => {
    const s = {
      id: 'kcgp_youth',
      lastPublishedAt: '2025-12-29',
      cadence: 'annual',
      expectedMonth: [2],
      nextExpectedAt: '2027-02-01',
    } as Source;
    const repo = {
      find: () => Promise.resolve([s]),
      update: jest.fn((_: string, u: Partial<Source>) =>
        Promise.resolve(Object.assign(s, u)),
      ),
    };
    const events = { record: jest.fn() };
    const svc = new ReleaseWatchService(
      repo as never,
      events as never,
      { notify: jest.fn() } as never,
    );
    const read = () => Promise.resolve(KCGP);
    expect((await svc.run(read, NOW, 0)).published).toEqual(['kcgp_youth']);
    expect((await svc.run(read, NOW, 0)).published).toEqual([]);
    expect(events.record).toHaveBeenCalledTimes(1);
    expect(s.latestRelease?.year).toBe(2026);
    const r = await svc.run(() => Promise.reject(new Error('down')), NOW, 0);
    expect(r.failed).toEqual(['kcgp_youth']);
    expect(s.latestRelease?.year).toBe(2026);
  });
});
