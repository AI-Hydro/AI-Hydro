/**
 * A reference to one cell of a Studio lesson, small enough to put in a chat message as one line.
 *
 * "Ask AI-Hydro" on a cell adds `[studio-ref ...]` to the chat input (or to the first prompt of a new chat). The ref
 * names ids only. It never carries a title, lesson text or code: the host adds the cell's recorded facts as a labelled
 * block (`StudioContextForTask`), built from what the kernel ran, not from the page. Mirrors `shared/map/mapRef.ts`.
 */

export type StudioRefMode = "ask" | "explain"

export interface StudioRef {
	course_id?: string
	module_id: string
	cell_id: string
	mode: StudioRefMode
}

/** What an id may contain. Anything else is dropped, never repaired: the line is read by a model and by a person. */
const ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/
const MODES: ReadonlySet<string> = new Set(["ask", "explain"])

export const isStudioId = (value: unknown): value is string => typeof value === "string" && ID.test(value)

/** Validate a ref from a webview or a parsed chat line. Returns undefined when it names no usable cell. */
export function parseStudioRef(raw: unknown): StudioRef | undefined {
	if (!raw || typeof raw !== "object") return undefined
	const r = raw as Record<string, unknown>
	if (!isStudioId(r.module_id) || !isStudioId(r.cell_id)) return undefined
	const mode = typeof r.mode === "string" && MODES.has(r.mode) ? (r.mode as StudioRefMode) : "ask"
	const ref: StudioRef = { module_id: r.module_id, cell_id: r.cell_id, mode }
	if (isStudioId(r.course_id)) ref.course_id = r.course_id
	return ref
}

/** One line, `[studio-ref key=value ...]`, stable key order. Values are ids, so none needs quoting. */
export function formatStudioRef(ref: StudioRef): string {
	const parts: string[] = []
	if (ref.course_id) parts.push(`course=${ref.course_id}`)
	parts.push(`module=${ref.module_id}`, `cell=${ref.cell_id}`, `mode=${ref.mode}`)
	return `[studio-ref ${parts.join(" ")}]`
}

const REF_LINE = /\[studio-ref ((?:[a-z]+=[^\s\]]+ ?)+)\]/g

/** Every valid ref in a piece of text, in order. A malformed one is skipped. */
export function findStudioRefs(text: string): StudioRef[] {
	const found: StudioRef[] = []
	for (const match of text.matchAll(REF_LINE)) {
		const fields: Record<string, string> = {}
		for (const pair of match[1].trim().split(" ")) {
			const eq = pair.indexOf("=")
			if (eq > 0) fields[pair.slice(0, eq)] = pair.slice(eq + 1)
		}
		const ref = parseStudioRef({
			course_id: fields.course,
			module_id: fields.module,
			cell_id: fields.cell,
			mode: fields.mode,
		})
		if (ref) found.push(ref)
	}
	return found
}
