/**
 * Marketplace index hashes (ADR-010 Amendment 1, step 2).
 *
 * `api/modules.json` and `api/courses.json` in the curated Modules repo list, per entry, `files`
 * ([{path, sha256}], repo-relative) and `content_sha256` (sha256 of the lines "<sha256>  <path>\n" in
 * `files` order). The host verifies the exact bytes it downloads against these hashes. An index
 * without them cannot verify anything, so the content stays read-only (fail closed).
 */

import { createHash } from "crypto"

/** Files in the index are repo-relative and served from this prefix (the only raw prefix the host fetches). */
export const MARKETPLACE_RAW_BASE = "https://raw.githubusercontent.com/AI-Hydro/Modules/main/"

export interface IndexFile {
	path: string
	sha256: string
}

export interface IndexHashes {
	files: IndexFile[]
	contentSha256: string
}

const HEX64 = /^[0-9a-f]{64}$/

export function sha256Hex(data: Uint8Array | string): string {
	return createHash("sha256").update(data).digest("hex")
}

/** sha256 of the `sha256sum`-style listing the Modules build script uses for `content_sha256`. */
export function computeContentSha256(files: readonly IndexFile[]): string {
	return sha256Hex(files.map((f) => `${f.sha256}  ${f.path}\n`).join(""))
}

/**
 * Read `files` and `content_sha256` from one index entry. Returns undefined when either is absent,
 * malformed, or internally inconsistent (content_sha256 does not match `files`): such an entry
 * cannot anchor trust.
 */
export function readIndexHashes(entry: unknown): IndexHashes | undefined {
	if (!entry || typeof entry !== "object") {
		return undefined
	}
	const raw = entry as { files?: unknown; content_sha256?: unknown }
	if (!Array.isArray(raw.files) || raw.files.length === 0 || typeof raw.content_sha256 !== "string") {
		return undefined
	}
	const files: IndexFile[] = []
	for (const f of raw.files) {
		const p = (f as IndexFile | undefined)?.path
		const h = (f as IndexFile | undefined)?.sha256
		if (typeof p !== "string" || !p || typeof h !== "string" || !HEX64.test(h)) {
			return undefined
		}
		files.push({ path: p, sha256: h })
	}
	if (!HEX64.test(raw.content_sha256) || computeContentSha256(files) !== raw.content_sha256) {
		return undefined
	}
	return { files, contentSha256: raw.content_sha256 }
}

/** The index sha256 for the file served at exactly `url`, or undefined when the index lists no such file. */
export function expectedShaForUrl(hashes: IndexHashes | undefined, url: string): string | undefined {
	if (!hashes) {
		return undefined
	}
	return hashes.files.find((f) => `${MARKETPLACE_RAW_BASE}${f.path}` === url)?.sha256
}
