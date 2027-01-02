// SOC-ADDICT-12 ■6 · ■2 · ■7 — 회복 지원 기관의 유형 · 시도 · 수, 화면 용어, 대표 주소
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { RECOVERY_KINDS, filterRecovery, kindOf, provinceOf, telHref, uniquePlaces, webLink } from './recoveryView.ts';
import { recoveryDescLabel, recoveryNameLabel } from './enLabels.ts';
import { middleDots, plainKo, scopeFull } from './storeText.ts';
import { siteUrl } from './siteUrl.ts';

const read = (p: string) => JSON.parse(readFileSync(fileURLToPath(new URL(p, import.meta.url)), 'utf8'));
const official = read('../../../backend/src/recovery/seed/recovery-official.data.json').resources as Array<{
  kind: string; name: string; city: string | null; phone: string | null; address: string | null; description: string; sourceUrl: string; checkedOn: string;
}>;

test('kinds, regions, counts and links', () => {
  assert.equal(official.length, 89);
  for (const r of official) {
    assert.ok((RECOVERY_KINDS as readonly string[]).includes(r.kind), r.kind);
    assert.match(r.sourceUrl, /^https?:\/\//);
    assert.match(r.checkedOn, /^\d{4}-\d\d-\d\d$/);
  }
  // 상담전화 5 · 안내 3 을 빼고, 두 가지로 지정받은 병원 둘은 하나로
  assert.equal(uniquePlaces(official).length, 89 - 5 - 3 - 2);
  assert.equal(provinceOf('경기북부'), '경기');
  assert.equal(webLink('-'), null);
  assert.equal(telHref('032-437-7910~4'), 'tel:0324377910');
  assert.equal(kindOf({ name: '대전스마트쉼센터', city: '대전', phone: null }), 'smart_rest_center');
  assert.equal(filterRecovery(official, { kind: 'drug_center', region: '제주' }).length, 1);
});

test('English names and descriptions have no Hangul', () => {
  for (const r of official) {
    assert.doesNotMatch(recoveryNameLabel(r.name, 'en'), /[가-힣]/, r.name);
    const d = recoveryDescLabel(r.description, 'en');
    assert.ok(d && !/[가-힣]/.test(d), r.description);
  }
});

test('plain words on the Korean screens; the address of the site is www', () => {
  const ko = JSON.stringify([read('../../messages/ko.json'), read('../../messages/preview/ko.json')]);
  for (const w of ['나라', '연구 카드', '닿는 비율', '무엇으로 쟀나', '소관 부처', '회복자원']) assert.ok(!ko.includes(w), w);
  for (const v of [undefined, '', 'https://addictionsociety.net', 'https://www.addictionsociety.net']) assert.equal(siteUrl(v), 'https://www.addictionsociety.net');
});

test('notes from the country files are shown in plain words; quoted source text stays', () => {
  assert.equal(middleDots('이 나라와 이 약물에서 — 가장 최근 값'), '이 국가와 이 약물에서 · 가장 최근 값');
  assert.equal(scopeFull('나라 전체 — 나라 밖 사업자는 빠진다'), '국가 전체\n국외 사업자는 빠진다');
  assert.equal(middleDots('출처의 글: 「나라 — 몫」'), '출처의 글: 「나라 — 몫」');
  assert.equal(plainKo('e-나라지표'), 'e-나라지표');
});

test('screen text states what is there, without rhetorical endings (SOC-ADDICT-13 ■9)', () => {
  for (const f of ['messages/ko.json', 'messages/preview/ko.json', 'src/lib/book.ts', 'src/lib/essays.ts', 'src/data/policy-map.ts']) {
    const text = readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');
    assert.deepEqual(text.match(/읽습니다|읽는 (?:글|법|데이터)|묻습니다|따라가며|들여다봅니다/g), null, f);
  }
});

test('no observatory wording and no unsourced quotation in the screen text (SOC-ADDICT-14)', () => {
  for (const f of ['messages/ko.json', 'messages/preview/ko.json', 'src/data/policy-map.ts']) {
    const text = readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');
    assert.equal(text.includes('관측소'), false, f);
    assert.deepEqual(text.match(/\\"[^"]{6,}\\"|“[^”]{6,}”/g), null, f);
  }
});

test('the slogan lives only in the header text, and the agency note carries its source (SOC-ADDICT-15)', () => {
  const read = (f: string) => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');
  const ko = '중독은 개인의 도덕적 실패가 아니라 사회 전체의 구조적 위험 신호입니다.';
  assert.equal(JSON.parse(read('messages/ko.json')).nav.slogan, ko);
  for (const f of ['messages/ko.json', 'messages/preview/ko.json']) {
    assert.equal(read(f).includes('도덕 실패'), false, f);
    assert.equal(read(f).split(ko).length - 1, f === 'messages/ko.json' ? 1 : 0, f);
  }
  assert.match(read('src/components/SiteHeader.tsx'), /site-slogan[\s\S]*<SloganFold \/>/);
  assert.equal(read('messages/ko.json').includes('정보를 함께 쓰기 어렵고'), false);
  assert.match(read('src/data/ministry-map.ts'), /MINISTRY_NOTE_SOURCE = 'https:\/\/www\.mk\.co\.kr\//);
});
