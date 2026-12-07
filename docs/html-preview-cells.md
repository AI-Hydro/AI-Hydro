# AI-Hydro Studio executable cells (`.aihydro-cell`)

Official contract for runnable Python/JavaScript cells inside HTML artifacts.

!!! note "Cells run only in trusted, allowed documents"
    Python cells run only when the document is a trusted source **and** you have allowed execution for it. Any other HTML is a static document with no kernel bridge. See the [Studio trust model](studio-trust-model.md).

## DOM markup

```html
<div
  class="aihydro-cell"
  data-aihydro-cell-id="cell-001"
  data-language="python"
  data-execution="kernel"
>
  <pre class="aihydro-source">import math
print(math.sqrt(2))</pre>
  <div class="aihydro-output" aria-live="polite"></div>
</div>
```

The bridge also adds a small polite live region (`role="status"`) beside each cell's output and announces run
start, finish and failure there. Add `data-aihydro-alt="..."` to a cell to set the alt text of its figures; otherwise
they read "Figure from cell <id>".

- `data-language`: `python` | `javascript`
- `data-execution`: `kernel` (Python via extension) | `inline` (future)
- Optional `data-timeout-seconds` per cell

## JSON metadata (optional)

```html
<script type="application/vnd.aihydro.cell+json">
{"id":"cell-001","language":"python","execution":"kernel","timeoutSeconds":60,"dependsOn":[]}
</script>
```

`dependsOn` is reserved for future graph execution (not implemented yet).

## Panel toolbar

Users run cells from AI-Hydro Studio: **Run Cell**, **Run All**, **Restart & Run All**, **Stop**, **Clear**.

## Quiz checkpoints (`.aihydro-quiz`)

`.aihydro-quiz` is the **canonical** quiz block. Each `.aihydro-quiz-question` carries a
`data-answer` (the correct option index); a `.aihydro-quiz-submit` button scores all questions
on click. When every question is correct, the bridge posts `artifact/quizComplete` with
`passed: true` to the host, which marks the current course module complete in `CourseNavigator`.

```html
<div class="aihydro-quiz">
  <div class="aihydro-quiz-question" data-answer="1">
    <p class="q-text">Which filter parameter controls baseflow smoothness?</p>
    <label class="aihydro-quiz-option"><input type="radio" name="q1" value="0"> Time step</label>
    <label class="aihydro-quiz-option"><input type="radio" name="q1" value="1"> Alpha (α)</label>
    <div class="aihydro-quiz-feedback" data-fb="0">Not quite — that's the sampling interval.</div>
  </div>
  <button class="aihydro-quiz-submit" type="button">Check answers</button>
  <span id="quizScore"></span>
</div>
```

> **Deprecated:** the older single-question `.aihydro-question` / `data-aihydro-answer` markup
> (wired by `aihydro.quiz()`) still works and also reports completion, but prefer `.aihydro-quiz`
> for new modules.

## Cell run status

Each `.aihydro-cell` reflects its run state via a `data-aihydro-cell-status`
attribute (`warming` | `running` | `done` | `error`), shown as a colored stripe
plus a status pill in the cell header. The first run of a session shows
**Warming** while the kernel spawns and imports numpy/matplotlib; later runs show
**Running**. The status animation respects `prefers-reduced-motion`.

To keep that first run fast, the kernel pre-imports numpy and matplotlib in the
background (`warm` op) as soon as a session is established — authors don't need to
do anything.

## Ask AI-Hydro about a cell

In a document that may run code, each Python cell gets an **Ask AI-Hydro** button in its header, and **Explain this error** appears while its last run has failed. Both post the cell id only (`artifact/askCell`, `artifact/explainCell`); authors do not write them. Give each cell a stable `data-aihydro-cell-id`, because it is the only thing the agent is told. Implemented, not yet evaluated.

## Video-render cells (Manim)

A cell that renders a cinematic animation instead of a figure is marked with
`data-aihydro-render="video"` (or `data-language="manim"`). Author it like a
normal Python cell whose body defines one or more Manim `Scene` subclasses:

```html
<div class="aihydro-cell" data-aihydro-cell-id="anim-1"
     data-language="python" data-aihydro-render="video">
  <button class="aihydro-run" type="button">Run</button>
  <pre class="aihydro-source">from manim import *

class Hydrograph(Scene):
    def construct(self):
        axes = Axes()
        self.play(Create(axes))</pre>
  <div class="aihydro-output" aria-live="polite"></div>
</div>
```

On run, the kernel renders each `Scene` to a low-quality MP4 and returns it as a
`video/mp4` output; the bridge plays it inline in a `<video controls>` element.
Rendering requires `manim` and `ffmpeg` in the kernel env (`.aihydro/venv`). When
`manim` is missing, a cell that starts with `from manim import *` (the usual
pattern above) fails at that line with `ModuleNotFoundError`, like any other
missing package, and **Explain this error** is offered. Only a cell whose own code
runs without importing manim succeeds and shows a "Manim is not installed" note
instead of a video. Renders can take several seconds — the cell shows a
**Rendering animation…** message while it works.

## Interactivity primitives (`window.aihydro`)

Pure-DOM author helpers (no kernel dependency); all respect `prefers-reduced-motion`.

- **`aihydro.timeline({ mount, steps, fps, autoplay, loop, onTick, cellId, param })`** —
  play / pause / step / scrub control over `steps` frames. `onTick(index, t)` fires per
  frame (`t` in `[0,1]`); optionally drives a `bindParam` slot via `cellId` + `param`.
  Returns `{ play, pause, toggle, seek, destroy }`.
- **`aihydro.compare(selector)`** — before/after wipe slider over an `.aihydro-compare`
  block with two children (first = before, second = after). Auto-wired on load for
  `.aihydro-compare`; call explicitly for a custom selector.
- **`aihydro.sim({ canvas, step, params, autoplay })`** — `requestAnimationFrame` loop over
  a `<canvas data-aihydro-sim>`. `step(ctx, elapsedSeconds, params)` renders each frame;
  `params` may be a value or a function (pull live `bindParam` values). Returns
  `{ play, stop, toggle }`.
- **`aihydro.plot({ mount, data, layout, config })`** — branded Plotly wrapper; lazy-loads
  the Plotly 2.35.2 build that ships inside the extension and applies the AI-Hydro dark palette.
- **`aihydro.scene3d({ canvas, dem, setup, onFrame, autoRotate, fallback })`** — three.js helper for 3D /
  manipulable scenes (terrain flythroughs, DEM/TWI surfaces, watershed views) over a
  `<canvas data-aihydro-scene3d>`. Lazy-loads the three.js r128 + OrbitControls builds that ship
  inside the extension and hands `setup(ctx)` a branded `{ THREE, scene, camera,
  renderer, controls, canvas, dem, pixelRatio }`. The canvas is drawn on demand (control changes,
  resize, `ctx.invalidate()`); `onFrame(ctx)` and `autoRotate` give continuous animation, which
  stops under reduced motion (dragging still redraws). `fallback` (selector or element; or
  `data-fallback`, `data-poster`, or a following `[data-aihydro-scene3d-fallback]` element) is shown
  when WebGL is unavailable and in untrusted documents. Returns a promise resolving to `ctx`
  (`null` if 3D could not start) with `invalidate()`, `stop()` (stops animation only) and
  `dispose()`. After a lost context or a repeated call the canvas element may be replaced by a
  clone: use `ctx.canvas`.
  The stage colour follows the theme only while `scene.background` is still the bridge's own object
  (a background set in `setup` is left alone); `keepBackground: true` opts out;
  `onThemeChange(ctx, kind)` is called on each change and a change redraws the canvas;
  `aihydro.theme.onChange` returns an unsubscribe function. Bind canvas listeners through `ctx.canvas`
  inside `setup`, because recovery replaces the canvas with a `cloneNode(false)` clone.

### Vendored chart libraries

`aihydro.plot` and `aihydro.scene3d` do not fetch from a CDN. The preview host holds Plotly
(`plotly.js-dist-min` 2.35.2) and three.js (`three` 0.128.0, plus its OrbitControls) as extension
assets, verifies each file's SHA-256 against `webview-ui/src/components/html_preview/vendorManifest.json`
(byte-identical to the CDN releases the helpers used before), and returns the source to the document,
which runs it as an inline script. A document can only name a fixed id (`plotly`, `three`,
`three-orbit`), never a URL, and a file that fails the digest check is not sent. This is why a
signed Learning Pack, whose CSP is `script-src 'unsafe-inline'` with `connect-src 'none'`, can still draw
these figures: the policy is unchanged, and no external origin is allowed. Outside the host (a standalone
file) the helpers fall back to the CDN. Updating a library means bumping the exact version in
`webview-ui/package.json` and the digest in the manifest together; `vendorLibraries.test.ts` fails if
they disagree. The vendored builds add about 5 MB to the unpacked webview build. `THIRD_PARTY_NOTICES` (extension root) is generated by `scripts/third-party/generate-third-party-notices.mjs` (`--check` verifies it): it lists, with full licence texts, the packages found by following plotly.js's require graph plus its `stackgl_modules` sub-bundle and their production dependencies (a conservative superset of what is in `plotly.min.js`), and the three.js licence. Its SHA-256 is pinned in `scripts/third-party/notices.lock.json`. Upstream's own `plotly.min.js.LICENSE.txt` ships verbatim next to the bundle. Packages that ship no licence file are listed with their package.json fields and need a human check. `vendorLibraries.test.ts` verifies the pin and that every package has its entry. npm packages compiled into the extension and webview bundles are listed separately, at build time, in `dist/THIRD_PARTY_LICENSES.txt` and `webview-ui/build/assets/THIRD_PARTY_LICENSES.txt` (see `scripts/third-party/README.md`).

## Control-state persistence

Any input bound with `aihydro.bindParam(...)` has its value persisted per module
so a learner who adjusts sliders, closes the panel, and reopens it lands on the
same configuration instead of the authored defaults. State is keyed by
`"<cellId>::<paramName>"` and stored on disk at
`~/.aihydro/module_state/<moduleKey>.json` (keyed by the module's file path).

The bridge requests saved state on load and pushes debounced changes back to the
host; no author action is required. The AI-Hydro Studio kebab menu exposes
**Reset controls to defaults** (clears persisted values and restores authored
defaults) and **Copy control state** (copies the current values as JSON to the
clipboard for sharing).

## Rendering saved web pages ("Save Page As → Complete")

When you open a file saved with *File → Save Page As → Web Page, Complete* (or the
equivalent in any browser), the panel injects a `<base href="…">` tag pointing at the
file's parent directory so that the sibling `_files/` folder (CSS, images, JS) resolves
correctly. No author action is required.

**Live web-app snapshots (e.g. Google My Maps, Mapbox editors) cannot render offline.**
The panel detects these files by looking for the `<!-- saved from url=… -->` marker
combined with known live-app hostnames. When detected, a dismissible banner appears
above the iframe:

> *This looks like a saved copy of a live web page (Google My Maps). The interactive
> map needs the original site and can't render offline.*

The **Open in browser** button inside the banner opens the file in the system default
browser. The iframe still renders beneath the banner — local static assets (if any)
will display after the base-href fix.

## Python environment

Create `.aihydro/venv` with the agent, then refresh environments in the toolbar. Each artifact gets its own persistent kernel session (variables do not leak across artifacts unless `aihydro.htmlPreview.shareKernelAcrossArtifacts` is enabled).

### Cell behaviour and the run record

- **Stop** sends an in-band interrupt that raises `KeyboardInterrupt` in the running cell; variables are kept. Code blocked in a native call (not pure Python or `time.sleep`) cannot be interrupted and falls back to the restart below. The panel says "Interrupted" only after the kernel confirms it. If the code does not stop within 5 s the kernel is restarted and the cell says "Kernel restarted: variables were cleared." A timeout follows the same path.
- **Run order**: Run clicks made while the kernel is busy queue in arrival order; Stop cancels the cells still waiting. A rerun of a cell that is itself still waiting (a slider) replaces its code and keeps its place.
- **`input()`** raises `EOFError` ("input() is not supported"); there is no keyboard. **Magics** (`%matplotlib inline`) and shell escapes (`!pip`) give a clear "not supported" message. `display(obj)` (also `from IPython.display import display, HTML, Markdown, Image`) shows PNG reprs and text; rich HTML is not rendered. Tracebacks hide the runner's internal frames, and figures from a failed cell are discarded.
- **Run record**: every run writes `.aihydro/runs/<id>.json` with the code text and its sha256, output digests, interpreter version and installed-package digest, labelled `practice-not-server-recorded`. The UI shows "Practice run: not server-recorded" under each output until server-recorded kernel sessions exist (ADR-008 invariant 4).
- **Removing a preview** archives its event history to `~/.aihydro/preview_archive/<moduleId>/` (newest 20 kept) instead of deleting it.

> **Run records contain your code.** `.aihydro/runs/*.json` now stores the full cell source (and output digests). Treat it like the notebook itself: do not commit it if the code or paths are sensitive. The repository `.gitignore` excludes `.aihydro/runs/`; add the same line to your own workspace `.gitignore`. A failure to write a record is logged and never fails the run.
