/** SOC-ADDICT-9 — 약물 이름 · 대표 연구 · 2026 값 옆의 말 · 고침 줄 · 카드 밀기 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isTreatedByDrug, readableIndicatorKo, treatedDrugKo } from './drugNameKo.ts';
import { corrections, yearAges } from './observationText.ts';
import { isProvisional } from './asOf.ts';
import { TILE_TYPES, isPoisoning, leadCard, parseExport, slugOf } from './statoryEvidence.ts';

const root = join(import.meta.dirname, '../..');
const STORE = join(root, 'data/statory/addict_store');
const json = (p: string) => JSON.parse(readFileSync(p, 'utf8'));

test('every “treated for drug problems” line names its drug in Korean; names in one list do not repeat', () => {
  const names: string[] = [];
  for (const i of json(join(STORE, 'index.json')).indicators)
    if (isTreatedByDrug(i.name)) {
      assert.ok(treatedDrugKo(i.name_en, true), `못 읽음: ${i.name_en}`);
      names.push(readableIndicatorKo(i.name, i.name_en, true));
    }
  assert.ok(names.length > 15);
  assert.equal(new Set(names).size, names.length);
  let rows = 0;
  for (const f of readdirSync(join(STORE, 'countries'))) {
    const walk = (x: unknown): void => {
      if (Array.isArray(x)) return x.forEach(walk);
      if (!x || typeof x !== 'object') return;
      const o = x as Record<string, unknown>;
      if (typeof o.name === 'string' && isTreatedByDrug(o.name)) {
        rows += 1;
        assert.ok(treatedDrugKo(o.name_en as string), `못 읽음 ${f}: ${o.name_en}`);
      }
      Object.values(o).forEach(walk);
    };
    walk(json(join(STORE, 'countries', f)));
  }
  assert.ok(rows >= 500, String(rows));
});

test('an unknown drug is not guessed; a narrower record shows only where one country is listed', () => {
  const name = '약물 문제로 치료받은 사람 — 주 사용 약물별';
  assert.equal(readableIndicatorKo(name, 'Annex 5.1 | X | DrugGroup: Zzz | Drug: Zzz'), name);
  const lsd = 'Annex 5.1 | X | DrugGroup: Hallucinogens | Drug: LSD';
  assert.match(readableIndicatorKo(name, lsd), /주 사용 약물: 환각제 \(적힌 것: LSD\)$/);
  assert.match(readableIndicatorKo(name, lsd, true), /주 사용 약물: 환각제$/);
});

test('lead study skips poisoning papers by title only, and every type still has one', () => {
  const data = parseExport(json(join(root, 'data/statory/evidence_export_v1.json')))!.data;
  for (const locale of ['ko', 'en'])
    for (const type of TILE_TYPES) {
      const lead = leadCard(data.cards.filter((c) => slugOf(c) === type), locale);
      assert.ok(lead && !isPoisoning(lead), `${locale} ${type}`);
    }
  const c = (title: string, findings_ko = '') => ({ title, findings_ko, findings_src: null });
  // 지금 카드 가운데 걸리는 것은 음독 · 급성 중독 논문 일곱 장뿐이다
  assert.deepEqual(
    data.cards.filter((x) => isPoisoning(x)).map((x) => x.card_id.slice(0, 8)).sort(),
    ['2a81f90d', '3a29f7e6', '6604b540', '8459ae64', 'b178a5de', 'be39806b', 'f320ba6e'],
  );
  for (const t of ['급성 메탄올 중독', '농약 음독 환자', '식중독 환자', '일산화탄소 중독', 'Acute drug poisoning', 'Carbon monoxide poisoning', 'Carbon monoxide intoxication in adults', '급성 카페인 중독 증례', 'Self-poisoning by paracetamol overdose', 'Acute caffeine intoxication'])
    assert.ok(isPoisoning(c(t) as never), t);
  for (const t of ['음식중독과 비만', '흡연자의 날숨 일산화탄소', 'Opioid overdose deaths', 'Opioid poisoning deaths', "Recreational use of 'pesticides'", 'Alcohol intoxication and cognition', '비자살적 자해와 SNS 중독', '농약과 흡연', 'Problematic internet use and deliberate self-harm in adolescents', 'Effects of acute alcohol intoxication on risky gambling', 'Acute cannabis intoxication and driving', 'Drug poisoning deaths involving cocaine', '소음독성과 청력', '급성 스트레스와 스마트폰 중독', '마음독서 치료', '생물농약 사용', '알코올 중독', '스마트폰 중독'])
    assert.ok(!isPoisoning(c(t) as never), t);
  assert.ok(!isPoisoning(c('전자담배 고찰', '급성 니코틴 중독이 보고되었다') as never));
});

test('ages of one year, the provisional mark and a correction line', () => {
  const note = '이 해의 대상 10~69세 · n=10,335';
  assert.equal(yearAges({ note }, 'ko'), '10~69세');
  assert.equal(yearAges({ note }, 'en'), 'ages 10–69');
  assert.equal(yearAges({ note: '조사대상 만 10~64세' }, 'ko'), null);
  assert.equal(isProvisional({ note: '잠정치', provisional: false }), false);
  assert.equal(isProvisional({ note: '잠정치' }), true);
  const rev = {
    value: '12.6', valueLow: null, valueHigh: null, qualifier: 'total', sourceUrl: 'https://old', fetchedAt: '',
    provisional: true, changedAt: '2027-01-28T16:00:00Z', reason: '확정 통계집', reasonEn: 'final statistics', newValue: '12.8',
  };
  const [ko] = corrections([{ period: '2025', revisions: [rev] }], 'ko');
  assert.deepEqual([ko.on, ko.from, ko.to, ko.fromProvisional, ko.sameValue, ko.reason], [
    { year: '2027', month: '1', day: '29' }, '12.6', '12.8', true, false, '확정 통계집',
  ]);
  assert.equal(corrections([{ period: '2025', revisions: [{ ...rev, reasonEn: null }] }], 'en')[0].reason, null);
  // 원문 주소만 바뀐 것은 적지 않고, 값이 같아도 잠정이 확정으로 바뀐 것은 적는다
  const same = { ...rev, newValue: '12.6' };
  assert.equal(corrections([{ period: '2025', revisions: [{ ...same, provisional: false }] }], 'ko').length, 0);
  assert.equal(corrections([{ period: '2025', provisional: false, revisions: [same] }], 'ko')[0].sameValue, true);
  // 바꾼 날이 없는 옛 기록은 보이지 않는다
  assert.deepEqual(corrections([{ period: '2025', revisions: [{ ...rev, changedAt: undefined }] }], 'ko'), []);
});

test('cards:publish — AGENTS.md alone is restored and the push goes through; any other edit or branch stops it', { timeout: 120_000 }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'soc9-'));
  const run = (cmd: string, args: string[], cwd: string) => {
    const env = { ...process.env, GIT_CONFIG_GLOBAL: join(dir, 'none'), GIT_CONFIG_NOSYSTEM: '1' };
    const r = spawnSync(cmd, args, { cwd, encoding: 'utf8', env });
    return { code: r.status, out: `${r.stdout}${r.stderr}` };
  };
  try {
    const repo = join(dir, 'work');
    const fe = join(repo, 'frontend-next');
    const card = join(fe, 'data/statory/evidence_export_v1.json');
    mkdirSync(join(fe, 'data/statory'), { recursive: true });
    mkdirSync(join(fe, 'tools'));
    cpSync(join(root, 'tools/cards-publish.mts'), join(fe, 'tools/cards-publish.mts'));
    writeFileSync(card, '{"v":1}\n');
    writeFileSync(join(fe, 'data/statory/cards_added.json'), '{}\n');
    writeFileSync(join(fe, 'AGENTS.md'), 'ours\n');
    writeFileSync(join(repo, 'AGENTS.md'), 'root\n');
    writeFileSync(join(repo, '.gitignore'), '.cards-result.json\n');
    const g = (...a: string[]) => {
      const r = run('git', a, repo);
      assert.equal(r.code, 0, `git ${a.join(' ')}: ${r.out}`);
      return r.out.trim();
    };
    run('git', ['init', '--bare', '-b', 'main', join(dir, 'origin.git')], dir);
    g('init', '-b', 'main');
    g('config', 'user.name', 't');
    g('config', 'user.email', 't@example.invalid');
    g('config', 'core.autocrlf', 'false');
    g('add', '-A');
    g('commit', '-m', 'first');
    g('remote', 'add', 'origin', join(dir, 'origin.git'));
    g('push', 'origin', 'main');

    const load = (n: number) => {
      const body = `{"v":${n}}\n`;
      writeFileSync(card, body);
      writeFileSync(
        join(fe, '.cards-result.json'),
        JSON.stringify({ result: 'loaded', sha256: createHash('sha256').update(body).digest('hex') }),
      );
    };
    const publish = () => run(process.execPath, ['tools/cards-publish.mts'], fe);

    load(2);
    writeFileSync(join(fe, 'AGENTS.md'), 'rewritten by next dev\n');
    const ok = publish();
    assert.equal(ok.code, 0, ok.out);
    assert.match(ok.out, /AGENTS\.md 를 저장소의 것으로 되돌렸습니다[\s\S]*밀었습니다/);
    assert.equal(readFileSync(join(fe, 'AGENTS.md'), 'utf8'), 'ours\n');
    assert.equal(g('rev-parse', 'origin/main'), g('rev-parse', 'HEAD'));
    assert.equal(g('show', '--name-only', '--format=', 'HEAD'), 'frontend-next/data/statory/evidence_export_v1.json');
    assert.equal(g('status', '--porcelain'), '');

    // 다른 자리의 AGENTS.md 는 다른 고친 파일이다
    load(3);
    writeFileSync(join(repo, 'AGENTS.md'), 'edited\n');
    const stopped = publish();
    assert.equal(stopped.code, 1);
    assert.match(stopped.out, /카드 파일 말고 고친 것이 있습니다:\n.*AGENTS\.md/);
    g('restore', 'AGENTS.md');

    g('switch', '-c', 'work');
    const away = publish();
    assert.equal(away.code, 1);
    assert.match(away.out, /지금 work[\s\S]*git switch main\n\s+git pull --ff-only/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
