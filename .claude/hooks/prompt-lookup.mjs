// UserPromptSubmit hook: 프롬프트에 적힌 설계 ID의 원문 위치(파일·줄 범위)와 CHANGES.md의 변경 여부를 알려 준다.
// 줄 번호는 저장해 두지 않고 매번 원문에서 찾는다. 어떤 오류가 나도 exit 0이다.
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const EVENT = 'UserPromptSubmit';
const LIMIT = 9000; // 공식 상한 10,000자보다 낮게 둔다
const MAX_IDS = 12;
const EXCERPT = 160;
const REQ_FILE = '요구사항 정의서 최종본.md';
const CHANGES_FILE = 'CHANGES.md';
const DESIGN_DIR = 'system_design';
const DESIGN_NOS = ['01', '02', '03', '04', '05', '06', '07'];

const ROOT =
  process.env.CLAUDE_PROJECT_DIR || resolve(dirname(fileURLToPath(import.meta.url)), '../..');

// 정의가 표의 행인 ID: [설계서 번호, 정의 표가 있는 소절]
const ROW_HOME = {
  M: ['01', 'S01-03.a'],
  CMP: ['01', 'S01-02.a'],
  ENV: ['02', 'S02-01.a'],
  NET: ['02', 'S02-02.d'],
  BOOT: ['02', 'S02-03.e'],
  OPS: ['02', 'S02-05.a'],
  VER: ['02', 'S02-05.e'],
  GATE: ['02', 'S02-05.f'],
  TS: ['04', 'S04-12.e'],
  VAL: ['05', 'S05-02.h'],
  EXT: ['05', 'S05-08.c'],
  MV: ['05', 'S05-08.d'],
  AIV: ['05', 'S05-08.f'],
  UIV: ['06', 'S06-07.h'],
  CT: ['07', 'S07-07.g'],
};

// 앞: 영문·숫자·밑줄·하이픈에 붙은 것은 제외. 뒤: 한글 조사는 허용하고 영문·숫자·소수점은 제외.
const ID_RE = new RegExp(
  '(?<![A-Za-z0-9_-]|[A-Za-z0-9]\\.)(?:' +
    [
      'DEC-S0\\d-\\d{2}',
      'S0\\d-\\d{2}(?:\\.[a-z](?![A-Za-z0-9_-]))?',
      'R-\\d{1,2}(?:\\.\\d{1,2})?-\\d{2}',
      'API-[A-Z]{2,4}-\\d{2}',
      'F-[A-Z]{3}-\\d{2}',
      'SC-[PUA]-\\d{2}',
      'ENV-\\d',
      '(?:CMP|NET|BOOT|OPS|VER|GATE|TS|VAL|EXT|MV|AIV|UIV|CT)-\\d{2}',
      'CHG-\\d{3}',
      'M\\d{2}',
    ].join('|') +
    ')(?![A-Za-z0-9_]|-[A-Za-z0-9]|\\.\\d)',
  'g',
);

const errCode = (e) => e?.code || e?.name || '알 수 없음';

function emit(text) {
  process.stdout.write(
    JSON.stringify({ hookSpecificOutput: { hookEventName: EVENT, additionalContext: text } }),
  );
}

// ---- 원문 읽기 ----

const cache = new Map();

// 줄, 제목(코드 블록 밖), 표의 행(코드 블록 밖)으로 나눈다.
function load(rel) {
  if (cache.has(rel)) return cache.get(rel);
  const lines = readFileSync(join(ROOT, rel), 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/);
  if (lines.at(-1) === '') lines.pop();
  const heads = [];
  const rows = [];
  let fence = null;
  lines.forEach((line, i) => {
    const mark = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (fence) {
      // 여는 표시와 같은 문자로, 같은 길이 이상이고 뒤에 글자가 없을 때만 닫는다
      if (mark && mark[1][0] === fence[0] && mark[1].length >= fence.length && !mark[2].trim()) {
        fence = null;
      }
      return;
    }
    if (mark) {
      fence = mark[1];
      return;
    }
    const h = /^(#{1,6})\s+(.*?)\s*$/.exec(line);
    if (h) heads.push({ line: i + 1, level: h[1].length, text: h[2] });
    else if (line.startsWith('|')) {
      const cells = line.split('|').slice(1, -1).map((c) => c.replace(/[`*]/g, '').trim());
      rows.push({ line: i + 1, cells, raw: line });
    }
  });
  const doc = { rel, lines, heads, rows };
  cache.set(rel, doc);
  return doc;
}

let designNames;
function design(no) {
  designNames ??= readdirSync(join(ROOT, DESIGN_DIR));
  const name = designNames.find((n) => n.startsWith(`${no}.`) && n.endsWith('.md'));
  return name ? load(`${DESIGN_DIR}/${name}`) : null;
}

// ---- 위치 찾기 ----

// 제목부터 같은 수준 이상의 다음 제목 직전까지
function section(doc, match) {
  const i = doc.heads.findIndex(match);
  if (i < 0) return null;
  const head = doc.heads[i];
  const next = doc.heads.slice(i + 1).find((h) => h.level <= head.level);
  return { doc, head, start: head.line, end: next ? next.line - 1 : doc.lines.length };
}

const byId = (id) => (h) => h.text === id || h.text.startsWith(`${id} `);
const rowsIn = (sec) =>
  sec ? sec.doc.rows.filter((r) => r.line >= sec.start && r.line <= sec.end) : [];
const rowOf = (sec, id) => rowsIn(sec).find((r) => r.cells[0] === id);

function findSection(id) {
  const doc = design(id.slice(1, 3));
  return doc && section(doc, byId(id));
}

function showSection(sec, id) {
  // 제목 앞의 ID와 줄표는 되풀이하지 않는다
  let title = sec.head.text;
  if (id && title.startsWith(id)) title = title.slice(id.length).replace(/^\s*(?:—\s*)?/, '');
  return `${sec.doc.rel} L${sec.start}–${sec.end} (${title})`;
}

function showRow(doc, row) {
  const chars = Array.from(row.raw.trim().replace(/\s+/g, ' '));
  const text = chars.length > EXCERPT ? `${chars.slice(0, EXCERPT - 1).join('')}…` : chars.join('');
  return `${doc.rel} L${row.line}: ${text}`;
}

// 표의 상세 칸에 적힌 소절 ID를 줄 범위로 바꾼다
function linkedSections(cell) {
  return [...(cell ?? '').matchAll(/S0\d-\d{2}(?:\.[a-z])?/g)]
    .map((m) => findSection(m[0]))
    .filter(Boolean)
    .map((s) => showSection(s));
}

function lookupRequirement(id) {
  const [, chapter, sub] = /^R-(\d+)(?:\.(\d+))?-/.exec(id);
  const main = [];
  const cross = [];
  for (const no of DESIGN_NOS) {
    const doc = design(no);
    if (!doc) continue;
    const trace = section(doc, (h) => h.level === 2 && h.text === '요구사항 반영 추적표');
    for (const row of rowsIn(trace)) {
      if (row.cells[0] !== id) continue;
      if (row.cells.some((c) => c.startsWith('(교차)'))) cross.push(`${doc.rel} L${row.line}`);
      else main.push(`주관 ${showRow(doc, row)}`);
    }
  }
  // 추적표에 없는 번호는 절이 있더라도 존재하는 ID로 보지 않는다
  if (main.length + cross.length === 0) return [];
  const want = sub ? `${chapter}.${sub} ` : `${chapter}. `;
  const sec = section(load(REQ_FILE), (h) => h.text.startsWith(want));
  const out = sec ? [`절 ${showSection(sec)}`] : [`${REQ_FILE}에서 해당 절을 찾지 못함`];
  out.push(...main);
  if (cross.length) out.push(`교차 ${cross.join(', ')}`);
  return out;
}

function lookupFeature(id) {
  const doc = design('04');
  if (!doc) return [];
  const row = rowOf(findSection('S04-01.b'), id);
  let sec = section(doc, byId(id));
  if (!sec && row) {
    // 제목 없이 표의 머리글로 정의한 기능(F-ACT)은 그 표가 있는 소절을 알린다
    const cell = doc.rows.find((r) => r.cells.slice(1).some((c) => c.startsWith(`${id} `)));
    const head = cell && doc.heads.findLast((h) => h.line < cell.line);
    if (head) sec = section(doc, (h) => h === head);
  }
  return [sec && showSection(sec, id), row && `목록 ${showRow(doc, row)}`].filter(Boolean);
}

function lookupApi(id) {
  const doc = design('07');
  if (!doc) return [];
  const row = rowOf(findSection('S07-07.a'), id) ?? rowOf(findSection('S07-07.b'), id);
  // 제목 하나가 API 두 개를 함께 정의하기도 한다
  const sec = section(doc, (h) => h.level === 4 && h.text.split(/[\s,]+/).includes(id));
  const where = sec ? [showSection(sec, id)] : linkedSections(row?.cells.at(-1));
  return [...where, row && `목록 ${showRow(doc, row)}`].filter(Boolean);
}

function lookupScreen(id) {
  const doc = design('06');
  if (!doc) return [];
  const row = rowOf(findSection('S06-01.b'), id);
  if (!row) return [];
  const contract = rowOf(findSection('S06-07.a'), id);
  return [
    ...linkedSections(contract?.cells.at(-1)),
    `목록 ${showRow(doc, row)}`,
    contract && `입출력 ${showRow(doc, contract)}`,
  ].filter(Boolean);
}

function lookupRow(doc, sec, id) {
  const row = rowOf(sec, id);
  return row ? [showRow(doc, row)] : [];
}

// ---- 원문과 달라진 결정 ----

let changeList;
function changes() {
  if (changeList) return changeList;
  const doc = load(CHANGES_FILE);
  changeList = doc.heads
    .filter((h) => h.level === 2 && /^CHG-\d{3}(?!\d)/.test(h.text))
    .map((head) => {
      const sec = section(doc, (h) => h === head);
      const cell = (name) => rowOf(sec, name)?.cells[1] ?? '';
      return {
        id: head.text.slice(0, 7),
        sec,
        status: cell('상태'),
        targets: cell('대상').split(',').map((t) => t.trim()).filter(Boolean),
      };
    });
  return changeList;
}

// 절과 그 하위 소절은 서로의 변경도 알린다(S02-01 ↔ S02-01.b)
const related = (a, b) => a === b || a.startsWith(`${b}.`) || b.startsWith(`${a}.`);
const showChange = (c) => `${showSection(c.sec)} [${c.status || '상태 없음'}]`;

function changesFor(id) {
  if (id.startsWith('CHG-')) return [];
  try {
    return changes()
      .filter((c) => !c.status.startsWith('대체됨') && c.targets.some((t) => related(id, t)))
      .map((c) => `변경 있음, 원문보다 우선: ${showChange(c)}`);
  } catch (e) {
    return [`${CHANGES_FILE} 확인 못 함 (${errCode(e)})`];
  }
}

function lookup(id) {
  if (id.startsWith('CHG-')) return changes().filter((c) => c.id === id).map(showChange);
  if (/^S\d/.test(id)) {
    const sec = findSection(id);
    return sec ? [showSection(sec, id)] : [];
  }
  if (id.startsWith('DEC-')) {
    const doc = design(id.slice(5, 7));
    if (!doc) return [];
    return lookupRow(doc, section(doc, (h) => h.level === 2 && h.text === '결정 목록'), id);
  }
  if (id.startsWith('R-')) return lookupRequirement(id);
  if (id.startsWith('F-')) return lookupFeature(id);
  if (id.startsWith('API-')) return lookupApi(id);
  if (id.startsWith('SC-')) return lookupScreen(id);
  const [no, home] = ROW_HOME[/^[A-Z]+/.exec(id)[0]];
  const doc = design(no);
  return doc ? lookupRow(doc, findSection(home), id) : [];
}

function main() {
  const input = JSON.parse(readFileSync(0, 'utf8').replace(/^\uFEFF/, ''));
  const prompt = typeof input?.prompt === 'string' ? input.prompt : '';
  const ids = [...new Set(prompt.match(ID_RE) ?? [])];
  if (ids.length === 0) return;

  const out = ['[설계 ID 위치] 문서 전체를 읽지 말고 아래 범위만 Read의 offset/limit으로 읽는다.'];
  for (const id of ids.slice(0, MAX_IDS)) {
    let found;
    try {
      found = lookup(id);
      if (found.length === 0) found = ['원문에서 찾지 못함'];
    } catch (e) {
      found = [`hook 오류: 원문을 읽지 못함 (${errCode(e)})`];
    }
    out.push(`- ${id} → ${[...changesFor(id), ...found].join('\n  - ')}`);
  }
  if (ids.length > MAX_IDS) out.push(`- 그 밖의 ID ${ids.length - MAX_IDS}개는 생략함`);

  let text = out.join('\n');
  if (text.length > LIMIT) {
    const tail = `\n[길이 제한으로 잘림. 나머지는 ${DESIGN_DIR}/ 와 ${REQ_FILE}에서 ID로 검색한다]`;
    let end = LIMIT - tail.length;
    if (/[\uD800-\uDBFF]/.test(text[end - 1])) end -= 1; // 서로게이트 쌍 보호
    text = text.slice(0, end) + tail;
  }
  emit(text);
}

try {
  main();
} catch (e) {
  emit(`hook 오류: 설계 ID 조회 실패 (${errCode(e)})`);
}
