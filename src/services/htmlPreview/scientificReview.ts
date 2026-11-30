/**
 * Reads a catalogue entry's human scientific-review attestation.
 *
 * The Modules API carries it as `certification.scientific_review` (null until a
 * person has reviewed the content); `courses.json` has no such field at all.
 * The result is a short string for the webview: empty means "no human review
 * recorded", which makes the card show "Draft — AI-assisted review only" and
 * suppresses "Official" / "Reviewed". Absent, null, blank and placeholder values
 * all map to empty, so a missing field can never read as a review.
 */

const NOT_A_REVIEW = new Set(["", "none", "null", "n/a", "na", "pending", "draft", "unreviewed", "ai", "ai-assisted", "false"])

function clean(value: unknown): string {
	if (typeof value !== "string") {
		return ""
	}
	const v = value.trim()
	return NOT_A_REVIEW.has(v.toLowerCase()) ? "" : v
}

export function scientificReviewOf(item: unknown): string {
	if (!item || typeof item !== "object") {
		return ""
	}
	const record = item as Record<string, unknown>
	const certification = record.certification as Record<string, unknown> | null | undefined
	const raw =
		certification?.scientific_review ?? certification?.scientificReview ?? record.scientificReview ?? record.scientific_review
	if (typeof raw === "string") {
		return clean(raw)
	}
	if (raw && typeof raw === "object" && !Array.isArray(raw)) {
		// An attestation object counts only when it names a status or a reviewer.
		const r = raw as Record<string, unknown>
		return clean(r.status) || clean(r.reviewer) || clean(r.reviewed_by) || clean(r.reviewedBy)
	}
	return ""
}
