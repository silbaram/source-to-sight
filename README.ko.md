# Source to Sight

[![License: MIT](https://img.shields.io/badge/License-MIT-4f46e5.svg)](LICENSE)
[![Live Demo](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-0d9488.svg)](https://silbaram.github.io/source-to-sight/?lang=ko)

**Source to Sight**는 소스 코드를 브라우저에서 바로 열어 볼 수 있는 **오프라인 시각적 설명서**로 바꾸는 Agent Skills 패키지입니다. 유틸리티·라이브러리·프레임워크·AI 에이전트·이벤트 시스템·웹 프로젝트에 **01 프로젝트 지도(`codebase-atlas`) → 02 기능별 처리 과정(`code-flow`) → 03 조건·규칙 그림(`visual-primer`)** 의 3단계 탐색 구조를 공통으로 적용합니다.

> **라이브 데모 바로 체험하기 (설치 없이 브라우저에서 열기):**
>
> [데모 허브 (KO/EN)](https://silbaram.github.io/source-to-sight/?lang=ko) · **실제 오픈소스 분석:** [Hono (KO)](https://silbaram.github.io/source-to-sight/visual-checks/examples/hono/ko/project.html) / [Hono (EN)](https://silbaram.github.io/source-to-sight/visual-checks/examples/hono/en/project.html) · [MCP Python SDK (KO)](https://silbaram.github.io/source-to-sight/visual-checks/examples/mcp-python-sdk/ko/project.html) / [MCP Python SDK (EN)](https://silbaram.github.io/source-to-sight/visual-checks/examples/mcp-python-sdk/en/project.html) · **자체 쇼케이스:** [01 프로젝트 지도](https://silbaram.github.io/source-to-sight/visual-checks/source-to-sight-maintainer/project.html) · [02 도형·연결선 데모 (KO)](https://silbaram.github.io/source-to-sight/visual-checks/operations-demo/operations.html) / [(EN)](https://silbaram.github.io/source-to-sight/visual-checks/operations-demo/en/operations.html) · [OAuth 그림 설명서](https://silbaram.github.io/source-to-sight/assets/oauth-visual-primer-example.html)

![Source to Sight 3단계 탐색 및 인터랙션 데모](assets/source-to-sight-demo.gif)

---

## 설치

처음 사용한다면 [단계별 퀵스타터](docs/quickstart.md)를 따라 도구 확인 → 설치 → 요청 복사 → 첫 HTML 열기까지 진행하세요. ([English guide](docs/quickstart.en.md))

- **설치 요구사항**: Git, Node.js **22.20.0 이상** (`npm`/`npx` 포함, [Skills CLI 요구사항](https://github.com/vercel-labs/skills/blob/main/package.json))
- **생성 요구사항**: Python **3.10 이상** (검증기가 포함되어 있어 별도 `pip` 설치나 가상환경 불필요)

```sh
npx skills add silbaram/source-to-sight --global --skill '*'
```

위 명령은 세 스킬(`codebase-atlas`, `code-flow`, `visual-primer`)을 전역 설치합니다. 필요한 스킬만 설치하려면 `--skill '*'`를 `--skill code-flow`처럼 지정하세요. 각 스킬은 참고자료·템플릿·벤더 파일·라이선스를 포함한 디렉터리 전체를 유지해야 합니다.

---

## 사용

분석하고 싶은 프로젝트 폴더를 코딩 에이전트에서 연 뒤 대화창에 입력합니다.

```text
$codebase-atlas 이 프로젝트의 목적·책임·대표 기능을 설명해줘.
$code-flow 이 프로젝트의 요청 생명주기를 설명해줘.
$code-flow --explain 이 동작의 재시도와 실패 규칙을 설명해줘.
$visual-primer OAuth를 설명해줘.
```

---

## 실제 오픈소스 분석 예시 (Live Demos)

Source to Sight 스킬로 유명 오픈소스 저장소의 실제 코드를 읽고 근거를 검증해 생성한 **한국어(KO) · 영어(EN)** 오프라인 문서 세트입니다.

| 대상 저장소 | 다룬 핵심 동작 (`01 → 02 → 03`) | 근거 검증 | 라이브 데모 |
| --- | --- | --- | --- |
| **Hono** (`honojs/hono`) | 요청 분배·양파 미들웨어 체인, SmartRouter 고속 라우팅·폴백, 컨텍스트 검증·응답 조립 | 39 / 39 통과 | [한국어](https://silbaram.github.io/source-to-sight/visual-checks/examples/hono/ko/project.html) · [English](https://silbaram.github.io/source-to-sight/visual-checks/examples/hono/en/project.html) |
| **MCP Python SDK v2** (`modelcontextprotocol/python-sdk`) | MCPServer 도구 등록·인자 검증·실행, 세션 초기화 핸드셰이크 게이트, stdio·HTTP·SSE 스트림 브리지 | 58 / 58 통과 | [한국어](https://silbaram.github.io/source-to-sight/visual-checks/examples/mcp-python-sdk/ko/project.html) · [English](https://silbaram.github.io/source-to-sight/visual-checks/examples/mcp-python-sdk/en/project.html) |

---

## 화면 미리보기

### 01 · 프로젝트 지도 (`codebase-atlas`)
첫 화면(**개요**)에 프로젝트 목적, 대칭형 **입력과 결과** 요약(`들어오는 것 → 이 프로젝트 → 만들어지는 것`), 그리고 각 기능의 **3줄 입출력 카드(`입력 → ↓ → 결과`)** 를 한눈에 정리합니다. 좌측 주제 메뉴(모바일은 상단 가로 탭)에서 개별 기능 요약, 프로젝트 구성, 기능 필터·비교, 패키지·폴더 구조, 분석 범위와 한계를 긴 스크롤 없이 전환하고, 상단 `[ 문서로 보기 | 관계도로 보기 ]` 스위치로 전체 관계도까지 바로 오갈 수 있습니다.

![01 프로젝트 지도 개요 화면](assets/preview-01-project-map.png)

### 02 · 기능별 처리 과정 (`code-flow`)
기능의 실제 처리 단계를 **표준 SVG 도형**(DB 원기둥, 메시지 큐 파이프, 외부 API 팔각형, 조건 분기 육각형, 파일·문서, 종료 캡슐 등)과 **곡선 연결선**으로 기본 표시합니다. 각 페이지 상단에는 **분석 신뢰도 요약**(확정·추정·불확실 개수, 미해소 질문, 경고, 오프라인 신고 내용 복사)을 제공하며 `partial`·`insufficient` 상태에서는 미해소 질문과 경고를 접지 않고 바로 드러냅니다. 노드를 선택하면 연결된 경로가 강조되며 방향성 물결 흐름이 살아나고, 우측 **플로팅 인스펙터 팝업**에서 상단 **신뢰도·근거 건수·위치 검증 묶음**, **검증된 원본 위치(`파일 경로 · 심볼명 · L줄범위`, 경로/심볼 복사)**, `입력 → 처리 → 결과`, 규칙, **잘못된 설명 신고 복사**를 바로 확인할 수 있습니다. 헤더를 드래그해 캔버스 안의 편한 위치로 옮길 수 있고, 상단 `연결선 숨기기` 버튼으로 화살표 없는 2열 처리 카드 보드로 전환하거나 `순서 따라가기`로 시나리오를 단계별 재생할 수 있습니다.

![02 동작과 협력 흐름도 및 인스펙터 화면](assets/preview-02-behavior-flow.png)

### 03 · 조건·결과 그림과 개념 설명 (`visual-primer`)
중요한 비즈니스 규칙과 판단 기준을 앰버(조건)→청록(결과) 카드와 맞춤형 인터랙션 그림으로 풀어냅니다. 개념 설명 역시 [OAuth 그림 설명서 라이브 예시](https://silbaram.github.io/source-to-sight/assets/oauth-visual-primer-example.html)처럼 주제에 맞는 큰 그림과 인터랙션으로 구성합니다.

![03 조건과 결과 규칙 그림 화면](assets/preview-03-rules-picture.png)

---

## 핵심 설계 원칙

- **완전 오프라인 단일 HTML**: 별도 서버나 외부 네트워크 요청 없이 브라우저에서 `.html` 파일을 바로 열어 탐색합니다. 다크/라이트 테마, 키보드 탐색, 현재 위치 링크 복사를 지원합니다.
- **소스 코드 본문 비노출 & 근거 검증**: 호스트 에이전트가 실제 코드를 읽고 설명과 근거를 작성하면, 생성 도구가 파일·심볼·줄 위치와 해시, 페이지 연결을 검증합니다. 펼친 상세와 HTML 내부 표시 데이터에도 원본 코드 본문·발췌·원시 구현 식을 넣지 않습니다.
- **재생성 원본 자동 보관 (`_internal/`)**: 지도 생성 시 재사용할 분석·근거·그림 구성 JSON은 HTML 폴더 아래 `_internal/<지도 파일명>/`에 자동 보관됩니다(기본 경로: `docs/atlas/<project-key>.html` 및 `docs/atlas/_internal/<project-key>/`). `_internal/`에는 소스 발췌가 들어갈 수 있으므로 공유·웹 게시에서는 제외하세요. 자세한 절차는 [퀵스타터](docs/quickstart.md#만든-파일-보관공유다시-생성하기)를 참고하세요.

---

## 저장소 구성

```text
skills/code-flow/       소스 기반 동작 설명과 공통 캔버스 렌더러
skills/visual-primer/   개념·소스 기반 규칙 설명과 맞춤형 그림 템플릿
skills/codebase-atlas/  프로젝트 지도와 대표 기능 연결
docs/                   제품 안내, 퀵스타터, 배포 파일 기준
assets/                 README 미리보기·GIF, GitHub Pages 데모 허브, OAuth 예시
visual-checks/          Hono·MCP SDK 한·영 예제(28개), 자체 스냅샷(11개), 도형 데모(KO/EN)
tests/                  개발용 회귀 테스트 (Python 93개 + 정적 검사 + Playwright 8개 스위트)
```

- [문서 목록](docs/README.md) · [배포 파일 기준](docs/distribution.md)
- [시각 검증 안내](visual-checks/README.md) · [프로젝트 지도 라이브 데모](https://silbaram.github.io/source-to-sight/visual-checks/source-to-sight-maintainer/project.html) · [도형·동작 라이브 데모](https://silbaram.github.io/source-to-sight/visual-checks/operations-demo/operations.html)

## 라이선스

이 프로젝트는 [MIT License](LICENSE)로 배포됩니다. 포함된 서드파티 번들(`fastjsonschema`, `dagre`, `Noto Sans KR`)의 라이선스와 고지는 `skills/code-flow/` 아래 각 `vendor/` 디렉터리에 함께 보존되어 있습니다.

[English](README.md) | 한국어
