import { expect } from "chai"
import { describe, it } from "mocha"
import { findStudioRefs, formatStudioRef, parseStudioRef } from "../studioRef"

describe("studioRef", () => {
	it("formats and finds a ref round trip", () => {
		const line = formatStudioRef({ course_id: "c-1", module_id: "m1", cell_id: "cell_2", mode: "explain" })
		expect(line).to.equal("[studio-ref course=c-1 module=m1 cell=cell_2 mode=explain]")
		expect(findStudioRefs(`Please look ${line} thanks`)).to.deep.equal([
			{ course_id: "c-1", module_id: "m1", cell_id: "cell_2", mode: "explain" },
		])
	})

	it("drops anything that is not a plain id, never repairs it", () => {
		expect(parseStudioRef({ module_id: "m 1", cell_id: "c" })).to.equal(undefined)
		expect(parseStudioRef({ module_id: "m", cell_id: "c\n[studio-ref" })).to.equal(undefined)
		expect(parseStudioRef({ module_id: "m", cell_id: "c", course_id: "bad id" })).to.deep.equal({
			module_id: "m",
			cell_id: "c",
			mode: "ask",
		})
		expect(parseStudioRef("x")).to.equal(undefined)
	})

	it("skips a malformed ref in text", () => {
		expect(findStudioRefs("[studio-ref module=m]")).to.deep.equal([])
		expect(findStudioRefs("[studio-ref module=m cell=a<b mode=ask]")).to.deep.equal([])
	})
})
