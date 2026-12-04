/**
 * Event sources only the extension host may stamp. A document (or the webview shell
 * relaying it) can claim any source string, so the relay path rewrites these to
 * `bridge` before an event is recorded, and the session service writes kernel-owned
 * cell fields (`lastError`, `source`, error status) only from events carrying one.
 */
export const HOST_OWNED_SOURCES: ReadonlySet<string> = new Set(["kernel", "host", "agent"])

/** Sources whose `cell.error` events are real execution failures. */
export const KERNEL_ERROR_SOURCES: ReadonlySet<string> = new Set(["kernel", "host"])

/** A source a document-relayed event may carry: reserved ones are recorded as `bridge`. */
export function relayableSource(claimed: string): string {
	return HOST_OWNED_SOURCES.has(claimed) ? "bridge" : claimed
}
