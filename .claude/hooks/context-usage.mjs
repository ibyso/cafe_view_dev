// PostToolUse hook: 메인 세션의 컨텍스트 사용률을 재서 40%부터 10% 구간마다 한 번 알린다.
// 모든 도구 호출 뒤에 실행되므로 대화 기록은 끝부분만 읽는다. 어떤 오류가 나도 exit 0이다.
import {
  closeSync, fstatSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, rmSync, statSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const EVENT = 'PostToolUse';
const THRESHOLD = 40;
const STEP = 10;
// hook에는 모델의 최대 창(예: 1,000,000)이 오지만 /context는 실제로 쓰는 창(400,000)을 기준으로 한다.
// 둘 중 작은 값으로 계산한다. /context의 전체 토큰 수가 달라지면 이 값을 맞춘다.
const WINDOW_CAP = 400_000;
const KEEP_MS = 7 * 24 * 60 * 60 * 1000;
const MB = 1024 * 1024;
const TAIL_SIZES = [MB / 2, 4 * MB, 16 * MB]; // 못 찾을 때만 더 넓게 읽는다

const ROOT =
  process.env.CLAUDE_PROJECT_DIR || resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const STATE_DIR = join(ROOT, '.claude', 'state');

const errCode = (e) => e?.code || e?.name || '알 수 없음';

function emit(text) {
  process.stdout.write(
    JSON.stringify({ hookSpecificOutput: { hookEventName: EVENT, additionalContext: text } }),
  );
}

// ---- 상태: 알린 구간마다 빈 파일 "context-<세션>.<구간>"을 둔다 ----
// 도구가 병렬로 끝나 hook이 동시에 실행돼도, 배타 생성(wx)에 성공한 하나만 알린다.

const statePrefix = (sessionId) =>
  `context-${String(sessionId ?? 'no-session').replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 80)}.`;

function stateFiles() {
  try {
    return readdirSync(STATE_DIR).filter((n) => n.startsWith('context-'));
  } catch {
    return []; // 아직 만든 적이 없음
  }
}

// 새로 표시했으면 true, 이미 있으면 false
function mark(name) {
  mkdirSync(STATE_DIR, { recursive: true });
  try {
    closeSync(openSync(join(STATE_DIR, name), 'wx'));
    return true;
  } catch (e) {
    if (e?.code === 'EEXIST') return false;
    throw e;
  }
}

function remove(names) {
  for (const n of names) rmSync(join(STATE_DIR, n), { force: true });
}

function removeExpired() {
  const now = Date.now();
  remove(
    stateFiles().filter((n) => {
      try {
        return now - statSync(join(STATE_DIR, n)).mtimeMs > KEEP_MS;
      } catch {
        return false; // 다른 실행이 먼저 지움
      }
    }),
  );
}

// ---- 측정 ----

// 뒤에서부터 찾는다. 숫자: 사용 토큰, null: 쓸 수 있는 값이 없음, undefined: 이 범위에 없음
function scan(lines) {
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const line = lines[i];
    if (!line.includes('"usage"') && !line.includes('"compact_boundary"')) continue;
    let item;
    try {
      item = JSON.parse(line);
    } catch {
      continue; // 잘린 첫 줄이나 쓰는 중인 마지막 줄
    }
    if (item?.isSidechain) continue;
    // 압축 경계를 먼저 만나면 그 앞의 값은 압축 전 값이다
    if (item?.type === 'system' && item.subtype === 'compact_boundary') return null;
    if (item?.type !== 'assistant' || item.message?.model === '<synthetic>') continue;
    const u = item.message?.usage;
    if (!u) continue;
    const used =
      (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0);
    if (used > 0) return used;
  }
  return undefined;
}

function usedTokens(path) {
  const fd = openSync(path, 'r');
  try {
    const { size } = fstatSync(fd);
    for (const want of TAIL_SIZES) {
      const length = Math.min(size, want);
      const buf = Buffer.allocUnsafe(length);
      const read = readSync(fd, buf, 0, length, size - length);
      const result = scan(buf.toString('utf8', 0, read).split('\n'));
      if (result !== undefined) return result;
      if (length === size) break;
    }
    return null;
  } finally {
    closeSync(fd);
  }
}

function main() {
  let input;
  try {
    input = JSON.parse(readFileSync(0, 'utf8').replace(/^\uFEFF/, ''));
  } catch (e) {
    emit(`hook 오류: 컨텍스트 사용률 확인 실패, 입력 JSON을 읽지 못함 (${errCode(e)})`);
    return;
  }
  if (!input || input.agent_id) return; // 서브에이전트는 대상이 아니다
  const reported = input.context_window?.context_window_size;
  if (!Number.isFinite(reported) || reported <= 0) return; // 창 크기가 오지 않으면 계산하지 않는다
  const size = Math.min(reported, WINDOW_CAP);
  if (!input.transcript_path) return;

  const prefix = statePrefix(input.session_id);
  let used;
  try {
    used = usedTokens(input.transcript_path);
  } catch (e) {
    // 도구를 쓸 때마다 되풀이하지 않도록 세션마다 한 번만 알린다
    if (mark(`${prefix}error`)) {
      emit(`hook 오류: 컨텍스트 사용률 확인 실패, 대화 기록을 읽지 못함 (${errCode(e)})`);
    }
    return;
  }
  if (used === null) return;

  const percent = (used / size) * 100;
  const buckets = stateFiles().filter((n) => n.startsWith(prefix) && /\.\d+$/.test(n));
  if (percent < THRESHOLD) {
    remove(buckets);
    return;
  }
  const bucket = Math.floor(percent / STEP) * STEP;
  if (buckets.some((n) => Number(n.slice(prefix.length)) >= bucket)) return;

  let note = '';
  try {
    if (!mark(prefix + bucket)) return;
    removeExpired();
  } catch (e) {
    note = `\nhook 오류: 알림 상태를 저장하거나 정리하지 못함 (${errCode(e)}). 같은 알림이 반복될 수 있다.`;
  }
  const shown = (Math.floor(percent * 10) / 10).toFixed(1); // 올림으로 구간을 넘겨 보이지 않게 내림
  emit(
    `[컨텍스트 사용률] ${used.toLocaleString('en-US')} / ${size.toLocaleString('en-US')} 토큰, ` +
      `${shown}% (직전 응답 시점 기준 측정값). 인계 기준 ${THRESHOLD}% 이상이다.\n` +
      '전역 지침의 세션 인계 절차: 새 작업을 시작하지 말고 진행 중 단위만 마무리 → ' +
      'STATUS.md와 자기 브랜치 폴더의 WORKLOG.md, HANDOFF.md 갱신 → 새 세션 전환을 사용자에게 요청하고 대기.' +
      note,
  );
}

try {
  main();
} catch (e) {
  emit(`hook 오류: 컨텍스트 사용률 확인 실패 (${errCode(e)})`);
}
