// SOC-ADDICT-6 ■3 — 같은 방송의 토막 영상은 한 줄. 시계 · 망 0.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { episodeKey, groupBroadcasts } from './recentFive.ts';

const c = (url: string, publishedAt: string, broadcaster: string, title: string) => ({ url, publishedAt, broadcaster, title });
const REAL = [
  c('1', '2026-12-16', 'KBS 추적60분', '카지노 손님을 태워 하루 5~6만 원 버는 72세… | 추적60분 KBS 261211 방송'),
  c('2', '2026-12-15', 'KBS 추적60분', '손님이 돈을 잃으면 업주가 일부를 받는다? | 추적60분 KBS 261211 방송'),
  c('3', '2026-12-13', '뉴스타파', "'마약왕'은 없다 #마약범죄"),
  c('4', '2026-12-11', 'KBS 추적60분', '[실시간] 무너진 노후 | 추적60분 KBS 261211 방송'),
  c('5', '2026-11-27', 'KBS 다큐인사이트', '초소 경계 서면서 불법 도박을..? | KBS 시사기획 창 20261124 방송'),
  c('6', '2026-11-27', 'KBS 다큐인사이트', '태국 마약 조직 ㅣ KBS 다큐 인사이트 - 소탕 작전 261126 방송'),
  c('7', '2026-11-24', 'KBS 시사기획 창', '병사는 도박 중 [풀영상] | 창 572회 (KBS 26.11.24.)'),
];

test('clips of one broadcast become one line; the line carries the date of the clip it links to', () => {
  const g = groupBroadcasts(REAL);
  assert.deepEqual(g.map((x) => x.clips.map((k) => k.url)), [['1', '2', '4'], ['3'], ['6'], ['5', '7']]);
  assert.deepEqual(g.map((x) => x.publishedAt), ['2026-12-16', '2026-12-13', '2026-11-27', '2026-11-24']);
  // 다른 채널이 올린 토막과 묶이면 그 프로그램의 채널이 올린 영상을 보인다
  assert.deepEqual(g.map((x) => x.lead.url), ['1', '3', '6', '7']);
});

test('no broadcast date in the title → never merged; another day or programme → not merged', () => {
  const ebs = (u: string) => c(u, '2026-11-19', 'EBS 다큐프라임', `제목 ${u}｜다큐프라임｜#골라듄다큐`);
  assert.equal(groupBroadcasts([ebs('a'), ebs('b')]).length, 2);
  assert.equal(episodeKey(ebs('a')), null);
  const k = (b: string, t: string) => episodeKey({ broadcaster: b, title: t })?.key;
  assert.notEqual(k('KBS 추적60분', 'a | 추적60분 KBS 261211 방송'), k('KBS 추적60분', 'a | 추적60분 KBS 261218 방송'));
  assert.notEqual(k('KBS 다큐인사이트', 'a | KBS 더 보다 20261124 방송'), k('KBS 다큐인사이트', 'a | KBS 시사기획 창 20261124 방송'));
  assert.equal(k('MBC PD수첩', '도박의 늪 - PD수첩 MBC 261103 방송'), k('MBC PD수첩', '다른 토막 - PD수첩 MBC 261103 방송'));
  assert.equal(k('KBS 추적60분', '피해액 269999원'), undefined);
});
