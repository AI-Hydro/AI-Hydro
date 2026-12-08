import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { expect } from "chai"
import { describe, it } from "mocha"
import { isInsideAnyFolder } from "../discoverPythonEnvironments"
import { ensureStudioEnv } from "../studioEnv"
import { findStudioBasePython, noPythonMessage, studioPythonCandidates, userScopeValue } from "../studioBasePython"
import { createFakeStudioMachine, STUDIO_DIR } from "./studioEnvFake"

const noWs = { isWorkspaceBound: () => false, realpath: async (p: string) => p }
const MINI = "/opt/miniconda3/bin/python"

describe("Studio base Python (S4)", () => {
	describe("candidates", () => {
		it("orders settings, PATH names, then fixed macOS locations", async () => {
			const m = createFakeStudioMachine()
			m.deps.platform = "darwin"
			const c = await studioPythonCandidates(m.deps, {
				toolsPythonPath: "/a/py",
				htmlPreviewInterpreter: "/b/py",
				userDefaultInterpreter: "/c/py",
				home: "/Users/u",
			})
			expect(c.slice(0, 5)).to.deep.equal(["/a/py", "/b/py", "/c/py", "python3", "python"])
			expect(c).to.include.members(["/opt/homebrew/bin/python3", "/Users/u/miniforge3/bin/python", MINI])
			expect(c.indexOf("/opt/homebrew/bin/python3")).to.be.lessThan(c.indexOf(MINI))
		})
		it("expands per-user Windows installs, newest first, and adds py", async () => {
			const m = createFakeStudioMachine()
			m.deps.platform = "win32"
			const lad = "C:\\Users\\u\\AppData\\Local"
			;["Python310", "Python312", "Python2"].forEach((d) => m.files.add(`${lad}\\Programs\\Python\\${d}\\python.exe`))
			m.deps.listDir = async () => ["Python310", "Python312", "Python2"]
			const c = await studioPythonCandidates(m.deps, { home: "C:\\Users\\u", localAppData: lad })
			expect(c).to.include("py")
			expect(c.indexOf(`${lad}\\Programs\\Python\\Python312\\python.exe`)).to.be.lessThan(
				c.indexOf(`${lad}\\Programs\\Python\\Python310\\python.exe`),
			)
			expect(c.some((x) => x.includes("Python2\\"))).to.equal(false)
			expect(c).to.include("C:\\Users\\u\\miniconda3\\python.exe")
		})
	})

	it("reads only the user-level value of a setting; a workspace python.defaultInterpreterPath is ignored", async () => {
		const inspected = { globalValue: undefined, workspaceValue: "/ws/.venv/bin/python", workspaceFolderValue: "/ws/x/python" }
		expect(userScopeValue(inspected)).to.equal(undefined)
		expect(userScopeValue({ ...inspected, globalValue: "/u/py" })).to.equal("/u/py")
		const m = createFakeStudioMachine()
		const c = await studioPythonCandidates(m.deps, { userDefaultInterpreter: userScopeValue(inspected), home: "/h" })
		expect(c.some((x) => x.includes("/ws/"))).to.equal(false)
	})

	describe("search", () => {
		it("picks miniconda when PATH only has Python 3.9", async () => {
			const m = createFakeStudioMachine()
			m.pythons.set("python3", { version: "3.9.6", executable: "/usr/bin/python3" })
			m.pythons.set(MINI, { version: "3.13.1", executable: MINI })
			m.files.add(MINI)
			const r = await findStudioBasePython(m.deps, ["python3", "python", MINI], noWs)
			expect(r.found).to.deep.equal({ path: MINI, version: "3.13.1" })
			expect(r.tooOld).to.deep.equal([{ path: "/usr/bin/python3", version: "3.9.6" }])
		})

		it("reports an absolute path even when found by bare name", async () => {
			const m = createFakeStudioMachine()
			const r = await findStudioBasePython(m.deps, ["python3"], noWs)
			expect(r.found?.path).to.equal("/usr/bin/python3")
		})

		it("dedups by real path, before and after the probe", async () => {
			const m = createFakeStudioMachine()
			m.pythons.set("python3", { version: "3.9.6", executable: MINI })
			m.pythons.set(MINI, { version: "3.9.6", executable: MINI })
			m.pythons.set("/usr/local/bin/python3", { version: "3.9.6", executable: MINI })
			;[MINI, "/usr/local/bin/python3"].forEach((f) => m.files.add(f))
			const search = { ...noWs, realpath: async (p: string) => (p === "/usr/local/bin/python3" ? MINI : p) }
			await findStudioBasePython(m.deps, ["python3", MINI, "/usr/local/bin/python3"], search)
			// python3 probes once; MINI and the symlink are the interpreter python3 already was.
			expect(m.calls.filter((c) => c.args.includes("-I"))).to.have.length(1)
		})

		it("skips candidates that do not start", async () => {
			const m = createFakeStudioMachine()
			const r = await findStudioBasePython(m.deps, ["nothing", "python3"], noWs)
			expect(r.unusable).to.deep.equal(["nothing"])
			expect(r.found?.version).to.equal("3.12.1")
		})

		it("probes with -I and no shell", async () => {
			const m = createFakeStudioMachine()
			await findStudioBasePython(m.deps, ["python3"], noWs)
			expect(m.calls[0].args.slice(0, 2)).to.deep.equal(["-I", "-c"])
		})

		describe("workspace interpreters are never accepted", () => {
			it("rejects one inside a workspace folder, a workspace .venv symlink to an outside Python, and a PATH name that resolves inside", () => {
				const root = fs.mkdtempSync(path.join(os.tmpdir(), "studio-base-"))
				return (async () => {
					try {
						const ws = path.join(root, "ws")
						const outside = path.join(root, "outside", "bin")
						fs.mkdirSync(path.join(ws, ".venv", "bin"), { recursive: true })
						fs.mkdirSync(path.join(ws, "tools"), { recursive: true })
						fs.mkdirSync(outside, { recursive: true })
						fs.writeFileSync(path.join(outside, "python"), "")
						fs.writeFileSync(path.join(ws, "tools", "python"), "")
						fs.symlinkSync(path.join(outside, "python"), path.join(ws, ".venv", "bin", "python"))
						const venvPy = path.join(ws, ".venv", "bin", "python")
						const wsPy = path.join(ws, "tools", "python")
						const search = {
							isWorkspaceBound: (p: string) => isInsideAnyFolder(p, [ws]),
							realpath: async (p: string) => fs.promises.realpath(p),
						}
						const m = createFakeStudioMachine()
						for (const p of [venvPy, wsPy, path.join(outside, "python")]) {
							m.files.add(p)
							m.pythons.set(p, { version: "3.12.0", executable: p })
						}
						// a bare name on PATH that turns out to be a workspace interpreter
						m.pythons.set("python3", { version: "3.12.0", executable: wsPy })
						const r = await findStudioBasePython(
							m.deps,
							["python3", venvPy, wsPy, path.join(outside, "python")],
							search,
						)
						expect(r.found?.path).to.equal(path.join(outside, "python"))
						expect(r.workspaceBound).to.have.members([wsPy, venvPy, wsPy])
						// the workspace ones were never started as candidates
						expect(m.calls.filter((c) => c.command === venvPy || c.command === wsPy)).to.have.length(0)
					} finally {
						fs.rmSync(root, { recursive: true, force: true })
					}
				})()
			})
		})
	})

	describe("message", () => {
		it("names the too-old interpreter and how to fix it", () => {
			const msg = noPythonMessage({
				tooOld: [{ path: "/usr/bin/python3", version: "3.9.6" }],
				unusable: [],
				workspaceBound: [],
			})
			expect(msg).to.contain("Found Python 3.9.6 at /usr/bin/python3, which is too old")
			expect(msg).to.contain("aihydro.tools.pythonPath")
		})
		it("says nothing was found, and what was ignored", () => {
			const msg = noPythonMessage({ tooOld: [], unusable: [], workspaceBound: ["/ws/.venv/bin/python"] })
			expect(msg).to.contain("No Python 3.10 or newer was found")
			expect(msg).to.contain("/ws/.venv/bin/python")
		})
	})

	describe("ensureStudioEnv with a search", () => {
		it("creates the environment with the absolute interpreter it found", async () => {
			const m = createFakeStudioMachine()
			const r = await ensureStudioEnv(m.deps, { venvDir: STUDIO_DIR, pythonCandidates: ["python3"], pythonSearch: noWs })
			expect(r.ok).to.equal(true)
			expect(m.calls.find((c) => c.args.includes("venv"))?.command).to.equal("/usr/bin/python3")
		})
		it("returns the too-old message as NO_PYTHON", async () => {
			const m = createFakeStudioMachine()
			m.pythons.set("python3", { version: "3.9.6", executable: "/usr/bin/python3" })
			const r = await ensureStudioEnv(m.deps, { venvDir: STUDIO_DIR, pythonCandidates: ["python3"], pythonSearch: noWs })
			expect(!r.ok && r.code).to.equal("NO_PYTHON")
			expect(!r.ok && r.message).to.contain("3.9.6 at /usr/bin/python3, which is too old")
		})
	})
})
