import { describe, it } from "mocha"
import "should"
import { VscodeMapPanelProvider } from "../VscodeMapPanelProvider"

const normalize = (item: Record<string, unknown>, source: "remote" | "built_in" | "local" = "remote") =>
	(
		VscodeMapPanelProvider as unknown as { normalizeResearchGalleryItem: (i: unknown, s: string) => any }
	).normalizeResearchGalleryItem(item, source)

describe("Research Gallery review attestation", () => {
	it("is empty when the catalogue item carries none, whatever its trustLevel", () => {
		normalize({ id: "a", trustLevel: "official" }).scientificReview.should.equal("")
		normalize({ id: "b", trustLevel: "reviewed" }).scientificReview.should.equal("")
		normalize({ id: "c" }, "built_in").scientificReview.should.equal("")
	})

	it("fails closed on placeholder attestations", () => {
		normalize({ id: "d", certification: { scientific_review: "pending review" } }).scientificReview.should.equal("")
	})

	it("passes an allowlisted attestation through", () => {
		normalize({ id: "e", certification: { scientific_review: "Reviewed" } }).scientificReview.should.equal("reviewed")
		normalize({
			id: "f",
			certification: { scientific_review: { reviewer: "Dr. A", date: "2026-12-01" } },
		}).scientificReview.should.equal("Dr. A")
	})
})
