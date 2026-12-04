/**
 * Host-owned HTML Preview session: event ring buffer, manifest snapshot,
 * cell registry — mirrors `src/services/map/MapSessionService.ts`.
 *
 * Phase 0 (initial): in-memory accumulator + subscriber fan-out.
 *
 * Phase 1 (current): also mirrors session + events to disk so the Python
 *   MCP server (which can't hold a gRPC connection back into the extension)
 *   can read the state via the file-bridge pattern used elsewhere
 *   (see `~/.aihydro/map_session.json`, `~/.aihydro/map_events/outbound/`).
 *
 *   - `~/.aihydro/preview_session/<moduleId>.json`     — latest snapshot
 *   - `~/.aihydro/preview_events/<moduleId>/<seq>.json` — per-event records
 *
 *   The corresponding MCP tools (`preview_get_state`, `preview_recent_events`,
 *   `preview_focus_cell`, `preview_revise_section`) live in
 *   `aihydro-tools/ai_hydro/mcp/tools_preview.py`.
 *
 * Phase 4: comment store integration for `user.comment` events.
 *
 * Archive-on-remove: closing or clearing a preview deletes the *live* mirror
 * (so `preview_list_modules` stops reporting it) but first writes the module's
 * events, cell registry and manifest to
 * `~/.aihydro/preview_archive/<moduleId>/<timestamp>.json`.  History is never
 * dropped silently; the archive keeps the newest MAX_ARCHIVES_PER_MODULE.
 */

import { aihydroPath } from "@shared/aihydro/aihydroHome"
import * as fs from "fs/promises"
import * as path from "path"
import {
	addComment as commentStoreAdd,
	updateComment as commentStoreUpdate,
	type TextAnchor,
} from "@/services/comments/commentStore"
import { head, MAX_RECORDED_CODE_CHARS, MAX_RECORDED_TRACEBACK_CHARS, outputTail, stringField, tail } from "./cellRecord"
import { HOST_OWNED_SOURCES, KERNEL_ERROR_SOURCES } from "./eventSources"

const MAX_EVENTS = 500
const MAX_DISK_EVENTS_PER_MODULE = 200

const PREVIEW_SESSION_DIR = aihydroPath("preview_session")
const PREVIEW_EVENTS_DIR = aihydroPath("preview_events")
const PREVIEW_ARCHIVE_DIR = aihydroPath("preview_archive")
const MAX_ARCHIVES_PER_MODULE = 20

export interface PreviewSessionArchive {
	kind: "preview-session-archive"
	moduleId: string
	archivedAtMs: number
	reason: string
	manifest?: PreviewManifest
	cells: PreviewCellRegistryEntry[]
	events: PreviewEvent[]
}

export interface PreviewEvent {
	eventId: string
	moduleId: string
	cellId?: string
	kind: string
	payloadJson: string
	timestampMs: number
	eventSeq: number
	source: string
}

export interface PreviewManifest {
	moduleId: string
	title?: string
	authors?: Array<{ name: string; affiliation?: string; orcid?: string | null }>
	version?: string
	license?: string
	citation?: { text?: string; doi?: string }
	agentObservable?: boolean
	[key: string]: unknown
}

export interface PreviewCellRegistryEntry {
	cellId: string
	language: string
	source?: string
	lastRunMs?: number
	lastStatus?: "idle" | "running" | "ok" | "error"
	lastError?: string
	/** Tail of the last failure's traceback. Written only from a kernel/host event. */
	lastTraceback?: string
	/** Tail of the last run's stdout/stderr. Written only from a kernel/host event. */
	lastOutputTail?: string
}

export type PreviewEventSubscriber = (event: PreviewEvent) => void
export type PreviewStateSubscriber = (snapshot: PreviewSessionSnapshot) => void

export interface PreviewSessionSnapshot {
	moduleId: string
	manifest?: PreviewManifest
	cells: PreviewCellRegistryEntry[]
	recentErrors: PreviewEvent[]
	updatedAtMs: number
}

/**
 * Per-module session state. The service maintains a map of these keyed by
 * `moduleId` so multiple modules can be tracked concurrently.
 */
interface ModuleSession {
	moduleId: string
	manifest?: PreviewManifest
	cells: Map<string, PreviewCellRegistryEntry>
	events: PreviewEvent[]
	updatedAtMs: number
}

export class PreviewSessionService {
	private sessions = new Map<string, ModuleSession>()
	private eventSubscribers = new Set<PreviewEventSubscriber>()
	private stateSubscribers = new Set<PreviewStateSubscriber>()
	private nextSeq = 1
	private diskQueue: Promise<void> = Promise.resolve()

	private readonly archiveDir: string

	constructor(options: { archiveDir?: string } = {}) {
		this.archiveDir = options.archiveDir ?? PREVIEW_ARCHIVE_DIR
		// The preview_session / preview_events directories are *ephemeral* live
		// state — they describe what is open in the HTML Preview right now, which
		// MCP tools like `preview_list_modules` surface to the agent.  Anything
		// left on disk from a previous VS Code session is stale by definition (no
		// panel is open yet), so wipe it on startup.  This also clears any legacy
		// entries written under VS Code file IDs before module-ID resolution
		// existed, so the agent never sees orphaned `file_*` sessions again.
		this.enqueueDisk(() => PreviewSessionService.purgeDiskState())
	}

	/** Remove all mirrored session + event files. Best-effort, non-fatal. */
	private static async purgeDiskState(): Promise<void> {
		await Promise.all([
			fs.rm(PREVIEW_SESSION_DIR, { recursive: true, force: true }).catch(() => undefined),
			fs.rm(PREVIEW_EVENTS_DIR, { recursive: true, force: true }).catch(() => undefined),
		])
	}

	/** Resolves once every queued disk write (mirrors, archives) has finished. */
	flush(): Promise<void> {
		return this.diskQueue
	}

	/** Archived histories for a module, oldest first (file names are timestamps). */
	async listArchives(moduleId: string): Promise<string[]> {
		try {
			const entries = await fs.readdir(path.join(this.archiveDir, PreviewSessionService.safeId(moduleId)))
			return entries.filter((name) => name.endsWith(".json")).sort()
		} catch {
			return []
		}
	}

	/** Drop all in-memory sessions and their mirrored disk state, archiving their history first. */
	clearAll(): void {
		for (const session of this.sessions.values()) {
			this.archiveSession(session, "all previews cleared")
		}
		this.sessions.clear()
		this.enqueueDisk(() => PreviewSessionService.purgeDiskState())
	}

	getSnapshot(moduleId: string): PreviewSessionSnapshot | undefined {
		const session = this.sessions.get(moduleId)
		if (!session) {
			return undefined
		}
		return this.buildSnapshot(session)
	}

	getRecentEvents(moduleId: string, limit = 50, kindFilter?: string): PreviewEvent[] {
		const session = this.sessions.get(moduleId)
		if (!session) {
			return []
		}
		const n = Math.max(1, Math.min(limit, MAX_EVENTS))
		const filtered = kindFilter ? session.events.filter((e) => e.kind === kindFilter) : session.events
		return filtered.slice(-n)
	}

	getAllModuleIds(): string[] {
		return Array.from(this.sessions.keys())
	}

	/**
	 * Ingest a raw event from the webview relay. Updates per-cell registry +
	 * manifest as side effects when the kind warrants it.
	 */
	appendEvent(input: {
		moduleId: string
		cellId?: string
		kind: string
		payloadJson: string
		timestampMs?: number
		source?: string
	}): PreviewEvent {
		const session = this.ensureSession(input.moduleId)
		const event: PreviewEvent = {
			eventId: `evt-${this.nextSeq}-${Date.now().toString(36)}`,
			moduleId: input.moduleId,
			cellId: input.cellId,
			kind: input.kind,
			payloadJson: input.payloadJson,
			timestampMs: input.timestampMs ?? Date.now(),
			eventSeq: this.nextSeq++,
			source: input.source ?? "user",
		}

		session.events.push(event)
		if (session.events.length > MAX_EVENTS) {
			session.events = session.events.slice(-MAX_EVENTS)
		}
		session.updatedAtMs = event.timestampMs

		this.applyEventSideEffects(session, event)

		for (const sub of this.eventSubscribers) {
			try {
				sub(event)
			} catch (err) {
				console.error("[PreviewSessionService] event subscriber error:", err)
			}
		}
		this.notifyState(session)

		// Mirror to disk for MCP server consumption (Phase 1 file-bridge).
		this.enqueueDisk(() => this.mirrorEventToDisk(event))
		this.enqueueDisk(() => this.mirrorSnapshotToDisk(session))
		return event
	}

	/**
	 * Direct manifest setter (called by the host when a module is loaded into
	 * the preview, separate from the iframe-driven manifest.loaded event).
	 */
	setManifest(manifest: PreviewManifest): void {
		const session = this.ensureSession(manifest.moduleId)
		session.manifest = manifest
		session.updatedAtMs = Date.now()
		this.notifyState(session)
	}

	subscribeToEvents(cb: PreviewEventSubscriber): () => void {
		this.eventSubscribers.add(cb)
		return () => this.eventSubscribers.delete(cb)
	}

	subscribeToState(cb: PreviewStateSubscriber): () => void {
		this.stateSubscribers.add(cb)
		return () => this.stateSubscribers.delete(cb)
	}

	clearModule(moduleId: string): void {
		const session = this.sessions.get(moduleId)
		if (session) {
			this.archiveSession(session, "preview removed")
		}
		this.sessions.delete(moduleId)
		// Also drop the mirrored disk state so the agent's `preview_list_modules`
		// stops reporting a module the moment its preview is closed/cleared.
		this.cleanupDiskFiles(moduleId)
	}

	/**
	 * Delete the mirrored disk files for `id` without touching the in-memory
	 * session map.  Used to clean up stale file-ID entries that were written
	 * before the manifest.loaded event established the canonical module ID.
	 */
	cleanupDiskFiles(id: string): void {
		this.enqueueDisk(() => this.removeDiskFiles(id))
	}

	private async removeDiskFiles(id: string): Promise<void> {
		const safeId = id.replace(/[^a-zA-Z0-9._-]+/g, "_") || "unknown"
		await Promise.all([
			fs.rm(path.join(PREVIEW_SESSION_DIR, `${safeId}.json`), { force: true }).catch(() => undefined),
			fs.rm(path.join(PREVIEW_EVENTS_DIR, safeId), { recursive: true, force: true }).catch(() => undefined),
		])
	}

	/**
	 * Replace a temporary host artifact ID with the manifest's logical module
	 * identity. Existing registry/events are merged so observers never retain a
	 * second logical session after manifest resolution.
	 */
	resolveModuleIdentity(temporaryId: string, canonicalId: string): void {
		if (!temporaryId || !canonicalId || temporaryId === canonicalId) {
			return
		}
		const temporary = this.sessions.get(temporaryId)
		if (!temporary) {
			this.cleanupDiskFiles(temporaryId)
			return
		}

		const canonical = this.ensureSession(canonicalId)
		for (const [cellId, cell] of temporary.cells) {
			canonical.cells.set(cellId, { ...canonical.cells.get(cellId), ...cell })
		}
		if (!canonical.manifest && temporary.manifest) {
			canonical.manifest = { ...temporary.manifest, moduleId: canonicalId }
		}
		canonical.events = [
			...canonical.events,
			...temporary.events.map((event) => this.rekeyEvent(event, temporaryId, canonicalId)),
		]
			.sort((left, right) => left.eventSeq - right.eventSeq)
			.slice(-MAX_EVENTS)
		canonical.updatedAtMs = Math.max(canonical.updatedAtMs, temporary.updatedAtMs)
		this.sessions.delete(temporaryId)
		this.cleanupDiskFiles(temporaryId)
		this.notifyState(canonical)
		for (const event of canonical.events) {
			this.enqueueDisk(() => this.mirrorEventToDisk(event))
		}
		this.enqueueDisk(() => this.mirrorSnapshotToDisk(canonical))
	}

	private static safeId(id: string): string {
		return id.replace(/[^a-zA-Z0-9._-]+/g, "_") || "unknown"
	}

	/** Snapshot now (the session is about to be dropped), write later. */
	private archiveSession(session: ModuleSession, reason: string): void {
		if (session.events.length === 0 && session.cells.size === 0) {
			return
		}
		const archivedAtMs = Date.now()
		const archive: PreviewSessionArchive = {
			kind: "preview-session-archive",
			moduleId: session.moduleId,
			archivedAtMs,
			reason,
			manifest: session.manifest,
			cells: Array.from(session.cells.values()),
			events: [...session.events],
		}
		this.enqueueDisk(() => this.writeArchive(archive))
	}

	private async writeArchive(archive: PreviewSessionArchive): Promise<void> {
		try {
			const dir = path.join(this.archiveDir, PreviewSessionService.safeId(archive.moduleId))
			await fs.mkdir(dir, { recursive: true })
			// Fixed-width millisecond stamp so names sort chronologically; a counter
			// suffix keeps two archives written in the same millisecond apart.
			let name = `${String(archive.archivedAtMs).padStart(15, "0")}.json`
			for (let n = 1; n < 100; n++) {
				try {
					await fs.writeFile(path.join(dir, name), JSON.stringify(archive, null, 2), { encoding: "utf8", flag: "wx" })
					break
				} catch (err) {
					if ((err as NodeJS.ErrnoException).code !== "EEXIST") {
						throw err
					}
					name = `${String(archive.archivedAtMs).padStart(15, "0")}-${n}.json`
				}
			}
			const entries = (await fs.readdir(dir)).filter((entry) => entry.endsWith(".json")).sort()
			if (entries.length > MAX_ARCHIVES_PER_MODULE) {
				const excess = entries.slice(0, entries.length - MAX_ARCHIVES_PER_MODULE)
				await Promise.all(excess.map((entry) => fs.unlink(path.join(dir, entry)).catch(() => undefined)))
			}
		} catch (err) {
			console.warn("[PreviewSessionService] archive write failed:", err)
		}
	}

	private enqueueDisk(operation: () => Promise<void>): void {
		this.diskQueue = this.diskQueue.then(operation).catch((error) => {
			console.warn("[PreviewSessionService] queued disk operation failed:", error)
		})
	}

	private ensureSession(moduleId: string): ModuleSession {
		let session = this.sessions.get(moduleId)
		if (!session) {
			session = {
				moduleId,
				cells: new Map(),
				events: [],
				updatedAtMs: Date.now(),
			}
			this.sessions.set(moduleId, session)
		}
		return session
	}

	private applyEventSideEffects(session: ModuleSession, event: PreviewEvent): void {
		const payload = this.parsePayload(event.payloadJson)
		switch (event.kind) {
			case "manifest.loaded": {
				const manifest = payload as PreviewManifest
				if (manifest?.moduleId) {
					session.manifest = manifest
				}
				break
			}
			case "cell.registry": {
				const cells = (payload as { cells?: PreviewCellRegistryEntry[] }).cells
				if (Array.isArray(cells)) {
					const hostOwned = HOST_OWNED_SOURCES.has(event.source)
					for (const cell of cells) {
						if (cell && typeof cell.cellId === "string" && cell.cellId) {
							const existing = session.cells.get(cell.cellId)
							if (hostOwned) {
								session.cells.set(cell.cellId, { ...existing, ...cell })
							} else {
								// A relayed registry entry names a cell and its language, nothing more.
								// `source`, `lastError` and run status belong to the kernel path; a
								// document must not be able to write them.
								session.cells.set(cell.cellId, {
									...existing,
									cellId: cell.cellId,
									language:
										typeof cell.language === "string"
											? cell.language.slice(0, 32)
											: (existing?.language ?? "python"),
								})
							}
						}
					}
				}
				break
			}
			case "cell.run.started": {
				if (event.cellId) {
					const cell = session.cells.get(event.cellId) ?? { cellId: event.cellId, language: "python" }
					const next: PreviewCellRegistryEntry = { ...cell, lastStatus: "running", lastRunMs: event.timestampMs }
					// The code the kernel is about to run, and nothing else: a relayed event may carry a `code`
					// field of its own, which is ignored. A new run clears the last run's error and output.
					const code = KERNEL_ERROR_SOURCES.has(event.source) ? stringField(payload, "code") : undefined
					if (code !== undefined) {
						next.source = head(code, MAX_RECORDED_CODE_CHARS)
						next.lastError = undefined
						next.lastTraceback = undefined
						next.lastOutputTail = undefined
					}
					session.cells.set(event.cellId, next)
				}
				break
			}
			case "cell.run.completed": {
				if (event.cellId) {
					const cell = session.cells.get(event.cellId) ?? { cellId: event.cellId, language: "python" }
					const next: PreviewCellRegistryEntry = { ...cell, lastStatus: "ok" }
					if (KERNEL_ERROR_SOURCES.has(event.source)) next.lastOutputTail = outputTail(payload)
					session.cells.set(event.cellId, next)
				}
				break
			}
			case "cell.error": {
				// Only a real kernel/host failure marks the cell; a relayed one is just a log line.
				if (event.cellId && KERNEL_ERROR_SOURCES.has(event.source)) {
					const cell = session.cells.get(event.cellId) ?? { cellId: event.cellId, language: "python" }
					session.cells.set(event.cellId, {
						...cell,
						lastStatus: "error",
						lastError: typeof payload.message === "string" ? payload.message : undefined,
						lastTraceback: stringField(payload, "traceback")
							? tail(stringField(payload, "traceback") as string, MAX_RECORDED_TRACEBACK_CHARS)
							: undefined,
						lastOutputTail: outputTail(payload),
					})
				}
				break
			}
			// ── UI Refinement: persist comment events into the commentStore ─────
			case "user.comment.draft":
			case "user.comment": {
				const body = typeof payload.body === "string" ? payload.body : ""
				const anchor = (payload.anchor as TextAnchor | undefined) ?? {
					quote: "",
					context: "",
					startOffset: 0,
					endOffset: 0,
				}
				if (body) {
					void commentStoreAdd(session.moduleId, body, anchor).catch((err) =>
						console.warn("[PreviewSessionService] commentStore.addComment failed:", err),
					)
				}
				break
			}
			case "user.batch_changes": {
				const changes = Array.isArray(payload.changes) ? (payload.changes as Array<Record<string, unknown>>) : []
				for (const c of changes) {
					if (typeof c.body !== "string") continue
					const anchor =
						(c.anchor as TextAnchor | undefined) ??
						(c.component
							? {
									quote: `[${(c.component as { kind?: string }).kind ?? "Component"}: ${(c.component as { id?: string }).id ?? ""}]`,
									context: "",
									startOffset: 0,
									endOffset: 0,
									parentSelector: (c.component as { selector?: string }).selector,
								}
							: { quote: "", context: "", startOffset: 0, endOffset: 0 })
					void commentStoreAdd(session.moduleId, c.body, anchor).catch((err) =>
						console.warn("[PreviewSessionService] commentStore.addComment failed:", err),
					)
				}
				break
			}
			case "command.address_comment": {
				const commentId = typeof payload.commentId === "string" ? payload.commentId : null
				const proposed = typeof payload.newText === "string" ? payload.newText : undefined
				if (commentId) {
					void commentStoreUpdate(session.moduleId, commentId, {
						status: "awaiting_review",
						proposedReplacement: proposed,
					}).catch((err) => console.warn("[PreviewSessionService] commentStore.updateComment failed:", err))
				}
				break
			}
			default:
				break
		}
	}

	private buildSnapshot(session: ModuleSession): PreviewSessionSnapshot {
		// Only kernel/host-sourced errors count: a document can relay a `cell.error` of its own.
		const recentErrors = session.events
			.filter((e) => e.kind === "cell.error" && KERNEL_ERROR_SOURCES.has(e.source))
			.slice(-10)
		return {
			moduleId: session.moduleId,
			manifest: session.manifest,
			cells: Array.from(session.cells.values()),
			recentErrors,
			updatedAtMs: session.updatedAtMs,
		}
	}

	private notifyState(session: ModuleSession): void {
		const snapshot = this.buildSnapshot(session)
		for (const sub of this.stateSubscribers) {
			try {
				sub(snapshot)
			} catch (err) {
				console.error("[PreviewSessionService] state subscriber error:", err)
			}
		}
	}

	private parsePayload(json: string | undefined): Record<string, unknown> {
		if (!json?.trim()) {
			return {}
		}
		try {
			return JSON.parse(json) as Record<string, unknown>
		} catch {
			return {}
		}
	}

	private rekeyEvent(event: PreviewEvent, temporaryId: string, canonicalId: string): PreviewEvent {
		const payload = this.parsePayload(event.payloadJson)
		if (payload.moduleId === temporaryId) payload.moduleId = canonicalId
		if (payload.module_id === temporaryId) payload.module_id = canonicalId
		return {
			...event,
			moduleId: canonicalId,
			payloadJson: JSON.stringify(payload),
		}
	}

	private async mirrorSnapshotToDisk(session: ModuleSession): Promise<void> {
		try {
			await fs.mkdir(PREVIEW_SESSION_DIR, { recursive: true })
			const safeId = session.moduleId.replace(/[^a-zA-Z0-9._-]+/g, "_") || "unknown"
			const file = path.join(PREVIEW_SESSION_DIR, `${safeId}.json`)
			const snapshot = this.buildSnapshot(session)
			await fs.writeFile(file, JSON.stringify(snapshot, null, 2), "utf8")
		} catch (err) {
			// Non-fatal — disk full or permissions; keep the in-memory state
			console.warn("[PreviewSessionService] snapshot mirror failed:", err)
		}
	}

	private async mirrorEventToDisk(event: PreviewEvent): Promise<void> {
		try {
			const safeId = event.moduleId.replace(/[^a-zA-Z0-9._-]+/g, "_") || "unknown"
			const dir = path.join(PREVIEW_EVENTS_DIR, safeId)
			await fs.mkdir(dir, { recursive: true })
			const file = path.join(dir, `${String(event.eventSeq).padStart(8, "0")}.json`)
			await fs.writeFile(file, JSON.stringify(event), "utf8")

			// Best-effort ring-buffer pruning so the disk doesn't grow unbounded.
			try {
				const entries = await fs.readdir(dir)
				const sorted = entries.filter((e) => e.endsWith(".json")).sort()
				if (sorted.length > MAX_DISK_EVENTS_PER_MODULE) {
					const excess = sorted.slice(0, sorted.length - MAX_DISK_EVENTS_PER_MODULE)
					await Promise.all(excess.map((name) => fs.unlink(path.join(dir, name)).catch(() => undefined)))
				}
			} catch {
				/* pruning is best-effort */
			}
		} catch (err) {
			console.warn("[PreviewSessionService] event mirror failed:", err)
		}
	}
}
