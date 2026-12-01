/**
 * Reads a catalogue entry's human scientific-review attestation.
 *
 * The Modules API carries it as `certification.scientific_review` (null until a
 * person has reviewed the content); `courses.json` has no such field at all.
 * The result is a short string for the webview: empty means "no human review
 * recorded", which makes the card show "Draft — AI-assisted review only" and
 * suppresses "Official" / "Reviewed".
 *
 * Fails closed: only a positive attestation counts. Anything else ("pending",
 * "not reviewed", "requested", "TBD", an unknown shape) is "no review", so an
 * unrecognised value can never read as a review.
 */

/** Strings that positively attest a human review (matched trimmed, case-insensitive). */
const REVIEWED_STRINGS = new Set(["reviewed", "approved", "human-reviewed"])

/** Object `status` values compatible with a completed review. */
const REVIEWED_STATUSES = new Set(["reviewed", "approved", "human-reviewed", "complete", "completed"])

function text(value: unknown): string {
	return typeof value === "string" ? value.trim() : ""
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
		const v = raw.trim().toLowerCase()
		return REVIEWED_STRINGS.has(v) ? v : ""
	}
	if (raw && typeof raw === "object" && !Array.isArray(raw)) {
		const r = raw as Record<string, unknown>
		const reviewer = text(r.reviewer) || text(r.reviewed_by) || text(r.reviewedBy)
		const date = text(r.date) || text(r.reviewed_at) || text(r.reviewedAt)
		const status = text(r.status).toLowerCase()
		if (!reviewer || !date || (status && !REVIEWED_STATUSES.has(status))) {
			return ""
		}
		return reviewer
	}
	return ""
}
