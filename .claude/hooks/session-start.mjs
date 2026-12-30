// SessionStart hook: 새 세션·재개·압축 뒤에 git 상태, 원문 보호 확인, 인계 문서를 컨텍스트로 넣는다.
// 어떤 오류가 나도 exit 0이며 세션 시작을 막지 않는다.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const EVENT = 'SessionStart';
const LIMIT = 9000; // 공식 상한 10,000자보다 낮게 둔다
const MAX_FILES = 15;
const BASE_COMMIT = '2e4c833'; // 원문을 등록한 기준 커밋
const SOURCES = [
  '요구사항 정의서 최종본.md',
  'system_design/01.시스템 아키텍처 설계서.md',
  'system_design/02.인프라 및 배포 설계서.md',
  'system_design/03.데이터베이스 및 데이터 저장 설계서.md',
  'system_design/04.기능 및 비즈니스 로직 설계서.md',
  'system_design/05.AI 연동 및 분석 파이프라인 설계서.md',
  'system_design/06.화면 및 프론트엔드 설계서.md',
  'system_design/07.API 인터페이스 설계서.md',
];
const CONTEXT_DIR = '.claude/context'; // 개인 인계 문서는 이 아래 브랜치 이름 폴더에 둔다
const STATUS = '.claude/context/STATUS.md';

const ROOT =
  process.env.CLAUDE_PROJECT_DIR || resolve(dirname(fileURLToPath(import.meta.url)), '../..');

// 오류 문구에는 코드만 쓴다. message에는 절대경로가 섞일 수 있다.
const errCode = (e) => e?.code || e?.name || '알 수 없음';

function emit(text) {
  process.stdout.write(
    JSON.stringify({ hookSpecificOutput: { hookEventName: EVENT, additionalContext: text } }),
  );
}

// 서로게이트 쌍의 중간에서 자르지 않는다.
function cut(text, max) {
  if (text.length <= max) return text;
  let end = Math.max(0, max);
  if (/[\uD800-\uDBFF]/.test(text[end - 1] ?? '')) end -= 1;
  return text.slice(0, end);
}

function git(args) {
  return execFileSync(
    'git',
    ['--no-optional-locks', '--literal-pathspecs', '-c', 'core.quotepath=false', ...args],
    {
      cwd: ROOT,
      encoding: 'utf8',
      timeout: 2000,
      windowsHide: true,
      maxBuffer: 8 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'ignore'],
    },
  );
}

function gitSummary() {
  const lines = [];
  try {
    const parts = git(['status', '--porcelain=v1', '-b', '-z']).split('\0').filter(Boolean);
    lines.push(`브랜치: ${(parts.shift() ?? '').replace(/^## /, '')}`);
    const files = [];
    for (let i = 0; i < parts.length; i += 1) {
      files.push(`${parts[i].slice(0, 2).trim()} ${parts[i].slice(3)}`);
      // 이름 변경·복사는 바로 뒤에 원래 경로가 한 칸 더 온다
      if (/[RC]/.test(parts[i].slice(0, 2))) i += 1;
    }
    let last;
    try {
      last = git(['log', '-1', '--format=%h %s']).trim();
    } catch {
      last = '확인 못 함';
    }
    lines.push(`마지막 커밋: ${last}`);
    if (files.length === 0) {
      lines.push('미커밋 파일: 없음');
    } else {
      const more = files.length > MAX_FILES ? ` 외 ${files.length - MAX_FILES}개` : '';
      lines.push(
        `미커밋 파일 ${files.length}개: ${files.slice(0, MAX_FILES).join(', ')}${more}`,
      );
    }
  } catch (e) {
    lines.push(`git 상태: 확인 못 함 (hook 오류: ${errCode(e)})`);
  }
  return lines;
}

function sourceCheck() {
  try {
    // 기준 커밋에 8개가 모두 있어야 "차이 없음"을 동일하다고 볼 수 있다
    const inBase = git(['ls-tree', '--name-only', '-z', BASE_COMMIT, '--', ...SOURCES])
      .split('\0')
      .filter(Boolean);
    if (inBase.length !== SOURCES.length) {
      return `원문 8개: 확인 못 함 (기준 ${BASE_COMMIT}에서 ${inBase.length}개만 찾음)`;
    }
    const changed = git([
      'diff', '--no-ext-diff', '--name-only', '--no-renames', '-z', BASE_COMMIT, '--', ...SOURCES,
    ])
      .split('\0')
      .filter(Boolean);
    if (changed.length === 0) return `원문 8개: 기준 ${BASE_COMMIT}과 동일`;
    return (
      `경고: 원문 ${changed.length}개가 기준 ${BASE_COMMIT}과 다름: ${changed.join(', ')}. ` +
      '원문은 수정 금지이므로 작업 전에 사용자에게 알린다.'
    );
  } catch (e) {
    return `원문 8개: 확인 못 함 (기준 ${BASE_COMMIT} 조회 실패, hook 오류: ${errCode(e)})`;
  }
}

function readDoc(rel) {
  try {
    const text = readFileSync(join(ROOT, rel), 'utf8');
    return { rel, text: text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').trimEnd() };
  } catch (e) {
    return {
      rel,
      note: e?.code === 'ENOENT' ? '파일 없음' : `읽지 못함 (hook 오류: ${errCode(e)})`,
    };
  }
}

// 현재 브랜치 이름의 폴더에서 개인 인계 문서를 찾는다.
function readHandoff() {
  const place = `${CONTEXT_DIR}/<개인 브랜치>/HANDOFF.md`;
  let branch;
  try {
    branch = git(['branch', '--show-current']).trim();
  } catch (e) {
    return { rel: place, note: `브랜치 확인 못 함 (hook 오류: ${errCode(e)})` };
  }
  if (!branch || branch === 'master' || branch === 'develop') {
    return {
      rel: place,
      note: `현재 ${branch || '브랜치 없음(detached HEAD)'} 상태라 개인 인계 문서를 넣지 않음. 작업 전에 개인 브랜치로 전환한다.`,
    };
  }
  const doc = readDoc(`${CONTEXT_DIR}/${branch}/HANDOFF.md`);
  if (doc.note === '파일 없음') {
    doc.note = '파일 없음. SKILLS.md의 "개인 기록 폴더 만들기"에 따라 만든다. 다른 사람의 폴더는 고치지 않는다.';
  }
  return doc;
}

// 문서 한 건을 room 글자 안에 담는다. 자르면 원본 경로를 안내한다.
function render(doc, room) {
  const head = `\n\n=== ${doc.rel} ===\n`;
  const body = doc.note ?? (doc.text || '(내용 없음)');
  if (head.length + body.length <= room) return head + body;
  const tail = `\n[길이 제한으로 잘림. 전문은 ${doc.rel} 파일을 읽는다]`;
  return head + cut(body, room - head.length - tail.length) + tail;
}

function main() {
  const lines = ['[프로젝트 컨텍스트] 세션 시작 시점의 값이다.'];
  try {
    JSON.parse(readFileSync(0, 'utf8').replace(/^\uFEFF/, ''));
  } catch (e) {
    // 입력값은 출력에 쓰지 않으므로 알리기만 하고 계속한다
    lines.push(`hook 오류: 입력 JSON을 읽지 못함 (${errCode(e)})`);
  }
  lines.push(...gitSummary(), sourceCheck());
  const header = cut(lines.join('\n'), 4000);

  // HANDOFF를 먼저 담고 남는 자리에 STATUS를 담는다(STATUS부터 잘린다)
  const status = readDoc(STATUS);
  const reserve = Math.min(200, render(status, Infinity).length);
  const handoff = render(readHandoff(), LIMIT - header.length - reserve);
  emit(header + handoff + render(status, LIMIT - header.length - handoff.length));
}

try {
  main();
} catch (e) {
  emit(`hook 오류: session-start 실패 (${errCode(e)})`);
}
