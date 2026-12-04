import { expect } from "chai"
import { describe, it } from "mocha"
import { startPreviewAgentTask } from "../startPreviewAgentTask"

const REF = { module_id: "m1", cell_id: "c1", mode: "explain" as const }

function fakeController(task: unknown) {
	const log: string[] = []
	const c: any = {
		task,
		clearTask: async () => {
			log.push("clearTask")
		},
		postStateToWebview: async () => {
			log.push("postStateToWebview")
		},
		initTask: async (...args: unknown[]) => {
			log.push("initTask")
			c.initArgs = args
		},
	}
	return { c, log }
}

const deps = (added: string[] = [], delivered = true) => ({
	focusChat: async () => {},
	addToInput: async (text: string) => {
		added.push(text)
		return delivered
	},
})

describe("startPreviewAgentTask (Studio ask, A3)", () => {
	for (const [name, task] of [
		[
			"idle",
			{ taskState: { abort: false }, messageStateHandler: { getAiHydroMessages: () => [{ say: "completion_result" }] } },
		],
		[
			"running",
			{ taskState: { abort: false }, messageStateHandler: { getAiHydroMessages: () => [{ say: "api_req_started" }] } },
		],
		[
			"waiting on an approval",
			{ taskState: { abort: false }, messageStateHandler: { getAiHydroMessages: () => [{ ask: "command" }] } },
		],
	] as const) {
		it(`with a chat open and ${name}, the ask only adds to the input; nothing is cleared, started or sent`, async () => {
			const { c, log } = fakeController(task)
			const added: string[] = []
			const r = await startPreviewAgentTask(
				c,
				"long prompt",
				{ ref: REF, composerText: "Explain the error in this cell:" },
				deps(added),
			)
			expect(r).to.deep.equal({ ok: true, addedToChat: true })
			expect(added).to.deep.equal(["Explain the error in this cell: [studio-ref module=m1 cell=c1 mode=explain]"])
			expect(log).to.deep.equal([])
		})
	}

	it("says so, and starts nothing, when the chat input did not take the text", async () => {
		const { c, log } = fakeController({ taskState: { abort: false } })
		const r = await startPreviewAgentTask(c, "p", { ref: REF }, deps([], false))
		expect(r.ok).to.equal(false)
		expect(r.error).to.match(/nothing was added/)
		expect(log).to.deep.equal([])
	})

	it("with no chat open it starts one with origin preview, and never calls clearTask", async () => {
		for (const none of [undefined, { taskState: { abort: true } }]) {
			const { c, log } = fakeController(none)
			const r = await startPreviewAgentTask(c, "  the prompt  ", { ref: REF }, deps())
			expect(r).to.deep.equal({ ok: true })
			expect(log).to.deep.equal(["initTask"])
			expect(c.initArgs[0]).to.equal("the prompt")
			expect(c.initArgs[5]).to.deep.equal({ origin: "preview", studioRef: REF })
		}
	})

	it("an empty prompt does nothing", async () => {
		const { c, log } = fakeController(undefined)
		expect((await startPreviewAgentTask(c, "  ")).ok).to.equal(false)
		expect(log).to.deep.equal([])
	})

	it("the batch-changes prompt with a chat open goes into the input whole, not into a replacement chat", async () => {
		const { c, log } = fakeController({ taskState: { abort: false } })
		const added: string[] = []
		await startPreviewAgentTask(c, "review these 2 changes", undefined, deps(added))
		expect(added).to.deep.equal(["review these 2 changes"])
		expect(log).to.deep.equal([])
	})
})
