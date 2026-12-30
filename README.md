# 카페뷰(cafe_view)

개인 카페 사장님·매니저가 올린 사진, 매출, 리뷰로 매장을 진단하는 웹 서비스입니다.

> **설계서를 보기 전에 [CHANGES.md](CHANGES.md)를 먼저 확인하세요.** 요구사항 정의서와 설계서는 승인 당시 그대로 보관하고, 이후 바뀐 결정은 `CHANGES.md`에만 적습니다. 내용이 다르면 `CHANGES.md`를 따릅니다.

## 문서 안내

| 문서 | 내용 |
|---|---|
| [CHANGES.md](CHANGES.md) | 원문과 달라진 결정 |
| [요구사항 정의서](<요구사항 정의서 최종본.md>) | 요구사항 원문. 수정하지 않음 |
| [system_design/](system_design/) | 설계서 7종 원문. 수정하지 않음 |
| [AGENTS.md](AGENTS.md) | Codex용 작업 지침 |
| [.claude/CLAUDE.md](.claude/CLAUDE.md) | Claude Code용 작업 지침 |

이 문서는 팀원이 개발 서버와 개발용 DB에 접속할 수 있게 준비하는 방법을 안내합니다. 백엔드 Python 환경은 [백엔드 Python 준비](#백엔드-python-준비)를 따릅니다. 프로젝트 실행 방법은 구현한 뒤 추가합니다.

## 공유하면 안 되는 정보

이 저장소는 누구나 볼 수 있는 공개 저장소입니다. 아래 정보는 저장소, 이슈, PR, AI 대화창에 올리지 않습니다.

- 비밀번호, 키 암호(passphrase), API 키, 토큰
- 개인키 파일. 이름에 `.pub`이 **없는** 파일이며 다른 팀원에게도 보내지 않습니다.
- 서버 IP와 계정. 이 문서에는 `<서버 IP>`, `<서버 계정>`으로 적었습니다.

## 시작하기 전에

서버 관리자에게 아래 세 가지를 비공개 채널로 받습니다.

| 항목 | 쓰는 곳 |
|---|---|
| 서버 IP | 3단계 |
| 서버 계정 | 3단계 |
| 서버 호스트 키 지문(`SHA256:...`) | 4단계 |

명령은 Windows PowerShell 기준입니다. macOS와 Linux는 [아래](#macos와-linux)를 참고합니다.

## 개발 서버 접속 설정

### 1. SSH 키 만들기

키는 사람마다 따로 만듭니다. `<별명>`은 누구의 키인지 알아볼 수 있는 이름으로 바꿉니다.

```powershell
New-Item -ItemType Directory -Force "$env:USERPROFILE\.ssh"
ssh-keygen -t ed25519 -f "$env:USERPROFILE\.ssh\gabia_dev" -C "<별명>"
```

- 키 암호를 물으면 직접 정해 입력합니다. 비워 두지 않습니다.
- `already exists`가 나오면 같은 이름의 키가 이미 있는 것입니다. `n`을 입력해 멈추고 기존 키를 쓸지 확인합니다.

### 2. 공개키 등록 요청하기

아래 명령으로 나온 한 줄을 서버 관리자에게 보냅니다.

```powershell
Get-Content "$env:USERPROFILE\.ssh\gabia_dev.pub"
```

서버 관리자는 받은 한 줄을 서버 계정의 `~/.ssh/authorized_keys` 끝에 추가합니다.

### 3. 접속 이름 설정하기

SSH 설정 파일을 엽니다. 파일이 없으면 새로 만듭니다.

```powershell
$config = "$env:USERPROFILE\.ssh\config"
if (-not (Test-Path $config)) { New-Item -ItemType File $config }
notepad $config
```

아래 내용을 추가하고 `<서버 IP>`와 `<서버 계정>`을 받은 값으로 바꿉니다.

```text
Host gabia-dev
    HostName <서버 IP>
    User <서버 계정>
    Port 22
    IdentityFile ~/.ssh/gabia_dev
    IdentitiesOnly yes
```

### 4. 처음 접속하기

공개키가 등록됐다는 답을 받은 뒤 접속합니다.

```powershell
ssh gabia-dev
```

1. 처음에는 서버의 지문을 보여 주고 계속할지 묻습니다. 관리자에게 받은 지문과 같을 때만 `yes`를 입력합니다.
2. 1단계에서 정한 키 암호를 입력합니다.
3. 접속되면 `exit`로 나옵니다.

### 5. 키 암호 입력 자동화하기

Windows의 `ssh-agent`에 키를 등록하면 접속할 때마다 암호를 입력하지 않아도 됩니다. 한 번만 하면 되고 재부팅해도 유지됩니다.

**관리자 권한** PowerShell에서 서비스를 켭니다.

```powershell
Set-Service ssh-agent -StartupType Automatic
Start-Service ssh-agent
```

**일반** PowerShell에서 키를 등록하고 키 암호를 입력합니다.

```powershell
& "$env:WINDIR\System32\OpenSSH\ssh-add.exe" "$env:USERPROFILE\.ssh\gabia_dev"
```

등록한 뒤에는 이 Windows 계정을 쓰는 사람이 암호 없이 서버에 접속할 수 있습니다. 자리를 비울 때는 화면을 잠급니다.

### 6. 확인하기

```powershell
& "$env:WINDIR\System32\OpenSSH\ssh.exe" -o BatchMode=yes gabia-dev "echo CONNECTED"
```

암호를 묻지 않고 `CONNECTED`가 나오면 설정이 끝난 것입니다.

## 개발용 DB 접속

개발용 PostgreSQL 18은 개발 서버에 있고 서버 내부에서만 접속을 받습니다. 그래서 SSH 터널을 먼저 연결하고 자기 PC의 `localhost`로 접속합니다. 위의 "개발 서버 접속 설정"을 6단계까지 마친 뒤 진행합니다.

### 1. 계정 받기

서버 관리자에게 자기 계정 번호와 DB 비밀번호를 1:1 비공개 채널로 받습니다. 계정마다 자기 데이터베이스에만 접속할 수 있습니다.

| 항목 | 값 |
|---|---|
| 계정 | `cafe_dev_<번호>` |
| 데이터베이스 | `cafe_dev_<번호>_virtual` |

비밀번호는 자기 PC의 `.env`나 비밀번호 관리 도구에만 저장합니다. 잊어버리면 관리자에게 새 비밀번호를 요청합니다.

### 2. 터널 연결하기

```powershell
& "$env:WINDIR\System32\OpenSSH\ssh.exe" -N -o ExitOnForwardFailure=yes -L 127.0.0.1:15432:127.0.0.1:5432 gabia-dev
```

연결되면 아무 메시지 없이 멈춘 것처럼 보입니다. DB를 쓰는 동안 이 창을 열어 두고, 끝나면 `Ctrl+C`로 닫습니다. macOS와 Linux에서는 앞의 경로 대신 `ssh`를 씁니다.

### 3. DB에 접속하기

DB 도구에는 아래 값을 넣습니다.

| 항목 | 값 |
|---|---|
| Host | `127.0.0.1` |
| Port | `15432` |
| Database | `cafe_dev_<번호>_virtual` |
| User | `cafe_dev_<번호>` |

`psql`이 설치돼 있으면 다른 창에서 아래 명령을 실행하고 비밀번호를 입력합니다.

```powershell
psql -h 127.0.0.1 -p 15432 -U cafe_dev_<번호> -d cafe_dev_<번호>_virtual
```

개발용 DB에는 **가상 데이터만** 넣습니다. 실제 매출, 리뷰, 개인정보는 넣지 않습니다.

## 개발용 Redis 접속

개발용 Redis 8.2도 개발 서버에 있고 서버 내부에서만 접속을 받습니다. 로그인 세션에만 쓰며, 개발자마다 따로 실행되는 자기 Redis를 씁니다.

서버 관리자에게 Redis 비밀번호를 1:1 비공개 채널로 받습니다. DB 비밀번호와 다릅니다. 계정은 `cafe_dev_<번호>`, 서버 쪽 포트는 `638<번호>`입니다(1번은 `6381`).

DB와 Redis 터널은 한 번에 연결할 수 있습니다. 이미 DB 터널을 열어 두었다면 닫고 아래 명령을 씁니다.

```powershell
& "$env:WINDIR\System32\OpenSSH\ssh.exe" -N -o ExitOnForwardFailure=yes -L 127.0.0.1:15432:127.0.0.1:5432 -L 127.0.0.1:16379:127.0.0.1:638<번호> gabia-dev
```

접속 주소는 자기 PC의 `.env`에만 저장합니다.

```text
REDIS_URL=redis://cafe_dev_<번호>:<비밀번호>@127.0.0.1:16379/0
```

디스크에 저장하지 않으므로 Redis가 재시작되면 다시 로그인해야 합니다.

## 백엔드 Python 준비

백엔드는 Python 3.14를 쓰고 [uv](https://docs.astral.sh/uv/)로 관리합니다. `uv`를 설치한 뒤 저장소 폴더에서 실행합니다.

```powershell
cd backend
uv sync --locked
uv run python --version
```

`Python 3.14.x`가 나오면 준비가 끝난 것입니다. PC에 3.14가 없으면 `uv`가 내려받습니다. 가상환경은 `backend/.venv`에 만들어지며 커밋하지 않습니다.

## 브랜치와 협업 방법

| 브랜치 | 용도 | 반영 방법 |
|---|---|---|
| `master` | 배포 | 통합 테스트를 통과한 `develop`에서 PR |
| `develop` | 개발 통합, 통합 테스트 | 개인 브랜치에서 PR |
| 개인 브랜치 | 각자 작업 | 자기 브랜치에 커밋하고 푸시 |

처음 한 번, `develop`에서 자기 이름의 브랜치를 만듭니다.

```powershell
git clone https://github.com/ibyso/cafe_view_dev.git
cd cafe_view_dev
git switch -c <별명> origin/develop --no-track
git push -u origin <별명>
```

작업을 시작할 때와 PR을 만들기 전에는 `develop`의 최신 내용을 받습니다.

```powershell
git fetch origin
git merge origin/develop
```

- AI 도구가 쓰는 개인 기록은 `.claude/context/<별명>/`에 둡니다. 폴더 이름을 브랜치 이름과 똑같이 해야 자동으로 읽힙니다. 폴더가 없으면 AI 도구에 "개인 기록 폴더를 만들어줘"라고 요청합니다.
- 작업이 끝나면 자기 브랜치를 푸시하고 GitHub에서 `develop`으로 PR을 만듭니다.
- 개인 브랜치를 계속 쓰므로 PR은 **Create a merge commit**으로 병합합니다. Squash나 Rebase로 병합하면 다음 PR에서 같은 변경이 다시 충돌할 수 있습니다.
- `master`와 `develop`에는 직접 푸시할 수 없습니다.

## AI 코딩 도구로 접속할 때

- 5단계까지 마치면 AI 도구가 키 암호를 몰라도 서버에 접속할 수 있습니다. AI가 암호를 물어도 알려 주지 않습니다.
- Git for Windows에도 `ssh`가 들어 있어 AI 도구가 그쪽을 실행할 수 있습니다. 그러면 Windows `ssh-agent`를 쓰지 못해 접속에 실패할 수 있으므로, 6단계처럼 전체 경로로 실행하게 합니다.
- 개발 서버는 함께 쓰는 환경입니다. 설치, 삭제, 설정 변경은 AI가 실행하기 전에 직접 확인합니다.
- Claude Code는 이 저장소에서 [.claude/CLAUDE.md](.claude/CLAUDE.md)의 작업 규칙을 자동으로 읽습니다. 함께 등록된 hook을 쓰려면 Node.js가 필요합니다.
- Codex는 [AGENTS.md](AGENTS.md)를 자동으로 읽습니다.

## 접속이 안 될 때

| 메시지 | 확인할 것 |
|---|---|
| `Connection timed out` | 서버 IP가 맞는지, 서버가 켜져 있는지, 방화벽이 내 IP를 허용하는지 |
| `Permission denied` | 공개키가 등록됐는지, 서버 계정이 맞는지. 6단계에서만 나오면 5단계의 키 등록 |
| `Host key verification failed` | 4단계를 먼저 했는지. 이미 접속했던 서버라면 임의로 넘어가지 말고 관리자에게 확인 |
| `Could not resolve hostname gabia-dev` | `config` 파일의 위치와 `Host` 이름. 파일 이름이 `config.txt`가 아닌지 |
| `Could not open a connection to your authentication agent` | `ssh-agent` 서비스가 켜져 있는지, 5단계 명령을 전체 경로로 실행했는지 |
| DB 접속 시 `Connection refused` | 터널 창이 열려 있는지, 포트를 `15432`로 넣었는지 |
| 터널 연결 시 `Address already in use` 또는 `cannot listen to port` | 이미 열어 둔 터널이 있는지. 다른 프로그램이 쓰는 포트라면 `15432`를 다른 번호로 변경 |
| DB 접속 시 `password authentication failed` | 계정 번호와 비밀번호가 맞는지 |
| DB 접속 시 `permission denied for database` | 자기 번호의 데이터베이스인지 |

키 등록을 해제하려면 아래 명령을 실행합니다. 키 파일은 지워지지 않습니다.

```powershell
& "$env:WINDIR\System32\OpenSSH\ssh-add.exe" -d "$env:USERPROFILE\.ssh\gabia_dev"
```

PC나 개인키를 잃어버리면 바로 서버 관리자에게 알려 `authorized_keys`에서 해당 공개키를 지웁니다.

## macOS와 Linux

순서는 같고 명령만 다릅니다.

| 단계 | 명령 |
|---|---|
| 1. 키 만들기 | `mkdir -p ~/.ssh && chmod 700 ~/.ssh && ssh-keygen -t ed25519 -f ~/.ssh/gabia_dev -C "<별명>"` |
| 2. 공개키 보기 | `cat ~/.ssh/gabia_dev.pub` |
| 3. 접속 이름 설정 | `~/.ssh/config`에 같은 내용을 추가한 뒤 `chmod 600 ~/.ssh/config` |
| 5. 키 등록(macOS) | `ssh-add --apple-use-keychain ~/.ssh/gabia_dev` |
| 5. 키 등록(Linux) | `eval "$(ssh-agent -s)" && ssh-add ~/.ssh/gabia_dev` (터미널을 새로 열면 다시 등록) |
| 6. 확인 | `ssh -o BatchMode=yes gabia-dev "echo CONNECTED"` |

macOS에서 재부팅한 뒤에도 유지하려면 `config`의 `Host gabia-dev` 아래에 `AddKeysToAgent yes`와 `UseKeychain yes`를 추가합니다.
