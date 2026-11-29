# Regression checks

## Quick QA setup (development only)

Runtime skills require only Python 3.10+ with no installed packages. For local
development QA (Acorn static checks and all 8 Playwright browser suites),
install the isolated dev-only dependencies inside `tests/`:

```sh
cd tests
npm install
npx playwright install chromium   # only needed if Chromium is not already cached
npm run qa:all
```

Pass an output directory to `node tests/run_browser_qa.cjs build/qa-out` if you
want to inspect the generated synthetic fixtures and screenshots afterward. You
can still pass explicit external `playwright` or `acorn` paths to individual
`tests/check_*.cjs` scripts without running `npm install`.

---

The composition/feature overview has dedicated scope and navigation checks.
`test_feature_overview.py` verifies exact child identity with shared owners,
render-only evidence sanitization, retained-child reuse, stale preview omission,
composition pruning and rejection of mismatched or private child data.
It also builds and reuses previews with distinct project/capability file scopes
at one clean commit, while rejecting conflicting hashes and changed child-only
ignored files.
The browser journey also checks separate group/card/selected surfaces, a thicker selection boundary,
3:1 card and selection boundaries, 4.5:1 card text contrast in both themes,
a distinct control surface and divider with clearance above the graph viewport,
group-only detail entry, raised selected regions,
readable group headings and first cards clear of the inspector, whole-region
framing when connections are shown, retained member selection and reload,
restored connection-layout positions after returning from the operation board, explicit path kinds and conditions,
error-path reload, on-demand inspectors and the no-scenario fallback.
Canvas height checks cover pointer dragging, stable graph center and zoom, keyboard resizing,
minimum/maximum bounds, saved height after reload, larger keyboard steps, and subsequent inspection/zoom.
Manual zoom checks keep an inspector open at 100%, 120%, and 100% again in every
viewport/theme. Legend checks verify localized operation/node groups, optional
arrow legends when connections are shown, data-transfer arrows, uncertain dotted
lines, and wrapping within the viewport.
Set S2S_CHROMIUM_EXECUTABLE for the feature-overview check when using an
existing Chromium executable outside Playwright's default cache.
After rendering the fixtures below, run:

```sh
node tests/check_feature_overview_browser.cjs build/business-logic-demo /absolute/path/to/playwright
```

It checks Korean/English, desktop/mobile and both themes: visible project I/O and
feature summaries before technical composition, request/result headers above reviewed responsibility
groups, actual boundary edges, shared-owner isolation and parallel relations.
It checks summary → member processes → node rules, return focus, missing summaries
without copying full detail graphs, missing detail pages and offline behavior. The older
area-based journey remains covered as a compatibility view.

`check_entry_navigation_browser.cjs` checks the table of contents against actual
feature headings rather than a fixed section count. It covers keyboard focus,
the scroll-position indicator, narrow-screen containment, restored feature
selection, reopening a deliberately closed folder section, and contents updates
when entering and leaving an area or expanding and collapsing support/context
disclosures. Project-level flow/rule sections use only
the atlas's recorded data; a feature-only fixture keeps its child traces without
inventing project-wide claims. Empty, uncertain and documented-rule cases retain
their existing withholding, exception and source-status behavior. Counts and full
analysis gaps are visible before selection. Run it with the same fixtures:

```sh
node tests/check_entry_navigation_browser.cjs build/business-logic-demo /absolute/path/to/playwright
```

Run the maintained regression suite with Python 3.10+ and no installed packages:

```sh
python3 -E -S -B -m unittest discover -s tests -p 'test_*.py' -v
```

On Windows, use `python` instead of `python3` if that is the installed command.
Neither `-X utf8` nor `PYTHONUTF8` is required; file encodings are explicit.

The suite checks schema branches, evidence/reference guards, input immutability,
error paths, regex and calendar boundaries. It copies the installable skill folders
to a temporary directory and runs behavior, atlas and paired rules generation using
`-E -S` to exclude ambient Python paths and site packages. Generated inputs and HTML
are synthetic test artifacts, not source-tracing evaluations or product templates.

`test_authored_rules.py` additionally checks version 2 picture lessons: authored
SVG and interaction packaging, transitive claim bindings, withholding all scene
assets after uncertainty/source drift, source-excerpt and fragment guards,
unchanged pair identity checks, and installed map/behavior/lesson round trips in
Korean and English under emulated cp949 file defaults. `authored_cases.py` supplies
a small explicitly synthetic cancellation policy for these tests and local visual
QA; it is not an application policy recommendation. Version 1 layouts remain
covered by the original suite. Executable presentation code still requires review;
these authoring checks do not establish a JavaScript sandbox or semantic accuracy.
Fragment regressions reject non-void HTML self-closing tags and unfinished markup
before existing pair outputs can be replaced, while retaining SVG/MathML geometry,
HTML integration points and complete comments.

`test_atlas_storage.py` checks automatic retention under the HTML directory's
`_internal/<map-stem>/`, private directory overrides, unpruned source evidence and
original layouts, and rebuilding all three layers from only the retained bundle.
It covers partial-build preservation, identity/path collisions, failed-build
immutability, source commit/evidence checks, nested Unicode filenames and installed
CLI reuse in Korean/English under emulated cp949 file defaults. Private bundles are
authoring inputs and must be excluded from shared HTML packages and web publishing.

`test_atlas_structure.py` covers the optional reviewed package/folder entries:
legacy input compatibility, Unicode containment, canonical path and reference
guards, local code/config evidence, source drift/deletion/external symlinks,
unsupported claims/owners, input immutability, and render-status integrity.
Existing installed CLI/storage checks also retain and rebuild these entries.

`test_source_visibility.py` checks that source statements and expressions cannot
enter public output through evidence identifiers, node metadata, prose, rules,
warnings or direct rendering. Reviewed locations, implementation identifiers used
for lookup, natural-language explanations and generation-request metadata remain
supported. Ordinary parenthetical notation such as file(s), O(n) and HTTP(S) remains usable
in explanations and generation requests without exempting adjacent code or anchors.
Generation-request JSON retains identifier checks inside targets and locations,
including escaped characters, while prose labels and scope descriptions remain usable.
Authored-scene checks also reject expressions split across inline tags,
SVG text and tooltips while retaining SVG drawing attributes and presentation scripts.

After generating the bilingual demo below, verify the public screens with:

```sh
node tests/check_source_visibility_browser.cjs build/business-logic-demo /absolute/path/to/playwright
```

This checks search, map and behavior inspectors, expanded rule evidence, tooltips,
accessible labels and copied locations on desktop/mobile in both themes, plus
JavaScript-disabled lessons. Implementation names remain searchable without a
separate code display, and private source anchors stay out of embedded render data.
`S2S_CHROMIUM_EXECUTABLE` can select an existing Chromium executable for this check.

## Business operation browser QA

`test_node_operations.py` checks that reviewed operation metadata retains its
action, target, source locations and node evidence. It covers unsupported-node
pruning, uncertainty, source drift, code-expression rejection and legacy inputs
without inferred operation types. `operation_cases.py` supplies an explicitly
synthetic purchase flow with database reads/writes, an external payment request,
a decision, queue publishing and a file write; it does not claim production
payment or messaging guarantees.

Render this independent bilingual fixture into a new directory and use an
existing Playwright installation:

```sh
python3 -E -S -B tests/render_operations_demo.py --output build/operations-demo
node tests/check_node_operations_browser.cjs build/operations-demo /absolute/path/to/playwright
```

The browser check covers Korean/English, desktop/mobile and both themes. It
checks distinct operation labels and icons, named targets, readable descriptions,
nonoverlapping cards, first-card visibility through viewport changes, the default
board without arrows, optional exact graph
connections, path conditions, evidence locations, legacy generic presentation,
visible uncertainty, source-identifier concealment and offline rendering.
Operation descriptions and target labels are measured against their composited
backgrounds at 4.5:1 contrast, including a selected card in both themes.
Screenshots remain in the generated fixture directory.

The same renderer creates `arrows.html`, a synthetic relationship-style fixture
with deliberately repeated business captions, call/data/dependency relations,
an inferred connection and a connection with missing source evidence. Run:

```sh
node tests/check_arrows_browser.cjs build/operations-demo /absolute/path/to/playwright
```

This checks Korean/English, desktop/mobile and both themes. Relationship names
and uncertainty remain readable without relying on color. Lines, arrowheads and
legend samples must agree, and selection, keyboard focus and playback must retain
their relationship colors and shapes. It measures lines and arrowheads at 3:1
against canvas and group surfaces, including a selected group, and labels at
4.5:1. Animated transfer tokens retain their relation color; dependency and
uncertain connections cannot imply a confirmed transfer. It also checks the
default board, legend wrapping, viewport fit and offline rendering.

## Optional picture-lesson browser QA

Create the synthetic bilingual demo in a **new** directory (an existing directory
is rejected to protect its contents):

```sh
python3 -E -S -B tests/render_story_demo.py --output build/business-logic-demo
```

Open `ko/project.html` or `en/project.html` under that directory and follow the
capability to its behavior and picture lesson. For automated browser checks, use an
existing development installation of Playwright with Chromium available:

```sh
node tests/check_story_browser.cjs build/business-logic-demo /absolute/path/to/playwright
node tests/check_atlas_entry_browser.cjs build/business-logic-demo /absolute/path/to/playwright
```

The final argument is optional if Node can already resolve `playwright`. This
optional test does not install packages. It exercises both languages, desktop and
narrow-screen navigation, keyboard-operated condition controls, reset, evidence
disclosure, both themes, reduced motion, no-network rendering, JavaScript-disabled
static content, and return to the selected map/camera. Separate `runtime-*.html`
fixtures check that authored comparison classes cannot hijack shared initialization
and that legacy condition selection, theme and command-copy controls still work.
A scene with SVG/HTML `data-layer` links checks that map return state leaves local
links untouched. Scene-owned `copy-command` buttons must copy exactly once without
triggering shared announcements; missing or blank shared commands must not copy.
A deliberately incomplete legacy fixture checks that missing comparison controls
leave static cases readable and do not stop shared initialization. Screenshots go
into the demo directory for visual inspection; they are not committed. Browser
launch may need additional permission in a sandbox. Runtime generation still only
requires Python.

The same CLI checks also run with omitted text-file encodings forced to cp949 in
both the test process and every child CLI. The test-only `locale_runner.py` patches
`io.text_encoding`, `io.open` and `builtins.open`; it leaves explicit encodings,
binary I/O and standard streams unchanged. A separate check proves the emulated
default actually writes cp949 bytes and rejects an unencodable emoji. CLI checks
round-trip Korean, Japanese, Chinese and emoji text through HTML and UTF-8 render
JSON, including both `author.py` and `s2s.py --data-output` and paired rules output.
This emulates file defaults only, not all Windows behavior.

To run all in-process schema checks under the same emulated file default as well:

```sh
python3 -E -S -B tests/locale_runner.py tests/test_validation.py -v
```

To exercise a separate Skills CLI installation, set `S2S_INSTALLED_SKILLS` to its
absolute `skills` directory when running the suite. The CLI smoke test uses that
installation directly; generated artifacts still stay in its temporary workspace.

The separate entry browser check covers Korean/English at 1440, 768, 390 and
320 pixels: input/output orientation, visibly enclosed groups and filtered counts,
summary dialogs, visible recorded-item counts and full analysis gaps, folder roots with nested tree details and
evidence, capability filters, Ctrl/Cmd+K search routes, modal focus trapping/dismissal, missing-detail
request copying, entry → behavior → rules → entry state, original diagram and
deprecated `tab=` links, invalid-link fallback, empty and legacy catalogs,
ungrouped components, both themes and no network requests. Major entry and search
text colors are measured against their composited backgrounds at WCAG 4.5:1.
Flow checks cover edge/node owners, recorded step order, absent data and an
explicitly synthetic uncertain parallel segment. Caution checks include exceptions,
documentation evidence and numeric-rule pruning. Important limitations are visible
before selection and the full analysis scope can be expanded. A multiple-owner
fixture verifies that unrelated flows, rules and test evidence cannot leak across
capability selections. Recorded test locations are explicitly not execution results.
Uneven three-versus-one groups must enclose their cards, stack vertically and use
the catalog width; desktop siblings share a row. Dialog checks cover keyboard
focus trapping, Escape/backdrop dismissal, preserved selection/filters/page scroll,
fixed close/actions while the body scrolls, and fresh internal disclosure state.
Search replaces the summary without nesting dialogs. Manual-copy fallback stays
usable inside the active summary and closes before it on Escape. Path/diagram/hash
navigation releases inert/scroll locks. Detail return highlights the card without
automatically reopening its dialog.
The demo renderer also creates explicitly synthetic `entry-*.html` variants.
Return checks assert that the selected card is focused and inside the viewport,
both directly from behavior and through rules. Separate locale fixtures exercise
schema-accepted tags rejected by browser Intl (`en-GB-oed`, `en-foo`, `ko-foo`)
and ordinary regional tags (`en-US`, `ko-KR`) on desktop/mobile. They check that
the entry, folder tree and diagram still open without changing the IR language.
Ancestry fixtures verify actual DOM parents and expand/collapse behavior on
desktop/mobile in both languages: one-character `R`, `_` and `가` folders,
root present/omitted, children recorded before parents, an omitted intermediate
folder, and a sibling sharing a prefix (`Rextra`). Only recorded entries appear.
Use a fresh demo directory after changing templates; old HTML embeds old assets.

## Area hierarchy and node-lesson browser QA

The demo renderer also creates `ko/journey/` and `en/journey/`: explicitly
synthetic paired pages with a data edge and a second node's independent rule
scene. Run the new entry journey using the same existing Playwright installation:

```sh
node tests/check_learning_journey_browser.cjs build/business-logic-demo /absolute/path/to/playwright
```

This checks area panels before the collapsed catalog, nested scope and breadcrumbs,
reviewed interfaces, boundary-only transfers, distinct dependencies, missing
interface data, browser history, reload and invalid-area fallback, direct capability links,
keyboard activation, payload labels, isolation of another node's rules, showing
all scenes, node and map focus restoration, missing details, Korean/English,
desktop/phone layouts, both themes and absence of network requests. The older
entry suite opens the catalog explicitly to continue testing its filters, dialogs,
search, tree and legacy links. Detail return opens the owner area and focuses its matching component,
with the catalog as a fallback. `test_atlas_regions.py` covers interface schema,
parent containment, cycles, sibling overlap, unsupported parents, uncertainty
and preservation through the public render contract without invented edges.

## Optional viewer structural checks

Use an existing development installation of Acorn 8 (JavaScript parser):

```sh
node --check skills/code-flow/templates/viewer.js
node tests/check_viewer_static.cjs /absolute/path/to/acorn
```

The last argument is optional if Node can resolve `acorn`. This check does not
install packages, and Acorn is not a runtime or Python-suite dependency. It rejects
same-line closing-brace/function insertions, checks literal DOM references and
translated text IDs against the HTML (with an explicit dynamically-created panel
heading exception), and verifies renderer functions plus the final initialization
call are at the IIFE body scope. AST inspection avoids false scope counts from
braces inside strings, comments and regex. Fault-injected source/template variants
prove those guards fail on the intended mistakes. Same-line declarations are legal
JavaScript; the formatting guard and actual scope/initialization guard are distinct.

## Optional differential audit

Use a development interpreter with `jsonschema>=4.19,<5` available:

```sh
python3 -B tests/compare_validators.py
```

To compare the original upstream implementation before adapter corrections:

```sh
python3 -B tests/compare_validators.py --upstream /path/to/python-fastjsonschema-2.22.2
```

The audit mutates nested values, removes required fields and adds duplicates across
internal, render, atlas and all three layout variants. It compares acceptance and
the first error path against each original entrypoint's ordering. Unexpected
differences exit nonzero. The audit does not install packages or write reports.

Migration decisions:

- **Schema dialect:** the published schemas remain Draft 2020-12. The adapter
  accepts only the used Draft 7-compatible keywords and local `$defs` references;
  new unsupported keywords and `$ref` siblings fail at schema compilation.
- **Regex:** upstream rewrites `$` to `\Z`; the adapter preserves the previous
  Python regex behavior, including a single trailing newline where the pattern
  permits it. The original schema files are unchanged.
- **Date-time:** validation is now unconditional. A `jsonschema` installation
  without its optional format dependency previously accepted malformed timestamps.
  This intentional tightening is counted separately when that dependency is absent.
  A trailing newline accepted by the old checker's `$` regex terminator is also
  rejected and counted separately; timestamps must match the entire string.
  Valid timestamps remain accepted; dedicated regression cases cover invalid dates,
  timezone bounds, fractional seconds, lowercase `t`/`z` and rejected leap seconds.
- **Errors:** collect upstream errors, remove its synthetic `data` path prefix,
  restore integer array indices and retain the graph validator's lexicographic
  first-path ordering. Layout errors now use the same ordering; when multiple
  layout errors exist, choosing a different existing error path is counted
  separately. Message wording differs between validators.
- **Input data:** default insertion is disabled; validation preserves the supplied
  document. The integration checks for evidence, IDs, links and claims still run.

Large evaluation corpora, screenshots and generated reports remain outside the
product repository. These small checks are the maintained validator safety net.

## Migration verification

Checked on 2026-09-07 with Python 3.14.4, jsonschema 4.19.2 and the bundled
fastjsonschema 2.22.2. Each adapted comparison covered 9,454 inputs.

| Reference environment | Unexpected verdict/path differences | Intentional date-time differences | Intentional layout ordering differences |
| --- | --- | --- | --- |
| Without the optional date-time checker | 0 | 12 | 2 |
| With rfc3339-validator 0.1.4 | 0 | 3 trailing-newline timestamps | 2 |

The initial migration's 16 regression tests passed, including the three CLI
generation paths with site packages disabled. The same CLI checks passed against
a temporary installation created by `npx skills add` from the local checkout.
All Python sources also parsed with Python 3.10 grammar.

### Windows encoding follow-up

The [issue #3 Windows report](https://github.com/silbaram/source-to-sight/issues/3#issuecomment-5567291520)
exercised CPython 3.10.20 with the cp949 locale before the encoding fix and found
implicit file-encoding failures. That report is not a passing native Windows run
of the corrected code.

After making file encodings explicit, all 18 tests passed on Linux with Python
3.14.4, both normally and with the emulated cp949 file default. The new CLI test
failed at `author.py doctor` before the runtime fix and passed afterward. The
differential audit also covered 9,454 inputs under the emulated default with no
unexpected verdict/path differences. A native cp949 Windows rerun of the corrected
code remains outstanding; the emulation does not replace it.
