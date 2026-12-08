import { spawnSync } from "node:child_process"
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { expect } from "chai"
import { describe, it } from "mocha"
import { type CheckProcessResult, type CheckRunner, parseCheckOutput, RequirementsChecker, spawnCheck } from "../requirementsCheck"

const SCRIPT = path.resolve(process.cwd(), "src", "services", "artifact-preview", "requirements_check.py")
const PYTHON = process.env.AIHYDRO_TEST_PYTHON || process.env.AIHYDRO_E2E_PYTHON || "python3"
const target = { interpreterPath: PYTHON, cwd: os.tmpdir() }
const pythonRuns = spawnSync(PYTHON, ["-c", "pass"]).status === 0

describe("requirements check (S2)", () => {
	describe("with a fake runner", () => {
		function fake(missing: string[], calls: Array<{ script: string; names: string[] }> = []): CheckRunner {
			return async (script, _t, names): Promise<CheckProcessResult> => {
				calls.push({ script, names })
				return { exitCode: 0, stdout: `${JSON.stringify({ python: "3.12.1", missing: missing.filter((m) => names.includes(m)), invalid: [] })}\n` }
			}
		}

		it("passes only validated, normalised names, as argv, and drops anything else", async () => {
			const calls: Array<{ script: string; names: string[] }> = []
			const checker = new RequirementsChecker(() => "/x/requirements_check.py", fake(["matplotlib"], calls), () => 1)
			const r = await checker.check(target, ["NumPy", "-r", "--index-url=x", "numpy", "a b", "matplotlib"])
			expect(r).to.deep.equal({ checked: true, missing: ["matplotlib"] })
			expect(calls).to.have.length(1)
			expect(calls[0].names).to.deep.equal(["numpy", "matplotlib"])
		})

		it("runs nothing for an empty list", async () => {
			const calls: Array<{ script: string; names: string[] }> = []
			const checker = new RequirementsChecker(() => "s", fake([], calls), () => 1)
			expect(await checker.check(target, ["-r"])).to.deep.equal({ checked: true, missing: [] })
			expect(calls).to.have.length(0)
		})

		it("caches per interpreter, mtime and names; refresh and invalidate bypass it", async () => {
			const calls: Array<{ script: string; names: string[] }> = []
			let mtime = 1
			let now = 0
			const checker = new RequirementsChecker(() => "s", fake(["numpy"], calls), () => mtime, () => now)
			await checker.check(target, ["numpy"])
			await checker.check(target, ["numpy"])
			expect(calls).to.have.length(1)
			await checker.check(target, ["numpy"], { refresh: true })
			expect(calls).to.have.length(2)
			mtime = 2
			await checker.check(target, ["numpy"])
			expect(calls).to.have.length(3)
			now = 60_000
			await checker.check(target, ["numpy"])
			expect(calls).to.have.length(4)
			checker.invalidate()
			await checker.check(target, ["numpy"])
			expect(calls).to.have.length(5)
		})

		it("reports unchecked, never a guess, when the process fails, times out or answers badly", async () => {
			const cases: CheckProcessResult[] = [
				{ exitCode: 1, stdout: "" },
				{ exitCode: null, stdout: "", timedOut: true },
				{ exitCode: null, stdout: "", spawnError: "spawn ENOENT" },
				{ exitCode: 0, stdout: "not json" },
				{ exitCode: 0, stdout: "[]" },
			]
			for (const c of cases) {
				const r = await new RequirementsChecker(() => "s", async () => c, () => 1).check(target, ["numpy"])
				expect(r.checked, JSON.stringify(c)).to.equal(false)
			}
		})

		it("keeps only names it asked about", () => {
			expect(parseCheckOutput('{"missing":["numpy","evil"]}\n', ["numpy"])).to.deep.equal(["numpy"])
			expect(parseCheckOutput("", ["numpy"])).to.equal(null)
		})
	})

	describe("with a real interpreter (no network, no package import)", function () {
		this.timeout(60_000)
		before(function () {
			if (!pythonRuns || !fs.existsSync(SCRIPT)) this.skip()
		})

		it("finds a present module and reports an absent one", async () => {
			const r = await new RequirementsChecker(() => SCRIPT).check(target, ["json", "no-such-pkg-for-preflight"])
			expect(r).to.deep.equal({ checked: true, missing: ["no-such-pkg-for-preflight"] })
		})

		it("never imports the package it looks for", async () => {
			const dir = fs.mkdtempSync(path.join(os.tmpdir(), "preflight-import-"))
			try {
				const marker = path.join(dir, "imported.txt")
				// A module that would leave a mark if it were ever imported; it is on PYTHONPATH, which -I ignores,
				// and its metadata is absent, so it is reported missing and its code never runs.
				fs.writeFileSync(path.join(dir, "preflight_marker_pkg.py"), `open(${JSON.stringify(marker)}, "w").write("x")\n`)
				const r = await spawnCheck(SCRIPT, { ...target, env: { PYTHONPATH: dir } }, ["preflight-marker-pkg"], 20_000)
				expect(r.exitCode).to.equal(0)
				expect(JSON.parse(r.stdout).missing).to.deep.equal(["preflight-marker-pkg"])
				expect(fs.existsSync(marker)).to.equal(false)
			} finally {
				fs.rmSync(dir, { recursive: true, force: true })
			}
		})

		it("does not read a dotted name as a module (no parent import)", async () => {
			const r = await spawnCheck(SCRIPT, target, ["json.tool"], 20_000)
			expect(JSON.parse(r.stdout).missing).to.deep.equal(["json.tool"])
		})

		it("kills a check that outlives its timeout", async () => {
			const dir = fs.mkdtempSync(path.join(os.tmpdir(), "preflight-slow-"))
			try {
				const slow = path.join(dir, "slow.py")
				fs.writeFileSync(slow, "import time\ntime.sleep(60)\n")
				const started = Date.now()
				const r = await spawnCheck(slow, target, ["numpy"], 500)
				expect(r.timedOut).to.equal(true)
				expect(r.exitCode).to.equal(null)
				expect(Date.now() - started).to.be.lessThan(10_000)
			} finally {
				fs.rmSync(dir, { recursive: true, force: true })
			}
		})
	})
})
