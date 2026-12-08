import { MODULE_MANIFEST_MARKER } from "./artifactIdentity"
import { bridgePaletteJson, buildThemeTokenCss } from "./themeSignal"

/**
 * Injected into HTML artifact srcdoc:
 *   - AIHYDRO_DESIGN_SYSTEM_FONTS: Google Fonts <link> tags — a real network
 *     request, so only injected for artifacts that actually use the design
 *     system (see usesAihydroDesignSystem below). Never injected for installed
 *     Learning Packs, which are signed, offline-capable artifacts; their CSP
 *     already blocks the request, but skipping it avoids the wasted attempt
 *     and CSP-violation console noise on every open (CSS ownership boundary,
 *     redesign brief §8.4).
 *   - AIHYDRO_PREVIEW_STYLE: the `.aihydro-*`-scoped rule block itself. Inert
 *     for any artifact that doesn't use those class names (no bare `body`/
 *     `h1`/`p`/`table` selectors — verified), so it stays unconditional; every
 *     font-family value already falls back to system fonts when the Google
 *     Fonts link above is skipped, so nothing visually breaks.
 *   - CELL_BRIDGE_SCRIPT:  cell execution bridge + window.aihydro helper API + manifest relay
 *
 * Brand tokens follow branding.md (Section 2 colours, Section 3 typography).
 * Modules using the documented class names get a consistent look without writing any CSS.
 */
export const AIHYDRO_DESIGN_SYSTEM_FONTS = `
<link rel="preconnect" href="https://fonts.googleapis.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Quicksand:wght@400;600;700&family=Poppins:wght@400;500;600&family=Nunito:wght@400;700&family=Comfortaa:wght@400;600&family=JetBrains+Mono&display=swap" rel="stylesheet">`

/**
 * Whether an artifact's own HTML actually uses the `.aihydro-*` design-system
 * class names (or embeds the module manifest, the authoritative "this is an
 * AI-Hydro module" signal — see artifactIdentity.ts's
 * hasEmbeddedModuleManifest). A generic Folium map, Plotly chart, or Quarto
 * page that never references these classes gets no benefit from the branded
 * fonts, so it shouldn't pay for the network request.
 */
export function usesAihydroDesignSystem(html: string): boolean {
	return html.includes("aihydro-module") || html.includes(MODULE_MANIFEST_MARKER)
}

export const AIHYDRO_PREVIEW_STYLE = `
<style id="aihydro-preview-style">
/* Theme tokens (--hy-*) follow the host: <html data-aihydro-theme> is set by the
   injected theme script (themeSignal.ts). All fallbacks are zero-specificity so a
   lesson's own tokens win. The legacy --aihydro-* names below are re-pointed at
   them, so the component classes follow the theme with no per-class overrides. */
${buildThemeTokenCss()}
:root {
  --aihydro-blue: var(--hy-link);
  --aihydro-cyan: var(--hy-accent);
  --aihydro-hero-cyan: var(--hy-accent);
  --aihydro-bright-cyan: var(--hy-accent);
  --aihydro-bg-deep: var(--hy-bg);
  --aihydro-bg-navy: var(--hy-surface);
  --aihydro-bg-mid: var(--hy-surface);
  --aihydro-text: var(--hy-fg);
  --aihydro-text-accent: var(--hy-fg);
  --aihydro-text-muted: var(--hy-fg-muted);
  --aihydro-border: var(--hy-border);
  --aihydro-border-strong: color-mix(in srgb, var(--hy-accent) 55%, transparent);
  --aihydro-tint: color-mix(in srgb, var(--hy-accent) 8%, transparent);
  --aihydro-tint-strong: color-mix(in srgb, var(--hy-accent) 14%, transparent);
  --aihydro-gradient-primary: linear-gradient(135deg, var(--hy-link) 0%, var(--hy-accent) 100%);
  --aihydro-gradient-hero: linear-gradient(135deg, var(--hy-link) 0%, var(--hy-accent) 100%);
  --aihydro-font-display: 'Quicksand', system-ui, sans-serif;
  --aihydro-font-heading: 'Poppins', 'Nunito', system-ui, sans-serif;
  --aihydro-font-body: 'Nunito', system-ui, sans-serif;
  --aihydro-font-ui: 'Comfortaa', 'Quicksand', system-ui, sans-serif;
  --aihydro-font-mono: 'JetBrains Mono', 'Fira Code', ui-monospace, monospace;
}

/* ---- Module shell -------------------------------------------------- */
/* Zero specificity (:where): a lesson that styles its own body keeps its look; one that
   does not follows the host theme. The preview no longer paints dark over a light host. */
:where(body.aihydro-module, .aihydro-module) {
  background: var(--aihydro-bg-deep);
  color: var(--aihydro-text-accent);
  font-family: var(--aihydro-font-body);
  font-size: 16px;
  line-height: 1.65;
  margin: 0;
  padding: 0;
  min-height: 100vh;
}
.aihydro-module .aihydro-content {
  max-width: 880px;
  margin: 0 auto;
  padding: 32px 24px 64px;
}
.aihydro-module h1, .aihydro-module h2, .aihydro-module h3 {
  font-family: var(--aihydro-font-heading);
  color: var(--aihydro-text);
  letter-spacing: 0.01em;
  line-height: 1.25;
}
.aihydro-module h1 { font-weight: 600; font-size: 32px; margin: 0 0 8px; }
.aihydro-module h2 { font-weight: 600; font-size: 24px; margin: 28px 0 12px; }
.aihydro-module h3 { font-weight: 500; font-size: 19px; margin: 20px 0 8px; }
.aihydro-module p { margin: 0 0 14px; }
.aihydro-module strong { color: var(--aihydro-text); }
.aihydro-module a { color: var(--aihydro-cyan); text-decoration: none; }
.aihydro-module a:hover { text-decoration: underline; }

/* ---- Module header ------------------------------------------------- */
.aihydro-module-header {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 20px 24px;
  background: var(--aihydro-tint);
  border-bottom: 1px solid var(--aihydro-border);
}
.aihydro-module-header .aihydro-brand-mark {
  font-family: var(--aihydro-font-display);
  font-weight: 700;
  font-size: 20px;
  letter-spacing: 0.04em;
  background: var(--aihydro-gradient-primary);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  white-space: nowrap;
}
.aihydro-module-header .aihydro-module-title {
  font-family: var(--aihydro-font-heading);
  font-weight: 600;
  font-size: 18px;
  color: var(--aihydro-text);
  margin: 0;
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}
.aihydro-module-header .aihydro-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  font-family: var(--aihydro-font-ui);
  font-size: 11px;
}
.aihydro-pill {
  display: inline-block;
  padding: 3px 10px;
  border-radius: 999px;
  border: 1px solid var(--aihydro-border);
  color: var(--aihydro-text-accent);
  background: var(--aihydro-tint);
  text-transform: uppercase;
  letter-spacing: 0.05em;
}
.aihydro-pill.is-primary {
  background: var(--aihydro-gradient-primary);
  color: var(--aihydro-bg-deep);
  border: none;
  font-weight: 600;
}

.aihydro-authors {
  font-family: var(--aihydro-font-ui);
  font-size: 12px;
  color: var(--aihydro-text-muted);
  margin: 4px 0 0;
}

/* ---- Steps --------------------------------------------------------- */
.aihydro-step {
  margin: 28px 0;
  padding: 20px 22px;
  background: var(--aihydro-bg-navy);
  border: 1px solid var(--aihydro-border);
  border-radius: 14px;
  position: relative;
}
.aihydro-step[data-aihydro-status="done"]   { border-color: var(--aihydro-border-strong); }
.aihydro-step[data-aihydro-status="active"] { box-shadow: 0 0 0 1px var(--aihydro-cyan), 0 10px 30px var(--aihydro-tint-strong); }
.aihydro-step > .aihydro-step-index {
  position: absolute; top: -14px; left: 18px;
  background: var(--aihydro-gradient-primary);
  color: var(--aihydro-bg-deep);
  font-family: var(--aihydro-font-ui); font-weight: 600;
  padding: 4px 12px; border-radius: 999px; font-size: 12px;
  letter-spacing: 0.04em;
}

/* ---- Callouts ------------------------------------------------------ */
.aihydro-callout {
  border-left: 3px solid var(--aihydro-cyan);
  background: var(--aihydro-tint);
  padding: 12px 14px;
  border-radius: 0 10px 10px 0;
  margin: 16px 0;
  font-size: 15px;
}
.aihydro-callout .aihydro-callout-title {
  font-family: var(--aihydro-font-heading);
  font-weight: 600;
  color: var(--aihydro-text);
  display: block;
  margin-bottom: 4px;
  font-size: 13px;
  text-transform: uppercase;
  letter-spacing: 0.06em;
}
.aihydro-callout.is-note    { border-color: var(--aihydro-cyan); }
.aihydro-callout.is-warning { border-color: var(--hy-warn); background: color-mix(in srgb, var(--hy-warn) 9%, transparent); }
.aihydro-callout.is-tip     { border-color: var(--hy-ok); background: color-mix(in srgb, var(--hy-ok) 9%, transparent); }
.aihydro-callout.is-agent   {
  border-color: var(--aihydro-blue);
  background: var(--aihydro-tint);
}
.aihydro-callout.is-warning .aihydro-callout-title { color: var(--hy-warn); }
.aihydro-callout.is-tip .aihydro-callout-title     { color: var(--hy-ok); }

/* ---- Figures ------------------------------------------------------- */
.aihydro-figure {
  margin: 18px 0;
  padding: 12px;
  background: var(--aihydro-bg-deep);
  border: 1px solid var(--aihydro-border);
  border-radius: 10px;
}
.aihydro-figure img, .aihydro-figure svg, .aihydro-figure canvas {
  display: block; max-width: 100%; height: auto;
  margin: 0 auto; border-radius: 6px;
}
.aihydro-figure-caption {
  font-family: var(--aihydro-font-ui);
  font-size: 12px;
  color: var(--aihydro-text-muted);
  text-align: center;
  margin-top: 8px;
}

/* ---- Parameter panel ---------------------------------------------- */
.aihydro-params {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 14px;
  margin: 16px 0;
  padding: 14px 16px;
  background: var(--aihydro-tint);
  border: 1px dashed var(--aihydro-border-strong);
  border-radius: 10px;
}
.aihydro-param-row {
  display: flex; flex-direction: column; gap: 6px;
}
.aihydro-param-row label,
.aihydro-params label {
  font-family: var(--aihydro-font-ui);
  font-size: 12px;
  color: var(--aihydro-text-accent);
  text-transform: uppercase;
  letter-spacing: 0.06em;
}
.aihydro-params input[type="number"],
.aihydro-params input[type="text"],
.aihydro-params select {
  background: var(--aihydro-bg-deep);
  border: 1px solid var(--aihydro-border);
  color: var(--aihydro-text);
  font-family: var(--aihydro-font-mono);
  padding: 6px 10px; border-radius: 6px; font-size: 14px;
}
.aihydro-params input[type="range"] {
  accent-color: var(--aihydro-cyan);
  width: 100%;
}
.aihydro-param-value {
  font-family: var(--aihydro-font-mono);
  color: var(--aihydro-cyan);
  font-size: 13px;
}

/* ---- Buttons ------------------------------------------------------- */
.aihydro-button,
.aihydro-run {
  font-family: var(--aihydro-font-ui);
  font-weight: 600;
  font-size: 13px;
  letter-spacing: 0.04em;
  padding: 7px 16px;
  border-radius: 999px;
  border: none;
  cursor: pointer;
  background: var(--aihydro-gradient-primary);
  color: var(--aihydro-bg-deep);
  transition: transform 0.1s ease, box-shadow 0.2s ease;
}
.aihydro-button:hover,
.aihydro-run:hover { box-shadow: 0 6px 18px var(--aihydro-border-strong); transform: translateY(-1px); }
.aihydro-button:disabled,
.aihydro-run:disabled { opacity: 0.55; cursor: not-allowed; transform: none; box-shadow: none; }
.aihydro-button.is-ghost {
  background: transparent; color: var(--aihydro-cyan);
  border: 1px solid var(--aihydro-border-strong);
}

/* ---- Cells (executable code) -------------------------------------- */
.aihydro-cell {
  border: 1px solid var(--aihydro-border);
  border-radius: 10px;
  margin: 14px 0;
  padding: 12px 14px;
  background: var(--aihydro-bg-deep);
  color: var(--aihydro-text-accent);
  position: relative;
}
.aihydro-cell[data-aihydro-focused="1"] {
  outline: 1px solid var(--aihydro-cyan);
}
/* Run-state accent stripe so a slow or failed cell reads at a glance. */
.aihydro-cell[data-aihydro-cell-status="warming"],
.aihydro-cell[data-aihydro-cell-status="running"] {
  box-shadow: inset 3px 0 0 var(--aihydro-cyan);
}
.aihydro-cell[data-aihydro-cell-status="done"] {
  box-shadow: inset 3px 0 0 var(--hy-ok);
}
.aihydro-cell[data-aihydro-cell-status="error"] {
  box-shadow: inset 3px 0 0 var(--hy-err);
}
/* Status pill appended to the cell header, label driven by the attribute. */
.aihydro-cell[data-aihydro-cell-status] .aihydro-cell-header::after {
  font-family: var(--aihydro-font-ui);
  font-size: 10px; letter-spacing: 0.06em; text-transform: uppercase;
  padding: 2px 7px; border-radius: 999px; margin-left: auto;
}
.aihydro-cell[data-aihydro-cell-status="warming"] .aihydro-cell-header::after {
  content: "Warming"; color: var(--aihydro-cyan); background: var(--aihydro-tint-strong);
  animation: aihydroPulse 1.2s ease-in-out infinite;
}
.aihydro-cell[data-aihydro-cell-status="running"] .aihydro-cell-header::after {
  content: "Running"; color: var(--aihydro-cyan); background: var(--aihydro-tint-strong);
  animation: aihydroPulse 1.2s ease-in-out infinite;
}
.aihydro-cell[data-aihydro-cell-status="done"] .aihydro-cell-header::after {
  content: "Done"; color: var(--hy-ok); background: color-mix(in srgb, var(--hy-ok) 14%, transparent);
}
.aihydro-cell[data-aihydro-cell-status="error"] .aihydro-cell-header::after {
  content: "Error"; color: var(--hy-err); background: color-mix(in srgb, var(--hy-err) 14%, transparent);
}
@keyframes aihydroPulse { 0%,100% { opacity: 1; } 50% { opacity: 0.45; } }
@media (prefers-reduced-motion: reduce) {
  .aihydro-cell[data-aihydro-cell-status] .aihydro-cell-header::after { animation: none; }
}
.aihydro-cell .aihydro-cell-header {
  display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px;
  font-family: var(--aihydro-font-ui);
  font-size: 11px;
  color: var(--aihydro-text-muted);
  margin-bottom: 8px;
}
.aihydro-cell .aihydro-cell-header > * { min-width: 0; max-width: 100%; overflow-wrap: anywhere; }
.aihydro-cell .aihydro-cell-header .aihydro-cell-lang {
  background: var(--aihydro-tint-strong);
  color: var(--aihydro-cyan);
  padding: 2px 8px; border-radius: 4px;
  text-transform: uppercase; letter-spacing: 0.08em;
}
.aihydro-source {
  font-family: var(--aihydro-font-mono);
  font-size: 13px;
  white-space: pre-wrap;
  margin: 0 0 10px;
  padding: 10px;
  background: var(--aihydro-bg-mid);
  border-radius: 6px;
  overflow-x: auto;
  overflow-y: auto;
  max-height: 280px;
  resize: vertical;
  color: var(--aihydro-text);
  transition: max-height 0.2s ease, opacity 0.15s ease;
  scrollbar-width: thin;
  scrollbar-color: var(--aihydro-border) transparent;
}
.aihydro-source::-webkit-scrollbar { width: 6px; height: 6px; }
.aihydro-source::-webkit-scrollbar-track { background: transparent; }
.aihydro-source::-webkit-scrollbar-thumb { background: var(--aihydro-border); border-radius: 3px; }
.aihydro-source.is-collapsed {
  max-height: 3.2em;
  overflow: hidden;
  cursor: pointer;
  opacity: 0.65;
  -webkit-mask-image: linear-gradient(to bottom, black 20%, transparent 100%);
  mask-image: linear-gradient(to bottom, black 20%, transparent 100%);
  margin-bottom: 4px;
  user-select: none;
}
.aihydro-toggle-source {
  font-family: var(--aihydro-font-ui);
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid var(--aihydro-border);
  background: transparent;
  color: var(--aihydro-text-muted);
  cursor: pointer;
  transition: color 0.15s, border-color 0.15s, background 0.15s;
  white-space: nowrap;
  flex-shrink: 0;
}
.aihydro-toggle-source:hover {
  color: var(--aihydro-cyan);
  border-color: var(--aihydro-border-strong);
  background: var(--aihydro-tint);
}
.aihydro-copy, .aihydro-ask, .aihydro-explain-error {
  font-family: var(--aihydro-font-ui);
  font-weight: 600;
  font-size: 11px;
  letter-spacing: 0.04em;
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid var(--aihydro-border);
  cursor: pointer;
  background: transparent;
  color: var(--aihydro-text-muted);
  transition: color 0.15s, border-color 0.15s, background 0.15s;
  margin-left: auto;
}
.aihydro-ask, .aihydro-explain-error { margin-left: 6px; }
.aihydro-explain-error[hidden] { display: none; }
.aihydro-copy:hover, .aihydro-ask:hover, .aihydro-explain-error:hover { color: var(--aihydro-cyan); border-color: var(--aihydro-border-strong); background: var(--aihydro-tint); }
.aihydro-copy.copied { color: var(--hy-ok); border-color: var(--hy-ok); }
.aihydro-output-wrap {
  position: relative;
}
.aihydro-copy-output {
  position: absolute;
  top: 6px; right: 8px;
  font-family: var(--aihydro-font-ui);
  font-size: 10px;
  padding: 2px 7px;
  border-radius: 999px;
  border: 1px solid var(--aihydro-border);
  background: color-mix(in srgb, var(--hy-bg) 80%, transparent);
  color: var(--aihydro-text-muted);
  cursor: pointer;
  opacity: 0;
  transition: opacity 0.15s, color 0.15s;
  z-index: 2;
  white-space: nowrap;
}
.aihydro-output-wrap:hover .aihydro-copy-output { opacity: 1; }
.aihydro-copy-output:hover { color: var(--aihydro-cyan); border-color: var(--aihydro-border-strong); }
.aihydro-copy-output.copied { color: var(--hy-ok); border-color: var(--hy-ok); }
.aihydro-output {
  font-family: var(--aihydro-font-mono);
  font-size: 13px;
  white-space: pre-wrap;
  min-height: 1.2em;
  margin: 0;
  padding: 10px;
  background: var(--aihydro-bg-mid);
  border-radius: 6px;
  overflow-x: auto;
  color: var(--aihydro-text-accent);
  scrollbar-width: thin;
  scrollbar-color: var(--aihydro-border) transparent;
}
/* Only text is capped (long stdout / tracebacks scroll); figures and images show in full, so a
   pre-rendered .aihydro-static figure is never cut off inside a scroll box. */
.aihydro-output:not(:has(img, svg, canvas, video, figure)) { max-height: 320px; overflow: auto; }
/* Lessons may carry their own max-height on .aihydro-output; a figure is never clipped by it. */
.aihydro-output:has(img, svg, canvas, video, figure) { max-height: none; overflow: visible; }
/* In a figure-bearing output the box is uncapped, so its text blocks carry the cap instead. A text-only
   output is capped once (above), never twice. Without :has() support the rules above are dropped and the
   output is simply uncapped; VS Code's webview supports :has(). */
.aihydro-output:has(img, svg, canvas, video, figure) pre { max-height: 320px; overflow: auto; }
.aihydro-output img, .aihydro-output svg, .aihydro-output canvas, .aihydro-output video { max-width: 100%; height: auto; }
.aihydro-output::-webkit-scrollbar { width: 6px; height: 6px; }
.aihydro-output::-webkit-scrollbar-track { background: transparent; }
.aihydro-output::-webkit-scrollbar-thumb { background: var(--aihydro-border); border-radius: 3px; }
.aihydro-output:empty::before {
  content: "(no output yet)";
  color: var(--aihydro-text-muted); font-style: italic;
}
.aihydro-stderr { color: var(--hy-err); }
.aihydro-stdout { color: var(--aihydro-text-accent); }
.aihydro-error  { color: var(--hy-err); }
.aihydro-practice-label { margin-top: 6px; font-size: 11px; opacity: 0.6; font-style: italic; }
.aihydro-output-images { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
.aihydro-output-images img { max-width: 100%; height: auto; border-radius: 4px; }
.aihydro-output-video { margin-top: 8px; }
.aihydro-output-video video { max-width: 100%; height: auto; border-radius: 6px; background: #000; box-shadow: 0 2px 10px rgba(0,0,0,0.35); }
.aihydro-truncated { font-size: 11px; opacity: 0.75; margin-top: 6px; }

/* ---- Standalone-mode pill (replaces run buttons outside the preview) */
.aihydro-standalone-pill {
  font-family: var(--aihydro-font-ui);
  font-size: 12px;
  color: var(--aihydro-text-muted);
  padding: 7px 14px;
  border-radius: 999px;
  border: 1px dashed var(--aihydro-border);
  background: var(--aihydro-tint);
  cursor: not-allowed;
  display: inline-flex; align-items: center; gap: 6px;
}
.aihydro-standalone-pill::before {
  content: "↗"; color: var(--aihydro-cyan); font-weight: 700;
}

/* ---- Quiz / question --------------------------------------------- */
.aihydro-question {
  margin: 16px 0;
  padding: 16px 18px;
  background: var(--aihydro-tint);
  border: 1px solid var(--aihydro-border);
  border-radius: 10px;
}
.aihydro-question .aihydro-question-prompt {
  font-family: var(--aihydro-font-heading);
  font-weight: 500;
  color: var(--aihydro-text);
  margin-bottom: 10px;
}
.aihydro-question .aihydro-choices {
  display: flex; flex-wrap: wrap; gap: 8px;
}
.aihydro-choice {
  font-family: var(--aihydro-font-ui);
  font-size: 13px;
  padding: 8px 14px;
  border-radius: 8px;
  border: 1px solid var(--aihydro-border);
  background: var(--aihydro-bg-deep);
  color: var(--aihydro-text-accent);
  cursor: pointer;
  text-align: left;
}
.aihydro-choice:hover { border-color: var(--aihydro-cyan); color: var(--aihydro-cyan); }
.aihydro-choice[data-aihydro-state="correct"]   { background: color-mix(in srgb, var(--hy-ok) 16%, transparent); border-color: var(--hy-ok); color: var(--aihydro-text); }
.aihydro-choice[data-aihydro-state="incorrect"] { background: color-mix(in srgb, var(--hy-err) 14%, transparent); border-color: var(--hy-err); color: var(--aihydro-text); }
.aihydro-feedback {
  margin-top: 10px;
  font-size: 14px;
  font-family: var(--aihydro-font-body);
  color: var(--aihydro-text-accent);
  min-height: 1.2em;
}

/* ---- Reveal ------------------------------------------------------- */
.aihydro-reveal {
  border: 1px solid var(--aihydro-border);
  border-radius: 8px;
  margin: 12px 0;
  background: var(--aihydro-bg-mid);
}
.aihydro-reveal > summary {
  cursor: pointer;
  padding: 10px 14px;
  font-family: var(--aihydro-font-ui);
  font-weight: 600;
  color: var(--aihydro-cyan);
  list-style: none;
}
.aihydro-reveal > summary::-webkit-details-marker { display: none; }
.aihydro-reveal > summary::before {
  content: "▸"; display: inline-block; margin-right: 8px;
  transition: transform 0.15s ease;
}
.aihydro-reveal[open] > summary::before { transform: rotate(90deg); }
.aihydro-reveal-body { padding: 0 14px 12px; }

/* ---- Provenance footer ------------------------------------------- */
.aihydro-provenance {
  margin: 32px 0 0;
  padding: 18px 20px;
  border-top: 1px solid var(--aihydro-border);
  background: var(--aihydro-bg-navy);
  font-family: var(--aihydro-font-ui);
  font-size: 12px;
  color: var(--aihydro-text-muted);
  border-radius: 0 0 12px 12px;
}
.aihydro-provenance dt {
  color: var(--aihydro-text-accent);
  text-transform: uppercase;
  letter-spacing: 0.06em;
  font-size: 11px;
  margin-top: 8px;
}
.aihydro-provenance dd { margin: 2px 0 0; color: var(--aihydro-text-muted); }
.aihydro-provenance .aihydro-cite {
  display: block; margin-top: 10px; font-style: italic;
  color: var(--aihydro-text-accent);
}

/* ---- Radio-input quiz (SKILL.md standard format) ------------------- */
.aihydro-quiz { margin: 18px 0; }
.aihydro-quiz-question {
  margin-bottom: 16px;
  padding: 14px 16px;
  border: 1px solid var(--aihydro-border);
  border-radius: 8px;
  background: var(--aihydro-tint);
  transition: border-color 0.2s, background 0.2s;
}
.aihydro-quiz-question.aq-correct {
  border-color: var(--hy-ok);
  background: color-mix(in srgb, var(--hy-ok) 8%, transparent);
}
.aihydro-quiz-question.aq-incorrect {
  border-color: var(--hy-err);
  background: color-mix(in srgb, var(--hy-err) 8%, transparent);
}
.aihydro-quiz-question .q-text {
  font-family: var(--aihydro-font-heading);
  font-weight: 500;
  color: var(--aihydro-text);
  margin: 0 0 10px;
}
.aihydro-quiz-option {
  display: flex; align-items: baseline; gap: 8px;
  margin: 6px 0;
  cursor: pointer;
  font-size: 14px;
  color: var(--aihydro-text-accent);
}
.aihydro-quiz-option input[type="radio"] { cursor: pointer; accent-color: var(--aihydro-cyan); }
.aihydro-quiz-feedback {
  margin-top: 10px; padding: 8px 12px;
  border-left: 2px solid var(--aihydro-border);
  background: var(--aihydro-tint);
  font-size: 13px; color: var(--aihydro-text-accent);
  border-radius: 0 4px 4px 0;
  display: none;
}
.aihydro-quiz-question.aq-correct .aihydro-quiz-feedback[data-show="true"],
.aihydro-quiz-question.aq-incorrect .aihydro-quiz-feedback[data-show="true"] { display: block; }
.aihydro-quiz-submit {
  padding: 7px 18px;
  border: 1px solid var(--aihydro-cyan);
  border-radius: 999px;
  background: transparent;
  color: var(--aihydro-cyan);
  font-family: var(--aihydro-font-ui);
  font-size: 13px;
  cursor: pointer;
  transition: background 0.15s;
}
.aihydro-quiz-submit:hover { background: var(--aihydro-tint-strong); }
#quizScore { font-size: 14px; color: var(--aihydro-text-accent); margin-left: 14px; }
.aihydro-sr-only {
  position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
  overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0;
}

/* ── Interactivity primitives (timeline / compare / sim) ─────────────── */
.aihydro-timeline {
  display: flex; align-items: center; gap: 10px;
  margin: 10px 0; padding: 6px 8px;
  border: 1px solid var(--aihydro-border); border-radius: 8px;
  background: var(--aihydro-bg-mid);
}
.aihydro-tl-btn {
  width: 28px; height: 28px; flex-shrink: 0;
  border: 1px solid var(--aihydro-border); border-radius: 6px;
  background: var(--aihydro-tint); color: var(--aihydro-cyan);
  cursor: pointer; font-size: 13px; line-height: 1;
}
.aihydro-tl-btn:hover { background: var(--aihydro-tint-strong); }
.aihydro-tl-scrub { flex: 1; accent-color: var(--aihydro-cyan); }
.aihydro-compare { overflow: hidden; border-radius: 8px; }
.aihydro-compare > * { display: block; max-width: 100%; }
.aihydro-compare-handle {
  position: absolute; top: 0; bottom: 0; width: 2px;
  background: var(--aihydro-cyan); transform: translateX(-1px);
  pointer-events: none; box-shadow: 0 0 8px var(--aihydro-border-strong);
}
.aihydro-compare-range {
  position: absolute; left: 0; right: 0; bottom: 8px; width: 100%;
  margin: 0; accent-color: var(--aihydro-cyan); cursor: ew-resize;
}
canvas[data-aihydro-sim], canvas[data-aihydro-scene3d] {
  display: block; max-width: 100%; border-radius: 8px;
  border: 1px solid var(--aihydro-border); background: var(--aihydro-bg-deep);
}
canvas[data-aihydro-scene3d] { width: 100%; min-height: 320px; cursor: grab; }
canvas[data-aihydro-scene3d]:active { cursor: grabbing; }
</style>`

/**
 * Shared by the trusted bridge and the static (untrusted) notice script: how a
 * <canvas data-aihydro-scene3d> degrades when 3D cannot run. A page declares its own fallback in markup, so
 * it also works with no bridge at all:
 *   - an element (usually an <img> poster with alt text) given by the `fallback` option, by the canvas's
 *     `data-fallback="#selector"`, or placed right after the canvas with `data-aihydro-scene3d-fallback`;
 *   - or `data-poster="<url>"` on the canvas, from which an <img> is created;
 *   - always a visible text message, so the reason is never a blank canvas.
 * Plain function declarations: this text is pasted into an IIFE in each script.
 */
const SCENE3D_FALLBACK_JS = `
  function s3dFallbackFor(canvas, sel) {
    var el = null;
    try {
      if (sel && typeof sel !== "string") el = sel;
      else if (sel) el = document.querySelector(sel);
      if (!el) { var attr = canvas.getAttribute("data-fallback"); if (attr) el = document.querySelector(attr); }
      if (!el) { var sib = canvas.nextElementSibling; if (sib && sib.hasAttribute("data-aihydro-scene3d-fallback")) el = sib; }
    } catch (_) {}
    return el;
  }
  function s3dShowFallback(canvas, sel, message) {
    try {
      var el = s3dFallbackFor(canvas, sel);
      var poster = canvas.getAttribute("data-poster");
      if (!el && poster) {
        el = document.createElement("img");
        el.setAttribute("data-aihydro-scene3d-fallback", "");
        el.src = poster;
        el.alt = canvas.getAttribute("aria-label") || canvas.getAttribute("data-alt") || message;
        el.style.maxWidth = "100%";
        canvas.parentNode.insertBefore(el, canvas.nextSibling);
      }
      if (el) {
        el.removeAttribute("hidden");
        el.style.display = "";
        if (window.getComputedStyle(el).display === "none") el.style.display = "block";
      }
      var msg = canvas.__s3dMessage;
      if (!msg) {
        msg = document.createElement("p");
        msg.setAttribute("data-aihydro-scene3d-message", "");
        msg.setAttribute("role", "status");
        msg.style.cssText = "margin:6px 0;font-size:13px;opacity:0.8";
        canvas.parentNode.insertBefore(msg, el && el.parentNode === canvas.parentNode ? el.nextSibling : canvas.nextSibling);
        canvas.__s3dMessage = msg;
      }
      msg.textContent = message;
      canvas.style.display = "none";
    } catch (_) {}
  }
  function s3dHideFallback(canvas, sel) {
    try {
      var el = s3dFallbackFor(canvas, sel);
      if (el) { el.setAttribute("hidden", ""); el.style.display = "none"; }
      if (canvas.__s3dMessage) { canvas.__s3dMessage.remove(); canvas.__s3dMessage = null; }
    } catch (_) {}
  }
`

/**
 * Injected in place of CELL_BRIDGE_SCRIPT when the document is not allowed to execute. The 3D helper is
 * deliberately NOT offered to untrusted content (window.aihydro does not exist); this only replaces each
 * 3D canvas with the page's own poster, if any, and an explicit message.
 */
export const STATIC_SCENE3D_NOTICE_SCRIPT = `<script>(function(){${SCENE3D_FALLBACK_JS}
  function run() {
    var list = document.querySelectorAll("canvas[data-aihydro-scene3d]");
    for (var i = 0; i < list.length; i++) {
      s3dShowFallback(list[i], null, "3D view unavailable: this document is untrusted, so interactive 3D is disabled. Allow execution to enable it.");
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run); else run();
})();</script>`

export const CELL_BRIDGE_SCRIPT = `<script>(function(){
  var registry = { cellIds: [], pythonCount: 0 };
  var focusedCellId = "";
  var runAllQueue = null;
  // Standalone = artifact opened directly in a browser, not inside the AI-Hydro webview.
  var isStandalone = (function(){
    try { return window.parent === window; } catch(_) { return true; }
  })();
${SCENE3D_FALLBACK_JS}
  // ── Module-state persistence (Phase 1c) ──────────────────────────────
  // Tracks every bindParam-bound input so its value can be saved to the host
  // (debounced) and restored on reload. Keyed by "<cellId>::<paramName>".
  var boundInputs = [];           // [{ input, cellId, name, key, defaultValue }]
  var moduleStateBag = {};        // key -> current value
  var pendingRestore = null;      // key -> value, applied as inputs bind
  var statePersistTimer = null;
  function stateKey(cellId, name) { return cellId + "::" + name; }
  function persistModuleState() {
    clearTimeout(statePersistTimer);
    statePersistTimer = setTimeout(function() {
      postToParent(artifactPayload({ type: "artifact/stateChanged", state: moduleStateBag }));
    }, 300);
  }
  function applyRestoredState(state) {
    pendingRestore = state || {};
    boundInputs.forEach(function(b) {
      if (Object.prototype.hasOwnProperty.call(pendingRestore, b.key)) {
        b.input.value = pendingRestore[b.key];
        if (typeof b.sync === "function") b.sync();
      }
    });
  }
  function resetModuleStateToDefaults() {
    boundInputs.forEach(function(b) {
      b.input.value = b.defaultValue;
      if (typeof b.sync === "function") b.sync();
    });
    moduleStateBag = {};
  }

  function postToParent(payload) {
    if (isStandalone) return;
    try { window.parent.postMessage(payload, "*"); } catch(_) {}
  }

  // ── Theme helpers ────────────────────────────────────────────────────
  // The host sets <html data-aihydro-theme> (see themeSignal.ts). Colours are read from the
  // computed --hy-* tokens so a lesson's own tokens win; the embedded palettes are the fallback
  // for a document that declares none. Outside the host the kind follows prefers-color-scheme.
  var HY_PALETTES = ${bridgePaletteJson()};
  function themeKind() {
    var k = window.__aihydroThemeKind || document.documentElement.getAttribute("data-aihydro-theme");
    if (!k || !HY_PALETTES[k]) {
      k = (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) ? "dark" : "light";
    }
    return k;
  }
  function themeColor(name) {
    var v = "";
    try { v = getComputedStyle(document.documentElement).getPropertyValue(name).trim(); } catch(_) {}
    return v || HY_PALETTES[themeKind()][name] || "";
  }
  function themeSeries() {
    return [1, 2, 3, 4, 5].map(function(i) { return themeColor("--hy-series-" + i); });
  }
  var themeListeners = [];
  // Returns an unsubscribe function so a scene that is disposed or rebuilt does not leave a listener behind.
  function onThemeChange(cb) {
    if (typeof cb !== "function") return function() {};
    themeListeners.push(cb);
    return function() { var i = themeListeners.indexOf(cb); if (i >= 0) themeListeners.splice(i, 1); };
  }
  document.addEventListener("aihydro-theme-change", function() {
    themeListeners.slice().forEach(function(cb) { try { cb(themeKind()); } catch(_) {} });
  });
  if (window.matchMedia) {
    try {
      window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", function() {
        if (!document.documentElement.getAttribute("data-aihydro-theme")) {
          themeListeners.slice().forEach(function(cb) { try { cb(themeKind()); } catch(_) {} });
        }
      });
    } catch(_) {}
  }

  // ── Vendored chart libraries ─────────────────────────────────────────
  // Plotly and three.js ship inside the extension. A document cannot fetch them (installed packs
  // run under script-src 'unsafe-inline' with no network), so the host reads the file from the
  // extension, verifies its SHA-256 against the pinned manifest, and returns the source, which is
  // run as an inline script. The id is looked up in a fixed list on the host; a document cannot
  // name a URL. Outside the host (standalone file) or if the host cannot answer, fall back to the
  // CDN, which a pack's CSP blocks.
  var vendorPending = {};
  var vendorSeq = 0;
  var vendorLoads = {};
  function loadCdnScript(src) {
    return new Promise(function(resolve, reject) {
      var s = document.createElement("script");
      s.src = src; s.onload = resolve; s.onerror = reject;
      document.head.appendChild(s);
    });
  }
  function loadVendorLibrary(lib, cdnUrl) {
    if (vendorLoads[lib]) return vendorLoads[lib];
    var viaHost = new Promise(function(resolve, reject) {
      if (isStandalone) { reject(new Error("no host")); return; }
      var id = "vendor-" + (++vendorSeq);
      var timer = setTimeout(function() { delete vendorPending[id]; reject(new Error("host timeout")); }, 30000);
      vendorPending[id] = { resolve: resolve, reject: reject, timer: timer };
      postToParent(artifactPayload({ type: "artifact/vendorLibrary", lib: lib, requestId: id }));
    }).then(function(source) {
      var el = document.createElement("script");
      el.setAttribute("data-aihydro-vendor", lib);
      el.textContent = source;
      document.head.appendChild(el);
    });
    vendorLoads[lib] = viaHost.catch(function() { return loadCdnScript(cdnUrl); });
    return vendorLoads[lib];
  }

  function cellId(el) {
    return el.getAttribute("data-aihydro-cell-id") || el.id || "";
  }

  function scanCells() {
    var cells = document.querySelectorAll(".aihydro-cell");
    registry.cellIds = [];
    registry.pythonCount = 0;
    cells.forEach(function(c) {
      var id = cellId(c);
      if (id) registry.cellIds.push(id);
      var lang = (c.getAttribute("data-language") || "python").toLowerCase();
      if (lang === "python" || lang === "py") registry.pythonCount++;
    });
    mergeJsonMetadata();
    postToParent(artifactPayload({
      type: "artifact/cellRegistry",
      cellIds: registry.cellIds.slice(),
      pythonCount: registry.pythonCount
    }));
  }

  function mergeJsonMetadata() {
    document.querySelectorAll('script[type="application/vnd.aihydro.cell+json"]').forEach(function(script) {
      try {
        var meta = JSON.parse(script.textContent || "{}");
        if (!meta.id) return;
        var el = document.querySelector('[data-aihydro-cell-id="' + meta.id + '"]');
        if (!el) return;
        if (meta.language) el.setAttribute("data-language", meta.language);
        if (meta.execution) el.setAttribute("data-execution", meta.execution);
        if (meta.timeoutSeconds) el.setAttribute("data-timeout-seconds", String(meta.timeoutSeconds));
      } catch (_) {}
    });
  }

  function broadcastManifest() {
    var script = document.querySelector('script[type="application/vnd.aihydro.module+json"]');
    if (!script) return null;
    try {
      var manifest = JSON.parse(script.textContent || "{}");
      postToParent({
        source: "aihydro-artifact",
        type: "artifact/manifest",
        manifest: manifest
      });
      return manifest;
    } catch (_) { return null; }
  }

  function artifactPayload(extra) {
    var base = window.__aihydroArtifact || {};
    return Object.assign({ source: "aihydro-artifact" }, base, extra || {});
  }

  function formatLegacy(msg) {
    var lines = [];
    if (msg.status === "denied") {
      lines.push("Python execution was denied.");
      lines.push("Trust the workspace or set aihydro.htmlPreview.pythonExecution to always.");
    }
    if (msg.stdout) lines.push("STDOUT:\\n" + msg.stdout);
    if (msg.stderr) lines.push("STDERR:\\n" + msg.stderr);
    if (msg.error) lines.push("ERROR:\\n" + msg.error);
    if (msg.result_repr) lines.push("RESULT:\\n" + msg.result_repr);
    if (lines.length === 0) lines.push("STATUS: " + (msg.status || "unknown"));
    return lines.join("\\n\\n");
  }

  // A small polite live region per cell holds only the outcome ("Cell c1 finished."), so a
  // screen-reader user hears that a run started, finished or failed without the whole
  // output being re-read. It sits beside the output, which keeps its own empty placeholder.
  function ensureStatusNode(cell) {
    if (!cell) return null;
    var node = cell.querySelector(".aihydro-cell-status-live");
    if (node) return node;
    var output = cell.querySelector(".aihydro-output");
    if (!output) return null;
    node = document.createElement("span");
    node.className = "aihydro-sr-only aihydro-cell-status-live";
    node.setAttribute("role", "status");
    node.setAttribute("aria-live", "polite");
    var anchor = output.parentElement && output.parentElement.classList.contains("aihydro-output-wrap") ? output.parentElement : output;
    anchor.parentNode.insertBefore(node, anchor);
    return node;
  }

  function announceCell(cell, text) {
    var node = ensureStatusNode(cell);
    if (node) node.textContent = text;
  }

  function cellOf(el) {
    return el && el.closest ? el.closest(".aihydro-cell") : null;
  }

  function cellLabel(cell) {
    var id = cell ? cellId(cell) : "";
    return id ? "Cell " + id : "Cell";
  }

  // Alt text for a kernel figure: the author's data-aihydro-alt on the cell, else a plain
  // label naming the cell. The kernel result carries image bytes only (no figure title), so
  // there is no title to fall back on.
  function figureAlt(cell) {
    var authored = cell && cell.getAttribute("data-aihydro-alt");
    if (authored && authored.trim()) return authored.trim().slice(0, 250);
    var id = cell ? cellId(cell) : "";
    return id ? "Figure from cell " + id : "Figure";
  }

  function renderOutputs(container, msg) {
    if (!container) return;
    var wrap = container.parentElement && container.parentElement.querySelector(".aihydro-output-images");
    if (wrap) wrap.remove();
    container.innerHTML = "";
    var outputs = msg.outputs || [];
    var label = cellLabel(cellOf(container));
    var failedRun = msg.status === "error" || !!msg.error || outputs.some(function(o) { return o.type === "error"; });
    announceCell(cellOf(container), msg.status === "denied"
      ? label + " was not run: Python execution was denied."
      : failedRun ? label + " failed with an error." : label + " finished.");
    if (outputs.length === 0) {
      container.textContent = formatLegacy(msg);
      if (msg.images && msg.images.length) renderImages(container, msg.images);
      appendPracticeLabel(container, msg);
      return;
    }
    outputs.forEach(function(o) {
      if (o.type === "stdout" && o.text) {
        var pre = document.createElement("pre");
        pre.className = "aihydro-stdout";
        pre.textContent = o.text;
        container.appendChild(pre);
      } else if (o.type === "stderr" && o.text) {
        var err = document.createElement("pre");
        err.className = "aihydro-stderr";
        err.textContent = o.text;
        container.appendChild(err);
      } else if (o.type === "error" && o.text) {
        var er = document.createElement("pre");
        er.className = "aihydro-error";
        er.textContent = o.text;
        container.appendChild(er);
	  } else if (o.type === "result" && o.text) {
		var result = document.createElement("pre");
		result.className = "aihydro-result";
		result.textContent = o.text;
		container.appendChild(result);
      } else if (o.type === "image/png" && o.data) {
        renderImages(container, [o.data]);
      } else if (o.type === "video/mp4" && o.data) {
        renderVideo(container, o.data);
      }
    });
    if (msg.truncated) {
      var t = document.createElement("div");
      t.className = "aihydro-truncated";
      t.textContent = "Output truncated.";
      container.appendChild(t);
    }
    appendPracticeLabel(container, msg);
  }

  // Studio runs execute in a local kernel the server never sees (ADR-008
  // invariant 4), so every result says so until server-recorded kernel sessions exist.
  function appendPracticeLabel(container, msg) {
    if (msg.status === "denied") return;
    var label = document.createElement("div");
    label.className = "aihydro-practice-label";
    label.textContent = "Practice run: not server-recorded";
    container.appendChild(label);
  }

  function renderVideo(container, b64) {
    var wrap = document.createElement("div");
    wrap.className = "aihydro-output-video";
    var video = document.createElement("video");
    video.controls = true;
    video.setAttribute("playsinline", "1");
    video.src = "data:video/mp4;base64," + b64;
    wrap.appendChild(video);
    container.appendChild(wrap);
  }

  function renderImages(container, images) {
    var wrap = document.createElement("div");
    wrap.className = "aihydro-output-images";
    var alt = figureAlt(cellOf(container));
    images.forEach(function(b64) {
      var img = document.createElement("img");
      img.src = "data:image/png;base64," + b64;
      img.alt = alt;
      wrap.appendChild(img);
    });
    if (container.parentElement) container.parentElement.appendChild(wrap);
  }

  function findCell(id) {
    if (id) return document.querySelector('[data-aihydro-cell-id="' + id + '"]');
    if (focusedCellId) return document.querySelector('[data-aihydro-cell-id="' + focusedCellId + '"]');
    return document.querySelector('.aihydro-cell[data-language="python"], .aihydro-cell');
  }

  function pythonCells() {
    return Array.from(document.querySelectorAll(".aihydro-cell")).filter(function(c) {
      var lang = (c.getAttribute("data-language") || "python").toLowerCase();
      return lang === "python" || lang === "py" || lang === "manim";
    });
  }

  /**
   * Cell source can be a *template* containing {{paramName}} placeholders.
   * When a bound input changes, we re-substitute the template and rewrite the
   * visible <pre class="aihydro-source"> body so users see exactly what runs.
   */
  function applyParamsToCell(cell) {
    var template = cell.getAttribute("data-source-template");
    if (!template) {
      var sourceEl = cell.querySelector(".aihydro-source");
      if (!sourceEl) return;
      template = sourceEl.textContent || "";
      cell.setAttribute("data-source-template", template);
    }
    var params = cell.__aihydroParams || {};
    var rendered = template.replace(/\\{\\{\\s*([\\w.-]+)\\s*\\}\\}/g, function(_, key) {
      return params[key] != null ? String(params[key]) : ("{{" + key + "}}");
    });
    var sourceEl2 = cell.querySelector(".aihydro-source");
    if (sourceEl2) sourceEl2.textContent = rendered;
  }

  function runJavaScriptInCell(cell, code) {
    var output = cell.querySelector(".aihydro-output");
    try {
      var fn = new Function(code);
      var result = fn();
      var text = result === undefined ? "(no return value)" : JSON.stringify(result, null, 2);
      if (output) output.textContent = text;
    } catch (err) {
      if (output) output.textContent = "Error:\\n" + (err && err.message || err);
    }
  }

  function requestPythonRun(cell) {
    applyParamsToCell(cell);
    var output = cell.querySelector(".aihydro-output");
    var sourceEl = cell.querySelector(".aihydro-source");
    var code = sourceEl ? (sourceEl.textContent || "") : "";
    var cid = cellId(cell);
    // Video-render cells (Manim) are flagged so the kernel captures an MP4.
    var renderMode = (cell.getAttribute("data-aihydro-render") || "").toLowerCase();
    var lang0 = (cell.getAttribute("data-language") || "python").toLowerCase();
    var isVideoCell = renderMode === "video" || lang0 === "manim";
    if (isVideoCell && code.indexOf("# __aihydro_render_video__") === -1) {
      code = "# __aihydro_render_video__\\n" + code;
    }
    if (isStandalone) {
      if (output) output.textContent = "↗ Open this module inside AI-Hydro to run Python cells.";
      return cid;
    }
    // First run in this session pays kernel spawn + numpy/matplotlib import
    // cost; tell the learner that's what the wait is rather than dead air.
    var warming = !window.__aihydroKernelWarmed;
    cell.setAttribute("data-aihydro-cell-status", warming ? "warming" : "running");
    syncExplainButton(cell);
    setRunButtonBusy(cell, true);
    if (output) {
      announceCell(cell, cellLabel(cell) + " is running.");
      output.textContent = isVideoCell
        ? "Rendering animation… (this can take a moment)"
        : (warming ? "Warming up the Python kernel…" : "Running Python…");
      output.dataset.aihydroAwaiting = "1";
    }
    postToParent(artifactPayload({
      type: "artifact/runCode",
      language: "python",
      code: code,
      cellId: cid
    }));
    return cid;
  }

  // Reflect run state on the cell's Run button so a slow cell doesn't look dead.
  function setRunButtonBusy(cell, busy) {
    var btn = cell.querySelector(".aihydro-run");
    if (!btn) return;
    if (busy) {
      if (!btn.dataset.aihydroLabel) btn.dataset.aihydroLabel = btn.textContent || "Run";
      btn.textContent = "Running…";
      btn.setAttribute("disabled", "1");
    } else {
      if (btn.dataset.aihydroLabel) btn.textContent = btn.dataset.aihydroLabel;
      btn.removeAttribute("disabled");
    }
  }

  function runCellById(id) {
    var cell = findCell(id);
    if (!cell) return;
    var lang = (cell.getAttribute("data-language") || "python").toLowerCase();
    var sourceEl = cell.querySelector(".aihydro-source");
    var code = sourceEl ? (sourceEl.textContent || "") : "";
    if (lang === "javascript" || lang === "js") {
      runJavaScriptInCell(cell, code);
    } else {
      requestPythonRun(cell);
    }
  }

  function clearAllOutputs() {
    document.querySelectorAll(".aihydro-output").forEach(function(o) {
      o.textContent = "";
      o.dataset.aihydroAwaiting = "";
    });
    document.querySelectorAll(".aihydro-output-images").forEach(function(w) { w.remove(); });
    document.querySelectorAll(".aihydro-cell-status-live").forEach(function(n) { n.textContent = ""; });
    document.querySelectorAll(".aihydro-cell").forEach(function(cell) {
      cell.removeAttribute("data-aihydro-cell-status");
      syncExplainButton(cell);
      setRunButtonBusy(cell, false);
    });
    var legacy = document.getElementById("pythonOutput");
    if (legacy) legacy.textContent = "";
  }

  // "Explain this error" shows only on a cell whose last run failed.
  function syncExplainButton(cell) {
    var btn = cell.querySelector(".aihydro-explain-error");
    if (btn) btn.hidden = cell.getAttribute("data-aihydro-cell-status") !== "error";
  }

  function wireCells() {
    document.querySelectorAll(".aihydro-cell").forEach(function(cell) {
      cell.addEventListener("click", function() {
        focusedCellId = cellId(cell);
        document.querySelectorAll(".aihydro-cell").forEach(function(c) {
          c.setAttribute("data-aihydro-focused", c === cell ? "1" : "0");
        });
      });
      var runBtn = cell.querySelector(".aihydro-run");
      if (runBtn && runBtn.dataset.aihydroWired !== "1") {
        runBtn.dataset.aihydroWired = "1";
        if (isStandalone && (cell.getAttribute("data-language") || "python").toLowerCase() !== "javascript") {
          var pill = document.createElement("span");
          pill.className = "aihydro-standalone-pill";
          pill.textContent = "Open in AI-Hydro to run";
          runBtn.parentNode.replaceChild(pill, runBtn);
        } else {
          runBtn.addEventListener("click", function(e) {
            e.stopPropagation();
            focusedCellId = cellId(cell);
            runCellById(focusedCellId);
          });
        }
      }
      // ── Toggle source (auto-collapse if > 20 lines) ─────────────────
      if (!cell.querySelector(".aihydro-toggle-source")) {
        var srcPreEl = cell.querySelector(".aihydro-source");
        if (srcPreEl) {
          var lineCount = (srcPreEl.textContent || "").split("\\n").length;
          var startCollapsed = lineCount > 20;
          if (startCollapsed) srcPreEl.classList.add("is-collapsed");
          var toggleBtn = document.createElement("button");
          toggleBtn.type = "button";
          toggleBtn.className = "aihydro-toggle-source";
          toggleBtn.textContent = startCollapsed ? "Show code \\u25be" : "Hide code \\u25b4";
          toggleBtn.addEventListener("click", function(e) {
            e.stopPropagation();
            var collapsed = srcPreEl.classList.toggle("is-collapsed");
            toggleBtn.textContent = collapsed ? "Show code \\u25be" : "Hide code \\u25b4";
          });
          // Clicking the collapsed pre also expands it
          srcPreEl.addEventListener("click", function() {
            if (srcPreEl.classList.contains("is-collapsed")) {
              srcPreEl.classList.remove("is-collapsed");
              toggleBtn.textContent = "Hide code \\u25b4";
            }
          });
          var hdr2 = cell.querySelector(".aihydro-cell-header, .cell-header");
          var rnEl = cell.querySelector(".aihydro-run, .aihydro-standalone-pill");
          if (hdr2 && rnEl) {
            hdr2.insertBefore(toggleBtn, rnEl);
          } else if (hdr2) {
            hdr2.appendChild(toggleBtn);
          }
        }
      }

      if (!cell.querySelector(".aihydro-copy")) {
        var copyBtn = document.createElement("button");
        copyBtn.type = "button";
        copyBtn.className = "aihydro-copy";
        copyBtn.textContent = "Copy";
        copyBtn.addEventListener("click", function(e) {
          e.stopPropagation();
          var src = cell.querySelector(".aihydro-source");
          var text = src ? (src.textContent || "") : "";
          navigator.clipboard.writeText(text).then(function() {
            copyBtn.textContent = "Copied!";
            copyBtn.classList.add("copied");
            setTimeout(function() {
              copyBtn.textContent = "Copy";
              copyBtn.classList.remove("copied");
            }, 1500);
          });
        });
        var header = cell.querySelector(".aihydro-cell-header, .cell-header");
        var runEl = cell.querySelector(".aihydro-run, .aihydro-standalone-pill");
        if (header && runEl) {
          header.insertBefore(copyBtn, runEl);
        } else if (header) {
          header.appendChild(copyBtn);
        } else {
          var src = cell.querySelector(".aihydro-source");
          if (src) src.parentNode.insertBefore(copyBtn, src);
        }
      }

      // ── Ask AI-Hydro / Explain this error ───────────────────────────
      // Each posts the cell id only. The shell asks the learner to confirm, and the host decides
      // what the agent receives (the code that ran, its error and output), never this page.
      var cellLang = (cell.getAttribute("data-language") || "python").toLowerCase();
      var askId = cellId(cell);
      if (!isStandalone && askId && (cellLang === "python" || cellLang === "py") && !cell.querySelector(".aihydro-ask")) {
        var askBtn = document.createElement("button");
        askBtn.type = "button";
        askBtn.className = "aihydro-ask";
        askBtn.textContent = "Ask AI-Hydro";
        askBtn.setAttribute("aria-label", "Ask AI-Hydro about cell " + askId);
        askBtn.addEventListener("click", function(e) {
          e.stopPropagation();
          postToParent(artifactPayload({ type: "artifact/askCell", cellId: askId }));
        });
        var explainBtn = document.createElement("button");
        explainBtn.type = "button";
        explainBtn.className = "aihydro-explain-error";
        explainBtn.textContent = "Explain this error";
        explainBtn.setAttribute("aria-label", "Explain the error in cell " + askId);
        explainBtn.hidden = cell.getAttribute("data-aihydro-cell-status") !== "error";
        explainBtn.addEventListener("click", function(e) {
          e.stopPropagation();
          postToParent(artifactPayload({ type: "artifact/explainCell", cellId: askId }));
        });
        var askHeader = cell.querySelector(".aihydro-cell-header, .cell-header");
        var askBefore = cell.querySelector(".aihydro-run, .aihydro-standalone-pill");
        if (askHeader && askBefore) {
          askHeader.insertBefore(explainBtn, askBefore);
          askHeader.insertBefore(askBtn, explainBtn);
        } else if (askHeader) {
          askHeader.appendChild(askBtn);
          askHeader.appendChild(explainBtn);
        }
      }

      // ── Output copy button ──────────────────────────────────────────
      var outputEl = cell.querySelector(".aihydro-output");
      ensureStatusNode(cell);
      if (outputEl && !outputEl.parentElement.classList.contains("aihydro-output-wrap")) {
        var wrap = document.createElement("div");
        wrap.className = "aihydro-output-wrap";
        outputEl.parentNode.insertBefore(wrap, outputEl);
        wrap.appendChild(outputEl);
        var copyOutBtn = document.createElement("button");
        copyOutBtn.type = "button";
        copyOutBtn.className = "aihydro-copy-output";
        copyOutBtn.textContent = "Copy output";
        copyOutBtn.addEventListener("click", function(e) {
          e.stopPropagation();
          var text = (outputEl.textContent || "").trim();
          if (!text || text === "(no output yet)") return;
          navigator.clipboard.writeText(text).then(function() {
            copyOutBtn.textContent = "Copied!";
            copyOutBtn.classList.add("copied");
            setTimeout(function() {
              copyOutBtn.textContent = "Copy output";
              copyOutBtn.classList.remove("copied");
            }, 1500);
          });
        });
        wrap.appendChild(copyOutBtn);
      }
    });
    scanCells();
  }

  window.addEventListener("message", function(event) {
    var msg = event.data;
    if (!msg) return;
    if (msg.type === "artifact/vendorLibraryResult") {
      var waiting = vendorPending[msg.requestId];
      if (!waiting) return;
      delete vendorPending[msg.requestId];
      clearTimeout(waiting.timer);
      if (msg.status === "ok" && typeof msg.source === "string") waiting.resolve(msg.source);
      else waiting.reject(new Error(msg.error || "vendor library unavailable"));
      return;
    }
    if (msg.type === "artifact/runCodeResult") {
      // A returned result proves the kernel is up; later runs skip the warming hint.
      window.__aihydroKernelWarmed = true;
      var targetId = msg.cellId || "";
      var failed = msg.status === "error" || !!msg.error ||
        (msg.outputs || []).some(function(o) { return o.type === "error"; });
      document.querySelectorAll(".aihydro-cell").forEach(function(cell) {
        var cid = cellId(cell);
        if (targetId && cid !== targetId) return;
        var output = cell.querySelector(".aihydro-output");
        if (!output || output.dataset.aihydroAwaiting !== "1") {
          if (!targetId) return;
        }
        output.dataset.aihydroAwaiting = "";
        cell.setAttribute("data-aihydro-cell-status", failed ? "error" : "done");
        syncExplainButton(cell);
        setRunButtonBusy(cell, false);
        renderOutputs(output, msg);
      });
      var legacyOut = document.getElementById("pythonOutput");
      if (legacyOut && (!targetId || !document.querySelector('[data-aihydro-cell-id="' + targetId + '"]'))) {
        legacyOut.textContent = "AI-Hydro Python Result:\\n\\n" + formatLegacy(msg);
        if (msg.images && msg.images.length) renderImages(legacyOut, msg.images);
      }
      if (runAllQueue) runAllQueue.onResult(msg);
      return;
    }
    if (msg.type === "artifact/stateRestore") {
      applyRestoredState(msg.state || {});
      return;
    }
    if (msg.type !== "artifact/command") return;
    if (msg.command === "runCell") runCellById(msg.cellId || focusedCellId);
    if (msg.command === "runAll") startRunAll();
    if (msg.command === "clearOutputs") clearAllOutputs();
    if (msg.command === "rescan") scanCells();
    if (msg.command === "resetState") {
      resetModuleStateToDefaults();
      persistModuleState();
    }
    if (msg.command === "copyState") {
      try { navigator.clipboard.writeText(JSON.stringify(moduleStateBag, null, 2)); } catch(_){}
    }
  });

  function startRunAll() {
    var cells = pythonCells();
    var idx = 0;
    runAllQueue = {
      onResult: function(result) {
        if (result && result.status === "interrupted") {
          // Stop means stop: do not carry on with the remaining cells.
          runAllQueue = null;
          postToParent(artifactPayload({ type: "artifact/runAllComplete" }));
          return;
        }
        idx++;
        if (idx >= cells.length) {
          runAllQueue = null;
          postToParent(artifactPayload({ type: "artifact/runAllComplete" }));
          return;
        }
        postToParent(artifactPayload({
          type: "artifact/runAllProgress",
          current: idx + 1, total: cells.length
        }));
        requestPythonRun(cells[idx]);
      }
    };
    if (cells.length === 0) { runAllQueue = null; return; }
    postToParent(artifactPayload({
      type: "artifact/runAllProgress",
      current: 1, total: cells.length
    }));
    requestPythonRun(cells[0]);
  }

  // -------------------------------------------------------------------
  //  window.aihydro — opt-in helper API for module authors.
  //  All helpers are pure DOM; no kernel dependency.
  // -------------------------------------------------------------------
  var api = {
    isStandalone: isStandalone,

    /**
     * Bind an input element to a cell's parameter slot.
     *   aihydro.bindParam({ from: '#slope', cellId: 'twi-cell', name: 'slope', autorun: true })
     * The cell's <pre class="aihydro-source"> is treated as a template with
     * {{name}} placeholders that get re-substituted on every input change.
     */
    bindParam: function(opts) {
      if (!opts || !opts.cellId || !opts.name) return;
      var input = typeof opts.from === "string" ? document.querySelector(opts.from) : opts.from;
      var cell = document.querySelector('[data-aihydro-cell-id="' + opts.cellId + '"]');
      if (!input || !cell) return;
      cell.__aihydroParams = cell.__aihydroParams || {};
      var key = stateKey(opts.cellId, opts.name);
      var binding = { input: input, cellId: opts.cellId, name: opts.name, key: key, defaultValue: input.value, sync: null };
      var sync = function() {
        cell.__aihydroParams[opts.name] = input.value;
        moduleStateBag[key] = input.value;
        applyParamsToCell(cell);
        // live-update any <span data-aihydro-mirror="name"> labels
        document.querySelectorAll('[data-aihydro-mirror="' + opts.name + '"]').forEach(function(el){
          el.textContent = input.value;
        });
        if (opts.onChange) try { opts.onChange(input.value); } catch(_){}
        if (opts.autorun) {
          clearTimeout(cell.__aihydroAutorun);
          cell.__aihydroAutorun = setTimeout(function() { runCellById(opts.cellId); }, 250);
        }
      };
      binding.sync = sync;
      boundInputs.push(binding);
      function emitParamChanged() {
        if (!opts.notifyHostOnChange) return;
        var rawVal = input.value;
        var paramValueJson;
        if (input.type === "range" || input.type === "number") {
          var n = parseFloat(rawVal);
          paramValueJson = isNaN(n) ? JSON.stringify(rawVal) : String(n);
        } else {
          paramValueJson = JSON.stringify(rawVal);
        }
        postToParent(artifactPayload({
          type: "artifact/paramChanged",
          paramName: opts.name,
          paramValueJson: paramValueJson,
          cellId: opts.cellId
        }));
      }
      input.addEventListener("input", function() { sync(); persistModuleState(); emitParamChanged(); });
      input.addEventListener("change", function() { sync(); persistModuleState(); emitParamChanged(); });
      // Restore a persisted value if the host already sent one for this key.
      if (pendingRestore && Object.prototype.hasOwnProperty.call(pendingRestore, key)) {
        input.value = pendingRestore[key];
      }
      sync();
    },

    /** Wire a multiple-choice quiz block.
     *   <div class="aihydro-question" data-aihydro-answer="b"> ... </div>
     *   aihydro.quiz(); // auto-wires all such blocks
     */
    quiz: function(rootSelector) {
      var roots = rootSelector
        ? document.querySelectorAll(rootSelector)
        : document.querySelectorAll(".aihydro-question[data-aihydro-answer]");
      roots.forEach(function(root) {
        if (root.dataset.aihydroWired === "1") return;
        root.dataset.aihydroWired = "1";
        var answer = root.getAttribute("data-aihydro-answer");
        var feedback = root.querySelector(".aihydro-feedback");
        root.querySelectorAll(".aihydro-choice").forEach(function(btn) {
          btn.addEventListener("click", function() {
            var choice = btn.getAttribute("data-aihydro-choice");
            var correct = choice === answer;
            root.querySelectorAll(".aihydro-choice").forEach(function(b){ b.removeAttribute("data-aihydro-state"); });
            btn.setAttribute("data-aihydro-state", correct ? "correct" : "incorrect");
            if (feedback) {
              feedback.textContent = correct
                ? (btn.getAttribute("data-aihydro-success") || "Correct.")
                : (btn.getAttribute("data-aihydro-explain") || "Not quite — try again.");
            }
            // Report checkpoint result to the host so course progress can advance.
            postToParent(artifactPayload({
              type: "artifact/quizComplete",
              quizId: root.id || "",
              passed: correct,
              score: correct ? 1 : 0,
              total: 1
            }));
          });
        });
      });
    },

    /** Wire reveal/details blocks (no-op for native <details>, but normalises class). */
    reveal: function(rootSelector) {
      var roots = rootSelector
        ? document.querySelectorAll(rootSelector)
        : document.querySelectorAll(".aihydro-reveal");
      roots.forEach(function(d) {
        if (d.tagName !== "DETAILS") {
          // promote a div into details-like structure
          d.setAttribute("tabindex", "0");
          var summary = d.querySelector(".aihydro-reveal-summary");
          var body = d.querySelector(".aihydro-reveal-body");
          if (summary && body) {
            body.hidden = !d.hasAttribute("data-aihydro-open");
            summary.addEventListener("click", function() { body.hidden = !body.hidden; });
          }
        }
      });
    },

    /** Scroll-driven step progression. Calls onStep(stepEl, index) as each enters the viewport. */
    scrolly: function(stepSelector, onStep) {
      var steps = Array.prototype.slice.call(document.querySelectorAll(stepSelector));
      if (!steps.length || typeof IntersectionObserver === "undefined") return;
      var obs = new IntersectionObserver(function(entries) {
        entries.forEach(function(entry) {
          if (entry.isIntersecting) {
            var i = steps.indexOf(entry.target);
            steps.forEach(function(s, j) {
              s.setAttribute("data-aihydro-status", j < i ? "done" : j === i ? "active" : "");
            });
            if (onStep) try { onStep(entry.target, i); } catch(_) {}
          }
        });
      }, { threshold: 0.55 });
      steps.forEach(function(s) { obs.observe(s); });
    },

    /**
     * Animation timeline: play / pause / step / scrub over N frames.
     *   aihydro.timeline({ mount: '#tl', steps: 60, autoplay: true, fps: 12,
     *     onTick: function(i, t){ ... },          // t in [0,1]
     *     cellId: 'sim-cell', param: 'frame' });   // optional: drive a bindParam slot
     * Returns { play, pause, toggle, seek, destroy }. Respects reduced-motion
     * (no autoplay; user steps manually).
     */
    timeline: function(opts) {
      opts = opts || {};
      var mount = typeof opts.mount === "string" ? document.querySelector(opts.mount) : opts.mount;
      if (!mount) return null;
      var steps = Math.max(1, parseInt(opts.steps, 10) || 60);
      var fps = Math.max(1, parseInt(opts.fps, 10) || 12);
      var loop = opts.loop !== false;
      var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      var i = 0, timer = null;
      var bar = document.createElement("div");
      bar.className = "aihydro-timeline";
      var playBtn = document.createElement("button");
      playBtn.type = "button"; playBtn.className = "aihydro-tl-btn"; playBtn.textContent = "\\u25b6";
      var stepBtn = document.createElement("button");
      stepBtn.type = "button"; stepBtn.className = "aihydro-tl-btn"; stepBtn.textContent = "\\u29d0";
      var scrub = document.createElement("input");
      scrub.type = "range"; scrub.min = "0"; scrub.max = String(steps - 1); scrub.value = "0";
      scrub.className = "aihydro-tl-scrub";
      bar.appendChild(playBtn); bar.appendChild(stepBtn); bar.appendChild(scrub);
      mount.appendChild(bar);
      function tick(idx) {
        i = ((idx % steps) + steps) % steps;
        scrub.value = String(i);
        var t = steps > 1 ? i / (steps - 1) : 0;
        if (opts.cellId && opts.param) {
          var cell = document.querySelector('[data-aihydro-cell-id="' + opts.cellId + '"]');
          if (cell) {
            cell.__aihydroParams = cell.__aihydroParams || {};
            cell.__aihydroParams[opts.param] = String(i);
            applyParamsToCell(cell);
            clearTimeout(cell.__aihydroAutorun);
            cell.__aihydroAutorun = setTimeout(function(){ runCellById(opts.cellId); }, 80);
          }
        }
        if (opts.onTick) try { opts.onTick(i, t); } catch(_){}
      }
      function pause() { if (timer) { clearInterval(timer); timer = null; } playBtn.textContent = "\\u25b6"; }
      function play() {
        if (timer) return;
        playBtn.textContent = "\\u275a\\u275a";
        timer = setInterval(function() {
          if (i + 1 >= steps && !loop) { tick(i); pause(); return; }
          tick(i + 1);
        }, Math.round(1000 / fps));
      }
      playBtn.addEventListener("click", function(){ timer ? pause() : play(); });
      stepBtn.addEventListener("click", function(){ pause(); tick(i + 1); });
      scrub.addEventListener("input", function(){ pause(); tick(parseInt(scrub.value, 10) || 0); });
      tick(0);
      if (opts.autoplay && !reduce) play();
      return {
        play: play, pause: pause, toggle: function(){ timer ? pause() : play(); },
        seek: function(n){ pause(); tick(n); }, destroy: function(){ pause(); bar.remove(); }
      };
    },

    /**
     * Before/after wipe slider over an .aihydro-compare block with two children
     * (figures, canvases or images). The first child is "before", second "after".
     *   <div class="aihydro-compare"><img ...><img ...></div>
     *   aihydro.compare('.aihydro-compare');
     */
    compare: function(selector) {
      var roots = document.querySelectorAll(selector || ".aihydro-compare");
      roots.forEach(function(root) {
        if (root.dataset.aihydroWired === "1") return;
        var kids = root.children;
        if (kids.length < 2) return;
        root.dataset.aihydroWired = "1";
        root.style.position = "relative";
        var after = kids[1];
        after.style.position = "absolute";
        after.style.top = "0"; after.style.left = "0"; after.style.width = "100%"; after.style.height = "100%";
        after.style.clipPath = "inset(0 0 0 50%)";
        var handle = document.createElement("div");
        handle.className = "aihydro-compare-handle";
        var range = document.createElement("input");
        range.type = "range"; range.min = "0"; range.max = "100"; range.value = "50";
        range.className = "aihydro-compare-range";
        range.setAttribute("aria-label", (root.getAttribute("aria-label") || "Compare before and after").slice(0, 120));
        function apply() {
          var v = parseInt(range.value, 10) || 0;
          after.style.clipPath = "inset(0 0 0 " + v + "%)";
          handle.style.left = v + "%";
        }
        range.addEventListener("input", apply);
        root.appendChild(handle); root.appendChild(range);
        apply();
      });
    },

    /**
     * requestAnimationFrame simulation loop over a <canvas data-aihydro-sim>.
     *   aihydro.sim({ canvas: '#c', step: function(ctx, t, p){ ... },
     *     params: function(){ return { rain: +rainSlider.value }; }, autoplay: true });
     * step receives (ctx, elapsedSeconds, params). Reduced-motion → no autoplay
     * but a one-shot render still runs so the canvas isn't blank.
     */
    sim: function(opts) {
      opts = opts || {};
      var canvas = typeof opts.canvas === "string" ? document.querySelector(opts.canvas) : opts.canvas;
      if (!canvas || !canvas.getContext) return null;
      var ctx = canvas.getContext("2d");
      var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      var raf = null, start = 0;
      function frame(now) {
        if (!start) start = now;
        var t = (now - start) / 1000;
        var p = opts.params ? (typeof opts.params === "function" ? opts.params() : opts.params) : {};
        if (opts.step) try { opts.step(ctx, t, p); } catch(_){}
        raf = requestAnimationFrame(frame);
      }
      function play() { if (!raf) { start = 0; raf = requestAnimationFrame(frame); } }
      function stop() { if (raf) { cancelAnimationFrame(raf); raf = null; } }
      if (opts.autoplay && !reduce) { play(); } else if (opts.step) {
        var p0 = opts.params ? (typeof opts.params === "function" ? opts.params() : opts.params) : {};
        try { opts.step(ctx, 0, p0); } catch(_){}
      }
      return { play: play, stop: stop, toggle: function(){ raf ? stop() : play(); } };
    },

    /**
     * Branded Plotly wrapper. Lazy-loads the Plotly build vendored with the extension (see
     * loadVendorLibrary); a CDN is only a fallback for documents opened outside the host.
     *   aihydro.plot({ mount: '#chart', data: [...], layout: {...} });
     * Applies the theme palette (CVD-checked series, token-driven axes/fonts) unless overridden in layout; re-themes on host theme change.
     */
    plot: function(spec) {
      spec = spec || {};
      var mount = typeof spec.mount === "string" ? document.querySelector(spec.mount) : spec.mount;
      if (!mount) return;
      var authorLayout = spec.layout || {};
      function themePatch() {
        var axis = themeColor("--hy-axis");
        var patch = {
          "font.color": themeColor("--hy-fg"),
          colorway: themeSeries()
        };
        ["xaxis", "yaxis"].forEach(function(ax) {
          patch[ax + ".gridcolor"] = axis;
          patch[ax + ".linecolor"] = axis;
          patch[ax + ".tickcolor"] = axis;
          patch[ax + ".zerolinecolor"] = axis;
        });
        return patch;
      }
      function authorSets(path) {
        var o = authorLayout, parts = path.split(".");
        for (var i = 0; i < parts.length; i++) {
          if (!o || typeof o !== "object" || !(parts[i] in o)) return false;
          o = o[parts[i]];
        }
        return true;
      }
      function unsetThemeKeys() {
        var patch = themePatch(), out = {};
        Object.keys(patch).forEach(function(k) { if (!authorSets(k)) out[k] = patch[k]; });
        return out;
      }
      var base = unsetThemeKeys();
      var brandLayout = {
        paper_bgcolor: "rgba(0,0,0,0)", plot_bgcolor: "rgba(0,0,0,0)",
        font: { color: base["font.color"], family: "Nunito, system-ui, sans-serif" },
        colorway: base.colorway,
        xaxis: { gridcolor: base["xaxis.gridcolor"], gridwidth: 0.5, linecolor: base["xaxis.linecolor"], tickcolor: base["xaxis.tickcolor"], zerolinecolor: base["xaxis.zerolinecolor"] },
        yaxis: { gridcolor: base["yaxis.gridcolor"], gridwidth: 0.5, linecolor: base["yaxis.linecolor"], tickcolor: base["yaxis.tickcolor"], zerolinecolor: base["yaxis.zerolinecolor"] },
        margin: { t: 36, r: 16, b: 40, l: 48 }
      };
      var layout = Object.assign({}, brandLayout, authorLayout);
      // Merge one level so an author's xaxis/yaxis/font keeps its own keys and still gets ours.
      ["font", "xaxis", "yaxis"].forEach(function(k) {
        if (authorLayout[k] && typeof authorLayout[k] === "object") layout[k] = Object.assign({}, brandLayout[k], authorLayout[k]);
      });
      var config = Object.assign({ displayModeBar: false, responsive: true }, spec.config || {});
      function draw() {
        window.Plotly.newPlot(mount, spec.data || [], layout, config);
        // Re-theme in place when the host theme changes (no replot, no data loss).
        onThemeChange(function() {
          try { window.Plotly.relayout(mount, unsetThemeKeys()); } catch(_) {}
        });
      }
      if (window.Plotly) { draw(); return; }
      loadVendorLibrary("plotly", "https://cdn.plot.ly/plotly-2.35.2.min.js").then(draw, function() {});
    },

    /**
     * 3D / manipulable scene over a <canvas data-aihydro-scene3d>. Lazy-loads the
     * three.js build vendored with the extension (CDN only as a fallback outside the host) and hands the author a
     * branded scene/camera/renderer with OrbitControls so terrain, DEM/TWI
     * surfaces and watershed flythroughs are draggable.
     *
     *   aihydro.scene3d({ canvas: '#terrain', dem: grid2d, fallback: '#terrain-poster', setup: function(ctx){ ... } });
     *
     * ctx = { THREE, scene, camera, renderer, controls, canvas, dem, pixelRatio, invalidate, stop, dispose }.
     * Returns a promise resolving to that ctx (or null if there is no canvas or WebGL/three.js is unavailable;
     * the page's fallback poster/message is then shown instead of a blank canvas).
     *
     * Contract for authors:
     *   - The canvas is drawn ON DEMAND (controls change, resize, ctx.invalidate()), not every frame. Call
     *     ctx.invalidate() after changing the scene. Pass onFrame or autoRotate for continuous animation;
     *     under prefers-reduced-motion those stop, but dragging still redraws.
     *   - setup(ctx) must build the scene purely from the payload (opts.dem and the like). After a lost WebGL
     *     context the helper builds a fresh renderer on a fresh canvas and runs setup again.
     *   - Fallback: opts.fallback (selector or element), the canvas's data-fallback="#id", an element after the
     *     canvas marked data-aihydro-scene3d-fallback, or data-poster="url". Declare it in markup so it also
     *     shows in untrusted (static) mode; it is hidden after the first drawn frame.
     *   - Renderer, geometries, materials and textures are disposed when the canvas leaves the page, on pagehide,
     *     or on ctx.dispose(). Calling scene3d again on the same canvas replaces the earlier scene.
     *   - The stage colour follows the host theme while scene.background is still the object the bridge
     *     set; assign your own in setup() (or pass keepBackground: true) and it is left alone. A theme
     *     change redraws the canvas, and opts.onThemeChange(ctx, kind) runs first so you can recolour.
     *   - A call superseded by a later call on the same canvas resolves null.
     *   - After a context loss, or a repeated call, the canvas element may be REPLACED by a clone. Always use
     *     ctx.canvas, never an element reference you kept from before.
     */
    scene3d: function(opts) {
      opts = opts || {};
      var canvas = typeof opts.canvas === "string"
        ? document.querySelector(opts.canvas)
        : (opts.canvas || document.querySelector("canvas[data-aihydro-scene3d]"));
      if (!canvas) return Promise.resolve(null);
      // A second call on the same canvas (a cell re-run, or two calls in quick succession) supersedes the
      // first. The handle is set synchronously, before the async library load, so the later call always wins.
      // The earlier instance is released WITHOUT forcing context loss: a lost context stays attached to its
      // canvas and the new renderer would find it dead.
      var superseded = false, releaseNow = null;
      var handle = { release: function() { superseded = true; if (releaseNow) releaseNow(); } };
      if (canvas.__aihydroScene3d) { try { canvas.__aihydroScene3d.release(); } catch(_){} }
      canvas.__aihydroScene3d = handle;
      var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      // Reduced motion stops auto-rotation and animation only; user drags still redraw.
      var animating = !!(opts.onFrame || opts.autoRotate) && !reduce;
      // r128 is the last three.js release that ships the legacy UMD
      // examples/js/controls/OrbitControls.js alongside build/three.min.js.
      // Later releases moved OrbitControls to ESM-only (examples/jsm/).
      var THREE_URL = "https://cdn.jsdelivr.net/npm/three@0.128.0/build/three.min.js";
      var ORBIT_URL = "https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js";
      function ensureThree() {
        if (window.THREE && window.THREE.OrbitControls) return Promise.resolve();
        var p = window.THREE ? Promise.resolve() : loadVendorLibrary("three", THREE_URL);
        return p.then(function() {
          // OrbitControls is optional — if it fails, the scene still renders
          // without drag-orbit rather than failing entirely.
          if (window.THREE.OrbitControls) return Promise.resolve();
          return loadVendorLibrary("three-orbit", ORBIT_URL).catch(function() {});
        });
      }
      function disposeMaterial(m) {
        for (var k in m) { var v = m[k]; if (v && v.isTexture && v.dispose) v.dispose(); }
        if (m.dispose) m.dispose();
      }
      function disposeScene(root) {
        if (!root) return;
        if (root.background && root.background.isTexture) root.background.dispose();
        root.traverse(function(o) {
          if (o.geometry && o.geometry.dispose) o.geometry.dispose();
          var m = o.material;
          if (m) (Array.isArray(m) ? m : [m]).forEach(disposeMaterial);
        });
      }
      var UNAVAILABLE = "3D view unavailable: WebGL could not be started in this panel.";
      return ensureThree().then(function() {
        if (superseded) return null;
        // The earlier scene on this canvas was released while its context was lost and never rebuilt. A lost
        // context stays attached to its canvas, so continue on a fresh clone (as recover() does).
        if (canvas.__aihydroScene3dLost) {
          var stale = canvas, clone = stale.cloneNode(false);
          if (stale.parentNode) stale.parentNode.replaceChild(clone, stale);
          delete stale.__aihydroScene3d; delete stale.__aihydroScene3dLost;
          canvas = clone;
          canvas.__aihydroScene3d = handle;
        }
        var THREE = window.THREE;
        var ctx = { THREE: THREE, scene: null, camera: null, renderer: null, controls: null, canvas: canvas,
          dem: opts.dem, pixelRatio: 1, rebuilds: 0 };
        var disposed = false, lost = false, raf = null, onScreen = true, shown = false;
        var bridgeBg = null, offTheme = null;
        var ro = null, io = null, mo = null;
        function onPageHide() { dispose(true); }
        // Never above 2: a 3x display would draw 9 pixels per CSS pixel for no visible gain.
        function pixelRatio() { return Math.min(window.devicePixelRatio || 1, 2); }
        function canvasSize() { return { w: canvas.clientWidth || 480, h: canvas.clientHeight || 320 }; }
        function schedule() { if (raf === null && !disposed && !lost) raf = requestAnimationFrame(frame); }
        function cancel() { if (raf !== null) { cancelAnimationFrame(raf); raf = null; } }
        function onLost(e) { e.preventDefault(); lost = true; cancel(); }
        function onRestored() { if (lost && !document.hidden) recover(); }
        function build() {
          var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
          var gl = renderer.getContext && renderer.getContext();
          if (!gl || (gl.isContextLost && gl.isContextLost())) {
            try { renderer.dispose(); } catch(_){}
            throw new Error("no webgl context");
          }
          ctx.pixelRatio = pixelRatio();
          renderer.setPixelRatio(ctx.pixelRatio);
          var sz = canvasSize();
          renderer.setSize(sz.w, sz.h, false);
          var scene = new THREE.Scene();
          // The bridge owns scene.background only while it is the object set here. If a lesson's setup (or
          // later code) assigns its own, the bridge leaves it alone on theme changes, so a fixed plate
          // cannot race the bridge's repaint.
          bridgeBg = new THREE.Color(themeColor("--hy-stage"));
          scene.background = bridgeBg;
          var camera = new THREE.PerspectiveCamera(55, sz.w / sz.h, 0.1, 1000);
          camera.position.set(3, 3, 5);
          // White lights: coloured lights tint the colour map and misreport the data.
          scene.add(new THREE.AmbientLight(0xffffff, 0.6));
          var key = new THREE.DirectionalLight(0xffffff, 0.8);
          key.position.set(5, 10, 7);
          scene.add(key);
          var controls = null;
          try {
            controls = THREE.OrbitControls ? new THREE.OrbitControls(camera, renderer.domElement) : null;
            if (controls) {
              controls.enableDamping = true; controls.dampingFactor = 0.08;
              if (opts.autoRotate && !reduce) controls.autoRotate = true;
              if (controls.addEventListener) controls.addEventListener("change", schedule);
            }
          } catch (e) {
            try { renderer.dispose(); } catch(_){}
            throw e;
          }
          ctx.scene = scene; ctx.camera = camera; ctx.renderer = renderer; ctx.controls = controls; ctx.canvas = canvas;
          canvas.addEventListener("webglcontextlost", onLost, false);
          canvas.addEventListener("webglcontextrestored", onRestored, false);
          if (opts.setup) try { opts.setup(ctx); } catch(_){}
        }
        // Frees GPU resources. forceLoss is for the final teardown only: a rebuild after a lost context
        // swaps in a fresh canvas instead, because a lost context stays attached to its canvas.
        function teardownGraphics(forceLoss) {
          cancel();
          canvas.removeEventListener("webglcontextlost", onLost, false);
          canvas.removeEventListener("webglcontextrestored", onRestored, false);
          try { if (ctx.controls) { if (ctx.controls.removeEventListener) ctx.controls.removeEventListener("change", schedule); ctx.controls.dispose(); } } catch(_){}
          try { disposeScene(ctx.scene); } catch(_){}
          try { if (ctx.renderer) { ctx.renderer.dispose(); if (forceLoss && ctx.renderer.forceContextLoss) ctx.renderer.forceContextLoss(); } } catch(_){}
          ctx.scene = ctx.camera = ctx.renderer = ctx.controls = null;
        }
        function frame() {
          raf = null;
          if (disposed || lost || !ctx.renderer) return;
          if (!canvas.isConnected) { dispose(true); return; }
          if (!onScreen || document.hidden) return;
          var moving = false;
          if (ctx.controls) { try { moving = ctx.controls.update() === true; } catch(_){} }
          if (animating && opts.onFrame) try { opts.onFrame(ctx); } catch(_){}
          try { ctx.renderer.render(ctx.scene, ctx.camera); } catch(_){ return; }
          if (!shown) { shown = true; s3dHideFallback(canvas, opts.fallback); }
          // Damping keeps moving after release, so keep drawing until update() reports no change.
          if (animating || moving) schedule();
        }
        function onResize() {
          if (disposed || !ctx.renderer) return;
          if (!canvas.isConnected) { dispose(true); return; }
          var sz = canvasSize();
          ctx.pixelRatio = pixelRatio();
          ctx.renderer.setPixelRatio(ctx.pixelRatio);
          ctx.renderer.setSize(sz.w, sz.h, false);
          ctx.camera.aspect = sz.w / sz.h;
          ctx.camera.updateProjectionMatrix();
          schedule();
        }
        function observe() {
          if (ro) ro.disconnect();
          if (io) io.disconnect();
          if (typeof ResizeObserver !== "undefined") { ro = ro || new ResizeObserver(onResize); ro.observe(canvas); }
          if (typeof IntersectionObserver !== "undefined") {
            io = io || new IntersectionObserver(function(entries) {
              onScreen = entries[entries.length - 1].isIntersecting;
              if (onScreen) schedule();
            });
            io.observe(canvas);
          }
        }
        function fail(message) {
          var c = canvas;
          dispose(false); // also detaches the visibility/pagehide listeners and the observers
          s3dShowFallback(c, opts.fallback, message);
        }
        // Hidden webviews often never fire webglcontextrestored (same lesson as MapView.tsx), so a lost
        // context is also rebuilt when the panel becomes visible again.
        function recover() {
          if (disposed) return;
          teardownGraphics(false);
          var old = canvas, fresh = old.cloneNode(false);
          if (old.parentNode) old.parentNode.replaceChild(fresh, old);
          delete old.__aihydroScene3d;
          canvas = fresh;
          canvas.__aihydroScene3d = handle;
          lost = false;
          ctx.rebuilds += 1;
          try { build(); observe(); watchParent(); schedule(); } catch(_) { fail(UNAVAILABLE); }
        }
        function contextIsLost() {
          if (lost) return true;
          try { var gl = ctx.renderer && ctx.renderer.getContext(); return !!(gl && gl.isContextLost && gl.isContextLost()); } catch(_) { return false; }
        }
        function onVisibility() {
          if (disposed || document.hidden) return;
          if (!canvas.isConnected) { dispose(true); return; }
          if (contextIsLost()) recover(); else schedule();
        }
        // Final teardown. forceLoss frees the GPU context (detach, pagehide, explicit ctx.dispose()); a
        // re-init on the same canvas passes false so the canvas keeps a usable context.
        function dispose(forceLoss) {
          if (disposed) return;
          disposed = true;
          document.removeEventListener("visibilitychange", onVisibility);
          window.removeEventListener("pagehide", onPageHide);
          if (ro) ro.disconnect();
          if (io) io.disconnect();
          if (mo) mo.disconnect();
          if (offTheme) { offTheme(); offTheme = null; }
          teardownGraphics(forceLoss === true);
          try { if (canvas.__aihydroScene3d === handle) delete canvas.__aihydroScene3d; } catch(_){}
        }
        // A re-rendered cell removes the canvas without telling us. Watching only the canvas's parent
        // (direct children, no subtree) keeps this cheap on busy pages; removal of an ancestor is caught by
        // the isConnected checks in frame(), onResize() and onVisibility().
        function watchParent() {
          if (typeof MutationObserver === "undefined" || !canvas.parentNode) return;
          if (mo) mo.disconnect();
          mo = mo || new MutationObserver(function() { if (!canvas.isConnected) dispose(true); });
          mo.observe(canvas.parentNode, { childList: true });
        }
        build();
        observe();
        // Stage follows the host theme; authors that draw their own lines get opts.onThemeChange(ctx, kind).
        // Under render-on-demand nothing repaints by itself, so the handler schedules a redraw. It reads
        // ctx.scene at call time, so it keeps working after a context-loss rebuild.
        offTheme = onThemeChange(function(kind) {
          if (disposed || !ctx.scene) return;
          if (!opts.keepBackground && bridgeBg && ctx.scene.background === bridgeBg) bridgeBg.set(themeColor("--hy-stage"));
          if (opts.onThemeChange) try { opts.onThemeChange(ctx, kind); } catch(_){}
          schedule();
        });
        document.addEventListener("visibilitychange", onVisibility);
        window.addEventListener("pagehide", onPageHide);
        watchParent();
        releaseNow = function() {
          // Remember an unrecovered loss so the superseding call starts on a fresh canvas.
          var wasLost = contextIsLost(), c = canvas;
          dispose(false);
          if (wasLost) c.__aihydroScene3dLost = true;
        };
        ctx.invalidate = schedule;
        ctx.stop = function() { animating = false; cancel(); };
        ctx.dispose = function() { dispose(true); };
        schedule();
        return ctx;
      }).catch(function() {
        if (canvas.__aihydroScene3d === handle) delete canvas.__aihydroScene3d;
        if (superseded) return null;
        s3dShowFallback(canvas, opts.fallback, UNAVAILABLE);
        return null;
      });
    },

    /**
     * Rewrite a cell's source code programmatically and optionally run it.
     * Use this instead of {{}} template tokens — it works with all installed versions.
     *
     *   aihydro.rewriteCell('twi-point', function() {
     *     return 'import math\nx = ' + slider.value + '\nprint(x)';
     *   });
     *   aihydro.rewriteCell('twi-point', function(prev) { return prev + '\nprint("done")'; }, true);
     */
    rewriteCell: function(cellId, codeFn, autorun) {
      var cell = document.querySelector('[data-aihydro-cell-id="' + cellId + '"]');
      if (!cell) return;
      var src = cell.querySelector(".aihydro-source");
      if (!src) return;
      var newCode = codeFn(src.textContent || "");
      src.textContent = newCode;
      if (autorun) {
        clearTimeout(cell.__aihydroAutorun);
        cell.__aihydroAutorun = setTimeout(function() { runCellById(cellId); }, 250);
      }
    },

    /**
     * Host theme for charts and scenes: aihydro.theme.kind() is light|dark|hc-dark|hc-light,
     * color("--hy-axis") reads the computed token, onChange(cb) calls cb(kind) on a theme change.
     */
    theme: { kind: themeKind, color: themeColor, series: themeSeries, onChange: onThemeChange },

    /** Programmatic cell control for advanced authors. */
    runCell: function(id) { runCellById(id); },
    rescan: function() { scanCells(); }
  };
  window.aihydro = api;

  function wireRadioQuiz() {
    document.querySelectorAll('[id$="SubmitBtn"], .aihydro-quiz-submit').forEach(function(btn) {
      if (btn.dataset.aqWired === "1") return;
      btn.dataset.aqWired = "1";
      btn.addEventListener("click", function() {
        var quizRoot = btn.closest(".aihydro-quiz") || btn.parentElement;
        if (!quizRoot) return;
        var questions = quizRoot.querySelectorAll(".aihydro-quiz-question[data-answer]");
        var correct = 0;
        var feedbackMessages = [];
        questions.forEach(function(q) {
          q.classList.remove("aq-correct", "aq-incorrect");
          q.querySelectorAll(".aihydro-quiz-feedback").forEach(function(f) { f.setAttribute("data-show", "false"); });
          var correctIdx = parseInt(q.getAttribute("data-answer") || "-1", 10);
          var checked = q.querySelector("input[type='radio']:checked");
          if (!checked) return;
          var selectedIdx = parseInt(checked.value, 10);
          var fb = q.querySelector(".aihydro-quiz-feedback[data-fb='" + selectedIdx + "']");
          if (fb) {
            fb.setAttribute("data-show", "true");
            var feedbackText = (fb.textContent || "").trim();
            if (feedbackText) feedbackMessages.push(feedbackText);
          }
          if (selectedIdx === correctIdx) {
            q.classList.add("aq-correct"); correct++;
          } else {
            q.classList.add("aq-incorrect");
          }
        });
        var scoreEl = btn.parentElement && btn.parentElement.querySelector("#quizScore, [id$='Score']");
        if (!scoreEl) scoreEl = document.getElementById("quizScore");
        if (scoreEl) {
          scoreEl.textContent = correct + " / " + questions.length + " correct";
          if (feedbackMessages.length) {
            var feedbackAnnouncement = document.createElement("span");
            feedbackAnnouncement.className = "aihydro-sr-only";
            feedbackAnnouncement.textContent = ". Selected feedback: " + feedbackMessages.join(" ");
            scoreEl.appendChild(feedbackAnnouncement);
          }
        }
        // Report checkpoint result to the host so course progress can advance.
        var passed = questions.length > 0 && correct === questions.length;
        postToParent(artifactPayload({
          type: "artifact/quizComplete",
          quizId: quizRoot.id || "",
          passed: passed,
          score: correct,
          total: questions.length
        }));
      });
    });
  }

  function init() {
    if (isStandalone) document.documentElement.setAttribute("data-aihydro-standalone", "1");
    broadcastManifest();
    wireCells();
    api.quiz();
    api.reveal();
    api.compare();
    wireRadioQuiz();
    // Ask the host for any persisted control state; the reply re-applies it to
    // bound inputs (works whether it arrives before or after bindParam runs).
    postToParent(artifactPayload({ type: "artifact/stateRequest" }));
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
  try {
    var obs = new MutationObserver(function() { scanCells(); });
    obs.observe(document.documentElement, { childList: true, subtree: true });
  } catch (_) {}
})();</script>`
