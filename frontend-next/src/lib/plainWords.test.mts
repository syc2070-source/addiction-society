// 화면 글에 작업 말 0 (SOC-ADDICT-2 ■2 · 통과선 ②) — 실행: node --test src/lib/plainWords.test.mts
//
// 보는 곳: 글 파일(messages/{ko,en}.json · messages/preview/{ko,en}.json)의 모든 글 + src 아래 컴포넌트 · lib · data 의
//          문자열과 JSX 글(주석과 변수 이름은 세지 않는다 · 시험 파일은 뺀다).
// 낱말: 곳간 · 겹 · 서류철 · 「쪽」(페이지라는 뜻) · 글쇠 · 실린 값 · 내보내기 · 내부 파일 이름 · 컴퓨터 이름,
//       영어 글의 같은 말(the store · exported · layer).
// 「쪽」은 방향 말(오른쪽 · 왼쪽 · 위쪽 · 아래쪽 · 앞쪽 · 뒤쪽 · 양쪽 · 한쪽 등)일 때는 세지 않는다.
// 자료 파일(data/statory/…)의 글은 여기서 보지 않는다 — 다른 저장소가 지은 자료 그대로다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));

export const WORK_WORDS: Array<[string, RegExp]> = [
  ['곳간', /곳간/],
  ['겹', /(?<![가-힣])겹(?![치쳐친칠])|[가-힣] 겹(?![치쳐친칠])/],
  ['서류철', /서류철/],
  ['쪽', /(?<!\d|\$1|오른|왼|위|아래|앞|뒤|양|한|이|그|저|어느 |안|바깥|동|서|남|북)쪽/],
  ['글쇠', /글쇠/],
  ['실린 값', /실린 값/],
  ['내보내기', /내보내기|내보낸|내보냄/],
];
const FILE_WORDS: Array<[string, RegExp]> = [
  ['파일 이름', /[A-Za-z0-9_]+_v\d+(\.json)?|\b[\w-]+\.(json|mjs|mts|tsx?|csv)\b|addict_store|evidence_export/],
  ['컴퓨터 이름', /statory-desktop|DESKTOP-[A-Z0-9]+|localhost/i],
  // SOC-ADDICT-6 ■4
  ['만드는 쪽의 말', /판정된|판정 아님|판정 0|읽기 전용|주인공|관문|낱말 규칙|묶음 파일|오너|정직 표기|딥링크|레지스트리|서재|감지|관측치|소스 지도|소스 \{|추정 0/],
  ['영어 만드는 말', /read-only|approved cards|model judge?ment|keyword rule|word rules|bundle file|\bthe owner\b|honesty notes|registry|relevance gate|deep link|Statory library|Release detected/i],
  ['영어 작업 말', /\bStatory store\b|\bthe store\b|\bexport(ed)? file\b|\bexported\b|\blayers?\b/i],
];

function messageHits(): string[] {
  const hits: string[] = [];
  const walk = (o: unknown, path: string, file: string) => {
    if (typeof o === 'string') {
      for (const [w, re] of [...WORK_WORDS, ...FILE_WORDS]) if (re.test(o)) hits.push(`${w} · ${file} ${path}: ${o.slice(0, 80)}`);
    } else if (o && typeof o === 'object') {
      for (const [k, v] of Object.entries(o)) walk(v, path ? `${path}.${k}` : k, file);
    }
  };
  for (const f of ['messages/ko.json', 'messages/en.json', 'messages/preview/ko.json', 'messages/preview/en.json']) {
    walk(JSON.parse(readFileSync(join(root, f), 'utf8')), '', f);
  }
  return hits;
}

function sourceHits(): string[] {
  const hits: string[] = [];
  const files: string[] = [];
  const walk = (d: string) => {
    for (const n of readdirSync(d)) {
      const p = join(d, n);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(tsx|ts|mjs)$/.test(n) && !/\.test\./.test(n)) files.push(p);
    }
  };
  walk(join(root, 'src'));
  for (const p of files) {
    // 주석을 뺀 뒤 한글이 든 문자열 · JSX 글만
    const s = readFileSync(p, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
    const lits = [...s.matchAll(/'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`|>([^<>{}]*[가-힣][^<>{}]*)</g)]
      .map((m) => m[1] ?? m[2] ?? m[3] ?? m[4])
      .filter((x) => x && /[가-힣]/.test(x));
    for (const l of lits) for (const [w, re] of WORK_WORDS) if (re.test(l)) hits.push(`${w} · ${p.slice(root.length)}: ${l.slice(0, 80)}`);
  }
  return hits;
}

test('plain words: the message files carry none of the working words', () => {
  assert.deepEqual(messageHits(), []);
});

test('plain words: text inside components, lib and data carries none of the working words', () => {
  assert.deepEqual(sourceHits(), []);
});

test('plain words: the counter itself catches each word and lets direction words pass', () => {
  const hit = (s: string) => WORK_WORDS.filter(([, re]) => re.test(s)).map(([w]) => w);
  assert.deepEqual(hit('Statory 곳간에서 가져옴'), ['곳간']);
  assert.deepEqual(hit('분야와 겹으로 나눈'), ['겹']);
  assert.deepEqual(hit('겹 3'), ['겹']);
  assert.deepEqual(hit('나라 쪽으로 갑니다'), ['쪽']);
  assert.deepEqual(hit('36쪽'), []); // 보고서의 쪽 번호(SOC-ADDICT-11 ■5)
  assert.deepEqual(hit('화살표 글쇠'), ['글쇠']);
  assert.deepEqual(hit('나라마다 실린 값 그대로'), ['실린 값']);
  assert.deepEqual(hit('내보낸 날짜'), ['내보내기']);
  for (const ok of ['오른쪽 위', '왼쪽으로', '양쪽 모두', '아래쪽', '여러 겹쳐진 선', '나라 페이지로 갑니다']) {
    assert.deepEqual(hit(ok), [], ok);
  }
});
