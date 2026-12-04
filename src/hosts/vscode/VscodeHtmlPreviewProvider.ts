import { randomBytes } from "node:crypto"
import type { Controller } from "@core/controller"
import { handlePreviewAgentTaskMessage } from "@core/htmlPreview/handlePreviewAgentTask"
import { handlePreviewAskMessage } from "@core/htmlPreview/handlePreviewAsk"
import { aihydroHome } from "@shared/aihydro/aihydroHome"
import * as vscode from "vscode"
import type { ArtifactRef } from "@/services/artifact-preview/ArtifactPreviewService"
import { buildPreviewCsp } from "@/services/artifact-preview/buildPreviewCsp"
import { loadCourseManifest } from "@/services/htmlPreview/courseLoader"
import { resolveCourseNavigationIntent } from "@/services/htmlPreview/courseNavigationIntent"
import {
	loadProgress as loadCourseProgress,
	markComplete as markCourseComplete,
	markUncomplete as markCourseUncomplete,
	resetProgress as resetCourseProgress,
	setCurrentModule as setCourseCurrentModule,
} from "@/services/htmlPreview/courseProgressStore"
import { loadModuleState, resetModuleState, saveModuleState } from "@/services/htmlPreview/moduleStateStore"
import {
	learningPackControlsKey,
	learningPackProgressKey,
	parseInstalledLearningPackScope,
} from "@/services/learning-pack/runtimeIntegration"
import {
	type ArtifactLookup,
	decideActiveCourse,
	decideModuleState,
	decidePreviewEvent,
	decideSaveDocument,
	decideShellReady,
} from "./previewMessageGuards"
import { pruneNestedRoots, rootsKey, ShellReloadGate } from "./shellReloadGate"

/**
 * Owns the single AI-Hydro HTML Preview webview panel.
 *
 * Architecture (post-redesign):
 *
 *   ┌──────────────────────────────────────────────────────────────────┐
 *   │  WebviewPanel "aihydroHtmlPreviewView"                           │
 *   │                                                                  │
 *   │  ┌───────── parent React shell (sidebar + toolbar) ─────────┐    │
 *   │  │  <iframe srcdoc={item.htmlContent} sandbox=…>            │    │
 *   │  │     or src={item.webviewUri} for large-file fallback     │    │
 *   │  └──────────────────────────────────────────────────────────┘    │
 *   └──────────────────────────────────────────────────────────────────┘
 *
 * The parent webview's CSP and `localResourceRoots` are recomputed whenever
 * the artifact set changes, so newly-registered artifacts (especially inline
 * ones written to globalStorageUri) become loadable without re-creating the
 * panel.
 *
 * The provider does NOT keep its own copy of the artifact list — that lives
 * in `ArtifactPreviewService`, accessed via the controller.
 */
/** Host-side view of the artifacts, used to validate everything the shell relays. */
function artifactLookup(controller: Controller): ArtifactLookup {
	const svc = controller.getArtifactPreviewService()
	return {
		fsPath: (id) => svc.get(id)?.fsPath,
		metadata: (id) => svc.get(id)?.metadata,
		canExecute: (id) => svc.canExecute(id),
	}
}

export class VscodeHtmlPreviewProvider {
	private static currentPanel: vscode.WebviewPanel | undefined
	private static context: vscode.ExtensionContext
	private static controller: Controller | undefined
	private static disposables: vscode.Disposable[] = []
	private static currentNonce = ""
	/**
	 * Per-panel secret, embedded in the shell HTML and attached to every host reply the shell acts on
	 * (course, progress, module state, agent-task result, agent navigation). A sandboxed document can
	 * neither read the shell HTML nor learn the token, so it cannot forge a host reply no matter which
	 * window it posts from (a nested frame, a popup, a popup whose opener it severed, or a discarded
	 * window that arrives with a null source).
	 */
	private static panelToken = ""
	/** Resource-root identity the shell document was last loaded with (see refreshPanel). */
	private static appliedRootsKey = ""
	/** One shell reload in flight at a time (see ShellReloadGate). */
	private static shellReloadGate: ShellReloadGate | undefined
	/**
	 * Maps VS Code internal file/artifact IDs (e.g. "file_0155f6f2094bdd2f") to
	 * the canonical module ID from the HTML manifest (e.g. "dem-to-twi").
	 * Populated on the first `manifest.loaded` event for each open file so that
	 * all subsequent preview-session writes use human-readable module IDs, which
	 * is what MCP tools like `preview_list_modules` surface to the agent.
	 */
	private static fileIdToModuleId = new Map<string, string>()

	/**
	 * Resolve a VS Code file/artifact ID to its canonical module ID.
	 * Returns the raw ID unchanged if no manifest has been loaded yet.
	 * Used by the controller's removeHtmlPreview to clean up session files.
	 */
	public static resolveModuleId(fileId: string): string {
		return VscodeHtmlPreviewProvider.fileIdToModuleId.get(fileId) ?? fileId
	}

	public static initialize(context: vscode.ExtensionContext, controller: Controller): void {
		VscodeHtmlPreviewProvider.context = context
		VscodeHtmlPreviewProvider.controller = controller
		// Register our VS Code file-ID → manifest module-ID resolver with the
		// controller so removeHtmlPreview can clean up the right session files
		// without a circular import between the controller and this class.
		controller.registerModuleIdResolver((fileId) => VscodeHtmlPreviewProvider.resolveModuleId(fileId))
	}

	public static isOpen(): boolean {
		return VscodeHtmlPreviewProvider.currentPanel !== undefined
	}

	public static async createOrShow(): Promise<void> {
		if (!VscodeHtmlPreviewProvider.context || !VscodeHtmlPreviewProvider.controller) {
			console.warn("[VscodeHtmlPreviewProvider] Not initialized — cannot open HTML preview panel")
			return
		}

		const column = vscode.ViewColumn.Two

		if (VscodeHtmlPreviewProvider.currentPanel) {
			VscodeHtmlPreviewProvider.currentPanel.reveal(column)
			VscodeHtmlPreviewProvider.refreshPanel()
			return
		}

		// User-facing tab label only (ADR-004: AI-Hydro Studio naming). The
		// webview's own internal document <title> (set in buildShellHtml, read
		// by e2e tests via frame.title()) is deliberately left unchanged — VS
		// Code never surfaces that internal document title anywhere in its own
		// chrome, so renaming it would only add e2e-matcher churn for zero
		// user-visible benefit. viewType also stays put (internal identifier).
		const panel = vscode.window.createWebviewPanel("aihydroHtmlPreviewView", "AI-Hydro Studio", column, {
			enableScripts: true,
			retainContextWhenHidden: true,
			localResourceRoots: VscodeHtmlPreviewProvider.computeLocalResourceRoots(),
		})
		VscodeHtmlPreviewProvider.currentPanel = panel
		VscodeHtmlPreviewProvider.initializeShell(panel)
		VscodeHtmlPreviewProvider.setupMessageHandler(panel)
		VscodeHtmlPreviewProvider.setupNavIntentWatcher(panel)

		// Re-render the panel HTML when the artifact set changes so that
		// `localResourceRoots` and CSP `frame-src` always cover whatever the
		// React shell may try to load next.
		const svc = VscodeHtmlPreviewProvider.controller.getArtifactPreviewService()
		const svcSub = svc.onChange(() => VscodeHtmlPreviewProvider.refreshPanel())
		VscodeHtmlPreviewProvider.disposables.push(svcSub)

		panel.onDidDispose(
			() => {
				VscodeHtmlPreviewProvider.currentPanel = undefined
				VscodeHtmlPreviewProvider.shellReloadGate?.dispose()
				VscodeHtmlPreviewProvider.shellReloadGate = undefined
				VscodeHtmlPreviewProvider.appliedRootsKey = ""
				while (VscodeHtmlPreviewProvider.disposables.length) {
					const d = VscodeHtmlPreviewProvider.disposables.pop()
					d?.dispose()
				}
			},
			null,
			VscodeHtmlPreviewProvider.disposables,
		)
	}

	/**
	 * Resolve an `ArtifactRef` to a URL the inner iframe can load.
	 *
	 * The hash is appended as a cache-busting query string so that when the
	 * underlying file is updated (same path, new content), the iframe
	 * actually re-fetches instead of serving from disk cache.
	 */
	public static getArtifactWebviewUri(ref: ArtifactRef): { src: string; dir: string } {
		const panel = VscodeHtmlPreviewProvider.currentPanel
		if (!panel) {
			return { src: "", dir: "" }
		}
		const fileUri = vscode.Uri.file(ref.fsPath)
		const dirUri = vscode.Uri.file(ref.dirFsPath)
		const src = `${panel.webview.asWebviewUri(fileUri).toString()}?h=${ref.contentHash.slice(0, 12)}`
		const dir = panel.webview.asWebviewUri(dirUri).toString()
		return { src, dir }
	}

	/**
	 * Load the shell document once. Its HTML (nonce, per-panel token, script URIs, CSP) does not
	 * depend on which artifacts are open, so it is never rebuilt afterwards.
	 */
	private static initializeShell(panel: vscode.WebviewPanel): void {
		const roots = VscodeHtmlPreviewProvider.computeLocalResourceRoots()
		VscodeHtmlPreviewProvider.appliedRootsKey = rootsKey(roots)
		VscodeHtmlPreviewProvider.currentNonce = generateNonce()
		VscodeHtmlPreviewProvider.panelToken = randomBytes(24).toString("hex")
		VscodeHtmlPreviewProvider.shellReloadGate?.dispose()
		const gate = new ShellReloadGate(
			() => {
				// Only the resource roots can have changed; the HTML is deliberately left alone. Assigning
				// `options` and `html` are two separate content updates, and stacking them replaced a shell
				// that was still loading with one the host could never reach.
				panel.webview.options = {
					...panel.webview.options,
					enableScripts: true,
					localResourceRoots: VscodeHtmlPreviewProvider.computeLocalResourceRoots(),
				}
			},
			(fn, ms) => {
				const timer = setTimeout(fn, ms)
				return () => clearTimeout(timer)
			},
		)
		VscodeHtmlPreviewProvider.shellReloadGate = gate
		// The first load is the one in flight: reloads requested before it reports are coalesced.
		gate.markLoading()
		panel.webview.html = VscodeHtmlPreviewProvider.buildShellHtml(panel.webview, VscodeHtmlPreviewProvider.currentNonce)
	}

	/**
	 * Make newly registered artifacts (especially inline ones in globalStorageUri) loadable by the
	 * inner iframe. The shell only needs a reload when the set of `localResourceRoots` actually
	 * changed, and then exactly one, after the previous load has settled.
	 */
	private static refreshPanel(): void {
		const panel = VscodeHtmlPreviewProvider.currentPanel
		if (!panel) return
		const key = rootsKey(VscodeHtmlPreviewProvider.computeLocalResourceRoots())
		if (key !== VscodeHtmlPreviewProvider.appliedRootsKey) {
			// Say what changed (paths only), so a shell reload per module is explained by the log, not guessed.
			const before = new Set(VscodeHtmlPreviewProvider.appliedRootsKey.split("\n"))
			const added = key.split("\n").filter((root) => !before.has(root))
			console.log(`[VscodeHtmlPreviewProvider] resource roots changed, reloading shell; added: ${added.join(", ")}`)
			VscodeHtmlPreviewProvider.appliedRootsKey = key
			VscodeHtmlPreviewProvider.shellReloadGate?.request()
		}
		// Push fresh state so the webview's React app gets the new webviewUris.
		void VscodeHtmlPreviewProvider.controller?.postStateToWebview()
	}

	private static computeLocalResourceRoots(): vscode.Uri[] {
		const ctx = VscodeHtmlPreviewProvider.context
		const controller = VscodeHtmlPreviewProvider.controller
		const baseRoots: vscode.Uri[] = [
			vscode.Uri.joinPath(ctx.extensionUri, "webview-ui", "build"),
			vscode.Uri.joinPath(ctx.extensionUri, "node_modules", "@vscode", "codicons", "dist"),
		]
		const dynamic = controller?.getArtifactPreviewService().getLocalResourceRoots() ?? []
		// Nested roots grant nothing extra but would make every module directory a new identity (see pruneNestedRoots).
		return pruneNestedRoots([...baseRoots, ...dynamic])
	}

	private static setupMessageHandler(panel: vscode.WebviewPanel): void {
		const { WebviewProvider } = require("@core/webview")
		const { handleGrpcRequest, handleGrpcRequestCancel } = require("@/core/controller/grpc-handler")

		const mainWebview = WebviewProvider.getInstance()
		if (!mainWebview) {
			console.error("[VscodeHtmlPreviewProvider] No main webview instance — cannot route gRPC")
			return
		}

		panel.webview.onDidReceiveMessage(
			async (message) => {
				const postMessageToWebview = (response: any) => panel.webview.postMessage(response)
				switch (message.type) {
					case "grpc_request":
						if (message.grpc_request) {
							await handleGrpcRequest(mainWebview.controller, postMessageToWebview, message.grpc_request)
						}
						break
					case "grpc_request_cancel":
						if (message.grpc_request_cancel) {
							await handleGrpcRequestCancel(postMessageToWebview, message.grpc_request_cancel)
						}
						break
					case "aihydro-shell-ready": {
						// A valid token proves the sender is the shell (a sandboxed document cannot read it).
						const readyDecision = decideShellReady(message, VscodeHtmlPreviewProvider.panelToken)
						if (readyDecision !== "ignore") {
							VscodeHtmlPreviewProvider.shellReloadGate?.shellReady(message.instance, message.loadedAt)
						}
						if (readyDecision === "repush") {
							console.log("[VscodeHtmlPreviewProvider] Shell ready: re-pushing state and previews")
							mainWebview.controller?.republishHtmlPreviews()
						} else {
							console.log("[VscodeHtmlPreviewProvider] Ignored shell-ready from a stale document")
						}
						break
					}
					case "aihydro-preview-event":
						// Phase 0: relay webview-side preview events into the
						// host's PreviewSessionService ring buffer. Phase 1 will
						// replace this postMessage path with a gRPC unary call
						// (PreviewServiceClient.reportPreviewEvent) and expose
						// MCP tools (preview_get_state, preview_recent_events).
						try {
							const svc = mainWebview.controller.previewSessionService
							// Identity, source and size come from the host's artifact record, not the
							// message: the payload originates in the (possibly hostile) document.
							const decision = decidePreviewEvent(
								message,
								artifactLookup(mainWebview.controller),
								VscodeHtmlPreviewProvider.fileIdToModuleId,
							)
							if (!decision) break
							if (decision.identityMove) {
								const { rawId, canonicalId } = decision.identityMove
								VscodeHtmlPreviewProvider.fileIdToModuleId.set(rawId, canonicalId)
								// Events that arrived before the mapping was known were filed under the raw id.
								svc.resolveModuleIdentity(rawId, canonicalId)
							}
							svc.appendEvent(decision.event)
						} catch (err) {
							console.warn("[VscodeHtmlPreviewProvider] preview-event relay failed:", err)
						}
						break
					case "aihydro-preview-agent-task":
						// Route to agent chat: focuses the sidebar and starts a new task
						// seeded with the batch-changes prompt. Mirrors the map panel's
						// `handleMapAgentTaskMessage` path.
						if (mainWebview?.controller) {
							try {
								await handlePreviewAgentTaskMessage(
									mainWebview.controller,
									message as { requestId?: string; prompt?: string; artifactId?: string },
									async (response) => {
										await panel.webview.postMessage({
											...response,
											token: VscodeHtmlPreviewProvider.panelToken,
										})
									},
								)
							} catch (err) {
								console.warn("[VscodeHtmlPreviewProvider] preview-agent-task failed:", err)
								panel.webview.postMessage({
									type: "aihydro-preview-agent-result",
									token: VscodeHtmlPreviewProvider.panelToken,
									requestId: message.requestId,
									ok: false,
									error: err instanceof Error ? err.message : String(err),
								})
							}
						} else {
							panel.webview.postMessage({
								type: "aihydro-preview-agent-result",
								token: VscodeHtmlPreviewProvider.panelToken,
								requestId: message.requestId,
								ok: false,
								error: "No main webview controller available",
							})
						}
						break
					case "aihydro-preview-ask":
						// "Ask AI-Hydro" / "Explain this error" on a cell, confirmed in the shell. The message
						// carries ids only; the host re-checks the document and the cell and writes the prompt.
						if (mainWebview?.controller) {
							try {
								await handlePreviewAskMessage(
									mainWebview.controller,
									message as { requestId?: string; artifactId?: string; cellId?: string; mode?: string },
									async (response) => {
										await panel.webview.postMessage({
											...response,
											token: VscodeHtmlPreviewProvider.panelToken,
										})
									},
								)
							} catch (err) {
								console.warn("[VscodeHtmlPreviewProvider] preview-ask failed:", err)
								panel.webview.postMessage({
									type: "aihydro-preview-ask-result",
									token: VscodeHtmlPreviewProvider.panelToken,
									requestId: message.requestId,
									ok: false,
									error: err instanceof Error ? err.message : String(err),
								})
							}
						} else {
							panel.webview.postMessage({
								type: "aihydro-preview-ask-result",
								token: VscodeHtmlPreviewProvider.panelToken,
								requestId: message.requestId,
								ok: false,
								error: "No main webview controller available",
							})
						}
						break
					case "aihydro-save-document":
						// Persist edited HTML back to disk. The iframe adapter captures
						// document.documentElement.outerHTML on `aihydro-request-save`
						// and the webview relays it here with `filePath` + `html`.
						try {
							const decision = decideSaveDocument(message, artifactLookup(mainWebview.controller))
							if (decision.ok) {
								await vscode.workspace.fs.writeFile(
									vscode.Uri.file(decision.fsPath),
									Buffer.from(decision.html, "utf8"),
								)
								panel.webview.postMessage({ type: "aihydro-save-complete", filePath: decision.fsPath, ok: true })
							} else {
								panel.webview.postMessage({ type: "aihydro-save-complete", ok: false, error: decision.error })
							}
						} catch (err) {
							console.warn("[VscodeHtmlPreviewProvider] save-document failed:", err)
							panel.webview.postMessage({
								type: "aihydro-save-complete",
								ok: false,
								error: err instanceof Error ? err.message : String(err),
							})
						}
						break
					case "aihydro-course-progress": {
						// Phase B: persisted progress store for course modules.
						// Action-dispatched on a single message family so the protocol
						// stays compact. Always responds with the latest snapshot so
						// the webview can update its UI from a single source of truth.
						const requestId = String(message.requestId ?? "")
						const courseId = String(message.courseId ?? "")
						const parsedPackScope = parseInstalledLearningPackScope(message.learningPackScope)
						const packScope = parsedPackScope?.courseId === courseId ? parsedPackScope : null
						const progressKey = packScope ? learningPackProgressKey(packScope) : courseId
						const moduleId = typeof message.moduleId === "string" ? message.moduleId : null
						const action = String(message.action ?? "load")
						try {
							let progress
							switch (action) {
								case "complete":
									if (!moduleId) throw new Error("complete requires moduleId")
									progress = await markCourseComplete(
										progressKey,
										moduleId,
										typeof message.timeSpentMs === "number" ? message.timeSpentMs : undefined,
									)
									break
								case "uncomplete":
									if (!moduleId) throw new Error("uncomplete requires moduleId")
									progress = await markCourseUncomplete(progressKey, moduleId)
									break
								case "set-current":
									progress = await setCourseCurrentModule(progressKey, moduleId)
									break
								case "reset":
									progress = await resetCourseProgress(progressKey)
									break
								case "load":
								default:
									progress = await loadCourseProgress(progressKey)
							}
							if (packScope) progress = { ...progress, courseId }
							panel.webview.postMessage({
								type: "aihydro-course-progress-result",
								token: VscodeHtmlPreviewProvider.panelToken,
								requestId,
								courseId,
								progress,
							})
						} catch (err) {
							panel.webview.postMessage({
								type: "aihydro-course-progress-result",
								token: VscodeHtmlPreviewProvider.panelToken,
								requestId,
								courseId,
								progress: null,
								error: err instanceof Error ? err.message : String(err),
							})
						}
						break
					}
					case "aihydro-load-course": {
						// Phase A (course-as-viewer): walk up from a file path looking for
						// course.json; return the parsed manifest + the folder it was
						// found in. The webview uses this to render the course header
						// strip and sidebar navigator.
						const requestId = String(message.requestId ?? "")
						const filePath = String(message.filePath ?? message.folderPath ?? "")
						try {
							const result = await loadCourseManifest(filePath)
							panel.webview.postMessage({
								type: "aihydro-course-loaded",
								token: VscodeHtmlPreviewProvider.panelToken,
								requestId,
								filePath,
								course: result.course,
								courseRoot: result.courseRoot,
							})
						} catch (err) {
							panel.webview.postMessage({
								type: "aihydro-course-loaded",
								token: VscodeHtmlPreviewProvider.panelToken,
								requestId,
								filePath,
								course: null,
								courseRoot: null,
								error: err instanceof Error ? err.message : String(err),
							})
						}
						break
					}
					case "aihydro-active-course": {
						// Phase C (agent course-awareness): write a tiny pointer file at
						// ~/.aihydro/active_course.json so the MCP server's course tools
						// know which course the user is currently viewing. The webview
						// sends this whenever useCourse resolves a course.
						try {
							// Only a course.json whose folder contains the open artifact may become "active".
							const course = decideActiveCourse(message, artifactLookup(mainWebview.controller))
							if (!course.ok) break
							const fs = await import("fs/promises")
							const path = await import("path")
							const dir = aihydroHome()
							await fs.mkdir(dir, { recursive: true })
							const payload = {
								courseId: course.courseId,
								coursePath: course.coursePath,
								courseRoot: course.courseRoot,
								currentModuleId: message.currentModuleId ?? null,
								lastSeenAt: Date.now(),
							}
							const file = path.join(dir, "active_course.json")
							const tmp = `${file}.tmp.${process.pid}.${Date.now()}`
							await fs.writeFile(tmp, JSON.stringify(payload, null, 2), "utf8")
							await fs.rename(tmp, file)
						} catch (err) {
							console.warn("[VscodeHtmlPreviewProvider] active-course write failed:", err)
						}
						break
					}
					case "aihydro-module-state": {
						// Phase 1c: persist interactive control state (bindParam values)
						// per module so reopening a panel restores the learner's last
						// configuration. Action-dispatched; always replies with the
						// current snapshot so the webview stays a view over disk state.
						const requestId = String(message.requestId ?? "")
						const moduleKey = String(message.moduleKey ?? "")
						const packScope = parseInstalledLearningPackScope(message.learningPackScope)
						const storageKey = packScope ? learningPackControlsKey(packScope) : moduleKey
						const action = String(message.action ?? "get")
						try {
							// The key must match the host's record of the artifact, and only an allowed
							// document may write values (they come from the document).
							const stateDecision = decideModuleState(message, artifactLookup(mainWebview.controller))
							if (!stateDecision.ok) throw new Error(stateDecision.error)
							let state
							switch (action) {
								case "set": {
									state = await saveModuleState(storageKey, stateDecision.values)
									break
								}
								case "reset":
									state = await resetModuleState(storageKey)
									break
								case "get":
								default:
									state = await loadModuleState(storageKey)
							}
							panel.webview.postMessage({
								type: "aihydro-module-state-result",
								token: VscodeHtmlPreviewProvider.panelToken,
								requestId,
								moduleKey,
								state,
							})
						} catch (err) {
							panel.webview.postMessage({
								type: "aihydro-module-state-result",
								token: VscodeHtmlPreviewProvider.panelToken,
								requestId,
								moduleKey,
								state: null,
								error: err instanceof Error ? err.message : String(err),
							})
						}
						break
					}
					default:
						// Type only: message bodies can carry document text, paths or tokens, and this log is
						// captured as CI failure evidence.
						console.warn(
							"[VscodeHtmlPreviewProvider] Unhandled message type:",
							typeof (message as { type?: unknown })?.type === "string"
								? (message as { type: string }).type.slice(0, 80)
								: typeof message,
						)
				}
			},
			null,
			VscodeHtmlPreviewProvider.disposables,
		)
	}

	/**
	 * Phase D — watch ~/.aihydro/course_nav_intent.json for navigation
	 * requests written by the agent's `course_navigate` MCP tool. When a
	 * fresh intent appears (timestamp within 10s), we forward it to the
	 * webview as `aihydro-agent-navigate`. The webview then routes through
	 * the same handleCourseNavigate path the user's Next button uses, so
	 * prerequisite gating and tab activation are applied uniformly.
	 *
	 * We watch the parent directory rather than the file itself because
	 * fs.watch on a file path silently dies if the file is recreated via
	 * atomic-rename (which is exactly how the Python side writes it).
	 */
	private static setupNavIntentWatcher(panel: vscode.WebviewPanel): void {
		// eslint-disable-next-line @typescript-eslint/no-require-imports
		const fs = require("fs") as typeof import("fs")
		// eslint-disable-next-line @typescript-eslint/no-require-imports
		const pathMod = require("path") as typeof import("path")

		const dir = aihydroHome()
		const intentFile = pathMod.join(dir, "course_nav_intent.json")
		let lastTimestamp = 0
		// Seed lastTimestamp from any existing file so stale intents from
		// previous sessions don't replay when this panel opens.
		try {
			const existing = JSON.parse(fs.readFileSync(intentFile, "utf8"))
			if (typeof existing.timestamp === "number") lastTimestamp = existing.timestamp
		} catch {
			/* file may not exist yet */
		}

		try {
			fs.mkdirSync(dir, { recursive: true })
		} catch {
			/* ignore */
		}

		let watcher: import("fs").FSWatcher | null = null
		try {
			watcher = fs.watch(dir, { persistent: false }, (_event, filename) => {
				if (filename !== "course_nav_intent.json") return
				// Tiny debounce: fs.watch can fire twice per atomic-rename
				setTimeout(() => {
					try {
						const raw = fs.readFileSync(intentFile, "utf8")
						const intent = JSON.parse(raw)
						const decision = resolveCourseNavigationIntent(intent, lastTimestamp)
						lastTimestamp = decision.lastTimestamp
						if (!decision.intent) return
						panel.webview.postMessage({
							type: "aihydro-agent-navigate",
							token: VscodeHtmlPreviewProvider.panelToken,
							...decision.intent,
						})
					} catch (err) {
						console.warn("[VscodeHtmlPreviewProvider] nav-intent read failed:", err)
					}
				}, 40)
			})
		} catch (err) {
			console.warn("[VscodeHtmlPreviewProvider] nav-intent watcher init failed:", err)
		}

		const dispose = new vscode.Disposable(() => {
			try {
				watcher?.close()
			} catch {
				/* ignore */
			}
		})
		VscodeHtmlPreviewProvider.disposables.push(dispose)
	}

	private static buildShellHtml(webview: vscode.Webview, nonce: string): string {
		const scriptUri = webview.asWebviewUri(
			vscode.Uri.joinPath(VscodeHtmlPreviewProvider.context.extensionUri, "webview-ui", "build", "assets", "index.js"),
		)
		const styleUri = webview.asWebviewUri(
			vscode.Uri.joinPath(VscodeHtmlPreviewProvider.context.extensionUri, "webview-ui", "build", "assets", "index.css"),
		)

		const csp = buildPreviewCsp({
			cspSource: webview.cspSource,
			nonce,
			// Always allow scripts at the shell level. Whether the iframe
			// itself executes scripts is gated by its `sandbox` attribute on
			// the React side, so we don't need a separate CSP build per item.
			allowScripts: true,
		})

		return `<!DOCTYPE html>
<html lang="en">
<head>
	<meta charset="UTF-8">
	<meta name="viewport" content="width=device-width, initial-scale=1.0">
	<meta http-equiv="Content-Security-Policy" content="${csp}">
	<link href="${styleUri}" rel="stylesheet">
	<title>AI-Hydro Studio</title>
	<style>
		html, body, #root { margin: 0; padding: 0; height: 100vh; width: 100vw; overflow: hidden; }
		.html-preview-standalone { width: 100%; height: 100%; }
	</style>
</head>
<body>
	<div id="root"></div>
	<script nonce="${nonce}">
		if (typeof window.CSSStyleSheet === "undefined") {
			window.CSSStyleSheet = function CSSStyleSheet() {};
		}
		window.AIHYDRO_HTML_PREVIEW_STANDALONE = true;
		window.__aihydroPanelToken = ${JSON.stringify(VscodeHtmlPreviewProvider.panelToken)};
		// See WebviewProvider.ts for why: guards against a documented blank-webview
		// crash in some runtimes when @vscode/webview-ui-toolkit's fast-element
		// lazily calls new CSSStyleSheet().
		if (typeof window.CSSStyleSheet === "undefined") {
			window.CSSStyleSheet = function CSSStyleSheet() {};
		}
	</script>
	<script type="module" nonce="${nonce}" src="${scriptUri}"></script>
</body>
</html>`
	}
}

function generateNonce(): string {
	const possible = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"
	let text = ""
	for (let i = 0; i < 32; i++) {
		text += possible.charAt(Math.floor(Math.random() * possible.length))
	}
	return text
}
