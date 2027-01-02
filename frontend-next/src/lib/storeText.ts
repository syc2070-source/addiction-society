/**
 * 자료 파일의 글을 화면에 보이는 법 (SOC-ADDICT-5 ■2) — 자료는 고치지 않고 보일 때만 바꾼다. 순수 함수.
 * 브라우저 코드가 읽으므로 파일 읽기(node:fs)가 든 addictStore.ts 와 나눠 둔다.
 */

/** 범위 글의 머리말 떼기 — 「일부만 잰 값: …」과 「일부만 잰 값 — …」 두 꼴. 같은 말은 옆의 표시가 이미 적는다. */
export const withoutPartialPrefix = (scope: string): string => scope.replace(/^일부만 잰 값\s*[:：—–-]?\s*/, '');

/** 출처 글을 그대로 옮긴 자리의 여닫이 — 한국어 화면과 영어 화면 */
const QUOTES = [
  ['출처의 글: 「', '「', '」'],
  ['Source text: “', '“', '”'],
] as const;

/** 자료 파일의 설명글을 신문과 정부 보고서의 일반 용어로(SOC-ADDICT-12 ■2) — 자료는 그대로 두고 보일 때만 바꾼다. 「e-나라지표」는 이름이라 둔다. */
export const plainKo = (s: string): string =>
  s
    .replace(/술 때문인 몫만 가른 수가 아니다/g, '알코올로 인한 사망만 따로 센 수가 아니다')
    .replace(/우리나라/g, '한국')
    .replace(/나라 밖/g, '국외')
    .replace(/나라 안/g, '국내')
    .replace(/(?<!e-)나라/g, '국가')
    .replace(/몫/g, '배분액')
    .replace(/이어서 견주지|견주지/g, '비교하지')
    .replace(/견줄/g, '비교할')
    .replace(/손님/g, '이용자')
    .replace(/(^|[\s(])잰(?=\s)/g, '$1측정한');

/** 줄표( — )를 가운뎃점( · )으로. 출처 글을 그대로 옮긴 자리 안은 그대로 둔다. */
export function middleDots(s: string): string {
  const swap = (t: string) => plainKo(t.replace(/\s*—\s*/g, ' · '));
  const [head, open, close] = QUOTES.find(([h]) => s.includes(h)) ?? QUOTES[0];
  let out = '';
  let rest = s;
  for (let at = rest.indexOf(head); at >= 0; at = rest.indexOf(head)) {
    let end = at + head.length;
    for (let depth = 1; end < rest.length && depth > 0; end += 1) {
      if (rest[end] === open) depth += 1;
      else if (rest[end] === close) depth -= 1;
    }
    out += swap(rest.slice(0, at)) + rest.slice(at, end);
    rest = rest.slice(end);
  }
  return (out + swap(rest)).replace(/^ · | · $/g, '');
}

/** 무엇만 잰 것인가의 첫 마디(「네바다주」) — 지구본에 올리면 뜨는 글에 적는다 */
export const scopeBrief = (scope: string): string => plainKo(withoutPartialPrefix(scope).split(/\s+—\s+/)[0]);
/** 글 전체 — 첫 마디 뒤에서 줄을 바꾼다. 한 줄로 이으면 잰 것과 「…은 빠진다」의 목록이 섞여 읽힌다(캐나다). */
export const scopeFull = (scope: string): string => {
  const [brief, ...rest] = withoutPartialPrefix(scope).split(/\s+—\s+/);
  return rest.length ? `${plainKo(brief)}\n${middleDots(rest.join(' — '))}` : plainKo(brief);
};
