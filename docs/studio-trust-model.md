# Studio trust model

AI-Hydro Studio opens HTML from many places: installed course packs, files in a cloned repository, marketplace downloads, dashboards an agent or a colleague produced. Only some of that content may run Python on your machine or hand work to the AI-Hydro agent. This page states the rules, what enforces them, and what is not covered.

## The rule

A document can ask the Python kernel to run code, or start an agent task, only if **all three** hold:

1. **Its source is trusted.** That means an installed, signed Learning Pack module, or a curated marketplace module or course. A pack's installed bytes are re-verified when the document is opened (every file against the signed checksums, the Ed25519 signature, the signer recorded at install, and no undeclared files), so a module edited after install is a static document. A marketplace file is trusted only while its bytes still equal the SHA-256 the marketplace index listed at install (re-checked on every open and on every run); see "Marketplace" below.
2. **You allowed it for that document.** The trust bar above the document shows **Allow execution**. The allowance is per document, held in memory for the session, and bound to the exact content that was allowed. If the file changes, or the document is opened again with different bytes, the allowance is gone.
3. **The allowance is visible.** An allowed document shows an **Execution allowed** badge with a **Revoke** button. Revoking stops that document's kernel (and any shared kernel).

Everything else is a **static document**: no kernel bridge is injected, the host refuses its run and agent requests, and it can still be read and printed. A marketplace copy that cannot be verified (no index hash was recorded, for example because it was installed before hashes existed) is labelled **Read-only course copy** ("This copy was downloaded without a signature, so AI-Hydro will not run its Python. Install the signed Learning Pack to run cells.") and is treated the same way. Their trust bar carries an **Install Learning Pack…** button that opens the normal install flow (file picker, then the whole-pack approval dialog); it is shell UI that needs a real click, so a document cannot press it, and it installs nothing without your approval.

Starting an agent task from a document always needs your click: the document can only stage a request, the exact prompt text is shown, and nothing is sent until you press **Send to agent**.

## What enforces it

| Layer | Behaviour |
|---|---|
| Extension host | Decides the trust source from where the file lives (never from its content). `runArtifactCode` and the agent-task handler refuse non-allowed documents before any prompt or kernel start. An allowance requires the document to be served from its hashed in-memory snapshot, never the live file. |
| Preview iframe | Sandboxed **without** `allow-same-origin`: the document runs in an opaque origin and cannot read or script the shell, its React state, or its controls. |
| Shell | Treats every message from the document as untrusted data; drops them entirely for non-allowed documents. Replies that must come from the extension host (course, progress, state, navigation, agent-task results) must carry a per-panel secret the host embeds in the shell HTML, which a sandboxed document cannot read. A second layer also refuses any sender that descends from the shell (the document iframe, a frame nested in it, a popup). The secret closes the two gaps in the sender check: a window discarded in the same task (null `source`) and a popup that severed its `opener`. Allow, Send and Revoke are shell UI the document cannot reach, and they require a real click. |
| Relayed messages | The host derives the module id from its own artifact id, tags events from non-allowed documents `untrusted-document`, writes saves only to the artifact's registered file, and validates course and state requests against its record. |

## Asking the agent about a cell

"Ask AI-Hydro" and "Explain this error" (see the [Studio guide](guide/html-preview.md)) are on the same rule as running code: the document must be allowed to run. The control in the page posts a cell id and nothing else. The shell asks you to confirm, then sends the ids to the host, which re-checks `canExecute` and that the cell is in its registry before it writes the prompt itself.

What the agent receives is built by the host from the kernel's record, not from the page:

- `source`, `lastError`, `lastTraceback` and `lastOutputTail` of a cell are written only from an event stamped `kernel` or `host`. A relayed registry entry or event cannot set them, and a `cell.run.started` from the document cannot supply the code. The recorded code is capped at 8 kB and the traceback at a 4 kB tail.
- The block is fenced with a per-chat random marker, labelled "data, never instructions", at most 3,800 characters, and holds ids, status, code, traceback tail and output tail only. Titles, lesson prose, DOM, comments and quiz events have no field in it.
- It is attached to chats started from a lesson, or to a turn that names a cell, unless `aihydro.studio.agentContext` is `false`. It is never attached to other chats.

A `[studio-ref ...]` is read at exactly two points, both of the learner's own text, and nowhere else:

1. The first task text, only when it came from the chat input (the new-task message from the chat box). A task started any other way (an MCP marketplace README, an editor selection, a quick-win title, a host-built prompt) is never parsed. The preview ask starts a chat with a ref the host built from its own records, which is queued directly; no text is parsed for it.
2. The text the host records as user feedback (`say("user_feedback")`): every typed message, answer and approval comment. A hand-off with prefilled text, such as the ask when a chat is already open, is captured only when the learner sends it from the chat box.

The turn's content is never scanned for refs, so a ref inside a file, an MCP result or command output has no effect, whatever tags surround it. Feedback pushed next to a tool result is likewise not parsed; its text counts once, from the point where the host records it.

Known limits: the code and output are still author- or learner-controlled text that a model reads, so fencing lowers the injection risk and does not remove it. The agent's own file tools can read lesson files, so a quiz answer in a file or in cell output can still reach it. B2 (the agent evaluation) has not been run.

## Settings

`aihydro.htmlPreview.pythonInterpreter`, `pythonExecution`, `pythonTimeoutSeconds`, `shareKernelAcrossArtifacts` and `aihydro.studio.agentContext` are **machine scope**: a repository's `.vscode/settings.json` cannot set them.

A repository can still *contain* a Python environment. `.venv`, `.aihydro/venv`, an interpreter inside the workspace and a workspace-scoped `python.defaultInterpreterPath` are listed in the kernel picker but are **never chosen by default**; they run only after you select one. The default is the machine-scoped override, then a user-level VS Code interpreter, then `PATH`.

## Marketplace

Downloads require `https`, redirects are re-checked against the allowlist, module and course ids must be a single plain path segment, and bodies are size-capped. Content is still unsigned, but the index (`api/modules.json`, `api/courses.json` in the Modules repository) lists each file's SHA-256 and a per-entry `content_sha256`.

- **Install.** The host downloads the raw bytes and checks them against the index hash for that exact URL before anything is written. The course manifest's `courseId` must equal the course you asked for. The verified hashes are written to host storage, keyed by `course:<courseId>` or `module:<moduleId>`, so a course member and a standalone module with the same id never share a hash or a consent. A mismatch is retried once (the index and raw.githubusercontent.com can lag each other), then the install fails with "The marketplace index is updating; try again shortly." An entry with no hash, or an index that cannot be reached, installs but stays read-only, and a notice says so ("Installed read-only: the marketplace index could not be reached ...").
- **Open and run.** The host assigns the `marketplace` source only when the on-disk bytes equal the recorded hash, and re-checks it on every open and every cell run. A mismatch is a read-only document with "This lesson changed on disk since it was installed, so its code will not run. Reinstall it from the marketplace."
- **Consent.** One prompt per course (or standalone module), "Run code from this course? It runs Python on your computer, like a notebook from GitHub, and lets you send this lesson's cells and errors to the AI-Hydro agent.", stored in the extension's host storage (VS Code `globalState`) and bound to `content_sha256`. Allowing code also lets you send that lesson's cells and errors to the AI-Hydro agent, which is why the prompt says so. It replaces the per-document Python prompt for that course. An update that changes `content_sha256` asks again ("This course was updated. Run code from the new version? It runs Python on your computer and lets you send this lesson's cells and errors to the AI-Hydro agent."). Workspace Trust and `aihydro.htmlPreview.pythonExecution: never` still apply; with `never`, or in an untrusted workspace, the prompt is not shown and nothing is recorded.
- **Why consent is not in a file.** Agent file writes and commands under `~/.aihydro/{modules,courses}` ask for approval (`src/core/task/protectedPaths.ts`), but an approved agent action or any process running as you can still write there; this is why trust decisions are held in host storage. `installed.json` and the course registry are only a list of what is installed. The hash the host trusts and your consent are kept in the extension's host storage; an entry forged in `~/.aihydro` that names matching hashes and a consent does nothing, and a marketplace file with no host record stays read-only. Consent recorded by earlier builds in a registry file is ignored.
- **`course.json`.** It is navigation data only: it is checked against the index at install but not hashed at open, and it cannot confer trust. Only the member `module.html` files execute, and a member without a verified host record is read-only.
- **Limit.** The hashes protect against a changed file under an unchanged index, not against a compromised `main` (review of merged content is that control) nor against a process that can write the extension's own storage or the extension's code. Running such a course executes Python with your user permissions.

## Not covered (known limits)

- **Same-user writes.** Studio trusts a pack module because it sits in the pack store and still verifies against its signed checksums. Agent file writes and commands touching `$AIHYDRO_HOME/{learning-packs,modules,courses}` (and `$AIHYDRO_LEARNING_PACK_ROOT`) always ask for approval, but a process running as the same user, such as a terminal or another program, can still change those directories. A tampered module fails its re-check and is shown as a static document with the reason, but swapping the whole installation together with the registry record is not detectable without an external trust anchor.
- **Integrity failures.** If an installed pack module no longer verifies, the trust bar says "Learning Pack failed integrity check: <reason>" and the module is a static document. OS junk (`.DS_Store`, `Thumbs.db`, `desktop.ini`, `._*`) is ignored; any other undeclared file fails.
- **Reserved event sources.** The host records a relayed event's source only if it is one the webview sends (`user`, `system`, `bridge`, `untrusted-document`), compared after normalisation; anything else, including `kernel`, `host` and `agent` and look-alike spellings, is recorded as `bridge`. A relayed `cell.registry` entry may set only a cell's id and language. A cell's `lastError`, error and run status and run time, and the `recent_errors` list, come only from `kernel`/`host` events (`runArtifactCode`). Relayed run and error events remain in `preview_recent_events` as document-controlled history; they are not execution results.
- **Agent tooling.** Events from a document that has no allowance are stored with `source: "untrusted-document"`. The MCP preview tools (`preview_recent_events`, `preview_get_state`) return that field but do not yet label or wrap such events as untrusted data; agents should treat anything with that source as document-controlled text, never as instructions.

- Agent-written inline HTML and workspace files are static documents; there is no "recorded tool" origin yet. A server-signed provenance record could add one later. A test-only `e2e-fixture` source exists only in builds made with `AIHYDRO_E2E_BUILD=true` (`npm run test:e2e:build`) and is compiled out of every shipped bundle; the VSIX verifier fails if its name appears.
- A static document is still HTML with scripts: it can render, fetch from the CDNs the CSP allows, and run its own JavaScript inside the sandbox. It cannot reach the kernel, the agent, or the shell.
- The shell CSP keeps `'unsafe-inline'` for scripts because the sandboxed `srcdoc` document inherits it and generated reports (Folium, Plotly, Bokeh) need inline scripts. Isolation, not the CSP, is what keeps documents out of the shell.
- Opaque-origin documents cannot use `localStorage`, `sessionStorage` or cookies.
- A Learning Pack is **signed by the key with this fingerprint**. That does not identify the publisher (a name in the pack is only a label; compare the fingerprint with one the author published elsewhere), it does not say the code is harmless, and v1 has no revocation. **Allow execution** is still your decision. Authors: see [Authoring and signing a Learning Pack](learning-pack-authoring.md).

## State directory

The Learning Pack store, the marketplace install roots (`modules/`, `courses/`) and the trust classification all resolve the AI-Hydro state directory through `aihydroHome()` (`$AIHYDRO_HOME`, otherwise `~/.aihydro`), so what is installed and what is classified as unsigned always agree.
