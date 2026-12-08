import { expect } from "chai"
import { describe, it } from "mocha"
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { isInsideAnyFolder, isWorkspaceDerived, pickDefaultProfile } from "../discoverPythonEnvironments"
import type { KernelProfile } from "../KernelProfile"

const p = (source: KernelProfile["source"], id = source) => ({ id, source })

describe("pickDefaultProfile", () => {
	it("never defaults to a workspace-derived interpreter, even when it is the only one", () => {
		expect(pickDefaultProfile([p("workspace_venv"), p("aihydro_venv")])).to.equal(null)
	})

	it("prefers the machine-scoped override over a user-level VS Code interpreter, then PATH", () => {
		expect(pickDefaultProfile([p("path"), p("vscode"), p("custom"), p("aihydro_venv")])?.source).to.equal("custom")
		expect(pickDefaultProfile([p("path"), p("vscode"), p("workspace_venv")])?.source).to.equal("vscode")
		expect(pickDefaultProfile([p("workspace_venv"), p("path")])?.source).to.equal("path")
	})

	it("never defaults to the private Studio environment, and does not treat it as workspace-derived", () => {
		expect(pickDefaultProfile([p("aihydro_studio")])).to.equal(null)
		expect(pickDefaultProfile([p("aihydro_studio"), p("path")])?.source).to.equal("path")
		expect(isWorkspaceDerived(p("aihydro_studio"))).to.equal(false)
	})

	it("classifies repository-supplied sources as workspace-derived", () => {
		expect(isWorkspaceDerived(p("workspace_venv"))).to.equal(true)
		expect(isWorkspaceDerived(p("aihydro_venv"))).to.equal(true)
		for (const source of ["custom", "vscode", "path"] as const) expect(isWorkspaceDerived(p(source))).to.equal(false)
	})
})

describe("isInsideAnyFolder (workspace-derived interpreters, every folder)", () => {
	it("treats an interpreter inside the second workspace folder, or behind a symlink into any folder, as workspace-derived", () => {
		const root = fs.mkdtempSync(path.join(os.tmpdir(), "multi-ws-"))
		try {
			const one = path.join(root, "one")
			const two = path.join(root, "two")
			const outside = path.join(root, "outside")
			for (const d of [one, two, outside]) fs.mkdirSync(path.join(d, "bin"), { recursive: true })
			fs.writeFileSync(path.join(two, "bin", "python"), "")
			fs.writeFileSync(path.join(outside, "bin", "python"), "")
			const link = path.join(outside, "linked")
			fs.symlinkSync(two, link)
			expect(isInsideAnyFolder(path.join(two, "bin", "python"), [one, two])).to.equal(true)
			expect(isInsideAnyFolder(path.join(link, "bin", "python"), [one, two])).to.equal(true)
			expect(isInsideAnyFolder(path.join(outside, "bin", "python"), [one, two])).to.equal(false)
			expect(isInsideAnyFolder(path.join(one, "..", "two2", "python"), [one, two])).to.equal(false)
			// a standard venv: <folder>/.venv/bin/python is a symlink to a base interpreter outside the workspace.
			// It is still repository-supplied, so the final symlink must not be followed.
			fs.mkdirSync(path.join(one, ".venv", "bin"), { recursive: true })
			fs.symlinkSync(path.join(outside, "bin", "python"), path.join(one, ".venv", "bin", "python"))
			expect(isInsideAnyFolder(path.join(one, ".venv", "bin", "python"), [one, two])).to.equal(true)
			// and a link outside the workspace that points into it does not make an outside path count
			fs.symlinkSync(path.join(two, "bin", "python"), path.join(outside, "bin", "py-into-ws"))
			expect(isInsideAnyFolder(path.join(outside, "bin", "py-into-ws"), [one, two])).to.equal(false)
		} finally {
			fs.rmSync(root, { recursive: true, force: true })
		}
	})
})
