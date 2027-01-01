// SOC-ADDICT-7 ■1 — 실은 카드 파일과 새 카드 목록만 커밋하고 main 에 민다: npm run cards:publish
// 다른 것이 함께 밀리지 않게, 아래가 모두 맞을 때만 한다. 문서: docs/CARDS_LOAD.md
//   (화면을 띄우는 도구 next dev 가 켜질 때마다 제 글로 바꿔 놓는 AGENTS.md 는 세지 않고, 밀기 전에 저장소의 것으로 되돌린다)
//   main 위 · 카드 파일 말고 고친 것 없음 · 밀지 않은 커밋 없음(HEAD = origin/main) · 마지막 결과가 loaded 이고 파일이 그 파일
// 끝내는 값: 0 밀었음(또는 밀 것이 없음) · 1 멈춤(밀기가 거절되면 방금 한 커밋만 되돌린다)
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const CARD = 'data/statory/evidence_export_v1.json';
/** 새로 들어온 카드의 목록 — 카드 파일과 늘 함께 간다 */
const ADDED = 'data/statory/cards_added.json';
/** next dev 가 켜질 때마다 고쳐 적는 파일 — 이것만은 「다른 고친 파일」로 세지 않는다(SOC-ADDICT-9 ■6) */
const TOOL_FILE = 'AGENTS.md';
const git = (...a: string[]) => {
  const r = spawnSync('git', a, { cwd: root, encoding: 'utf8' });
  return { ok: r.status === 0, out: (r.stdout ?? '').trim(), err: (r.stderr ?? '').trim() };
};
function stop(text: string): never {
  console.error(`→ 멈춤. ${text}`);
  process.exit(1);
}
const head = () => git('rev-parse', 'HEAD').out;

const branch = git('branch', '--show-current').out;
if (branch !== 'main')
  stop(
    `main 이 아닙니다(지금 ${branch || '가지 없음'}). 아래를 그대로 부른 뒤 cards:load 부터 다시 합니다.\n  git switch main\n  git pull --ff-only`,
  );
// 길은 저장소 맨 위에서 본 것 — 다른 폴더의 같은 이름 파일을 헷갈리지 않게 앞 길까지 맞춘다
const prefix = git('rev-parse', '--show-prefix').out;
const dirty = git('status', '--porcelain', '--untracked-files=no', '--', ':/')
  .out.split('\n')
  .filter(Boolean)
  .filter((l) => ![CARD, ADDED, TOOL_FILE].some((f) => l.trim().replace(/^\S+\s+/, '') === `${prefix}${f}`));
if (dirty.length) stop(`카드 파일 말고 고친 것이 있습니다:\n${dirty.join('\n')}`);
if (!git('diff', '--quiet', 'HEAD', '--', TOOL_FILE).ok) {
  const back = git('restore', '--source=HEAD', '--staged', '--worktree', '--', TOOL_FILE);
  if (!back.ok) stop(`${TOOL_FILE} 를 되돌리지 못했습니다: ${back.err}`);
  console.log(`→ 화면 도구가 바꿔 놓은 ${TOOL_FILE} 를 저장소의 것으로 되돌렸습니다.`);
}
const fetched = git('fetch', 'origin', 'main');
if (!fetched.ok) stop(`origin 을 읽지 못했습니다: ${fetched.err}`);
const base = git('rev-parse', 'origin/main').out;
if (!base || head() !== base) stop('이 폴더의 main 이 origin/main 과 다릅니다. git pull --ff-only 뒤 cards:load 부터 다시 합니다.');
if (git('diff', '--quiet', 'HEAD', '--', CARD).ok) {
  console.log('→ 밀 것이 없습니다. 카드 파일이 main 과 같습니다.');
  process.exit(0);
}

let last: { result?: string; sha256?: string } = {};
try {
  last = JSON.parse(readFileSync(join(root, '.cards-result.json'), 'utf8')) as typeof last;
} catch {
  stop('결과 파일(.cards-result.json)이 없습니다. cards:load 부터 합니다.');
}
const sha = createHash('sha256').update(readFileSync(join(root, CARD))).digest('hex');
if (last.result !== 'loaded' || last.sha256 !== sha) stop(`카드 파일이 마지막으로 통과한 파일이 아닙니다(결과 ${last.result}). cards:load 부터 합니다.`);

const made = git('commit', '-m', 'data: research card file [skip render]', '--', CARD, ADDED);
if (!made.ok) stop(`커밋하지 못했습니다: ${made.err || made.out}`);
const mine = head();
const pushed = git('push', 'origin', 'HEAD:main');
if (!pushed.ok) {
  // 방금 한 커밋 하나만 되돌리고 카드 파일도 앞의 것으로 — 다음번에 처음부터 다시 할 수 있게
  if (git('rev-parse', `${mine}^`).out === base && head() === mine) {
    git('reset', '--soft', base);
    git('restore', '--staged', '--worktree', '--', CARD, ADDED);
  }
  stop(`밀기가 거절됐습니다. 커밋을 되돌렸습니다. git pull --ff-only 부터 다시 합니다.\n${pushed.err}`);
}
console.log(`→ 밀었습니다: ${mine.slice(0, 7)}`);
