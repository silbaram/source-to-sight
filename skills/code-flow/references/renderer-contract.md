# Renderer contract

This directory contains the shared renderer and validation foundation, used by code-flow and the codebase-atlas companion. The host agent performs source discovery and semantic review; scripts capture evidence, validate, and render. The [assembly protocol](assembly-protocol.md) documents the installed `author.py` 0.8.0 helpers; the graph schema remains the unfrozen 0.1.0 draft.

## Run

Python 3.10+ is required; the Python validator is bundled with its [license and provenance](../scripts/vendor/PROVENANCE.md). No Python package installation is needed. Node is only needed for development, browser tests, and updating the vendored layout engine.

Set `SKILL_ROOT` to the installed code-flow directory and `SOURCE_ROOT` to the project being explained. The following commands use an internal graph prepared at `$SOURCE_ROOT/work/graph.json` through the [assembly protocol](assembly-protocol.md).

~~~sh
python3 "$SKILL_ROOT/scripts/s2s.py" validate "$SOURCE_ROOT/work/graph.json"
python3 "$SKILL_ROOT/scripts/s2s.py" render "$SOURCE_ROOT/work/graph.json" \
  --source-root "$SOURCE_ROOT" --output "$SOURCE_ROOT/build/behavior.html"
python3 "$SKILL_ROOT/scripts/s2s.py" inspect "$SOURCE_ROOT/build/behavior.html"
~~~

`render` always re-reads the referenced source files before writing a page. Use the actual source checkout as `--source-root`. Input, HTML and optional `--data-output` render JSON must use separate files, including symlink/hardlink aliases. Existing HTML must belong to the same repository, layer, subject, scope and language. These guards are shared with `author.py build` and run before output writes.

`inspect` extracts the subject/language/command needed for future agent-driven refresh. It does not perform discovery or execute the command.

## Two contracts

- [Internal schema](ir-internal-v0.1.0.schema.json): evidence has a one-line `anchorText`, a captured SHA-256 `contentHash` (or null on first capture), and the source location.
- [Render schema](ir-render-v0.1.0.schema.json): no anchors or source-body fields; claims additionally have a computed `displayStatus`.
- Every public text field uses plain-language explanations, evidence locations and verification status. Raw implementation expressions and excerpts are forbidden in captions, conditions, examples, identifiers used as code snippets, verification notes, search content and metadata as well as visible code blocks. Preserve real identifiers in search/navigation metadata; verified implementation nodes display file path, symbol name, and line range together as a location label in the inspector (never as code snippets or raw expressions, omitted on context-only nodes, and never shown as a confirmed symbol when location verification fails). Keep exact anchors in private internal inputs only. Functional CLI/generation-copy controls and authored presentation scripts are allowed without target source excerpts.
- `contentHash` preserves the source revision used for the review. Each reread sets `observedContentHash` to the current file's SHA-256, or null if the file could not be read. A failed comparison does not replace the reviewed hash. The new field is optional when reading older 0.1.0 pages.
- Keep shared fields consistent across both schemas while preserving each contract's evidence and display differences.
- The bundled validator supports the keywords currently used by these Draft 2020-12 schemas through a checked Draft 7-compatible subset. Unsupported schema extensions are rejected until their compatibility is reviewed. Validation does not insert defaults or mutate input data. Graph errors retain their previous path ordering; layout errors now use that same deterministic ordering. Diagnostic wording can differ.
- `snapshot.generatedAt` is always checked as an RFC 3339 date-time, including calendar dates and UTC offsets. Lowercase `t`/`z` and fractional seconds are supported; leap-second spelling is rejected. Older installations could skip this check when the optional format checker was absent; malformed timestamps must be corrected before rebuilding.
- Root fields include the subject/scope, snapshot, provenance, language, analysis status, summary, nodes, edges, optional scenario contents, rules, evidence, warnings, links, and regeneration metadata. Collections may be empty; fields are still explicit.
- Profiles are discovery metadata. The renderer only branches on graph semantics, analysis state, layer, viewport size, and language.

IDs are globally unique within a document. Edges, steps, state transitions, rules, regions, warnings, and supplemental sources must reference existing objects. A step references exactly one node or edge. Context-only actors have no verification claims.

Optional `nodes[].operation` records a reviewed business action independently of
structural `node.kind`. It has required `kind` (`receive`, `validate`, `decide`,
`transform`, `read`, `write`, `request`, `publish`, `wait`, `respond`, `stop`) and
optional `targetKind` (`database`, `file`, `api`, `queue`, `cache`, `service`) and
plain-language `target`. No other properties are accepted. The operation belongs
to the node's own evidence, semantic review, pruning and computed display status;
it cannot assert stronger certainty than its owner. Context-only nodes cannot
carry it. Render preparation preserves it, and all its text passes through the
same source-exposure checks as other display fields. Inputs without an operation
remain valid; the renderer never infers one from code names, labels or filenames.
An API resource does not by itself claim a third-party provider or network
deployment. Use a reviewed target label to explain an established boundary.

The contract supports Korean and English viewer controls. Labels and explanations come from the IR. Other languages are not yet validated as complete localized viewer experiences.

## Trust boundary

The author must re-read the relevant code and supply an honest semantic review using `supportStatus` and `verificationNote`. The script checks locations, hashes, schemas, and references; it cannot decide whether arbitrary prose accurately describes a program.

- `exact/resolved` plus a supported claim and verified locations receives `confirmed`. Non-context claims without evidence cannot be marked `confirmed` (`confirmed()` requires non-empty `evidenceIds` as well as schema `minItems: 1`).
- Location failure receives `unverified`; it never becomes `resolved` merely by failing.
- Inferred or semantically uncertain claims remain visibly uncertain.
- Unsupported claims are omitted. A broken scenario is omitted as a whole rather than silently skipping a step.
- Every rendered page exposes a top-level **Analysis trust summary** counting recorded non-context claims by trust tier (`Confirmed` / `Inferred` / `Uncertain`), deduplicated unresolved questions, and warnings. On `partial` and `insufficient` pages, open questions and warnings surface directly inside the non-collapsed trust callout rather than hiding solely in collapsed panels. Selecting a non-context item in the inspector shows its trust badge, evidence count, and location-check status together at the top of the panel (context-only nodes omit verification claims).
- Offline issue reporting is provided via **Copy issue report** (both in the page trust summary and inside the inspector with an optional one-line note) plus a standard link to the repository's issue template. Copying builds safe Markdown from subject key, snapshot metadata, analysis status, selected item ID/label, and verified locations (withholding unverified symbols and never embedding source bodies or anchors), with no network transmission.
- Numerical rules require confirmed evidence. A digit check covers `plainText`, `condition`, `outcome`, optional `rationale` and `exceptions`, and also catches an incorrectly unset `numeric` flag. The author must still identify written-out quantities, units, and configuration overrides. Reasons and exceptions share the rule's evidence and review status; they are not independent unchecked captions.
- Automatic code-exposure checks are an additional guard, not a universal classifier of code versus prose. The author must inspect the full HTML and render JSON, including hidden data and all expandable UI states, for excerpts, raw implementation expressions and original source prompts.

Synthetic examples are prominently identified and are not counted as source-tracing evaluations. `humanReviewed` must only be true after an actual human review.

## Output and navigation

Generated HTML embeds data, scripts, styles, font, and licenses. No server or external asset request is needed. JSON is escaped for an HTML data script; displayed text is created through text nodes.

Evidence paths stay inside the supplied source root, including after symlink resolution. Page links are relative. Existing linked pages are checked for layer, subject, kind, module, targets, scope, language, and source snapshot. A file with the wrong subject does not activate a link. Legacy minimal catalogs retain their ID-only subject check. Different or unknown source snapshots produce a warning; navigation involving an atlas also requires a snapshot match before enabling the link.

Snapshot comparison rejects failed locations, missing captured hashes, and conflicting observed hashes. When resolving a page link, the renderer rereads every evidence file recorded by either page under the current source root and compares its SHA-256, including files only examined by the linked page. Missing files and symlinks outside the source root cannot establish a match. A shared clean commit allows different evidence selections only after this reread: Git cleanliness alone does not cover ignored settings or installed dependencies. Without access to the source root, or for a dirty or unknown working tree, the entire recorded evidence-file set and its hashes must match; agreement on a shared subset is insufficient. This compares the recorded evidence scope, not files that were never examined. Warnings name the affected page while keeping a valid destination navigable.

Create a child page, then regenerate the parent to bake in its new link state. The renderer cannot generate another explanation by clicking in an offline page. Generation commands are copied for the user to run in the host.

The `visual-primer` pair builder can supply both newly prepared render graphs to the same link checks before writing the files. The rules graph retains the behavior's subject, scope, language, nodes, edges, scenarios and state transitions, preserves its evidence and rule meaning, and adds reviewed rules/reasons/exceptions. Presentation binds to reviewed rules and behavior claims; it cannot change the behavior graph. Both destinations are checked before replacement; each individual replacement is atomic, and a write failure may require rerunning the pair.

The source-backed rules page uses `data-viewer="primer"`, the same output IR, regeneration metadata, semantic palette and theme preference. Its default version 2 layout contains authored HTML/SVG scenes with scoped CSS and optional reader interactions, bound to reviewed rules and additional node/action/edge/step/state claims. Transitive targets/owners are checked too. Unconfirmed dependencies withhold the whole scene, title and assets; private authored layouts are not duplicated in output metadata. The host reviews meaning, static accessibility and interaction outcomes: automatic guards are not a semantic verifier or an untrusted-code sandbox. Legacy version 1 comparison/condition/state figures remain supported. Small logic graphs remain valid in the canvas renderer; general concepts retain their standalone authored HTML workflow.

## Layout and interaction

The vendored Dagre engine computes geometry; the template draws native SVG connections and accessible HTML node buttons. Layout uses private node and edge IDs so valid IR identifiers such as `constructor` or `toString` cannot collide with Graphlib's object keys. Selection, evidence, search, and walkthroughs retain the original IR identifiers. Self-edge endpoints use a small documented correction for Dagre 3.1.1. Browser tests check every displayed connection's endpoints and intersections with unrelated nodes.

The production template uses the approved canvas UI. Its left rail searches actual node labels, roles, and identifiers; the component list also reaches detail nodes. Structure is the initial view. Behavior structure starts with the connected topology visible, grouped by the recorded responsibility areas, while an optional toggle switches to a two-column arrow-free processing-card board. Explicit operation/resource labels and icons distinguish the action; target labels identify the affected data or destination. Missing operations retain generic processing roles. Card position and group membership do not establish execution order or create edges. Walkthrough controls appear only after choosing a scenario or the walkthrough view, and only when the IR supplies ordered scenarios. The walkthrough retains recorded connections. Unordered and single-node explanations do not acquire invented playback.

Dagre uses horizontal layout on wide canvases and vertical layout on narrow canvases. A scaled scroll surface supports native touch scrolling, pointer dragging, keyboard panning, zoom/fit, and a minimap. Initial zoom keeps labels readable; larger graphs can extend beyond the viewport. The scroll surface has stable room around the graph so edge nodes can move clear of a panel. Fit frames the graph bounds rather than this extra scroll space. Arrow checks account for the SVG screen transform.

Evidence panels open on selection on both desktop and mobile. Node selection and zoom keep the selected node in the visible map area beside the desktop panel or above the mobile sheet. The mobile page reserves scroll room while its sheet is open. Walkthrough navigation reveals detail nodes and brings its target into view without opening a panel. Neighbor focus dims unrelated items and names its anchor in the breadcrumb. Selecting a different node or evidence item clears that focus; canvas, search, list, and keyboard selection share this rule. Reopening the same anchor offers “Clear connection focus,” which keeps the current selection and camera. Changing views or advancing a walkthrough also clears the filter. Back independently restores the prior focus, selected item, view, scenario step, detail level, and camera within this page. Autoplay starts only on request, stops on manual navigation or the final step, and respects reduced-motion settings for animated edges.

During autoplay a marker travels from source to target along the actual routed SVG edge, followed by a brief arrival highlight. The transfer strip names both ends and the relationship, also when paused or motion is reduced. This depicts the existing relationship direction (including calls and read requests), not measured payload delivery or a recorded execution. Both the step and edge must be confirmed; registration/dependency and uncertain/unverified edges keep static styling. A node-only step can use exactly one confirmed forward edge from the immediately preceding confirmed node step. Missing/reverse/ambiguous links and repeated node captions never create new edges or inferred returns. Explicit self-loop steps use the existing self-loop route.

Selection and walkthrough navigation move the map to the target with a 360 ms eased pan, shrinking only when needed to fit the available map area. The page scrolls with that movement only when the map needs to enter the viewport. A target that already fits leaves the camera still. Revealing detail nodes retains the preceding connection's source position before moving, so a graph rebuild does not first jump to a different location.

Playback waits for camera movement to finish before starting the connection marker and the step's reading time (1.5 seconds at 1×). Camera travel adds to that time, including on the first and final steps; a one-step scenario can play once. The status identifies camera travel separately from explanation playback. Pause freezes both the camera and reading progress. Resuming completes any needed framing before using the remaining reading time, including on the final step; playing a completed scenario restarts it. New selection, scenario/view changes, and a hidden page cancel pending movement and the marker. Wheel scrolling, canvas dragging/touch panning, and keyboard panning take control and pause autoplay.

Resizing cancels the old camera destination, reframes the current step in the new viewport, and keeps its reading progress. Enabling reduced motion immediately finishes any pending camera movement. Reduced motion retains arrows, endpoint names, evidence status, and timed step progression without animated camera movement, moving markers, or arrival pulses.

The player shows explanation progress and ready/playing/paused/completed status for every step. Steps without an animated transfer pulse their currently explained nodes, preserving uncertain/unverified colors; parallel groups are labeled explicitly. These nondirectional pulses show the reader's place in the explanation, not worker timing, concurrency counts, or an inferred event chain. Pause removes pulses and freezes progress. Reduced motion uses discrete step progress and static node emphasis instead. The current target has `aria-current="step"`, and the progress indicator exposes a localized step count and status without announcing animation frames.

The walkthrough player displays the scenario `kind`, step `branch`, optional step `condition`, and optional `execution` (`sequential`, `parallel`, `unordered`) next to the caption. Condition and execution metadata belong to the step's evidence-backed claim, including its uncertainty. Parallel/unordered node-only steps prevent inferred transfers between adjacent captions on either side of that boundary. An explicit step `edgeId` can animate a checked dispatch, local call, or join using the normal relationship/status gates, even within a parallel/unordered group. It identifies that relationship, not an order or timing between workers; an unordered receiver loop can still await one recipient at a time. Missing, structural and unchecked relationships never acquire motion from execution metadata. The condition and labels are cleared when the next step does not supply them. These optional fields extend the unfrozen 0.1.0 draft; earlier inputs remain valid.

The desktop inspector belongs to the canvas overlay and fits the available map/viewport height, including page scrolling and window resizing. It leaves with the map when the map scrolls out of view. Mobile uses a sheet capped by the dynamic viewport height. Only the explanation body scrolls; the status/close header and connection-focus button remain reachable. A new selection starts its explanation at the top. Long evidence lists must not cover the map footer or push the inspector controls outside the visible panel.

The header's dark-mode switch updates the entire semantic palette, including graph edges and arrowheads. Its preference is saved under `s2s-atlas-theme` when local storage is available; denied storage does not block rendering or switching. The default is light. Generated files embed these assets; existing HTML must be regenerated to receive template changes. The `data-viewer="canvas"` marker and browser tests guard against accidentally using the old shell.

Relationship arrows use a shared palette in the canvas, project composition, feature summaries, area connections and walkthrough transfers: blue solid lines for calls/control, teal solid lines for data, and slate dashed lines with open arrowheads for registration/dependency. Uncertain or unchecked relationships use amber dotted lines and explicit status text. Labels also name the recorded relationship, such as read, write or call, so color alone does not carry the meaning. Selection, keyboard focus and playback emphasize line weight and the label border without replacing the relationship color or arrowhead. Confirmed moving relations draw smooth curved paths and activate a directional wave overlay only on hover, keyboard focus, node/edge selection, or walkthrough playback (never at rest on static views, never on structural or uncertain edges, and disabled under reduced motion). Decorative input/output arrows remain neutral; their position never creates an edge.

Canvas nodes and the bottom shape legend use matching SVG silhouettes tied to reviewed node kinds and operation targets: vertical cylinder for databases, folded-corner document for files/artifacts, horizontal pipe for queues, pointed hexagon for decisions, chamfered octagon for external APIs/services, beveled chip for caches, UML component box for code/processing steps, stadium capsule for actors/stops, dashed capsule for external boundaries/stops, and double-ring box for states. Legend headings and boundary labels adapt to page context (“Component shapes” / “External boundary” on project maps vs. “Step shapes” / “Stop / boundary” on behavior pages). Inspector panels use a unified card hierarchy across every target type: a 3-stage `Input → Process → Output` pipeline for node data transfers, clickable `From → To` route cards for edges, `If → Then` cards for rules, pill flow cards for state transitions, `In / Out` scope cards for capabilities, and compact evidence cards with inline copy actions.

The walkthrough player provides 1×, 1.5× and 2× speeds and a direct step selector. The speed applies to a shared explanation clock used by the step timeout, progress and moving marker. Changing it preserves elapsed time during playback, pause or camera movement; it neither restarts the step nor advances it while the camera is framing. Direct selection pauses playback, updates the caption/condition/evidence and exposes required detail nodes. No-scenario pages keep these controls hidden.

Keyboard navigation remains local to the exploration workspace. Enter on the canvas focuses the selected or first visible node. Node arrow keys find a nearby node in the indicated layout direction, Home/End focus the first/last visible node, and native Enter/Space opens its evidence. Focus stays on the same visible item across a redraw. Canvas arrow keys retain panning. In walkthrough view, brackets move steps and P plays/pauses; Space on the canvas also toggles playback. Editable fields, selects, inspector content, composition events and browser modifier shortcuts are excluded. Native button activation is not replaced.

The current-view link uses a versioned `#s2s=1` fragment, with the subject ID, view, detail level, speed, stable scenario/step IDs and optional node/edge/item, panel and connection-focus state. It does not encode executable commands, camera coordinates or an autoplay request. Values are encoded as URL parameters and resolved against the current render IR. Missing/duplicate/invalid references or an incompatible subject restore the default view and show a notice. Existing non-view document anchors are left alone. Updates use `replaceState` so autoplay does not fill browser history; hash navigation also restores views. If URL updates are denied, the copy control still builds the link from current state. Clipboard denial exposes a selectable field instead of reporting success.

The mobile sheet can expand for reading and shrink to leave more map visible. Its header keeps link, size and close controls accessible; connection focus stays below the internally scrolling body. Safe-area padding and a viewport-bounded minimum reading height support short/rotated screens. Sheet changes reframe the current inspected node or edge, and do not restart playback. Desktop retains its existing bounded overlay.

The same visual components serve IR layers without changing coverage: behavior output says “Scoped overview”; only atlas output uses a whole-map label. The codebase-atlas companion supplies actual project discovery and reviewed assembly. The design prototype's synthetic samples are never imported by the production renderer.

In structure view, changing Core/Detail preserves a still-visible node or edge selection and its evidence panel. If the selected item is hidden by Core, its selection/panel and any hidden focus anchor are cleared. Walkthrough view retains its existing step-reset behavior on Core/Detail changes.

State panels show the transition trigger separately from the state summary, together with the verification note and evidence. Map regions display their own verification badges and open their own evidence panels; a region's uncertainty is separate from its member nodes' status.

An item's inspector omits a verification note when its text matches the visible title or description after collapsing whitespace. Distinct verification notes, including extra conditions or uncertainty, remain visible. This presentation rule does not remove claim metadata, evidence locations, or status badges from the output data.

Changing source evidence, wording, or the schema requires rebuilding outputs. Changing layout or interaction requires relevant browser tests and screenshot inspection.

## Project maps

Atlas pages default to `view=overview`. Without `composition`, this shows a plain-language purpose and an expandable project input/result summary, then responsibility-area panels with their own inputs/activity/outputs and recorded boundary connections. See the area-based maintainer journey below for hierarchy, support and behavior navigation. The expandable catalog keeps full-width responsibility groups, member cards, filters and recorded counts. Membership is not execution order or mandatory composition. The package tree remains on demand. Old `view=structure`/`view=flow` links preserve the existing exploration canvas.

Selecting a feature from the catalog opens a wide modal summary, full-screen on small phones. The capability's own status, owner, representative path, direct relationships and rule summaries appear first; other paths/evidence, related flows, rule details, tests and scope are disclosed on demand. Header/close and detail/diagram actions remain outside the scrolling body. No initial selection is assumed. Closing preserves the selected card, filters and original page scroll and restores focus to the card's trigger. Saved/returned feature links open the owner area and focus the matching component, or the expanded catalog card when no map control matches, without opening the dialog. No modal-open URL field is added. The dialog traps focus, makes background content inert, closes with Escape/backdrop/its visible button, and releases state before path, diagram or hash navigation. Search replaces rather than stacks on the summary. Manual-copy fallback remains inside the active dialog; Escape closes that field first. Reopening resets internal scroll/disclosures, not the page filters.

Related scenarios are those with an owner-node step or an edge touching the owner. Render matching scenarios intact inside an on-demand disclosure, not just matching steps, and label them as component-related context, not an exact capability trace. Numbering is explanation order, never inferred runtime order. When expanded, conditions, non-sequential execution and non-normal branches stay visible; uncertain numbers use dashed warning borders. Steps close the summary and open their node or edge destination. Cautions match rule owner IDs and retain independent status, with condition/outcome and rationale/exceptions/evidence available together on demand. No matches means no contextual flow/caution section. Existing numeric-claim pruning and documentation-versus-implementation distinctions remain. Only capability/owner evidence explicitly marked `kind: test` appears as test evidence; never treat it as a passing test result.

The analysis review disclosure counts confirmed recorded non-context nodes, regions, capabilities and structure entries, with legacy capability status inherited from its owner. This is not repository-wide or test coverage; pruned items are outside its denominator. Before the area panels, show the first high-severity warning, unresolved item or limitation, with a control to reveal all gaps. The scope disclosure retains unresolved items, limitations, exclusions and next attempts. Empty data means no unresolved items were **recorded**, not exhaustive validation. Direct relationships are not a complete change-impact analysis; missing folder/test mappings do not establish their absence.

Optional atlas `structureEntries` are independent evidence-backed claims with canonical unique source-root-relative paths, a package/directory/file kind, short label/summary and owner `nodeIds`. They require local code/config evidence at the file or within the directory. They participate in ID/ref checks, unsupported pruning, source re-verification and display status validation. A file cannot contain entries. The viewer derives containment only from recorded ancestor paths; it never derives graph edges. Old inputs without the field remain valid. See atlas's assembly instructions for authoring fields.

Containment uses path depth, with `.` at depth zero: attach recorded ancestors first and place each entry under its deepest recorded ancestor, independently of input order or folder-name length. An omitted root or intermediate folder does not create a synthetic entry.

Overview return state uses the versioned hash with optional `q` (up to 240 characters), `group` (region ID), `available` (ready/missing), `feature` (capability ID), and `area` (region ID), without camera or diagram-selection fields. New links omit `tab`; old `tab=roles|files` values remain accepted and validated but have no UI effect. These entry fields are rejected on other views. Returning through behavior/rules restores filters and the selected feature inside its owner area; legacy feature links without `area` resolve that owner. Area navigation and breadcrumbs create browser history entries. Folder disclosures themselves are local. Diagram keyboard shortcuts are inactive on the overview. Entry components use safe text DOM, existing theme variables and no network fetches.

The Find button and Ctrl/Cmd+K open a modal search only on a usable atlas overview, excluding composition and editable fields when opening by shortcut. It searches capabilities, non-context components and recorded paths. Capability selection closes search, resets filters and opens the capability summary with its card as the return destination; component selection opens its diagram inspector; path selection expands recorded ancestors and focuses the path. The modal has a visible close button, inert background, focus trapping, arrow/Enter navigation and Escape/backdrop dismissal with focus restoration. Leaving the overview dismisses it and releases scroll/inert state. Search never generates pages or executes model requests.

When a restored feature is present in the filtered catalog, focus and immediately bring its card into the viewport; selection alone must not leave it below the visible page. Folder sorting uses the recorded language when the browser accepts it, otherwise a deterministic string order. Unsupported browser locale tags must not interrupt initialization or rewrite the IR language.

Project maps include scoped `subjects` entries for representative capabilities. Each has its own summary, resolved subject identity, question, targets, included/excluded scope, owner node and evidence-backed claim status. Rejected entries are omitted and uncertain entries retain their own badge, independently of the owner. New atlas authoring requires code/config evidence for capability entry locations. Existing label-only behavior targets can be preserved with explicit location evidence; the copyable generation request carries both. Old four-field catalogs remain readable.

Sibling atlas regions have disjoint node membership. Parent membership contains child membership; cycles and unrelated overlaps are invalid. The detailed compound layout nests recorded groups around their actual nodes without inventing invocation edges. Their labels show the group's own status and open its evidence; entering a region shows all members and their immediate neighbors through actual edges. Region navigation and capability search preserve detail reveal, selection, zoom, mobile inspection and Back. Single-node maps need no region or scenario. A catalog is not a playback scenario.

The atlas builder checks supplied behavior identity against the catalog and checks the parent's catalog on return. Only explicitly supplied details are built; other compatible existing files may be linked when they already expose an active return link to this map, but are not rewritten. Missing, stale, incompatible or one-way files remain precise generation requests. Requested pages are all validated/rendered before any destination replacement. Replacements are individually atomic; a filesystem failure may require rerunning the build.

Atlas detail links carry a `s2s-atlas` query parameter containing the parent's versioned hash state. Region, selected item, core/detail mode and finite bounded camera coordinates return through behavior and rules pages without browser storage. The destination always comes from the detail's own validated atlas URL. Incoming state cannot supply a destination or request autoplay; invalid IDs or camera values use the default view and a notice. Ordinary current-view copy links capture IDs and region, while camera coordinates are added only for map/detail round trips.

## Area-based maintainer journey

Atlases with `composition` use the composition/feature overview described below.
This area-selection journey remains the compatibility view for older inputs.

Atlas overview renders one level of responsibility areas before the expandable
capability catalog. Optional `regions[].interface` records inputs, activity and
outputs under the region’s own evidence status; omitted data stays unrecorded.
`parentId` establishes a reviewed hierarchy; `role: support` separates common
support. Area panels remain at reading size on desktop and stack their input/work/
output cells on phones. Boundary rows aggregate only recorded edges by peer,
direction, type and test context; dependency and registration stay distinct from
data transfer. Containment and array order never create edges. Entering an area
shows its immediate children and direct components first, with ancestor breadcrumbs.
The area's previously read interface and connections remain in a secondary
disclosure; uncertain area context opens and retains its visible status.
A component’s single generated capability opens directly; multiple or absent
details use reviewed context.

The global input/result summary is a native disclosure. Optional interface `actor`
names who acts and `entryLabel` describes the next-level content. With an authored
`example`, the heading uses the activity and a small area label; canonical inputs
and outputs sit beside paired request/record/page/selection illustrations. The
example has an explicit illustrative caption and literal-text artifacts, with no
executable author content or network request. Non-confirmed regions withhold the
example artifacts and show their status. Without an example, the existing three
input/activity/output cells remain available. Dependency, registration and test
rows use a secondary disclosure with visible uncertainty, while data transfers
stay in the main reading path. Tiny artifact icons do not create a graph canvas.

A noninteractive reading-stage strip marks area selection, capability selection,
the selected capability's process, and condition/result pictures. Standalone
details omit the atlas stages when no generated atlas link exists. Area actions
preview the kind and count of content they open; connection actions name the peer
area. Generated capability actions open their process. Processing boxes explicitly
open an explanation panel; its rule link names the selected step. Top-level rule
links identify the capability's full rule lesson, independently of node selection.
Return links keep their validated destinations and saved state. The full structure
diagram is labeled as all components/connections and uses a secondary style.

Behavior nodes keep file/line locations and verification status in maintenance disclosures and show their
incoming/outgoing data edges plus linked rules. The rule action carries `s2s-node`
and the validated viewer location in `s2s-behavior` to the paired lesson. The lesson
matches rule-to-node bindings, keeps withheld notices visible, supports showing
all scenes, and uses its own checked behavior URL for return. Existing map return
state is propagated independently. Paths and explicit test evidence remain
available, with no claim of exhaustive impact or passing tests.

## Composition and visible feature flows

`composition.regionIds` selects source-backed architectural groups; `edgeIds`
selects actual relationships whose endpoints are visible in those groups. On the
first screen, show the project's purpose and confirmed overall inputs/outputs
(or an explicit unrecorded notice), followed by the visible capability groups
(with any scope-matched, confirmed `region.interface.example` kept accessible
inside the relevant capability) and then the collapsible `Project composition`
section below as package/service/environment/storage boxes and labeled
connections. This graph describes architecture, not the documentation reading
process. No web-service or external-provider categories are inferred. Rendered
canvas pages include an offline Content-Security-Policy header matching the
no-network contract.

Keep visible prose about the target project's responsibilities, inputs, processing
and results. Omit general instructions for reading or operating the HTML, including
repeated "select a box" and "expand below" paragraphs on map, behavior and rules
pages. Use destination-specific control labels, link styling, focus states and
location indicators. Preserve meaningful analysis limits and missing-data states.
If the target itself generates documents or implements a viewer, describe that
verified behavior as project functionality, without turning it into a tutorial.

The atlas builder's render-only `featureDetails` contains checked public behavior
graphs matching each available capability's subject, language and source snapshot.
Each nested graph is validated as behavior data in its own ID namespace, with no
recursive atlas or source bodies. Inputs cannot author this derived field.

Show one request/result header and a few responsibility boxes per capability on
the project page. In its checked child, `regions` with `role: primary` carry the
reviewed labels, short summaries and detailed `nodeIds`. Validate disjoint primary
membership in behavior/logic graphs; preserve the same groups in paired rules data.
Uncertain groups/members retain their status. Unsupported groups are omitted by
normal claim preparation. Missing summary groups never fall back to a detailed
node-for-node preview.

Only show recorded edges crossing summary groups. Inline a single transfer between
adjacent groups when the representative scenario records it as sequential; display
other boundary relations separately, preserving parallel and dependency meanings.
Card order alone never creates an arrow. Internal steps, error branches and scenario
selectors remain on the detail page.

Summary-box links use the catalog's checked URL and the child's region ID (`item`)
to open its processing list and highlight the matching members. Processing-node
selection exposes data, rules and source locations. Those rules open node-specific
pictures. Preserve the selected capability in the validated atlas return state and
focus its visible heading on return. The full-detail action, legacy catalog, full
graph and file/evidence tools remain available. Stack summary boxes on phones.

The capability's "View all processing" action opens the behavior with
`detail=detail`, displaying all recorded nodes. Label that filter "Main processing"
and "All processing" ("Main components" / "All components" for an atlas), separate
from the concept of a detail page. Keep the existing `core` / `detail` URL values
for compatibility. "All" refers to this page's recorded scope.
