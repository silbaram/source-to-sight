# Source to Sight

[![License: MIT](https://img.shields.io/badge/License-MIT-4f46e5.svg)](LICENSE)
[![Live Demo](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-0d9488.svg)](https://silbaram.github.io/source-to-sight/?lang=en)

**Source to Sight** is an Agent Skills package that turns source code into **offline, interactive visual explanations** you can open directly in any browser. It applies one consistent 3-stage reading journey—**01 Project Map (`codebase-atlas`) → 02 Behavior & Collaboration (`code-flow`) → 03 Rules & Rationale (`visual-primer`)**—across utilities, libraries, frameworks, AI agents, event systems, and web apps.

> **Try Live Interactive Demos (no install required):**
>
> [Demo Hub (EN/KO)](https://silbaram.github.io/source-to-sight/?lang=en) · **Real-World Open-Source Maps:** [Hono (EN)](https://silbaram.github.io/source-to-sight/visual-checks/examples/hono/en/project.html) / [Hono (KO)](https://silbaram.github.io/source-to-sight/visual-checks/examples/hono/ko/project.html) · [MCP Python SDK (EN)](https://silbaram.github.io/source-to-sight/visual-checks/examples/mcp-python-sdk/en/project.html) / [MCP Python SDK (KO)](https://silbaram.github.io/source-to-sight/visual-checks/examples/mcp-python-sdk/ko/project.html) · **Core Showcases:** [02 Shapes & Connections Demo (EN)](https://silbaram.github.io/source-to-sight/visual-checks/operations-demo/en/operations.html) · [01 Maintainer Map (KO)](https://silbaram.github.io/source-to-sight/visual-checks/source-to-sight-maintainer/project.html) · [OAuth Visual Primer (KO)](https://silbaram.github.io/source-to-sight/assets/oauth-visual-primer-example.html)

![Source to Sight 3-stage interactive walkthrough demo](assets/source-to-sight-demo-en.gif)

---

## Install

New here? Follow the [step-by-step quickstart](docs/quickstart.en.md) for tool checks, installation, copyable agent prompts, opening your first HTML, and troubleshooting. ([한국어 안내](docs/quickstart.md))

- **Install requirements**: Git and Node.js **22.20.0+** with `npm`/`npx` ([Skills CLI requirements](https://github.com/vercel-labs/skills/blob/main/package.json))
- **Generation requirements**: Python **3.10+** (the validator is vendored, so no extra `pip` packages or virtual environment are needed)

```sh
npx skills add silbaram/source-to-sight --global --skill '*'
```

This installs all three skills (`codebase-atlas`, `code-flow`, `visual-primer`) globally across projects. To install a single skill, replace `--skill '*'` with e.g. `--skill code-flow`. Each skill directory must be kept intact with its references, templates, vendored assets, and licenses.

---

## Use

Open the target project folder in your coding agent and prompt in chat:

```text
$codebase-atlas Explain this project's purpose, responsibilities and representative capabilities.
$code-flow Explain how this project's request lifecycle works.
$code-flow --explain Explain the retry and failure rules for this operation.
$visual-primer Explain OAuth.
```

---

## Real-World Open-Source Examples (Live Demos)

Source-verified offline HTML bundles generated from real open-source repositories in both **English (`en`)** and **Korean (`ko`)**:

| Target Repository | Traced Capabilities (`01 → 02 → 03`) | Verified Evidence | Live Demo |
| --- | --- | --- | --- |
| **Hono** (`honojs/hono`) | Request dispatch & onion middleware chain, SmartRouter selection & fallback, context validation & response building | 39 / 39 passed | [English](https://silbaram.github.io/source-to-sight/visual-checks/examples/hono/en/project.html) · [한국어](https://silbaram.github.io/source-to-sight/visual-checks/examples/hono/ko/project.html) |
| **MCP Python SDK v2** (`modelcontextprotocol/python-sdk`) | MCPServer tool registration & execution, session initialization handshake gate, stdio / Streamable HTTP / SSE stream bridges | 58 / 58 passed | [English](https://silbaram.github.io/source-to-sight/visual-checks/examples/mcp-python-sdk/en/project.html) · [한국어](https://silbaram.github.io/source-to-sight/visual-checks/examples/mcp-python-sdk/ko/project.html) |

---

## Visual Walkthrough

### 01 · Project Map (`codebase-atlas`)
Opens on a focused **Overview** screen showing the project's purpose, a symmetric **Inputs & Outputs** bridge, and **3-line capability I/O cards (`IN → ↓ → OUT`)**. Switch cleanly between dedicated single-topic screens—individual capability summaries, project composition, capability comparison, packages/folders, and scope limits—using the sidebar menu (top horizontal tabs on mobile), and flip between `[ Document | Diagram ]` at any time.

![01 Project map overview screen](assets/preview-01-project-map-en.png)

### 02 · Behavior & Collaboration (`code-flow`)
Displays each capability's real processing steps with **standard SVG diagram shapes** (database cylinders, message queue pipes, external API octagons, decision hexagons, folded documents, stop capsules) and **curved Bezier connections** on by default. Each page opens with a top **Analysis trust summary** (confirmed/inferred/uncertain counts, unresolved questions, warnings, and offline issue-report copy) that stays uncollapsed on `partial`/`insufficient` pages. Selecting a node illuminates its connected edges with subtle directional wave motion and opens a **draggable floating inspector panel** with a top **trust & evidence bundle**, immediate **source location bar (`file · symbol · Lstart–Lend`, path & symbol copy)**, `Input → Process → Output` cards, rules, and an offline issue-report composer. Toggle `Hide links` for an arrow-free 2-column card board, or step through scenarios with `Walkthrough`.

![02 Behavior flow canvas and floating inspector](assets/preview-02-behavior-flow-en.png)

### 03 · Rules & Concept Pictures (`visual-primer`)
Explains key business conditions and outcomes with amber→teal rule cards and topic-specific interactive visuals. Concept primers—illustrated by the [OAuth visual primer live example](https://silbaram.github.io/source-to-sight/assets/oauth-visual-primer-example.html)—use tailored diagrams and interactions rather than forcing one fixed layout.

![03 Interactive rules and rationale diagram](assets/preview-03-rules-picture-en.png)

---

## Core Design Principles

- **Fully offline HTML**: Opens directly in a browser with no server or external network requests. Includes dark/light themes, keyboard navigation, and shareable deep-link copying.
- **No source-body leakage & verified evidence**: The host agent reads the source and authors claims with evidence; the bundled builders verify file/symbol/line locations, hashes, and cross-page links while keeping raw source bodies, excerpts, and implementation expressions out of the UI and embedded display data.
- **Retained regeneration inputs (`_internal/`)**: Atlas builds save reusable analysis, evidence, and layout JSON under `_internal/<map-name>/` next to the HTML (default: `docs/atlas/<project-key>.html` and `docs/atlas/_internal/<project-key>/`). Because `_internal/` may contain source excerpts, exclude it from shared bundles and static hosting. See the [quickstart retention guide](docs/quickstart.en.md#keep-share-and-regenerate-your-files).

---

## Repository Layout

```text
skills/code-flow/       Source-backed behavior walkthroughs and shared canvas renderer
skills/visual-primer/   Concept and source-backed rules explanations
skills/codebase-atlas/  Project maps and links to representative capabilities
docs/                   Product guidance, quickstarts, and distribution policy
assets/                 README previews/GIFs, GitHub Pages demo hub, and OAuth example
visual-checks/          Hono & MCP SDK examples (EN/KO), maintainer map, and shape demos
tests/                  Dev-only QA suite (93 Python tests, static checks, 8 Playwright suites)
```

- [Documentation index](docs/README.md) · [Distribution file policy](docs/distribution.md)
- [Visual checks guide](visual-checks/README.md) · [Maintainer map (live, KO)](https://silbaram.github.io/source-to-sight/visual-checks/source-to-sight-maintainer/project.html) · [Operations shape demo (live, EN)](https://silbaram.github.io/source-to-sight/visual-checks/operations-demo/en/operations.html)

## License

Released under the [MIT License](LICENSE). Bundled third-party assets (`fastjsonschema`, `dagre`, `Noto Sans KR`) retain their respective licenses and notices under `skills/code-flow/**/vendor/`.

English | [한국어](README.ko.md)
