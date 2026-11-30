import { createHash } from "node:crypto"
import * as path from "node:path"
import type { ArtifactTrustSource, MarketplaceTrustInfo } from "@shared/artifactTrust"
import * as vscode from "vscode"
import { sha256Hex } from "@/services/htmlPreview/marketplaceIndex"
import { spelledRootStillResolves } from "@/services/learning-pack/runtimeIntegration"
import { ArtifactTrustStore } from "./artifactTrust"
import { type DetectedMode, detectMode } from "./detectMode"
import { getHtmlUtf8ByteLength, shouldInlineHtml } from "./inlineHtmlPolicy"
import { inlineRelativeAssets } from "./inlineRelativeAssets"
import { findQuartoSiteRoot } from "./quartoSiteRoot"

/**
 * A single artifact tracked by the preview system.
 *
 * Invariants:
 *   • `fsPath` always points to a real, readable file on disk. Inline HTML
 *     coming from the `preview_html` tool is materialized to a file inside
 *     `globalStorageUri/html-artifacts/` so every artifact has a uniform
 *     render path.
 *   • `contentHash` is the SHA-256 of the file's bytes at registration time
 *     and is used (a) as a cache key for the iframe (`?h=<hash>`), and
 *     (b) by callers that want to know whether a re-registration changed
 *     the underlying content.
 */
export interface ArtifactRef {
	id: string
	title: string
	source: "file" | "inline"
	mode: DetectedMode
	fsPath: string
	dirFsPath: string
	contentHash: string
	createdAt: number
	/**
	 * Raw HTML of the artifact at registration time. Artifacts within the
	 * inline payload cap use this for the preferred `<iframe srcdoc>` path;
	 * larger artifacts remain available through their webview URI fallback.
	 */
	html: string
	byteLength: number
	/** Optional verified package root exposed to the webview resource server. */
	localResourceRoot?: string
	/** OS-alias spelling of `localResourceRoot` (see osAliasSpelling); granted only while it still resolves to it. */
	localResourceRootAlias?: string
	/**
	 * Host-determined provenance used by the execution-trust gate. Never derived
	 * from document content; defaults to the untrusted "document".
	 */
	trustSource: ArtifactTrustSource
	/** Host-computed marketplace verification (state, consent scope). Never derived from document content. */
	marketplace?: MarketplaceTrustInfo
	/** Free-form, persisted across the gRPC boundary. */
	metadata: Record<string, string>
}

/**
 * What the trust store needs to know about a document. `servedFromSnapshot` is true
 * only when the shell renders the hashed `ref.html` (srcdoc); larger artifacts fall back
 * to loading the live file by URL, which can change after the user allowed it.
 */
function trustSubject(ref: ArtifactRef): {
	id: string
	contentHash: string
	trustSource: ArtifactTrustSource
	servedFromSnapshot: boolean
} {
	return {
		id: ref.id,
		contentHash: ref.contentHash,
		trustSource: ref.trustSource,
		servedFromSnapshot: shouldInlineHtml(ref.byteLength),
	}
}

/** Maximum on-disk artifact size we are willing to register. */
const MAX_ARTIFACT_BYTES = 50 * 1024 * 1024 // 50 MB

/**
 * Decode a file read into the document text the shell renders, and decide its resource root.
 *
 * Multi-file Quarto sites reference sibling-of-parent assets (../site_libs/...) via relative
 * <link>/<script> tags. A nested srcdoc iframe cannot fetch those cross-origin `vscode-resource:`
 * URLs (verified empirically, including that a `src`-navigated nested iframe hits VS Code's own frame
 * protections), so the referenced stylesheets/scripts are inlined into the document text (see
 * inlineRelativeAssets.ts) and the detected site directory is rooted too.
 *
 * Never for marketplace files: their trust is bound to the exact verified bytes, and inlining would
 * pull unverified sibling files (a planted site_libs, search.json, ../x.js) into the trusted snapshot.
 * They are decoded as they are and keep their own directory as the only root.
 */
export async function buildFileSnapshot(
	fsPath: string,
	bytes: Uint8Array,
	opts: { isMarketplace: boolean; localResourceRoot?: string },
): Promise<{ html: string; localResourceRoot?: string; isMultiFileSite: boolean }> {
	let html = new TextDecoder("utf-8").decode(bytes)
	let localResourceRoot = opts.localResourceRoot
	let isMultiFileSite = false
	if (!localResourceRoot && !opts.isMarketplace) {
		const dirPath = path.dirname(fsPath)
		const siteRoot = findQuartoSiteRoot(dirPath)
		if (siteRoot && siteRoot !== dirPath) {
			localResourceRoot = siteRoot
			isMultiFileSite = true
			html = await inlineRelativeAssets(html, dirPath)
		}
	}
	return { html, localResourceRoot, isMultiFileSite }
}

export type ArtifactChangeKind = "added" | "updated" | "removed" | "cleared"
export interface ArtifactChange {
	kind: ArtifactChangeKind
	ref?: ArtifactRef
}

/**
 * Owns the lifecycle of every artifact that can appear in the AI-Hydro HTML
 * Preview panel.
 *
 * Responsibilities:
 *   • Materialize inline HTML to disk so the preview pipeline only ever
 *     deals with real files.
 *   • Compute and cache a deterministic ID per artifact (so the same file
 *     registered twice does not create duplicates).
 *   • Detect whether scripts should be enabled by default.
 *   • Notify subscribers (the controller, the preview provider) when the
 *     set of artifacts changes.
 *
 * Deliberately stateless w.r.t. the webview: the service does NOT know
 * anything about VS Code WebviewPanels, CSP, or URI resolution. Those
 * concerns live in `VscodeHtmlPreviewProvider`.
 */
export class ArtifactPreviewService {
	private readonly artifacts = new Map<string, ArtifactRef>()
	private readonly listeners = new Set<(c: ArtifactChange) => void>()
	private readonly inlineDir: vscode.Uri
	/** Per-document execution allowances (see artifactTrust.ts). */
	private readonly trust = new ArtifactTrustStore()

	constructor(private readonly context: vscode.ExtensionContext) {
		this.inlineDir = vscode.Uri.joinPath(context.globalStorageUri, "html-artifacts")
	}

	/** Register an HTML file already on disk (workspace file or absolute path). */
	async registerFile(opts: {
		fsPath: string
		title?: string
		preferredMode?: DetectedMode
		metadata?: Readonly<Record<string, string>>
		localResourceRoot?: string
		localResourceRootAlias?: string
		trustSource?: ArtifactTrustSource
		marketplace?: MarketplaceTrustInfo
		/**
		 * For a "marketplace" file: the index sha256 the exact bytes rendered (and later allowed)
		 * must equal. Checked on the raw bytes of the read that produces the snapshot, so a file
		 * swapped between the on-disk check and this read can never be rendered as trusted.
		 */
		marketplaceExpectedSha256?: string
	}): Promise<ArtifactRef> {
		const fileUri = vscode.Uri.file(path.resolve(opts.fsPath))
		const bytes = await vscode.workspace.fs.readFile(fileUri)
		this.assertSize(bytes.byteLength, fileUri.fsPath)
		// A file under the marketplace install roots (opts.marketplace holds the host's verdict for it, whatever
		// the state) renders exactly the bytes that are verified: no inlined siblings, no widened site root.
		const isMarketplace = opts.trustSource === "marketplace" || opts.marketplace !== undefined
		const { html, localResourceRoot, isMultiFileSite } = await buildFileSnapshot(fileUri.fsPath, bytes, {
			isMarketplace,
			localResourceRoot: opts.localResourceRoot,
		})
		let trustSource = opts.trustSource
		let marketplace = opts.marketplace
		if (trustSource === "marketplace") {
			// Hash the raw bytes of this very read (a BOM or invalid UTF-8 survives); the rendered `html`
			// is decoded from the same bytes, so what is verified is what is shown.
			if (!opts.marketplaceExpectedSha256 || sha256Hex(bytes) !== opts.marketplaceExpectedSha256) {
				trustSource = "unsigned-module"
				marketplace = marketplace ? { ...marketplace, state: "tampered" } : undefined
			}
		}
		const ref = this.buildRef({
			fsPath: fileUri.fsPath,
			title: opts.title ?? path.basename(fileUri.fsPath),
			source: "file",
			html,
			preferredMode: opts.preferredMode,
			metadata: isMultiFileSite ? { ...opts.metadata, multiFileSite: "true" } : opts.metadata,
			localResourceRoot,
			localResourceRootAlias: opts.localResourceRootAlias,
			trustSource,
			marketplace,
		})
		this.upsert(ref)
		return ref
	}

	/**
	 * Register an inline HTML string by writing it to a stable on-disk path
	 * inside `globalStorageUri/html-artifacts/`. Reusing the same title
	 * overwrites the same file rather than producing duplicate artifacts.
	 */
	async registerInline(opts: {
		html: string
		title?: string
		preferredMode?: DetectedMode
		trustSource?: ArtifactTrustSource
	}): Promise<ArtifactRef> {
		const bytes = new TextEncoder().encode(opts.html)
		this.assertSize(bytes.byteLength, opts.title ?? "inline")
		await vscode.workspace.fs.createDirectory(this.inlineDir)
		const title = opts.title?.trim() || `inline_${Date.now()}`
		const safeBase = title.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 80)
		const fileName = `${safeBase || "inline"}.html`
		const fileUri = vscode.Uri.joinPath(this.inlineDir, fileName)
		await vscode.workspace.fs.writeFile(fileUri, bytes)
		const ref = this.buildRef({
			fsPath: fileUri.fsPath,
			title,
			source: "inline",
			html: opts.html,
			preferredMode: opts.preferredMode,
			trustSource: opts.trustSource,
		})
		this.upsert(ref)
		return ref
	}

	get(id: string): ArtifactRef | undefined {
		return this.artifacts.get(id)
	}

	/** Whether the document may use the Python kernel and hand work to the agent. */
	canExecute(id: string): boolean {
		const ref = this.artifacts.get(id)
		return Boolean(ref) && this.trust.isAllowed(trustSubject(ref as ArtifactRef))
	}

	/**
	 * Allow or revoke execution for one document. Returns the resulting state;
	 * an untrusted document can never be allowed.
	 */
	setExecutionAllowed(id: string, allowed: boolean): boolean {
		const ref = this.artifacts.get(id)
		if (!ref) {
			return false
		}
		if (allowed) {
			this.trust.allow(trustSubject(ref))
		} else {
			this.trust.revoke(id)
		}
		// Deliberately no `emit`: service changes rebuild the whole preview panel
		// (VscodeHtmlPreviewProvider.refreshPanel). An allowance change only needs the
		// updated item pushed to the webview, which the controller does.
		return this.trust.isAllowed(trustSubject(ref))
	}

	/** Update the host-computed marketplace state of a registered document (e.g. after consent). */
	setMarketplace(id: string, marketplace: MarketplaceTrustInfo): void {
		const ref = this.artifacts.get(id)
		if (ref) {
			ref.marketplace = marketplace
		}
	}

	list(): ArtifactRef[] {
		return Array.from(this.artifacts.values())
	}

	remove(id: string): boolean {
		const existing = this.artifacts.get(id)
		const removed = this.artifacts.delete(id)
		this.trust.revoke(id)
		if (removed && existing) {
			this.emit({ kind: "removed", ref: existing })
		}
		return removed
	}

	clear(): void {
		if (this.artifacts.size === 0) return
		for (const id of this.artifacts.keys()) {
			this.trust.revoke(id)
		}
		this.artifacts.clear()
		this.emit({ kind: "cleared" })
	}

	/** Root directories that need to be in the webview's `localResourceRoots`. */
	getLocalResourceRoots(): vscode.Uri[] {
		const roots = new Map<string, vscode.Uri>()
		roots.set(this.inlineDir.toString(), this.inlineDir)
		for (const a of this.artifacts.values()) {
			const dirUri = vscode.Uri.file(a.dirFsPath)
			roots.set(dirUri.toString(), dirUri)
			if (a.localResourceRoot) {
				const packageRoot = vscode.Uri.file(a.localResourceRoot)
				roots.set(packageRoot.toString(), packageRoot)
				// The alias spelling is re-verified on every call; if it no longer resolves to the real root
				// (a retargeted link) only the real root stays granted.
				if (a.localResourceRootAlias && spelledRootStillResolves(a.localResourceRootAlias, a.localResourceRoot)) {
					const aliasRoot = vscode.Uri.file(a.localResourceRootAlias)
					roots.set(aliasRoot.toString(), aliasRoot)
				}
			}
		}
		for (const wf of vscode.workspace.workspaceFolders ?? []) {
			roots.set(wf.uri.toString(), wf.uri)
		}
		return Array.from(roots.values())
	}

	onChange(cb: (c: ArtifactChange) => void): vscode.Disposable {
		this.listeners.add(cb)
		return new vscode.Disposable(() => this.listeners.delete(cb))
	}

	// ─── Internals ─────────────────────────────────────────────────────────

	private buildRef(args: {
		fsPath: string
		title: string
		source: "file" | "inline"
		html: string
		preferredMode?: DetectedMode
		metadata?: Readonly<Record<string, string>>
		localResourceRoot?: string
		localResourceRootAlias?: string
		trustSource?: ArtifactTrustSource
		marketplace?: MarketplaceTrustInfo
	}): ArtifactRef {
		const byteLength = getHtmlUtf8ByteLength(args.html)
		const contentHash = createHash("sha256").update(args.html).digest("hex")
		const id = `${args.source}_${createHash("sha1").update(args.fsPath).digest("hex").slice(0, 16)}`
		const mode = args.preferredMode ?? detectMode(args.html)
		return {
			id,
			title: args.title,
			source: args.source,
			mode,
			fsPath: args.fsPath,
			dirFsPath: path.dirname(args.fsPath),
			contentHash,
			createdAt: Date.now(),
			html: args.html,
			byteLength,
			localResourceRoot: args.localResourceRoot,
			localResourceRootAlias: args.localResourceRootAlias,
			trustSource: args.trustSource ?? "document",
			marketplace: args.marketplace,
			metadata: {
				timestamp: new Date().toISOString(),
				source: args.source,
				contentType: "text/html",
				detectedMode: mode,
				byteLength: String(byteLength),
				...args.metadata,
			},
		}
	}

	private upsert(ref: ArtifactRef): void {
		const existing = this.artifacts.get(ref.id)
		if (existing && (existing.contentHash !== ref.contentHash || existing.trustSource !== ref.trustSource)) {
			// A re-registration with different bytes or provenance never inherits the
			// previous document's allowance.
			this.trust.revoke(ref.id)
		}
		this.artifacts.set(ref.id, ref)
		this.emit({ kind: existing ? "updated" : "added", ref })
	}

	private emit(change: ArtifactChange): void {
		for (const cb of this.listeners) {
			try {
				cb(change)
			} catch (err) {
				console.error("[ArtifactPreviewService] listener threw:", err)
			}
		}
	}

	private assertSize(byteLength: number, label: string): void {
		if (byteLength > MAX_ARTIFACT_BYTES) {
			const mb = (byteLength / 1024 / 1024).toFixed(1)
			throw new Error(`Artifact too large (${mb} MB > ${MAX_ARTIFACT_BYTES / 1024 / 1024} MB): ${label}`)
		}
	}
}
