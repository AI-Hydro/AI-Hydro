import { describe, expect, it } from "vitest"
import { parseCourseStatus } from "../useCourse"

describe("parseCourseStatus", () => {
	it("accepts the known statuses case-insensitively (course.yml writes `Draft`)", () => {
		expect(parseCourseStatus("Draft")).toBe("draft")
		expect(parseCourseStatus(" REVIEWED ")).toBe("reviewed")
		expect(parseCourseStatus("canonical")).toBe("canonical")
	})

	it("drops anything unrecognised instead of showing it", () => {
		expect(parseCourseStatus("official")).toBeUndefined()
		expect(parseCourseStatus("")).toBeUndefined()
		expect(parseCourseStatus(undefined)).toBeUndefined()
		expect(parseCourseStatus(3)).toBeUndefined()
	})
})
