/**
 * Wording for review and edition state shown in Learn chrome. One place so the
 * catalogue card and the course header cannot drift apart.
 *
 * The content has had no human scientific review, so no surface may show
 * "Official" or "Reviewed" on its own: where `scientific_review` is null or
 * absent the label is DRAFT_AI_REVIEW_LABEL instead (owner decision 2026-11-30).
 */

export const DRAFT_AI_REVIEW_LABEL = "Draft — AI-assisted review only"

export const DRAFT_AI_REVIEW_TITLE =
	"No human scientific review has been recorded for this content. It was prepared and checked with AI assistance only."

/** "Student edition" / "Instructor edition", with " · v<version>" when the version is known. */
export function editionLabel(edition: string, version?: string): string {
	const base = edition === "instructor" ? "Instructor edition" : "Student edition"
	return version ? `${base} · v${version}` : base
}
