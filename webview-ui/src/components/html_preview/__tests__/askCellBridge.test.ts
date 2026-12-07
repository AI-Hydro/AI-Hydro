import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { CELL_BRIDGE_SCRIPT } from "../aihydroCellBridge"

/** Run the real injected bridge in jsdom, as the srcdoc iframe would. */
function runInjected(script: string) {
	const body = script.replace(/^<script>/, "").replace(/<\/script>$/, "")
	// biome-ignore lint/security/noGlobalEval: evaluating the real injected bridge is the point of these tests
	;(0, eval)(body)
}

const cellHtml = (id: string, lang = "python") => `<div class="aihydro-cell" data-aihydro-cell-id="${id}" data-language="${lang}">
	<div class="aihydro-cell-header"><button class="aihydro-run">Run</button></div>
	<pre class="aihydro-source">print(1)</pre>
	<pre class="aihydro-output"></pre>
</div>`

describe("cell bridge: Ask AI-Hydro and Explain this error", () => {
	let posted: any[]
	const originalParent = Object.getOwnPropertyDescriptor(window, "parent")

	beforeEach(() => {
		posted = []
		Object.defineProperty(window, "parent", { configurable: true, value: { postMessage: (m: unknown) => posted.push(m) } })
		document.body.innerHTML = cellHtml("c1") + cellHtml("js1", "javascript")
		runInjected(CELL_BRIDGE_SCRIPT)
	})

	afterEach(() => {
		if (originalParent) Object.defineProperty(window, "parent", originalParent)
		document.body.innerHTML = ""
		vi.restoreAllMocks()
	})

	const cell = (id: string) => document.querySelector(`[data-aihydro-cell-id="${id}"]`) as HTMLElement
	const ask = (id: string) => cell(id).querySelector(".aihydro-ask") as HTMLButtonElement | null
	const explain = (id: string) => cell(id).querySelector(".aihydro-explain-error") as HTMLButtonElement | null

	it("adds an Ask control to a Python cell and none to another language", () => {
		expect(ask("c1")?.textContent).toBe("Ask AI-Hydro")
		expect(ask("js1")).toBeNull()
	})

	it("posts the cell id and nothing else about the cell", () => {
		ask("c1")?.click()
		const msg = posted.find((m) => m.type === "artifact/askCell")
		expect(msg).toBeTruthy()
		expect(msg.cellId).toBe("c1")
		for (const key of Object.keys(msg)) expect(["source", "type", "cellId", "artifactId"]).toContain(key)
		expect(JSON.stringify(msg)).not.toContain("print(1)")
	})

	it("shows Explain this error only on a cell whose run failed, and posts the id only", () => {
		expect(explain("c1")?.hidden).toBe(true)
		window.dispatchEvent(
			new MessageEvent("message", {
				data: { type: "artifact/runCodeResult", cellId: "c1", status: "error", error: "NameError", outputs: [] },
			}),
		)
		expect(explain("c1")?.hidden).toBe(false)
		explain("c1")?.click()
		const msg = posted.find((m) => m.type === "artifact/explainCell")
		expect(msg?.cellId).toBe("c1")
		window.dispatchEvent(
			new MessageEvent("message", { data: { type: "artifact/runCodeResult", cellId: "c1", status: "ok", outputs: [] } }),
		)
		expect(explain("c1")?.hidden).toBe(true)
	})
})
