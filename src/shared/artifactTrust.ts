/**
 * Execution-trust model for documents opened in Studio (HTML Preview).
 *
 * A document may ask the Python kernel to run code, or start an agent task,
 * only when ALL of the following hold:
 *   1. its source is trusted: an installed, signed Learning Pack module whose
 *      installed bytes still verify against the signed checksums (checked at load), or a
 *      curated marketplace module/course whose bytes still equal the index sha256 recorded
 *      at install (checked at every open, see services/htmlPreview/marketplaceTrust.ts);
 *   2. the user explicitly allowed execution for this document (for a marketplace
 *      course/module: one consent bound to the course's index `content_sha256`); and
 *   3. the allowance is visible as a badge in the shell, with a revoke action.
 *
 * Everything else is a static document: it gets no kernel bridge and the host
 * rejects its run/agent requests. The host computes the state below and ships it
 * to the webview as read-only `HtmlPreviewItem.metadata`; the webview never
 * derives trust from document content. Shared by the extension host and the
 * webview so the badge and the enforcement read the same definition.
 */

/**
 * Build flag: true only in builds made for the Playwright suite (AIHYDRO_E2E_BUILD=true), false in
 * every other esbuild/vite build, where the `e2e-fixture` source below is compiled out entirely.
 * Undefined (ts-node unit tests) counts as compiled in; the host still gates it on
 * isIsolatedLocalE2E() at run time.
 */
declare const __AIHYDRO_E2E__: boolean | undefined

/** Where a document came from, as determined by the host (never by the document). */
export type ArtifactTrustSource =
	/** Installed, signature-verified Learning Pack module. */
	| "learning-pack"
	/**
	 * Test-only: a fixture the isolated Playwright extension host was told to trust
	 * (see classifyArtifactFile). Never assigned outside isIsolatedLocalE2E().
	 */
	| "e2e-fixture"
	/**
	 * Curated marketplace module/course whose on-disk bytes equal the index sha256 recorded at install.
	 * Assigned only by the host (classifyArtifactFile). Still needs the learner's consent bound to the
	 * course's `content_sha256` before it may run.
	 */
	| "marketplace"
	/** Marketplace module/course that cannot be verified (no index hash, or changed on disk): never runs. */
	| "unsigned-module"
	/** Any other HTML document (workspace file, agent-written inline HTML, external dashboard). */
	| "document"

export const ARTIFACT_TRUST_METADATA_KEYS = {
	source: "trustSource",
	/** "true" when the user has allowed execution for this document right now. */
	allowed: "executionAllowed",
	/** Host-set reason when an installed Learning Pack module failed its load-time integrity check. */
	integrityFailure: "trustIntegrityFailure",
	/** Host-set marketplace verification state (see MarketplaceTrustState). */
	marketplaceState: "marketplaceState",
	/** Host-set: whether the marketplace consent covers a "course" or a stand-alone "module". */
	marketplaceScope: "marketplaceScope",
} as const

/**
 * Marketplace verification state, computed by the host from the registry and the on-disk bytes.
 *  - unverifiable: no index hash was recorded at install (or no registry entry): read-only.
 *  - tampered: the bytes no longer equal the index hash recorded at install: read-only.
 *  - needs-consent / reconsent / consented: bytes verified; consent absent / for older content / current.
 */
export type MarketplaceTrustState = "unverifiable" | "tampered" | "needs-consent" | "reconsent" | "consented"

export interface MarketplaceTrustInfo {
	state: MarketplaceTrustState
	scope: "course" | "module"
	scopeId: string
	title: string
	/** Index `content_sha256` the consent is bound to. */
	contentSha256?: string
}

const MARKETPLACE_STATES: MarketplaceTrustState[] = ["unverifiable", "tampered", "needs-consent", "reconsent", "consented"]

export function isTrustedArtifactSource(source: ArtifactTrustSource | undefined): boolean {
	if (typeof __AIHYDRO_E2E__ === "undefined" || __AIHYDRO_E2E__) {
		if (source === "e2e-fixture") {
			return true
		}
	}
	return source === "learning-pack" || source === "marketplace"
}

export interface ArtifactTrustState {
	source: ArtifactTrustSource
	/** The document's source is eligible for execution (still needs the user's allowance). */
	trusted: boolean
	/** The user has allowed execution for this document. Only ever true when `trusted`. */
	allowed: boolean
	/** Kernel bridge and agent hand-off are enabled. Equals `trusted && allowed`. */
	canExecute: boolean
	/** Why a Learning Pack module was demoted to a static document (integrity check), if it was. */
	integrityFailure?: string
	/** Marketplace verification state, when the host reported one. */
	marketplace?: { state: MarketplaceTrustState; scope: "course" | "module" }
}

const KNOWN_SOURCES: ArtifactTrustSource[] = ["learning-pack", "marketplace", "unsigned-module", "document"]
if (typeof __AIHYDRO_E2E__ === "undefined" || __AIHYDRO_E2E__) {
	KNOWN_SOURCES.push("e2e-fixture")
}

/** Fail closed: anything missing or malformed is an untrusted, static document. */
export function readArtifactTrust(metadata: Readonly<Record<string, string>> | undefined): ArtifactTrustState {
	const raw = metadata?.[ARTIFACT_TRUST_METADATA_KEYS.source]
	const source = KNOWN_SOURCES.find((s) => s === raw) ?? "document"
	const trusted = isTrustedArtifactSource(source)
	const allowed = trusted && metadata?.[ARTIFACT_TRUST_METADATA_KEYS.allowed] === "true"
	const failure = metadata?.[ARTIFACT_TRUST_METADATA_KEYS.integrityFailure]
	const integrityFailure = typeof failure === "string" && failure ? failure.slice(0, 300) : undefined
	const mState = MARKETPLACE_STATES.find((m) => m === metadata?.[ARTIFACT_TRUST_METADATA_KEYS.marketplaceState])
	const mScope = metadata?.[ARTIFACT_TRUST_METADATA_KEYS.marketplaceScope] === "course" ? "course" : "module"
	return {
		source,
		trusted,
		allowed,
		canExecute: trusted && allowed,
		...(integrityFailure ? { integrityFailure } : {}),
		...(mState ? { marketplace: { state: mState, scope: mScope } } : {}),
	}
}

export function describeArtifactTrust(state: ArtifactTrustState): { label: string; detail: string } {
	if (typeof __AIHYDRO_E2E__ === "undefined" || __AIHYDRO_E2E__) {
		if (state.source === "e2e-fixture") {
			return state.allowed
				? { label: "Execution allowed", detail: "Test fixture. Python and agent hand-off are enabled for this document." }
				: { label: "Trusted, execution off", detail: "Test fixture. Allow it to enable Python and agent hand-off." }
		}
	}
	if (state.integrityFailure) {
		return {
			label: "Failed integrity check",
			detail: `Learning Pack failed integrity check: ${state.integrityFailure}. Treated as a static document; reinstall the pack to restore it.`,
		}
	}
	switch (state.source) {
		case "learning-pack": {
			const origin = "Signed Learning Pack module"
			return state.allowed
				? { label: "Execution allowed", detail: `${origin}. Python and agent hand-off are enabled for this document.` }
				: { label: "Trusted, execution off", detail: `${origin}. Allow it to enable Python and agent hand-off.` }
		}
		case "marketplace": {
			const what = state.marketplace?.scope === "course" ? "course" : "module"
			return state.allowed
				? {
						label: "Execution allowed",
						detail: `Marketplace ${what}, checked against the catalogue. Python and agent hand-off are enabled for this document.`,
					}
				: { label: "Read-only", detail: "Read-only until you allow code." }
		}
		case "unsigned-module":
			if (state.marketplace?.state === "tampered") {
				return {
					label: "Changed on disk",
					detail: "This lesson changed on disk since it was installed, so its code will not run. Reinstall it from the marketplace.",
				}
			}
			if (state.marketplace?.state === "unverifiable") {
				return {
					label: "Read-only course copy",
					detail: "This copy could not be checked against the marketplace catalogue, so AI-Hydro will not run its Python. Reinstall it from the marketplace to verify it.",
				}
			}
			return {
				label: "Read-only course copy",
				detail: "This copy was downloaded without a signature, so AI-Hydro will not run its Python. Install the signed Learning Pack to run cells.",
			}
		default:
			return {
				label: "Static document",
				detail: "Not a trusted AI-Hydro artifact. No Python kernel and no agent access.",
			}
	}
}
