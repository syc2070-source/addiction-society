import { cleanBlocks, cleanPart, countWriting } from './writing-blocks';

describe('writing blocks (SOC-ADDICT-12 ■4)', () => {
  it('keeps every known shape as it is', () => {
    const blocks = [
      { t: 'h2', s: '절' },
      {
        t: 'p',
        s: '가 나',
        r: [{ s: '가 ' }, { s: '나', b: true }, { s: '', fn: '각주' }],
      },
      {
        t: 'li',
        s: '출처',
        r: [{ s: '출처', href: 'https://a.kr/' }],
        o: true,
      },
      { t: 'img', file: 'image1.webp', cap: '<사진 1-1> 글', w: 10, h: 20 },
      {
        t: 'img',
        file: 'up/856019ea-4ef5-404e-bb9a-46ae04056535',
        cap: '',
        w: 1,
        h: 2,
      },
      { t: 'table', rows: [['가', '나']] },
    ];
    expect(cleanBlocks(blocks)).toEqual(blocks);
  });

  it.each([
    [[]],
    [[{ t: 'html', s: '<b>' }]],
    [[{ t: 'p', s: '가', r: [{ s: '나' }] }]],
    [[{ t: 'p', s: '가', r: [{ s: '가', href: 'javascript:alert(1)' }] }]],
    [[{ t: 'img', file: '../x.webp', cap: '', w: 1, h: 1 }]],
    [[{ t: 'img', file: 'a.webp', cap: '', w: 0, h: 1 }]],
    [[{ t: 'table', rows: [] }]],
  ])('refuses what it does not know', (input) => {
    expect(() => cleanBlocks(input)).toThrow();
  });

  it('counts the text on the page without spaces, captions and tables included, footnotes apart', () => {
    expect(
      countWriting(
        '제 목',
        cleanPart({ title: '편', intro: '머리 글' }),
        cleanBlocks([
          { t: 'p', s: '가 나', r: [{ s: '가 나' }, { s: '', fn: '각주' }] },
          { t: 'img', file: 'a.webp', cap: '설 명', w: 1, h: 1 },
          { t: 'table', rows: [['ㄱ', 'ㄴ ㄷ']] },
        ]),
      ),
    ).toEqual({ chars: 13, images: 1 });
  });
});
