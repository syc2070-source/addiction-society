// SOC-ADDICT-12 ■6 · ■2 · ■7 — 회복 지원 기관의 유형 · 시도 · 수, 화면 용어, 대표 주소
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { RECOVERY_KINDS, filterRecovery, kindOf, provinceOf, telHref, uniquePlaces, webLink } from './recoveryView.ts';
import { recoveryDescLabel, recoveryNameLabel } from './enLabels.ts';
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
