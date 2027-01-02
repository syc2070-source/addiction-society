import { Repository } from 'typeorm';
import { UserRole } from '../common/enums';
import { WritingsService, WRITINGS } from './writings.service';
import { WritingImage, WritingPdf, WritingVersion } from './writings.entities';

const page = (s: string) => ({ title: '제목', blocks: [{ t: 'p', s }] });
const owner = { id: 1, role: UserRole.ADMIN };
const trial = { id: 2, role: UserRole.TRIAL };

function setup() {
  const rows: WritingVersion[] = [];
  const repo = {
    findOne: ({ where }: { where: Partial<WritingVersion> }) =>
      Promise.resolve(
        [...rows]
          .reverse()
          .find((r) =>
            Object.entries(where).every(
              ([k, v]) => r[k as keyof WritingVersion] === v,
            ),
          ) ?? null,
      ),
    save: (r: WritingVersion) => {
      const row = { ...r, id: rows.length + 1 };
      rows.push(row);
      return Promise.resolve(row);
    },
  };
  const em = { getRepository: () => repo, query: () => Promise.resolve() };
  const versions = {
    ...repo,
    manager: { ...em, transaction: (f: (e: unknown) => unknown) => f(em) },
  };
  return {
    rows,
    service: new WritingsService(
      versions as unknown as Repository<WritingVersion>,
      {} as Repository<WritingImage>,
      {} as Repository<WritingPdf>,
    ),
  };
}

describe('writings (SOC-ADDICT-12 ■4)', () => {
  it('keeps the first text, every saved version, and restores by adding one', async () => {
    const { rows, service } = setup();
    const save = (s: string, from: number | null) =>
      service.save(
        owner,
        'book',
        [{ slug: 'part-1', page: page(s), base: page('처음'), from }],
        'edit',
      );
    expect(await save('둘째', null)).toEqual([
      { slug: 'part-1', version: 2, chars: 4, images: 0 },
    ]);
    await save('셋째', 2);
    await service.restore(owner, 1);
    expect(rows.map((r) => [r.action, r.blocks[0]])).toEqual([
      ['base', { t: 'p', s: '처음' }],
      ['edit', { t: 'p', s: '둘째' }],
      ['edit', { t: 'p', s: '셋째' }],
      ['restore', { t: 'p', s: '처음' }],
    ]);
    expect(rows[3].restoredFrom).toBe(1);
    expect((await service.page('book', 'part-1')).version).toBe(4);
  });

  it('refuses a save that started from an older version', async () => {
    const { service } = setup();
    const item = { slug: 'part-1', page: page('가'), from: null };
    await service.save(owner, 'book', [item], 'edit');
    await expect(
      service.save(owner, 'book', [item], 'edit'),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('lets the trial account touch only the trial text', async () => {
    const { service } = setup();
    for (const w of Object.keys(WRITINGS).filter((x) => x !== 'trial'))
      await expect(
        service.save(
          trial,
          w,
          [{ slug: WRITINGS[w][0], page: page('가'), from: null }],
          'edit',
        ),
      ).rejects.toMatchObject({ status: 403 });
    await service.save(
      trial,
      'trial',
      [{ slug: 'page', page: page('가'), from: null }],
      'edit',
    );
  });

  it('does not know other names', async () => {
    const { service } = setup();
    await expect(service.page('constructor', 'x')).rejects.toMatchObject({
      status: 404,
    });
    await expect(service.page('book', 'chapter-9')).rejects.toMatchObject({
      status: 404,
    });
  });
});
