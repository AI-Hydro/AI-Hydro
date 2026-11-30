/**
 * How the Research Gallery labels an item's source and review state.
 *
 * `trustLevel` in gallery.json is the publisher's own claim, and content cannot
 * grant itself review. So "official" and "reviewed" are never shown as review
 * states: unless the host passed a positive human-review attestation
 * (`scientificReview`, produced fail-closed by `scientificReviewOf`), such an
 * item shows "Draft — AI-assisted review only". Community and Local describe
 * provenance, not review, and keep their labels.
 */

import { DRAFT_AI_REVIEW_LABEL, DRAFT_AI_REVIEW_TITLE } from "../html_preview/reviewLabels"

export type GalleryTrustLevel = "official" | "reviewed" | "community" | "local"

/** Source/publisher filter values. `aihydro` covers items the catalogue lists as official or reviewed. */
export type GallerySourceFilter = "all" | "aihydro" | "community" | "local"

export const SOURCE_FILTER_OPTIONS: ReadonlyArray<{ value: GallerySourceFilter; label: string }> = [
	{ value: "all", label: "All sources" },
	{ value: "aihydro", label: "AI-Hydro" },
	{ value: "community", label: "Community" },
	{ value: "local", label: "Local" },
]

export function matchesSourceFilter(level: GalleryTrustLevel, filter: GallerySourceFilter): boolean {
	if (filter === "all") return true
	if (filter === "aihydro") return level === "official" || level === "reviewed"
	return level === filter
}

export interface GalleryTrustLabel {
	text: string
	title: string
	/** chrome token family for the colour */
	tone: "draft" | "accent" | "ok" | "muted" | "pack"
}

export function galleryTrustLabel(item: { trustLevel: GalleryTrustLevel; scientificReview?: string }): GalleryTrustLabel {
	const level = item.trustLevel
	if (level === "community") return { text: "Community", title: "Community-contributed item", tone: "muted" }
	if (level === "local") return { text: "Local", title: "Saved on this computer", tone: "pack" }
	if (typeof item.scientificReview !== "string" || !item.scientificReview.trim()) {
		return { text: DRAFT_AI_REVIEW_LABEL, title: DRAFT_AI_REVIEW_TITLE, tone: "draft" }
	}
	return level === "official"
		? { text: "Official", title: "Human scientific review recorded", tone: "accent" }
		: { text: "Reviewed", title: "Human scientific review recorded", tone: "ok" }
}
