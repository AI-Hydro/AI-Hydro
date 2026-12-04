/**
 * What the host records about a cell run. Only a kernel/host event writes these (see `eventSources.ts`); a
 * document-relayed event never does. Caps are applied here and again where the event is emitted.
 */

/** The executed code kept per cell. */
export const MAX_RECORDED_CODE_CHARS = 8 * 1024
/** The traceback tail kept per cell. */
export const MAX_RECORDED_TRACEBACK_CHARS = 4 * 1024
/** The output tail kept per cell. */
export const MAX_RECORDED_OUTPUT_CHARS = 2 * 1024

/** The first `max` characters, never ending on half a surrogate pair. */
export function head(text: string, max: number): string {
	if (text.length <= max) return text
	const cut = text.slice(0, max)
	const last = cut.charCodeAt(cut.length - 1)
	return last >= 0xd800 && last <= 0xdbff ? cut.slice(0, -1) : cut
}

/** The last `max` characters (the end of a traceback or an output is where the news is). */
export function tail(text: string, max: number): string {
	if (text.length <= max) return text
	const cut = text.slice(text.length - max)
	const first = cut.charCodeAt(0)
	return first >= 0xdc00 && first <= 0xdfff ? cut.slice(1) : cut
}

/** The text of a payload field if it is a string, else undefined. */
export function stringField(payload: Record<string, unknown>, key: string): string | undefined {
	const value = payload[key]
	return typeof value === "string" ? value : undefined
}

/** The output a failed or finished cell left, as one tail: stdout, then stderr. */
export function outputTail(payload: Record<string, unknown>): string | undefined {
	const parts = [stringField(payload, "stdout"), stringField(payload, "stderr")].filter((p): p is string => !!p)
	return parts.length ? tail(parts.join("\n"), MAX_RECORDED_OUTPUT_CHARS) : undefined
}
