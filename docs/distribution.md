# 배포 파일 기준

이 저장소는 **실행 가능한 Agent Skills 패키지(제품 본체)**, **사용자 문서·라이브 데모**, **최소 자동 회귀 테스트**로 역할을 명확히 분리해 관리합니다.

---

## 1. 저장소 영역별 배포 경계

| 경로 | 구분 | `npx skills` 설치 포함 | 공개/웹 게시 | 설명 |
| --- | --- | :---: | :---: | --- |
| `skills/code-flow/` | **제품 본체** | O | O | 동작 설명 스킬, 공통 캔버스 렌더러, 스키마, 내장 검증기·폰트·Dagre 번들과 라이선스 |
| `skills/visual-primer/` | **제품 본체** | O | O | 개념·규칙 그림 설명 스킬과 버전 2 맞춤형 그림 템플릿 |
| `skills/codebase-atlas/` | **제품 본체** | O | O | 프로젝트 지도 생성 스킬과 페이지 연결 빌더 |
| `README.md`, `README.ko.md`, `LICENSE`, `docs/` | **제품 안내** | — | O | MIT 라이선스, 설치·퀵스타터, 탐색 안내, 배포 기준 |
| `assets/` | **데모 · 미디어** | — | O | GitHub Pages 데모 허브(`demo-index.html`), README 미리보기/GIF, OAuth 예시 |
| `visual-checks/` | **시각 검증 · 라이브 데모** | — | O (`_internal/` 제외) | Hono·MCP Python SDK 한·영 예제(28개), 자체 유지보수 스냅샷(11개), 도형 데모(KO/EN) |
| `.github/workflows/pages.yml` | **배포 자동화** | — | O | `main` 푸시 시 `assets/` + `visual-checks/`를 GitHub Pages로 자동 배포 (`_internal/` 자동 제거) |
| `tests/` | **개발 전용 QA** | X | O | Python 93개 + 정적 DOM 검사 + Playwright 8개 스위트 (런타임 의존성 없음) |
| `build/`, `**/_internal/` | **로컬 작업 · 비공개 원본** | X | **절대 제외** | 재생성용 분석 JSON·소스 발췌 보관. Git 제외 범위는 아래 기준 참조 |

---

## 2. 스킬 설치 시 반드시 유지해야 할 자원

각 `skills/<name>/` 디렉터리는 **통째로** 설치·복사해야 합니다.

- `skills/code-flow/templates/vendor/`: 오프라인 렌더링에 필요한 `NotoSansKR.woff2`, `dagre.min.js` 및 라이선스·고지 파일
- `skills/code-flow/scripts/vendor/`: 별도 `pip` 설치 없이 스키마를 검증하는 내장 `fastjsonschema` 및 라이선스 (실행 시에만 사용되며 생성 HTML에는 포함되지 않음)
- 루트 [LICENSE](../LICENSE)(MIT)와 위 `vendor/` 서드파티 라이선스는 함께 보존합니다.

---

## 3. 공개 HTML과 비공개 원본(`_internal/`)의 보안 기준

1. **공개 HTML · `render.json` · 스크린샷 (소스 비노출 원칙)**
   - 설명, 그림, 검증된 파일·심볼·줄 위치 라벨, 검증 상태만 포함합니다.
   - 펼친 상세, 검색 인덱스, 툴팁, 숨김 데이터, 화면 스크립트 어디에도 **대상 프로젝트의 소스 코드 본문·발췌·원시 구현 식을 넣지 않습니다.**
   - 파일·심볼·줄 위치 라벨(문맥 노드 제외, 검증 실패 시 심볼 비표시)과 기능상 필요한 경로·요청·오프라인 신고 복사 컨트롤은 허용합니다.
2. **비공개 원본 (`_internal/<지도 파일명>/`)**
   - 지도 빌더가 재생성용으로 자동 저장하는 분석·근거·원본 레이아웃 JSON은 **소스 발췌를 포함할 수 있습니다.**
   - 공유 묶음이나 정적 사이트(GitHub Pages 등) 게시 시 **`_internal/` 폴더 전체를 반드시 제외**하세요. (별도 `--internal-dir`를 썼다면 그 경로를 제외해야 하며, 밑줄 접두사만으로 접근이 차단되지 않습니다.)
   - 이 저장소의 `.gitignore`는 `build/`, `/docs/atlas/_internal/`, `/visual-checks/**/_internal/`을 제외합니다. [Pages 워크플로](../.github/workflows/pages.yml)는 게시 파일에서 `_internal/`을 별도로 제거합니다. Git 제외 규칙은 수동 ZIP에 적용되지 않습니다.
   - 다른 프로젝트에서 스킬을 쓸 때는 **대상 저장소**의 `.gitignore`에 비공개 출력 경로를 직접 추가하세요. 기본값이면 `/docs/atlas/_internal/`을, `--internal-dir`를 썼다면 해당 경로를 추가하세요. 공개 지도 HTML은 제외하지 마세요.

---

## 4. 과거 개발 산출물 정리 정책

- 평가용 대규모 fixture, 임시 UI 시안, 개발 계획서(`plans/`), 로컬 실험 결과(`build/`)는 제품 브랜치에 커밋하지 않고 별도 작업 공간에서 관리합니다.
- 템플릿을 수정할 때는 과거 생성 HTML이 아니라 **`skills/code-flow/templates/`** 와 **`skills/visual-primer/templates/`** 를 수정한 뒤 스냅샷을 재생성합니다.
- `.gitattributes`에는 외부 라이선스·벤더 파일 및 이를 포함한 `visual-checks/**/*.html`의 공백 검사 예외(`-whitespace`)만 유지합니다.
