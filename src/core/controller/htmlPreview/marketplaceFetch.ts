import axios from "axios"
import { AiHydroEnv } from "@/config"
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

/**
 * Best-effort read of one index entry's hashes. undefined when the index is unreachable, the entry
 * is missing, or it carries no (consistent) hashes: the content is then installed unverified and
 * stays read-only.
 */
export async function fetchIndexHashes(kind: IndexKind, id: string): Promise<IndexHashes | undefined> {
	try {
		const response = await axios.get(`${AiHydroEnv.config().modulesBaseUrl}/${kind}.json`, {
			headers: { "User-Agent": "aihydro-vscode-extension" },
			timeout: 15000,
		})
		const entries: any[] = Array.isArray(response.data) ? response.data : []
		const entry = entries.find((e) =>
			kind === "modules" ? (e?.moduleId || e?.id) === id : (e?.courseId || e?.course_id || e?.id) === id,
		)
		return readIndexHashes(entry)
	} catch {
		return undefined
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
