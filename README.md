# EziDiary

EziDiary는 macOS와 Windows용 로컬 일기·메모 앱입니다. 날짜별 일기, 자유 메모, 마크다운 미리보기, 태그·카테고리 검색, 기분 기록, 테마, 앱 잠금, 한국어·영어·베트남어를 지원합니다.

## 5년 다이어리 《같은 날, 다섯 해》

5년 다이어리는 **같은 날짜의 기록을 5년 동안 한 페이지에 쌓아 비교할 수 있는 일기장**으로, 하루 분량이 짧아 기록 입문자도 부담 없이 쓰기 좋습니다.

앱 메뉴에서 **5년 다이어리**를 열고 월·일과 시작 연도를 고르세요. 연도별 칸에서 기존 일기를 바로 읽거나 같은 날짜에 새 일기를 작성할 수 있습니다.

- [4페이지 샘플 PDF](five-year-diary/five-year-diary-sample.pdf)
- [전체 A5 인쇄용 PDF](five-year-diary/five-year-diary.pdf)
- [인쇄용 HTML](five-year-diary/five-year-diary.html)

## 개발 실행

Node.js 24 LTS가 필요합니다. macOS에서 [Homebrew](https://brew.sh/)를 설치한 다음 아래 명령을 실행하세요.

```sh
brew install node@24
export PATH="$(brew --prefix node@24)/bin:$PATH"
npm ci
npm run dev
```

Windows에서는 [Node.js 24 LTS](https://nodejs.org/en/download)를 설치하고 PowerShell에서 `npm ci`, `npm run dev`를 실행하세요. 플랫폼용 SQLite 네이티브 바이너리를 내려받을 수 없는 환경에서는 macOS Xcode Command Line Tools 또는 Windows Visual Studio Build Tools의 C++ 워크로드와 Python이 필요할 수 있습니다.

## 패키징

| 명령 | 실행 환경 | 출력 |
| --- | --- | --- |
| `npm run build` | 대상 OS에서 실행 | macOS DMG·ZIP / Windows NSIS EXE |
| `npm run build:mac` | macOS | macOS DMG·ZIP |
| `npm run build:win` | Windows | Windows NSIS EXE |

Windows x64 ZIP은 전체 압축을 푼 다음 `EziDiary.exe`를 실행하세요. ZIP을 다시 만들려면 `npm run build:win -- zip --x64`를 실행하세요.

파일은 `release/`에 생성됩니다. 네이티브 SQLite 모듈이 포함되므로 배포 파일은 해당 운영체제와 CPU 아키텍처에서 빌드하세요. 이 프로젝트에는 배포용 코드 서명이나 macOS 공증 자격 증명이 포함되어 있지 않습니다.

## 기록과 앱 잠금

- **일기**에서 날짜를 선택하고 **저장**을 누릅니다. 날짜별로 한 개의 일기가 있으며, 제목은 선택 사항입니다.
- **메모**에서는 제목이 필요합니다. 태그는 쉼표로 구분합니다. 검색은 제목, 본문, 날짜, 태그, 카테고리, 기분을 대상으로 합니다.
- **설정**에서 테마와 UI 언어를 바꿀 수 있습니다. 비밀번호를 설정하면 다음 실행부터 시작 화면에서 잠금 해제가 필요합니다.
- SQLite 파일의 기본 위치는 macOS의 `~/Library/Application Support/EziDiary/ezidiary.sqlite3`, Windows의 `%APPDATA%\EziDiary\ezidiary.sqlite3`입니다. 앱 잠금은 앱 화면과 데이터 IPC에 대한 접근을 보호합니다. SQLite 파일 자체는 암호화되지 않습니다.
