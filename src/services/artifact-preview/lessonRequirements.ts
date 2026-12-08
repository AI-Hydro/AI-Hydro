/**
 * What a lesson says it needs (S1 of the Studio package check).
 *
 * The packages come from the lesson's own module manifest, read by the host from the hashed snapshot
 * (`ArtifactRef.html`) it already verified for the trust gate. Nothing here accepts a name from a webview or a
 * document message. A name is only a name: it has to match a strict pattern (no options, specifiers, URLs or paths,
 * so it can never become a pip flag or a requirement other than "this distribution"), and the set of names the host
 * will ever install is a short list that only an extension update can extend.
 *
 * Pure: no VS Code, no file system, no process.
 */

/** Packages the AI-Hydro Studio environment may install for a lesson. Compared after PEP 503 normalisation. */
export const STUDIO_INSTALL_ALLOWLIST: readonly string[] = [
	"numpy",
	"scipy",
	"pandas",
	"matplotlib",
	"xarray",
	"netcdf4",
	"dataretrieval",
	"pygeohydro",
	"manim",
]

/**
 * Allowlisted packages that can be installed (wheels only) on some systems and not others. `manim` needs `pycairo`,
 * which PyPI ships as wheels for Windows only (checked 2026-12-08), so `--only-binary=:all:` can never resolve it on
 * macOS or Linux. Everything else is still checked with a dry run before the install is offered (see lessonPreflight),
 * so this list only saves a learner the click; it never makes a package installable.
 */
export const STUDIO_INSTALL_PLATFORMS: Readonly<Record<string, readonly NodeJS.Platform[]>> = {
	manim: ["win32"],
}

/** At most this many names are read from one lesson; more than this and the whole declaration is ignored. */
export const MAX_REQUIREMENT_NAMES = 16

/** A distribution name: ASCII letters, digits, `.`, `_`, `-`; starts and ends alphanumeric; at most 64 characters. */
export const REQUIREMENT_NAME = /^[A-Za-z0-9](?:[A-Za-z0-9._-]{0,62}[A-Za-z0-9])?$/

const MANIFEST_BLOCK = /<script\b[^>]*\btype\s*=\s*["']application\/vnd\.aihydro\.module\+json["'][^>]*>([\s\S]*?)<\/script\s*>/gi

/** PEP 503 name normalisation: lower case, each run of `-`, `_`, `.` becomes one `-`. */
export function normalizeRequirementName(name: string): string {
	return name.toLowerCase().replace(/[-_.]+/g, "-")
}

export function isValidRequirementName(value: unknown): value is string {
	return typeof value === "string" && REQUIREMENT_NAME.test(value)
}

export function isInstallable(name: string): boolean {
	return STUDIO_INSTALL_ALLOWLIST.includes(normalizeRequirementName(name))
}

/** Whether an allowlisted name can be installed from wheels on this platform at all (see STUDIO_INSTALL_PLATFORMS). */
export function isInstallableOn(name: string, platform: NodeJS.Platform): boolean {
	if (!isInstallable(name)) return false
	const only = STUDIO_INSTALL_PLATFORMS[normalizeRequirementName(name)]
	return !only || only.includes(platform)
}

export interface LessonRequirements {
	/** Normalised names the lesson cannot run without. */
	required: string[]
	/** Normalised names the lesson can do without (an optional lesson, or `optional_python`). */
	optional: string[]
}

export const NO_REQUIREMENTS: LessonRequirements = Object.freeze({ required: [], optional: [] }) as LessonRequirements

function namesFrom(value: unknown): string[] {
	if (!Array.isArray(value)) return []
	const out: string[] = []
	for (const entry of value) {
		// A malformed entry is dropped, never repaired: it must not become anything the host acts on.
		if (isValidRequirementName(entry)) out.push(normalizeRequirementName(entry))
	}
	return out
}

/**
 * Read the declared packages from a lesson's HTML. Exactly one `vnd.aihydro.module+json` block, strict JSON, an
 * object with a `requires` object. Anything else (no block, two blocks, bad JSON, too many names) yields no
 * requirements: the check then says nothing rather than guessing. Never throws.
 */
export function readLessonRequirements(html: string): LessonRequirements {
	try {
		const blocks = [...html.matchAll(MANIFEST_BLOCK)]
		if (blocks.length !== 1) return NO_REQUIREMENTS
		const manifest: unknown = JSON.parse(blocks[0][1].trim())
		if (typeof manifest !== "object" || manifest === null || Array.isArray(manifest)) return NO_REQUIREMENTS
		const requires = (manifest as Record<string, unknown>).requires
		if (typeof requires !== "object" || requires === null || Array.isArray(requires)) return NO_REQUIREMENTS
		const record = requires as Record<string, unknown>
		const declared = [record.python, record.optional_python].flatMap((v) => (Array.isArray(v) ? v : []))
		if (declared.length > MAX_REQUIREMENT_NAMES) return NO_REQUIREMENTS
		const python = namesFrom(record.python)
		const optionalPython = namesFrom(record.optional_python)
		// `requires.optional: true` marks the whole `python` list as nice-to-have (a video lesson that needs manim).
		const wholeLessonOptional = record.optional === true
		const required = wholeLessonOptional ? [] : python
		const optional = [...(wholeLessonOptional ? python : []), ...optionalPython]
		const requiredSet = new Set(required)
		return {
			required: [...requiredSet],
			optional: [...new Set(optional)].filter((name) => !requiredSet.has(name)),
		}
	} catch {
		return NO_REQUIREMENTS
	}
}

/** Every name a lesson declares, required first. */
export function declaredNames(requirements: LessonRequirements): string[] {
	return [...requirements.required, ...requirements.optional]
}

/**
 * The module a failed import named, as a declared package name: only a top-level module (no dot) that the lesson
 * declares counts, so a missing submodule or an undeclared dependency never offers an install.
 */
export function declaredNameForMissingModule(moduleName: string, requirements: LessonRequirements): string | undefined {
	if (!moduleName || moduleName.includes(".")) return undefined
	const normalized = normalizeRequirementName(moduleName)
	return declaredNames(requirements).find((name) => name === normalized)
}
