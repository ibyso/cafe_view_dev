# OWNERSHIP · 책임 범위

영역이 책임지는 코드와 공유 영역의 관리 기준을 정한다. 실제 담당자는 정해지면 [STATUS.md](../.claude/context/STATUS.md)에 적고 이 문서에는 적지 않는다.

## 담당자의 책임

- 맡은 영역의 구현, 시험, 고도화, 공개 함수와 API의 안정성을 책임진다.
- 내부 구조, 구현 방법, 세부 작업 순서는 담당자가 정한다.
- 다른 영역의 코드는 읽고 공개 함수로 부르되 직접 고치지 않는다. 필요한 변경은 그 영역 담당자에게 요청하거나 합의하고 고친다.

## 영역별 코드

폴더는 S01-03.f와 S06-06.b를 따른다. 백엔드 모듈은 `backend/app/modules/` 아래, 화면 폴더는 `frontend/apps/` 아래다. 테이블 분담은 S03 "협업 인계"에 있다.

| 영역 | 백엔드 | 화면(`user-web`의 `features`) |
|---|---|---|
| W1 | `app/core`, `app/api`, 진입점, `bootstrap.py`, `alembic`, 의존성 시험, seed 뼈대 | - |
| W2 | `auth`, `account`, `store` | `auth`, `store` |
| W3 | `job`, `retention`, `ops_privacy.py` | 이용 내역 |
| W4 | `file`, `history` | `files`, `history` |
| W5 | `app/ai`의 공통 구조. 기능별 AI 파일은 아래 "공유 영역"을 따름 | - |
| W6 | `sales`, `menu` | `sales` |
| W7-사진 | `photo` | `photo` |
| W7-리뷰 | `review` | `review` |
| W8 | `simulation` | `simulation` |
| W9 | `activity_note` | `activity` |
| W10 | `consulting` | `consulting` |
| W11 | `admin`, `permission` | `admin-web` 전체 |
| W12 공통 | - | 두 앱의 뼈대와 라우팅, `packages/shared` |
| X1 | `ops_check.py`, `deploy/`, `.github/` | - |
| X2 | 여러 영역에 걸친 시나리오 시험 | - |

**분배 권장안**: 백엔드 담당자가 같은 줄의 화면까지 맡는다. 한 사람이 기능을 끝까지 확인할 수 있고 영역 간 대기가 줄어든다. 화면을 따로 나누려면 [WBS.md](WBS.md)의 W12 구분을 쓴다. 어느 쪽이든 W12 공통은 한 사람이 맡는다.

## 공유 영역

여러 영역이 함께 쓰므로 관리 담당을 두고, 병합 전에 확인을 받는다. 이 표는 확인할 사람을, [CONTRACTS.md](CONTRACTS.md)의 "계약을 바꿀 때"는 절차를 정하며 둘 다 적용한다.

| 공유 영역 | 관리 | 고칠 때 |
|---|---|---|
| `app/core`, `app/api` | W1 | 관리 담당과 영향받는 영역 담당 1명이 확인 |
| `auth`, `permission`, `job`, `history`, `retention`, `app/ai` | 해당 영역 | 계약이 바뀌면 사용하는 영역 담당이 확인([CONTRACTS.md](CONTRACTS.md)의 "계약을 바꿀 때") |
| `app/ai`의 기능별 지시문, 입출력 스키마, 고유 검증, 모의 응답 | W5가 구조와 병합 관리 | W6(추천), W7-사진, W7-리뷰, W10이 자기 기능의 것을 작성하고 품질을 개선. W5가 확인. 프롬프트 버전 규칙은 S05-07.e |
| `bootstrap.py` | W1 | 각 영역은 자기 등록 줄만 추가 |
| Alembic 이력 | W1이 병합 순서 관리 | 각 영역이 자기 테이블의 이력을 작성하고 그 테이블을 쓰는 영역 담당이 확인. 규칙은 S03-05.h |
| `packages/shared` | W12 공통 | 문구와 이름표는 각 영역이 추가. 부품 구조는 관리 담당이 확인 |
| OpenAPI 파일, 생성 타입 | API를 바꾼 사람 | 손으로 고치지 않고 다시 생성. 충돌하면 최신 `develop`에서 재생성. API와 화면 담당이 각각 확인 |
| `pyproject.toml`, `uv.lock`, `package.json`과 잠금 파일 | W1, W12 공통 | 승인된 목록 밖의 라이브러리는 사용자 승인 후 추가 |
| 환경변수, `.env.example` | X1 | 변수를 쓰는 영역이 추가하고 이름만 적음(S02-03.h, S02-04.f) |
| CI, 배포 설정 | X1 | 관리 담당이 확인 |
| `STATUS.md` | 전체 | 자기 영역의 줄만 수정 |
| `CHANGES.md`, `MEMORY.md`, `dev_plan/` | 프로젝트 책임자 | 원문과 다른 결정은 책임자 승인 후 수정 |

## 충돌을 줄이는 방법

- 한 파일을 두 영역이 동시에 크게 고치지 않는다. 공유 파일은 작은 PR로 먼저 병합한다.
- 여러 영역에 같은 도구가 필요하면 각자 만들지 않고 관리 담당에게 알린다. 두 곳 이상에서 실제로 쓸 때 공용으로 옮긴다.
- 담당자가 없으면 프로젝트 책임자가 대신 확인한다. 이 확인은 사용자 승인이 필요한 변경의 승인을 대신하지 않는다.
