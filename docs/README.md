# Source to Sight 문서 안내

처음 사용하는 분은 [한국어 퀵스타터](quickstart.md) 또는 [English quickstart](quickstart.en.md)부터 시작하세요. 설치 전에 결과물부터 보고 싶다면 [라이브 데모 허브 (KO/EN)](https://silbaram.github.io/source-to-sight/?lang=ko)에서 실제 생성된 Hono·MCP Python SDK·도형 데모를 바로 열어볼 수 있습니다.

---

## 3단계 문서 구조 한눈에 보기

Source to Sight는 코딩 에이전트가 실제 소스를 읽고 작성한 설명을 **오프라인 단일 HTML**로 검증·생성합니다.

| 단계 | 스킬 | 핵심 화면과 기능 |
| --- | --- | --- |
| **01 · 프로젝트 지도** | `codebase-atlas` | 프로젝트 목적, 대칭형 입력·결과 요약, 3줄 기능 카드(`입력 → ↓ → 결과`), 좌측 주제 메뉴, `[ 문서로 보기 \| 관계도로 보기 ]` 전환 |
| **02 · 기능별 처리 과정** | `code-flow` | 표준 SVG 도형(DB·API·큐·분기·파일·종료), 곡선 연결선 기본 표시(`연결선 숨기기`로 2열 카드 보드 전환), 선택·재생 물결 흐름, 드래그 인스펙터, 배속 재생·현재 위치 링크 복사 |
| **03 · 조건·결과 그림** | `visual-primer` | 핵심 비즈니스 규칙을 앰버(조건)→청록(결과) 카드와 맞춤형 인터랙션 그림으로 설명 (`$code-flow --explain` 또는 단독 개념 설명 `$visual-primer`) |

> **공통 원칙**: 모든 HTML은 외부 네트워크 요청 없이 오프라인으로 열리며, 펼친 상세·검색·숨김 데이터 어디에도 **원본 코드 본문·발췌·원시 구현 식을 넣지 않습니다.** 대신 페이지 상단의 **분석 신뢰도 요약**(확정·추정·불확실·미해소 질문·경고)과 인스펙터의 **신뢰도 묶음 + 검증된 파일 경로·심볼명·줄 범위 위치 라벨**, **오프라인 신고 내용 복사**를 제공합니다.

---

## 문서 목록

### 사용자 안내
| 문서 | 설명 |
| --- | --- |
| [한국어 퀵스타터](quickstart.md) / [English quickstart](quickstart.en.md) | 준비물 확인, 1줄 설치, 복사용 프롬프트, 보관·갱신·문제 해결 |
| [README (한국어)](../README.ko.md) / [README (English)](../README.md) | 제품 소개, 움직이는 GIF 데모, 라이브 예시, 저장소 구성 |
| [프로젝트 지도 사용 안내](project-maps.md) | 01→02→03 화면 탐색 동선, 미생성 상세 요청 복사, 원본 보관·재생성 |
| [배포 파일 기준](distribution.md) | 제품 스킬·라이브 데모·개발 QA·`_internal/` 비공개 원본의 구분 |
| [시각 검증 및 데모 안내](../visual-checks/README.md) | Hono·MCP Python SDK 한·영 예제, 자체 문서 스냅샷, 도형 데모와 QA 기준 |

### 스킬 계약 · 고급 참고 문서
| 문서 | 설명 |
| --- | --- |
| [codebase-atlas SKILL](../skills/codebase-atlas/SKILL.md) · [조립 안내](../skills/codebase-atlas/references/assembly.md) | 프로젝트 지도 작성 절차와 빌더 조립 명령 |
| [code-flow SKILL](../skills/code-flow/SKILL.md) · [조립 프로토콜](../skills/code-flow/references/assembly-protocol.md) | 동작 설명 입력·출력 계약 및 직접 생성 명령 |
| [렌더러 계약](../skills/code-flow/references/renderer-contract.md) | 스키마, 근거 검증, 도형·연결선, 오프라인 화면 동작 기준 |
| [visual-primer SKILL](../skills/visual-primer/SKILL.md) · [규칙 설명 생성](../skills/visual-primer/references/source-rules.md) | 개념 그림 및 소스 기반 규칙 페이지 연결 절차 |
| [맞춤형 그림 작성](../skills/visual-primer/references/authored-layout.md) | 버전 2 HTML/SVG·인터랙션 구성, 근거 연결과 검증 기준 |
