import { expect } from "chai"
import { scientificReviewOf } from "../scientificReview"

const sr = (scientific_review: unknown) => ({ certification: { scientific_review } })

describe("scientificReviewOf", () => {
	it("is empty when the field is null, absent or the item is not an object", () => {
		expect(scientificReviewOf(sr(null))).to.equal("")
		expect(scientificReviewOf({ certification: {} })).to.equal("")
		expect(scientificReviewOf({ trustLevel: "official" })).to.equal("")
		expect(scientificReviewOf(null)).to.equal("")
		expect(scientificReviewOf("official")).to.equal("")
	})

	it("fails closed on every string that is not a positive attestation", () => {
		for (const v of [
			"",
			"  ",
			"pending",
			"None",
			"draft",
			"unreviewed",
			"N/A",
			"not reviewed",
			"pending review",
			"awaiting review",
			"requested",
			"in progress",
			"tbd",
			"no",
			"unknown",
			"yes",
			"official",
		]) {
			expect(scientificReviewOf(sr(v)), v).to.equal("")
		}
	})

	it("fails closed on incomplete or non-positive objects", () => {
		expect(scientificReviewOf(sr({ status: "requested" }))).to.equal("")
		expect(scientificReviewOf(sr({ reviewer: "TBD" }))).to.equal("")
		expect(scientificReviewOf(sr({ reviewer: "Dr. A" }))).to.equal("")
		expect(scientificReviewOf(sr({ date: "2026-12-01" }))).to.equal("")
		expect(scientificReviewOf(sr({ status: "pending", reviewer: "Dr. A", date: "2026-12-01" }))).to.equal("")
		expect(scientificReviewOf(sr({ status: "reviewed", reviewer: "", date: "2026-12-01" }))).to.equal("")
		expect(scientificReviewOf(sr(["reviewed"]))).to.equal("")
		expect(scientificReviewOf(sr(true))).to.equal("")
	})

	it("accepts only a positive attestation", () => {
		expect(scientificReviewOf(sr("reviewed"))).to.equal("reviewed")
		expect(scientificReviewOf(sr("  Approved "))).to.equal("approved")
		expect(scientificReviewOf(sr("Human-Reviewed"))).to.equal("human-reviewed")
		expect(scientificReviewOf(sr({ reviewer: "Dr. A", date: "2026-12-01" }))).to.equal("Dr. A")
		expect(scientificReviewOf(sr({ status: "approved", reviewer: "Dr. A", date: "2026-12-01" }))).to.equal("Dr. A")
	})

	it("does not read trustLevel as a review", () => {
		expect(scientificReviewOf({ trustLevel: "reviewed", certification: { scientific_review: null } })).to.equal("")
	})
})
