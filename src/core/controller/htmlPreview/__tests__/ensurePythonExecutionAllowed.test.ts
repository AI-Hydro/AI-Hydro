import { expect } from "chai"
import {
	isPythonExecutionPreapprovedFor,
	type PythonExecutionPrompt,
	resolvePythonExecutionPermission,
} from "../ensurePythonExecutionAllowed"

describe("HTML Preview Python execution policy", () => {
	function policy(overrides: Partial<Parameters<typeof resolvePythonExecutionPermission>[0]> = {}, decision = true) {
		const prompts: PythonExecutionPrompt[] = []
		const approvedWorkspaceKeys = new Set<string>()
		return {
			prompts,
			approvedWorkspaceKeys,
			input: {
				workspaceTrusted: true,
				mode: "prompt" as const,
				workspaceKey: "file:///synthetic-workspace",
				approvedWorkspaceKeys,
				requestDecision: async (prompt: PythonExecutionPrompt) => {
					prompts.push(prompt)
					return decision
				},
				...overrides,
			},
		}
	}

	it("denies Python in an untrusted workspace before evaluating the configured mode", async () => {
		const test = policy({ workspaceTrusted: false, mode: "always" })
		expect(await resolvePythonExecutionPermission(test.input)).to.be.false
		expect(test.prompts).to.deep.equal(["manage-workspace-trust"])
	})

	it("enforces never and always without prompting", async () => {
		const never = policy({ mode: "never" })
		expect(await resolvePythonExecutionPermission(never.input)).to.be.false
		expect(never.prompts).to.be.empty

		const always = policy({ mode: "always" }, false)
		expect(await resolvePythonExecutionPermission(always.input)).to.be.true
		expect(always.prompts).to.be.empty
	})

	it("accepts and caches an explicit prompt approval for the workspace", async () => {
		const test = policy()
		expect(await resolvePythonExecutionPermission(test.input)).to.be.true
		expect(await resolvePythonExecutionPermission(test.input)).to.be.true
		expect(test.prompts).to.deep.equal(["python-execution"])
		expect(test.approvedWorkspaceKeys.has(test.input.workspaceKey)).to.be.true
	})

	it("rejects a prompt denial without caching approval", async () => {
		const test = policy({}, false)
		expect(await resolvePythonExecutionPermission(test.input)).to.be.false
		expect(await resolvePythonExecutionPermission(test.input)).to.be.false
		expect(test.prompts).to.deep.equal(["python-execution", "python-execution"])
		expect(test.approvedWorkspaceKeys).to.be.empty
	})
})

describe("isPythonExecutionPreapprovedFor (the package check never asks)", () => {
	const base = { workspaceTrusted: true, mode: "prompt" as const, workspaceKey: "w", approvedWorkspaceKeys: new Set<string>() }
	it("follows the same rules as a cell run, with no prompt", () => {
		expect(isPythonExecutionPreapprovedFor(base)).to.equal(false) // prompt mode, nothing approved yet (e.g. after a restart)
		expect(isPythonExecutionPreapprovedFor({ ...base, approvedWorkspaceKeys: new Set(["w"]) })).to.equal(true)
		expect(isPythonExecutionPreapprovedFor({ ...base, approvedWorkspaceKeys: new Set(["other"]) })).to.equal(false)
		expect(isPythonExecutionPreapprovedFor({ ...base, mode: "always" })).to.equal(true)
		expect(isPythonExecutionPreapprovedFor({ ...base, coveredByConsent: true })).to.equal(true)
	})
	it("never when the workspace is untrusted or the mode is never, whatever else holds", () => {
		const all = { ...base, approvedWorkspaceKeys: new Set(["w"]), coveredByConsent: true }
		expect(isPythonExecutionPreapprovedFor({ ...all, workspaceTrusted: false })).to.equal(false)
		expect(isPythonExecutionPreapprovedFor({ ...all, mode: "never" })).to.equal(false)
	})
})
