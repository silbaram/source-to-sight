# 처음 사용하는 사람을 위한 퀵스타터

한국어 | [English](quickstart.en.md)

이 안내를 따라 하면 **내 프로젝트를 설명하는 오프라인 HTML 문서**를 만들고 브라우저에서 바로 열 수 있습니다. **01 프로젝트 지도 → 02 기능별 처리 과정 → 03 조건·규칙 그림** 순서로, 필요한 단계까지만 선택해 생성합니다.

> **입력 위치 구분**
> - **터미널 (PowerShell / Bash)**: 도구 확인, `npx skills ...` 설치
> - **코딩 에이전트 대화창**: `$codebase-atlas`, `$code-flow`, `$visual-primer` 요청 입력
> - **웹 브라우저**: 생성된 `.html` 파일 열기 (별도 서버 불필요)

---

## 1. 준비물 확인 (터미널)

| 도구 | 최소 버전 | 비고 |
| --- | --- | --- |
| 코딩 에이전트 | — | 로컬 폴더 읽기·명령 실행·Agent Skills 지원 ([지원 목록](https://github.com/vercel-labs/skills#supported-agents)) |
| [Git](https://git-scm.com/install/) | 최신 | 스킬 설치용 |
| [Node.js](https://nodejs.org/en/download) | **22.20.0+** | `npm`/`npx` 포함 ([CLI 요구사항](https://github.com/vercel-labs/skills/blob/main/package.json)) |
| [Python](https://www.python.org/downloads/) | **3.10+** | 별도 `pip` 설치·가상환경 불필요 |

```sh
git --version && node --version && npx --version
python3 --version   # Windows PowerShell은 python --version 또는 py --version
```

- **Source to Sight 저장소를 직접 clone할 필요는 없습니다.** 설명할 내 프로젝트 폴더만 로컬에 있으면 됩니다.

---

## 2. 스킬 설치 (터미널)

```sh
npx skills add silbaram/source-to-sight --global --skill '*'
```

- 안내 화면이 나오면 **실제로 사용하는 에이전트**를 선택합니다.
- 설치 확인: `npx skills ls -g` → `code-flow`, `codebase-atlas`, `visual-primer` 3개가 보이면 완료입니다.
- Windows `npx.ps1` 차단 시 `npx.cmd`, 심볼릭 링크 오류 시 `--copy`를 붙여 실행하세요.

---

## 3. 첫 프로젝트 지도 만들기 (에이전트 대화창)

1. 코딩 에이전트에서 **설명할 대상 프로젝트 폴더**를 열고 **새 대화**를 시작합니다.
2. 아래 요청을 복사해 보냅니다.

```text
$codebase-atlas 현재 프로젝트를 처음 보는 사람이 이해할 수 있도록 한국어 프로젝트 지도를 만들어줘.
목적, 주요 책임, 실제 패키지·폴더 구조, 구성 요소 관계와 대표 기능을 소스에 근거해 설명해줘.
우선 지도만 만들고 상세 기능 페이지는 아직 생성하지 마. 확인 범위와 한계를 구분해줘.

HTML은 build/source-to-sight/project.html에,
내부 작성 데이터는 build/source-to-sight/_internal/project/에 보관해줘.
소스 코드와 설정은 수정하지 말고 완료되면 파일 경로를 알려줘.
```

> 출력 경로를 지정하지 않으면 기본값은 `docs/atlas/<project-key>.html` 및 `docs/atlas/_internal/<project-key>/`입니다.

3. 완료되면 `build/source-to-sight/project.html`을 **로컬 브라우저**에서 엽니다. *(GitHub 웹 미리보기는 원시 HTML 코드만 표시하므로 로컬 브라우저로 열어야 합니다.)*

<details>
<summary>생성 전 설치 상태를 먼저 점검하고 싶다면 (<code>doctor</code> 확인 요청)</summary>

```text
Source to Sight 실행 준비만 먼저 확인해줘 (아직 HTML 생성 X).
1. 현재 프로젝트 루트 경로
2. code-flow, codebase-atlas, visual-primer 설치 경로와 사용 가능 여부
3. Python 3.10+ 실행 명령과 버전
4. author.py doctor, atlas.py doctor, rules.py doctor 실행 결과
소스나 설정은 수정하지 마.
```

</details>

---

## 4. 선택: 특정 기능의 동작 흐름 추가 (`02`)

지도에서 보고 싶은 기능을 열어 **상세 생성 요청 복사** 버튼(또는 **기능 필터·비교** 목록의 버튼)을 누른 뒤, 에이전트 대화창에 붙여넣고 아래 문장을 덧붙여 보냅니다.

```text
복사한 요청의 대상·범위·출력 경로를 유지해 이 기능의 동작 설명을 만들어줘.
내부 데이터는 기존 build/source-to-sight/_internal/project/에 보관하고 다른 기능 데이터는 유지해줘.
build/source-to-sight/project.html도 함께 다시 생성해 지도 ↔ 상세 링크를 연결해줘.
```

완료 후 브라우저에서 `project.html`을 새로고침하면 해당 기능의 상세 흐름도(표준 도형·연결선·드래그 인스펙터)로 바로 이동하고 돌아올 수 있습니다.

---

## 5. 선택: 핵심 규칙·이유 그림 추가 (`03`)

연결한 기능의 중요한 조건·예외·이유를 그림으로 풀고 싶을 때 같은 대화창에 보냅니다.

```text
$code-flow --explain 방금 연결한 기능의 조건·결과·이유·예외를 한국어 visual-primer 그림 설명으로 만들어줘.
실제 소스를 다시 확인하고, 기존 대상·범위와 build/source-to-sight/_internal/project/를 유지해줘.
지도·동작·규칙 페이지가 서로 이동되도록 함께 갱신하고 HTML 경로를 알려줘.
```

---

## 지도 없이 바로 쓰기 / 영어로 만들기

- **한 기능만 바로 설명 (`$code-flow`)**
  ```text
  $code-flow <대상 함수명 또는 파일 경로>의 입력, 처리 과정, 결과와 오류 처리를 한국어 HTML로 설명해줘.
  build/source-to-sight/에 저장하고 내부 데이터는 _internal/ 아래에 보관해줘.
  ```
- **일반 개념 그림 (`$visual-primer`)** — [OAuth 2.0 + PKCE 라이브 예시](https://silbaram.github.io/source-to-sight/assets/oauth-visual-primer-example.html?lang=ko)
  ```text
  $visual-primer OAuth가 무엇인지 처음 배우는 사람에게 그림 중심의 한국어 HTML로 설명해줘.
  build/source-to-sight/oauth.html에 저장해줘.
  ```
- **영어 출력**: 영어로 요청하며 파일 경로를 분리합니다(예: `project.en.html`, `_internal/project.en/`). 영문 가이드는 [English quickstart](quickstart.en.md)를 참고하세요.

---

## 만든 파일 보관·공유·다시 생성하기

| 경로 | 용도 | 공유 여부 |
| --- | --- | --- |
| `build/source-to-sight/*.html` (및 `details/`) | 브라우저에서 보는 오프라인 설명서 | **공유 가능** (폴더 구조 유지) |
| `build/source-to-sight/_internal/<이름>/` | 분석·근거·원본 레이아웃 JSON (재생성용) | **공유·웹 게시 제외** (소스 발췌 포함 가능) |

- **UI만 다시 렌더링 (기존 분석 재사용)**
  ```text
  build/source-to-sight/_internal/project/의 원본 JSON과 pages.json으로 기존 지도와 연결된 HTML만 다시 렌더링해줘.
  근거 검사는 유지하고 변경된 부분만 재검토해줘.
  ```
- **최신 소스 기준으로 갱신**
  ```text
  build/source-to-sight/_internal/project/의 원본 JSON을 기준으로 최신 소스를 다시 확인해
  기존 project.html과 이미 연결된 페이지만 갱신해줘. 미생성 기능은 추가하지 마.
  ```
- **스킬 업데이트**: 2단계 설치 명령(`npx skills add ...`)을 다시 실행하고 새 대화에서 사용합니다.

---

## 자주 막히는 부분

| 증상 | 해결 방법 |
| --- | --- |
| `node` 버전 오류 (`EBADENGINE`) | Node.js를 **22.20.0+** LTS로 업데이트 후 터미널·에이전트 재시작 |
| Windows `npx.ps1` 실행 차단 | `npx.cmd skills add silbaram/source-to-sight --global --skill '*'` 사용 |
| 심볼릭 링크 생성 오류 | 끝에 `--copy` 추가 (`npx skills add ... --copy`) |
| 설치했는데 스킬이 안 보임 | `npx skills ls -g` 확인 후 대상 프로젝트에서 **새 대화** 시작 (`$` 미지원 호스트는 스킬 선택 메뉴 사용) |
| `jsonschema` 설치 요구 / 구버전 동작 | 구버전 사본이 로드된 상태 → 2단계 재설치 후 `doctor`로 실제 경로 확인 |
| HTML이 안 보이거나 생성 실패 | 에이전트에 오류 전문, Python 경로·버전, 3개 `doctor` 결과를 요청 (결과는 스킬 폴더가 아닌 대상 프로젝트 폴더에 저장됨) |
| 다른 프로젝트/언어 덮어쓰기 오류 | 기존 파일을 지우지 말고 새 출력 경로 지정 |

<details>
<summary>예전 JSON 재생성 시 <code>/snapshot/generatedAt</code> 검증 오류가 날 때 (0.7.0+)</summary>

0.7.0부터 `snapshot.generatedAt`은 엄격한 RFC 3339 형식(예: `2026-09-07T12:00:00+09:00` 또는 `2026-09-07T03:00:00Z`)과 끝 개행 제거를 요구합니다. 에이전트에 오류 메시지와 내부 JSON 경로를 주고 형식 교정을 요청하세요.

</details>

---

## 더 자세히 보기

- [프로젝트 지도 안내](project-maps.md) · [배포 파일 기준](distribution.md) · [스킬 조립 프로토콜](../skills/code-flow/references/assembly-protocol.md)
- 소스 근거 확인은 자동 실행 테스트를 대신하지 않습니다. 결과의 **분석 범위와 한계**를 함께 확인하세요.
