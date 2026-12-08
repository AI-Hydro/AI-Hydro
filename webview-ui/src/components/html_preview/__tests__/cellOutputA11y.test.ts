import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { CELL_BRIDGE_SCRIPT } from "../aihydroCellBridge"

/** Run the real injected bridge in jsdom, as the srcdoc iframe would. */
function runInjected(script: string) {
	const body = script.replace(/^<script>/, "").replace(/<\/script>$/, "")
	// biome-ignore lint/security/noGlobalEval: evaluating the real injected bridge is the point of these tests
	;(0, eval)(body)
}

const PNG = "iVBORw0KGgo="

function cellHtml(id: string, extra = "") {
	return `<div class="aihydro-cell" data-aihydro-cell-id="${id}" data-language="python" ${extra}>
		<div class="aihydro-cell-header"><button class="aihydro-run">Run</button></div>
		<pre class="aihydro-source">print(1)</pre>
		<pre class="aihydro-output"></pre>
	</div>`
}

function result(cellId: string, over: Record<string, unknown> = {}) {
	window.dispatchEvent(new MessageEvent("message", { data: { type: "artifact/runCodeResult", cellId, ...over } }))
}

describe("cell output accessibility", () => {
	let posted: unknown[]
	const originalParent = Object.getOwnPropertyDescriptor(window, "parent")

	beforeEach(() => {
		posted = []
		// Pretend to be framed so the bridge posts to a parent instead of going standalone.
		Object.defineProperty(window, "parent", { configurable: true, value: { postMessage: (m: unknown) => posted.push(m) } })
		document.body.innerHTML =
			cellHtml("c1") + cellHtml("c2", 'data-aihydro-alt="Hydrograph of daily discharge"') + cellHtml("c3")
		runInjected(CELL_BRIDGE_SCRIPT)
	})

	afterEach(() => {
		if (originalParent) Object.defineProperty(window, "parent", originalParent)
		else delete (window as any).parent
		document.body.innerHTML = ""
		vi.restoreAllMocks()
	})

	const output = (id: string) => document.querySelector(`[data-aihydro-cell-id="${id}"] .aihydro-output`) as HTMLElement
	const live = (id: string) => document.querySelector(`[data-aihydro-cell-id="${id}"] .aihydro-cell-status-live`) as HTMLElement

	it("gives every cell a small polite live region, separate from the output", () => {
		for (const id of ["c1", "c2", "c3"]) {
			expect(live(id).getAttribute("role")).toBe("status")
			expect(live(id).getAttribute("aria-live")).toBe("polite")
			expect(output(id).getAttribute("aria-live")).toBeNull()
			expect(output(id).contains(live(id))).toBe(false)
		}
	})

	it("keeps the empty-output placeholder working", () => {
		expect(output("c1").matches(":empty")).toBe(true)
	})

	it("announces the start of a run in plain words", () => {
		;(document.querySelector('[data-aihydro-cell-id="c1"] .aihydro-run') as HTMLElement).click()
		expect(live("c1").textContent).toBe("Cell c1 is running.")
		expect(posted.some((m: any) => m.type === "artifact/runCode" && m.cellId === "c1")).toBe(true)
	})

	it("announces a finished run without repeating the output", () => {
		result("c1", { status: "ok", outputs: [{ type: "stdout", text: "lots of stdout" }] })
		expect(live("c1").textContent).toBe("Cell c1 finished.")
		expect(output("c1").textContent).toContain("lots of stdout")
	})

	it("an error result updates the live region with a failure announcement", () => {
		result("c1", { status: "error", error: "NameError: x", outputs: [{ type: "error", text: "NameError: x" }] })
		expect(live("c1").textContent).toBe("Cell c1 failed with an error.")
		expect(output("c1").textContent).toContain("NameError: x")
		expect(document.querySelector('[data-aihydro-cell-id="c1"]')?.getAttribute("data-aihydro-cell-status")).toBe("error")
		// the other cells' regions are untouched
		expect(live("c3").textContent).toBe("")
		expect(output("c3").textContent).toBe("")
	})

	it("announces a denied run as not run", () => {
		result("c1", { status: "denied" })
		expect(live("c1").textContent).toContain("Cell c1 was not run")
	})

	describe("figure alt text", () => {
		const alt = (id: string) =>
			document.querySelector(`[data-aihydro-cell-id="${id}"] .aihydro-output-images img`)?.getAttribute("alt")

		it("prefers data-aihydro-alt on the cell", () => {
			result("c2", { status: "ok", outputs: [{ type: "image/png", data: PNG }] })
			expect(alt("c2")).toBe("Hydrograph of daily discharge")
		})

		it("falls back to a label naming the cell, never the bare word figure", () => {
			result("c1", { status: "ok", outputs: [{ type: "image/png", data: PNG }] })
			expect(alt("c1")).toBe("Figure from cell c1")
		})

		it("ignores a blank data-aihydro-alt", () => {
			document.querySelector('[data-aihydro-cell-id="c3"]')?.setAttribute("data-aihydro-alt", "   ")
			result("c3", { status: "ok", images: [PNG] })
			expect(alt("c3")).toBe("Figure from cell c3")
		})
	})

	it("copies only the output text", () => {
		result("c1", { status: "ok", outputs: [{ type: "stdout", text: "42" }] })
		const writeText = vi.fn().mockResolvedValue(undefined)
		Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } })
		;(document.querySelector('[data-aihydro-cell-id="c1"] .aihydro-copy-output') as HTMLElement).click()
		expect(writeText.mock.calls[0][0]).not.toContain("finished")
		expect(writeText.mock.calls[0][0]).toContain("42")
	})

	it("gives the host-made compare slider an accessible name", () => {
		document.body.innerHTML += `<div class="aihydro-compare"><img alt="before"><img alt="after"></div>
			<div class="aihydro-compare" aria-label="Flow with and without baseflow"><img alt="a"><img alt="b"></div>`
		;(window as any).aihydro.compare()
		const ranges = document.querySelectorAll<HTMLInputElement>("input.aihydro-compare-range")
		expect(ranges).toHaveLength(2)
		expect(ranges[0].getAttribute("aria-label")).toBe("Compare before and after")
		expect(ranges[1].getAttribute("aria-label")).toBe("Flow with and without baseflow")
	})
})
