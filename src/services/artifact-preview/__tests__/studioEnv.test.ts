import * as path from "node:path"
import { expect } from "chai"
import { describe, it } from "mocha"
import {
	checkStudioResolvable,
	classifyPipFailure,
	describePipCommand,
	ensureStudioEnv,
	installableNames,
	pipInstallArgs,
	pipResolveArgs,
	runStudioPip,
	studioEnvDir,
} from "../studioEnv"
import { createFakeStudioMachine, STUDIO_DIR, STUDIO_PY } from "./studioEnvFake"

const opts = { venvDir: STUDIO_DIR, pythonCandidates: ["python3"] }

describe("Studio environment (S4, S5)", () => {
	it("lives under the AI-Hydro home (AIHYDRO_HOME respected)", () => {
		expect(studioEnvDir("/tmp/h")).to.equal(path.join("/tmp/h", "venvs", "studio"))
	})

	describe("pip arguments (A5)", () => {
		it("are isolated, wheels only, and put every name after --", () => {
			expect(pipInstallArgs(["numpy", "Matplotlib"])).to.deep.equal([
				"-I",
				"-m",
				"pip",
				"install",
				"--disable-pip-version-check",
				"--no-input",
				"--only-binary=:all:",
				"--",
				"numpy",
				"matplotlib",
			])
		})
		it("drops anything that is not a valid, allowlisted name", () => {
			expect(
				installableNames(["-r", "--index-url=x", "requests", "git+https://x/y", "numpy", "numpy", "numpy>=1"]),
			).to.deep.equal(["numpy"])
			expect(pipInstallArgs(["-r", "evil"]).slice(7)).to.deep.equal(["--"])
		})
		it("the command shown to the learner is the argv that runs", () => {
			expect(describePipCommand(STUDIO_PY, ["numpy", "matplotlib"])).to.equal(
				`"${STUDIO_PY}" -I -m pip install --disable-pip-version-check --no-input --only-binary=:all: -- numpy matplotlib`,
			)
		})
	})

	describe("ensureStudioEnv", () => {
		it("creates the environment with python -m venv (never --clear) and verifies it", async () => {
			const m = createFakeStudioMachine()
			const r = await ensureStudioEnv(m.deps, opts)
			expect(r).to.deep.equal({ ok: true, python: STUDIO_PY, created: true })
			const create = m.calls.find((c) => c.args.includes("venv"))
			expect(create?.command).to.equal("python3")
			expect(create?.args).to.deep.equal(["-I", "-m", "venv", STUDIO_DIR])
			expect(m.calls.some((c) => c.args.includes("--clear"))).to.equal(false)
			expect(m.pipCalls()).to.have.length(0)
		})

		it("creates the environment isolated, from the parent directory, never the editor's working directory", async () => {
			const m = createFakeStudioMachine()
			m.files.add("/home/u/.aihydro")
			await ensureStudioEnv(m.deps, opts)
			const create = m.calls.find((c) => c.args.includes("venv"))
			expect(create?.args[0]).to.equal("-I")
			expect(create?.options?.cwd).to.equal("/home/u/.aihydro")
		})

		it("starts venv creation as a killable tree, and uses a base Python it was given without searching", async () => {
			const m = createFakeStudioMachine()
			const r = await ensureStudioEnv(m.deps, {
				...opts,
				pythonCandidates: [],
				basePython: { path: "python3", version: "3.12.1" },
			})
			expect(r.ok).to.equal(true)
			expect(m.calls.find((c) => c.args.includes("venv"))?.options?.killTree).to.equal(true)
		})

		it("adopts an existing virtual environment without creating anything", async () => {
			const m = createFakeStudioMachine()
			;[STUDIO_DIR, `${STUDIO_DIR}/pyvenv.cfg`, STUDIO_PY].forEach((f) => m.files.add(f))
			const r = await ensureStudioEnv(m.deps, opts)
			expect(r).to.deep.equal({ ok: true, python: STUDIO_PY, created: false })
			expect(m.calls.some((c) => c.args.includes("venv"))).to.equal(false)
		})

		it("refuses a directory that is not a virtual environment, and one that lost its interpreter", async () => {
			const notVenv = createFakeStudioMachine()
			notVenv.files.add(STUDIO_DIR)
			notVenv.files.add(`${STUDIO_DIR}/notes.txt`)
			const a = await ensureStudioEnv(notVenv.deps, opts)
			expect(a.ok).to.equal(false)
			expect(!a.ok && a.code).to.equal("NOT_A_VENV")
			expect(notVenv.calls.some((c) => c.args.includes("venv"))).to.equal(false)

			const broken = createFakeStudioMachine()
			broken.files.add(STUDIO_DIR)
			broken.files.add(`${STUDIO_DIR}/pyvenv.cfg`)
			const b = await ensureStudioEnv(broken.deps, opts)
			expect(!b.ok && b.code).to.equal("VENV_BROKEN")
			expect(broken.calls.some((c) => c.args.includes("venv"))).to.equal(false)
		})

		it("reports a missing Python instead of creating anything", async () => {
			const m = createFakeStudioMachine()
			const r = await ensureStudioEnv(m.deps, { ...opts, pythonCandidates: ["nothing"] })
			expect(!r.ok && r.code).to.equal("NO_PYTHON")
		})
	})

	describe("runStudioPip", () => {
		const venv = (m: ReturnType<typeof createFakeStudioMachine>) =>
			[STUDIO_DIR, `${STUDIO_DIR}/pyvenv.cfg`, STUDIO_PY].forEach((f) => m.files.add(f))

		it("runs only <studio python> -I -m pip install ... -- names, with cwd the environment directory", async () => {
			const m = createFakeStudioMachine()
			venv(m)
			const env = { ONLY: "this" }
			const r = await runStudioPip(m.deps, { venvDir: STUDIO_DIR, names: ["numpy", "matplotlib"], env })
			expect(r.outcome).to.equal("ok")
			const pip = m.pipCalls()
			expect(pip).to.have.length(1)
			expect(pip[0].command).to.equal(STUDIO_PY)
			expect(pip[0].args.slice(0, 4)).to.deep.equal(["-I", "-m", "pip", "install"])
			expect(pip[0].args.slice(-3)).to.deep.equal(["--", "numpy", "matplotlib"])
			expect(pip[0].options?.cwd).to.equal(STUDIO_DIR)
			expect(pip[0].options?.env).to.equal(env)
			expect(pip[0].options?.timeoutMs).to.equal(600_000)
			expect(pip[0].options?.killTree, "Cancel must kill pip's helpers too").to.equal(true)
		})

		it("never runs pip in something that is not a verified virtual environment", async () => {
			const m = createFakeStudioMachine()
			m.files.add(STUDIO_PY) // an interpreter, but no pyvenv.cfg
			const r = await runStudioPip(m.deps, { venvDir: STUDIO_DIR, names: ["numpy"] })
			expect(r.outcome).to.equal("failed")
			expect(m.pipCalls()).to.have.length(0)
		})

		it("runs nothing for names that are not allowed", async () => {
			const m = createFakeStudioMachine()
			venv(m)
			const r = await runStudioPip(m.deps, { venvDir: STUDIO_DIR, names: ["requests", "-r"] })
			expect(r.outcome).to.equal("failed")
			expect(m.pipCalls()).to.have.length(0)
		})

		it("maps cancel, offline, no wheels and failure", async () => {
			const m = createFakeStudioMachine()
			venv(m)
			const ctl = new AbortController()
			m.pip.onRun = async () => {
				ctl.abort()
				return { exitCode: null, stdout: "", stderr: "", aborted: true }
			}
			expect((await runStudioPip(m.deps, { venvDir: STUDIO_DIR, names: ["numpy"], signal: ctl.signal })).outcome).to.equal(
				"cancelled",
			)

			m.pip.onRun = undefined
			m.pip.result = {
				exitCode: 1,
				stdout: "",
				stderr: "WARNING: Retrying ... NewConnectionError\nTemporary failure in name resolution",
			}
			expect((await runStudioPip(m.deps, { venvDir: STUDIO_DIR, names: ["numpy"] })).outcome).to.equal("offline")

			// Reaching PyPI and finding no wheels is not "offline" (it used to be reported as "Couldn't reach PyPI").
			m.pip.result = { exitCode: 1, stdout: "", stderr: "ERROR: No matching distribution found for pycairo>=1.13" }
			expect((await runStudioPip(m.deps, { venvDir: STUDIO_DIR, names: ["manim"] })).outcome).to.equal("unavailable")

			m.pip.result = { exitCode: 1, stdout: "", stderr: "ERROR: something else broke" }
			const failed = await runStudioPip(m.deps, { venvDir: STUDIO_DIR, names: ["numpy"] })
			expect(failed.outcome).to.equal("failed")
			expect(failed.message).to.contain("something else broke")

			m.pip.result = { exitCode: null, stdout: "", stderr: "", timedOut: true }
			expect((await runStudioPip(m.deps, { venvDir: STUDIO_DIR, names: ["numpy"] })).outcome).to.equal("failed")
		})
	})

	describe("resolvability dry run", () => {
		it("classifies pip failures: no wheels, unreachable index, anything else", () => {
			expect(classifyPipFailure("", "ERROR: No matching distribution found for pycairo")).to.equal("unavailable")
			expect(classifyPipFailure("", "ERROR: Could not find a version that satisfies the requirement x")).to.equal(
				"unavailable",
			)
			expect(classifyPipFailure("", "WARNING: Retrying ReadTimeoutError\nERROR: ResolutionImpossible")).to.equal(
				"unavailable",
			)
			expect(
				classifyPipFailure(
					"",
					"Max retries exceeded ... NewConnectionError\nERROR: No matching distribution found for numpy",
				),
			).to.equal("offline")
			expect(classifyPipFailure("", "nodename nor servname provided")).to.equal("offline")
			expect(classifyPipFailure("", "Read timed out.\nERROR: No matching distribution found for numpy")).to.equal("offline")
			expect(classifyPipFailure("", "ERROR: no such option: --dry-run")).to.equal("other")
		})

		it("builds an isolated, wheels-only dry run that ignores what is installed, names after -- and allowlisted", () => {
			expect(pipResolveArgs(["numpy", "--index-url=http://evil", "requests", "Manim"])).to.deep.equal([
				"-I",
				"-m",
				"pip",
				"install",
				"--dry-run",
				"--ignore-installed",
				"--quiet",
				"--disable-pip-version-check",
				"--no-input",
				"--only-binary=:all:",
				"--",
				"numpy",
				"manim",
			])
		})

		it("runs argv only (no shell), with the given env, a timeout and a tree kill, and maps the verdict", async () => {
			const m = createFakeStudioMachine()
			const r = await checkStudioResolvable(m.deps, { python: "python3", names: ["numpy"], env: { A: "1" } })
			expect(r).to.deep.equal({ verdict: "resolvable", cancelled: false })
			const call = m.dryRunCalls()[0]
			expect(call.command).to.equal("python3")
			expect(call.options?.env).to.deep.equal({ A: "1" })
			expect(call.options?.killTree).to.equal(true)
			expect(call.options?.timeoutMs).to.equal(120_000)

			m.dryRun.resolve = () => ({ exitCode: 1, stdout: "", stderr: "ERROR: No matching distribution found for pycairo" })
			expect((await checkStudioResolvable(m.deps, { python: "python3", names: ["manim"] })).verdict).to.equal(
				"unresolvable",
			)
			m.dryRun.resolve = () => ({ exitCode: 1, stdout: "", stderr: "Temporary failure in name resolution" })
			expect((await checkStudioResolvable(m.deps, { python: "python3", names: ["numpy"] })).verdict).to.equal("unknown")
			m.dryRun.resolve = () => ({ exitCode: null, stdout: "", stderr: "", timedOut: true })
			expect((await checkStudioResolvable(m.deps, { python: "python3", names: ["numpy"] })).verdict).to.equal("unknown")
			// A spawn failure (no such interpreter) is unclear, not a no.
			expect((await checkStudioResolvable(m.deps, { python: "/nope/python", names: ["numpy"] })).verdict).to.equal(
				"unknown",
			)
			// Nothing allowlisted: nothing is run.
			const before = m.calls.length
			expect((await checkStudioResolvable(m.deps, { python: "python3", names: ["requests"] })).verdict).to.equal("unknown")
			expect(m.calls.length).to.equal(before)
		})
	})
})
