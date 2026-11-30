import { expect } from "chai"
import { scientificReviewOf } from "../scientificReview"

describe("scientificReviewOf", () => {
	it("is empty when the field is null, absent or the item is not an object", () => {
		expect(scientificReviewOf({ certification: { scientific_review: null } })).to.equal("")
		expect(scientificReviewOf({ certification: {} })).to.equal("")
		expect(scientificReviewOf({ trustLevel: "official" })).to.equal("")
		expect(scientificReviewOf(null)).to.equal("")
		expect(scientificReviewOf("official")).to.equal("")
	})

	it("treats blank and placeholder strings as no review", () => {
		for (const v of ["", "  ", "pending", "None", "draft", "unreviewed", "N/A"]) {
			expect(scientificReviewOf({ certification: { scientific_review: v } }), v).to.equal("")
		}
	})

	it("returns a recorded review", () => {
		expect(scientificReviewOf({ certification: { scientific_review: "reviewed" } })).to.equal("reviewed")
		expect(scientificReviewOf({ certification: { scientific_review: { reviewer: "Dr. A", date: "2026-12-01" } } })).to.equal(
			"Dr. A",
		)
		expect(scientificReviewOf({ certification: { scientific_review: { status: "pending", reviewer: "" } } })).to.equal("")
	})

	it("does not read trustLevel as a review", () => {
		expect(scientificReviewOf({ trustLevel: "reviewed", certification: { scientific_review: null } })).to.equal("")
	})
})
