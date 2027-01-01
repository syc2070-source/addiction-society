// SOC-ADDICT-7 ■1 — 연구 카드 파일을 검사하고 싣는다. 문서: docs/CARDS_LOAD.md
//
//   npm run cards:check [-- <파일>]   검사만
//   npm run cards:load  [-- <파일>]   검사하고 실음(통과했을 때만 갈아 끼우고 관련 시험을 돌린다)
//     기본 파일: D:/statory-library/export/evidence_export_v1.json (읽기만)
//     --out <파일>  기계가 읽는 결과(기본 frontend-next/.cards-result.json)
//
// 끝내는 값: 0 통과(또는 같은 파일이라 할 일 없음) · 1 멈춤(싣지 않음 · 시험이 붉으면 커밋된 파일로 되돌림) · 2 파일을 읽지 못함
// 커밋과 밀기는 하지 않는다(npm run cards:publish).
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkCards, type CardsReport } from '../src/lib/cardsCheck.ts';
import { addedIds } from '../src/lib/newCards.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const target = join(root, 'data', 'statory', 'evidence_export_v1.json');
/** 이번에 새로 들어온 카드의 목록 — 사이트의 「새로 실린 연구」가 읽는다 */
const addedFile = join(root, 'data', 'statory', 'cards_added.json');
const TESTS = ['newCards', 'cardsCheck', 'evidencePages', 'countries', 'homeV3', 'homeV4'].map((n) => `src/lib/${n}.test.mts`);

const args = process.argv.slice(2);
const mode = args.shift();
const at = args.indexOf('--out');
const out = at >= 0 ? args.splice(at, 2)[1] : join(root, '.cards-result.json');
const source = args[0] ?? 'D:/statory-library/export/evidence_export_v1.json';
if ((mode !== 'check' && mode !== 'load') || !out || args.length > 1) {
  console.error('usage: node tools/cards-load.mts check|load [file] [--out result.json]');
  process.exit(2);
}

const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');
type Result = { mode: string; source: string; sha256: string | null; result: string; loaded: boolean; report: CardsReport | null };
function finish(code: number, r: Omit<Result, 'mode' | 'source'>): never {
  writeFileSync(out, `${JSON.stringify({ mode, source, checked_at: new Date().toISOString(), exit_code: code, ...r }, null, 2)}\n`);
  console.log(`결과 파일: ${out}`);
  process.exit(code);
}

// 도중에 끊겨도 앞의 「loaded」가 남아 있지 않게 먼저 적는다
writeFileSync(out, `${JSON.stringify({ mode, source, checked_at: new Date().toISOString(), exit_code: null, result: 'in_progress', loaded: false })}\n`);

let next: Buffer;
let now: Buffer;
let report: CardsReport;
try {
  next = readFileSync(source);
  // 맞대는 것은 커밋된 파일이다 — 앞번에 싣다가 끊긴 파일을 「지금 실린 것」으로 보지 않는다
  const head = spawnSync('git', ['show', 'HEAD:./data/statory/evidence_export_v1.json'], { cwd: root, maxBuffer: 256 * 1024 * 1024 });
  if (head.status !== 0) throw new Error(`git show: ${String(head.stderr)}`);
  now = head.stdout;
  report = checkCards(JSON.parse(now.toString('utf8')), JSON.parse(next.toString('utf8')), Date.now());
} catch (e) {
  console.error(`읽지 못함: ${(e as Error).message}`);
  finish(2, { sha256: null, result: 'unreadable', loaded: false, report: null });
}

const n = (x: number) => x.toLocaleString('en-US');
const c = report.cards;
console.log(`연구 카드 파일 검사 · ${source}`);
console.log(`만든 때 ${report.exported_at ?? '모름'} · ${n(c.now)}장 → ${n(c.next)}장 (더함 ${n(c.added)} · 빠짐 ${n(c.removed)} = ${(c.removed_share * 100).toFixed(1)}% · 바뀜 ${n(c.changed)})`);
console.log(`유형: ${Object.entries(report.notices.by_type).map(([t, v]) => `${t} ${n(v.next)}(${v.next >= v.now ? '+' : ''}${v.next - v.now})`).join(' · ')}`);
console.log(`알림: 같은 DOI ${report.notices.shared_doi.dois}개(남는 카드 ${report.notices.shared_doi.extra_cards}장) · 나라가 빈 카드 ${n(report.notices.no_country)}장 · 설계가 「기타」로 보이는 카드 ${n(report.notices.design_as_other)}장 · 해가 어긋난 카드 ${report.bad_years.length}장${report.bad_years.length ? ` (${report.bad_years.map((y) => `${y.card_id} ${String(y.year)}`).join(', ')})` : ''}`);
for (const s of report.stops) console.log(`멈춤 [${s.rule}] ${s.text}${s.ids ? `\n    ${s.ids.join(' ')}` : ''}`);

const digest = sha(next);
if (!report.ok) {
  console.log('→ 멈춤. 싣지 않았습니다.');
  finish(1, { sha256: digest, result: 'stopped', loaded: false, report });
}
/** 갈아 끼움 — 다른 프로그램이 파일을 잡고 있으면 조금 기다려 다시 하고, 끝내 안 되면 임시 파일을 지우고 던진다 */
function put(b: Buffer): void {
  const tmp = `${target}.tmp`;
  writeFileSync(tmp, b);
  for (let i = 0; ; i++) {
    try {
      renameSync(tmp, target);
      return;
    } catch (e) {
      if (i >= 9) {
        rmSync(tmp, { force: true });
        throw e;
      }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 500);
    }
  }
}
function putOrStop(b: Buffer): void {
  try {
    put(b);
  } catch (e) {
    console.log(`→ 멈춤. 파일을 갈아 끼우지 못했습니다: ${(e as Error).message}`);
    finish(1, { sha256: digest, result: 'write_failed', loaded: false, report });
  }
}
const sameJson = (x: Buffer, y: Buffer) => JSON.stringify(JSON.parse(x.toString('utf8'))) === JSON.stringify(JSON.parse(y.toString('utf8')));
/** 저장소 폴더의 파일이 커밋된 것과 다른가 — 앞번에 끊긴 흔적 */
const leftover = () => {
  try {
    return !sameJson(readFileSync(target), now);
  } catch {
    return true;
  }
};

/** 새 카드 목록을 커밋된 것으로 — 밀지 않은 앞 판이나 끊긴 번의 목록이 남지 않게 */
function resetAdded(): void {
  const head = spawnSync('git', ['show', 'HEAD:./data/statory/cards_added.json'], { cwd: root });
  if (head.status === 0) writeFileSync(addedFile, head.stdout);
  else rmSync(addedFile, { force: true });
}

// 줄바꿈만 다른 것(git 이 바꾼 것)은 같은 파일로 본다
if (sameJson(now, next)) {
  if (mode === 'load') {
    if (leftover()) putOrStop(now);
    resetAdded();
  }
  console.log('→ 통과. 지금 실린 것과 같은 파일이라 실을 것이 없습니다.');
  finish(0, { sha256: digest, result: 'same_file', loaded: false, report });
}
if (mode === 'check') {
  console.log('→ 통과. 검사만 했습니다.');
  finish(0, { sha256: digest, result: 'passed', loaded: false, report });
}

resetAdded();
const ids = addedIds(JSON.parse(now.toString('utf8')), JSON.parse(next.toString('utf8')));
putOrStop(next);
// 새 카드가 없는 판(고친 것만 있는 판)이면 앞 목록을 그대로 둔다
if (ids.length) {
  const loadedAt = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
  writeFileSync(addedFile, `${JSON.stringify({ loaded_at: loadedAt, card_ids: ids }, null, 1)}\n`);
}
const t = spawnSync(process.execPath, ['--test', ...TESTS], { cwd: root, encoding: 'utf8' });
if (t.status !== 0) {
  resetAdded();
  putOrStop(now);
  console.log((t.stdout ?? '').split('\n').filter((l) => /^(✖|ℹ (pass|fail))/.test(l)).join('\n'));
  console.log('→ 멈춤. 시험이 통과하지 않아 앞의 파일로 되돌렸습니다.');
  finish(1, { sha256: digest, result: 'tests_failed', loaded: false, report });
}
console.log('→ 통과. 실었고 관련 시험도 통과했습니다. 커밋과 밀기: npm run cards:publish');
finish(0, { sha256: digest, result: 'loaded', loaded: true, report });
