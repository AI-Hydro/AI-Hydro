import { ShowMessageType } from "@shared/proto/host/window"
import axios from "axios"
import { AiHydroEnv } from "@/config"
import { HostProvider } from "@/hosts/host-provider"
import { expectedShaForUrl, type IndexHashes, readIndexHashes, sha256Hex } from "@/services/htmlPreview/marketplaceIndex"
import { assertTrustedMarketplaceRedirect } from "./marketplaceUrlAllowlist"

/**
 * Raw bytes are verified, never decoded text or re-serialised JSON: a BOM, invalid UTF-8 or JSON
 * formatting would otherwise change the hash. Callers decode only after the check.
 */

/** The index and raw.githubusercontent.com can lag each other briefly (CDN cache, bot rebuild). */
export class MarketplaceIndexStaleError extends Error {
	constructor(readonly url: string) {
		super("The marketplace index is updating; try again shortly.")
		this.name = "MarketplaceIndexStaleError"
	}
}

const RETRY_DELAY_MS = 2000

type IndexKind = "modules" | "courses"

export type IndexLookupStatus = "ok" | "no-hashes" | "unreachable"

export interface IndexLookup {
	status: IndexLookupStatus
	hashes?: IndexHashes
}

/**
 * Best-effort read of one index entry's hashes. "unreachable": the index could not be fetched.
 * "no-hashes": the entry is missing or carries no (consistent) hashes. Either way the content is
 * installed unverified and stays read-only; the caller tells the learner.
 */
export async function fetchIndexLookup(kind: IndexKind, id: string): Promise<IndexLookup> {
	let entries: any[]
	try {
		const response = await axios.get(`${AiHydroEnv.config().modulesBaseUrl}/${kind}.json`, {
			headers: { "User-Agent": "aihydro-vscode-extension" },
			timeout: 15000,
		})
		entries = Array.isArray(response.data) ? response.data : []
	} catch {
		return { status: "unreachable" }
	}
	const entry = entries.find((e) =>
		kind === "modules" ? (e?.moduleId || e?.id) === id : (e?.courseId || e?.course_id || e?.id) === id,
	)
	const hashes = readIndexHashes(entry)
	return hashes ? { status: "ok", hashes } : { status: "no-hashes" }
}

export async function fetchIndexHashes(kind: IndexKind, id: string): Promise<IndexHashes | undefined> {
	return (await fetchIndexLookup(kind, id)).hashes
}

/** Tell the learner, non-modally, why an install is read-only (it never fails silently). */
export function notifyReadOnlyInstall(status: IndexLookupStatus, what: string): void {
	try {
		const message =
			status === "unreachable"
				? `Installed read-only: the marketplace index could not be reached, so this ${what} could not be verified. Reinstall it later to check it.`
				: `Installed read-only: the marketplace index lists no checksum for this ${what}. Reinstall it later to check it.`
		HostProvider.window.showMessage({ type: ShowMessageType.WARNING, message })
	} catch {
		// no host UI (tests): the install result still stands
	}
}

export interface VerifiedBytes {
	bytes: Buffer
	/** The index sha256 the bytes were checked against; undefined when the index listed no hash for this exact URL. */
	verifiedSha256?: string
	/** The index hashes in effect for this download (the content_sha256 to bind consent to). */
	hashes?: IndexHashes
}

/**
 * Download `url` as raw bytes and, when the index lists a hash for that exact URL, require the
 * bytes to equal it. A mismatch is retried once (re-reading the index) after a short delay, then
 * fails with MarketplaceIndexStaleError. No listed hash: returns unverified bytes (read-only).
 */
export async function fetchVerifiedBytes(
	url: string,
	context: string,
	maxBytes: number,
	loadHashes: (refresh: boolean) => Promise<IndexHashes | undefined>,
	opts: { retryDelayMs?: number } = {},
): Promise<VerifiedBytes> {
	let hashes = await loadHashes(false)
	for (let attempt = 0; ; attempt++) {
		const response = await axios.get(url, {
			responseType: "arraybuffer",
			timeout: 30000,
			maxContentLength: maxBytes,
			maxBodyLength: maxBytes,
			beforeRedirect: (options) => assertTrustedMarketplaceRedirect(options, context),
		})
		const bytes = Buffer.from(response.data as ArrayBuffer)
		const expected = expectedShaForUrl(hashes, url)
		if (!expected) {
			return { bytes, hashes }
		}
		if (sha256Hex(bytes) === expected) {
			return { bytes, verifiedSha256: expected, hashes }
		}
		if (attempt >= 1) {
			throw new MarketplaceIndexStaleError(url)
		}
		await new Promise((resolve) => setTimeout(resolve, opts.retryDelayMs ?? RETRY_DELAY_MS))
		hashes = await loadHashes(true)
	}
}
