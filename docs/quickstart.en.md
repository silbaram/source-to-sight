# First-time user quickstart

[한국어](quickstart.md) | English

Follow this guide to **generate an offline interactive HTML explanation of your project** and open it directly in a browser. It follows three optional layers—**01 Project Map → 02 Behavior & Collaboration → 03 Rules & Rationale**—so you can start with one map and add details only where needed.

> **Where to enter each step**
> - **Terminal (PowerShell / Bash)**: tool version checks and `npx skills ...` install
> - **Coding agent chat**: `$codebase-atlas`, `$code-flow`, `$visual-primer` prompts
> - **Web browser**: open generated `.html` files directly (no server needed)

---

## 1. Check prerequisites (Terminal)

| Tool | Minimum | Notes |
| --- | --- | --- |
| Coding agent | — | Supports local files, commands, and Agent Skills ([supported agents](https://github.com/vercel-labs/skills#supported-agents)) |
| [Git](https://git-scm.com/install/) | Current | Fetches skills |
| [Node.js](https://nodejs.org/en/download) | **22.20.0+** | Includes `npm`/`npx` ([CLI requirement](https://github.com/vercel-labs/skills/blob/main/package.json)) |
| [Python](https://www.python.org/downloads/) | **3.10+** | No `pip` installs or virtual environment needed |

```sh
git --version && node --version && npx --version
python3 --version   # On Windows PowerShell: python --version or py --version
```

- **You do not need to clone the Source to Sight repository.** Just have the local folder of the project you want explained.

---

## 2. Install the skills (Terminal)

```sh
npx skills add silbaram/source-to-sight --global --skill '*'
```

- When prompted, choose **the coding agent you actually use**.
- Verify: `npx skills ls -g` should list `code-flow`, `codebase-atlas`, and `visual-primer`.
- On Windows PowerShell if `npx.ps1` is blocked, use `npx.cmd`. If symlink creation fails, append `--copy`.

---

## 3. Create your first project map (Agent chat)

1. Open **your target project folder** in your coding agent and start a **new conversation**.
2. Copy and send this prompt:

```text
$codebase-atlas Create an English project map for someone seeing this project for the first time.
Explain its purpose, main responsibilities, real package/folder structure, component relationships, and representative capabilities using the actual source.
Create only the map for now; do not generate detail pages yet. Distinguish reviewed scope from limits.

Save HTML at build/source-to-sight/project.html and internal authoring data under build/source-to-sight/_internal/project/.
Do not modify source code or configuration, and report all created file paths.
```

> Without an explicit output path, defaults are `docs/atlas/<project-key>.html` and `docs/atlas/_internal/<project-key>/`.

3. Open `build/source-to-sight/project.html` in a **local browser**. *(GitHub's web viewer shows raw HTML source; open the file locally or via GitHub Pages.)*

<details>
<summary>Want to verify installation readiness first? (Optional <code>doctor</code> prompt)</summary>

```text
Check Source to Sight readiness only (do not generate HTML yet):
1. Current project root path
2. Installed paths and availability of code-flow, codebase-atlas, and visual-primer
3. Python 3.10+ command and version
4. Results of author.py doctor, atlas.py doctor, and rules.py doctor
Do not modify source code or configuration.
```

</details>

---

## 4. Optional: add a capability walkthrough (`02`)

Open any capability in the map (or check **Filter & compare**), click **Copy detail request**, paste it into the agent chat, and append:

```text
Keep the copied request's subject, scope, and output path to generate this capability's behavior explanation.
Store internal data under build/source-to-sight/_internal/project/ while preserving other capabilities.
Rebuild build/source-to-sight/project.html so map ↔ detail links work in both directions.
```

Refresh `project.html` in your browser to jump straight into the behavior diagram (standard SVG shapes, curved connections, draggable inspector) and return cleanly.

---

## 5. Optional: add a rules & rationale picture (`03`)

To explain key business conditions, outcomes, and exceptions visually, send in the same chat:

```text
$code-flow --explain Explain the conditions, outcomes, reasons, and exceptions for the capability we just linked using an authored visual-primer picture in English.
Reread the actual source, preserve subject/scope and build/source-to-sight/_internal/project/,
and refresh the map, behavior, and rules pages together so links work both ways.
```

---

## Start without a map, or generate Korean

- **Single capability (`$code-flow`)**
  ```text
  $code-flow Explain <function name or file path>'s inputs, processing, results, and error handling in English HTML.
  Save under build/source-to-sight/ with internal data under _internal/.
  ```
- **Standalone concept explainer (`$visual-primer`)** — see [OAuth 2.0 + PKCE live example](https://silbaram.github.io/source-to-sight/assets/oauth-visual-primer-example.html?lang=en)
  ```text
  $visual-primer Explain OAuth to a complete beginner using a picture-first English HTML page at build/source-to-sight/oauth.html.
  ```
- **Korean output**: Request Korean with separate paths (e.g., `project.ko.html`, `_internal/project.ko/`). See [한국어 퀵스타터](quickstart.md).

---

## Keep, share, and regenerate your files

| Path | Purpose | Shareable? |
| --- | --- | --- |
| `build/source-to-sight/*.html` (and `details/`) | Offline browser documentation | **Yes** (keep relative folder layout) |
| `build/source-to-sight/_internal/<name>/` | Analysis, evidence, and layout JSON for regeneration | **No — exclude from sharing & static sites** (may hold source excerpts) |

- **Re-render UI only (reuse saved analysis)**
  ```text
  Use the original JSON and pages.json under build/source-to-sight/_internal/project/ to re-render the existing map and linked HTML.
  Keep evidence verification and review only affected explanations if changes are found.
  ```
- **Refresh after source changes**
  ```text
  Reuse the original JSON under build/source-to-sight/_internal/project/ to re-verify against the latest source
  and refresh project.html plus already-linked detail pages. Do not generate unrequested capabilities.
  ```
- **Update Source to Sight**: Rerun the install command in step 2 and start a new agent conversation.

---

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| Node version error (`EBADENGINE`) | Upgrade to Node.js **22.20.0+** LTS and restart terminal & agent |
| Windows blocks `npx.ps1` | Use `npx.cmd skills add silbaram/source-to-sight --global --skill '*'` |
| Symlink creation fails | Append `--copy` (`npx skills add ... --copy`) |
| Skills installed but not found | Check `npx skills ls -g`, then start a **new chat** in your target project (use host's skill picker if `$` isn't supported) |
| Asks to install `jsonschema` / stale behavior | Old copy is loaded — reinstall via step 2 and verify paths with `doctor` |
| Missing or failed HTML build | Ask the agent for the full error, Python path/version, and all three `doctor` outputs (files live in the target project, not the skill install folder) |
| Output belongs to another project/language | Pick a new output path instead of overwriting or bypassing checks |

<details>
<summary>Rebuilding older JSON fails at <code>/snapshot/generatedAt</code> (0.7.0+)</summary>

Authoring tool 0.7.0+ requires strict RFC 3339 timestamps (e.g. `2026-09-07T03:00:00Z`) without trailing newlines. Pass the error and internal JSON path to your agent to normalize the timestamp.

</details>

---

## Further reading

- [Project-map guide](project-maps.md) · [Distribution policy](distribution.md) · [Skill assembly protocol](../skills/code-flow/references/assembly-protocol.md)
- Source-backed verification is not a runtime execution test; read the recorded scope and limitations alongside the explanation.
