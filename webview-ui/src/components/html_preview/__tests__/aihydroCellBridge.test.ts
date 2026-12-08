import { describe, expect, it } from "vitest"
import { AIHYDRO_DESIGN_SYSTEM_FONTS, AIHYDRO_PREVIEW_STYLE, usesAihydroDesignSystem } from "../aihydroCellBridge"

describe("usesAihydroDesignSystem", () => {
	it("is true when the HTML uses the .aihydro-module class", () => {
		expect(usesAihydroDesignSystem('<body class="aihydro-module">...</body>')).to.equal(true)
	})

	it("is true when the HTML embeds a module manifest", () => {
		expect(usesAihydroDesignSystem('<script type="application/vnd.aihydro.module+json">{"id":"m"}</script>')).to.equal(true)
	})

	it("is false for a generic artifact using neither", () => {
		expect(usesAihydroDesignSystem("<html><body><h1>Report</h1></body></html>")).to.equal(false)
		expect(usesAihydroDesignSystem('<div class="folium-map"></div>')).to.equal(false)
	})
})

describe("AIHYDRO_DESIGN_SYSTEM_FONTS / AIHYDRO_PREVIEW_STYLE split", () => {
	it("keeps the network font <link> tags out of the always-injected style block", () => {
		// Regression guard for the CSS-ownership fix: the font <link>s must live
		// only in the conditionally-injected constant, not in the unconditional
		// one, or every artifact would pay for the network request again.
		expect(AIHYDRO_PREVIEW_STYLE).not.to.contain("fonts.googleapis.com")
		expect(AIHYDRO_DESIGN_SYSTEM_FONTS).to.contain("fonts.googleapis.com")
	})

	it("every .aihydro-* rule in the always-injected block is class-scoped, not a bare element selector", () => {
		// A bare `body {`, `h1 {`, `p {`, `table {`, `a {` selector would leak
		// styling onto artifacts that never opt into .aihydro-module — verified
		// absent when this test was written; this guards against regressing it.
		const bareSelectorPattern = /(?:^|\n|\})\s*(body|html|h1|h2|h3|h4|p|a|table|th|td|ul|ol|li|blockquote)\s*[,{]/
		expect(bareSelectorPattern.test(AIHYDRO_PREVIEW_STYLE)).to.equal(false)
	})

	describe("cell layout (output cap, header wrap)", () => {
		const rule = (selector: string) => {
			const i = AIHYDRO_PREVIEW_STYLE.indexOf(`${selector} {`)
			expect(i, `${selector} rule present`).to.be.greaterThan(-1)
			return AIHYDRO_PREVIEW_STYLE.slice(i, AIHYDRO_PREVIEW_STYLE.indexOf("}", i))
		}

		it("does not cap the .aihydro-output box itself, so pre-rendered figures show in full", () => {
			expect(rule(".aihydro-output")).not.to.match(/max-height/)
		})

		it("caps only text-only output and text blocks", () => {
			expect(rule(".aihydro-output:not(:has(img, svg, canvas, video, figure))")).to.match(/max-height: 320px/)
			expect(rule(".aihydro-output:has(img, svg, canvas, video, figure) pre")).to.match(/max-height: 320px/)
			// a text-only output is capped once, not again inside its <pre> blocks (no nested scrollers)
			expect(AIHYDRO_PREVIEW_STYLE).not.to.match(/\n\.aihydro-output pre \{[^}]*max-height/)
			expect(AIHYDRO_PREVIEW_STYLE).not.to.match(/\.aihydro-output img[^{]*\{[^}]*max-height/)
		})

		it("overrides a lesson's own max-height when the output holds a figure", () => {
			expect(rule(".aihydro-output:has(img, svg, canvas, video, figure)")).to.match(/max-height: none/)
		})

		it("lets the cell header wrap so the buttons move to a second line", () => {
			expect(rule(".aihydro-cell .aihydro-cell-header")).to.match(/flex-wrap: wrap/)
		})
	})
})
