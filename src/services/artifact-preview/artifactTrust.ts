import * as fs from "node:fs/promises"
import * as path from "node:path"
import { aihydroHome } from "@shared/aihydro/aihydroHome"
import { type ArtifactTrustSource, isTrustedArtifactSource, type MarketplaceTrustInfo } from "@shared/artifactTrust"
import { isIsolatedLocalE2E } from "@/services/test/isIsolatedLocalE2E"

declare const __AIHYDRO_E2E__: boolean | undefined

/**
 * Host-side execution-trust enforcement for Studio documents. See
 * `src/shared/artifactTrust.ts` for the model. This file owns the state
 * (per-document allowances) and the source classification.
 */

interface TrustSubject {
	id: string
	contentHash: string
	trustSource: ArtifactTrustSource
	/**
	 * The shell renders this exact hashed snapshot (`srcdoc`) rather than loading the
	 * live file from disk. A document served from a live URL can change after it was
	 * allowed, so it can never hold an allowance.
	 */
	servedFromSnapshot: boolean
}

function eligible(subject: TrustSubject): boolean {
	if (!isTrustedArtifactSource(subject.trustSource) || !subject.servedFromSnapshot) {
		return false
	}
	// The e2e source exists only in Playwright builds, and only for the isolated Playwright host.
	if (typeof __AIHYDRO_E2E__ === "undefined" || __AIHYDRO_E2E__) {
		if (subject.trustSource === "e2e-fixture") {
			return isIsolatedLocalE2E()
		}
	}
	return true
}

/**
 * Per-document allowances, in memory for the lifetime of the extension host.
 * An allowance is bound to the document's content hash: if the file changes the
 * allowance silently lapses, and a restart clears everything.
 */
export class ArtifactTrustStore {
	private readonly allowances = new Map<string, string>()

	/** Allow execution. Refuses (returns false) for any ineligible document. */
	allow(subject: TrustSubject): boolean {
		if (!eligible(subject)) {
			return false
		}
		this.allowances.set(subject.id, subject.contentHash)
		return true
	}

	revoke(id: string): void {
		this.allowances.delete(id)
	}

	isAllowed(subject: TrustSubject | undefined): boolean {
		return Boolean(subject && eligible(subject) && this.allowances.get(subject.id) === subject.contentHash)
	}
}

export type ExecutionDenial = "untrusted" | "not-allowed" | "changed-on-disk"

export function executionDenialMessage(source: ArtifactTrustSource, reason: ExecutionDenial): string {
	if (reason === "not-allowed") {
		return 'denied: execution has not been allowed for this document. Use "Allow execution" in the Studio trust bar.'
	}
	if (reason === "changed-on-disk") {
		return "denied: this lesson changed on disk since it was installed, so its code will not run. Reinstall it from the marketplace."
	}
	return source === "unsigned-module"
		? "denied: document is an unsigned marketplace module, not a trusted executable module"
		: "denied: document is not an executable module"
}

// ─── Source classification ──────────────────────────────────────────────

async function realpathOr(candidate: string): Promise<string> {
	try {
		return await fs.realpath(candidate)
	} catch {
		return path.resolve(candidate)
	}
}

export function containedBy(candidate: string, parent: string): boolean {
	const relative = path.relative(parent, candidate)
	return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative))
}

/** Marketplace install roots (modules and courses). Their content is unsigned; see classifyArtifactFile. */
export function marketplaceInstallRoots(aihydroDir = aihydroHome()): string[] {
	return [path.join(aihydroDir, "modules"), path.join(aihydroDir, "courses")]
}

/** Symlink-safe: both sides are resolved with realpath before comparing. */
export async function isUnsignedMarketplacePath(fsPath: string, aihydroDir = aihydroHome()): Promise<boolean> {
	const resolved = await realpathOr(fsPath)
	for (const root of marketplaceInstallRoots(aihydroDir)) {
		if (containedBy(resolved, await realpathOr(root))) {
			return true
		}
	}
	return false
}

/**
 * Test-only trust seam for the isolated Playwright extension host: paths listed in
 * `AIHYDRO_E2E_TRUSTED_FIXTURES` (path-delimiter separated files or directories)
 * are "e2e-fixture". Inert unless E2E_TEST=true and AIHYDRO_ENVIRONMENT=local.
 */
async function isE2ETrustedFixture(fsPath: string, env: NodeJS.ProcessEnv): Promise<boolean> {
	if (typeof __AIHYDRO_E2E__ !== "undefined" && !__AIHYDRO_E2E__) {
		return false
	}
	if (!isIsolatedLocalE2E(env)) {
		return false
	}
	const raw = env.AIHYDRO_E2E_TRUSTED_FIXTURES
	if (!raw) {
		return false
	}
	const resolved = await realpathOr(fsPath)
	for (const entry of raw.split(path.delimiter).filter(Boolean)) {
		if (containedBy(resolved, await realpathOr(entry))) {
			return true
		}
	}
	return false
}

/**
 * Classify a file about to be registered. `installedPack` is the result of the
 * Learning Pack registry lookup, which also re-verifies the installed bytes
 * against the pack's signed checksums (see resolveInstalledLearningPackArtifact).
 *
 * `marketplace` is the host's verification of an installed marketplace file
 * (evaluateMarketplaceFile): a file under the install roots becomes "marketplace" only when its bytes
 * still equal the index sha256 recorded at install. Without that verdict (no hash, changed on disk,
 * or a hand-placed file) it stays "unsigned-module" and read-only.
 */
export async function classifyArtifactFile(
	fsPath: string,
	opts: { installedPack: boolean; aihydroDir?: string; env?: NodeJS.ProcessEnv; marketplace?: MarketplaceTrustInfo },
): Promise<ArtifactTrustSource> {
	if (opts.installedPack) {
		return "learning-pack"
	}
	if (await isUnsignedMarketplacePath(fsPath, opts.aihydroDir)) {
		const state = opts.marketplace?.state
		return state === "needs-consent" || state === "reconsent" || state === "consented" ? "marketplace" : "unsigned-module"
	}
	if (typeof __AIHYDRO_E2E__ === "undefined" || __AIHYDRO_E2E__) {
		if (await isE2ETrustedFixture(fsPath, opts.env ?? process.env)) {
			return "e2e-fixture"
		}
	}
	return "document"
}
