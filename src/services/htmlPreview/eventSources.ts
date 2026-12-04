/**
 * Event sources only the extension host may stamp. A document (or the webview shell
 * relaying it) can claim any source string, so the relay path accepts only the sources
 * the webview really sends and records everything else as `bridge`. The session service
 * writes kernel-owned cell fields (`lastError`, error and run status, `source`) only from
 * events carrying a host-owned source.
 */

/** Sources the webview bridge sends (`previewBridge.ts`, `HtmlPreviewView.tsx`). */
const RELAYABLE_SOURCES: ReadonlySet<string> = new Set(["user", "system", "bridge", "untrusted-document"])

/** Sources whose events are real host-side execution results; only these may write cell status. */
export const KERNEL_SOURCES: ReadonlySet<string> = new Set(["kernel", "host"])

// Format characters (zero-width space/joiner, BOM, bidi marks, soft hyphen, ...) and whitespace.
const INVISIBLE = /[\p{Cf}\p{Z}\s]/gu

/**
 * The source a document-relayed event is recorded under. Compared after NFKC, trimming,
 * lowercasing and removal of invisible characters, so "Kernel", " kernel" and
 * "ker​nel" cannot pass as kernel-attributed. Only an exact allowlisted source
 * survives (in its canonical spelling); anything else becomes `bridge`.
 */
export function relayableSource(claimed: string): string {
	const normalised = claimed.normalize("NFKC").replace(INVISIBLE, "").toLowerCase()
	return RELAYABLE_SOURCES.has(normalised) ? normalised : "bridge"
}
