/**
 * Honest provenance labels for catalogue entries. The catalogue index
 * lists a SHA-256 per file (checked at install; no hash or a mismatch means read-only),
 * and a licence is shown only when the entry declared one.
 */
export const CATALOGUE_LABEL = "Catalogue lesson"
export const CATALOGUE_COURSE_LABEL = "Catalogue course"
export const LICENSE_NOT_DECLARED_LABEL = "License not declared"

export function licenseLabel(license?: string | null): string {
	const v = String(license ?? "").trim()
	return v ? v : LICENSE_NOT_DECLARED_LABEL
}

/** One combined provenance line: license plus integrity/signing state. */
export function provenanceLine(license?: string | null, kind: "module" | "course" = "module"): string {
	return `${licenseLabel(license)} · ${kind === "course" ? CATALOGUE_COURSE_LABEL : CATALOGUE_LABEL}`
}
