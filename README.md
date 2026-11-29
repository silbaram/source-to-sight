# Source to Sight

Source to Sight is an Agent Skills package that turns source code into offline visual explanations. It supports project maps (`codebase-atlas`), behavior walkthroughs (`code-flow`), and rules explanations (`visual-primer`) for utilities, libraries, frameworks, AI agents, event systems, and web projects.

## Install

New here? Follow the [step-by-step quickstart](docs/quickstart.en.md) for tool checks, installation, copyable agent requests, opening your first HTML, and troubleshooting. [한국어 안내](docs/quickstart.md) is also available.

Installation needs Git and Node.js 22.20.0+ with npm/npx, following the current [Skills CLI requirement](https://github.com/vercel-labs/skills/blob/main/package.json).

```text
npx skills add silbaram/source-to-sight --global --skill '*'
```

This installs all skills for use across projects. To install only the skills your host needs, replace `--skill '*'` with specific names such as `--skill code-flow`. Each skill directory must be copied or installed as a complete directory, including its references, templates, vendored assets, and licenses.

Source-backed generation requires Python 3.10+; the validator is included, so no additional Python packages or virtual environment are needed.

## Use

```text
$code-flow Explain how this project's request lifecycle works.
$code-flow --explain Explain the retry and failure rules for this operation.
$codebase-atlas Explain this project's purpose, responsibilities and representative capabilities.
$visual-primer Explain OAuth.
```

Explore **project map → capability/behavior → a picture-first explanation of the important business rules**. The last page uses topic-specific diagrams and meaningful interactions, with the teaching approach illustrated by the [OAuth example](assets/oauth-visual-primer-example.html), rather than requiring another fixed flowchart or rule-card layout.

Project maps open on a focused **Overview** screen with the project's purpose, representative inputs/outputs, and clickable capability summary cards. The sidebar topic menu (horizontal tabs on narrow screens) switches cleanly between dedicated single-topic screens—each individual capability (with its request/result header, collaborating responsibility boxes, labeled transfers and any scope-matched illustrative example), **Project composition** (applications, packages, execution environments, storage and external connections), **Capability catalog**, **Packages and folders**, and **Analysis scope & limits**—avoiding one long mixed scroll. A payment feature might contain controller, service and database responsibilities inside its screen; each preview reuses the exact checked behavior graph, preserving alternate/error paths and parallel boundaries. A processing box opens its matching node explanation and rule pictures; return links restore that capability's screen. Add reviewed composition references to retained inputs and rebuild to use this view; old area-based inputs remain readable.

The host agent reads the target source, records evidence and authors the visual lesson. The builders check evidence locations, identity and links, and package offline HTML that opens directly in a browser. Maps and walkthroughs use the maintained canvas; business-rule lessons use authored visuals inside the shared navigation/evidence shell. No server is required. Request the details you need; clicking an ungenerated item copies a request rather than running analysis in the browser.

Every page presents explanations, diagrams, evidence locations and verification status. Source excerpts and raw implementation expressions stay out of the UI and embedded display data, including expanded details. File and line locations identify the relevant implementation; functional command-copy controls remain available.

Atlas builds automatically retain reusable analysis, evidence and picture-layout JSON below the HTML directory in `_internal/<map filename without extension>/`. Without an output-location request, use `docs/atlas/<project-key>.html` and `docs/atlas/_internal/<project-key>/`. These JSON files are regeneration inputs and may contain source excerpts: exclude them from sharing and web publishing. See the [quickstart's retention and refresh instructions](docs/quickstart.en.md#keep-share-and-regenerate-your-files).

Project entries have a table of contents based on the actual headings and
features, with keyboard navigation and a current-position indicator. Recorded
review counts, folder roots and analysis limitations are visible. Project-level
flow and rule sections appear only when the atlas records them; there is no fixed
section count.

## Repository layout

```text
skills/code-flow/       Source-backed behavior walkthroughs and shared canvas renderer
skills/visual-primer/   Concept and source-backed rules explanations
skills/codebase-atlas/  Project maps and links to representative capabilities
docs/                   Product guidance and distribution policy
assets/                 A browsable visual-primer example
visual-checks/          Selected HTML snapshots and screenshots for UI review
```

See the [documentation index](docs/README.md) and [distribution file policy](docs/distribution.md). Development evaluation cases and temporary prototypes were removed from the product branch; test generated pages in a separate workspace when needed.

The [maintainer-document visual check](visual-checks/README.md) keeps the current project map, its linked walkthroughs and rule pictures, and desktop/mobile screenshots together for review.

English | [한국어](README.ko.md)
