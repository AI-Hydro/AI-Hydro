# Changelog — AI-Hydro VS Code Extension

All notable changes to the AI-Hydro VS Code extension are documented here.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).
Versioning follows [Semantic Versioning](https://semver.org/).

The companion Python package (`aihydro-tools`) has its own changelog at
`github.com/AI-Hydro/aihydro-tools/CHANGELOG.md`.

---

## [Unreleased]

## [0.4.20] - 2026-12-11

The sidebar shows one page at a time: opening a page now replaces the one that was open instead of drawing on top of it.

### Fixed

- **The sidebar shows one page at a time.** Opening MCP servers, Settings or History while another page (for example Hydro Tools & Data Sources, Skills or the map) was open drew both pages on top of each other. The sidebar now tracks a single current page, so opening any page replaces the one that was open, and closing a page that is no longer showing does nothing. Tests: `ExtensionStateContext.test.tsx`.

## [0.4.19] - 2026-12-09

Studio finds and selects a Python on Windows. It used to show "No Python found" unless the Python extension or the AI-Hydro setting pointed at one; it now finds Python on PATH (without running a shell, skipping Microsoft Store placeholders) and in the usual python.org, conda and Homebrew install locations, and picks one automatically when you have not chosen. Interpreters inside the project folder are never picked automatically.

### Fixed

- On Windows, Studio found no Python ("No Python found" in the kernel picker) unless the Python extension or the AI-Hydro setting pointed at one, because the PATH lookup used a Unix-only command. Python is now found on PATH on every system without starting a shell, and Python from python.org, conda/miniconda/miniforge/anaconda and Homebrew installs is listed too. Anything inside the workspace is still never chosen by default.

## [0.4.18] - 2026-12-08

Fixes to Studio's lesson package install found on a real Mac: Install finds a usable Python (your AI-Hydro settings, VS Code's user interpreter, PATH, or the usual conda and Homebrew locations) instead of failing when PATH only has an old Python, and it no longer offers an install that cannot work (for example Manim on macOS); instead it points to an environment that already has the package.

### Fixed

- Studio's "Install into the AI-Hydro Studio environment" no longer fails with "No Python 3.10 or newer was found" on a Mac whose PATH only has Apple's Python 3.9. It now also looks at your aihydro.htmlPreview.pythonInterpreter setting, your user-level Python interpreter setting, and the usual Homebrew, conda, Anaconda, Miniforge and Windows install locations. An interpreter inside the workspace is never used, the confirmation shows the full path of the Python that will create the environment, and when nothing qualifies the message says which Python it found and why it was too old.
- **Studio no longer offers an install that cannot work.** On macOS and Linux, manim cannot be installed from ready-made packages (its pycairo dependency has them for Windows only), yet the lesson card offered to install it and the install always failed, reported as "Couldn't reach PyPI". Studio now asks pip, without installing anything, whether a package can be installed on this computer before it shows the confirmation dialog; when it cannot, the card says so in plain words ("Manim needs system libraries that can't be installed automatically on this computer. Use an environment that already has it, or skip this cell: the lesson works without it.") and no longer offers Install. After a cell fails on an optional package, the card also offers "Use <environment>" for another environment that already has it. Docs: `docs/studio-trust-model.md` (Missing packages), `docs/troubleshooting.md`.

## [0.4.17] - 2026-12-08

Studio checks a lesson's Python packages before it runs and can install missing ones, after a confirmation, into a private AI-Hydro Studio environment. The kernel picker no longer flips between interpreters, and Run uses the interpreter shown. Pre-rendered figures show in full, and cell buttons wrap on narrow panels. Also a dependency security fix (unzipper).

### Added

- **Studio now checks a lesson's packages before it runs, and can install what is missing.** When a lesson lists a Python package (for example matplotlib) that the selected environment does not have, a card above the lesson says so in plain words and offers three ways out: use another environment that already has everything, install the package into a private AI-Hydro Studio environment, or dismiss it. Install asks first in a VS Code dialog that shows the exact command and where the packages come from (PyPI), then installs only from a short built-in list of common hydrology packages into `~/.aihydro/venvs/studio` (wheels only; your other Python environments, the lesson's repository and the AI-Hydro tools environment are not touched), and switches the lesson to that environment when it has everything. A cell that fails because a listed package is missing brings the card back and offers **Explain this error**. The check never prompts, runs only for lessons that may run code in a trusted workspace once Python has been allowed (it says "Run a cell once to allow Python" until then), and can be turned off with the new setting `aihydro.studio.preflight`. The agent is told which packages are missing and not to run pip for them. The workspace's own `.aihydro/venv` is now labelled "Workspace .aihydro/venv". The environment probe in the toolbar now checks the lesson's own list and, like the new check, only runs for a document that may run code. Docs: `docs/studio-trust-model.md` (Missing packages), `docs/troubleshooting.md`.

### Fixed

- **Dependency security fix.** `exceljs` pulled in `unzipper` 0.10, which has a high-severity Zip Slip advisory (GHSA-2756-j7rr-9464). It is now pinned to `unzipper` 0.12.5 through an npm override. AI-Hydro reads Excel files with the non-streaming reader, which does not use `unzipper`, so the affected code path was not reachable.
- **Docs: a video (Manim) cell fails at its `from manim import *` line when Manim is not installed.** The page said the cell still succeeds with a note; it now says what actually happens.
- **Studio kernel picker no longer flips between interpreters.** When the interpreter you had selected differed from one that still had a live kernel for the document, the kernel chip kept switching between the two several times a second. The picker now always shows the interpreter you selected, and Run, Stop, Restart and the environment check all use that same interpreter. A kernel left running on another interpreter is not shown as the current one; it is left alone, so switching back finds it as you left it.
- **Studio shows a lesson's pre-rendered figure in full, and the Ask / Run buttons wrap on narrow panels.** The host boxed every cell output in a 320 px scroll area, so a visitor who had not pressed Run saw only the top slice of the stored chart (or none of it). Figures and images are no longer boxed; only long text (printed output, tracebacks) scrolls inside a capped block. When the output holds a figure, this also lifts a height cap the lesson sets in its own stylesheet (not an inline or `!important` one). At about 480 px the cell header now wraps, so the buttons move to a second line instead of pushing the page sideways. The before/after slider added by `aihydro.compare()` now has an accessible name (the block's `aria-label`, at most 120 characters, else "Compare before and after"). Run, trust and message handling are unchanged. Tests: `aihydroCellBridge.test.ts`, `cellOutputA11y.test.ts`.

## [0.4.16] - 2026-12-07

Studio lessons from the official Module Marketplace can run code after a SHA-256 check and one consent per course, and each runnable cell gets **Ask AI-Hydro** (and **Explain this error** when it fails), which is implemented but not yet evaluated. Also: a lesson can no longer pass its own events off as kernel results, cell run results are announced to screen readers, a first course install on a clean profile works, an installed Learning Pack reopens without reinstalling, and the Learn chrome states draft and review status honestly. Requires the Modules catalogue that lists `files[].sha256`.

### Added

- **Ask AI-Hydro about a cell, and Explain this error** (ADR-010 Amendment 1, step 3). Implemented, not yet evaluated: no measurement says how well the agent answers. Each Python cell of a document that may run code has an **Ask AI-Hydro** button, and a failed cell also has **Explain this error**. Studio asks you to confirm first. With a chat open (idle or running) the question is only added to the chat box; nothing is sent, cleared or stopped, and `startPreviewAgentTask` no longer clears the chat. With no chat open a new chat starts. The host records the code the kernel ran (8 kB cap) and the traceback tail (4 kB), writes them only from kernel/host events, and sends the agent a fenced block marked as data with ids, status, code around the error line, the last 1,200 characters of traceback and the last 300 of output, at most 3,800 characters, only when it changes. It holds no titles, lesson text or quiz answers. New setting `aihydro.studio.agentContext` (default on) turns the automatic block off. A static, unsigned or read-only document gets no button and the host refuses the request. The lesson-text tool is not in this release. Tests: `StudioContextForTask.test.ts`, `startPreviewAgentTask.test.ts`, `handlePreviewAsk.test.ts`, `PreviewSessionService.test.ts`, `studioRef.test.ts`, `askCellBridge.test.ts`, `HtmlPreviewView.test.tsx`. Docs: `docs/guide/html-preview.md`, `docs/studio-trust-model.md`, `docs/html-preview-cells.md`.
- **Curated marketplace courses and modules can run, after a hash check and one consent** (ADR-010 Amendment 1, step 2). A new host-assigned trust source `marketplace` applies only to files installed from the official marketplace whose on-disk bytes still equal the SHA-256 the Modules index listed at install (`files[].sha256`), re-checked on every open and every cell run. Consent is a single prompt per course or standalone module ("Run code from this course? It runs Python on your computer, like a notebook from GitHub, and lets you send this lesson's cells and errors to the AI-Hydro agent." with Run code / Keep read-only), stored in host storage (`ExtensionContext.globalState`, never a file under `~/.aihydro`, which the agent's file tools can write) together with the index hashes verified at install, and bound to the index `content_sha256`; it also stands in for the per-document Python prompt for that course. An update that changes `content_sha256` asks again ("This course was updated. Run code from the new version? It runs Python on your computer and lets you send this lesson's cells and errors to the AI-Hydro agent."). VS Code Workspace Trust and the `never` setting still apply (an untrusted workspace never prompts or records consent).
- Trust bar for marketplace content: "Read-only until you allow code." with a **Run code…** button; on a hash mismatch "This lesson changed on disk since it was installed, so its code will not run. Reinstall it from the marketplace." Learning Pack messages and verification are unchanged.
- **Open an installed Learning Pack without reinstalling it.** After VS Code restarts, the only way back into an installed course was to run Install again and get a no-op. New command **AI-Hydro: Open Installed Course** (`aihydro.learningPacks.open`) opens the pack straight away when one is installed, shows a picker when several are, and says so and offers **Install Learning Pack** when none is. The Studio empty state has a matching **Open an installed course** button. It reuses the existing registry, the existing course-progress store and the single Studio panel, so the course reopens at the module you left off; nothing new is stored or installed. The button calls a new argument-free host action, `openInstalledLearningPack`, which takes no path or pack id.

- **Release gate met.** ADR-010 Amendment 1 required a review control on what is merged into AI-Hydro/Modules before marketplace execution ships. The Modules default branch now requires one approving code-owner review, and a new push dismisses earlier approvals (ruleset `protect-main`). Repository admins can bypass it only through a pull request.
- **Cell run results are announced to screen readers, and figures get real alt text.** Each cell has a small polite live region (`role="status"`, `aria-live="polite"`) beside its output that says in plain words when a run starts, finishes, fails or is denied ("Cell c1 failed with an error."); the output itself is not re-announced. Figure alt text comes from `data-aihydro-alt` on the cell, else "Figure from cell <id>" (it was always "figure"). The kernel result carries image bytes only, so there is no figure title to fall back on. Tests: `cellOutputA11y.test.ts`. The axe checks in the real-panel specs are not part of this change.

### Changed

- The `unverifiable` trust bar reads "Reinstall it from the marketplace to verify it." and no longer offers the Learning Pack button or clause (a pack may not exist for that course). Installing without a usable index hash, or with the index unreachable, now says so ("Installed read-only: ..."). `installCourse` refuses a manifest whose `courseId` differs from the requested course. Marketplace consent and verified hashes are keyed by `course:<id>` / `module:<id>`, so a shared module id never shares trust.
- **Learn chrome states review and edition honestly: "Draft — AI-assisted review only" replaces "Official" where no human has reviewed the content.** This matches the AGU ED003 limits wording ("The content is Draft; it has had AI-assisted review, and independent human review is pending"), which the product did not yet say.
  - **Catalogue card.** `CourseCatalogItem` carries a new `scientific_review` string, read from `certification.scientific_review` (fails closed: only a reviewer plus a date, or "reviewed", "approved" or "human-reviewed", counts; "pending", "requested", "TBD" and every other value mean "no human review"). When it is empty the card shows the "Draft — AI-assisted review only" chip and suppresses the "Official" and "Reviewed" trust badges, whatever the catalogue's `trustLevel` says; a Community or Local badge still shows beside the chip. The Modules metadata (`trustLevel: "official"`) is not changed. Trust-badge colours now come from the chrome theme tokens, so they follow the VS Code theme. Proto change: `scientific_review = 32` (descriptor set regenerated).
  - **Course header.** Only a "Draft" badge is shown: for a course or module with `status: draft` (matched case-insensitively, so the book's `Draft` works) and for every installed Learning Pack, since none records a human review; its tooltip says whether the cause is the author's status, a development build, or no recorded review. `reviewed` and `canonical` in `course.json` are the author's own word and are not shown as badges. The header carries no edition or version chip (dropped per ADR-010 as edition-centric); the extension passes only the pack build kind, used for the development-build tooltip. The extension reads the build kind from `provenance/provenance.json` after the integrity check passes; a missing or malformed file only drops the development-build tooltip reason. The status UI is re-applied from PR #52, which this supersedes.
  - **Research Gallery.** The same rule applies to gallery items: an `official` or `reviewed` item with no positive human-review attestation shows "Draft — AI-assisted review only" instead of its trust label, using the same fail-closed `scientificReviewOf`. The trust filter becomes a source filter ("AI-Hydro", "Community", "Local"), and the hex trust colours are replaced by chrome theme tokens. Community and Local keep their provenance labels. The host passes a new `scientificReview` field with each gallery item; Items without a recorded review show the Draft chip; the attestation is publisher-supplied and not verified by AI-Hydro.
  - Tests: `CourseHeader.test.tsx`, `CourseCardReview.test.tsx`, `useCourseStatus.test.ts`, `scientificReview.test.ts`, `runtimeIntegration.test.ts`; `chromeTheme.test.tsx` now sweeps the Draft chip and trust-badge tint pairs (>= 4.5:1) under Light Modern, Dark Modern, Dark HC and Light HC.

### Fixed

- **A lesson can no longer pass its own events off as kernel results.** A trusted document that claimed `source: "kernel"` (or `"host"`, `"agent"`) was recorded as such, and its `cell.error`, `cell.registry` and run events reached `preview_get_state`. The host now accepts only the sources the webview really sends (`user`, `system`, `bridge`; compared after Unicode normalisation, trimming, lowercasing and removal of invisible characters) and records anything else as `bridge`. A relayed `cell.registry` entry sets only a cell's id and language. A cell's `lastError`, error and run status, `lastRunMs`, and the `recent_errors` list come only from `kernel`/`host` events (`runArtifactCode`); relayed run and error events stay in the event history as `bridge`/`user`/`system` records. Tests: `PreviewSessionService.test.ts`, `previewMessageGuards.test.ts`.

- **Studio course-view chrome follows the VS Code theme (light, dark, high-contrast dark, high-contrast light).** Covered: course header, course navigator, kernel chip, cell toolbar, the Files sidebar (capability badges, selected-row text, "Remove all?" confirm, load toast, drop zone), the Edit Mode ribbon, the comments sidebar and the unsaved-edits modal. Their colours were a dark-only palette (`#00DDFF` course title 1.64:1, `#4ade80` completed marker 1.74:1, kernel "Ready" 1.86:1 on a white editor). They are now per-theme-kind tokens (`--aihydro-chrome-*`) published from the webview body theme class, so a theme switch needs no re-render. Not covered: the preview bar's `--vscode-charts-*` status text, lesson documents (lessons own their body) and the cell bridge.
  - **Dark themes keep their previous values except where the new contrast sweep found a failure.** Changed dark values: kernel busy dot `#0e70c0`→`#1a7fd4` (2.9:1), kernel idle dot `#555`→`#6e6e6e` (2.0:1), kernel idle label `#777`→`#8a8a8a` (3.9:1), kernel stopped label `#888`→`#8f8f8f` (4.3:1 on its tint), module durations, locked numbers, authors, version and hours now use a fixed `#a8a8a8` description colour instead of VS Code's description colour at 60-70% opacity (the opacity was dropped because it cannot reach 4.5:1 in light themes), the "Saving…" label `#94a3b8`→`#aab7ca`, and the Reset button now has dark text (`#1f1f1f`) on `#f48771` (white was about 2.3:1).
  - **Selected Files row**: its path/meta text is now the VS Code list selection foreground at 78% (it was fixed white at 70%, nearly invisible on Light Modern's light grey selection `#E8E8E8`, verified against the theme source), without the extra 70-80% opacity; the capability badges for executable and signed-pack documents are lifted slightly in dark themes (`rgb(120,200,130)`→`rgb(135,215,145)`, `rgb(200,160,240)`→`rgb(215,175,250)`, static grey `rgb(170,170,170)`→`rgb(190,190,190)`) so they clear 4.5:1 on both the active and inactive selection backgrounds.
  - **Decision: Reset and the workspace-not-trusted banner use fixed per-kind colours** rather than `--vscode-errorForeground` and `--vscode-editorWarning-foreground`, because those VS Code colours are about 3:1 on white in Light Modern. The "Remove all?" text and load-error toast use a per-kind error colour (dark keeps the VS Code variable with the old fallback).
  - Tests: `chromeTheme.test.tsx` asserts >= 4.5:1 for text and >= 3:1 for indicators under representative Light Modern, Dark Modern, Dark HC and Light HC values, against both the editor and the sidebar background, including the chrome description-text colour over every tint it is painted on (VS Code's own description colour is checked on the plain backgrounds), and checks that no component keeps a dark-only literal.
- **`aihydro.scene3d` hardening (Studio / HTML Preview).** A page-declared poster or a visible message replaces a blank canvas when WebGL or three.js is unavailable; untrusted documents get an explicit "3D unavailable" message and still no helper. The scene is redrawn on demand instead of every frame (dragging works under reduced motion), the pixel ratio is capped at 2, a lost WebGL context is rebuilt when the panel is shown again, and renderer, geometries, materials and textures are disposed on teardown. Repeated calls on one canvas supersede the earlier scene.
  - **Behaviour change:** `ctx.stop()` now stops animation only (on-demand redraws still work); use `ctx.dispose()` to release the scene. After context recovery or a repeated call the canvas element may be replaced, so use `ctx.canvas`.
  - **Theme interaction:** the stage colour follows the theme only while `scene.background` is still the bridge's own object (a background set in `setup` is left alone; `keepBackground: true` opts out), `onThemeChange(ctx, kind)` runs on each change and a change redraws the on-demand canvas, and `aihydro.theme.onChange` now returns an unsubscribe function. Bind canvas listeners through `ctx.canvas` inside `setup`: recovery replaces the canvas with a `cloneNode(false)` clone.
- **A first course install on a clean profile no longer fails.** `installCourse` wrote `~/.aihydro/modules/installed.json` without creating the folder, so the marketplace showed `ENOENT ... installed.json` and installed nothing until some other install had created it (`installModule` already did). It now creates the folder first. Test: `installCourse.test.ts`.
- **Marketplace labels no longer say "unsigned".** Cards read "Catalogue lesson" / "Catalogue course" and the sidebar reads "Catalogue lessons are checked against the Modules index and stay read-only until you allow code." (the index lists a SHA-256 per file since ADR-010 step 2; with no hash or a mismatch the lesson stays read-only). Tests and DECISIONS.md updated.

### Tests

- **Real-panel end-to-end for the public Modules course** (`src/test/e2e/studio-modules-course.test.ts`, `@phase1-modules`, run in `studio-vsix-e2e.yml` against the packaged VSIX and in the general e2e job in the development host). Four real lessons of AI-Hydro/Modules "Introduction to Hydrology" (byte-for-byte, pinned to a Modules commit in `src/test/fixtures/modules-course/provenance.json`) are installed through the Module Marketplace by the product's own installer, which checks every file against an index built from the served bytes. A test-only extension (`src/test/e2e/fixtures/net-redirect-extension`, loaded only when a spec sets `AIHYDRO_E2E_NET_REDIRECT`) sends the two marketplace hosts to a local server, so nothing leaves the machine. Covered: finding a lesson in the Modules tab; install read-only with "Run code..."; declining the one prompt; locked lessons and Next until prerequisites are completed; one consent for the whole course (later lessons run with no second prompt); a lesson changed on disk refuses to run (at run time and when opened) with the mismatch message; slider, live Python on CAMELS flow and baseflow cells (needs `AIHYDRO_E2E_PYTHON`); a checkpoint that gives feedback and, when complete, marks the lesson complete in course progress and the course header.
- The spec installs the first course on a profile with no `~/.aihydro/modules` folder and fails if that install reports `ENOENT ... installed.json` (the defect it first found, fixed above).

---

## [0.4.15] - 2026-11-24

Lessons follow the VS Code theme (light, dark and both high-contrast themes) instead of being forced dark. Pairs with the Modules catalog update that moved reading-a-hydrograph and watershed-runoff to 0.5.0 on shared theme tokens and raised the evapotranspiration-budyko 0.1.1 axis contrast to 3:1; other modules keep their own styling.

### Changed

- **Lessons follow the VS Code theme instead of being forced dark.** The Studio preview used to paint every `.aihydro-module` page with a dark gradient whatever the VS Code theme. It now tells the lesson which theme is active: an inline script injected right after `<head>` of every lesson document (static documents, trusted documents and installed signed packs; no network, allowed by the installed-pack CSP) sets `data-aihydro-theme="light|dark|hc-dark|hc-light"` on `<html>`, derived from the webview body classes, and updates it live (postMessage, no reload) when the theme changes. Documents opened outside Studio carry no attribute and should fall back to `prefers-color-scheme`. Contract: `docs/vision-2040/findings/theme-contract-2026-11-24.md` in the platform workspace.
  - **Shell colours are zero-specificity and token-driven** (`--hy-*` fallbacks per kind, `:where()`), so a lesson that styles its own body keeps its own look (all current modules, which remain dark until they are migrated) and one that does not follows the host theme. The `.aihydro-*` component classes (steps, callouts, cells, quiz, buttons, status colours) use the same tokens; hard-coded dark tints and bright status colours were replaced.
  - **Token set** from the module theme study: light, dark, high-contrast dark and high-contrast light. Unit tests measure WCAG contrast (text 4.5:1, body 7:1, axes/outlines/series 3:1) and colour-vision-deficiency separation (Machado 2009 simulation, CIE L*a*b* delta E >= 10 for the light and dark series).
- **Bridge defaults fixed (`window.aihydro`).**
  - `aihydro.plot` no longer defaults to three near-identical cyans (delta E 2.7 under deuteranopia, below the 10 floor). It uses the CVD-checked series for the current theme, token-driven font, grid and axis colours (the old light-blue font was 1.26:1 on white), merges an author's partial `font`/`xaxis`/`yaxis`, and re-themes in place with `Plotly.relayout` on a theme change.
  - `aihydro.scene3d` uses white, untinted lights (the cyan lights tinted colour maps) and a stage colour from the theme; the background updates on a theme change and authors get `onThemeChange(ctx, kind)`.
  - New `aihydro.theme` (`kind()`, `color(name)`, `series()`, `onChange(cb)`) for lessons that draw their own canvases and SVG.

### Tests

- `themeSignal.test.ts` (signal mapping, injected script behaviour and CSP compatibility, token contrast, CVD separation, no forced-dark regression), `HtmlPreviewView.test.tsx` (script present for static documents and installed packs, live push without reload, late request), and an e2e check (`@theme`, runs with the Phase 0 runtime suite) that the standalone module renders light under Light Modern and dark under Dark Modern.

---

## [0.4.14] - 2026-11-24

First Marketplace release since 0.3.0 (the Marketplace listing is 0.3.0; 0.4.1 to 0.4.13 were never published there). Everything in 0.4.1 to 0.4.13 below ships with this version.

### Changed

- **Browser tool dependencies upgraded** (`puppeteer-core` 25, `puppeteer-chromium-resolver` 25, `@puppeteer/browsers` 3): clears every high production advisory, so the production-bundle audit baseline is now empty. A live headless-browser launch with puppeteer 25 is not covered by automated tests.
- **Marketplace listing and README:** categories now describe the extension (AI, Chat, Data Science, Machine Learning, Visualization, Education); `bugs` link added; README installation section leads with the Marketplace and the managed tools environment, quotes pip extras (`pip install "aihydro-tools[all]"`), reports the current tool count (184 in aihydro-tools 2.12.0), drops the removed `setup_mcp.py` step and the model-version table, and labels example sessions as illustrative.

## [0.4.13] - 2026-11-09

### Added

- **Local MERIT-Basins rivers in the map (basemap slice B2, extension half).** When `$AIHYDRO_HOME/merit/tiles/rivers7X.pmtiles` exists (built with aihydro-watershed's `build_merit_river_tiles`; that builder is on watershed main at 2fcd886 and is not yet released to PyPI, so a released aihydro-watershed cannot produce these archives yet), the map draws it above the streamed GEOGLOWS rivers from zoom 3. Width and colour come from upstream area (rule W1, S1/S2 ramps), all five area-band layers (`rivers_z0` to `rivers_z11`) are drawn, and a click on a reach shows COMID, upstream area (km2; "not recorded" when the tile has none, never 0), Strahler order, length, region, the source database name and sha256, the tile file name and sha256, the verification state, the licence line (plus the licence note when the sidecar has one) and the citation.
  - **The host reads the bytes.** The webview names an archive by id and asks for byte ranges (`aihydro-tile-range`); the host maps ids to files it validated, never takes a path, caps a read at 8 MiB and replies with an `ArrayBuffer`. No webview resource root, CSP entry or network host was added.
  - **An archive is offered only with a valid sidecar** (schema version 2, file name and size match, both sha256 values, a credit line containing "CC BY-NC-SA"), as a regular file (symlinks refused, real path inside the tiles directory). A background sha256 check upgrades it to "sha256-verified" or withdraws it with a note.
  - **Credit and exports.** "Rivers: MERIT-Basins, Lin et al. 2019, CC BY-NC-SA 4.0" shows only while MERIT features are drawn in view. An export lists it whenever the layer is enabled and its manifest gains `licences` and `nonCommercialShareAlike`. The basemap panel has an on/off switch and shows why an archive was not offered.
  - **Layer order:** MERIT is drawn where an archive has river features in a tile, GEOGLOWS elsewhere (a GEOGLOWS tile is skipped when a MERIT tile exists at the same z/x/y; a tile on an archive's edge shows MERIT only).
- Review fixes: the MERIT layer refetches when its archives change (no stale tiles on screen or in exports); exports record each enabled archive and warn until its sha256 is verified; the streamed rivers are skipped only in interior MERIT tiles and drawn faintly beneath MERIT on seams; a read is refused if the file changes while it is read; a sha256 check that could not run is shown as such; a tiles directory created after the map opened is noticed.
- The range-fetch source for the streamed tier refuses a 206 reply longer than the range asked for (an old VS Code answered with the whole file).

### Tests

- **Studio contract end-to-end spec (G12), test-only.** `src/test/e2e/studio-course-contract.test.ts` drives the installed Studio through the real panel over the Hydrologic Modeling book's prerequisite graph (module IDs, titles and prerequisites copied into `src/test/fixtures/learning-pack/hmfp-course-graph.json`; module bodies are placeholders, not book text), executable cells, interruption and ordinary documents. It runs against the development host and, in the Studio VSIX End-to-End workflow, against the packaged VSIX on Ubuntu, macOS and Windows (skipped where no interpreter is configured; the VSIX job requires it). No shipped code changed. The 20-run repeat per OS is workflow run 42619911445.

Known limits: the extension host reads `AIHYDRO_MERIT_DIR` / `MERIT_DATA_DIR` / `AIHYDRO_HOME` from its own environment; if those are set only for the tools server, the map looks in another directory. The tile format may still change in review of aihydro-watershed#21; names live in `src/shared/map/meritTileContract.ts`. Not exercised in a real VS Code build (see DECISIONS.md): B2's host byte-range transport has not been run in a real VS Code session with a MERIT archive; the CI installed-VSIX jobs do not load one, so it is covered by unit and component tests (including a real-file test) only. B2 reads local files and needs nothing from the tools server API, so the tools requirement stays `aihydro-tools >=2.8.2,<3`; G12 changes no shipped code.

## [0.4.12] - 2026-11-09

### Added

- Licence notices for every npm package compiled into the extension and webview bundles, generated at build time from the bundlers' records: `dist/THIRD_PARTY_LICENSES.txt` and `webview-ui/build/assets/THIRD_PARTY_LICENSES.txt`. Covers JS modules, CSS and copied fonts (codicons, Azeret Mono under OFL-1.1, Tailwind). Previously only the verbatim vendored Plotly and three.js files were covered. Packages that ship no licence file carry upstream text fetched with its source URL, or a statement that upstream publishes none. A build fails when a newly bundled package has no licence text or a copyleft-only licence that has not been decided. The VSIX check now requires both files. See `scripts/third-party/README.md`.

- **Vector rivers on the Hydrology default basemap, in both themes and at every zoom (design `docs/vision-2040/findings/hydrology-basemap-2026-11-08.md`, slice B1).** Builds on #171 (it replaces the interim "no rivers in the dark theme, none below zoom 7 in light").
  - **GEOGLOWS v2 streams** (CC BY 4.0) are streamed from GEOGLOWS's public S3 PMTiles archive (about 2.4 GB, read only by HTTP range requests; only tile requests leave the machine). The reader (`pmtiles` 4.5.0, BSD-3, plus the non-worker `@loaders.gl/mvt` already used by deck.gl) needs no worker and no CDN. The webview CSP already allowed `connect-src https:`, so no host was added. A server that ignores `Range` is refused without downloading the archive, and an archive that changes under an open map stops with a Retry message.
  - **Width and colour show Strahler order, not upstream area:** the published tiles carry only `riverId` and `strahlerOrder`. Order stands in for log area (0.6 to 4.2 px), and the zoom bands thin the network by order (order 9+ at world scale, everything from zoom 8). Palettes are the design's S1 (light) and S2 (dark), single-hue and monotone in lightness, so CVD-safe.
  - **Bundled Natural Earth 1:50m rivers and lakes** (public domain, 287 KB raw, 103 KB gzipped; built by `scripts/basemap/build-natural-earth-hydro.py`) draw below zoom 3, lakes draw to zoom 6, and the whole bundled tier is the offline fallback. When the stream is unreachable the map shows an alert ("Vector rivers (GEOGLOWS): River tiles could not be loaded ... Showing the coarse bundled Natural Earth rivers instead") with Retry imagery and stops requesting river tiles until Retry.
  - Low-zoom density is uneven because the GEOGLOWS archive thins its dense tiles (the east of the US looks sparser than the west at zoom 4). Rounded caps and joints draw from zoom 6 only, and the reader keeps 128 decoded tiles so a theme switch or a pan back does not refetch. Privacy: PRIVACY.md now lists the map tile providers and what each can see.
  - **One set of labels:** the rivers carry no labels of their own; the base map's names are the only ones.
  - **Credits:** "Rivers: GEOGLOWS ECMWF Streamflow Service (CC BY 4.0)" in the map credit once its tiles load, "Natural Earth (public domain)" when the bundled tier is on screen, and both in map exports.
  - The USGS raster overlay is kept as the optional **Gray + USGS rivers (US, light theme)** basemap.
- Screens `map-rivers-world`, `-conus`, `-regional`, `-local`, `-border` and `-offline` (light and dark). The harness answers the GEOGLOWS host with a **synthetic** PMTiles archive (`webview-ui/src/components/map/rivers/testing/pmtilesFixture.mjs`: Natural Earth trunks plus seeded random-walk tributaries, never real GEOGLOWS data), so no network is used and the screens are stamped FIXTURE.

- Screens `map-basemap-hydro-z13-hole`, `map-basemap-hydro-gap`, `map-basemap-hydro-border` and `map-basemap-hydro-border-wide` (light and dark, offline fixtures), and unit tests for the parent-tile fallback, the coverage feather and the overlay's theme and zoom rules.

### Changed

- `jschardet` (LGPL-2.1+, character-encoding detection) is no longer compiled into `dist/extension.js`; it ships as a separate, replaceable module in `node_modules/jschardet` with its source and licence, as LGPL expects.

- **Tools requirement widened to `aihydro-tools >=2.8.2,<3`** (was `~=2.8.2`), so the managed environment accepts the released tools 2.9. The floor stays 2.8.2, the managed environment directory stays `venvs/tools-2.8` (an existing healthy one is adopted; Repair upgrades it within 2.x).

### Fixed

- **Hydrology basemap (design `docs/vision-2040/findings/hydrology-basemap-2026-11-08.md`, slice 1).** Interim regression, stated plainly: **in the light theme USGS rivers now show only from map zoom 7 (tile zoom 8) up, and the dark theme has no river overlay at all** until vector rivers land. Below that zoom you see the Esri gray base alone. The trade removes four visible defects:
  - **"UNITED STATES" drawn twice.** Neither raster is label-free (the old catalogue comment was wrong): Esri Gray Canvas has baked-in country and state names, and USGSHydroCached has its own country names (to z5), state names (z7) and river names. The USGS overlay now starts at tile zoom 8, so the two sources never carry the same label at the same zoom (USGS draws river and water names, Esri draws state and place names).
  - **Blobby labels, opaque light-blue sea and lakes on the dark theme, and a speckle of thousands of small light-blue lakes over Minnesota.** The overlay is cartography for a light map, so it is drawn in the light theme only.
  - **A hard seam at the overlay's northern coverage edge** (Lake Manitoba cut in two at 50N). Overlay tiles that straddle the edge fade out over their last 48 px.
  - **False "tiles unavailable ... no coverage at that location".** The USGS cache has holes inside its declared coverage (tile zoom 13 across much of the northern US). On a 404 inside coverage the map draws the nearest coarser tile (up to 3 levels, never coarser than tile zoom 8, so a fallback cannot bring back the doubled names), cropped and scaled up. Sibling tiles share one parent fetch, and a confirmed gap is remembered for 60 seconds. Tiles drawn this way count as loaded and show no toast; the count is kept as tile-health detail (`data-tile-detail` on the map stage). A gap no ancestor can fill still gets a quiet note: "N tiles are not available from the provider here".
- Map exports credit the overlay whichever theme was drawn.

## [0.4.11] - 2026-11-08

### Layers file watcher follow-ups

- A file the map's page cannot get parsed (no answer from the page three times in a row) is marked unreadable ("The map did not finish reading this file", on every layer of that file) and is asked about again only after the file changes or the panel is shown.
- Where the page cannot hash the bytes it fetched (`crypto.subtle` missing), it replies "could not verify", nothing is parsed or updated, and the layer says the page could not verify the file (no retry).
- A watcher event spelled in another case than the layer's path still reaches the layer on macOS and Windows; two files differing only by case stay two files.
- A file in an open folder that `files.watcherExclude` hides from the workspace watcher gets its own non-recursive folder watcher.

## [0.4.10] - 2026-11-07

### Layers slice 2: a layer follows its file (the watcher replaces Reload source)

Design: `docs/vision-2040/findings/layers-design-2026-11-02.md` (section 7 Slice 2 and the Addendum).

### Added

- **A layer with no run follows its file.** A watcher on the file (the Project files watcher inside open folders, one non-recursive folder watcher outside them) updates the layer in place when the file changes: same id, name, style, visibility and place in the stack, and no camera move. The host reads the file once, hashes it, and the map parses exactly those bytes (`src/core/map/mapFileWatch.ts`, `refreshFromFile.ts`). The drawer keeps a lasting line, `Updated from the file on disk at <time>.`
- **A layer with an evidence link never changes by itself.** Any of `_run_id`, `study_id`, `tool` or `claim_id` stops auto-update: the layer gets `source_changed` (a warning icon, `The file changed after this run. The map still shows the run's result.`) and **Use new file**, which asks once, then replaces the content and removes the link. A layer that holds no saved copy says the map draws the file as it is now.
- A version that will not parse is tried once more after one second (a writer may be mid-write), then the layer says `Could not read the new version: <reason>. Showing the last good copy.` A file that is gone says `File not found: <path>. Showing the last loaded copy.`; delete-then-create and save-by-rename are waited out and never show as gone.
- The look runs when the map opens (after the layers are restored) and whenever the panel is shown again (`onDidChangeViewState`), so a dropped watcher event is repaired by the next look. It also finds a file that changed while VS Code was closed, including the file of a tool's layer with an absolute path (the layer now records its size and time when the tool pushes it).
- Never: reveal or open the panel (a check that finds it closed waits), watch a path the map may not load (`authorizeMapPath` with purpose `load`: a scene's path gets no watcher), or keep an older parse or preview of a file after the layer took a new version (the page drops its cached parse when the layer's size, time or hash changes, and the host drops the stored preview).
- Screens: `map-layers-run-changed`, `-run-changed-confirm`, `-run-changed-no-copy`, `-file-updated`, `-file-unreadable`, `-file-missing`, `-file-changed-manual`.

### Changed

- New content under a link that is not a run (a study, a tool, a claim) now takes that link with it when the user chooses the new file; before, only `_run_id` did. New content also drops the preview made from the old content.
- `FileScanner` reports every raw watcher event to listeners (`onFileEvent`); `Controller.refreshMapLayerFromFile` applies a refresh without a selection or focus event.

### Removed

- **Reload source**, the `aihydro-source-file-saved` webview message, `VscodeMapPanelProvider.notifyFileSaved` and the save hook in `extension.ts`. Saving a file in the editor reaches the map through the same watcher as any other write.

### Not in this slice

Raster layers are flagged, not re-read in place. A file outside the open folders that was loaded in an earlier session is not watched or flagged until it is added again (the grant is per session); its drawer says `Not watched: ...`. The Windows watcher was not run.

### Layers slice 3: Open run and Show on map are findable

Design: `docs/vision-2040/findings/layers-design-2026-11-02.md` (section 3, and the Addendum, which overrides the body: a file reads `Not linked to a run` and a run is shown only on a layer that carries `_run_id`).

### Added

- **A Run line is the first line of every layer's drawer**, above Opacity: `<tool> · run <id>` with an **Open run** button, `Run <id>. No study recorded, so it cannot open here.`, or `Not linked to a run`. The run is read from `_run_id` and nothing else: no tool name, folder, file name or path makes a run.
- **Open run is always in the row menu.** Without a run it is shown off with the reason (`Not linked to a run`, or `No study recorded`), so the action can be found before it can be used. This reverses the old rule that a layer without a run showed no Open run item.
- **A history icon on Results rows** whose study and run are both recorded, which opens the run.
- **Show on map from the run's side**: a globe on the claim chip itself, `No map layer from this claim's run.` in the claim details when there is none, and `Show on map (N)` or `This run has no layer on the map.` on the selected run in Replay (the Replay panel now answers `aihydro-show-on-map` too).

---

## [0.4.9] - 2026-11-06

### Fixed

- **Opening a course module no longer reloads the whole Studio shell and replays every document opened before it.** Each installed Learning Pack module lives in its own directory, and the shell treated every new directory as a new webview resource root. A new root reloads the shell, and the reload re-sent every registered document (about 1.9 MB each for the Hydrologic Modeling book) to it, so the data moved between the extension host and the webview grew with the square of the modules opened: 805 documents pushed over a 12-module walk of the shipped 0.4.7 build, one shell mount per module. On a small machine this starved the VS Code window ("CodeWindow: recovered from unresponsive") and replaced the document being opened, which the book's real-panel run showed as an empty output, a missing cell frame or a missing Run bridge at module 4 to 10. A root that lies inside another root is no longer a root of its own (it grants nothing extra), and a pack's root is also granted in its macOS OS-alias spelling (`/var` for `/private/var`, `/tmp`, `/etc`) so it contains its documents there; that spelling is re-verified against the real root each time and no user-writable link is ever followed. The same walk now pushes 47 documents and mounts the shell twice (one local run per build; console JSON in `docs/evidence/studio-large-course-2026-11.json`). New real-panel test `studio-large-course.test.ts` (`@phase1-large-course`) opens twelve 1.9 MB synthetic modules in sequence and bounds shell mounts, documents pushed, live frames, memory and window stall. The state snapshot no longer carries documents the shell already holds (`getHtmlPreviewStateSince`: the shell lists the id and content hash it holds, the host leaves out the HTML of a match, and an item whose hash differs is sent in full): over 24 modules the snapshots carried 3414 MB of HTML before and 6 MB after, and the JavaScript heap retained after a forced collection grew by 3.8 MB per module instead of 7.5 (one local run per build, `docs/evidence/studio-large-course-2026-11.json`).

---

## [0.4.8] - 2026-11-05

### Layers slice 1: Project files (Load, Unload, Remove from list)

Design: `docs/vision-2040/findings/layers-design-2026-11-02.md` (section 5 and the Addendum, which overrides the body where they differ). Owner chose the moving-row version on 2026-11-05 (`DECISIONS.md`).

### Added

- **Not on the map**, one collapsed section below On the map, header `Not on the map · N files`. Each project file appears once: under On the map as its layer row, or here. **Load** moves the row up and **Unload** moves it down; a file is never in both. After either, the moved row is marked for a moment in its new place (an outline that also reads without motion; the fade only when motion is allowed), and the status line says where it went. A project file's row on the map shows its folder path on hover.
- Inside it: folders (collapsible; a root row per folder in a multi-root window), size on every row, a filter above 10 files, virtualised with `react-virtuoso`, free height with room for at least five rows. Load asks first above 20 MB, says `Loaded <name>. It moved up to On the map.` with a **Zoom to** link, and fits the camera when the map was empty. A failed load keeps its row and offers Retry.
- **Remove from list** (row and folder menus, `Remove N matches` from the filter, `Unload and remove from list` on an On the map row) with **Undo** in the status line and **Removed from list (N)** with Restore and Restore all. It hides a file or folder on this machine, stored per project in `globalState` as a folder hash plus a relative path (never an absolute path), and never touches the file. New RPCs `removeFromFileList`, `restoreToFileList`; a static test and a byte-for-byte test assert no file is ever deleted. When the scan stops at its limit, the section says Remove from list does not bring in files beyond it.
- **Unload** keeps name, style, opacity and place in a sidecar file (`map_unloaded_layers.<hash>.json` in `AIHYDRO_HOME`), not in the layer catalog. It keeps no run link. New RPC `unloadMapLayer`; `addWorkspaceGeoFile` gives the settings back.
- **File scope.** `.aihydro/` is excluded; `files.exclude` is merged; the section shows `N folders skipped` and symlink counts; one project identity across a multi-root window; `.json` is judged from its first 8 KB; watcher events and `files.exclude` changes are batched; the scan stops at 5,000 files and says `5,000+`. `.tif`, `.tiff` and `.kmz` are listed and load through the map panel. The host decides which listed files are on the map by real path (`loaded_layer_id`), so a symlinked folder or `/var` against `/private/var` is not shown as loadable.
- **`authorizeMapPath`**, the one check for every path the map panel opens, reads or adds to its resource roots; `sendFileUrisToMap` uses the path it resolved. `aihydro-map-load-project-file` accepts only a file of the current scan (no `..`, absolute or drive paths, a listed type). Converted layers (KMZ and others) are written beside the source's own folder under `.aihydro/map-derived`, named with a short hash of the source path, skipped when unchanged, never over another source's provenance, never over an artifact with no provenance, and never through a symlink out of the folder.
- Screens: `map-layers-files-empty`, `-three`, `-collapsed`, `-many-filter`, `-removed-undo`, `-large-confirm`, `-multi-root`, `-just-loaded`.

### Changed

- The group "Your files" is **Files** and says `Not linked to a run` (was "No run record").
- The row menu says **Rename on map** and **Open file**; a file that is in the project list offers **Unload** instead of Remove layer. A layer with no such file keeps **Remove layer**. **Reload source** is unchanged (Slice 2 replaces it).
- The Add menu no longer has "From this workspace (N)"; the Not on the map section replaces it.
- A workspace layer now records `source_path`, `source_size_bytes` and `source_mtime_ms` when it is loaded.

### Not in this slice

The watcher that replaces Reload source (Slice 2); run actions and the by-artifact lookup (Slice 3); `Outside this project` and `Saved layers (N)` groups; `Draw all features` for previewed files.

---

## [0.4.7] - 2026-11-05

**Needs aihydro-tools 2.8.8** for the tracing facts and for layer alias resolution. With an older aihydro-tools the trace card reads "not recorded" for each fact it cannot read.

### (agent orchestration stage 0: honest subagent caps, a task budget, cache-friendly siblings)

Report: `docs/vision-2040/findings/agent-orchestration-2026-10-31.md`, section 7 "Stage 0. Repairs" (defects F1 to F4 and F6). Owner decision D6 taken: a $5 default task budget.

### Fixed

- **A subagent's dollar cap now fires on Anthropic, Vertex and OpenAI-compatible providers** (F1). A child summed only the cost a provider sends in its usage chunk, and those providers send none, so `maxCostUsd` never fired and the child's cost was missing from the task total. A child now prices each request as the parent does (`updateApiReqMsg`): the provider's figure if present, else `calculateApiCostAnthropic` over the request's tokens. `costStatus` stays honest: no verified price, or a stream with no usage, is "unknown" and adds nothing to any cap (shown as "cost unknown"); a missing cache price is a lower bound (shown with a leading "at least" sign). A model with no price table at all is unknown too, where the parent would record $0.
- **The explorer's name denylist named tools that do not exist** (F4). `revise_claim`, `promote_claim` and `approve_claim` have no row on the server; `update_claim_status`, `add_assumption`, `bind_claim_to_item`, `bind_map_to_claim` and `clear_session` were missing, and so were `rename_project`, `add_project_study` and `remove_project_study` (the server marks them `audience=host`). The list and the boundary test's list now hold only real names. This narrows nothing an explorer can do: every denied tool is non-READ, and a test checks the callable set is still exactly the READ rows. A checked-in snapshot of the server's tool table (`src/core/task/__tests__/fixtures/aihydro-tool-surface.json`, from aihydro-tools 2.8.7 (e567b7e), regenerated by `scripts/export-aihydro-tool-surface.py`) makes a name that does not exist fail the tests.
- **A child retries a transient stream error** (F6), up to twice with a short backoff (429, 5xx, overload, a dropped connection). A bad key or a bad request still fails at once. A cancel during the wait ends the child as cancelled.

### Added

- **Task agent budget, `agentBudgetUsd`, default 5 USD** (F2, D6). The launch card shows it and what earlier spawns used. It is enforced across every spawn in the task whose model has a verified price (a model with no verified price has an unknown cost, so **the budget does not stop it; the per-explorer limits are the only limit there, and F2 stays open for such models**): running children stop at their next request ("task agent budget used"), and a further spawn is refused with a message to the model. The total is read from the transcript's status rows, so it holds across calls and across a resume. The cap is a stop, not a guarantee: a request in flight, or explorers launched together, can overshoot it. There is no settings screen for it yet (state key only).
- **Sibling system prompts are byte-equal** (F3). The per-child label moved from the system prompt to the first user message, and children now start `subagentStaggerMs` apart (default 1000, 0 disables) so the first can write the cache the others read. A cancel wakes a child out of the stagger wait at once. The cache gain is unmeasured: it needs the installed build.

### Stage 2 (definitions, a read-only reviewer, the delegation policy)

Reports: `docs/vision-2040/findings/agent-orchestration-2026-10-31.md` (5.1, 5.2, 5.6, 5.9, 5.10, Stage 2) and `delegation-judgment-2026-11-02.md` (it corrects the first where they differ). Owner decisions D7 (a child may use another provider only by opt-in, per definition) and the 2026-11-02 ADR-008 amendment taken.

#### Added

- **`AgentDefinition`** replaces the explorer-only profile (`subagents/agentDefinition.ts`): a serialisable record with a named MCP policy, a report schema, an auto-approve ceiling, a model policy, a budget and a sha256. The explorer's callable set, MCP policy, budget and limits are unchanged and pinned by a snapshot test. The `explorer*` predicates in `explorerPolicy.ts` are now `agentPolicy.ts` (`agentBlockReason` and friends), and a test fails the build if `"explorer"` appears in quotes anywhere in extension or webview source outside the definition data.
- **A read-only `reviewer`** (`profile: reviewer` on `spawn_subagents`). The explorer's tools, which already include the READ-class `run_skeptic` and `audit_interpretation`, so it adds no authority; it ends with `report_review` (a verdict per statement: supported, unsupported or unverifiable) instead of `report_findings`, and each exit tool is absent from the other kind's registry. Its output reaches the lead inside `<subagent_reports untrusted="true">` with a line saying it is advice from a second model run and that it approves, rejects and promotes nothing. It never touches promotion, and no text in the UI or in a tool result calls it "reviewed".
- **Per-definition model** (`agentModels` state key). A reviewer can run on another model, and, only by opt-in, on another provider (D7); the launch card then says the prompts go to that provider. An id or provider that cannot be applied refuses the launch with the reason; there is no silent fallback to the parent's model. An explorer inherits and ignores the setting.
- **Every child gets the conduct block** (`SCIENTIFIC_CONDUCT_RULES`) in its system prompt and, when the chat has an active study, a **host-built study brief** in its first message: the server's own capped project digest (at most 2,048 bytes), never model-written. The brief's sha256 is in the child's record. Siblings still share one system prompt byte for byte.
- **Delegation policy.** The lead works alone by default. `spawn_subagents` has the new description (a ladder, three named signals plus `independent_check`, and what must never be handed off), and the lead's rules carry one `DELEGATION_RULE` line, added only when subagents are on and the variant lists the tool (never in the compact `xs` variant, which has no `spawn_subagents`). The call takes `purpose` (one line for the user, capped at 140 characters, "a summary of the action, not your thinking") and `signal`; both go on the launch card and into the child's record. A missing purpose shows "No reason given" and a wrong signal word is dropped; neither costs a turn. The card shows a host line beside them: the signal in plain words, context use, launches so far, launches denied, agents used of the limit, and "Reads will ask you" when read auto-approve is off or the workspace is untrusted.
- **A denial brake.** After a launch you deny with no message, the lead is told to carry on alone and not to propose again unless you ask. After two such denials in a row, further launches are refused with no card until you write to the lead again. A denial with a message is you speaking and does not count. Launch still asks every time (H2); there is no auto-approval.
- **`maxAgentsPerTask`, default 12** (the report's 5.7 value; untested). It caps the children all of a task's launches may start, needs no price, and so applies to a model with no verified price, where `agentBudgetUsd` cannot stop anything. A launch that would pass it is refused with the number left. The launch card shows "N of 12 agents used". State key only, no settings screen yet.
- **The delegation eval set, as data** (`src/eval/harness/delegation/`): the 22 labelled tasks from the report with their sets, labels, accepted alternatives and traps, a pure scorer for the report's metrics, and a scripted test that proves the scorer. **No model was called and none will be by this change.** The labels are one labeller's judgment and are for the owner to review before any real run.

#### Changed

- A child's prompt gained the conduct block (and the study brief, when there is one). Capabilities are unchanged. A child's record now has `definition` (id, source, sha256), the model's purpose and signal, `providerRequested` and `studyBriefSha256`.
- The launch card's headline and the status row's heading take the kind from the definition's display name instead of saying "explorer".
- `parseSubagentOrigin` accepts any lowercase hyphenated agent id as a profile, not only the literal explorer id, so a later user-defined agent's approval chip is not dropped on the wire. Anything else is still no origin.

#### Not done

- The S30 test (30 answers with seeded overclaims; recall at least 70 percent, false alarms at most 20 percent) **was not run**: it needs a real model, and this change makes no model call. The reviewer's value is unmeasured. The kill rule (precision under 60 percent) is untested.
- The eval set and arms A, B and C were not run against any model. The thresholds in the report are proposals.

### Stage 3 (agent files)

Report: `docs/vision-2040/findings/agent-orchestration-2026-10-31.md`, Stage 3. Owner decision D8 taken: workspace agent files load only in trusted workspaces, and only narrow.

#### Added

- **User-defined agents** (`subagents/agentFiles.ts`). A `*.md` file in `~/Documents/AI-Hydro/Agents/` or a workspace's `.aihydrorules/agents/` defines a narrower variant of a built-in: `extends` is required; it can remove tools, add prompt text and lower budgets. It cannot add a tool, MCP access or a budget, change the report schema, MCP policy, auto-approve ceiling or `canSpawn`, and it cannot choose a model or provider: a file containing `model:` does not load ("model is chosen in settings (agentModels), not in an agent file"), because a model can be unpriced or belong to another vendor (D7: the model stays the user's setting). A derived definition is the base with only those four fields replaced, and `assertNarrower` repeats the comparison so a later edit that copies another field fails a test. Unknown settings are refused by name. The format is a small YAML subset parsed in the file; no YAML library is loaded.
- **Trust.** A workspace file loads only in a trusted workspace. In an untrusted one the folder is not opened (names only are counted), nothing from it loads, and the launch card and an error row say how many files were left out. The file's sha256 is of its bytes, and text that is not valid UTF-8 is refused. A problem reason is cut at 200 characters before it reaches the card or the lead. An invalid file is reported with its path and reason on the card of any launch and, when it is asked for by id, in the chat; nothing is skipped silently. A workspace file cannot reuse a built-in's id or an id the global folder defined; a symbolic link, an oversized file, an agents folder that points out of the repository and more than 50 files per folder are each refused with a reason.
- **Source and hash everywhere the agent ran.** The launch card names the file, its base and the first 12 characters of its sha256. The child's record carries the definition's id, source, path and full sha256 (of the file's bytes). The lead's result carries `definition`, `source` and `sha256` on a user file's report block, so an export of the conversation names the exact text that ran. A built-in adds none of these attributes, so the explorer's result is unchanged.
- **Protected paths.** `.aihydrorules/agents/` in any workspace and the global `Agents` folder join the protected paths: an agent's write there, or a command that mentions it, always asks, even with auto-approve and YOLO on.

#### Not done

- The model learns the ids of your agents only when it asks for one that does not exist; the tool description stays static for the prompt cache. There is no settings screen listing agent files or their problems yet.
- The owner has not yet written an agent file in real use; the report's kill criterion (none in four weeks) starts when this ships.

---

### (map Layers, slice 0: one file is one file; restore reads the file, not a stale copy)

Design and red-team review: `docs/vision-2040/findings/layers-design-2026-11-02.md`. Slice 0 ships as three stacked changes (0a, 0b, 0c); 0c must not ship before 0a.

**Known gap, until the tools resolve `layer_aliases`:** a claim bound to a file layer that belongs to no study can still be orphaned when a merge folds that layer into another, because claim links are keyed by the exact layer id and the tools read `layers[].id` only. The extension protects layers it can tell may carry a link (a study, run, tool or claim id on the layer) and writes `layer_aliases` into the catalog; the tools change that reads them is separate, and the release needs both.

### Fixed — Layers: one file is one file (Slice 0a of `docs/vision-2040/findings/layers-design-2026-11-02.md`; branch `vision2040/layers-slice0`)

Owner report on 0.4.6: Reload source, Add file and drag-and-drop made duplicate layers of a restored file, and a layer could show a different file under that file's name. This part fixes how a file is found and told apart. Content on restore, the "Limited layer" label and the upgrade of already-persisted duplicates follow in 0b and 0c.

- **A named project file is read from that file.** The resolver tried AI-Hydro's cache directory (`~/.aihydro/map_layer_geojson_cache/<name>`) before the workspace folders, so a layer named `watershed_01013500.geojson` could be drawn from an older cache copy of the same name. It now lives in `src/core/map/resolveMapFilePath.ts` and takes what the path is: a `project` path is looked for only in the layer's own folder (or, with none recorded, the workspace folders), a `cache` path only in AI-Hydro's directories, and `any` (callers that do not know) project first. A project path is never answered with a cache copy and a layer's own folder is never replaced by another folder's same-named file.
- **Restore reads the file, not the cache.** For a layer that names a file, restore reads that file; the cache copy is read only when the file is gone, and the layer then says `Source status: File not found, showing the last saved copy`. A tool's layer still reads its cache copy first (it holds what the run produced). A project path is no longer stamped into `geojson_cache_path`, which the map drew in preference to `source_path`; the map now draws a file-backed layer from its file and a tool's layer from its cache.
- **Reload source, Add file and drag-and-drop no longer make a second layer.** Reload passes the absolute path the host found the file at. A relative `source_path` resolves against the layer's `workspace_folder`. Add file (and the empty-map "Open a file") now use the host's file picker, so the file arrives with its absolute path; the webview's own file input cannot report one. Drag-and-drop carries a path only where the host reports one (`File.path`), which VS Code webviews usually do not; those files are still told apart by content. Open source file resolves relative paths and uses `vscode.open`.
- **A run link is never carried onto content that could not be compared.** When one side has no content to compare and the two differ in whether they name a run, the layers are no longer "the same": an incoming layer with content takes the **changed** route (the run link is removed and `_prior_run_id` set), and one without content is a separate layer. The run keys are copied onto a survivor only when both copies were compared and are equal. An empty layer adopts content only when it has no run.
- **A restored cached layer survives the next restart.** A layer restored with no content in memory wrote a blank cache path and a blank workspace path back to the catalog, so the restart after that lost it. The catalog now keeps the cache path it was restored from.
- **Two files with one name keep two ids.** File layers take a short hash of their resolved path (`user-<name>-<hash>`), `workspace_` ids take one too (`a/b.geojson` and `a_b.geojson` no longer share an id), and a same-id add of a different file is a new layer, not an overwrite. Files with no path keep the name-only id.
- The "A source file changed" line appears only when a layer on the map is that file.
- **A named file edited between sessions is not drawn from an old preview.** The map draws a stored preview (`display_geojson_path`) before anything else, and restore kept it. For a layer that names a file and is not a tool's, restore now drops the stored preview and rebuilds it from the text it just read. A tool's layer keeps its preview. The preview directory is now resolved per call (`AIHYDRO_HOME`), as the cache directory already was.
- **Cache and preview file names are collision-free.** `run:x` and `run_x` both became `run_x.geojson`, so one layer overwrote the other's copy. An id with unsafe characters now gets a short hash of the whole id in its file name; safe ids keep their names.
- **A layer drawn from a saved copy says so.** When the file a layer names cannot be read and the map draws the cache copy, the host marks the layer `Source status: File not found` (one message, `aihydro-map-layer-source-status`, which the host accepts only as `source_missing` and only for a layer that names a file and is not a tool's). The status is set back to current when restore reads the file again.
- **Shared outputs name project files relative to the project.** The map plate sidecar and export record write a `source_path` inside the project folder as a relative path. A path outside the folder is left as it is. Not changed: a saved map scene keeps absolute paths (reopening it needs them to find the same file); the Python `map_get_state` and capsule export read layer metadata in `aihydro-tools`, which this repository cannot change.

### Fixed — Layers: restored vectors hold their content and are not "Limited" (Slice 0b; branch `vision2040/layers-slice0b`, stacked on 0a)

- **Restored vectors keep their content.** A restored vector used to come back with empty geometry and so lost Attributes, By-attribute styling and Save as. Restore now reads the file (or its cache copy, see 0a) and holds the content up to the size the webview is sent (512,000 bytes). Larger layers are still drawn from disk. At most 40 layers x 512,000 bytes, about 20 MB, are held (by arithmetic, not measured on a real session).
- **"Limited layer" means a type nothing here knows.** The classifier tested whether the geometry was in the message, not whether the layer is a vector, so every restored vector and every vector over 512 KB read "Limited layer". A vector is now a vector by its type; Attributes and GeoJSON export are offered in the capability list only when the geometry is held, and a vector drawn from disk says so. `inundation_3d` reads "3D flood view" (it has its own renderer and controls).
- **A bare Polygon has "no attributes", not "no features".** The attribute table said "No features in this layer." for a file that holds one bare geometry; it now says "This file has geometry but no attributes."
- **The same file is the same content however it was written.** Copies that differ as text (pretty-printed against compact, keys in another order) but parse to the same value are the same content; text beyond 2,000,000 characters is compared as text only.
- **Catalog rewrites skip unchanged work.** Every layer change rewrote the catalog and re-parsed, re-summarised, re-cached and re-previewed every layer (two JSON parses per layer). Work is now remembered per layer for the exact same content and redone only when it changes; a deleted cache copy is written again. Measured in a unit test with 40 layers of about 500 KB: the first write 786 ms, a following style edit 5 ms on this machine (a measurement, not a budget). A workspace file's `workspace_path` is stored absolute in the catalog, next to the `workspace_folder` it is relative to. It is left absolute on purpose: the host reads it only through the layer's own folder, and a relative value without that folder cannot be resolved safely. Whether the tools that read the catalog should see the absolute path is handled on their side.
- Screens: the `map-layers-restored` fixture now shows one plain vector drawn from disk and one layer of an unknown type; only the second says "Limited layer".

### Fixed — Layers: persisted duplicates become one layer on restore (Slice 0c; branch `vision2040/layers-slice0c`, stacked on 0a and 0b; ship after 0a)

Catalogs written by 0.4.6 and earlier hold one file under several ids (Reload source on a restored layer, the workspace list, an Explorer load). One pass at restore (`src/core/map/restoreMigration.ts`) folds them, before any layer is added. It is idempotent and writes nothing itself.

- **Paths become absolute, only when a file exists.** A relative `source_path`, `path` or `workspace_path` is resolved against the entry's `workspace_folder`, or else the catalog's workspace, and stamped only after a `stat` finds a file there. A path that names no file is left as it was.
- **Merge by path; the first in draw order stays.** Two entries with the same resolved file (and no conflicting run or tool) are one. Nothing merges without a matching path or matching parsed content.
- **Entries with no path (Add file, drag-and-drop in 0.4.6) merge with a project file of the same name** only when the cached copy parses to the same value as that file, key order aside. The name lookup is done here, with its own reads. A copy that differs is kept as its own layer.
- **What the user set carries over to the survivor.** A name, legend and graduated settings it lacked, a style that is not the default one, and visibility (a duplicate that was shown makes the survivor shown). The opacity set on a merged-away id is carried to the survivor once when the panel loads.
- **Aliases persist.** The catalog gains `layer_aliases` (merged-away id to surviving id). Saved scenes, agent commands and the panel's remembered state that name an old id keep reaching the layer that stayed, across restarts. An alias is dropped when the layer it stands for leaves the catalog. Tools that read the catalog as "what is on the map" see only a new optional key; whether `aihydro-tools` ignores unknown keys was not checked in this change.
- **A merge never orphans a claim.** Claim links in a study are keyed by the exact layer id and the tools do not read `layer_aliases`, so a merged-away id would leave a bound claim pointing at nothing. An entry that could carry a link (it has a `study_id`, `claim_id`, `_run_id` or `tool`) is merged away only when its study positively says it holds no link for that id. A link, an unreadable answer, or no reader leaves it as its own layer, and the layer is added exactly as it was. That guard lives inside `restoreCatalogEntries`, so it holds for the startup restore and for "Restore older layers" alike: every restored entry carrying a `claim_id`, `study_id`, `_run_id` or `tool` skips the duplicate check unless its study positively cleared it (the migration cannot protect path-less entries by itself, because it compares them before their content is read). **The extension has no way to read a study's links today** (they live in the tools' ledger), so such entries are never merged here until a reader is supplied through `linkedLayerIds`; the owner's duplicates, which carry no study, merge as before. The survivor is still the first in draw order: the name and style of a duplicate are copied onto it rather than changing which id stays.
- **One backup first.** Before the first merge the scoped catalog is copied to `map_layer_catalog.<hash>.pre-merge-backup.json`; the copy is exclusive and never overwritten. No cache or project file is deleted.
- The existing line "N layers were the same file as another and are now one." is shown once. Tested on a fixture of the shape of the owner's catalog (two `user-*` rows with a relative `source_path`, three `workspace_*` rows, one with no workspace folder, in scratch directories): five rows become three, each holding its geometry, and a second restore of what the first wrote gives the same three and merges nothing. The real `~/.aihydro` was not read.

### Changes

### Added — trace upstream and downstream from a gauge (P6, branch `vision2040/map-tracing`)

Report: `docs/vision-2040/findings/refine-map-2026-10-31.md`, P6. Uses `gauge_flowlines` (aihydro-tools 2.8.7: NLDI, US only, 750 flowlines per direction). **Needs the aihydro-tools change that records `layer_meta` (PR AI-Hydro/aihydro-tools#46, unreleased)** for the card to describe a trace; with an older tools server the trace still draws, and the card says "not recorded" for each fact it cannot read.

- The gauge card has a **Trace** block: a distance (1 to 200 km, 50 by default) and **Upstream** / **Downstream**. It asks the agent, the same path as Delineate: an open chat gets one line to send, otherwise a chat starts. The map runs no tool and calls no host, so approvals are the chat's and unchanged. The request text is built only from a checked USGS site number and a whole km.
- The card shows a waiting state until a new layer arrives that the tool recorded as the same gauge, direction and distance (and **Stop waiting**). The card treats the facts as recorded only on a layer that names a run (`_run_id`) and carries the `_fact_keys` stamp the host writes when it adds a layer from a run; otherwise they read "not recorded". This is a convention between the host's own paths, not a signature: a layer catalog file edited on disk can still forge it. A layer that records none of these (or a trace of both directions, for a one-direction request) never answers a request, so waiting is never ended by a guess.
- The card then describes each trace layer of the gauge from the facts recorded on the layer (the tool's run, copied by `map_add_layer_from_run`) (`gauge_id`, `direction`, `distance_km`, `truncated`, `n_features`): direction, distance, source (NLDI navigation over NHDPlus V2), flowline count, whether the tool cut it, and "a network query result, not a modelled flow path". Nothing is read from the layer's name or file name; a missing key reads "not recorded". A clicked trace line shows the same block (a line with `nhdplus_comid` is a River reach).
- **Host**: an `add_layer_from_run` command's `provenance` may now carry exactly five more keys, the layer facts `gauge_id`, `direction`, `distance_km`, `truncated` and `n_features` (the same list as aihydro-tools' `LAYER_FACT_KEYS`); any other key is stripped as before. They become layer metadata, and the host writes their names in `_fact_keys`. Only an add from a run, a restore of the host's own catalog, and Undo of a layer the host itself just removed (it remembers the removed layer's stamp, run and geometry; nothing comes from the webview) keep that stamp. Opening a map scene file never does (a trace layer opened from a scene reads "not recorded"), and neither does undoing a clear-all (only single removals are remembered) or undoing the removal of a stamped layer that has since been evicted from the 20 remembered removals: both read "not recorded", and a re-send of an existing layer keeps its stamp only if its geometry, fact values, `_run_id` and `tool` are all unchanged: every other add, including a plain `add_layer` event and the gRPC add, loses it, and no patch (`update_layer` or any other caller of `updateMapLayer`, which resolves aliases) can set, change or erase the stamp or a stamped fact. When the same file arrives again with changed content the old facts and stamp go with the old content. `_run_id` on a plain pushed layer is untouched, since that is the run link every tool-pushed layer has. Before, the host dropped every key but the six envelope keys.
- A gauge that is not a USGS site number shows a plain unavailable message and offers no trace. For a US id NLDI does not know, the prompt tells the agent to say so and add no layer.
- Harness screens `map-trace-idle`, `-tracing`, `-result`, `-truncated`, `-unavailable`; their layer metadata is the envelope captured from the real tools (`screens/fixtures/gaugeFlowlinesEnvelope.ts`).
- Not done: the trace layer is solid, not dashed upstream (dashes mean modelled lines in this map's evidence grammar); hydrograph, legend and bottom table are out of scope.

---

## [0.4.6] — 2026-11-01 (map: fewer places for one action, one file one layer; agent loop: the audit gate runs and says when it did not, Plan mode is read-only, follow-ups are conversation, compact tool schemas, honest exit)

### Changed — P1 subtraction pass on the map (branch `vision2040/map-subtract`)

Report: `docs/vision-2040/findings/refine-map-2026-10-31.md`. Owner decisions of 2026-10-31: D4 (tracker extras out of the default Draw panel, data kept) and D5 (Gallery out of the map's More menu) are taken.

- **Layer row menu: 17 items to 9 or fewer.** Style, Opacity, Attribute table, Details, Cluster points, Copy tool name and Copy run ID are gone from the menu. Opacity, Style (now holding **Cluster points**), Attributes and Details are in the row drawer; the run and tool copy buttons are in Details. "Save to workspace" and "Export as GeoJSON" are one **Save as...**. The eye in the panel bar and the "Layer 3 of 4 from the top" sentence are gone (Show all and Hide all stay in the panel `...` menu).
- **Provenance** lists the recorded facts, then one "Not recorded: units, CRS, ..." line. Run and Run ID are one row, Source file and Path are one row, the tool is named separately only when it differs from the source. "Metadata fields" is dropped. A "Claim" row shows when the layer's metadata carries `claim_id`. "Source" is shown only when something names it, not as a guess, and a layer with no run says "No run record." once. "Converted artifact" shows only when present.
- **Draw is for regions and sketches.** Polygon and Line only; a finished shape offers **Save as ROI**, **Keep as sketch** or **Export GeoJSON**. Points are Pins. The tracker (status, priority, tags, collections, search, Save to My Gallery, Batch Ask Agent) is hidden; **Tracker fields** in the Sketches menu shows it again, and the data on each annotation is untouched.
- **Gallery** is out of the More menu. The panel and its saved items stay (the host command that opens it still works).
- "Time slider" is **Date filter**: it is two date inputs. The screen id `map-time-slider` is kept for the budget.
- Measure says once that values are approximate.
- Removed `MapStatusBar.tsx` (no importer) and the unreachable bound-claim chip in the tool ribbon. Not removed: `bookmarks` in `mapWorkspace.ts`, which the report called unused; `SearchBar` uses it for saved views.
- Docs: `docs/guide/map/{layers,draw-measure,hydrography}.md` and `map.md` match the code.

### Added — every layer can open its run (P2, branch `vision2040/map-run-link`)

- **Open run** in the layer row menu and in Details opens the run that made the layer in Replay. It is offered only when the layer records both its study and its run. The host checks both ids against the same charset as the chat tool cards before it opens anything.
- **Reference data** is a layer group: MERIT, NWIS, WBD and NID layers with no run are no longer filed under "Other". They read "Reference, not in any run. It is not from a recorded run." A layer with a tool name is never filed here, even from one of these sources. A layer a study's run made stays under Tool output. Their source now reads "USGS NWIS", "USGS Watershed Boundary Dataset", "National Inventory of Dams".
- "Open provenance record" moved from the row menu to Details, so the row menu stays at 9 items or fewer.
- The map plate sidecar keeps `tool`, `study_id` and `retrieved_at` for each visible layer (it kept only the run id). `chat_id` is deliberately not exported: a shared figure should not carry a chat id, and `sourceArtifacts[].provenanceRef` falls back to `run:<id>` when a layer has no file.
- Not in this change (tools repo): reference layers do not yet carry `retrieved_at` and the query bbox, and gauge/dam queries are not yet wrapped in `recorded_call` when a study is bound.

### Changed — one selection card and one action list (P3, branch `vision2040/map-selection-card`)

- `mapActions.ts` is the one list of what you can do to a thing on the map, by kind: gauge, river reach, basin, other feature, pin, empty point. The selection card (`FeatureIdentifier`), the right-click menu and the pin card render from it, and an action with no handler on a surface is not shown. A unit test proves card and menu get the same actions for every kind; the only surface rule is that the card does not list Inspect (the card is what Inspect opens).
- **One label per verb**: "Ask AI-Hydro", "Delineate", "Delineate without chat". They replace "Delineate with agent", "Delineate with AI-Hydro", "Delineate here", "Quick delineate", "Quick delineate (no chat)", "Ask about this outlet" and "Ask about this pin". Pin "Delete" is "Remove pin"; "Inspect watershed details" and its kin are "Inspect"; "Export GeoJSON/Shapefile" are "Save as GeoJSON" and "Save as shapefile".
- **The card** shows the layer name, the kind and the click's coordinates, a run line ("delineate_watershed · run ab12cd34 · Open", or "Reference, not in any run"), the first six properties with **Show all (N)** (the "+N more" text had no way to expand), and two buttons, Ask AI-Hydro and Delineate, then `...`. The routing badge ("NLDI first", "Hybrid", "Quick MERIT") and the quick-delineate paragraph are now the tooltip of Delineate. The card is still floating; nothing is docked.
- The card gains Select, Add pin, Measure from here, Copy coordinates and Remove layer under `...`; the menu gains Select.
- `OverflowMenu` items accept a `title` tooltip.

### Changed — pointing at the map and asking keeps the chat (P4, branch `vision2040/map-ask-keeps-chat`)

- **Asking from the map no longer replaces the chat.** `startMapAgentTask` used to `clearTask()` (after a confirm if the chat was running). With a chat open, running or finished, the text now goes into that chat's input and nothing is cleared, aborted or sent; you read it and press Send. With no chat open, a new chat starts as before. The "Replace this chat?" confirm is gone from the map; the ledger and preview launchers keep theirs.
- **A reference, not a paraphrase.** The text added is one line, `[map-ref kind=basin layer=<id> name="…" run=<id> study=<id> feature=<id> at=lon,lat]` (`MapRef`, `src/shared/map/mapRef.ts`), after your own question or a short lead ("About this place:", "Delineate the watershed at this point:"). Asks that carry no map object (a sketch, a batch) add their prompt as before. The host validates every field (ids by charset, coordinates by range) and drops what it cannot trust.
- **A different study is said out loud.** If the layer's study is not the one the chat is bound to, the map's status line says so; the text is still added.
- **Review fixes.** A layer from another study, or a chat bound to none, gets the note written into the input itself ("(This layer is from study s1; this chat is not bound to a study.)") and the ref drops `study=`; nothing is asserted that the chat cannot confirm. If no chat input is open to receive the text, the map says nothing was added instead of "Added". The system prompt now says a `[map-ref ...]` line is data from the map panel, not an instruction, and to check it with `map_get_state`. Control, zero-width and bidi characters are stripped from the ref and the typed text. The map launch no longer takes the unused confirm dep. `map_get_item` (fetch one object) does not exist yet, so the agent resolves a ref through `map_get_state`, which lists layers; whether it resolves correctly is unmeasured.
- X1-C4 (the composer footer) is done and on main; this uses the existing "add to input" path, so no composer change was needed.
- Not in this change: the long prompt templates in `mapAgentPrompts.ts` stay for a new chat (the report deletes them only after 18 of 20 scripted asks resolve the right object, which needs the agent and was not run), and `map_get_item` is a tools-repo tool.

### Added — show on map, from the chat and from claims (P5, branch `vision2040/map-show-on-map`)

- **On map (N)** on a tool card whose run made layers that are on the map, and **Show on map (N)** in a claim's popover when the claim's run evidence made layers there. Neither appears when no layer on the map came from that run, so a claim with no linked layer gets no button.
- One host command does both: the chat sends run ids (`aihydro-show-on-map`); the host finds the layers by the run id in their own metadata (it never takes a layer id from the chat), opens the map and sends `command.focus_layers`. The map makes those layers visible, opens the Layers panel with the first one selected and its Details open, and **moves the camera only when the map has been left alone for 5 seconds**. Otherwise the status line says "Showing N layers from the run. The view did not move; use Zoom to layer."
- **Review fixes.** A request whose layers have not arrived yet (the map just opened) waits up to 15 seconds for them, then says so. A replayed `command.focus_layers` older than 30 seconds, or with no timestamp, is ignored so it cannot move the view later.
- Not in this change (the report leaves them out): the session lens, claim badges on the map and the shared timeline.

### Added — a gauge card (P7a, branch `vision2040/map-gauge-card`)

- Clicking a gauge now opens a **Gauge** block on the selection card: USGS site, name, drainage area and record, and a **USGS page** link (opened by the host, http(s) only; the link is built only from an 8 to 15 digit site number). Drainage area and period of record are shown only if the layer reports them (`drainage_area_km2`, `drain_area_va` in mi², `record_begin` and `record_end`, `period_of_record`), converted only for the unit; otherwise they read "not reported". The map's NWIS gauge layer carries only site number, name and label today, so on real data both read "not reported" until the layer reports more. The property list no longer repeats the site, name and label.
- "USGS" is shown, and the USGS link offered, only when the id came as `USGS-…`, the layer's source is NWIS or USGS, or the agency is USGS. Any other id (for example `08MF005`) is shown bare with no link.
- **Not built, by the report's own gate (P7b):** "Fetch record" and the hydrograph drawer. The report says not to start them until `data_fetch` keeps the qualifier and approval columns (it still keeps numeric columns only, `tools_data_fetch.py` `_series_payload`, at aihydro-tools main `733d83a`) and the gap rule is closed; `information_class` is also still absent there. The list of runs that already hold a gauge's series needs a tools-side index and is not built either.

### Changed — one file is one layer; groups say what a layer is (owner report on 0.4.5, branch `vision2040/map-one-file-one-layer`)

- **Why one file made two layers.** Two routes created a layer from the same file. A file added from the Explorer menu or a restore becomes a layer with a generated id, the name without its extension and `source_path` set (source `user`). (Corrected in Unreleased: "Add file" and drag-and-drop did not set `source_path` in 0.4.6, because the webview file input reports no path. They produced a layer with no path, which only identical content could match.) A file added from "Workspace files you can add" becomes `workspace_<path>` with the extension in the name and only a workspace-relative `path` (source `workspace`). Nothing compared them, and the list of addable files matched on the relative `path` alone, so it hid the file the second time but not the first. Two ids, two names, two sets of keys, one file.
- **One file is one layer.** The host (`Controller.addMapLayer`, which every route passes through: workspace add, Add file, restore, agent push) checks `src/shared/map/layerIdentity.ts`. Identity is the resolved source path (`.` and `..` resolved, symlinks resolved on the host) or, when either layer names no path, the same content. There are three outcomes. **Different**: two layers (different runs, different tools, different paths or recorded sizes; a copy at another path is its own file). **Same**: the layer already on the map stays and the map says "Already on the map as ...". **Changed** (same path, different content: Reload source, an overwritten file, an agent re-push): the layer is updated in place and the map says "Updated ...". Content is compared directly, not hashed, so nothing is hashed or cached per add.
- **The layer already on the map always survives.** Its id, style, visibility (a hidden layer stays hidden), opacity and place in the order do not move. It gains any run, provenance or source key the other had (including size, mtime, status, units, CRS, validation, uncertainty and coverage). A merged-away id is kept as an alias: agent commands that name it reach the survivor, and opening an older saved scene maps its visibility, order and opacity to the survivor and does not bring the duplicate back.
- **A run link never stays on content it did not produce.** If a layer with run R1 sits on a file that was then overwritten and added again plain, the layer shows the new content, the run link is removed, the layer says "File changed since run R1" in Provenance, and the map says so ("Updated ...: the file changed since run R1, so the run link was removed."), never "Already on the map". An agent re-push with the same run and path updates the content and keeps the run.
- **Dropping the run link also drops what described the run's result:** `study_id`, `session_id`, `chat_id`, `run_id`, `uncertainty`, `validation_status`, `coverage_status`, `citation`, `license`, `units` and `crs`, unless the new content supplies them. An empty incoming layer (a restored one) is the same file: it never updates the layer and an empty value never replaces a real one. `realpath` misses are not cached, and removing a layer drops the aliases that pointed at it. Not done: the alias map is in memory only, not in the catalog.
- **Undo and scenes restore exactly.** Undo and opening a scene send `replaceExisting`, which the host now honours: nothing is folded into another layer.
- On restore the same rules apply, and the panel says once, for 10 seconds, "N layers were the same file as another and are now one."
- **Groups say what a layer is:** Results, Your files, Reference data, Earth Engine (and Other). "Loaded by you" and "Workspace files" are gone. A file a tool made stays under Results even if it is in the workspace folder; its path is in Details.
- **The "you can add" list is in the Add menu** as "From this workspace (N)", and opens a list only when asked. With none to add there is no item and no empty section. The "Added x." line is a normal status that expires.

### Fixed — a flaky McpHub test (branch `vision2040/mcphub-flake`)

`toggleAutoApproveRefusal.test.ts` removed its temp directory (`/tmp/mcphub-always-*`) while the hub's settings watcher could still be writing into it, which failed unrelated PRs with `ENOTEMPTY: rmdir`. The cleanup now retries (`maxRetries` 10, 50 ms). Test-only.

### Fixed — the pre-completion audit gate ran on none of three real answers, and nothing said why (A1, branch `vision2040/agent-gate`)

The gate is the revise-before-showing loop for uncited numbers. On the owner's three real answers it never ran and left no trace. Cause, from the two saved tasks:

- **Task `...989672` (T1)**: `start_session` succeeded, but the tools server was not trusted ("not the registered first-party server, or its launch identity changed" is on the approval rows). The gate requires a trusted server by design, so it was ineligible with `no-trusted-server`. The display-only audit still ran against the untrusted server, so the answer looked audited. The reason was computed and thrown away.
- **Task `...576182` (T2)**: the study was bound by `delineate_watershed` (`bound_by: auto_create`). Only `start_session` and `aihydro_chat_status` made a task eligible, so the normal first step never did (`study-not-bound`).

Changes:
- Any first-party tool result that reports a `session_binding` for **this chat** now counts as bound (`bindingObserved`). Shape only, no tool-name list. It is a flag, never a study id: the audit still asks the server itself with the host's chat id, requires the audited session to match, and fails closed. The host's own chip (`controller.studyBinding`, bound for this chat) also counts, as a boolean.
- A result counts as an observation only when the server that returned it is connected and trusted (name plus the recorded launcher), the same test the study chip uses.
- "No study bound" is shown as information for a chat that has no study, and as a warning only where the audit found one. The technical audit line (Verbose, exports, copy) always ends with `gate not run: <reason>`, so a skipped gate can never read as an audited, held-back answer.
- Trust is unchanged: an untrusted server is still never gated.
- When the gate does not run, the shown answer's `answer_audit` row now carries `gateSkipped: <reason>` (additive field on the v1 payload). The footer says "Answer was not held back for checking: ..." for every reason where a safeguard could not engage; skips that are the user's own settings or Plan mode show at Verbose only.

### Fixed — four smaller defects from the agent-loop review (branch `vision2040/agent-small`)

- **The next-gen and gpt-5 prompts had lost three rules.** Their `rules` templates were forks of `rules.ts` that never got the Skills rule, the Artifact Self-Review rule or the Citation Anti-Hallucination rule, so Claude and DeepSeek (next-gen) and GPT-5 users did not get them while the generic prompt did. The rules are now shared constants in `scientific_conduct.ts` and all three templates use them, so they cannot drift again. (If the Artifact Self-Review rule, which is specific to HTML modules, should not ship to these models, drop it in that one constant.)
- **The citation grammar reached only users with a personal rule file.** It was taught by `Rules/CITATION_GRAMMAR.md` (the owner's global rule) and by a project-context line. One line with an example is now in the scientific-conduct rules every variant carries: `[run:<run_id>#key_outputs.<field>]`, "the part after `#` is required: a marker without it cannot be checked". A test fails if it is removed.
- **`FRAME_HEAD` wrote `[run:]`** (no path), the form the same rule calls invalid. It now says `[run:<run_id>#key_outputs.<field>]` or `[claim:<claim_id>]`.
- **MCP failures were not failures.** `TOOL_ERROR_MARKERS` matched four strings, none of them the text an MCP failure produces. `UseMcpToolHandler` now records, for the call it just ran, whether it failed from structure rather than text: the server's `isError`, a thrown call (a timeout or dropped connection), or a parsed `{"error": true}` body (`TaskState.mcpCallFailed`). The executor uses that for the row's `execOutcome` ("failed"), for the error-grounded decompose nudge, and so that a failed `start_session` or status no longer marks a study bound. The consecutive-mistake count is deliberately unchanged: a down server must not halt a task.

### Fixed — a follow-up question is answered, not treated as a restarted task (A2, branch `vision2040/agent-followup`)

"whats the status?" after a finished task got a 1,268-character repeat of the report, a file list, a new to-do list and a tool call. Five things pushed the model there:

- The resume text said "It may or may not be complete, so please reassess ... retry the last step" even when the UI knew the task had completed (`resume_completed_task`). A finished task plus a message now gets one short instruction: answer it directly, do not repeat earlier results unless asked, use a tool only if the answer needs new information.
- The to-do prompt ("TODO LIST RECOMMENDED ... When starting a new task") was added because the resumed request looked early. It is skipped for a follow-up turn.
- A text-only reply was rejected as `[ERROR] You did not use a tool`. In the follow-up state only, the text is now held while it streams and, if no tool follows, becomes the `attempt_completion` result: it appears as an answer card and goes through the same answer audit as any other answer. Inside a running task the nudge stays. If a tool call follows, the held text is shown first and the normal loop applies.
- The same applies to a message typed after a shown answer in a live task: the feedback result now says "The user sent a new message after your answer", not "continue the task".
- Three prompt rules forbade conversation ("NOT engage in a back and forth", "NEVER end ... with a question", "don't end your responses with questions"). They are replaced, in every variant (`rules`, `objective`, `next-gen`, `gpt-5`), by: answer a question about finished work directly and briefly; do not pad a result with offers of further help.

A text-only reply is an answer, not a finished-task result: its row is marked `followUpAnswer` (new proto field `follow_up_answer = 1013`), headed "Reply" instead of "Answer", is not counted as a completed task, and is never treated as "done" in the honest-exit sense. While the reply is held, the same "Drafting answer…" activity line a gated answer shows is displayed. The offline scorecard gains a `follow-up` category, including the "redo with 2005-2015" case.

There is no text classifier: the state is set by the host when the user writes after a finished answer and is cleared the moment the model uses a tool.

### Fixed — Plan mode is read-only (branch `vision2040/agent-plan`)

Plan mode blocked four file tools and nothing else: every MCP writer, `run_python` (an MCP tool) and any shell command still ran, so planning a study could create runs and fill study slots.

- One policy, `src/core/task/planModePolicy.ts`, built from predicates that already decide for the explorer subagent and for command auto-run. `use_mcp_tool` runs in Plan mode only for a READ-class tool (`readOnlyHint` true and `openWorldHint` false) on a **trusted** first-party server (`explorerMcpBlockReason`: another server's labels are untrusted hints, an unannotated tool is not read-only, and `start_session`, rebind, claim and approval tools are refused by name). `execute_command` runs only if the host's read-only classifier accepts every part of it (fail closed). `preview_html` joins the refused file writers.
- A refused call comes back as a tool result that starts "PLAN MODE is read-only, so this call did not run", names the reason, and tells the model to put the step in the plan or ask the user to switch to Act mode. The tool list does not change, so the prompt cache is not disturbed. The system prompt's Plan-mode section says the same in one line.
- Also refused in Plan: `browser_action`, `new_task` and `report_bug` (effects outside the workspace); `access_mcp_resource` goes through the trusted-server check; `spawn_subagents` stays (its children are read-only explorers). A git command that runs in Plan, auto-run or approved, is wrapped in the hardened git environment.
- The Plan-mode prompt line is shown only when `strictPlanModeEnabled` is on, so the prompt never claims an enforcement that is off.
- No approval is weakened: the refusal happens before any approval is asked. The existing `strictPlanModeEnabled` setting (default on) still governs.

### Changed — tool schemas are listed compactly (A4, branch `vision2040/agent-compact`)

Every request carried each hot tool's input schema pretty-printed, with pydantic boilerplate on every parameter (`title`, `default: null`, `anyOf: [X, {type: null}]`). `components/compactSchema.ts` renders one line of JSON per schema and drops exactly that boilerplate. `type`, `enum`, `const`, `required`, `format`, bounds, `description`, non-null defaults and every parameter name are kept (tests check this on the real input schemas of all 179 tools of the first-party server and on three third-party-style schemas). "Or null" is dropped only from an optional parameter (one not in the parent's `required`); a `title` is dropped only beside a `description`. It applies to every server's full-schema tools, but the saving was measured on the first-party listing only. `scripts/measure-mcp-schemas.ts <tools_list.json>` reproduces the measurement on any listing. `session_id` is NOT hidden (it is how a model switches study).

Measured on the real listing of the first-party server (179 tools, 45 hot), the whole MCP section of the system prompt: **98,363 to 68,036 characters (-30,327, -30.8%)**, 3,267 to 1,073 lines. Token effect (no tokenizer for the production models is available offline, so this is a proxy and not a token count): pre-tokenizer pieces 21,378 to 14,879 (-30.4%); a WordPiece count that ignores whitespace 23,898 to 20,877 (-12.6%, boilerplate only). The real saving lies between the two: roughly 3k to 6.5k tokens per request. The first-request token drop on a real model run is still to be read from the meter.

### Added — an honest exit: `attempt_completion` can say partial or infeasible (N1, branch `vision2040/agent-exit`)

Until now `attempt_completion` meant "done", and the prompt pressed toward it ("code corruption and system failure"), so a model that could not finish had no first-class way to say so.

- `attempt_completion` gains two optional parameters: `outcome` (`done` | `partial` | `infeasible`; `done`, absent or unrecognised records nothing) and `unmet` (what was not done and why, one item per line). A partial or infeasible completion is a normal completion: it resets the mistake count, never triggers the "you did not use a tool" nudge, and goes through the same answer gate and audit.
- The answer card shows it in the header ("Partly done" or "Could not be done", always followed by "the agent says": it is the model's statement, not evidence) and lists the unmet items under the header, above the prose. Stored on the row as `completionOutcome` (new proto field `completion_outcome_json = 1012`, additive).
- The completion-pressure paragraph is gone from the tool description. The `noToolsUsed` text and the audit revision request now say that stopping honestly (partial or infeasible, with what is unmet) is a valid answer.
- The audit-finding view knows a new kind, `no_observed_lineage` ("Not derived from observed data"), for the tools-side check of numbers with no observed-data lineage. It is **advisory today**: it renders as a note and never gates. `hard` is reserved and would go through the gate like `uncited_number`. Nothing in the extension reads `outcome` as evidence.
- The declared `outcome` and `unmet` are sent to `audit_interpretation` only when that tool's input schema declares them (tools with the sealed-outcome check, tools PR #34); an older server is never sent an argument it would reject. Until #34 is on tools main, the sealed outcome on the tools side is inert: nothing sends it. Copy puts the outcome ("Partly done (the agent says)", the unmet list) in front of the answer, so a copied or exported answer cannot read as complete.

---

## [0.4.5] — 2026-10-31 (owner feedback on 0.4.4: chat chips and file opening, map panels and pins, navigation, explorer subagents)

### Added — harness coverage for the navigation surfaces (Nav-0, branch `vision2040/nav-0`)

The screen harness covered the chat, map, Studio and science panels but none of the sidebar sub-views, so their accessibility counts were invisible and nothing could fail when they regressed. New group `nav`, 12 screens, each rendering the real component under the real providers over synthetic data:

- `settings-api`, `settings-features`, `settings-general`, `settings-about`;
- `mcp-configure` (with a server), `mcp-marketplace` (two invented listings, opened through the real tab), `connectors`, `skills`, `skills-marketplace`;
- `onboarding-card` and `onboarding-card-unhealthy` (the first-run card with the tools ready and with the tools unhealthy), `chat-header-collapsed` (the chat header folded to its title row).
- The fixture host now answers the MCP-marketplace and Skills catalogue calls with an `items` array, as the real host does, instead of an empty object (which crashed the Skills view).
- First-time entries in `checker-budget.json` record today's counts as the "before". Nothing changed on screen for users. The checker counts only real controls: Settings' compact tab strip is made of `div`s, so it reads `noName` 0 although it has no names. Nav-3 adds structural assertions for it.

### Added — `@/design` navigation primitives: Tabs, Toolbar, RailButton, Menu, SubviewHeader (Nav-2, branch `vision2040/nav-2`)

Five navigation surfaces each hand-rolled their own tabs, icon buttons, menus and "Done" header, and only the map rail had real keyboard support. The shared pieces now exist in `webview-ui/src/design`; nothing outside the design gallery uses them yet (Settings adopts them in Nav-3), so users see no change.

- **`Tabs` / `TabPanel`**: WAI-ARIA tabs. A labelled `tablist`, one tab stop on the selected tab, arrow keys move and select (Up/Down when vertical), Home and End jump, disabled tabs are skipped, a visible focus ring. An icon-only tab keeps its name as `aria-label` and tooltip, so a narrow sidebar is no longer unnamed.
- **`Toolbar`**: `role="toolbar"` with a roving tab index (one tab stop, arrows, Home, End). The map rail had no toolbar semantics.
- **`RailButton`**: a 32 px icon button with a mandatory label; a toggle sets `aria-pressed`, a menu trigger `aria-expanded`; a button that cannot act stays focusable, `aria-disabled`, with its reason as tooltip and description; a capped badge.
- **`Menu`**: the map rail's "More" menu extracted (arrows, Home, End, Escape returns focus, Tab or a click elsewhere closes, disabled items state why). The map rail still uses its own copy; moving it over belongs to the map lane.
- **`SubviewHeader`**: the title and one Done button every sidebar sub-view needs, and Escape closes the view unless a menu, dialog, listbox or text field has taken the key.
- Labels are required by the types (`@ts-expect-error` tests), and 25 new tests cover the keyboard paths. The gallery screen `design-primitives` shows all five and stays at 0/0/0/0.
- The harness themes gain `--vscode-menu-selectionForeground` (VS Code always defines it; the approximation lacked it, which made a focused menu item read as dark text on blue).

### Added — every map tool panel resizes, in every direction, from one shared primitive (branch `vision2040/polish-map`)

The Layers, Search, Pins, Draw, Measure and other panels opened from the map rail were a fixed 300 px. They now resize, and a size is remembered per panel and per window state.

- **Docked** (map 960 px and up): drag the panel's left edge to change the column width (260 to 640 px, and the canvas always keeps 360 px). **Floating** (600 to 959 px): drag any edge or corner; the opposite edge stays put. **Bottom sheet** (below 600 px): the existing top handle, now remembered.
- **Keyboard**: the width and height separators take the arrow keys (16 px, 64 px with Shift), Home and End go to the smallest and largest size, and a double-click (or Home) restores the default. Top, right and corner handles are pointer-only so the tab order stays short.
- **Stays usable**: the stored size is clamped to the current map on every use and never rewritten, so a panel squeezed by a small window gets its size back when the window grows. A floating panel keeps the whole panel on screen and covers at most 40% of the canvas (the map-polish coverage rule still holds; `coverage.mjs` is unchanged). Sizes are saved once on release, not per pixel.
- **Smooth**: while the pointer is down the panel element is resized directly, so React and the map do not re-render per pixel. The canvas gives up or takes back a docked panel's width once, on release.
- New harness screens `map-panel-docked-resized`, `map-panel-overlay-resized` and `map-panel-resize-keyboard`.

### Changed — the Layers panel: one compact row per layer, grouped by origin, with one menu (branch `vision2040/polish-map-layers`)

Reported on the installed 0.4.4 build: every row carried a drag handle, a checkbox, a swatch, a "Limited layer" chip with a warning icon, five emoji buttons, an always-open opacity slider, up and down arrows and a red delete, so four layers filled the panel and names truncated ("watershed_basi...").

- **One line per layer**: `[grip] [eye] [swatch] name [warning] [note] [duplicate] [more]`. The eye replaces the 13 px checkbox (24 px target, `aria-pressed`). The swatch is the legend key (fill for polygons, a stroke for lines, a dot for points, the ramp for rasters). Names wrap to two lines, and show in full when the row is selected; the full name is also the tooltip.
- **Select a row to see its opacity and style.** The drawer under the row has the opacity slider, and Style, Attributes and Details toggles (the existing symbology editors, attribute table and inspector, unchanged). Opacity is no longer open on every row.
- **One "more" menu per row** replaces the emoji buttons: Zoom to layer, Rename, Style, Opacity, Attribute table, Cluster points, Details and provenance, Save to workspace, Export as GeoJSON, Open source file, Reload source, Open provenance record, Copy tool name, Copy run ID, Move up, Move down, Remove layer. Drag reorders inside a group; Move up and Move down stay in the menu (disabled with a reason at the ends) so reordering still works from the keyboard. The new `OverflowMenu` is shared with the Pins panel.
- **Grouped by origin and collapsible**: Tool output, Loaded by you, Workspace files, Earth Engine, Other.
- **Provenance stays honest.** A real warning (missing provenance, a source that changed, a preview that is not the full data, a simplified geometry, values not loaded, a mock tile layer) is one warning icon on the row with its text as the tooltip and accessible name, and opens Details. "Limited layer" is a capability note, not a warning: one quiet info icon on the row, or one line on the group when every layer in it has the same note. The status chips ("Analysis output", "Editable vector") are gone from the row and stay in Details. `tool` and `_run_id` are in Details > Provenance with copy buttons, and in the menu as Copy tool name and Copy run ID. A layer with no run record still says so (`NO_RUN_RECORD`); nothing is invented.
- **Remove is one quiet menu action with Undo.** No per-row delete button. Removing a layer, Remove duplicates and Remove all layers show an Undo bar for ten seconds; undo re-adds the layers through the host and restores visibility and order. Removing several layers asks first. The Undo bar and the confirmation stay pinned to the bottom of the panel, so they are never below the fold.
- **Duplicates from restores are flagged, not silently merged**: layers with the same name, tool, run and source path get a duplicate icon, and the group offers "Remove duplicates" (keeps a visible copy, otherwise the first). Hand-loaded layers with no run or path are never called duplicates.
- **Toolbar**: `Add` (file, URL), the summary, one show or hide all toggle, and a menu (Save scene, Open scene, Show all, Hide all, Remove all layers). The global "show all details" toggle is gone (details are per layer, on demand). The footer line "N restored from earlier sessions" is now a tooltip on the summary; the older-layers notice stays, with Restore.
- **Review fixes.** Every warning is also written out in Details (a list, readable without hover). Rename from the menu keeps its field focused. Scrolling inside a long menu no longer closes it, and the first item takes focus once the menu is placed. Undo gives back opacity and clustering, keeps the raster values until the undo window closes, and back-to-back removals each stay undoable. The host is asked first for remove, clear and undo, so the panel never shows what the host refused. The list reads like a GIS legend: the top row is the layer on top of the map (the list is the persisted draw order reversed, and MapView and the panel share one `drawOrder`), the drawer says "Layer 3 of 11 from the top of the map", Move up moves toward the top, and Move up, Move down and drag work across groups, and a collapsed group shows how many of its layers have warnings. Duplicates also compare a content fingerprint (geometry, raster, tile URL, dates, bands, filter), and the confirmation lists the names.
- New harness screens: `map-layers-selected`, `map-layers-menu-open`, `map-layers-long-names`, `map-layers-many`, `map-layers-restored`, `map-layers-confirm-undo`, `map-layers-collapsed-group`.

### Changed — the pin card has an explicit Save, a dirty state and a "Saved" that means the host acknowledged it (branch `vision2040/polish-map-pins`)

The owner's report: the pin card has an editable name and note and no way to confirm them. Edits did autosave, invisibly (the name on Enter or blur, the note on blur).

- **Edits are a draft until saved.** The footer reads "Unsaved changes" with a Save button. Enter in the name saves, Ctrl or Cmd+Enter in the note saves (a plain Enter is a new line), Escape throws a field's draft away. Name and note are saved together as one undoable edit. The toast after it says "Pin updated", not "saved": it is the local edit with Undo, and only the card's own line says Saved, after the host has. (The toast also used a colour that was 1.6:1 on a light theme; it now follows the theme foreground.)
- **Nothing is lost.** Moving focus out of the card, closing it, or selecting another pin commits the draft first.
- **"Saved" means the host said so.** Every save sent to the host now carries a sequence number (`saveSeq`), and the host echoes it in `aihydro-map-save-ack` (host change in `VscodeMapPanelProvider.ts`: one extra field). The card reads "Saving" until the ack for that save or a later one arrives, then "Saved". A save with no answer in 10 s reads "Not saved to the project" with Retry. A save made before the project is known (nothing can be sent) reads "Saved on this device only", never "Saved". The same `pendingSync` and per-project ack rules from the data-safety work apply unchanged.
- The footer "Your note. Not a measurement." stays: it says what a pin is.
- **Review fixes.** A draft typed for pin A is saved onto A even when the card switches to pin B without a focus change (the card is keyed by pin, and the save carries the pin id). A save the host refuses now says which pin was not saved, in the one toast shown after the reload (it used to be replaced by a generic one), with a Copy note button for the unsaved note. The host runs pin saves one at a time in the order sent, so a later acknowledgement can never cover an older write that landed last.
- New harness screens `map-pin-dirty`, `map-pin-saved`, `map-pin-saving`, `map-pin-save-failed`.

### Changed — the other map panels and chrome follow the same rules (branch `vision2040/polish-map-chrome`)

- **Pins panel**: rows are name and coordinates plus one "more" menu (Zoom to pin, Rename, Delete pin) instead of three icon buttons, one red. The top row is Add pin and a panel menu (Add pins from a layer, Export pins, Clear all pins with the existing confirm).
- **Search panel**: emoji (a magnifier, a pin, a hammer, an hourglass, check and cross glyphs) are codicons, 9 and 10 px text is 11 to 12 px, every control is 24 px or more, and Search, Go and Save view use the same button, field and section-header styles as the other panels.
- **Draw ROI**: the header says "Draw ROI" like the rail (it said "Create vector"); Polygon, Line and Point are one row of three. The "Sketches & tracker" section under it no longer repeats Poly and Line buttons, has one title and one menu (Import, one sketch per point of a layer, six export formats), and shows its collections and filters only once there is a sketch.
- **Measure**: the same buttons and hint text as Draw.
- **Reference tab, ROI strip, identify card, draw hint**: emoji to codicons, text under 11 px raised, buttons to 24 px (the identify card's previous, next and close buttons were 22 px glyphs; the feature routing badge was 8 px uppercase). The Reference tab took its colours from the map style, so in the light and high-contrast-light themes its text was white on white (1.0:1); it now uses the theme colours.
- **Review fixes.** "Save ROI as" asked for a name with `window.prompt`, which does nothing in a VS Code webview; the strip now has an inline name field. The identify card has a harness screen (`map-identify-card`) that renders the production card with selected features, a click point and a raster reading, since a canvas click does not reach deck.gl in the harness.
- New harness screens `map-search-panel`, `map-draw-panel`, `map-measure-panel`, `map-reference-tab`, and a unit test for the identify card (the harness cannot open it: a canvas click does not reach deck.gl there).

### Changed — Settings is keyboard-operable and named at any width; every sidebar sub-view closes the same way (Nav-3, branch `vision2040/nav-3`)

Found in the navigation audit (N3, N14). Below 500 px, the width the sidebar usually has, the Settings section list was a column of unnamed `div`s with no keyboard access: a keyboard or screen-reader user could not reach "Features" or "Terminal" at all. Above 500 px only the selected section was reachable, the focus outline was removed, and every switch logged to the console.

- **Settings sections are a real tab list** (the `Tabs` primitive from Nav-2): the list is named "Settings sections", each section is a tab with its name (as `aria-label` and tooltip when only the icon is drawn), the arrow keys, Home and End move between sections and select, only the selected tab is a tab stop, and the focus ring is back. The icons are codicons (Settings no longer imports `lucide-react`). The old `TabList` and `TabTrigger` are gone; `data-testid="tab-<id>"` is unchanged.
- **One header for Settings, MCP Servers, External Connectors, Skills and History**: the title and one Done button, from `SubviewHeader`. Escape closes the view, unless a menu, dialog, dropdown or text field has taken the key, so Escape never discards an edit. When a sub-view closes, the keyboard goes back to the chat input instead of the page.
- **The view-title buttons show which view is open.** The webview reports the sidebar view it is showing (new `setSidebarView` call), the host sets the `aihydro.sidebarView` context key, and the History, Settings, Hydro Tools & Data Sources, External Connectors and Skills commands read it with `toggled` clauses (the key resets to "chat" when the sidebar is disposed; an unknown value counts as "chat" so no button stays stuck). Needs the installed build to see: the toggle is VS Code UI.
- **Focus returns to the chat input only when it is safe**: not while a run is in progress (Escape in the composer stops a run, and a double tap would end a long task), and not when something already has the focus (the "Focus pending prompt" command from a sub-view lands on the approval). 6 tests. The committed `proto/descriptor_set.pb` is regenerated, and CI now fails if it is stale.
- **Harness.** The `settings-*` screens now assert the named tab list, the selected tab and the panel at every width; new `settings-keyboard` presses ArrowDown twice and asserts the third section is selected. Budgets: `connectors` 8 to 7 small targets and the MCP, Skills and History headers shrink at the reference cell; nothing rose. 5 new Settings tests, 5 host tests for the context key and the `toggled` clauses.

### Changed — Hydro Tools & Data Sources: Installed first, real tabs, a named switch, the tools status (F-MCP1, branch `vision2040/f-mcp1`, stacked on Nav-3)

From the navigation audit (N12). The view had three names ("Hydro Tools & Data Sources" in the palette, "MCP Servers" as its title and in the Navbar), tabs that were styled buttons with no tab semantics, rows you could only expand with the mouse, an unnamed 20 x 10 px on/off switch coloured green (the colour reserved for approved claims), and nothing that said whether the tools were healthy.

- **Installed is the first tab and the one that opens** (it used to open on Marketplace when that was enabled): what is already connected is what people come to check. Tabs are Installed, Marketplace, Remote servers, on the `Tabs` primitive (arrow keys, Home, End, named list).
- **The tools status sits above the servers**: the same row as the chat home and Welcome (version, healthy, trusted, and the Repair or Trust action that fits), so the answer to "is it working" is in the view the palette sends you to.
- **Each server's name is a button** that says whether its details are open (`aria-expanded`), so the keyboard can open a row.
- **The enable switch is a named button** ("Enable ai-hydro"), has a 28 x 24 px target, and uses the theme's button colour, not green. Restart and Delete name their server; the status dot has a text name (Connected, Connecting, Disconnected).
- **One name:** "Hydro Tools & Data Sources" for the view title and the Navbar tooltip, recorded in `docs/ui-naming.md`.
- **Delete asks first.** Both Delete buttons (the trash icon and "Delete Server") now show "Delete <server>? It is removed from your MCP settings." with Cancel and Delete (Escape cancels). Asking for Marketplace while it is disabled shows Installed, selected, from the first render.
- Harness: `mcp-configure` now opens the default tab and asserts Installed, the status row and the named switch; new `mcp-installed-unhealthy` asserts the status row shows the unhealthy state beside the server list. 10 new tests.
### Changed — fewer lightbulb actions, a status bar that names the product, and a study item (Nav-6, branch `vision2040/nav-6`)

From the navigation audit (N15, N16). AI-Hydro's code-action provider was registered for every file (`"*"`), so the editor lightbulb offered "Add to AI-Hydro", "Explain with AI-Hydro" and "Improve with AI-Hydro" on every line of every file type, and the status bar said only `Tools 2.8.1` beside other extensions' items.

- **The lightbulb appears in Python, R and Jupyter documents only** (notebook cells are Python or R documents). It offers "Add to AI-Hydro" and "Explain with AI-Hydro"; "Fix with AI-Hydro" appears only when the editor reports a problem on the range, in Python and R. **"Improve with AI-Hydro" is gone from the lightbulb** (it offered to rewrite a researcher's analysis on any selection). The commands stay in the command palette, and "Add to AI-Hydro" stays on its keybinding and the editor context menu, so nothing is unreachable. Data files (CSV, JSON) no longer get a lightbulb, on purpose: "Add" would sit on every line of every data file; use the context menu or the keybinding there. The e2e helper `addSelectedCodeToAiHydroWebview` now uses the keybinding instead of the lightbulb.
- **The tools status item reads `AI-Hydro tools 2.8.1`** (the version is the tools package's, so it says "tools"; the icon still carries ok, busy, warning or error, and the warning background is unchanged).
- **A study item** appears beside it, only while the current chat is bound to a study: `$(location) <study name>`, with an accessible name and a tooltip. It hides when the chat has no study or is cleared. Clicking it opens the sidebar if it is closed, returns it to the chat from any sub-view, and focuses the chat input (new hidden command `aihydro.showChat`); it does not open the study picker (that lives in the chat header chip). A study name containing `$(...)` cannot draw a codicon. Needs the installed build to see.
- 11 new tests (languages and the selector, Fix gating, no "Improve" string, status text in every phase, the study item's show, hide, no-repaint and throwing-sink cases).
### Fixed — review follow-ups: nav primitives, harness teardown, empty catalogue replies (branch `vision2040/nav-followups`)

- **`Toolbar`** re-evaluates its tab stop when a button's `disabled` changes (a disabled current button hands the stop on). **`Tabs`**: when the selected tab is missing or disabled, the first enabled tab is the one tab stop. **`RailButton`**: `popup` sets `aria-haspopup` (`expanded` alone no longer claims a menu); a badge count is part of the accessible name ("Alerts, 3"); `showReason` draws the disabled reason as visible text.
- **Screen harness:** the `Screens` shards failed on `requestfailed(net::ERR_ABORTED)` for basemap tiles at teardown. The page cancels tiles the router has not yet been handed; those cancelled tiles are no longer counted as escapes (a live response would still fail the run). The "1190 live requests per shard" in `summary.json` is `externalRoutedRequests`, the requests the harness answered from fixtures, not traffic that left; `scripts/ui-screens/README.md` now says so.
- **MCP marketplace card** and **Skills** tolerate a host reply with no `aiHydroStars` or no `items` (the proto default), showing 0 instead of "undefined" or a crash.

### Changed — Export, Transect, the sketch tracker and the workspace-files list follow the same rules (branch `vision2040/polish-map-rest`)

The owner asked for all of the map's panels to be polished. These four were the ones left with small targets, small text, emoji and fixed dark colours.

- **Export** (the Map Plate Composer): 31 controls under 24 px are 24 px (one `.map-export` rule, since the panel is styled inline throughout). Its panel, border and field colours came from the map style, so in the light and high-contrast-light themes dark text sat on a hard-coded dark panel (1.5:1); they now use the theme. Status colours (blocked, ready, warnings) use the theme error, foreground and warning colours.
- **Transect profile and the sketch tracker**: emoji and glyph buttons are codicons, 8 to 10 px text is 11 px, controls are 24 px, and status, priority and collection colours no longer carry the text (the text uses the theme foreground and the colour is a bar beside it). The empty messages no longer point at buttons that are gone.
- **Workspace files you can add**: the same header and chip button as the other lists, 24 px buttons.
- New harness screens `map-draw-sketches` (two sketches), `map-transect-saved` (one saved transect) and `map-layers-workspace-files` (the fixture host now lists workspace geo files). All three, and the Export screens, read 0 small targets, small text and contrast failures at dark and hc-light by 400, 800 and 1280.
### Changed — explorer subagents, PR-0: the CLI subagent leftovers (branch `vision2040/subagents-pr0`)

Owner decision H1 (2026-10-28) approved in-process, explorer-only subagents (`docs/vision-2040/plans/subagents.md`, PR-0 to PR-3). The CLI path itself was already removed in Wave 0 (X0-6); this finishes PR-0 against current `main`.

- **`subagentsEnabled` is no longer macOS-only.** `updateSettings` used to refuse enabling it anywhere but macOS because the `aihydro` CLI subagent only ran there. In-process explorers have no platform dependency, so the gate is gone (and a duplicated write of the same key). The setting stays default off and is not yet shown in Settings; the toggle returns with the tool in PR-2.
- **Guard tests.** New source-level checks (`subagentCliRetired.test.ts`) fail if anything reads `AIHYDRO_PROFILE` (only the approval terminal's environment scrub may name it), probes `aihydro version`, or brings back the deleted CLI modules. `aihydro "..."` stays denied by `commandPolicy` in every setting.
- **Tests.** The old `updateSettings.test.ts` sat outside the mocha glob and could not compile, so it never ran; it is replaced by `__tests__/updateSettings.subagents.test.ts`, which does.

### Added — explorer subagents, PR-1: the host core, not yet exposed (branch `vision2040/subagents-pr1`)

The engine for in-process, read-only subagents (plan `docs/vision-2040/plans/subagents.md`, PR-1). Nothing calls it yet: there is no `spawn_subagents` tool, no setting in the UI and no prompt text, so behaviour for users is unchanged. PR-2 exposes it.

- **A child is a headless model loop with its own conversation, state and API handler** (`SubagentRunner`). It runs tools through a `ToolExecutor` built for one profile (`ToolExecutorOptions.profile`): the registry holds exactly the explorer allowlist plus `report_findings`, and any other call is refused with a result before a handler or an ask. The profile is per executor, not a process-wide environment variable, so a child cannot restrict (or fail to restrict) the parent.
- **Explorer allowlist v2** (`agentProfile.ts`, `explorerPolicy.ts`): `read_file`, `search_files`, `list_files`, `load_mcp_documentation`, `use_mcp_tool` (READ class on the trusted first-party server only, unchanged) and `access_mcp_resource` (trusted server only; new, fail closed). Removed from the explorer because they act on the parent's task, raise the parent's asks or leave the machine: `web_fetch`, `ask_followup_question`, `attempt_completion`, `plan_mode_respond`, `condense`, `summarize_task`, `focus_chain`.
- **A child is never more capable than its parent** (`capFor`): the intersection of the profile and what the parent can call, no auto-approve ceiling at all in an untrusted workspace, and no spawning from a child. `AutoApprove` takes a ceiling: a child ignores YOLO, "execute all commands" and edit grants; it auto-approves only its own reads and MCP, and only when the user's own settings approve them.
- **Every child approval is the parent's ask** (`ParentAskBridge`): one pending ask at a time, first in first out, partial asks dropped, only `tool` and `use_mcp_server` asks allowed, and the origin stamped by the host (`AiHydroMessage.subagentOrigin`, via a new `meta` argument on `Task.ask`). A child's `say` goes to its own in-memory list and never to the parent's, because that would move `lastMessageTs` and supersede the pending ask.
- **Budgets and stopping**: 30 tool calls, 10 minutes, 40,000 output tokens, 80% of the context window, and a USD cap that applies only when the provider reports cost. A breach ends the child as `partial` with its last message and the cause named; repeated refusals end it `blocked`. Stop (the parent aborting) or a cancel ends a child within one poll interval, including one waiting on the user or on its model.
- **`report_findings`** is the child's only exit: validated, size-capped (every cut named), written by the host. `formatReportsForParent` wraps reports as untrusted text with no `<` surviving from the child.
- **A record per child** at `<task dir>/subagents/<childId>.json`: profile and allowlist hash, prompt and its hash, requested and returned model, times, status, usage, each tool call (name, server and tool, arguments hash, approval, result) and the report. Server RunRecords do not carry agent identity until the server seals it (audit WP-H8), so this file is the only place that says which agent made a call.
- **Tests**: runner, supervisor (bounded fan-out of 3, queueing, Stop and cancel within 2 seconds, one parent ask at a time), capability (every tool outside the allowlist is probed and refused with no side effect), auto-approve ceiling, ask bridge, report validation, and boundary tests (no subagent module names a claim, promotion or approval tool; none calls the parent's `say`). The end-to-end test has a parent spawn explorers where one tries a write and a command and is refused, one is cancelled, and the rest report.

### Added — explorer subagents, PR-2: `spawn_subagents`, the status row and the approval chip (branch `vision2040/subagents-pr2`)

The feature the user can now turn on (Settings > Features > Subagents, off by default, all platforms). It rests on PR-1; PR-3 adds `_meta` identity, export and docs.

- **`spawn_subagents`** takes 1 to 4 self-contained prompts. It is in the prompt and the tool registry only while the setting is on (a call while it is off gets an explicit result), never in a child's. **Every launch asks** (a `tool` ask showing the prompts, the model, the budget and what an explorer cannot do), never auto-approved, not even in YOLO. No "Always".
- **One status row per call** (`subagent_status`, a new say kind and proto enum 1003), never folded at any detail level: each explorer's state (queued, running, waiting for you, done, stopped early with the cause, blocked, failed, cancelled), last tool, calls, tokens and cost; expand for its calls and record path. The host rewrites it in place at most four times a second without moving `lastMessageTs`, so a pending approval is never superseded.
- **A child's approval is the parent's pending card**, with a chip "From Explorer 2 · read-only" and the first line of its prompt (`subagent_origin_json`, proto field 1011, host-stamped). It is never folded while pending; once answered it is lifted by name ("You approved for Explorer 2: ..."). **No "Always"** on a subagent's ask. The sidebar badge, the "Approval waiting" pill and the live region all name the explorer.
- **Stop cancels everything**: the trailing status row counts as a running task, so Stop and Escape are offered; every child reaches `cancelled` within one poll interval.
- **Task totals include the children's tokens and cost** (the status row is summed in `getApiMetrics`); the context-now figure does not.
- **What the parent gets back** is one `<subagent_reports untrusted="true">` result: status, a validated summary and findings capped at 4,000 characters each, usage and the record path. The tool description tells the model to treat it as unverified text and to open the source a report names before relying on it.
- Not included: a `general` or `data-runner` profile (PR-4, needs its own owner decision), parallel data fetches, and the compact local-model prompt variant (it has no MCP tools).
- **Screens**: `chat-subagents-running` and `chat-subagent-ask`.

### Added — explorer subagents, PR-3: agent identity on MCP calls, docs and decision record (branch `vision2040/subagents-pr3`)

- **A subagent's MCP calls say who made them.** `_meta["aihydro/context"].agent = {agent_id, parent_agent_id, role}` is added to every `use_mcp_tool` call a child makes; `chat_id` stays the parent's and `client` stays `"vscode"` (evaluation sealing rejects another client label). The main agent's context is unchanged (no `agent` key). The child record states the same identity.
- **Not sealed yet.** The server reads only `study_id`, `workspace`, `chat_id` and `client`, so the agent block is ignored there and is not in server RunRecords. Until the server seals it (audit WP-H8, an aihydro-tools change that is not part of this repo), the per-child record `<task dir>/subagents/<id>.json` is the only place that says which agent made a call. Do not describe child calls as agent-attributed server records.
- **Export.** The capsule and defensibility exports are server-side over `~/.aihydro/sessions` and do not read the extension's task directory, so `subagents/` is not in them, and adding it is a tools-side change. The extension's own "export task" is a markdown of the conversation; a spawn call's wrapped reports (with record paths) are part of it.
- **Upgrade: a stored `subagentsEnabled: true` from the CLI era is reset to off, once** (`resetLegacySubagentsEnabled`, marker `migrations.subagentsEnabledReset.v1`). That key used to mean the removed macOS-only `aihydro` CLI subagent; it now means in-process explorers, which the user has not been shown, so it must not turn them on by itself. A choice made after the reset is kept.
- **Host-side name denylist for explorer MCP calls**: `start_session`, `aihydro_rebind_chat`, the claim, promotion, pre-registration and approval tools and the project-binding tools are refused by name before any annotation is read, so the guarantee does not rest on a server's annotations alone.
- **The wall clock stops while an explorer waits on you**, so a child never times out behind an unanswered approval and leaves a ghost card. Working time still counts.
- **Child-controlled labels (the MCP tool name shown on the status row) are cut to about 80 characters.**
- **Docs:** `docs/guide/subagents.md` (what a user sees, what an explorer can and cannot do, limits, where the record is), `DECISIONS.md` (the decision, the allowlist change, the provenance limit).

### Fixed — the task header no longer overlaps the study and cost chips (branch `vision2040/polish-chat`)

Reported on the installed 0.4.4 build: at about 400 px the study chip (`usgs_01031500_hydro_data`) sat on top of the cost chip ($0.2555) and "New task" was crowded. Cause: the study id span was `shrink-0` ("never truncated") inside a chip capped at 132 px, so a real-length id overflowed the chip into its neighbour; the right cluster was `flex-shrink-0` and could not wrap.

- The title row is a wrapping flex row. Chevron, copy and delete stay first; the study chip, cost chip and "New task" form a right cluster that drops to a second row when it does not fit. Nothing overlaps at 280, 400 or 800 px.
- A long study id is cut with an ellipsis inside its chip (the label loses width first); the full id stays in the tooltip and the accessible name.
- N4 (`nav-ribbon-audit-2026-10-30.md`): the expand toggle is now a `<button aria-expanded>` with a name ("Show/Hide task details") instead of a click handler on a div; copy, delete and "New task" are 24 px tall instead of 10 px (`max-h-3` removed), so the header's own controls are no longer small targets. The screen checker still counts 1 small target on the chat screens (budgeted in the new entries): the composer's 22x22 toolbar button, not part of the header. Budgets of the existing chat screens were not tightened (they may only shrink, and CI passes either way).
- Harness: `chat-header-long-study` and `chat-header-long-study-collapsed` (a 40-character study id with a label, $0.2555) with first budget entries.

### Added — the AI-Hydro Map opens beside the chat when the sidebar first shows (branch `vision2040/polish-map-open`)

- New setting `aihydro.map.openWithChat` (default on, window scope). When the AI-Hydro sidebar chat is first shown in a window, the map panel opens in the second editor column, once.
- It never takes focus from the chat (`preserveFocus` on create and reveal). It opens only for a visible sidebar (the trigger is the view being resolved visible or becoming visible, never activation), is skipped if a map tab already exists (including one VS Code restored), and fires after a 1.2 s delay re-checked at fire time (sidebar still visible, setting still on) so the chat renders before the map bundle loads.
- Once per window session: if you close the map it stays closed until the window reloads. The Map button and command are unchanged.
- The pending delay timer is cleared when the extension is disposed.
- Layout and cost: the map opens in the second editor column (`ViewColumn.Two`, as the Map button does). With no editor open that creates a second editor group beside an empty first one, so the editor area is split with the map on the right. The map webview uses `retainContextWhenHidden`, so a map opened this way keeps its GPU context alive for the window even if you never use it; users who do not want that cost should turn the setting off.
- The e2e profile turns it off (`E2E_DEFAULT_USER_SETTINGS`); the screen harness has no extension host, so it is unaffected.

### Fixed — file chips for images, PDFs and data files open instead of "Could not open file!" (branch `vision2040/polish-open-file`)

Reported on the installed 0.4.4 build: clicking `hydrograph_01013500.png` or `watershed_01031500_map.png` in an answer showed "Could not open file!". Cause: `openFile` (`src/integrations/misc/open-file.ts`) sent every path to the text-document API, which rejects binary files, and its catch block discarded the reason.

- Files are classified first. Images, audio and video open in VS Code's own viewer (`vscode.open`) in the editor. A PDF opens in the system viewer unless a PDF viewer extension is installed (an extension id containing "pdf"), in which case it opens in `vscode.open`; never a binary notice. Text files still use the text-document API with the caller's `preserveFocus`/`preview`. Unknown extensions are sniffed (`isbinaryfile`).
- GeoTIFF, netCDF, Parquet, HDF5, GeoPackage, NumPy, archives, office files and installers/packages (`.exe`, `.msi`, `.dmg`, `.pkg`, `.vsix`, `.app`; never run from a chat link) have no VS Code viewer: they are selected in the Explorer and a message names the format ("dem.tif is a GeoTIFF raster, which VS Code cannot display...") instead of an error.
- A missing file says `File not found: <path>`; any other failure says `Could not open <path>: <reason>`. Directories are revealed in the Explorer.
- `file://` URIs and quoted paths are accepted. Chips now also match absolute paths, Windows drive paths and names with spaces (the host still checks that the file exists before showing a chip).
- Chips are scoped: a path gets a chip only if it is an existing file (after symlinks) in ANY workspace root (a relative path is tried against every root, not just the active folder) or in a place aihydro-tools 2.8.5 writes outputs when a study has no workspace: `$AIHYDRO_HOME/sessions/<id>/outputs`, `exports`, `models`, `surrogate`, `inundation_physics`, `inundation_surrogate`, `data_jobs`. The rest of `AIHYDRO_HOME` (`trust`, `approvals`, `registry`, session records) and anything else, such as `~/.ssh/...`, gets no chip, and `openFileRelativePath` refuses it.
- 15 unit tests (`src/integrations/misc/__tests__/open-file.test.ts`).

### Fixed — no empty "Worked <1s" rows, no "Resumed a completed task" above a follow-up (branch `vision2040/polish-transcript`)

Reported on the installed 0.4.4 build: a stray "Worked <1s" row after every answer (also after a task completed), and "Resumed a completed task" above a new question.

- Cause: the presenter folds every non-prose message (model requests, checkpoints) into a work group, so a plain answer produced one or two groups whose facts were all zero except cost; the group after the answer is the checkpoint and request that close the turn.
- A group with no tool work (no tool, not-run call, lifted line, retry, failed request, reuse or revision) is no longer a row, at Focus and Normal. The live tail group stays while the task runs (it is the "Working" row). Verbose is unchanged. A group that did anything (including a failed or retried request) still shows.
- "Rewind to this message" is computed before the empty groups are dropped, so a chat-only turn still has its rewind target. Its cost remains in the task header (the total is computed from the messages, not from the rows; a test covers it). Known loss: a checkpoint that sits in a dropped group after the first one in a turn (for example the one taken as the answer completes) no longer has a "Rewind this work" row; the turn's first checkpoint still backs "Rewind to this message", and a group that ran tools still shows its own rewind.
- The "Resumed a completed task" divider is no longer drawn at Focus and Normal (the question follows at once and nothing was lost; the presenter still emits it, the view hides it). "Resumed from an interrupted task" still shows, and Verbose is unchanged.

### Fixed — audit findings say why a cited number is flagged; "Referenced this turn" no longer says "no runs" beside run ids (branch `vision2040/polish-audit-findings`)

Reported on the installed 0.4.4 build: "8 findings need review", dotted underlines on 774.15 km², 7,305 values, 7,300 days and 2,262 values in text that carries `[run:...]`, and a follow-up answer reading "Referenced this turn: no runs or claims" while quoting the same numbers. Read from the owner's transcript (task 1793340989672, answer rows 91 and 93), the cause is not the auditor miscounting cited numbers:

- The model wrote its run references as `[run:watershed.0b124654840f]`, with no `#<path>`. The grammar is `[run:<id>#<key_outputs.field>]`. The auditor reports each as `malformed_marker` and the marker binds nothing, so the numbers beside it are `uncited_number`. The other findings are numbers with no reference in their sentence ("2,262 of the 7,305 values" in the caveats line; the second 7,305).  The reported count is the sum of the two groups.
- The same shape is invisible to the UI: markers need `#path` to be chips, so the answer's evidence strip and "Referenced this turn" counted no runs.
- The gate that asks the model to fix this before the user sees it did not run on either answer (no revision rows). For the follow-up the reason is in the code: a resumed task starts with an empty gate state, `aihydro_chat_status` was never recorded as "study bound", so eligibility said `study-not-bound`. For the first answer the transcript does not say; candidates are an unconfirmed launcher (the gate needs a trusted server) or a server that does not advertise the graded schema.

What changed (nothing here lets an unproven number pass; the audit's decisions are untouched):
- A finding about a number beside a `[run:<id>]` reference, and the malformed-marker finding itself, now read "Run reference has no #path, so the value could not be checked" (summary line and underline tooltip) instead of "Not linked to a run". The summary adds "N run references have no #path".
- "Referenced this turn" counts run ids the answer names without `#path`, so it no longer says "no runs or claims" beside them.
- A resumed task's gate was never eligible (`study-not-bound`). A first-party `aihydro_chat_status` call now only marks the binding as probed (`bindingProbed`), which makes the gate eligible; it never supplies a study id, because the call is model-invoked and the host should not take a study id from model-invoked output (tools >= 2.8.2 refuse a differing `chat_id` with `CHAT_ID_MISMATCH`, so a spoof would not work there; this is simpler and holds against any server). The audit asks the server itself with the host-issued chat id and fails closed. `aihydro_rebind_chat` clears the cached study. Not done: the post-audit check still compares two answers from the same server; an independent comparison (for example with the host's study-chip state) needs plumbing into `runFinalAnswerAudit`.
- Harness: `chat-answer-audit-pathless-run`.

Needs a tools change, not made here (aihydro-tools `ai_hydro/audit/resolver.py`): accept `[run:<id>]` when that run exists and holds a leaf that matches the printed value (the only case provably covered by a cited run), or return a `fix_hint` that names the missing `#<path>`. The "7,305 daily values" sample-size decision is not touched.

## [0.4.4] — 2026-10-31 (owner feedback on 0.4.3: the "5 paused" chip; pairs with aihydro-tools 2.8.5)

### Changed — the paused-tools chip says which tools, which servers, and why, and offers Trust only where it applies (branch `vision2040/paused-chip`)

Reported on the installed 0.4.3 build: the chip read "5 paused" and its popover said "5 MCP tools paused... 3 tools: the server declares the tool may be destructive; 2 tools: the server is not trusted (its launcher changed or is not registered). To fix it, ..." with a "Trust this launcher..." action. It named no tool and no server. The real causes, from the owner's settings: `aihydro-tools` (launcher already confirmed) holds 3 grants on tools it declares destructive, and `swatplus-builder` (a third-party server, `swat mcp`) holds 2. Both are paused by design. A third-party server is never trusted (`not_first_party_name`), and for an untrusted server the tool annotations are never read, so a third-party tool is paused as "not trusted" whatever it declares. The first-party launcher was fine, so there was nothing to fix and the Trust action did not apply (the host would only have said "not an enabled AI-Hydro Tools launcher").

- **The popover lists the paused tools by name, grouped by server and cause**, each with a plain reason: "swatplus-builder: run_workflow, workflow_status: third-party server, so each run asks you"; "aihydro-tools: ...: may change or delete data, so each run asks you". More than 8 names show "and N more" (all names are in the hover title).
- **"Trust this launcher..." appears only when it can fix the cause**: the server has a first-party name, is enabled, and is launched the first-party way (`trustActionFixesServer`, mirroring the host's `firstPartyCandidates`). It sits under that server's group, names it (also in its accessible name) and says what a click does: it opens a confirmation showing the exact command, and nothing is trusted unless you confirm it there. A third-party server never gets it. The host still re-validates and records trust only on your confirmation; no new path records trust.
- **By design is not a warning.** When every paused tool is paused on purpose (destructive declaration, undeclared effect, third-party server) the chip reads "N ask first" without the warning border, the popover says "there is nothing to fix", and "To lift a pause..." is gone. When something can be fixed (a first-party launcher not confirmed, a server not connected) the chip still reads "N paused" with the warning border. "Paused" suggests something stopped that you can restart; for a tool that was never going to auto-run, "ask first" says what actually happens.
- **No per-tool control was added.** The only safe per-tool change is removing a grant, which is already in Hydro Tools & Data Sources (linked from the popover). Nothing here grants, widens or auto-approves anything; destructive and third-party tools stay on ask.
- **Tool auto-run settings popover.** "Toggle all" was a checkbox row inside the list of settings; it is now a "Turn all on" / "Turn all off" button above the list (same action, same defaults). The header no longer repeats the always-allowed MCP count that the "Risky:" line already states; only the paused part is added there ("5 MCP tools ask first").
- **Harness.** New screen `composer-paused-by-design` (the owner's mixed-cause session with synthetic tool names); `composer-paused-grants` now also asserts the Trust action.

## [0.4.3] — unreleased (owner feedback on 0.4.2: trust this launcher, map pins, composer footer, audit findings; sharded screens CI)

### Changed — map pins: one concept, a pin card, a clean context menu, and double-click zooms again (UX program Wave 1, PR X1-M2, branch `vision2040/x1-m2-pins`)

Reported on the installed 0.4.2 build: the right-click menu offered "Drop pin here" and "Add annotation here" (the same action twice), double-click dropped a pin instead of zooming, and clicking a pin showed the raw feature inspector with the internal layer name `__annotations-overlay`, `color: #f97316` and no way to rename or remove it.

- **One concept: Pin.** A pin is a saved point with an editable name and an optional note. Every "annotation" string in the pin path is now "pin" (the default name is `Pin N`; pins saved as `Annotation N` are renamed `Pin N` on load). Lines and areas are no longer in the Pins panel: they are "Sketches", under the Draw tool.
- **Double-click zooms.** The capture-phase double-click pin is deleted and deck's `doubleClickZoom` is on (it is off only while Measure or Draw is active, where double-click finishes the shape). Pins are added from the right-click menu ("Add pin"), the pin tool (press `P`, click the map; it stays armed until `Esc`) or the Pins panel ("Add pin"). The menu footer tip is gone.
- **Clicking a pin opens a pin card**, not the inspector: name (inline editable), note, coordinates, and Ask AI-Hydro / Delineate here / Copy coordinates / Delete. It never shows the layer id or a colour field. Hovering a pin shows its name, not the layer id.
- **Delete is undoable.** Delete from the card, a Pins panel row, the menu, or `Delete`/`Backspace` on the selected pin; a toast offers Undo, and `Ctrl/Cmd+Z` undoes the last pin change (add, rename, note, delete, clear all).
- **Context menu.** `role="menu"` with groups (AI-Hydro, then the object under the pointer, then Map), codicons instead of emoji, arrow-key navigation, and the coordinates as the header. "Drop pin here" and "Add annotation here" are one "Add pin". On a pin there is a pin section (Rename pin, Ask about this pin, Remove pin); on a layer feature the layer section keeps Inspect, Export and "Remove layer". The two delineate actions are labelled for what they do: **"Delineate with AI-Hydro"** opens a chat and the agent runs `delineate_watershed_from_point` (so the run is recorded); **"Quick delineate (no chat)"** runs the interactive MERIT delineation directly (`delineate-point` CLI, method `auto`), refuses outside CONUS without MERIT rivers on the map and above the interactive size limit, and adds the basin to the map without a chat.
- **Pins panel (rail).** List with name and coordinates, rename, zoom to, delete, "Clear all" with a confirm (undoable), Export (GeoJSON), "From layer", and the pin tool toggle.
- **Pins belong to the project, and are written only where they were loaded.** Each project has its own host key (`aihydro.map.pins.v1:<projectKey>`; `prj_...`, or `dir:<hash>` until the tools server knows the folder). The map sends the key it loaded with every save, and the host writes only to that key and only while it still belongs to the open folder; after a folder reorder, add or remove it asks the map to reload instead of writing. `dir:` to `prj_` is an explicit step at load (never a side effect of a save): the two buckets are merged by id, deletions are remembered (tombstones) so a deleted pin does not come back, and collections are merged too. Pins from project A are absent in project B, and collections are per project. Pins added before the project is known stay on this machine, marked, until the host acknowledges it has saved them (`aihydro-map-save-ack`); an unacknowledged pin is shown in the next project that opens the map. Known limitation: if a save's acknowledgement is lost and a different project opens next, that pin can appear in both projects.
- **The pre-project list is never lost.** The old global list (kept on the host, never deleted) goes once to the first real project, marked imported, with a Keep / Clear banner; "Clear them" asks first. Opening the map with no folder never claims it (an earlier claim by "no folder" counts as unclaimed), and two windows cannot both import it (the claim is written and read back before importing). The local copy is removed only when the host's list holds all of its ids. Pins added before the host's first reply are merged in by id; the undo history resets when a project's list is loaded.
- **A slow host cannot hide pins.** The map waits 9 s for the host (its project lookup can take 5 s), keeps retrying with backoff, and sends any save made meanwhile once the project is known. Pins saved while no project was known are marked, and are carried into the project's list the next time instead of being treated as part of the old global list. When the host asks for a reload because the open folder changed, a toast says the last change was not saved.
- **Unreadable pins are set aside, not deleted.** A stored pin with numeric-string coordinates is repaired; one that cannot be read is kept verbatim in `aihydro.map.pins.quarantine.v1`, with a console warning, instead of disappearing on the next save.
- **Harness.** Five screens (`map-pins-list`, `map-pin-card`, `map-pins-imported-banner`, `map-context-menu-empty`, `map-context-menu-pin`); steps may be `{ contextClick }`. The smoke test (`scripts/map-browser-smoke.mjs`) now double-clicks the real map and checks it zooms and creates no pin, then drives P, click, card, Delete, Undo.

### Changed — CI screen harness sharded so it stops timing out (branch `vision2040/ci-shard-screens`)

- **`ui-screens.yml` renders in 4 parallel shards.** The single 714-cell job hit its 60-minute limit on slow runners. `run.mjs --shard i/n` checks a deterministic slice of the registry (sorted ids, striped), with the same `--check`, `--require-matrix-budget` and budgets applied to its screens. Budget-shrink, self-test, bundle guards run once in a `guards` job.
- **Same required check name, stronger coverage proof.** "Screens, budget and bundle guard" is now an aggregator that fails if any job failed or was skipped and verifies the union of the shards' screens equals `run.mjs --list` (each exactly once). `--list` and `--shard` are documented in `scripts/ui-screens/README.md`.

### Fixed — AI-Hydro tools untrusted after the launcher moved, with no visible way to fix it (branch `vision2040/trust-ux`)

- **One action, where trust is the reason.** "Trust this launcher…" now sits on the paused-grant card ("Always for X is paused"), under the transcript's "server not trusted" line, and under the header when the study is unavailable because the launcher is not confirmed. It only asks the host to show its modal confirmation (exact command and path); trust is recorded only after that confirmation, and nothing is trusted automatically. Fail-closed semantics are unchanged.
- **Plain wording.** "AI-Hydro Tools is running from a new location (`<command>`). Your auto-run settings are paused until you confirm it." replaces "not the registered first-party server, or its launch identity changed". The study chip's tooltip says the same instead of "not connected".
- **Stale record.** When the recorded launcher belongs to a disabled or removed server entry and exactly one enabled first-party entry exists, the tools status chip and the confirmation say "Previously trusted: ai-hydro (disabled)." The click is still required.
- **The right entry.** The tools status and "Trust this launcher…" now look at the enabled first-party entry first. A disabled legacy `ai-hydro` entry no longer shadows the running `aihydro-tools` (the chip could read "trusted" while the real server was not).
- **No silent pick between launchers.** The buttons send the server they are about; the host re-validates it (enabled, first-party name and shape) and ignores anything else. With no name and two or more enabled first-party launchers, you choose by exact command, and the dialog says another enabled launcher is registered. The dialog says "AI-Hydro previously recorded" (the first record is written at registration, not by a confirmation).
- **Immediate.** After you confirm, auto-run grants apply to the next call, the servers list refreshes, and the study chip re-resolves, with no reload.

### Changed — answer audit: one human summary line, underlined numbers, plain-language review list (branch `vision2040/audit-findings-ux`)

- **One collapsed line, written for a reader.** The footer under a final answer now reads "3 numbers aren't linked to a recorded run · Review" (neutral note tone for advisory-only: "2 notes to review") instead of "Audit: 0/13 numbers traced · 13 hard · 0 advisory" plus an inline findings list. It is a button with `aria-expanded`; the review list stays closed until opened, and the traced count ("10 of 13 are traced") appears only inside it. The counts are the audit's own (`hardCount`, `advisoryCount`), unchanged.
- **Numbers are marked in the answer.** An untraced number in the prose gets a subtle dotted underline. Hover or keyboard focus shows "Not linked to a run" and, when the audit named a likely run, "Likely from run watershed.0b12… (area_km2)" with the existing run-reference chip. Each marked number has an accessible description. Only the first N occurrences of a number that N findings name are marked, and a number directly followed by a citation chip is never marked.
- **Review list in plain language.** One row per finding: the number, what is wrong ("Not linked to a run", "Link points to a run that is not recorded", "Value differs from the run"), and the text around it. The auditor's repair instructions ("Fix: Add [run:…] immediately after …"), the raw marker and the kind name show only at Verbose.
- **Primary action.** "Ask AI-Hydro to link these" (was "Ask agent to cite", in the action row) sits beside the summary and sends the same fixed follow-up as before. The gate's revision loop is not changed: this is the existing reply path.
- **Clean answers.** "All N numbers traced" as a tiny check line at Normal and Verbose; nothing at Focus. It still appears only when the audit ran and found nothing.
- **Unchanged:** what the gate blocks or allows, every disclosure line (silent revisions, findings that remain, removed values, unavailable audit, held-back drafts).
- **Harness.** New screens `chat-answer-audit-hard`, `chat-answer-audit-advisory`, `chat-answer-audit-clean`; `chat-answer-audit-graded` now expects the new line.

### Changed — the composer footer is one 28 px row of chips; Send, Stop and Add are flat codicon controls (UX program X1-C4, branch `vision2040/composer-footer`)

- **One status row instead of two lines and a paragraph.** Under the input there is one row: an **Auto-run** chip ("Auto-run: 5 on"), a separate **N paused** chip that exists only when MCP "always allow" grants are paused, and the context ring. The row is 28 px tall at every width (it was 47 px at 800 px and 99 px at 400 px).
- **Risk stays visible at rest.** When a risky class is on (all actions, edit any file, run any command, an MCP tool set to always allow, or YOLO) the Auto-run chip shows a warning icon and the word "risky", takes the warning border, and names the risk in its accessible name. The popover lists each reason as a line with a warning icon.
- **The claim sentence moved into the auto-run popover.** "Does not approve claims. Claim approval is a signed step you perform in a terminal (aihydro-approve)." is no longer a permanent row; it heads the auto-run popover, one click from the chip (it also stays in the popover title tooltip). Wording unchanged. This is the owner decision O2 the plan left open, now taken on the owner's 0.4.2 feedback.
- **Paused grants explain themselves.** The "N paused" popover says these tools ask first and nothing runs without you, counts the tools by reason (server not trusted, not connected, effect not declared, declared destructive), and links to Hydro Tools & Data Sources. When the pause is about trust, the popover carries the same host-owned "Trust this launcher…" action as the paused-grant card (`TrustLauncherButton`); it only asks the host to show its confirmation.
- **Send and Stop** are flat 28 px buttons on `--vscode-button-background` with the `send` and `debug-stop` codicons, theme radius and the standard focus ring; no gradient, shadow, scale or fixed blue. Send is disabled while the input is empty.
- **"Start New Task" is "New chat"**, a modest secondary button at the right of the footer instead of a full-width primary bar (owner decision O-P4: demoted and renamed). It still goes through `clearTask`, so the confirm-before-stopping guard applies. Error states keep both buttons (Retry or Proceed, and New chat).
- **One Add menu.** The `@`, `+`, MCP-servers and rules icons are replaced by one **Add** button (codicon `add`, a plus) whose menu holds "Add context (@)", "Attach files & images" and "Rules & workflows". The composer row is now Add, model, Plan/Act and Send at 400 px. The MCP-servers popover is removed from the composer (Hydro Tools & Data Sources owns it). `lucide-react` is no longer imported by `ChatTextArea.tsx`.
- **Tokens.** The composer's new chrome (`composer/composer.css`) uses only design tokens and theme variables on the 4 px grid; the context ring caption uses `--aih-text-caption`.
- **Harness.** New screens `composer-add-menu` and `composer-paused-grants`; `composer-danger-policy` now asserts the visible "risky" marker, the New chat button, and the absence of the old paragraph.

---

## [0.4.2] — unreleased (UX program Wave 1: projects on chats, chat titles, real Focus, project context, map provenance and map chrome; plus the abort-confirm guard and the Wave 0 leftovers)

### Changed — map chrome: a 40 px rail, three states, one panel width (UX program Wave 1, PR X1-M1, branch `vision2040/x1-m1-map-chrome`)

- **The labelled 188 px ribbon is gone.** A 40 px icon rail holds Layers, Search, Pins, Measure and Draw ROI, then More. Labels are tooltips, and text only inside the More menu. Layers now has three tabs (Layers, Basemap, Reference), so Basemap and Reference vectors no longer take rail slots. Fit to layers moved to the zoom cluster. All chrome uses codicons (the emoji panel headers and buttons are gone).
- **Three states, one control.** Rail (default from 800 px), Collapsed (one 32 px "Map tools" button, the default below 800 px, with a badge for the open tool) and Hidden (a 24 px edge tab; Ctrl/Cmd+. toggles it and brings the open panel back unchanged). The chevron at the bottom of the rail collapses it in one click; the edge tab goes to Collapsed in one click. The choice is saved per user (`chrome` in the map workspace).
- **Nothing covers the map.** Panels dock beside the canvas from 960 px (the canvas shrinks by the panel and rail), float over it at 600-959 px, and become a bottom sheet with a drag handle (keyboard: arrows, Home, End) below 600 px, where the rail is forced to Collapsed. One panel width: 300 px, never more than 40% of the map (per-tool sizes and resize grips are deleted). Export and Gallery are centred modal sheets with a scrim, focus trap, Escape and focus return.
- **Conditional tools.** Swipe, Time and Flood sit in More and are disabled, with the reason as visible text ("No time-tagged layers", "No flood layers", "Needs a layer to compare with the basemap"), when there is nothing to act on. Swipe needs one layer, not two (the panel compares a layer with the basemap), a deliberate difference from the plan text.
- **Pins** opens the existing Annotations panel unchanged. Double-click pins, pin removal and the P tool are MP2 (X1-M2) and are not in this PR.
- **History** (the shared map and chat log) is not in the rail: it needs the MP5 timeline and has no panel to open.
- **Layer rows fit the 300 px panel.** The row header and the icon toolbar wrap instead of cutting off controls; long layer names keep their ellipsis and full-name tooltip.
- **Bottom bar.** The attribution text no longer runs under the zoom readout: it ends in an ellipsis with the full text as a tooltip, and the zoom, scale, coordinate and compass controls keep their width.
- **Accessibility.** Rail buttons are toggles (`aria-pressed`, exactly one lit); More and the collapsed button use `aria-expanded`; menus are `role="menu"` with arrow keys, Home/End, Escape returning focus; tabs follow the tablist pattern; disabled menu items stay focusable and describe their reason.
- **Harness.** A chrome coverage rule (`scripts/ui-screens/coverage.mjs`, self-test `coverage.selftest.mjs`) measures the `[data-map-chrome]` boxes over the canvas on every map screen: closed at most 6% (3% below 800 px), docked 0%, overlay at most 40%, sheet at most 60%. Eight new screens (`map-chrome-collapsed`, `-rail`, `-hidden`, `map-panel-docked-layers`, `map-panel-overlay-pins`, `map-panel-sheet-400`, `map-more-flyout`, `map-export-sheet`); steps may be `optional`. `scripts/map-browser-smoke.mjs` measures requestAnimationFrame frame times and tile requests around docked panel toggles against a floating control.

### Changed — one confirm guard on every navigation path that can stop a running chat (UX program Nav-1, branch `vision2040/nav-1-abort-guard`)

- **Navigation no longer silently aborts a running chat.** "New Task" in the view title, "New task" in the chat header, opening a chat from History, the standalone Navbar Chat tab, starting a task from a quick win, the Fix / Explain / Improve code actions, the MCP marketplace install, the `aihydro://` task link and "Delete all history" now ask "A chat is still running. Stop it and start a new one?" (Stop and continue / Cancel). Cancel leaves the chat exactly as it was and shows it.
- **What counts as running.** A live task that is not aborted and whose last message is not `completion_result`, `resume_task` or `resume_completed_task`: streaming, running a tool, or waiting on an approval or follow-up ask. Finished, aborted, absent and just-reopened (resume) chats proceed without a prompt.
- **One implementation.** `confirmAbortRunningTask` (`src/core/controller/abortGuard.ts`) replaces the map launcher's private modal; the map, ledger and preview launches use the same text and button. Pressing the agent's own "Start new task" button on its `new_task` ask does not prompt (the user is answering that question). A host that cannot show a modal keeps the chat, logs a warning and posts a non-modal notice.
- **Deliberately not guarded:** extension shutdown (`Controller.dispose`), the webview re-resolve, cancel-and-resume, deleting a single history item, "Reset state" (an explicit destructive reset), the programmatic `startNewTask` extension API, and the test server.

### Added — chat titles: data layer, History rename, opt-in bulk titling (UX program Wave 1, PR X1-P2, branch `vision2040/x1-p2-titles`)

- **A title is a short label, never an id or a result.** `src/shared/chatTitle.ts`: `checkTitle` refuses a bare gauge or site id (7 or more digits, bare or inside the text), a `basin_` key, `prj_`/`st_` ids, a chat ULID, any decimal number, a number with a unit (`%`, `mm`, `cfs`, `km2`, ...), a metric followed by a number (`NSE 80`), markup, line breaks, empty text and more than 60 characters (140 for a description). A name the user types (`checkUserTitle`) may carry a number but not be only an id, empty, long, multi-line or markup.
- **Deterministic fallback.** `fallbackTitle` builds the title from stored fields only: the recorded `userQuestion` for a map launch (the wrapped prompt is never read), the study's name without its id, else the first 8 meaningful words of the first message (openers such as "please can you" dropped, ids and results dropped). An earlier map prompt with no `origin` is recognised by its opening line and gets "Map location question" rather than a parsed title. It always passes `checkTitle`; a property test over 4,000 seeded random inputs checks that. `displayTitle(item)` is what every surface shows: a user title as typed, a stored title that passes the check, else the fallback; never the raw first prompt.
- **Model-written title, cheap and cancellable.** After the first assistant reply of a chat, and once more at its first `attempt_completion` (two calls at most, counted in `titleRuns`), one request asks the chat's own provider for `{title, description}`. The input is bounded (about 6,000 characters, the plan's 1,500 tokens): the first message (the recorded question for a map launch), the first reply cut to 1,800 characters, the study name, tool names; no tool arguments and no tool results. The reply is read only as far as a title needs, stops when cancelled (the chat is renamed or deleted) and times out after 20 s. A failed call, a timeout or a reply that fails `checkTitle` leaves the deterministic title. Never blocks the task loop.
- **What the model sees, and the default.** `autoTitle` is on by default (the plan's default). For each call the chat's own provider receives the first user message (up to 2,500 characters; for a map launch the recorded question), the first assistant reply (up to 1,800 characters), the study name and up to 8 tool names. No tool arguments or results. The first time a model writes a title a one-time, non-modal notice says so and offers "Turn off" (`titleNoticeShown`).
- **Cancellation, stated plainly.** `ApiHandler.createMessage` takes no `AbortSignal`, so cancelling (rename, delete, timeout at 20 s) stops reading and closes the stream (`iterator.return()`); whether the provider's HTTP request stops at once depends on the provider SDK. It is not guaranteed.
- **Unicode and split ids.** The checks read text after NFKC and with every Unicode decimal digit mapped to ASCII, and treat 8 or more digits across groups split by spaces or hyphens as an id. `prj_`/`st_`/`basin_` tokens are removed whole before the fallback builds a title. Also: format characters (`\p{Cf}`) are removed; 8 or more digits across any run of up to 3 non-letter separators (`_ / – — ー`, spaced dash, parentheses) count as an id; CJK numerals count only as a run of 4 or more; a digit sequence made only of 4-digit groups between 1800 and 2100 (`2020-2023`) is a year range, not an id (`20202023` still is); empty brackets left by a removed id are dropped. Bare numbers: the strict check refuses 5- and 6-digit numbers (station numbers in some networks) as well as 7+ digits, split or not (year pairs excepted); the fallback keeps a bare number only with 3 digits or fewer or as a year 1800 to 2100. CJK numerals are read as digits only by the checks; a stored title keeps its own characters.
- **Settings.** `autoTitle` (default on; off means no model call is ever made for a title, including by bulk titling) and `titleModel` (a model id on the chat's own provider; empty uses the chat's model). Under Settings, Features. Title calls are not counted in a chat's token totals.
- **The user lock.** `renameChat` (new RPC) stores a checked title with `titleSource: "user"` through `patchTaskHistory`. The merge rule (historyPatch.ts) is the lock: the loop writer cannot write a title, and the system writer cannot write one over a user title, so an automatic title that finishes after a rename is dropped at write time. `description` now follows the title's lock (owner "title"), so an edited description is not rewritten either. An empty title resets to automatic (clears the lock, stores the fallback, asks for one new automatic title).
- **History.** Rows show the checked title (search covers it); the pencil button or **F2** opens an inline rename (Enter saves, Esc cancels, a refused name stays with the reason, focus returns to the name); **Reset to automatic** appears for a name the user set. No header UI: the task header is X1-C2.
- **M2 fallback titles.** On the first start (3 s after activation, once per window), every chat with no title gets the deterministic one with `titleSource: "fallback"`: free, additive, idempotent, no network. One backup `taskHistory.json.bak-pre-titles-<timestamp>` is taken before the first write (none is written if it cannot be taken).
- **Opt-in bulk titling.** History shows "N earlier chats have only a short automatic name", with the count, a token estimate (N x 1,580: the plan's 1.5k in plus 80 out per chat, an estimate) and where it goes. Nothing is sent until "Generate titles for N chats" is clicked; it runs one chat at a time, can be cancelled, skips a chat the user renames meanwhile, never touches a user title, and is hidden with `autoTitle` off. "Not now" hides it (a per-viewer `localStorage` flag).
- **Telemetry.** `TelemetryService` removes `title`, `description`, `titleSource`, `titleRuns` and `userQuestion` (any depth) from every event at the single point every event passes through. Tests drive every `capture*` method and `capture`/`captureRequired` and assert no payload carries them.
- **No server mirror.** aihydro-tools 2.8.3 has `rename_project` (projects) and no tool that stores a chat title, so `renameChat` writes the host copy only. Nothing is sent to the server, and a downgrade keeps the new fields on disk but ignores them (`taskHistory.json.bak-pre-titles-*` holds the earlier copy). A chat-title mirror waits for a server tool.
- **Not in this PR:** the task header's title and inline rename (X1-C2), the History page's project grouping and FTS (X1-P3), a "Suggest new title" action.


### Changed — Wave 0 leftovers: research wording, About, Plan/Act hint, Cursor/Windsurf rule dialects removed (UX program PR X0-4b/X0-6b, branch `vision2040/x0-4b-copy-leftovers`)

- **Auto-run popover wording only.** "Enable auto-approve" is now "Enable tool auto-run", "Execute all commands" is "Run any command" and "Use the browser" is "Browse websites". The descriptions say what each grant allows. The policy classes, defaults and fail-closed behaviour are unchanged, and the chip's short names are unchanged. The docs page `docs/features/auto-approve.mdx` follows.
- **Plan/Act hint.** Plan: "gathers information and drafts a plan for you to review". Act: "carries out the task and asks before any action your auto-run settings do not allow".
- **Settings > About** describes AI-Hydro as a hydrology research agent with a recorded evidence trail, and no longer lists the browser among its tools.
- **Removed: the Cursor and Windsurf rule dialects.** The Rules modal no longer lists or toggles them, the two Cursor and Windsurf toggle RPCs, the two toggle state keys and `external-rules.ts` are gone, and the stored toggles are cleared once (idempotent). **Prompt impact:** `.cursorrules`, `.cursor/rules/**/*.mdc` and `.windsurfrules` in a workspace are no longer added to the system prompt's "USER'S CUSTOM INSTRUCTIONS" section. `.aihydrorules` (file or directory), global rules, workflows, `.aihydroignore`, skills and the language preference are unchanged. A workspace that relied on those files should move the text into `.aihydrorules`. The workspace "New rule file" button now sits under the AI-Hydro workspace rules (it used to hang off the Windsurf list).
- **Harness only.** The long diagonal line across the auto-run popover in the screen PNGs came from the harness, not the product: its viewport shim stretched any element whose inline style mentioned `100vh`, including the 10 px popover arrow. The shim now matches only a declared `height: 100vh`.

### Changed — host-assembled project context replaces the `research.md` injection (UX program Wave 1, PR X1-P4, branch `vision2040/x1-p4-context-section`)

- **Project and study context comes from the server, once.** At task start the host reads `aihydro://project/{project_id}/context?chat={chat_id}` (aihydro-tools >= 2.8.3, trusted first-party server only, the chat's stored `projectId`) and appends the returned `text` to the end of the system prompt, in the cached prefix, not in per-turn `<environment_details>`. The read happens again only when the key (project, chat, active study) changes: the study chip's binding changing, or the project arriving late. A turn with an unchanged key does no read and builds the identical string. A mid-task run does not refresh it; the next binding change or task does.
- **At most 2 KB (UTF-8), whole section.** Longer text is cut on a line boundary, never inside a `[run:]`/`[claim:]` marker or a multi-byte character, and ends with `[context truncated]`.
- **The text is passed through as given.** The host does not reinterpret the server's number gate, and the frame says the section is reference data that grants no permission.
- **`.aihydrorules/research.md` is no longer injected.** A rules file that is the 2.8.3 stub, or a digest older servers generated, is skipped when the rules directory is read. Other rule files are untouched.
- **Refresh is on binding changes, not after each tool run.** Values in the section carry their `[run:]`/`[claim:]` markers from the server; a run made mid-task shows up after the next binding change or in the next task.
- **Bounded and retried.** The read has a 4 s host timeout. A timeout or error is not remembered as the answer: the next turn retries (one read per turn, after a doubling backoff from 2 s, capped at 30 s). Definitive answers (`found:false`, no context template, empty text) are cached for the key.
- **Nothing to inject, nothing happens.** No project on the chat, no connected trusted server, a server that lists resource templates without the context one (older than 2.8.3), a failed or empty read: no section and no error.

### Added — projects on chats: `ensure_project`, immutable `projectId`, `_meta.project_id`, migration M1 (UX program Wave 1, PR X1-P1, branch `vision2040/x1-p1-projects-on-chats`)

- **A new chat gets a project.** Before its first tool call the host calls the server's host-audience `ensure_project(root_dir)` for the workspace folder (directly, not through the model; within a 5 s budget, retried a few times in the background if the server is still starting) and stores the returned `prj_<ULID>` on the chat's `HistoryItem` as `projectId`. The extension never mints the id. `projectId` is a creation field in `historyPatch.ts`: the first value wins, no later save, rename, favourite or migration changes it, and a loop save that omits it does not erase it. A resumed chat keeps the one stored on its item and is not guessed into today's folder.
- **Every call to the AI-Hydro server carries `_meta["aihydro/context"].project_id`**, beside the chat id and workspace: the tool-call handler, the final-answer audit and its gate, and the binding calls (`aihydro_chat_status`, `aihydro_rebind_chat`). It is `_meta` only (there is no legacy argument for it) and is omitted when the chat has no project.
- **The study chip lists the project's studies.** At launch and in the picker the candidates come from `aihydro://project/{id}` (labelled, hidden/test studies left out); the "only study" rule and the "pick one" copy now say "project" instead of "folder" when that is the source. A project with no studies yet, or a server that cannot read it, falls back to the folder's studies as before. The chip tooltip names the project (never the `prj_` id).
- **Migration M1 (earlier chats).** In the background, on the first start with a connected 2.8.3 server (it waits up to two minutes for the server), chats with no `projectId` are placed by the folder they were started in: `cwdOnTaskInitialization` (a creation field, written once since X0-1; on an item saved by an older build it may be the folder at its last save), else the checkpoint worktree `shadowGitConfigWorkTree` (a loop field rewritten on every save, so only a fallback). One `ensure_project` call per distinct folder. **Lossy by design:** a chat with no recorded folder, or whose folder no longer exists (moved or deleted), stays in "Unsorted" (no `projectId`) and is never guessed into another project. Idempotent: an item that has a `projectId` is never looked at again, a second activation finds nothing to assign and makes no server call, and a failed folder is simply retried next time. Nothing is deleted. **Safety:** before M1 writes anything it takes one backup, `taskHistory.json.bak-pre-projects-<UTC timestamp>` beside the history file (written once, never overwritten; if it cannot be taken nothing is written), and it patches only chats still present in the history, so a chat deleted in another window is not brought back. The one-time notice (how many chats were grouped, how many stay in Unsorted) is shown by the run that took the backup, so a second window stays quiet.
- **Dry run.** `scripts/project-migration-dry-run.ts` reads a copy of `taskHistory.json`, never writes and never calls the server, and prints counts and folder names only.
- **Older or absent server.** Needs aihydro-tools 2.8.3 (capability flags `project.host_ops`, `project.registry_v2`). Below that, or with no connected trusted server, there is no `projectId`, nothing crashes, the chat works as before, and the chip tooltip says "Projects need AI-Hydro tools >= 2.8.3". Chats are not migrated until a capable server is connected.
- **Overlap with X1-M0 (PR 98).** X1-M0 owns `src/core/project/projectIdentity.ts` (`getProjectKey(rootDir, hub?)` returns the `prj_` key read from `aihydro://project/by-dir`, never creating one, else the `dir:` fallback). This PR adds no key helper and no realpath/sha logic: creation stays with `ensure_project`, and the chat's key is the stored `HistoryItem.projectId`. Nothing here needs `getProjectKey`; map code keeps using it for the `dir:` fallback, and for a chat whose `projectId` is set the two agree because the server mints one id per folder.
- **Host-audience tools are refused to the model.** `use_mcp_tool` on a first-party AI-Hydro server looks the tool up in the server's tool list and, when its `_meta["aihydro/audience"]` is `"host"`, returns an error before any approval ask and before the server is called. It keys off the annotation, not tool names, so `ensure_project`, `set_project_default_study` and any future host operation are covered; without it the model could confirm its own default study. The host's own `ensureProject()` is unaffected. Hiding these tools from the system-prompt tool list is left to X1-A1.
- **Portable backup.** The backup reads the file and writes it with an exclusive create (`wx`) rather than `copyFile(COPYFILE_EXCL)`, which fails with EPERM on Windows runners; the migration tests build their folder paths with `path.resolve`, so they hold on Windows. (`mapLayerCatalog`'s legacy backup probably has the same latent Windows problem; not changed here.)
- **Capabilities read is retried.** A transient failure reading `aihydro://capabilities` (timeout, closed connection) is retried (0.3 s, 0.9 s) and, if it persists, is a retryable failure, not "server too old"; only a missing resource or flag means below 2.8.3.
- **Not in this PR:** project grouping in the History view, and any "Unsorted" UI beyond the notice.

### Changed — map provenance, host half: one `_run_id` key, honest "no run record", project identity (UX program Wave 1, PR X1-M0, branch `vision2040/x1-m0-map-provenance-host`)

- **One run key.** `MapCommandWatcher` no longer writes a layer metadata key spelled `run_id`. An `add_layer_from_run` command now copies the `provenance` envelope from aihydro-tools 2.8.3 (`chat_id`, `study_id`, `_run_id`, `tool`, `retrieved_at`, `source`; any other key is dropped by the schema) onto the layer, with `_run_id` as the only run key. A tools server older than 2.8.3 sends no `provenance`; the command's own `run_id` then fills `_run_id`, and with neither the layer has no `_run_id`. `study_id` is written, and `session_id` is kept as an alias because the symbology and 3-D inundation readers still use it.
- **Layer panel, chip and catalogue read that one key.** The run chip, its tooltip and the inspector's "Run ID" row use `_run_id`; a layer without it says "No run record" and never shows a guessed run. The tool and time rows read the envelope keys `tool` and `retrieved_at` (the older `tool_name` and `timestamp` are read only when the envelope key is absent), which the panel previously missed for server-stamped layers. `mapLayerCatalog` uses the same helper.
- **Older persisted layers.** Layers saved by the previous watcher carry only the `run_id` key, which is no longer read, so they now show "No run record". That is the honest answer for a layer whose run was never recorded under `_run_id`, not a regression.
- **`update_layer` cannot touch provenance.** Envelope keys, `project_id`, `item_id` and the `session_id` alias are dropped from an `update_layer` metadata patch, so a command can neither forge nor erase them.
- **TypeScript envelope types** in `src/shared/map/provenanceEnvelope.ts` (`MapProvenanceEnvelope`, `ENVELOPE_KEYS`, `RUN_ID_KEY`, `layerRunId`, `layerTool`, `layerRetrievedAt`, `runLayerMetadata`).
- **`projectIdentity.ts`** (`src/core/project/`): `getProjectKey(rootDir, hub?)` returns `{ key, kind: "prj" | "dir" }`. With the MCP hub it reads `aihydro://project/by-dir` (read only, never creates a project) and returns the `prj_...` id when the registry has one; in every other case it returns `dir:<sha256(realpath)>`, byte for byte the server's `project_key`. `dirProjectKey(rootDir)` is the `dir:` form alone. On Windows it hashes the same `os.path.realpath` string as the server (native realpath on Windows only, as Python's `ntpath.realpath`; on POSIX the plain JS realpath, which keeps the input's case like Python; backslashes, drive letter as the system reports it, no case folding, which `project_key` does not do either); tests pin POSIX and Windows values computed with Python `ntpath`.
- **Tests.** A grep test fails if `src/core/map` spells a metadata key `run_id`; watcher tests cover the envelope, the pre-2.8.3 fallback and the no-run case; `projectIdentity` tests pin two known paths to the values the Python function produces.

### Changed — chat polish P1: aggregated lifts, a real Focus, level reset (UX program Wave 1, PR X1-C1, branch `vision2040/x1-c1-chat-focus`)

- **Repeated lifts are said once, with a count.** Calls to one MCP server that declares no effect hints (or declares hints it is not trusted for) are one line, "<server> declares no effect hints (8 calls: a, b, c, +5)" / "<server>: effect unverified, server not trusted (n calls: ...)", with a disclosure that lists every call. Commands run under the same non-protected policy class (for example All Commands) and asks with no recorded decision merge the same way. The presenter's `LiftedLine` gains `count` and `members`; every lifted source message is in exactly one line's `members`, and the header's lifted count is the sum, so aggregation changes rows, never facts.
- **Never merged, at any level:** errors, refusals, denials, non-zero exits, protected paths, outside-workspace and DESTRUCTIVE findings, limits, truncation and cancellations stay one line per fact. A pending ask is its own item and is never folded.
- **Focus now differs from Normal.** At Focus the "no declared effect" notices leave the row list and are counted in the group header ("8 calls with no declared effect"); expanding the group lists them in full (`WorkGroup.absorbed`). Row counts (header plus lifted lines, per `chat-detail-rows.json`): owner shape 7 to 5 at Focus and 7 to 6 at Normal; 12 unannotated calls 15 to 3 at Focus and 15 to 4 at Normal; 8 unannotated calls 11 to 3 and 11 to 4; turn machinery 7 to 5 and 7 to 6. Fixtures that hold only errors or warnings are unchanged (Focus has nothing it may fold there). Verbose still shows every message.
- **Per-item risk flags exclude a line from merging.** A command or ask flagged outside the workspace, destructive or touching a protected path stays its own line with the risk named in its text (for example "Ran (auto run all, outside the workspace): rm /etc/hosts"), so it can never hide inside a count or a "+N". The Focus header also says how many servers its undeclared-effect count spans.
- **Switching the detail level clears the reader's open/closed choices for work groups** (`useGroupExpansion`), so Focus no longer inherits a group opened at Normal. Only groups are affected; a pending ask, error or answer is not a group.
- **Tests.** `chatDetailBaseline.test.ts` no longer pins "Focus equals Normal"; it asserts Focus has strictly fewer rows than Normal on the clutter fixtures and keeps every error, refusal and pending ask. New presenter property tests and webview DOM tests cover aggregation, the Focus/Normal DOM difference, the disclosure and the level reset. Header compaction at Focus (time and cost to the tooltip), prose clamping and the other chat-polish items remain in later PRs.

### Added — chat-polish P0 fixtures: the "before" images and row counts (UX program Wave 1, PR X1-C0, branch `vision2040/x1-c0-chat-fixtures`)

- **Dev-only; no product change.** Five new harness screens render today's chat so X1-C1 (aggregation, a real Focus, level reset) is measured against them: `chat-owner-approval-pending` and `chat-owner-approval-pending-focus` (the reviewed session's shape: two answered calls to a server without annotations, a `SESSION_RESOLUTION_FAILED` refusal, a pending `list_features` approval, a risky auto-run policy, 45 always-allowed tools, a to-do 2/4), `chat-auto-run-all-commands` (four commands under All Commands, one exiting non-zero), `chat-many-unannotated` (twelve unannotated calls at Focus) and `chat-map-launched-first-turn` (a map-launched chat whose first turn is the whole wrapped template). All data is invented layout data.
- **Focus equals Normal, now measurable.** `chatDetailBaseline.test.ts` runs the real presenter at every detail level over these and three older fixtures and compares the row counts with `webview-ui/screens-baseline/chat-detail-rows.json`. On every fixture Focus and Normal produce identical rows; a test pins that defect and X1-C1 is expected to replace it. Checker budgets exist for the new screens only; no existing entry changed.

## [0.4.1] — unreleased (Wave 0. Version 0.4.0 was set on 2026-10-17 and never published; by owner decision on 2026-10-29 the extension stays on the 0.4.x line, so Wave 0 ships as 0.4.1 instead of 0.5.0)

### Added — managed AI-Hydro tools environment and tools status (UX program Wave 0, PR X0-3, branch `vision2040/x0-tools-env`)

- **Network disclosure and consent.** The install downloads `aihydro-tools` and its dependencies from PyPI (pypi.org and files.pythonhosted.org); the size is typically several hundred MB (an estimate, not measured). It runs automatically only for a fresh, missing environment at the default path, only after a one-time consent that names PyPI, the size and the venv path, and only while `aihydro.tools.autoInstall` is true (machine scope). An unhealthy or outdated environment is never touched automatically: the Repair action upgrades it, and only Repair may `--force-reinstall`. Auto-install is off in test hosts.
- **Safety.** pip runs only after `pyvenv.cfg` exists and the interpreter reports `sys.prefix != sys.base_prefix` (otherwise `NOT_A_VENV`); an interpreter that exists but fails or times out is "unhealthy", never recreated; `venv --clear` happens only for the exact default directory whose interpreter file is gone, after a confirmation. An `O_EXCL` lock (`.install.lock`, stale-pid aware) serialises installs across windows; the MCP settings, the launcher record and the tools state are written atomically; probes and the MCP handshake run without `PYTHONPATH`/`PYTHONHOME` (`python -I`); children that ignore termination are force-killed after 2 s; the startup handshake times out after 30 s. A launcher record that existed and went missing is reported and needs confirmation instead of being re-recorded silently, and the explicit "trust" action always shows the modal.
- **A fresh profile reaches "ready and trusted" without a terminal.** The one-shot `pip install aihydro-tools` prompt and its permanent `aihydroToolsPromptDismissed` flag are gone. The extension now owns a venv (`<aihydro_home>/venvs/tools-2.8`, setting `aihydro.tools.venvPath`), created with Python 3.10 or newer (setting `aihydro.tools.pythonPath`, else `python3`/`python`) and installed with `<venv>/python -m pip install --upgrade "aihydro-tools[data,analysis,mcp,viz,gee,delineation]~=2.8.2"`. Nothing is ever installed into the system or base interpreter, and a directory that is not a virtualenv is never overwritten. Progress is a cancellable notification; a failure (no Python, offline, pip error, unhealthy result) leaves a visible, retryable state.
- **Adopt, repair, upgrade.** An existing environment at the path that imports `ai_hydro.mcp` and answers an MCP `initialize` + `tools/list` handshake with `aihydro-mcp` is adopted as is (no pip, no recreation); one below 2.8.2 is upgraded within `~=2.8.2`; an unhealthy one is repaired in place (Repair also forces a pip run).
- **Trust.** The managed `aihydro-mcp` is registered as the first-party server and recorded through `recordFirstPartyLauncher` on first registration (no record yet). If the command differs from the recorded launcher, the modal "Trust this launcher" confirmation is required, as before; declining leaves it registered and untrusted. A legacy first-party entry under another name (for example `aihydro-tools`) is now recognised, so no second `ai-hydro` server is created next to it. A working launcher registered elsewhere is switched only after a one-time "Switch to the managed environment / Keep current" choice (PYTHONPATH/PYTHONHOME are dropped from the entry's env on a switch).
- **Status, three places.** One chip on Welcome and the chat home (version, healthy/unhealthy, trusted/not trusted; Install, Repair, Retry, Cancel, Trust this launcher, Show log); a status bar item with the compact state; Settings > About diagnostics (interpreter, venv path, version, server command, trust verdict, requirement, Copy). New commands: Tools Status, Install or Update Tools, Repair Tools, Show Tools Log, Copy Tools Diagnostics. New RPCs `getToolsEnvStatus`, `subscribeToToolsEnvStatus`, `runToolsEnvAction` on `McpService`; the webview can request "trust" but only the host's modal records it.

### Changed — map context in prompts (vision-2040 X0-8, stop-gap, branch `vision2040/x0-map-context`)

- **The map block in `environment_details` is gated.** It is sent only when the map session's workspace matches the chat's folder (a home directory, drive root or folder shallower than three levels never claims its children), or the chat was started from the map, or the user's message refers to the map. A basemap alone no longer qualifies. Pan, zoom and fit events and the view line are gone; the whole block is capped at 600 characters; an identical block is not re-sent unless the user mentions the map, and is sent again after context truncation or compaction. On a stale-map fixture (12 layers, 35 mostly pan/zoom events) a 12-turn chat drops from 1949 characters every turn to 0 in an unrelated workspace and 483 once in the map's own; the fixture is `MapContextMeasurement.test.ts`. The deleted range of every chat is now changed only through `TaskState.setConversationHistoryDeletedRange` (the field is read-only to the compiler), which also resets the map dedup; condense, summarise, checkpoint restore and both truncation paths all use it. A map root that is the home directory (symlinks resolved), a drive root or shallower than three levels matches only an identical folder, never its subfolders. "The user referred to the map" now needs a map word (map, basemap, selected feature, this basin); generic words such as layers or drawing no longer count. This is a stop-gap that the MAP digest (MP3) supersedes.

### Removed / Changed — Wave 0 clean-up of inherited Cline features (vision-2040 X0-4 to X0-7, branch `vision2040/x0-cleanup`)

- **Removed: the account, credits and dictation stack.** The webview Account views, credits tables, `AiHydroAuthContext`, `AiHydroAccountInfoCard`, the `AiHydroProvider` form and `CreditLimitError`; on the host `AuthService`, `FirebaseAuthProvider`, `AiHydroAuthProvider`, `AiHydroAccountService`, the `AccountService` and `DictationService` RPCs, the remote-config fetch that depended on them, the unreferenced `AiHydroHandler` API handler, the `/auth` URI route, voice dictation (settings card, recorder, audio and transcription services, telemetry) and its `dictationSettings` state. The cloud-account path was already off unless `AI_HYDRO_ENABLE_CLOUD_ACCOUNT=true` (that switch, the `firebase` config block and the `firebase` npm dependency are gone too). The webview CSP no longer allows the Firebase or googleapis hosts. The dead tree-sitter payload (`src/services/tree-sitter`, 15 wasm files, `web-tree-sitter`, `tree-sitter-wasms`) is removed, and `proto/descriptor_set.pb` (used by the standalone core) is regenerated. No provider form changed: Anthropic, OpenAI, Google, OpenRouter, DeepSeek, Ollama and the others are untouched.
- **Secrets migration.** The two secrets `clineAccountId` and `cline:clineAccountId` (third-party sign-in tokens nothing reads any more) are deleted once, on first start, by `removeRetiredAccountSecrets`; it is idempotent (marker `migrations.retiredAccountSecrets.v1`) and touches no provider key.
- **Removed: Generate Commit Message** (SCM button, keybinding, handler, palette entries).
- **Removed: the `aihydro "…"` CLI subagent path** (SUB PR-0): the `/subagent` slash command, the `CLI_SUBAGENTS` prompt sections, `checkCliInstallation`, `cli-detector`, `subagent_command`, the Settings card and its output-line slider. Any command that runs a program named `aihydro` is now denied with a message, in every setting (`subagentsEnabled` no longer re-enables it). The explorer policy file stays for the in-process explorer; nothing reads `AIHYDRO_PROFILE` any more (the approval terminal still clears it).
- **Removed: the code-definition tool** (`list_code_definition_names`) from the tool list, the system prompts, auto-approve and the explorer allowlist.
- **Changed: the browser tool is off by default** (`browserSettings.disableToolUse` now defaults to true; a stored value is kept). A `browser_action` call is refused by the host while it is off. Settings > Browser now has a positive "Enable browser tool" checkbox.
- **Fixed: audit settings copy.** It said the answer audit is "Display only: it never blocks"; the gate is on by default. The copy now says an answer with uncited numbers can cost up to 2 extra model requests.
- **Changed: command palette.** Every command has the category "AI-Hydro" and no title repeats it; "New Analysis" is "New Task" (the word the sidebar button uses); "Create Test Tasks" is hidden outside dev mode through `menus.commandPalette`; the duplicate "Test Google Earth Engine Connection" is hidden from the palette (the Connectors panel still calls it). There is no capsule-export command yet, so no palette entry was added.
- **Changed: "AI Hydro" is now "AI-Hydro"** in every user-visible string, including approval headers; `docs/ui-naming.md` records the words and `src/shared/__tests__/uiContract.test.ts` fails on a new "AI Hydro" in source, webview source, the walkthrough or `package.json`. The settings privacy text links to `PRIVACY.md`.
- **Changed: the walkthrough is now hydrology** (connect a model, tools ready, delineate a basin, compute signatures, record and approve a claim), with local SVG images and no network fetch. `openWalkthrough` from the webview now uses the real walkthrough id.

### Changed — one writer for chat history; each chat is bound to its study at launch (UX program Wave 0, PRs X0-1 and X0-2, branch `vision2040/x0-binding-history`)

- **X0-1: a single writer for `HistoryItem`.** The task loop used to rebuild the whole item on every save, and the favourite toggle was a second writer, so a favourite set while a task ran was reverted by the next message. Every write is now a patch from a named writer (`src/core/storage/historyPatch.ts`) with one owner per field: the loop owns tokens, cost, size and timestamps; creation fields (`ulid`, `cwdOnTaskInitialization`, `origin`, `userQuestion`, `projectId`) are first-write-wins, so `cwdOnTaskInitialization` is no longer recomputed from the current folder on each save; user fields (favourite, pin, description, memory mode, a renamed title) and the study mirror (`activeStudyId`) are never written by the loop. Fields a newer build wrote are preserved. `title`, `titleSource`, `description`, `pinned`, `memoryMode`, `projectId`, `origin`, `userQuestion` and `activeStudyId` are declared as optional types now. A build older than this one keeps them on disk and ignores them. No rename UI ships here; `renameTaskHistory` is the entry point it will use.
- **X0-2: the chat is bound before its first tool call.** The host mints the chat id before the task, then asks the server which study the chat is about: a resumed chat keeps its binding; a map launch uses the clicked layer's study id, then the server's artifact manifest (`aihydro://study/by-artifact`); otherwise the only study in the folder (`aihydro://study/list`). When more than one study could be meant, nothing is bound and a **study picker** lists them by the server's labels; the chat is bound once, to the one you click. "New study (delineate)" and "No study" close it without binding. A `SESSION_RESOLUTION_FAILED` result that carries candidates opens the same picker, so a read-only call on an unbound chat no longer ends without a way out. This fixes the 2026-10-28 failure (a map-launched chat on study `try` calling `measure_feature`).
- **Study chip.** The task header shows the bound study (id first, then the server's label) as a button; clicking it opens the picker to switch. It follows the server's `session_binding` field on tool results and shows why a study is or is not bound.
- **A map action no longer silently stops a running chat.** "Ask" and "Delineate here" (and the transect and annotation actions) ask for confirmation before replacing a chat that is working or waiting for you; declining keeps the chat. A finished chat is replaced without a prompt.
- **The extension no longer reads the server's files for studies.** The header chip, the Replay and Experiment session lists, and the launch binding all go through the server's resources and tools. `src/integrations/aihydro-session/` has no filesystem import (guarded by a test). `boundStudy.ts` is removed.
- **Replay and Experiment panels on aihydro-tools older than 2.8.2** show "Study list needs AI-Hydro tools >= 2.8.2." instead of an empty session list, and say when the server is not connected or the list could not be read.
- **Scope of the fix.** The 2026-10-28 owner failure is fixed in tests (a fake server written from the tools 2.8.2 contract); owner checkpoint pending on the installed build with published tools 2.8.2.
- **Ledger and preview launchers** ask before replacing a chat that is working or waiting, like the map actions, and record their origin.
- **Older servers.** Features are detected from `aihydro://capabilities` flags, never version numbers. With aihydro-tools 2.8.1 (no capabilities resource) the extension cannot list studies: the chip is read-only, the picker is off, a layer's own study id is still bound through `aihydro_rebind_chat`, and nothing is guessed. Full behaviour needs aihydro-tools 2.8.2.

### Security — zod 4 to clear GHSA-mrhx-c7xc-m3w5 (branch `vision2040/zod-advisory`, PR #88)

- `zod` moves from ^3.24.2 to ^4.6.7 (every 3.x release is in the advisory range; no patched 3.x exists). `z.record` now takes key and value schemas. `body-parser` 2.3.0 to 2.4.0.
- **Overrides outside declared ranges.** `package.json` `overrides` force `openai` (declares zod ^3), `@sap-ai-sdk/prompt-registry` 1.x (zod ^3) and `chromium-bidi` (zod 3.23.8) onto the root zod 4. Remove each entry once that package declares zod 4.
- **Runtime-tested on zod 4.6.7:** MCP SDK 1.32.1 stdio round trip (listTools with annotations, callTool, listResources, `notifications/message`; now `zodMcpRoundTrip.test.ts`), mistral, and construction of all SAP prompt-registry schemas. **Not tested:** SAP orchestration against a live AI Core tenant, openai's zod helpers (unused), the chromium-bidi parser (not in the bundle).
- **Behaviour change:** zod 4 injects `autoApprove: []` when the field is absent from a server config (pinned by a test); `policyGate` treats absent and `[]` alike, so this is not reported as a policy loosening.
- SAP AI SDK 2.x was rejected: it pulls node-forge/node-rsa into the bundle, whose PEM header constants trip the VSIX private-key scan.

### Changed — Run / Deny / Always on the card that asks; a view badge and a focus command (vision-2040 Wave 2, PR W2-E2, branch `vision2040/w2-e2`)

- **Approvals are answered on their own card.** A pending tool, command, MCP or browser-launch ask shows Run (Save, Run Command), Deny and, where eligible, Always on the card, at every transcript detail level. The footer shows no buttons for these asks; every other ask (retry, completion, resume, new task, condense, install, workspace setup) and any ask kind the UI does not know keeps its footer buttons. The buttons answer with their own card's ask ts through the same `executeButtonAction` -> `askResponse` path, so an answer for an ask that has since changed is dropped by the host and "That request changed — review again" appears next to the card. The composer draft is still sent as feedback with Run, Deny and Always; a line says so ("Your draft will be sent with your choice.").
- **"Always" is offered only for an MCP tool call** (never resource access or a native tool, command or browser launch) on the trusted first-party server whose tool declares a read, write or network effect, with no security stamp, and not already auto-approved. It saves the grant through the policy-gated `toggleToolAutoApprove`, checks that the returned settings show the tool marked, and only then approves. A host refusal or a reply that does not show the tool marked approves nothing and shows the reason inline. After a saved grant a line above the composer says where to revoke it (MCP settings; dismissible, it stays when the card folds into a work group). If the grant saved but the approval did not send, the card says so and asks you to press Run. When MCP auto-run is off the button stays and says in text "Always is inactive while MCP auto-run is off" (the composer chip's wording). With aihydro-tools older than 2.5.0 (no annotations) or a third-party server, Always is not shown.
- **Fix:** a pending browser-launch ask rendered an empty card in the Normal and Focus views; it now shows "AI Hydro wants to launch a browser:" and the URL, and can be answered.
- **Reply to deny.** While an approval is pending the composer placeholder reads "Reply to deny with a note…" and the send button's tooltip says it denies the call with your note (behaviour unchanged).
- **"Approval waiting" pill.** Whenever an approval is pending and the list is not at the bottom (wheel, keyboard or scrollbar), the scroll button becomes a labelled "Approval waiting" pill. It scrolls; it never answers.
- **Sidebar badge and command.** While the agent is blocked on you the AI-Hydro view shows a badge. The new command "AI-Hydro: Focus Pending Prompt" (palette only while something is pending; no default key) scrolls to the pending request and focuses its approval group, never the Run button. If another view (History, Settings) is open, the command switches back to the chat first. Nothing is focused automatically. After an inline answer, focus returns to the composer if it was in the group, including when the answered call folds into a work group.
- **Screen reader.** The status line announces "Waiting for your approval: ..." once per request.
- Dev: `src/shared/aihydro/pendingAsk.ts`, `src/core/controller/ui/pendingAskBadge.ts`, `src/hosts/vscode/pendingAskSink.ts`, `webview-ui/src/components/chat/approval/`; new streaming rpc `subscribeToFocusPendingPrompt`. Known limit unchanged: a grant is checked when written, not at call time (M-3).

### Security — "Always" grants are rechecked when the tool runs; a launch-identity change counts as a loosening (vision-2040, M-3, branch `vision2040/m3-runtime-recheck`)

Closes M-3 of `docs/vision-2040/plans/w2e-inline-approval.md`, the condition for shipping tool annotations (aihydro-tools 2.6.0).

- **Run-time recheck.** A per-tool entry in `autoApprove` now auto-runs a `use_mcp_tool` call only if `alwaysAllowVerdict` is ok against the live connection at call time: the server is still trusted (`isServerTrusted`: name, recorded launcher and launch hash), connected, lists the tool exactly once, and the tool's effect class is read, write or network. Otherwise the call is **asked**, as if there were no grant. This fails closed and the stored grant is **not deleted**: it resumes by itself if the conditions hold again (for example after the launcher record is restored). Decided in `mcpAutoApproveDecision` (`src/core/task/tools/mcpAutoApprove.ts`), the one place `UseMcpToolHandler` reads a grant; no tool or server names are special-cased.
- **The ask says why.** The `use_mcp_server` ask carries `autoApprovePaused` (a JSON field of the existing ask text, no proto change), shown above the call: "Always for X is paused: the server's launch identity changed or it is no longer the registered first-party server." / "...the tool is now marked destructive." / "...the tool no longer declares what it does." / "...the server no longer lists this tool exactly once." / "...the server is not connected." (`alwaysPausedText` in `src/shared/aihydro/alwaysAllowPolicy.ts`).
- **Composer chip.** The auto-run chip no longer counts a grant the host would pause as an "always allowed" risk. It shows "N MCP tools paused (asks first)" instead. This uses the server trust verdict and tool annotations the webview already receives; when the trust verdict is absent the grant still counts as active (over-warn).
- **Launch-identity change is a loosening.** In the settings policy gate, an external edit that changes `command`, `args`, `env`, `cwd` or `url` of a server while at least one of its existing `autoApprove` grants survives the edit needs the same confirmation as other loosenings ("Apply changes" / "Revert"; Revert restores the accepted launch identity). Changing those fields on a server with no grants, or dropping the grants in the same edit, needs none; `timeout` and `headers` are not part of the identity. This is defence in depth: the run-time recheck already stops a changed launcher from being honoured.
- **Behaviour change visible to users.** A stored grant on a server that is not the recorded first-party launcher (for example third-party grants hand-edited into the file, kept working by the previous entry) no longer auto-runs: those calls ask. Nothing in `aihydro_mcp_settings.json` is removed.
- Tests: host mocha against the real stub stdio server and the real `UseMcpToolHandler` (`toggleAutoApproveRefusal.test.ts`: auto-runs when trusted; asks after the launcher record or launch hash changes, after annotations flip to destructive or are dropped on reconnect, with a duplicated tool, on a disconnected server; the grant stays in the file), `McpHubPolicyGate.test.ts` and `policyGate.test.ts` (launch change with and without grants, revert), and the webview chip (`ComposerStatus.test.tsx`).

### Security — the host refuses "Always" for untrusted or unannotated MCP tools; ask responses are bound to their ask (vision-2040 Wave 2, PR W2-E1, branch `vision2040/w2-e1`)

- **Behaviour change from Cline.** The MCP settings panel's per-tool "Tool auto-run" and "Auto-run all tools" no longer accept every tool. The extension host now refuses to add a tool to a server's auto-approve list unless **all** of these hold: the server is the registered first-party AI-Hydro server (name AND the recorded launcher, `isServerTrusted`), it is connected, the tool is listed exactly once under that exact (case-sensitive) name, and its declared effect class is read, write or network. A **destructive** tool, a tool with **no declared effect** (no annotations), and **every tool of a third-party server** are refused, even if that server declares `readOnlyHint` (annotations count only on a trusted server). Removing a tool from the list is always allowed. A request is all-or-nothing: if any tool in it is refused, nothing is written. Existing grants in `aihydro_mcp_settings.json` are not touched (since the M-3 entry above they auto-run only while they pass the run-time recheck); edit the file by hand to keep a grant for a third-party server (an external edit is still confirmed by the policy gate). Cost: users who relied on auto-run for third-party servers must approve those calls one by one.
- **Settings panel.** Ineligible adds are disabled, with the reason as visible text ("Not available: only the registered first-party AI-Hydro server can be auto-approved ... not the registered first-party server ..."). "Auto-run all tools" sends only the eligible tools. A refusal from the host is shown inline instead of only logged.
- **Ask responses are bound to the ask they answer.** `AskResponseRequest.ask_ts` (new, field 1000) carries the ts of the ask message the click or reply was made for. The host compares it with the ask it is waiting on (`taskState.lastMessageTs`); on a mismatch it ignores the response, logs a warning and returns `AskResponseResult.stale = true` (`askResponse` now returns this instead of `Empty`). The webview shows "That request changed — review again" for a few seconds and keeps your draft and attachments. `ask_ts` 0 (older callers, the automatic API retry) is accepted as before. This closes a race where a click generated for one command or tool call could answer a different one that appeared in between.
- Dev: `src/shared/aihydro/alwaysAllowPolicy.ts` (verdict and refusal format shared by host and webview), `src/core/task/askResponseBinding.ts`, `src/core/task/tools/mcpAutoApprove.ts` (the one place `use_mcp_tool` reads a grant). The unused duplicate `McpHub.toggleToolAutoApprove` is removed.
- **What "Always" now needs, and what it costs.** It works only when the server is the recorded trusted first-party launcher **and** the tool is annotated by the server. The real aihydro-tools annotates every registered tool (annotations shipped in 2.5.0; origin/main, version 2.6.0, has 173 rows: 76 read-only, 84 write non-destructive, 13 destructive, and the unreleased "no row is served unannotated" change makes a tool without a row conservative). So with aihydro-tools >= 2.5.0 launched by the extension's recorded launcher, 160 of 173 tools can be auto-approved and the 13 destructive ones cannot; an older aihydro-tools (no annotations) gets no "Always" at all, and neither does any third-party server.
- **M-3 (a stored grant outliving its conditions) is closed by the entry above.**
- **Bound senders.** The chat footer buttons, replies, followup/plan option buttons and the credit-limit Retry all send the ask's ts. A `command_output` response stays valid across the chunks of the same running command's output (the host tracks the command's output stream explicitly), but never answers a different ask. A second response for an ask that was already answered is dropped. The `exports` API and internal callers (the automatic API retry, slash commands, plan/act switch) send no ts and remain unbound by design.
- Run-time of this entry was unchanged: a grant was checked when written, not when the tool was called. The entry above changes that.

### Changed — the composer's auto-run bar, hint line and full-width Cancel become one status footer (vision-2040 Wave 2, PR W2-D, branch `vision2040/w2-d`)

- **One status line.** `ComposerStatus` replaces the 3-line "Tool auto-run" bar: a policy chip such as "Auto-run: Read, Edit, MCP" (derived from the action ids in `auto-approve-menu/constants.ts`), the context ring, and the claim disclaimer. The chip opens the existing auto-run settings as a popover.
- **Risk is text and an icon, not colour.** A warning icon and "(risky)" appear when the global YOLO mode is on (chip text "YOLO: everything auto-runs"; core honours YOLO even when auto-run is off), or "Edit (all)", "All Commands" (with read-only commands, as core gates it), every menu action at once, or any per-server MCP tool "always allow" grant is set. MCP grants show their count ("2 MCP tools always allowed"); when they cannot fire (auto-run or MCP auto-run off) they are still flagged and labelled "set to always allow (inactive while auto-run is off)". The chip's accessible name states the full policy.
- **Disclaimer kept.** "Does not approve claims…" stays visible as one muted line and also heads the popover. Removing the always-visible line (owner decision O2) awaits owner sign-off.
- **Context ring** (per-request context over the model window, same data as the task header) with `role="img"` and an "unknown" state.
- **Compact stop.** While a request is in flight the send button is replaced by a 28 px stop button ("Stop task"); the full-width Cancel is removed from `partial` and `api_req_active`. Task-level buttons (Retry, Resume, Start New Task, Proceed) are unchanged.
- **Hint line removed** from under the prompt; the `@` / `/` hint lives in the placeholder while there is no task.
- The favourites quick-toggles are removed with the bar, and the popover's star controls are removed (they had no visible effect). The persisted `favorites` setting is left untouched.
- **Stop is latched.** Both the stop button and Escape share one guard; the button shows "Stopping…" (disabled, `aria-busy`) until the task stops, so a double cancel cannot re-initialise the task twice.
- **Popover accessibility.** `role="dialog"` with a label, focus moves in on open, Escape closes it and returns focus to the chip without cancelling the task.

### Changed — answer card, audit footer, "this turn" summary; pre-completion gate on by default (vision-2040 Wave 2, PR W2-B-web, branch `vision2040/w2-b-web`)

- **AnswerBlock.** The completion answer is one neutral card: an "Answer" header (not green; finishing a task is not evidence), normal-foreground prose, then an evidence strip, a "This turn" line, actions and the audit footer. Markers stay inline chips in the prose, at the citation they back; below the body a de-duplicated evidence row lists each distinct claim (only an `approved` claim is green), run and literature reference once, collapsing to a count with "Show all (n)" above 4. Markers are found by one shared helper (`src/shared/aihydro/evidenceMarkers.ts`) that the markdown renderer also uses.
- **This turn.** "Referenced this turn: 3 runs · 2 claims (none approved) · 1 file changed · See new changes", from the recorded messages of the turn (run and claim ids named by tool results or cited in the answer, file edits). It counts references, not creations. Claims are always listed with their approval state, so the line never implies approval. "See new changes" is the old full-width button, now inline.
- **Actions.** Copy; "Ask agent to cite" (only when the audit has hard findings, or any finding from an ungraded server) sends one fixed request as your reply; the rating buttons moved into a "more" menu.
- **AnswerAuditFooter.** One line ("Audit: 4/6 numbers traced · 1 hard · 2 advisory", "Audit (ungraded server): n findings", "Audit not run: reason"; nothing when skipped), with the disclosures always visible (unresolved findings, removed quantities, "no longer reported", earlier-narration findings, revision requests) and the findings list (hard first) and "Show draft (n)" behind disclosures. It says "passed" only for an audit that ran and found nothing, is never green, and draft text is plain text. The claim-chip popover now also says that nothing in chat approves a claim (the auto-run bar keeps its sentence).
- **Gate default ON.** `finalAnswerAuditGate` now defaults to on (Settings > Features). Eligibility is unchanged: audit on, a trusted first-party AI-Hydro server with the graded audit (aihydro-tools >= 2.6.0), study bound, Act mode. Any other setup streams the answer exactly as before.
  **Upgrade note:** installs that never touched this setting switch from off to on (an unset value now reads as on). To turn it off, clear "Check answers before showing them" in Settings > Features; turning off "Audit final answers" there also turns the gate off. Inline chips are compact (24px hit area, 11px text, line rhythm kept); the evidence row skips markers inside code, like the inline chips. Old tasks show the card without a footer; the old "**Answer audit" prose rows stay prose.

### Changed — the chat transcript renders through the presenter (vision-2040 Wave 2, PR W2-A2, branch `vision2040/w2-a2`)

At Normal detail (the default) the per-request cost rows, "Thinking:" rows, tool-call rows, results and the checkpoint marker line fold into one collapsed **work group** per stretch of work. Prose, pending approvals, errors and the final answer stay top level; `ActionButtons` and the approval flow are unchanged.

- **Group header.** One real `<button aria-expanded aria-controls>`: "Worked 1m 52s · 8 tools · $0.0535", built only from presenter facts: agent time and time waiting for you are separate, cost reads through its honesty label ("no cost recorded", "at least ..."), and retries, reused results, calls that did not run and answer revisions are counted. Its accessible name leads with problems ("Ran 8 tools, 1 failed").
- **Nothing the reader must not miss is folded.** Failures, refusals, cancellations, truncation, condense, "malformed tool call; retried", security-relevant approvals and the checked-out checkpoint state are real text lines (codicon plus words, never colour alone) under the collapsed header, and are counted in it.
- **Detail setting.** `transcriptDetail`: `focus` | `normal` | `verbose`, default `normal`, stored with the other UI settings (`UpdateSettingsRequest.transcript_detail`), a three-way control above the transcript, and the command "AI-Hydro: Cycle transcript detail" (`aihydro.cycleTranscriptDetail`, no default keybinding). `verbose` shows the same rows as the previous version and adds the detail bar.
- **Resolvers.** The webview passes the presenter its two required resolvers. MCP effect class is read from tool annotations only for a server the host reports as trusted (`McpServer.trust`); an untrusted server's `readOnlyHint` never folds a call. Tool annotations now cross the proto boundary (`McpTool.read_only_hint` and three siblings, all optional) so the webview can read them. Protected paths: the host is authoritative. When a tool row (native file tool or MCP call with path-like arguments) names a path that the real `isProtectedPath` check resolves into protected state (symlinks, every workspace base), the host stamps the row `policyClass: "protected_path"` (`src/core/task/protectedStamp.ts`, applied when messages are saved) and the transcript lifts on the stamp. MCP path detection is heuristic: it checks values under path-like argument names (matched as a case-insensitive suffix: `outputPath`, `outDir`, `target`, `uri`, ...) and any absolute, `~` or `file://` value under any key, and a call too large to walk is stamped as uninspected. It can only over-lift. The whole message list is stamped once when a task is loaded or resumed, so protected writes in old tasks are marked too. The webview matcher (`protectedPathMatch.ts`, roots from `ExtensionState.protectedRoots`) is best-effort display only: it adds lifts for unstamped rows (old tasks), can over-lift, and does not follow symlinks. With current aihydro-tools (every tool annotated) reads and session writes fold and only a destructive call is listed. A server without annotations (an old install) or an untrusted one has an undeclared effect: each call is listed as a neutral-tone line ("effect not declared by the server") rather than folded, because a missing fact must not hide a call. An untrusted server that did declare annotations reads "effect unverified" instead (its hints are not believed and never fold a call).
- **Rewind replaces the checkpoint row.** A "Rewind" action on the group header and on each user turn (visible on hover or focus, always in the tab order) opens a disclosure with Compare and three separately labelled restores (files, task, both). Each says it does not undo recorded claims, runs or MCP side effects (`~/.aihydro`). It runs the same RPCs as the old row (`useCheckpointActions`, shared with `CheckmarkControl`).
- **Accessibility.** The transcript is `role="log"` with `aria-live="off"`; one throttled polite status region announces "Running ...", "Thinking" and "Answer ready", never streamed text; the live activity line is static under `prefers-reduced-motion`; when a live group collapses with focus inside it, focus moves to its header.
### Added — pre-completion answer-audit gate with silent self-revision (vision-2040 Wave 2, PR W2-C, branch `vision2040/w2-c`)

- **Setting `finalAnswerAuditGate`** (Settings > Features, shipped off; default on since W2-B-web). Requires the answer audit. When on and eligible, the audit runs before the answer is shown; a graded outcome with hard findings sends the model one non-error revision request (at most 2 per completion cycle, not counted toward the mistake limit). The draft is not streamed while eligible: one updating line ("Drafting answer…" / "Checking answer against evidence…") is shown instead.
- **What the user sees.** "Answer revised after audit (attempt n/2)" with the held-back draft behind "Show draft (n)"; the shown answer's footer states revision requests, quantities and evidence markers the revision removed, and "Shown with N unresolved hard audit findings after 2 revisions." when findings remain. Any non-success exit (stop, API failure, mistake or approval limit, switch to Plan, VS Code reload) reveals the hidden draft as "Unchecked draft (audit interrupted: reason)".
- **Details.** A draft is persisted hidden (`stage: "pending"`, renders as nothing) before its audit, so a reload during the first audit can reveal it. The final record is written right after the answer is shown, before any completion command ask, so a denied command cannot drop it. The audit runs only on the trusted server the gate judged eligible; the display-only audit now also prefers a trusted server over an untrusted alias listed first. The gate audits all narration since the last user message plus the result; findings only in earlier-turn narration (which a revision cannot change) are not sent to the model and are listed in the footer as "earlier-narration findings not revisable". `pending` rows lose their draft text once the final row exists. A trusted audit server lost mid-gate shows as "Audit not run", not a silent skip. Removed values are cumulative over the cycle and keep sign, superscript-normalised units, `.7` and scientific notation.
- **Limits stated plainly.** Overall gate deadline 45 s (then the answer shows with "Audit not run: timed out"). Removed-value detection is an approximate extension-side match because aihydro-tools 2.6.0 has no `previous_prose` input; there is no `[unverified]` path because the tools citation grammar has none. A draft that was never rejected is not persisted, so a reload mid-audit cannot reveal it.

### Changed — the final-answer audit is a structured `answer_audit` row (vision-2040 Wave 2, PR W2-B-host, branch `vision2040/w2-b-host`)

Host side only; the AnswerBlock footer (W2-B-web) comes later.

- **Structured row.** `attempt_completion` now emits `say: "answer_audit"` (proto `ClineSay.ANSWER_AUDIT = 1001`) whose `text` is the frozen v1 `AnswerAuditPayload` JSON. No path emits the audit as `say: "text"` any more. A failed or timed-out audit emits `status: "unavailable"` with the reason. A skipped audit (no AI-Hydro server, nothing to audit, no research session bound) still emits no row.
- **No 10-item cap in the data.** Every violation is kept in the outcome and the payload; `formatFinalAnswerAudit` is now only a plain-text fallback and keeps its own display cap.
- **Graded schema.** With aihydro-tools >= 2.6.0 each violation has `severity` (`hard` | `advisory`), plus `category`, `suggested_marker` and `resolved_path`; the response has `hard_count`, `advisory_count`, `exempt_by_reason`. Responses without `hard_count` are `schema: "legacy"` and every violation is severity `unknown`: hard is never inferred. A response with findings is never `status: "passed"`, even when it has no hard finding.
- **Interim rendering.** `AnswerAuditSummary` shows one line ("Audit: n/m quantities cited · h hard · a advisory", "Audit (ungraded server): n findings", or "Audit not run: reason") with an expandable list and fix hints as code. It is never green and says "passed" only for `status: "passed"`. W2-B-web replaces it.
- **Old tasks (downgrade).** Saved tasks keep their legacy `**Answer audit ...**` `say: "text"` rows and render as prose; they are not parsed or rewritten. A task written by this version and opened in an older extension shows an unknown say kind (the old build maps unknown kinds to plain text, so the raw payload JSON may appear as prose there).

### Added — host evidence for the chat transcript (vision-2040 Wave 2, PR W2-0h, branch `vision2040/w2-0h`)

Events that were silent or indistinguishable now leave honest data on their rows, so the transcript presenter can lift them. No redesign: each shows as one muted line or a colour change.

- **Context truncation is no longer silent.** When the provider rejects a request as too large and history is dropped, an `info` row says how many earlier messages were dropped and how many of the total are kept (`context_truncated`, warning; detail carries the deleted range and counts).
- **Structured `info` notices.** `say: "info"` rows carry `infoNotice {class, severity, detail?}` beside the unchanged `text`. Classes: `context_truncated`, `malformed_tool_call`, `native_call_not_run` (warnings), `native_call_repaired` (info), `unknown_tool` and `server_not_connected` (warnings). Old tasks keep plain-string `info` rows and render exactly as before. Types live in `src/shared/aihydro/infoNotice.ts`; W2-0's legacy-prefix registry should import them from there (whichever PR merges second reconciles).
- **MCP notification level** is carried on `mcp_notification` rows (`mcpLevel`); warning and above use the warning colour.
- **Command exit code.** The VS Code terminal path records the exit code (shell-integration end event, falling back to the OSC 633;D mark) on the command row as `exitCode`. A non-zero code sets `execOutcome: "failed"`. When the code cannot be observed (no shell integration, detached or cancelled command, standalone host) the row records `exitCode: "unknown"` and `execOutcome: "unknown"`, never success. The model-facing result now reads "Command executed (exit code N)." or "(exit code unavailable)".
- **Policy class on commands.** Command rows the host policy flagged carry `policyClass`: `subagent_launch`, `protected_path`, `auto_run_all`, `model_requested_approval`, `not_read_only`. Unflagged: "auto-run off" asks and host-classified read-only runs.
- **Proto path.** Additive `ClineMessage` fields 1004-1010 (`info_class`, `info_severity`, `info_detail_json`, `mcp_level`, `exit_code_state`, `exit_code`, `policy_class`) round-trip through `convertAiHydroMessageToProto` / `convertProtoToAiHydroMessage`. `execOutcome` gains the value `"unknown"`; W2-0's mapper fix must carry it.

### Added — Learning Pack authoring tool `aihydro-pack` (vision-2040, branch `vision2040/aihydro-pack`; plan `docs/vision-2040/plans/learning-pack-signing-tool.md`)

- **Build and sign a course as a `.aihydropack`.** `npm run build:pack-cli` builds `dist/aihydro-pack.cjs` (a separate bundle; it is excluded from the VSIX and a bundle guard fails the build if any authoring code reaches `extension.js`). Commands: `init-key`, `fingerprint`, `build`, `sign`, `verify`, `inspect`. Guide: `docs/learning-pack-authoring.md`.
- **`build` is separate from `sign`.** `build` writes an unsigned, byte-deterministic archive (stored ZIP, fixed 1980 timestamp, `generatedAt` from `SOURCE_DATE_EPOCH` or the commit time) and aborts before writing anything unless the extension's own verifier accepts it. A release build needs the publisher public key and a clean git work tree. `pack.config.json` is parsed fail-closed (unknown keys are errors). `idMap` / `idPrefix` give a signed pack namespaced course and module IDs (so it does not collide with the unsigned catalogue install); only the module `id` inside the `vnd.aihydro.module+json` block is rewritten and each change is recorded in `provenance.transforms`. `course.json` is rebuilt from an allowlist (`downloadUrl` and `trustLevel` are dropped).
- **`sign` verifies before it writes.** It checks the key fingerprint against the pack's key ID, signs the exact `checksums.json` bytes, runs the full verifier, and writes only a `valid` result. `sign --ephemeral` (development builds only) signs with a throwaway key and always installs as signed-untrusted.
- **Key handling is for the owner, not an agent.** `init-key` and `sign --key` exit 3 and write nothing when `AIHYDRO_AGENT_CONTEXT`, `AIHYDRO_ACTIVE` or `CLAUDECODE` is set or there is no terminal. The key is an Ed25519 encrypted PKCS#8 file (scrypt + AES-256-CBC), created exclusively with mode 0600 in a 0700 directory, never overwritten, refused inside a git work tree; the passphrase is read from the terminal only (no flag, environment variable, file or stdin path) and nothing about the key is printed. The command policy denies `aihydro-pack sign` / `init-key` (and the `authoring/` signer sources) to the agent with the same escape-variant handling as `aihydro-approve`; `build`, `verify` and `inspect` stay allowed. This is a guard, not a boundary: the passphrase is the real protection.
- **Release provenance cannot be false.** A release build refuses any included file that git does not track (including gitignored files; names are matched literally, not as pathspec globs) or whose bytes differ from the blob committed at HEAD (so `--assume-unchanged` / `--skip-worktree` edits cannot ship), requires `--source-commit` to equal HEAD, and `provenance.sourceDirty` is `null` (unknown) outside git or for a non-HEAD commit, never `false`. Output files are written to a temp file and moved into place, and a symlink at the target is refused. The passphrase reader turns echo off before it writes the prompt. The command policy also denies commands that name `~/.ssh/aihydro-learning-pack` or `ed25519.key.pem`; `init-key --no-passphrase` prints an UNENCRYPTED warning. The `openInstallLearningPack` RPC is debounced on the host.
- Shared contract primitives (`compareContractPaths`, checksums, fingerprint, signature document, deterministic ZIP writer) now back both the authoring tool and the test fixtures. The verifier uses the same `compareContractPaths` (code-unit order, identical to the previous default `sort()`), which fixes the fixtures' `localeCompare` ordering drift.

### Changed — `aihydro-pack` release builds also require `pack.config.json` to be a committed file inside the source root (same tracked-and-byte-identical check as the course files).

### Changed — Studio: honest copy for unsigned catalogue modules

- A catalogue module's trust bar now reads **Read-only course copy**: "This copy was downloaded without a signature, so AI-Hydro will not run its Python. Install the signed Learning Pack to run cells." It carries a host-chrome **Install Learning Pack…** button (real click only; page content cannot trigger it) that opens the normal install flow. `docs/studio-trust-model.md` now says a pack is "signed by the key with this fingerprint" instead of claiming signatures prove who built it.

### Fixed — Learning Pack verifier rejects a leading UTF-8 BOM (vision-2040, branch `vision2040/verifier-bom`)

- `parseCanonicalJson` decoded with a `TextDecoder` that strips a leading BOM by default, so its "must not contain a UTF-8 BOM" check never fired and a BOM-prefixed contract JSON file (for example `pack.json`) verified. It now decodes with `ignoreBOM: true`, so such a pack is `invalid` (`BOM`). **This tightens acceptance:** a pack that was previously accepted only because its BOM was ignored is now rejected. The signature and checksums always covered the exact bytes, so no valid-signature pack becomes forgeable either way; the vector in the test is re-checksummed and re-signed so the BOM is its only defect.

### Fixed — keyless basemaps (vision-2040, branch `vision2040/basemap-keyless`)

- **Default basemap was a watermark.** CARTO now answers every keyless tile request (any style, any location) with one "API KEY REQUIRED" image, so the default and the Carto Light/Dark/Voyager entries were unusable. The default "Hydrology default (muted)" now uses Esri Light/Dark Gray Canvas (global, keyless, attribution shown); the Carto entries are removed (no CARTO key setting exists).
- A dismissed coverage notice re-arms only after the view has stayed in coverage for 1.5 s, so panning along the border does not re-show it.
- A saved choice that no longer exists (Carto, Stadia, Mapbox, Humanitarian OSM, unknown) moves to the default with a one-time notice that names the reason.
- **No more silent blank map.** US-only basemaps (USGS Topo/Imagery/Shaded Relief) carry coverage metadata; when the view is outside coverage a non-blocking notice says so and offers "Use Hydrology default". A basemap that answers every tile in view with one identical image and returns the same image for a fixed land control tile (z3, 45-90E, 0-41N) shows a "Basemap unavailable" notice (a general placeholder check, not per-provider; open ocean alone never triggers it; a control tile that cannot be fetched or hashed claims nothing and is not retried).
- The in-chat Leaflet preview bridge: `carto-dark` is now an alias of `esri-dark-gray` and `osm` an alias of `esri-topo`; CARTO is dropped from the artifact-preview CSP. Humanitarian OSM (OSM France) is removed: its usage page limits use to non-profit sites and apps sending an identifying user-agent, which a webview cannot do; a saved choice migrates with a notice.
- Provider verification (keyless, coverage, max zoom, attribution, terms) is recorded in `webview-ui/src/components/map/basemaps.ts` and enforced by the catalogue tests.

### Changed — Wave 2 chat redesign groundwork, W2-0 (vision-2040, branch `vision2040/w2-0`; no user-visible change)

- **Proto round trip.** `convertAiHydroMessageToProto`/`convertProtoToAiHydroMessage` now preserve every say and ask kind and the `askOutcome`, `execOutcome` and `commandCompleted` fields (the partial-update path used to drop them, and `html_preview`, `shell_integration_warning_with_suggestion`, `install_dependencies` and `workspace_env_setup` were mapped to other kinds). AI-Hydro-only kinds use enum numbers of 1000 or more and the new fields use numbers 1001 to 1003, so upstream Cline additions cannot collide; `ANSWER_AUDIT = 1001` is reserved and not emitted yet. Tested over every enum value.
- **Frozen contracts** in `src/shared/aihydro/transcriptContracts.ts`: `AnswerAuditPayload` v1 (with `AnswerRevisionEvent` and the draft-storage decision), the `InfoNotice {class, severity}` shape and a legacy prefix registry for existing plain-string info notices (unmatched text is lifted).
- **Screen harness.** `expectAbsent` assertion (with a self-test), plus synthetic transcript screens for the turn machinery, lifted failures, long tool runs, approvals, claims, the legacy audit text, truncation, condense, non-zero exit, cancel, resume, rewind, checked-out checkpoint and an old task without outcome fields. Their budgets record today's counts (new entries only).

### Fixed — DeepSeek unclosed envelope and task_progress (vision-2040, branch `vision2040/deepseek-unclosed-envelope`)

- A DeepSeek native envelope that ends without `</tool_calls>` is now repaired when every `<invoke>` is closed and only whitespace follows the last `</invoke>` (an unclosed invoke or trailing text stays malformed).
- A Cline `task_progress` parameter inside an MCP invoke is no longer sent to the MCP server: it is carried as the call's own task_progress so the focus chain updates. A tool that declares `task_progress` in its own schema keeps it as an argument.
- Only an envelope that starts its line is repaired; one after prose on the same line (for example a message that ends mid-quote) is neutralised and never runs.

### Fixed — native tool-call repair follow-up (vision-2040, branch `vision2040/native-repair-followup`)

- A DeepSeek native envelope that is not the last thing in the message (prose or a closing fence after it) or is unclosed no longer vanishes: the text is shown, nothing runs, and one muted line says "Native tool call not at end of message; not run." (or the malformed notice).
- A first-party-named but untrusted server is no longer a routing target for a repaired call while a trusted first-party server is connected (anti-confusion, not a security control; approval is the control).
- Security fix: a non-trailing envelope is now neutralised (`<` escaped) before the transcript is re-parsed, so protocol tags nested inside it (for example `<execute_command>` in a parameter) can never become a tool call; its raw text is shown behind the muted notice.
- Documented: built-in parameters with tags are refused in the envelope, a repaired call can reach a lone untrusted owner (approval names the server), and the trust hash does not cover a process-inherited PATH.

### Fixed — session-study quick fixes (vision-2040, branch `vision2040/session-study-quick`; study items U1 U2 U5 U6 M2 S6 M5)

- **Scroll to bottom no longer hides the buttons.** It is a 24px floating round button (bottom right of the transcript, accessible name "Scroll to bottom"); Run / Deny, Start New Task and other asks always render their buttons.
- **Citation markers.** A backticked whole marker (`` `[run:id#key_outputs.q_mean]` ``) renders as a chip; ids must start alphanumeric, so `[lit:...]` and `[lit:<tag>]` are plain text; audit fix hints are shown as code. The canonical run path is `key_outputs.<field>` (the extension ships no marker grammar of its own; a guard test fails if prompt text teaches `#data.`).
- **No approval for a tool that does not exist.** `use_mcp_tool` checks the server and tool name before asking. The model gets a structured error with the closest names; you see one muted line. A server whose tool list is unknown (failed `tools/list`, not connected) is never blocked.
- **First-party trust.** The recorded launcher now also covers the server's `env` and `cwd` (hash only, no values stored). If the recorded server is disabled and exactly one enabled server has a first-party name and launch shape, AI-Hydro re-points the trust record silently only for an identical launch (command, args, env, cwd); anything else asks you, and a look-alike or an ambiguous pair is never trusted. Records written before this change read as an empty context, so an entry with environment variables asks once. The MCP servers list shows **Trusted** / **Not trusted** with the reason.
- **Agent to-do (self-reported).** The header says "Agent to-do (self-reported) n/m" (items checked), a complete list reads "All items checked" (no exclamation), and a `task_progress` row is posted only when the list changes.
- **Task header.** The study chip shows the gauge/study id first and untruncated; the bare X is now a labelled **New task** button (accessible name changed from "Start a New Task"; e2e specs updated).
- **Native tool-call repair (DeepSeek).** For DeepSeek models only, a trailing `<tool_calls><invoke name=...>` envelope is rewritten into a real tool call after the message completes and goes through the normal approval flow; a muted line says which server it was routed to. Values are inert (MCP arguments JSON-escaped, built-in parameters containing protocol tags refused), shared tool names prefer the single trusted server, and quoted, indented, fenced or non-trailing envelopes are left as text. An unparseable envelope shows one muted "malformed tool call; retried" line with the raw text behind a disclosure.

### Changed — Studio: one name, honest sidebar, working catalogue installs (vision-2040, branch `vision2040/studio-p1p2`)

- **One name: "AI-Hydro Studio".** Toolbar tooltip, Explorer menu ("Add to AI-Hydro Studio"), settings descriptions, panel and webview titles, chat card, error and confirmation messages and the `preview_html` tool description no longer say "HTML Preview" or "AI-Hydro Preview panel". Command ids, `preview_html`, `aihydro.htmlPreview.*` and proto names are unchanged. A guard test (`studioNamingGuard.test.ts`) fails if an old name returns in `package.json` contributes, webview strings or extension/agent-facing text.
- **Catalogue installs work against the live index.** The live index lists every `downloadUrl`/`manifestUrl` on `raw.githubusercontent.com`, which the allowlist denied. It now admits that host for module and course installs only (skills keep their own table) under the exact prefix `https://raw.githubusercontent.com/AI-Hydro/Modules/main/` (repo plus named branch, same shape as the skills policy; no org-wide rule, SHA/fork paths, query, fragment, port, userinfo or percent-encoding). https stays required.
- **Network failures are errors.** A failed catalogue fetch rejects the RPC and the marketplace keeps its tabs and shows the error with Retry inline (also on a partial failure); it no longer shows "No courses found".
- **No invented licence.** A catalogue entry that declares no licence shows "License not declared" (it used to show CC-BY-4.0). Every catalogue card states "Unsigned catalogue module" (course cards: "Unsigned catalogue course"); zero or unknown install/star counts are hidden.
- **Honest sidebar.** The static Skills section is removed (the Skills toolbar button remains). "Comments" is now "Requests to agent" and no longer shows Send/Clear buttons that did nothing; sending stays in the Edit Mode bar. The empty state offers real starting points (Browse courses, Add a document, Install Learning Pack, ask the agent for a report) instead of HTML-file instructions.
- Known gap: the server-side docstrings of `show_html_preview` (aihydro-tools) still say "HTML Preview panel"; that repository is out of this change.
### Fixed — Chat honesty and header icons (vision-2040, branch `vision2040/chat-c1-c7`; audit C1 + C7)

- **No green except an approved claim, across everything a transcript can reach** (chat rows, task header, common, browser, history, MCP chat display, the design module and the global stylesheet). The answer is a neutral "Answer" (was a green "Task Completed") with normal-colour text and a neutral "See new changes" button. Finished API requests, the plan bar and badge, to-do checkmarks, the timeline completion colour, the context bar, the auto-run chip, the browser connected status, the Act mode colour (now the theme button colour) and the Tailwind `success` colour no longer use green. Claim chips take colour, icon and shape from `design/evidenceStates.ts`. `colorBan.test.ts` scans those surfaces for green theme tokens, `emerald`/`green`, `success` classes and green-hue hex/rgb literals. Other panels (Studio, settings, maps, boards) are separate surfaces and are not covered by that scan.
- **Tense comes from evidence, never from row position or from the approval alone.** The host records the user's decision (`askOutcome`) and, when a tool's result comes back, `execOutcome` ("completed" or "failed"). A row reads "wants to ..." only while pending; "Approved: ..." once allowed but with no result yet; "Running: ..." for an auto-run call (a `say` row is written before the tool starts) until completion evidence arrives; past tense ("ran", "edited", "used a tool") only with execution evidence (recorded completion, command output or completion, an MCP response); "Failed: ..." on an error row, a failure result or an MCP response that starts "Error:"; "Denied: ... (not run)" when denied; and "asked to ..." when nothing proves what happened (superseded, cancelled, resumed, or recorded before this change). A science card says "Not run yet: waiting for your permission.", "Approved. No result recorded yet.", "Not run: you denied this call." or "Failed: no result was recorded." accordingly.
- **Vocabulary.** Tool, MCP and browser asks use "Run" / "Deny" (edits "Save" / "Deny"; commands "Run Command" / "Deny"). "Approve" is reserved for claims.
- **Escape stops a task only when it is running and the prompt has focus.** The window-wide listener is gone; Escape does nothing while idle, and in an open slash or @ menu it only closes the menu.
- **Header icons: 11 become 4 inline.** New Analysis, Map View and Analysis History stay inline; Evidence Board, Experiment Table, Session Replay and HTML Preview are in a "Science views" submenu; Hydro Tools & Data Sources, External Connectors, Skills and Settings are in the "..." overflow. Command ids and titles are unchanged.

### Fixed — release-blocking trust and leak issues (vision-2040, branch `vision2040/trust-leaks`)

- **Removed every `npm install -g` suggestion (P0-1; the package name was unregistered when found, and the CLI it installs is not a shipped, reviewed product).** The home-screen CLI banner, the `installAiHydroCli`/`installClineCli`/`updateCliBannerVersion` RPCs and handlers, the Settings "Install Now" button and the `lastDismissedCliBannerVersion` state key are gone. The subagents toggle stays disabled with a plain explanation. A source-tree test and the new bundle guard fail if the string returns.
- **Connectors cannot inject prompts and the Earth Engine card works again (P0-2).** A remote `setupPrompt` is always discarded; only built-in prompts reach the chat. The live `actions[]` schema is supported through a hard-coded allowlist (`connect|test|configure|disconnect`): the webview sends only an action id (new `runGeeAction` RPC) and the host maps it to a built-in command; unknown command ids are dropped. Remote entries can update display text only. GEE `connect` now allows 5 minutes for the browser sign-in. Duplicate palette title fixed ("Show Google Earth Engine Status").
- **Release leak guard** `scripts/check-bundle-leaks.mjs` (run by `check:extension-bundle`, `ci:check-all` via `test:leak-guard`, and the UI-screens workflow on the webview build) fails on `cline.bot`, the global npm install command, Cline repo/wiki links, `HTTP-Referer` values pointing to Cline and any `workers.dev` host except the recognition host, which is allowed only with its telemetry gate.
- **Cline identity removed.** `HTTP-Referer`/`X-Title` in OpenRouter, Requesty, Vercel AI Gateway, Z AI and the AI-Hydro provider now identify AI-Hydro (`https://github.com/AI-Hydro/AI-Hydro`); the link-preview User-Agent likewise; `*.cline.bot` is out of the webview CSP; the truncation warning no longer links to the Cline wiki; the dictation error points to this repository.
- **Recognition respects telemetry consent.** No request (events, counts, stars) is made to the recognition host unless VS Code's telemetry setting (`vscode.env.isTelemetryEnabled`, via the host bridge) and AI-Hydro's own telemetry setting both allow it; it fails closed. `PRIVACY.md` now says this is telemetry with a stable pseudonymous client hash. Retiring the call is a later work package.
- **Map search no longer autocompletes against public Nominatim.** Place names are geocoded only on Enter or the Search button, cached, and spaced at least 1 s apart; typing still looks up coordinates and USGS gauges/NID dams. The 7 hard-coded gauges are removed, and the server's `problems` list (or a failed command) is shown as "USGS lookup incomplete: ..." instead of an empty list. Stale lookups are discarded. Limitation: a webview cannot set `User-Agent`, so OSMF's application-identification requirement is not fully met until geocoding moves behind the extension host or a compliant provider.

### Fixed — Evidence: green means approved, no Demo, one AI-Hydro home (vision-2040, branch `vision2040/evidence-wp01`)

- **Green means a verified human approval, nothing else.** The Evidence Board and Session Replay now take their colours from `design/evidenceStates.ts`. An agent-asserted `supported` claim is labelled "Supported (agent-asserted)" in a neutral colour (lane "Supported, not approved", no longer "Citable"). "In sync", "0 need review", "recorded checks passed" and "0 failed" are neutral. Scientific status and approval authority are separate axes on every card.
- **`describeApproval` fails closed.** A claim renders as Approved only when the verifier stamp passes an allowlist: a signed channel (`ssh_sig[_sk]_system_trust` or `ssh_sig[_sk]_supplied`) matching a system or supplied trust root, policy `signed_required`, and both revision digests present and equal. A missing, empty or unknown channel, policy, trust root or digest is "Accepted (integrity only)" with the gaps listed. An approved claim that a registry row cites (`consumed`) reads "Approved · promoted" instead of "Approval already used" when its stamp passes the same allowlist.
- **Runs are not claims.** Runs that no claim cites are no longer shown as `tested` "evidence candidate" claims or counted in the claim total (they stay in Session Replay). The client no longer rewrites a server `supported` status to `weakly_supported`; a supported claim with no evidence carries a "no evidence linked" flag instead.
- **Demo buttons removed** (Evidence Board, Session Replay, Experiment Table), together with the guide instruction to copy a fixture into `~/.aihydro/sessions` and the unreferenced fixture file. The installed build never contained the fixture.
- **`AIHYDRO_HOME` is honoured end to end** (extension side). One helper, `src/shared/aihydro/aihydroHome.ts`, resolves it (default `~/.aihydro`) for sessions, ledger events, map and preview events, caches, skills, modules and the rest; the server side is done separately.
- **Replay arrow keys** move the run selection only while focus is in the run list, so the session list and filter input keep their own keys.

### Security — Approval redesign AP1 (vision-2040, branch `vision2040/approval-ap1`)

This slice only tightens behaviour. Some things that auto-ran before now ask; nothing that asked before runs without asking. Design and acceptance tests: `docs/vision-2040/findings/critique-approval-policy-2026-10-19.md` (ecosystem repo); plan and known limits: `plans/approval-redesign-ap1-2026-10-19.md`.

- **Commands: the host decides what is read-only (B1).** "Execute safe commands" is now **"Run read-only commands"**. A command auto-runs only if AI-Hydro itself classifies it as read-only from a short allowlist (`ls`, `cat`, `grep`, `git status` and similar, optionally piped into other read-only commands) with a per-program flag allow-list. `;`, `&&`, `||`, redirection, `$(...)`, backticks, here-docs, `$VAR`, globs, braces, comments, `python -c`, `sh -c`, `curl`, unknown programs and any unlisted flag ask. On Windows, or when your shell is not bash/zsh/sh/dash, nothing auto-runs as read-only. `git` auto-runs only in a trusted workspace (a repository's own config can make git run programs) and runs with a hardened environment; in Restricted Mode git always asks. The model's `requires_approval` can only make a command ask more. This is a filter, not a sandbox. **Behaviour change:** with default settings, commands the model called "safe" but the allowlist does not know (for example `python script.py`, `npm test`) now ask.
- **Claim approval is hard-denied for the agent.** A command mentioning `aihydro-approve`, `ai_hydro.approval` or `ai_hydro/approval` (after quotes and backslashes are stripped) is refused in every mode, YOLO included, with a message telling you to run claim approval in your own terminal. A text match cannot catch indirection (a variable that builds the name, a script file, an encoded payload); the approval CLI's own refusal in agent-marked contexts and a touch-required (`sk-`) signature are the other layers.
- **Subagents (B2).** Launching an `aihydro` subagent always asks, is refused when subagents are disabled, and no longer injects `yolo_mode_toggled=true` / `-y`. The subagent now runs under the aihydro CLI's own approval policy and may pause for approval in its terminal; the parent's policy is not forwarded because the CLI's settings keys could not be verified. The launch notice says so.
- **Protected paths (B3).** File writes to the MCP settings file, the extension's global storage (settings and state), `$AIHYDRO_HOME/{approvals,trust,registry}` and `~/.ssh` ask even with Edit auto-run, "Edit all files" or YOLO; commands that mention them ask too. Edits to the MCP settings file made outside the AI-Hydro UI that would let tools run without asking (new `autoApprove` entry, trust turned on, `deny`/`alwaysAsk` entry removed) are applied only after you confirm; declining rewrites the file without them. Tightening edits apply immediately.
- **One trust test (B4).** `isServerTrusted` (used by claim-approval prompts, the explorer profile and `firstPartyServers.ts`) trusts the first-party server only if its name AND its launch command/args match the launcher recorded when the extension registered it (`aihydro_first_party_launcher.json` in the extension settings directory). Servers registered before this version are recorded from their existing entry if it has the `aihydro-mcp` / `python -m ai_hydro.mcp` shape. If the launcher later changes you are asked to trust it again.
- **Agent context marker (B4).** `AIHYDRO_AGENT_CONTEXT=1` is set in agent terminals, background/test-mode command execution, CLI subagents and every MCP stdio server the extension launches. The approval terminal never sets it and explicitly clears it (`env` value `null`).
- **Explorer (M4).** Explorer MCP calls need a trusted server AND a read-only, closed-world tool (`readOnlyHint=true` and `openWorldHint=false`).
- The settings file schema now recognises reserved `trustAnnotations`, `alwaysAsk` and `deny` fields. Nothing enforces them yet (AP2).

### Added / Fixed — Harness quick wins (vision-2040, branch `vision2040/harness-quickwins`)

- **Model layer honesty.** An unknown model id no longer silently falls back to the provider default: static-registry providers raise a clear error naming the id (and how to select or add a model); dynamic-list providers (OpenRouter, Requesty, Groq, Baseten, Hugging Face, Huawei MaaS, Vercel AI Gateway, AI-Hydro) send the id you chose.
- **New model ids** `claude-fable-5-1`, `claude-opus-5-5`, `claude-sonnet-5-5`, `claude-haiku-5-5` (Anthropic, Bedrock; Opus/Sonnet 5.5 on Vertex). Prices and limits are not verified, so cost shows "cost unavailable (pricing not verified)" for them. See `docs/model-config/claude-5x-models.md`.
- **Prompt caching and thinking are driven by model flags**, not a hard-coded id list: caching now applies to the default model and all 4.5+ models; 4.6+ uses adaptive thinking + effort instead of `budget_tokens`; no explicit temperature when thinking is on or the model rejects it. Cost display marks a lower bound when a cache price is unknown.
- The provider-reported model id is passed to ai-hydro MCP calls as `_meta["aihydro/context"].model_id_returned`. Claude 5.x and Gemini 3.x are recognised as next-gen families.
- **Prompts.** Removed "assume the terminal executed the command successfully" (all variants incl. compact), unified the skills policy (consult when relevant, not a mandatory pre-flight), removed web-development advice, added a shared "Scientific conduct" section to every variant. Removed the unused `system-prompt-legacy/` copy.
- **Explorer subagent is now genuinely read-only**: tool allowlist, and MCP tools only if read-only and closed-world (`readOnlyHint=true`, `openWorldHint=false`) on the trusted first-party server (see Approval redesign AP1).
- **Final-answer audit** (Settings > Features > "Audit final answers", default on): on completion the answer is checked by the connected AI-Hydro server's `audit_interpretation` against the study bound to the chat and the result is shown (display only; "audit unavailable" on failure). The answer text is sent to that server (see PRIVACY.md).

### Fixed — UI S2 review conditions (vision-2040, branch `vision2040/ui-s2`)

- **History titles are rendered as React text, never HTML.** `HistoryView` no longer uses `dangerouslySetInnerHTML`; search matches are `<span>` text nodes. `stripMarkdown` strips tags until stable (nested `<<b>img ...>` payloads) and no longer eats `_`/`*` inside identifiers (`snake_case_name`, `a_b_c`).
- **UI screen budget is a real gate.** `--check` requires rendered ids == budget ids (or, under `--screens`, a budget entry per requested screen), fails on an absent `ref` cell, and CI's `dark,hc-light` subset has its own recorded per-screen totals (`--require-matrix-budget`). A new CI step (`check-budget-monotonic.mjs`) fails a PR whose budget counts exceed the base branch. The unrouted-request detector now also covers `requestfailed` and WebSockets, and "local" means only the harness origin and port. `actions/upload-artifact` is SHA-pinned. See `scripts/ui-screens/README.md`.
- **Wording.** Auto-approve text now says it "Does not approve claims" (claim approval is a signed step performed in a terminal, `aihydro-approve`); legacy MCP labels read "Tool auto-run" / "Auto-run all tools" (setting keys unchanged); history cards read "Investigation record not linked yet"; starter cards say "USGS water data services (as configured)". **`describeInvestigation` is a stub** until the host exposes the task-to-session mapping, so every history card shows that line.
- **Reduced motion.** Working cues (spinners, typing dots, running-status pulses; opt in with `.motion-essential`) keep looping; decorative animation is still collapsed. The map fly-to jumps instead of animating under `prefers-reduced-motion`.
- **Plan/Act switch is keyboard operable**: a `radiogroup` of two `radio` buttons with roving tabindex and arrow keys; focus stays on the switch when switched from the keyboard.

### Added — UI screen harness and design-system foundation (UI-W S0/S1)

- Headless screen harness (`npm run ui:screens`, `scripts/ui-screens/`): renders the real webview panels over synthetic, visibly badged FIXTURE data with the host mocked and all non-local traffic answered from fixtures, across themes, widths and font sizes. A built-in checker records missing accessible names, sub-24 px targets, sub-11 px text and contrast; a committed budget (`webview-ui/screens-baseline/checker-budget.json`) can only shrink. `npm run ui:screens:verify-bundle` fails if the harness reaches the production bundle. Dev-only; nothing ships in the VSIX.
- `webview-ui/src/design/`: theme-derived tokens (`tokens.css`, imported by `index.css` as custom properties only, no visual change), a single evidence-state table (`evidenceStates.ts`: only `approved` can use the success colour, every state has a label, icon and shape) and accessible primitives. A lint guard prevents new sub-11 px text and emoji in science-facing components.

### Fixed — `q5` / `q95` documentation follows CAMELS (defect P2-D0)

- `docs/tools/analysis.md` and `docs/glossary.md` described `q5` as the high flow and `q95` as the low flow. CAMELS (Addor et al. 2017, Table 3) defines `q5` as the 5% flow quantile (low flow) and `q95` as the 95% flow quantile (high flow); `aihydro-tools` computed them the other way round until the matching fix (branch `vision2040/q5-q95` in aihydro-watershed, aihydro-tools, aihydro-lsh, camels-attrs). Documentation only; no extension code reads `q5`/`q95`.

### Fixed — Author-machine hard-codes in Python interpreter resolution (vision-2040 G0, ADR-006)

- Map hydrology (`MapHydrologyService`) and GEE (`GeeService`) CLIs no longer probe
  `/opt/miniconda3` / `/opt/homebrew` first and no longer inject
  `PYTHONPATH=~/Documents/AI-Hydro/MCP/aihydro-tools`. They share one resolver
  (`resolveAiHydroPython`): explicit `aihydro.hydro.pythonPath` / `aihydro.gee.pythonPath`
  setting, then the interpreter behind the registered `ai-hydro` MCP server (command or
  `aihydro-mcp` shebang), then `VIRTUAL_ENV`, then `python3`/`python` on PATH; the first that
  can import the package wins. If none can, the error says to `pip install aihydro-tools` or
  set the setting. New setting `aihydro.hydro.pythonPath`; `aihydro.gee.pythonPath` now
  defaults to empty. Failed resolutions are not cached.
- Security hardening: both interpreter settings are `"scope": "machine"` and are read from
  user/machine scope only (workspace `.vscode/settings.json` values are ignored with a logged
  note), so an opened repository cannot choose the executable the extension spawns. Bare
  interpreter names are resolved to absolute paths through PATH entries only (never the cwd, no
  relative PATH entries), closing Windows' implicit current-directory lookup.
### Added — Revision/approval surfaces and MCP context `_meta` (vision-2040 slice 2 P4, ADR-002b A4)

- Evidence Board shows each claim's sealed revision, drift state and approval
  state. Only an explicit `approved` state is styled as approved (with
  channel and trust root, e.g. "signed · system trust"); `none`, `consumed`,
  `unverifiable`, unreported, or an approval issued for a different revision
  digest are never shown as approved.
- Session Replay hides minimal recorded-call rows by default behind a
  "Show N recorded calls" toggle; run/claim normalisation carries the new
  backend fields additively and tolerates their absence.
- ai-hydro tool calls now also send MCP request `_meta["aihydro/context"]`
  (`chat_id`, `workspace`, `client: "vscode"`); the legacy hidden
  `_chat_id`/`_workspace` arguments are kept for one release.
- When a tool result is `APPROVAL_REQUIRED`, an "Approve in terminal" action
  opens a terminal with the backend-provided `approval_command` typed but not
  run; a human presses Enter. The extension never signs, holds keys, or
  writes approvals. The command is rebuilt client-side as
  `aihydro-approve <session_id> <claim_id>` from the top-level refusal
  envelope of an ai-hydro result only, after charset validation; the
  backend-supplied `approval_command` is never used, and invalid ids show an
  explanation with no pre-filled command.
- Approved styling requires a `system` or `supplied` trust root, no
  `unsigned_opt_out` policy and no same-user channel; everything else the gate
  accepts renders as "Accepted (integrity only)" with the policy shown. New
  backend states `stale_evidence`, `stale_revision`, `evidence_unchecked`
  (and drift `evidence_unchecked`) are labelled explicitly as not approved.
  Hidden minimal rows with a `record_error` still count as failed.

### Fixed — Skill installer integrity (vision-2040 slice 1c, ADR-005)

Skill `SKILL.md` text is concatenated into the system prompt, so the install
path is now verified before any content reaches disk or a prompt.

- `installSkill` validates `skillId` against `^[a-z0-9][a-z0-9-_]{0,63}$` and
  proves the resolved directory stays inside `~/.aihydro/skills/marketplace`
  (path traversal such as `../x` is rejected before any network or disk work).
- `skillUrl` must pass the marketplace origin allowlist (the same
  `assertTrustedMarketplaceUrl` used by modules/courses). Because the live
  Skills catalog serves `skill_url` from `raw.githubusercontent.com`, that
  host is accepted only under an explicit repo + named-branch table:
  `AI-Hydro/Skills/main/` and `AI-Hydro/swatplus-builder/main/`. Other repos,
  other refs (including 40-hex SHAs, which GitHub serves for unmerged fork
  PRs under the upstream path), percent-encoding, dot segments, ports,
  userinfo, queries and fragments are rejected. Redirects are re-checked
  against the same policy (fail closed), and downloads are capped at 1 MiB.
- Digest: the install request and `Skills/api/skills.json` carry no sha256 yet,
  so installs are recorded in `installed.json` with the downloaded `sha256` and
  `verified: false` (and logged as UNVERIFIED). The installer already verifies
  a supplied digest and refuses a mismatch before writing; it activates when a
  catalog provides one.
- Injection-time re-check (`skills.ts`): before a skill's text enters the
  system prompt its file must resolve (symlinks included) inside
  `~/.aihydro/skills/<source>/`, and if `installed.json` recorded a `sha256`
  the file must still hash to it; otherwise the skill is skipped and logged.
  Skills installed without a catalog digest (`verified: false`, i.e. all
  installs until the Skills catalog ships sha256) are still injected, with a
  one-time UNVERIFIED log line per skill. This is integrity against later
  tampering, not authenticity: an unverified download is only as trusted as
  its origin.
- `deleteSkill` and `saveSkill` now also refuse ids that resolve outside their
  source directory (`deleteSkill` previously `rm -rf`'d an unvalidated path).

### Added — AI-Hydro Studio naming (ADR-004)

- The HTML Preview panel's VS Code tab now reads **AI-Hydro Studio**.
- New command-palette entries `AI-Hydro: Open in Studio`, `AI-Hydro: Show
  Studio`, and `AI-Hydro: Add Artifact to Studio`, alongside the existing
  `HTML Preview` toolbar button and `Add to AI-Hydro HTML Preview` context
  menu item, which keep working unchanged. No command, setting, or message
  IDs were renamed.

### Changed — Reconciled the shipped 0.3.x line (`feat/deepseek-harness-hardening`) into `main`

The Marketplace 0.3.0 was built from the `feat/deepseek-harness-hardening` line and never merged, so `main` (0.2.7) lacked everything it shipped. That line (head `ba06b214f`) is now merged, which makes every shipped commit an ancestor of `main`. `package.json` still reads 0.2.7: the version number is an owner decision (it must be above 0.3.0). The entry below under `[0.3.0]` was backfilled on 2026-07-01 from the branch and is **not** claimed to match the published bundle exactly; the published bundle contains no Inundation 3D or time-slider UI strings.

Brought onto `main`: capability-aware model routing and tool-input repair (including multi-line JSON repair), the offline harness-resilience scorecard (`npm run eval:harness`), the batch `edit_files` tool and real stop, native-platform-primacy MCP prompt grouping, the session-binding chip and cloud-storage warning, terminal-reuse and alias-binding freeze fixes, map swipe / transect / annotation / context-menu / photo-strip panels and the Map Plate templates, Inundation 3D and the time slider, WebGL context-loss recovery, the black-screen fixes, catalog hydration and large-layer lazy loading, agent-native map control (`fly_to`, `add_layer_from_run`, `set_time_range`), reactive HTML-preview parameters, the inline custom-answer field, chat scroll-to-bottom, and the course marketplace search / sort / recognition UI.

Fixed on `main` as part of the reconciliation:
- Chat run chips (`[run:id#path]`) no longer render a green check, "verified" or "Value verified by Answer Auditor" for any text the model writes; they are a neutral "run reference" until a host-supplied auditor result exists.
- `command.set_time_range` was a no-op end to end (it set the brush, nothing read it). `TimeSliderPanel` now adopts an externally set brush as its date range and applies the layer filter; tested.
- Agent map commands (`fly_to`, `fit_*`, `set_time_range`) are de-duplicated across layer changes (the host replays recent events on every subscribe); hover tooltips escape layer names and property values.
- `isAiHydroServerName` no longer matches any server starting with "aihydro": it was sending the workspace path and chat id (`_meta["aihydro/context"]`) to such third-party servers. It now matches an explicit first-party set (`ai-hydro`, `aihydro`, `aihydro-tools`, `ai-hydro-tools`, `aihydro_tools`) plus names listed in the `AIHYDRO_TRUSTED_MCP_SERVERS` environment variable (comma separated). Anyone who registered the server as `aihydro-core`, `aihydro-data` or `aihydro_core` must list that alias.
- `set_time_range` timestamps are strict ISO-8601 (date or date-time with optional Z/offset), `end_iso` must not precede `start_iso`, and `layer_id` is length-bounded. Course and module card links (author, discussion, GitHub, citation) render only for http(s).
- `mapCommandSchema` now accepts the agent map-control fields with bounds (longitude -180..180, latitude -90..90, zoom 0..24, `duration_ms` ≤ 60 s, string-length caps, ISO-8601 `start_iso`/`end_iso`); previously `main` stripped these fields and logged "Unknown command type", so agent map control did nothing.
- Chat claim chips gained the `stale` status and no longer imply approval: only an explicit, verified `approved` state (same helper as the Evidence Board) is styled as approved; "supported" is no longer green.
- `buildTransectAgentPrompt` and the batch-transect prompt called an undefined `formatVisibleLayers` (a defect on the release branch); it is now defined.
- Catalog-supplied contributor links in the course cards are only rendered as anchors when they are http(s).
- Webview CSP `connect-src` now includes the webview resource origin so large layers and 3D manifests (which are stripped from the gRPC snapshot) can be loaded from disk. Rationale: the map webview `fetch()`es `asWebviewUri` URLs for files the host has already authorised through `localResourceRoots`; the origin can reach nothing outside those roots and no remote host is added. Considered alternative: have the host read and stream the files over gRPC, which re-introduces the multi-MB payloads (and webview OOM / blank map) that the snapshot sanitising exists to avoid. Script loading is unaffected (`inlineDynamicImports`).

Branch behaviour deliberately dropped or replaced by `main`'s later implementation (none of these is silently lost):
- Reproducibility panels (`395b79ccf` and the ledger / panel parts of `682dd3498`): `main`'s re-port plus the P4/E5 approval work is kept wholesale (`sessionSurfaces`, the three providers and panels, `LedgerContext`, `ledger.proto`, `LedgerEventWatcher`, `getLedgerState`, their docs and the demo fixture). Branch behaviours not found on `main`: the Evidence Board manual-session text controls and recent-session suggestions in the Evidence Board (Experiment Table and Replay already suggest recent sessions). Follow-up, not ported here.
- `7dc3e0674` (v0.3.1 CSSStyleSheet polyfill, lazy panels, version bump): superseded by `main`'s `b1d22c0f9` and lazy panels; the 0.3.1 version number is not adopted. `67f037502` is patch-identical to `e8f0e4875`.
- DeepSeek legacy aliases: the branch removed `deepseek-chat` / `deepseek-reasoner`; `main` deliberately keeps them (`26b5003a5`), so `deepseek.ts`, `src/shared/api.ts` and the R1 message conversion follow `main`.
- Dependencies and metadata: `package-lock.json`, `webview-ui/package-lock.json`, `PROJECT.md` and `package.json` (version 0.2.7, `main`'s contributed commands) follow `main`; the `puppeteer` devDependency, `webview-ui/test_crash.cjs` and `.claude/launch.json` are not carried over. The `eval:harness` script is added.
- HTML preview (`HtmlPreviewView`, `HtmlPreviewPanel`): `main`'s Studio / Learning-Pack CSP and trailing-edge re-run are authoritative. Dropped from the branch: the double-buffered cross-fade iframe, the saved-live-app banner and `<base href>` injection (`main`'s `applyArtifactBaseHref` replaces it), the kernel-profile notice banner, the diagnostics error total, and the quiz-complete progress loop. Kept: reactive parameters (`notifyParamChanged`) and the `KernelStatusChip` / toolbar changes.
- Map: `main`'s ordered snapshot stream and atomic persistence (`16af78342`), `useRasterResources`, `LayerClusterCache`, `MapConnectionStatus`, `mapCapture` and explicit tile-error surfacing are authoritative. Dropped from the branch: its unordered subscription set, the initial `getMapState` fetch, the raster preload effect (its `raster_path` and stretch handling were ported into `useRasterResources`), the name-heuristic legend swatches and colour ramps in `MapExport` (`main`'s geometry-based legend is kept), and silent null-on-failure tile loading (only the `createImageBitmap` fallback was ported).
- `MapSessionService` keeps `main`'s error-propagating event mirror; the `active_workspace.json` pointer sync and outbound-event rotation were ported on top of it.

Known follow-ups: Evidence Board manual-session controls; `set_time_range` timestamps accept dates and date-times only (no free-form text); integration and E2E suites were not run (they download VS Code).

---

## [0.3.0] — 2026-06-14 (Marketplace)

### Fixed — Reproducibility panels revived

Evidence Board, Experiment Table, and Session Replay are no longer stale/dead-end UI surfaces. The extension now has a shared, tested session-surface reader (`src/integrations/aihydro-session/sessionSurfaces.ts`) that resolves canonical sessions, explicit JSON paths, and capsule `session.json` exports; normalizes `_experiments`, `_run_log`, and persisted `claims`/`_claims`; and powers Experiment Table, Session Replay, and ledger snapshots. Host-initiated replay loads now work, local panel loading no longer depends on the main sidebar webview being available, recent session ids are suggested from `~/.aihydro/sessions/`, and Evidence Board now exposes loading/error/manual-session controls instead of silently rendering an empty board on ledger failures. The panels also ship with a populated `demo-reproducibility-cockpit` fixture, cross-panel run links (experiment/evidence → replay), compact metric+CI cells, review filters, and clearer empty states. *(Reconciled: main's re-port is kept; the manual-session text controls and Evidence Board recent-session suggestions described here are not on main yet.)* Regression test: `sessionSurfaces.test.ts`; docs: `docs/guide/reproducibility-panels.md`.

### Added — Agent-native map control

The map panel is now directly drivable by the AI agent. Three new MCP tools in `aihydro-tools` write commands that `MapCommandWatcher` picks up and executes:
- **`map_fly_to`** — smooth `FlyToInterpolator` camera animation to any coordinate/zoom (agent can focus the map on a delineated basin automatically).
- **`map_add_layer_from_run`** — adds a GeoJSON run output as a provenance-tagged map layer, with automatic geometry-type sniffing (polygon/line/point) for correct legend icons and styling.
- **`map_set_time_range`** — drives the time slider via `BrushContext` so the agent can synchronise the map's temporal view with a modelling run.

### Added — Session Replay panel

New `ReplayPanel` webview + `VscodeReplayProvider` host panel. Loads a session's recorded `_run_log` from `~/.aihydro/sessions/<id>.json` and renders each tool invocation as a collapsible timeline step — step number, status badge (pass/warn/fail from quality flags), tool name, key-outputs table, per-validator quality-flag badges, timestamp. Supports filtering by tool or run_id and keyboard navigation (↑↓ / Esc). Open via the **AI-Hydro: Session Replay** command or the `$(debug-rerun)` icon in the sidebar.

### Added — Experiment ↔ map linkage

Clicking any row in the `ExperimentTable` panel highlights the corresponding basin on the map (`fit_layer`/`fit_extent` command). The aggregate stats panel gains sample standard deviation alongside mean/min/max.

### Added — Panel accessibility

Evidence Board, Experiment Table, and Session Replay panels are now reachable from the Command Palette and the sidebar toolbar (`$(checklist)`, `$(table)`, `$(debug-rerun)` icons) — previously their commands were registered but never surfaced in `package.json contributes`.

### Added — Token-efficient waiting for long jobs (`wait_for_job`)

New `wait_for_job(job_id)` MCP tool in `aihydro-tools`. Previously, after starting an async job (training, background data fetch) the agent had to call `get_job_status` in a loop — and **every poll is a full LLM turn that re-reads the entire context**, so babysitting a 5-minute job could cost dozens of turns and a large token bill. `wait_for_job` blocks **server-side**, polling the job's `status.json` every few seconds at zero token cost, and returns only when the job finishes (or after a ~280 s budget, just under the MCP transport timeout — in which case the agent makes one more call). Most jobs now complete in a single tool call. Returns a terse status plus a `retrieve_with` hint. The async-start tools (`train_hydro_model`, `data_fetch_background`) now point at `wait_for_job` in their guidance, and the system persona instructs the agent to wait efficiently rather than poll in a tight loop.

### Fixed — Basemap tiles rendering black

All basemap tiles were silently failing, leaving the map as a dark canvas. Root cause: `getTileData` returned `createImageBitmap(blob)` without `await` inside a `try-catch`; without `await`, a Promise rejection escapes the catch block and propagates to deck.gl, marking every tile as null. Fixed: `createImageBitmap` is now awaited inside a nested try-catch; if it fails (can occur for JPEG blobs in some Electron webview contexts), an `HTMLImageElement` fallback loads the tile via object URL. Also added explicit `mode: "cors", credentials: "omit"` on the fetch and `console.error` logging so future failures are diagnosable via webview DevTools. *(Reconciled: only the `createImageBitmap` → `HTMLImageElement` fallback was ported; the `mode: "cors", credentials: "omit"` fetch options and the return-null-on-failure tile loading are not on main, which surfaces tile errors instead.)*

### Fixed — Map going black after loading a projected (non-WGS84) layer

The map could turn entirely black — basemap included — after a layer in a projected CRS (e.g. a SWAT+ UTM shapefile loaded without its `.prj`) was added. Root cause: `fitViewStateToBounds` auto-fit the camera to the layer's raw bounds without checking they were lon/lat. UTM eastings/northings (e.g. 425000, 4425000) became `longitude/latitude`, collapsing zoom to 1 (the tell-tale "z 1.00" with a nonsensical "1 m" scale) and producing an invalid Web Mercator viewport that renders nothing. The bad camera was then persisted to `localStorage`, so the map stayed black on every reopen. Fixes: (1) `fitViewStateToBounds` now refuses to fly to non-WGS84 bounds and keeps the current valid camera; (2) the persisted view is sanitized on restore (out-of-range latitude/longitude and a UTM-collapsed zoom fall back to the default), so an already-corrupted saved view self-heals on reload; (3) loading a projected layer now shows a clear warning ("reproject to EPSG:4326 or include its .prj") instead of silently black-screening. No layer, however badly projected, can black-screen the map again. *(Reprojecting projected vector layers so they actually display is a separate follow-up; for now they are detected and reported rather than rendered off-world.)*

### Fixed — Map going black after switching panels (WebGL context loss)

The map could render correctly and then turn black after the panel was backgrounded and reopened. VS Code webviews — especially on macOS with several panels open — can have their GPU context reclaimed while hidden; deck.gl/luma does not reliably rewire to a restored context, so the canvas paints black while the toolbar, legend, and scale bar (plain DOM) survive. `MapView` now listens for `webglcontextlost` (preventDefault, to allow restoration) and `webglcontextrestored`, and remounts `<DeckGL>` via a key bump to acquire a fresh context. It also remounts on `visibilitychange → visible` when a loss was recorded (hidden webviews often never fire `restored`). `viewState` and layers are controlled props, so the camera and overlays are preserved — recovery is seamless.

### Fixed — Agent routing robustness (MCP prompt grouping)

Connected MCP servers are now grouped by role in the system prompt. When the host platform's server (any server that opts into progressive disclosure via `_meta.hot`) is connected alongside third-party MCP servers, the system prompt renders the native server first under **"# Native Platform (primary toolset)"** and third-party servers under **"# Additional Connected Servers (supplementary)"**. This corrects an asymmetry where progressive disclosure made native tools appear as terse summaries while third-party servers dumped full schemas, biasing agents toward name-association routing to third-party tools. The discriminator is general (no server named); framing activates only when both groups are present, so single-server output is byte-identical. Test: `mcpNativePrimacy.test.ts`.

### Fixed — Agent routing robustness (persona)

Added two general rules to the AI-Hydro persona: (1) **discover-before-commit** — do not infer a server's capabilities from its name; verify via `aihydro_describe_capability` or `list_available_tools` first; (2) **scope-matching** — prefer the most direct tool; do not launch a long-running multi-stage pipeline unless the request requires it. Also added a structural stop rule: if several different tools fail with the same structural error (same unexpected-keyword / connection / auth message), the cause is the server or its config — stop after two failures and report the blocker rather than silently switching servers.

### Fixed — MCP tool calls lost due to context-variable injection

All aihydro-tools MCP calls were failing with `ValidationError: Unexpected keyword argument _chat_id` because the VS Code extension injects `_chat_id` / `_workspace` into every tool call and the previous monkeypatch on `mcp._call_tool_mcp` was dead code (FastMCP 3.x binds the original handler at init). Replaced with `_ContextInjectionMiddleware` via `mcp.add_middleware()` — the correct extension point. The middleware strips injected keys before Pydantic validation and stores them in `contextvars.ContextVar` for tool access.

### Fixed — Multi-line tool arguments ("invalid JSON argument. Retrying…")

Weaker models emit multi-line values (e.g. `run_python`'s `code`) with raw unescaped newlines inside JSON strings, which strict parsing rejects. The argument-repair layer now runs `escapeControlCharsInStrings()` as a final fallback — a state-machine that escapes control characters only inside string literals. Guarded no-op on already-valid JSON. New `json_control_char_escape` repair kind and tests.

### Fixed — "Let me answer in my own words…" inline text field

Previously only fired a `focusChatInput` event at the distant bottom chat box, which was unreliable while a question was pending. Now reveals an inline autofocused textarea right inside the options (Enter to send, Shift+Enter for newline, Esc/Cancel to dismiss) — mirroring Claude Code's "Other" affordance so a custom answer is always typeable regardless of the main input's state.

### Fixed — map_fly_to camera jumping instead of flying

deck.gl's controlled `viewState` requires both `transitionDuration` **and** `transitionInterpolator`; adding only `transitionDuration` causes an instant jump. Fixed by adding `FlyToInterpolator({ speed: 1.2 })` from `@deck.gl/core`.

---

## [0.2.8] — 2026-06-01 (internal, not published)

### Fixed — Saved-page local assets broken (missing `<base href>` in srcdoc)

HTML files loaded via srcdoc had no base URL, so every relative `./…_files/…`
reference (CSS, images, JS) resolved to the webview build origin and 404ed — producing
an unstyled text skeleton with broken-image placeholders. A `<base href>` is now injected
as the **first child of `<head>`** before all bridge/diagnostic scripts, pointing at the
artifact's parent directory WebView URI. The injection is skipped when the HTML already
contains a `<base>` tag (author intent is preserved). Folium/Plotly previews are
unaffected — they use absolute CDN URLs or inline data URIs.

### Added — Saved live-app snapshot detection banner *(dropped in the reconciliation; main's static-document notice and `applyArtifactBaseHref` replace it, as they do the `<base href>` injection above)*

When a `<!-- saved from url=… -->` marker + a known live-app host
(`google.com/maps`, `maps.googleapis.com`) is detected in srcdoc content, a dismissible
warning banner appears above the iframe: *"This looks like a saved copy of a live web
page — the interactive map needs the original site and can't render offline."* An
**Open in browser** button routes through the host to open the original file in the
system browser. The iframe still renders beneath the banner (local assets partially show
after the base-href fix above).

### Fixed — Edit-mode pending-edits badge persisted across module navigation

`hasPendingTextEdits` and `pendingChangeCount` were not cleared when switching modules
in the HTML Preview panel. Navigating away while an edit was pending left the badge
showing stale unsaved-changes state on the new module.

### Fixed — Kernel profile change had no success/error feedback

The toolbar profile dropdown changed the kernel silently. The extension now listens for
the host response and displays a brief notice bar: green "Profile changed" on success,
red error message (with dropdown revert) on failure.

### Added — Send Batch "Sent" confirmation flash

The **Send N changes to agent** button in Edit Context Ribbon now flashes green with a
"Sent ✓" label for 1.6 s after dispatch, giving clear confirmation that the batch was
queued.

### Added — Diagnostic strip overflow indicator

The diagnostic strip was silently capping at 6 errors. It now appends
`+N more…` (clickable to open the full diagnostics panel) when the error count
exceeds the visible cap.

### Added — Mark Complete spinner during auto-advance

The **Mark complete** button in `CourseHeader` now shows a spinning "Saving…" state
during the 350 ms auto-advance delay, preventing double-clicks and providing clear
in-progress feedback.

### Improved — ARIA labels on all icon-only buttons

Every icon-only button and status chip in the HTML Preview panel now carries an
`aria-label` and `title`:
`HtmlPreviewToolbar` (rescan, zoom, export, run/run-all/restart/stop, edit, profile
select), `EditContextRibbon` (format tools, exit), `CourseHeader` (kebab menu),
`CollapseToggleButton`, `KernelStatusChip` (`role="status"` + `aria-label`).

### Improved — Removed redundant `activeBuffer` React state

`activeBuffer` state was duplicating `activeBufferRef` and forcing an extra render on
every cross-fade swap. Pointer-events on the two double-buffer iframes are now derived
directly from `opacityA`/`opacityB` (whichever is at opacity 1 receives
`pointer-events: auto`); `activeBufferRef` is retained for stale-closure-safe routing.

---

## [0.2.6] — 2026-07-09

### Fixed — Security findings from the extension audit

Nine findings from a focused security + product audit of the extension
(`audits/extension-audit-2026-07-09.md`, ecosystem root) were closed:

- **Dependency vulnerabilities**: `npm audit fix` (79 → 27 vulns); removed
  two OpenTelemetry packages (`exporter-prometheus`, `sdk-node`) that were
  the last remaining high-severity issues after confirming they were
  imported nowhere in the codebase. Production dependency tree is now at
  22 vulnerabilities, all moderate, zero high/critical. CI now hard-gates
  on `npm audit --omit=dev --audit-level=high`.
- **Marketplace download integrity**: module/course installs now validate
  `downloadUrl`/`manifestUrl` against an allowlist of the configured
  marketplace origins before fetching, instead of trusting any URL the
  remote index returns.
- **HTML preview iframe**: narrowed the Content-Security-Policy
  `connect-src` from an unrestricted `https:` to the specific CDN/tile
  origins already trusted for scripts and tiles, closing an exfiltration
  channel for data rendered into preview artifacts.
- **Artifact kernel**: the Python subprocess backing HTML Preview cells no
  longer inherits the full host environment — secret-shaped variables
  (API keys, tokens, cloud credentials) are scrubbed before spawn, matching
  the hardening already applied on the Python `run_python` MCP tool.
- **GEE tile proxy**: now allowlists the tile-template host to
  `earthengine.googleapis.com` and reflects the CORS origin only for
  `vscode-webview://*` callers instead of a wildcard `*`.
- **Local command IPC**: the file-based command channel used by MCP tools
  to drive the Map and HTML Preview panels now validates every command
  against a schema before dispatch.
- **Privacy documentation**: added `PRIVACY.md` describing exactly what
  telemetry is collected by default (PostHog, opt-out via Settings), what's
  opt-in only (OpenTelemetry), and what isn't telemetry at all (Firebase is
  the auth backend). Removed the unused `@sentry/browser` dependency.
- **Accessibility**: re-enabled Biome's `a11y` rule set for AI-Hydro-authored
  components (map, HTML preview, connectors, skills panels) — found zero
  violations.
- Removed a stray, broken demo script at the repo root that was silently
  breaking Python test collection.

See `audits/STATUS.md` (ecosystem root) for the full finding-by-finding
evidence trail.

---

## [0.2.5] — 2026-05-30

### Fixed — Ghost file-ID session entries

Eliminated the last source of duplicate / stale entries in `preview_list_modules`.
Events fired before `manifest.loaded` (e.g. cell-status updates on module open) were
written to disk under the VS Code internal file ID (`file_ef26b9af…`). Once
`manifest.loaded` fired, a second correctly-named file was also written, leaving
both on disk. Three-layer permanent fix:

1. **Retroactive cleanup** — when `manifest.loaded` establishes the `fileId → moduleId`
   mapping, any file-ID disk entry written earlier is immediately deleted.
2. **Removal-time cleanup** — `removeHtmlPreview(id)` now resolves VS Code file IDs to
   manifest module IDs via a pluggable `registerModuleIdResolver()` callback (registered
   by `VscodeHtmlPreviewProvider.initialize()`) and clears both the module-ID session and
   any leftover file-ID disk files when a tab is closed.
3. **`cleanupDiskFiles(id)`** extracted from `clearModule()` for reuse in both paths.

---

## [0.2.4] — 2026-05-30

### Fixed — Manim namespace pollution (root cause of "produced no MP4")

`from manim import *` injects 6 framework `Scene` subclasses (`MovingCameraScene`,
`ThreeDScene`, `VectorScene`, `ZoomedScene`, …) into the cell namespace. The renderer
was iterating every `Scene` subclass and calling `.render()` on `MovingCameraScene`
first — it has no `construct()`, emits no frames, and the render finished with an empty
media directory before the user's scene was ever attempted. Fixed by filtering on
`obj.__module__ == namespace["__name__"]` — only classes *defined in the executed cell*
are rendered. Also:

- Each Scene now renders into its own fresh `tempfile.TemporaryDirectory()` to avoid
  cross-scene glob collisions.
- Final MP4 is chosen by preferring candidates outside `partial_movie_files/` so the
  assembled movie, not an intermediate chunk, is returned.

### Fixed — Session-file accumulation (permanent)

`~/.aihydro/preview_session/` and `~/.aihydro/preview_events/` are ephemeral live-state
directories but were never cleaned, causing unlimited growth and stale cross-session
entries. Fixed:

- `PreviewSessionService` now purges both directories in its constructor — every VS Code
  launch starts with a clean slate.
- `clearAll()` added (called by "Clear all previews") wipes both in-memory and on-disk
  state instantly.
- `clearModule()` refactored to call the shared `cleanupDiskFiles()` helper.

---

## [0.2.3] — 2026-05-30

### Fixed — `preview_list_modules` returning VS Code file IDs

`preview_list_modules()` was listing entries like `file_0155f6f2094bdd2f` instead of
`terrain-to-wetness-twi`. Root cause: the webview reports `item.id` (the VS Code
artifact registry ID) as `moduleId` for every event. `PreviewSessionService` was writing
session files under that opaque ID. Fixed with a `fileIdToModuleId: Map<string, string>`
in `VscodeHtmlPreviewProvider`. The first `manifest.loaded` event carries the manifest's
canonical `id`; subsequent events for the same panel are resolved through the map before
`appendEvent` is called.

### Fixed — Manim `FileNotFoundError: movie_file_path`

`scene.renderer.file_writer.movie_file_path` is unreliable across Manim CE versions and
can point to a path that differs from where the file actually landed. Fixed by globbing
the temp dir for `*.mp4` after render and falling back to `movie_file_path` only when
glob finds nothing.

---

## [0.2.2] — 2026-05-30

### Added — Unified Learners' Hub (HTML Preview Phases 1–4)

A comprehensive upgrade to the HTML Preview panel turning it into a polished
"learners' hub": tighter first-run UX, a reusable interactivity block layer,
Manim video cells, 3D/manipulable simulations, deterministic module validation,
and a live agent↔preview session bridge.

#### Phase 1 — Foundations

- **Quiz → course-progress wiring** — `.aihydro-quiz` radio blocks now post
  `aihydro-quiz-complete` on pass; the host wires this to `courseProgress.markComplete()`.
  `aihydro.quiz()` is a back-compat alias that normalises legacy `aihydro-question` markup.
  Completion % now surfaces in `CourseNavigator` and `CourseHeader`.
- **Kernel pre-warm** — kernel session starts and pre-imports numpy/matplotlib as soon as
  a module opens, so the first cell executes without a cold-start delay. Per-cell status
  cycles through `queued → warming → running → done/error` (animated stripe + status pill).
- **Control-state persistence** — `bindParam` values are persisted to
  `~/.aihydro/module_state/<key>.json`. Module reloads restore saved state. Toolbar kebab
  menu adds **Reset controls to defaults** and **Copy control state**.
- **`AI-Hydro: Validate Module` command** — `validateModule.ts` encodes the
  `interactive-module-builder` 50-item checklist as code: manifest, cell IDs/languages,
  Python cell anti-patterns, CDN version pinning, sim/scene3d canvas wiring, Manim Scene
  subclass presence. Advisory findings listed by error code; integrated into the skill's
  pre-publication step.

#### Phase 2 — Interactivity primitives

All primitives injected into `window.aihydro` via the cell bridge; pure DOM, no kernel
dependency, `prefers-reduced-motion` aware:

- **`aihydro.timeline()`** — play/pause/step/scrub control over N animation frames;
  drives `bindParam` slots or custom `onTick` callbacks.
- **`aihydro.compare(selector)`** — before/after wipe slider over an `.aihydro-compare`
  block (first child = before, second = after).
- **`aihydro.sim({ canvas, step, params })`** — `requestAnimationFrame` loop over a
  `<canvas data-aihydro-sim>` for real-time hydrology simulations (e.g. rain → hydrograph).
- **`aihydro.plot({ mount, data, layout })`** — branded Plotly wrapper; lazy-loads
  Plotly from the CSP-whitelisted CDN and applies the AI-Hydro dark palette.

#### Phase 3 — Manim video cells

- `data-aihydro-render="video"` (or `data-language="manim"`) on a `.aihydro-cell` marks it
  as a video cell.
- Kernel renders each user-defined `Scene` to a low-quality MP4, returns it as
  `video/mp4` base64 output. Bridge plays it inline in `<video controls>`.
- Graceful degradation when Manim/ffmpeg absent — rest of module still works.
- `media-src` directive added to CSP (`buildPreviewCsp.ts`).

#### Phase 4 — 3D / manipulable simulations

- **`aihydro.scene3d({ canvas, dem, setup, onFrame })`** — three.js helper for terrain
  flythroughs, 3D DEM/TWI surfaces, watershed views. Lazy-loads three.js **r128** (pinned
  UMD release) from the CSP-whitelisted jsdelivr CDN. `setup(ctx)` receives a branded
  `{ THREE, scene, camera, renderer, controls, canvas, dem }` context; `onFrame(ctx)` runs
  per animation frame. Reduced-motion renders a single static frame.

#### Skill + exemplars

- `interactive-module-builder` skill bumped to v0.3.0: added INTERACTIVITY PRIMITIVES
  section (decision matrix, exact API contracts, anti-patterns), MANIM VIDEO CELLS
  section, pre-publish checklist lines for all new primitives.
- Recipe cookbook added (`assets/recipes/`): one verified, pinned snippet per primitive.
- Three gold-standard exemplar modules published:
  - **master-recession-curve** — timeline + sim + bindParam
  - **flow-duration-curve** — Plotly + compare + bindParam
  - **terrain-to-wetness-twi** — scene3d + compare + Manim video

---

## [0.2.0] — 2026-05-25

A focused release on the HTML Preview panel: full course-mode (multi-module
guided learning paths), production-grade visual edit mode, and the DeepSeek
V4 model family in the API picker.

### Added — Course mode (HTML Preview)

End-to-end teaching-and-learning support for HTML modules grouped under a
`course.json` manifest. The student sees a curriculum + progress bar; the
agent (via `aihydro-tools` 1.7.0) sees the same state and can navigate,
gate, or unlock modules on the student's behalf.

- **`CourseHeader`** — strip above the toolbar showing course title, authors,
  module-N-of-M, ✓ / 🔒 status, completion %, prev/next navigation, "Mark
  complete & continue", and a kebab menu with two-step Reset Progress.
- **`CourseNavigator`** — sidebar accordion replacing the Files panel when
  a course is open. Numbered module list, cyan stripe on current, green ✓
  on completed, locked rows greyed with prereq tooltip, mini progress bar.
- **`useCourse` + `useCourseProgress`** — webview hooks fetching the
  course manifest (via host walk-up from any module's path) and per-course
  progress (round-tripped through the extension host, persisted to
  `~/.aihydro/course_progress/<id>.json`).
- **Agent ↔ Preview bridge:**
  - Webview writes `~/.aihydro/active_course.json` whenever a course is
    in view, so the agent's `course_get_state` MCP tool knows which course
    without the user pasting paths.
  - Extension host watches `~/.aihydro/course_nav_intent.json` (written by
    the agent's `course_navigate` MCP tool); fresh intents trigger a tab
    switch through the same prerequisite gate the Next button uses.
- **`examples/courses/intro-to-hydrology/`** — three-module reference
  course (Reading a hydrograph → Exploring CONUS streamflow → DEM to TWI)
  demonstrating prerequisites, estimated minutes, and abstracts.

### Added — Production-grade visual edit mode

- **Real-change detection** — `input` event + `MutationObserver` on
  `[data-aihydro-editable="prose"]` elements (replaces the false-positive
  "Save activates on every toolbar click" behaviour of the prior build).
- **Undo / redo** — keyboard (`⌘Z` / `⌘⇧Z` / `Ctrl+Y`) + toolbar buttons
  tied to `document.queryCommandEnabled('undo'|'redo')` for accurate
  enabled/disabled state.
- **Save button** — only activates when there are pending text edits AND
  no save is in flight; shows "Saving…" mid-flight.
- **Edit-context ribbon** — replaces the per-comment modal dialog with a
  persistent toolbar (B / I / U / H1-3 / list / link / Undo / Redo / Save).

### Fixed — Prev / Next navigation

- **`loadWorkspaceFile`** — previously created a new tab but never
  activated it, so Next ▶ appeared to do nothing. Now fetches updated
  items, finds the target by path, and explicitly activates it.
- **Tolerant path matching** — `pathsEqual()` normalises slashes, trims
  trailing separators, and is case-insensitive (macOS HFS+ / NTFS) so a
  freshly-resolved navigation target matches its already-open tab even
  when the path string isn't byte-identical. Fast path skips the
  `previewHtml` round-trip entirely when the tab is already open.

### Added — DeepSeek V4 model family

- **`deepseek-v4-flash`** (new default) — 1M context, 384K max output,
  $0.28/M output, $0.0028/M cache reads.
- **`deepseek-v4-pro`** — premium V4 with thinking mode for complex
  reasoning; same 1M context.
- **`deepseek-chat` / `deepseek-reasoner`** retained as deprecated aliases
  with accurate v4-flash pricing surfaced in the picker.
- Provider code unchanged — the legacy R1-format conversion still
  triggers for the `deepseek-reasoner` alias.

### Companion releases

- **`aihydro-tools` 1.7.0** on PyPI — five new `course_*` MCP tools
  (`get_state`, `get_curriculum`, `set_progress`, `navigate`, `scaffold`).
- **`AI-Hydro/Skills`** — new `course-authoring` skill broadcast via the
  GitHub Pages marketplace; pairs with `course_scaffold` per the
  established skill+tool pattern.

### System prompt

- `aihydro-tools` 1.7.0 ships a new COURSE MODE section directing the
  agent to treat itself as a teaching assistant when a course is active
  and require explicit user agreement before mutating progress.

---

## [0.1.8] — 2026-05-09

### Map — Multi-format file loading, drag-and-drop, symbology editor

#### Format adapters
- **GeoJSON / TopoJSON** — client-side parsing; TopoJSON converted via `topojson-client`
- **KML / KMZ** — converted via `@tmcw/togeojson`; KMZ ZIP extracted via `jszip`
- **GPX** — converted via `@tmcw/togeojson`
- **Shapefile (.zip)** — zipped `.shp + .dbf + .shx + .prj` bundle via `shpjs`
- **GeoTIFF** — read via `geotiff.js`; rendered with viridis ramp to base64 PNG; rejects non-WGS84 with helpful error
- **CSV** — auto-detects `lon`/`lat`/`longitude`/`latitude`/`x`/`y` columns; handles quoted fields

#### Drag-and-drop
- Drop any supported file directly onto the map — blue dashed drop zone appears while dragging
- `dragDepthRef` counter prevents false `dragLeave` events from child elements
- Result toast (bottom-centre) reports `n loaded, n skipped` with error details

#### Layer panel additions
- **`+ Add Layer…` button** — opens native file picker filtered to supported extensions
- **Empty state** — when no layers are present, a `🗺️` placeholder lists supported formats
- **Source badges** — 📁 workspace file, 🐍 Python tool output, 📥 user-loaded file, 📤 manually pushed
- **Layer name disambiguation** — `buildDisplayNames()` appends parent folder when two layers share the same basename (e.g. two `watershed.geojson` files)

#### Symbology editor
- Per-layer inline editor (click swatch or 🎨 icon to open):
  - **Vector**: fill colour + opacity, stroke colour + width
  - **Raster**: colormap selector (8 options: viridis, plasma, inferno, magma, cividis, Greens, YlOrRd, RdBu) + opacity
- Changes applied immediately via `MapServiceClient.addMapLayer`

#### Dependencies added
- `shpjs ^6.2.0`, `@tmcw/togeojson ^7.1.2`, `geotiff ^3.0.5`, `jszip`, `topojson-client`, `@types/geojson`, `@deck.gl/widgets ~9.2.0`

#### Dependencies removed
- `mapbox-gl`, `react-map-gl`, `kepler.gl` (were unused)

---

## [0.1.7] — 2026-05-08

### Map — Panel redesign, status bar, basemap overhaul, persistence

#### Resize fix
- **ResizeObserver** on the map container div replaces `window.addEventListener("resize")` — map now resizes correctly when VS Code panels are resized or split, not just on window resize

#### Layer panel
- Panel is always visible — collapsed state shows a `📑 +` icon button so layers can always be added even after clearing all layers
- Drag-resize handle on left edge (220–480 px range)
- Collapsible details section for per-layer metadata
- Panel state (dock, width, expanded) persisted to `localStorage`

#### Map status bar
- Scale bar using Mercator ground-resolution formula: `156543 × cos(lat) / 2^zoom` m/px
- Coordinate readout from `onHover` (`45.4981°N, 69.6018°W` format)
- Styled with VS Code CSS variables for theme consistency

#### Basemap overhaul (13 free basemaps, no token needed)
- **Hydrology-focused** (top of list): USGS Imagery, USGS Topo, USGS Shaded Relief, Esri Hillshade, Esri Ocean
- **General purpose**: Carto Voyager, Carto Dark, Carto Light, Stadia Terrain, Esri World Topo, Esri Satellite, Humanitarian (HOT)
- **OSM direct** — demoted to last slot with ⚠️ warning (volunteer servers; disallows embedded app traffic)
- Removed Mapbox dependency entirely

#### Workspace persistence
- `mapWorkspace.ts` — `localStorage` key `aihydro.map.workspace.v1` saves: active basemap, view state (center + zoom), visible layer IDs, panel layout

---

## [0.1.6] — 2026-05-05

### Map — Python ↔ VS Code layer bridge

- **`MapEventWatcher`** — TypeScript class polls `~/.aihydro/map_events/` every 600 ms and forwards layer events to the map panel via `controller.addMapLayer()`. Starts on extension activation; stops on dispose
- **`delineate_watershed` auto-push** — watershed boundary polygon and gauge station point pushed automatically after every successful delineation; map panel opens side-by-side if closed
- **`show_on_map` MCP tool** — explicit tool for pushing any GeoJSON to the map. Accepts style presets (`watershed`, `flowlines`, `gauge`, `default`) and per-key overrides (`fill_color`, `stroke_color`, `fill_opacity`)
- **`compute_twi` auto-push** — pushes `viridis_r` raster tile as layer `twi_<session_id>` after TWI computation
- **`create_cn_grid` auto-push** — pushes `YlOrRd` tile as layer `cn_<session_id>` after CN grid generation
- **`BitmapLayer`** — raster layers routed through deck.gl `BitmapLayer`; vector layers through `GeoJsonLayer`
- **`plot_raster_tile()`** in `analysis/plots.py` — renders numpy array as decoration-free PNG with NaN-transparent cells; percentile clipping (P2–P98) prevents outlier wash-out
- **`_bounds_to_wgs84()`** — reprojects raster bounds from any CRS to EPSG:4326 via pyproj; falls back silently if pyproj is unavailable

---

## [0.1.5] — 2026-04-18

### Added
- **Three-tier citation system** — every tool call automatically accumulates BibTeX citations.
  `sync_research_context` writes `citations.bib`; `export_session` embeds citations in every format.
- **LLM interpretation layer** — `research.md` gains a science-prose section written by the model via `sync_research_context` (two-phase: Phase 1 returns raw data; Phase 2 accepts prose).
- **PNG diagnostic outputs** — watershed map, daily hydrograph, and log-scale FDC saved to workspace automatically.
- **`analysis/plots.py`** — headless matplotlib plots via Agg backend.
- **Lean session JSON** — watershed GeoJSON stored separately at `~/.aihydro/sessions/<gauge_id>.geojson` (was embedded inline, 200–800 KB per gauge).

### Fixed
- `.aihydrorules/research.md` path corrected (was `.clinerules/research.md`)
- Shadow `ai_hydro/session.py` deleted — was silently writing to wrong path
- `fetch_streamflow_data` positional-arg error corrected to use `start_date=`/`end_date=` kwargs

---

## [0.1.4] — 2026-04-15

### Added
- **Python env context in `start_session`** — response includes `mcp_python`, `mcp_pip`, `available_packages`
- **`list_available_tools` tool** — runtime tool registry with schemas; includes plugin tools
- **`get_library_reference` tool** — reference cards for 8 core hydrological libraries
- **`aihydro.knowledge` entry point** — community plugins can contribute additional library cards

---

## [0.1.3] — 2026-04-11

### Fixed
- **Security**: Path traversal in `ProjectSession` — `project_name` validated against `^[a-zA-Z0-9_-]{1,64}$`
- **Critical**: `fetch_streamflow_data` broken on pandas 3.0 — replaced `hydrofunctions` with `dataretrieval` (official USGS Python client)
- Geomorphic outlet elevation NaN silently coerced to 0.0 — fixed with nearest-pixel fallback
- `research.md` / `tools.md` written to `.clinerules/` instead of `.aihydrorules/` — agent context was not being injected

---

## [0.1.2] — 2026-04-10

### Added
- **v1.2 Python backend** (aihydro-tools v1.2.0) integrated:
  - `ProjectSession`: project-scoped research state spanning multiple gauges/topics
  - `ResearcherProfile`: persistent researcher persona built from interactions
  - 10 new MCP tools → 26 total
  - Folder-based literature indexing (`index_literature`, `search_literature`)
  - Cross-session experiment search (`search_experiments`)
  - Project experiment journal (`add_journal_entry`)
  - Researcher profile tools (`get/update_researcher_profile`,
    `log_researcher_observation`)
- **Memory hierarchy** fully documented in agent instructions:
  `ResearcherProfile → ProjectSession → HydroSession → research.md`
- Agent now calls `get_researcher_profile()` at conversation start to recall
  who the researcher is and tailor responses accordingly.

### Changed
- `python/ai_hydro/mcp/app.py`: agent instructions rewritten with memory
  hierarchy, project workflow, and literature workflow sections.
- `python/ai_hydro/session/__init__.py`: exports `ProjectSession`,
  `ResearcherProfile` alongside `HydroSession`.
- `python/ai_hydro/session/store.py`: `write_research_context()` now appends
  researcher profile block to `.clinerules/research.md`.

---

## [0.1.1] — 2026-04-09

### Changed
- Bumped version 0.1.0 → 0.1.1 for VSIX distribution.

### Python backend (aihydro-tools v1.1.0)
- RAG system removed; `query_hydro_concepts` tool removed.
- Hardcoded "17 tools" references replaced with generic language throughout.
- RAG files archived to `github.com/AI-Hydro/aihydro-rag`.

---

## [0.1.0] — 2026-03-31

### Added
- Initial public release of AI-Hydro VS Code extension.
- Full TypeScript rebranding from Cline → AI-Hydro:
  - Types: `ClineMessage` → `AiHydroMessage`, `ClineAsk` → `AiHydroAsk`, etc.
  - Config files: `.clinerules` / `.aihydroignore` / `.aihydrorules`
  - VS Code config keys: `cline.*` → `aihydro.*`
  - 25 source files renamed, 8 webview files renamed
- Auto-registration of `ai-hydro` MCP server on extension activation
  (`src/core/mcp/ensureDefaultMcpServer.ts`): detects `aihydro-mcp` on PATH
  and writes server config automatically.
- MCP settings file: `aihydro_mcp_settings.json`
  (at `~/Library/Application Support/Code/User/globalStorage/aihydro.ai-hydro/`)
- Custom agent system prompt for hydrological research workflows.
- Python backend: aihydro-tools v1.1.0 (16 MCP tools via `aihydro-mcp`).
- Latest AI model support added to `src/shared/api.ts`:
  Claude 4.6 (Opus/Sonnet), GPT-5.4, Gemini 3.1, and others.
- Documentation: `PLUGIN_GUIDE.md`, `docs/tools-reference.md`,
  `docs/installation.md`, `docs/architecture.md`.
- Community contribution guide: `python/CONTRIBUTING.md`.

### Notes
- Proto/generated code preserved from upstream Cline (untouched):
  `src/shared/proto/cline/`, `src/generated/`, `proto/`
- Proto-conversion layer bridges `AiHydroMessage` (app) ↔ `ClineMessage` (proto)

---

[Unreleased]: https://github.com/AI-Hydro/AI-Hydro/compare/v0.1.8...HEAD
[0.1.8]: https://github.com/AI-Hydro/AI-Hydro/compare/v0.1.7...v0.1.8
[0.1.7]: https://github.com/AI-Hydro/AI-Hydro/compare/v0.1.6...v0.1.7
[0.1.6]: https://github.com/AI-Hydro/AI-Hydro/compare/v0.1.5...v0.1.6
[0.1.5]: https://github.com/AI-Hydro/AI-Hydro/compare/v0.1.4...v0.1.5
[0.1.4]: https://github.com/AI-Hydro/AI-Hydro/compare/v0.1.3...v0.1.4
[0.1.3]: https://github.com/AI-Hydro/AI-Hydro/compare/v0.1.2...v0.1.3
[0.1.2]: https://github.com/AI-Hydro/AI-Hydro/compare/v0.1.1...v0.1.2
[0.1.1]: https://github.com/AI-Hydro/AI-Hydro/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/AI-Hydro/AI-Hydro/releases/tag/v0.1.0
