# HANDOFF · 다음 세션이 이어받을 내용

지난 내용을 쌓지 않고 최신 상태로 고쳐 쓴다. 이력은 WORKLOG.md에 있다.

최종 갱신: 2026-12-31 13:09

## 현재 위치

- 개발 환경 준비가 끝났고 **W1은 사용자가 요청하기 전에는 시작하지 않는다.** 라이브러리 설치도 마찬가지다. 코드는 없다. `backend/`에는 Python 설정 파일 3개(`.python-version`, `pyproject.toml`, `uv.lock`)만 있고 라이브러리는 설치하지 않았다.
- **개발 계획을 사용자가 확정했다(2026-12-30).** `dev_plan/`의 PLAN, WBS, DEPENDENCIES, OWNERSHIP, CONTRACTS, TRACEABILITY 6종이고, 진행 상태는 `.claude/context/STATUS.md`의 개발 영역 표에 적는다.
- **기능별 작업 분배 사전 분석을 작성했다(2026-12-31).** `dev_plan/FEATURE_ANALYSIS.md`에 기능 9개, 공통 영역 7개, 의존성, 상대 작업량 44.5, 권장 순서가 있다. 별도로 진행할 리뷰 분석 기능 추가와 AI 컨설팅 고도화는 사용자 지시로 제외했다. 기능별 AI 파일은 기능 담당자가 작성하고 W5가 구조와 병합을 관리하기로 사용자가 정해 OWNERSHIP과 WBS에 반영했다. 나머지 분석 내용에 대한 의견은 받지 않았다.
- **개발자별 기능 분배안을 작성했다(2026-12-31, 사용자 확인 전).** `dev_plan/ASSIGNMENT.md`에 A~E 5명의 담당, 작업량, 선행 작업, 통합 책임이 있다. E는 별도 AI 업무를 병행해 50%로 계산했고, 그 업무의 내용은 사용자 지시로 계획과 설계에 반영하지 않는다. B3과 B4는 모두 B에게 배정했다.
- **독립 검토(`dev_plan/CODEX_REVIEW_FEATURE_ASSIGNMENT.md`)의 보완 항목 9건을 사전 분석과 분배안에 모두 반영했다(2026-12-31).** 담당 구성과 총 작업량은 그대로다. 이어진 재검토(`CODEX_REVIEW_FEATURE_ASSIGNMENT_2.md`)에서 필수 수정 사항은 나오지 않았다. 사용자 지시로 확정 여부와 담당자를 미정으로 둔 채 두 문서를 커밋했다. 검토 보고서 2건과 사용자가 만든 `prompt/`는 커밋하지 않았고 로컬에만 있다.
- 사용자가 Codex로 한 독립 검증 2회의 지적을 계획에 반영했다. 보고서 `CODEX_REVIEW.md`, `CODEX_REVIEW_RE.md`는 사용자 지시로 커밋에서 제외했고 로컬에만 있다. `git add .`로 함께 올리지 않도록 주의한다.
- 개인 브랜치 `heoun`은 사전 분석과 분배안까지 커밋하고 푸시했다. `develop`은 PR #1까지만 병합돼 이후 내용이 없다.
- 원문과 달라진 결정은 `CHANGES.md`의 CHG-001~008이다.

### 개발 서버 (Ubuntu 24.04, 2026-12-30 확인)

| 항목 | 상태 |
|---|---|
| PostgreSQL 18.7 | 서버 내부 5432. 시간대 UTC, 정렬 `C.UTF-8`(ENV-3도 같게 맞춤). 계정 `cafe_dev_1`~`5`, 각자의 DB `<계정명>_virtual` |
| Redis 8.2.13 | 8.2 계열로 고정(ENV-3도 맞추는 것을 권장). 개발자별 인스턴스 `redis-server@dev1`~`dev5`, 계정 `cafe_dev_N`, 서버 내부 포트 `6380+N`. 세션 키 이름(S03-04.j)이 고정돼 있어 키 접두어 대신 인스턴스로 나눔. 기본 인스턴스(6379)는 mask |
| 설치 스크립트와 로그 | 서버 홈의 `cafeview-setup/` 01~03 |
| 없는 것 | Docker, Nginx, Node, uv, gcc |
| 업데이트 | PostgreSQL과 Redis는 자동 보안 업데이트 대상으로 확인되지 않았으므로 직접 업데이트한다. `qemu-guest-agent`와 `zabbix-agent`의 보류는 풀지 않는다 |

### 로컬 PC (Windows)

- Node 24.19, `uv` 0.13.14, Python 3.14.6이 있다. Docker, `psql`, `gh`는 없다. `python` 대신 `backend/`에서 `uv run python`을 쓴다.
- DB와 Redis 접속 방법은 README.md에 있다. 로컬 포트는 DB 15432, Redis 16379다.

## 다음 작업과 순서

**분배안을 사용자가 확인하면 Task를 수립한다.** 사용자 지시를 받고 시작한다.

- 담당은 `dev_plan/ASSIGNMENT.md`, 작업량의 근거는 `dev_plan/FEATURE_ANALYSIS.md`를 참고한다. 범위의 기준은 `dev_plan/WBS.md`의 영역(W1~W12, X1, X2)과 `dev_plan/PLAN.md`의 단계다. 시작 조건은 DEPENDENCIES, 영역 간 약속은 CONTRACTS, 시험은 TRACEABILITY에서 가져온다.
- 2단계로 당긴 일을 빠뜨리지 않는다. W11의 최초 최고관리자 생성과 W7-사진의 업로드 화면이다.
- Task의 크기, 적을 항목, 문서 위치는 정하지 않았다. 시작할 때 안을 만들어 사용자에게 확인받는다.

아래는 그 뒤의 구현 순서다. 구현은 사용자가 따로 지시할 때만 시작한다.

1. **W1 기반**: 공통 모듈(M00), DB 스키마, `app/api` 뼈대, 실행 진입점. 절차는 SKILLS.md의 "구현 단위 진행", 범위는 S01-06.d와 S03-02를 본다.
   - 먼저 승인된 라이브러리 15개를 `backend/`에 한 번에 설치하고 Python 3.14 호환을 확인한다(VER-01).
   - 실행용 13개: FastAPI, Uvicorn, Pydantic, SQLAlchemy, Alembic, `psycopg[binary]`, redis, argon2-cffi, python-multipart, openpyxl, Pillow, httpx, pandas. 개발용 2개: pytest, Ruff.
   - 설치 없이 버전만 조회했을 때 Windows와 Linux 모두 3.14용 설치 파일이 있고 충돌이 없었다. 버전은 설치할 때 `uv.lock`에 고정한다.
   - `.gitignore`의 나머지 항목(S02-04.f)도 W1에서 채운다.
2. **W1 직후**: 자동 시험(CI), 이어서 Docker와 ENV-3 배포를 구성한다. Docker는 공식 apt 저장소를 쓰고, Nginx, Python, ENV-3용 PostgreSQL과 Redis는 컨테이너로 실행한다. 배포 전용 계정, 데이터 폴더, journald 보관 설정(90일·2GB)도 이때 준비한다.
3. **W2 계정**(M01~M03): 로그인 세션에 개발용 Redis를 쓴다.
4. 프런트엔드 폴더, Node 버전 고정, 프런트 라이브러리(S06-06)는 W12 공통에서 한다. 계획에서는 W1의 계약이 나오면 W2, W3과 나란히 시작한다.

## 지킬 점

- 등록된 원문 8개는 수정하지 않는다. 작업은 이 폴더 안에서만 한다.
- 개발 서버의 설치와 파일 수정은 사용자 지시가 있을 때만 하고, 서버에서 코드를 직접 고치지 않는다(CHG-003).
- 서버에서 `sudo`가 필요한 작업은 스크립트를 서버 홈에 올리고 사용자가 실행한다. 그 뒤 로그의 `RESULT=OK`와 상태를 조회로 확인한다.
- 비밀번호는 조회하거나 출력하지 않는다. 서버의 DB와 Redis 비밀번호 파일은 사용자가 모두 지웠다(2026-12-30). 잊어버리면 그 계정만 새 비밀번호로 바꾼다.
- `develop` PR은 만들거나 관리하지 않는다. 사용자가 직접 한다.
- 서버 접속 이름은 `gabia-dev`다. Claude Code에서는 `C:\Windows\System32\OpenSSH\ssh.exe`를 전체 경로로 쓴다. 따옴표가 든 명령은 PowerShell에서 깨지므로 Bash에서 `bash -s`에 표준 입력으로 넘긴다.

## 사용자 답을 기다리는 것

| 항목 | 이유 |
|---|---|
| 분배안 확인과 A~E의 실제 담당자 | Task 수립에 필요하다. 정해지면 STATUS.md의 담당 칸(지금은 `미정`)에 개인 브랜치 이름을 적는다 |
| 라이브러리 15개 설치와 W1 시작 | 목록은 제시했다. 사용자가 요청할 때까지 시작하지 않는다(S01-01.f) |
| Docker 설치 | 승인받지 않았다. ENV-3을 구성할 때 설치하는 안을 권장했다 |

## 하지 않은 검증

- 2차 검증 지적을 반영한 최종 계획은 다시 독립 검증하지 않았다.
- `FEATURE_ANALYSIS.md`를 포함한 `dev_plan/`의 Mermaid 도식은 렌더링해 보지 않았다. 설계 ID, 링크, 표의 열 수는 스크립트로 확인했다.
- 설계서의 `검증 대기` 항목과 GATE-01~12는 모두 미수행이다.
- 로컬 PC에서 실제 비밀번호로 DB와 Redis에 로그인하는 것은 시험하지 않았다. W1에서 스키마를 적용하기 전에 DB 로그인을 확인한다.
- 비밀값 푸시 차단(Push protection)과 가비아 콘솔 방화벽 설정은 확인하지 못했다.
- README.md의 새 키 생성부터 첫 접속까지의 전체 과정과 macOS·Linux 명령은 시험하지 않았다.
- Codex가 `AGENTS.md`와 `CHANGES.md`를 읽고 따르는지, hook이 Linux와 git이 없는 환경에서 동작하는지는 시험하지 않았다.
- 사용률 hook의 기준 400,000은 이 PC의 `/context` 값이다. 다른 요금제나 모델에서 다르면 `context-usage.mjs`의 `WINDOW_CAP`을 맞춘다.
