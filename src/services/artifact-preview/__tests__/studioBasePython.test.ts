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
			m.files.add("/usr/bin/python3")
			m.files.add("/usr/bin/python")
			const c = await studioPythonCandidates(
				m.deps,
				{
					toolsPythonPath: "/a/py",
					htmlPreviewInterpreter: "/b/py",
					userDefaultInterpreter: "/c/py",
					home: "/Users/u",
					pathEnv: "/usr/bin",
				},
				noWs,
			)
			expect(c.slice(0, 5)).to.deep.equal(["/a/py", "/b/py", "/c/py", "/usr/bin/python3", "/usr/bin/python"])
			expect(c).to.include.members(["/opt/homebrew/bin/python3", "/Users/u/miniforge3/bin/python", MINI])
			expect(c.indexOf("/opt/homebrew/bin/python3")).to.be.lessThan(c.indexOf(MINI))
		})
		it("expands per-user Windows installs, newest first, and adds py", async () => {
			const m = createFakeStudioMachine()
			m.deps.platform = "win32"
			const lad = "C:\\Users\\u\\AppData\\Local"
			;["Python310", "Python312", "Python2"].forEach((d) => m.files.add(`${lad}\\Programs\\Python\\${d}\\python.exe`))
			m.deps.listDir = async () => ["Python310", "Python312", "Python2"]
			m.files.add("C:\\Windows\\py.exe")
			const c = await studioPythonCandidates(
				m.deps,
				{ home: "C:\\Users\\u", localAppData: lad, pathEnv: "C:\\Windows;.;", pathExt: ".COM;.EXE;.BAT" },
				noWs,
			)
			expect(c).to.include("C:\\Windows\\py.exe")
			expect(c.indexOf(`${lad}\\Programs\\Python\\Python312\\python.exe`)).to.be.lessThan(
				c.indexOf(`${lad}\\Programs\\Python\\Python310\\python.exe`),
			)
			expect(c.some((x) => x.includes("Python2\\"))).to.equal(false)
			expect(c).to.include("C:\\Users\\u\\miniconda3\\python.exe")
		})
	})

	it("ignores a relative interpreter path from settings", async () => {
		const m = createFakeStudioMachine()
		const c = await studioPythonCandidates(
			m.deps,
			{
				toolsPythonPath: "./python",
				htmlPreviewInterpreter: "bin/python",
				userDefaultInterpreter: "/abs/python",
				home: "/h",
			},
			noWs,
		)
		expect(c[0]).to.equal("/abs/python")
		expect(c).to.not.include("./python")
		expect(c).to.not.include("bin/python")
		expect(m.logs.join("\n")).to.contain("relative interpreter path")
	})

	it("reads only the user-level value of a setting; a workspace python.defaultInterpreterPath is ignored", async () => {
		const inspected = { globalValue: undefined, workspaceValue: "/ws/.venv/bin/python", workspaceFolderValue: "/ws/x/python" }
		expect(userScopeValue(inspected)).to.equal(undefined)
		expect(userScopeValue({ ...inspected, globalValue: "/u/py" })).to.equal("/u/py")
		const m = createFakeStudioMachine()
		const c = await studioPythonCandidates(m.deps, { userDefaultInterpreter: userScopeValue(inspected), home: "/h" }, noWs)
		expect(c.some((x) => x.includes("/ws/"))).to.equal(false)
	})

	describe("search", () => {
		it("picks miniconda when PATH only has Python 3.9", async () => {
			const m = createFakeStudioMachine()
			m.pythons.set("/usr/bin/python3", { version: "3.9.6", executable: "/usr/bin/python3" })
			m.pythons.set(MINI, { version: "3.13.1", executable: MINI })
			m.files.add(MINI)
			const r = await findStudioBasePython(m.deps, ["/usr/bin/python3", "/usr/bin/python", MINI], noWs)
			expect(r.found).to.deep.equal({ path: MINI, version: "3.13.1" })
			expect(r.tooOld).to.deep.equal([{ path: "/usr/bin/python3", version: "3.9.6" }])
		})

		it("never starts a bare name", async () => {
			const m = createFakeStudioMachine()
			const r = await findStudioBasePython(m.deps, ["python3"], noWs)
			expect(r.found).to.equal(undefined)
			expect(m.calls).to.have.length(0)
		})

		it("dedups by real path, before and after the probe", async () => {
			const m = createFakeStudioMachine()
			m.pythons.set("/usr/bin/python3", { version: "3.9.6", executable: MINI })
			m.pythons.set(MINI, { version: "3.9.6", executable: MINI })
			m.pythons.set("/usr/local/bin/python3", { version: "3.9.6", executable: MINI })
			;[MINI, "/usr/local/bin/python3"].forEach((f) => m.files.add(f))
			const search = { ...noWs, realpath: async (p: string) => (p === "/usr/local/bin/python3" ? MINI : p) }
			await findStudioBasePython(m.deps, ["/usr/bin/python3", MINI, "/usr/local/bin/python3"], search)
			// python3 probes once; MINI and the symlink are the interpreter python3 already was.
			expect(m.calls.filter((c) => c.args.includes("-I"))).to.have.length(1)
		})

		it("skips candidates that do not start", async () => {
			const m = createFakeStudioMachine()
			m.files.add("/nothing/python")
			const r = await findStudioBasePython(m.deps, ["/nothing/python", "/usr/bin/python3"], noWs)
			expect(r.unusable).to.deep.equal(["/nothing/python"])
			expect(r.found?.version).to.equal("3.12.1")
		})

		it("probes with -I and no shell", async () => {
			const m = createFakeStudioMachine()
			await findStudioBasePython(m.deps, ["/usr/bin/python3"], noWs)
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
						// an outside path that turns out to report a workspace interpreter
						m.files.add("/usr/bin/python3")
						m.pythons.set("/usr/bin/python3", { version: "3.12.0", executable: wsPy })
						const r = await findStudioBasePython(
							m.deps,
							["/usr/bin/python3", venvPy, wsPy, path.join(outside, "python")],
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

	describe("PATH resolution (no spawning)", () => {
		it("never starts anything from a PATH entry inside the workspace, and ignores '.', '' and relative entries", async function () {
			// Real files with POSIX PATH semantics (':' separator, no PATHEXT); Windows PATH handling is covered by the fake-filesystem tests.
			if (process.platform === "win32") {
				this.skip()
			}
			const root = fs.mkdtempSync(path.join(os.tmpdir(), "studio-path-"))
			try {
				const ws = path.join(root, "ws")
				const wsBin = path.join(ws, "bin")
				const outBin = path.join(root, "out", "bin")
				const linkedBin = path.join(root, "linked-bin")
				fs.mkdirSync(wsBin, { recursive: true })
				fs.mkdirSync(outBin, { recursive: true })
				fs.symlinkSync(wsBin, linkedBin)
				for (const d of [wsBin, outBin]) fs.writeFileSync(path.join(d, "python3"), "")
				const search = {
					isWorkspaceBound: (p: string) => isInsideAnyFolder(p, [ws]),
					realpath: async (p: string) => fs.promises.realpath(p),
				}
				const m = createFakeStudioMachine()
				m.deps.platform = "linux"
				m.deps.pathExists = async (p) => fs.existsSync(p)
				m.pythons.set(path.join(outBin, "python3"), { version: "3.12.0", executable: path.join(outBin, "python3") })
				m.pythons.set(path.join(wsBin, "python3"), { version: "3.12.0", executable: path.join(wsBin, "python3") })
				m.pythons.set("python3", { version: "3.12.0", executable: path.join(wsBin, "python3") })
				const pathEnv = ["", ".", "bin", wsBin, linkedBin, outBin].join(":")
				const c = await studioPythonCandidates(m.deps, { home: root, pathEnv }, search)
				expect(c).to.include(path.join(outBin, "python3"))
				expect(c.some((x) => x.startsWith(ws) || x.startsWith(linkedBin))).to.equal(false)
				expect(c).to.not.include("python3")
				const r = await findStudioBasePython(m.deps, c, search)
				expect(r.found?.path).to.equal(path.join(outBin, "python3"))
				expect(
					m.calls.some((x) => x.command === "python3" || x.command.startsWith(ws) || x.command.startsWith(linkedBin)),
				).to.equal(false)
			} finally {
				fs.rmSync(root, { recursive: true, force: true })
			}
		})

		it("a lone '.' or empty PATH yields no PATH candidates", async () => {
			const m = createFakeStudioMachine()
			m.files.add("/cwd/python3")
			const c = await studioPythonCandidates(m.deps, { home: "/h", pathEnv: ".::" }, noWs)
			expect(c.some((x) => x.endsWith("python3") && !x.startsWith("/opt") && !x.startsWith("/usr"))).to.equal(false)
		})

		it("a settings value that is a bare name is resolved on the vetted PATH, not started", async () => {
			const m = createFakeStudioMachine()
			m.files.add("/usr/bin/python3")
			const c = await studioPythonCandidates(m.deps, { toolsPythonPath: "python3", home: "/h", pathEnv: "/usr/bin" }, noWs)
			expect(c[0]).to.equal("/usr/bin/python3")
		})

		it("py.exe is used only when it resolves outside the workspace", async () => {
			const m = createFakeStudioMachine()
			m.deps.platform = "win32"
			m.files.add("C:\\ws\\bin\\py.exe")
			const search = { isWorkspaceBound: (p: string) => p.startsWith("C:\\ws"), realpath: async (p: string) => p }
			const c = await studioPythonCandidates(m.deps, { home: "C:\\h", pathEnv: "C:\\ws\\bin" }, search)
			expect(c.some((x) => /py\.exe$/i.test(x))).to.equal(false)
		})
	})

	describe("Windows Store alias stubs", () => {
		const stub = "C:\\Users\\u\\AppData\\Local\\Microsoft\\WindowsApps\\python.exe"
		it("are not taken from PATH and never started, and the search stops at the first usable interpreter", async () => {
			const m = createFakeStudioMachine()
			m.deps.platform = "win32"
			const real = "C:\\Python312\\python.exe"
			;[stub, real, "C:\\Python311\\python.exe"].forEach((f) => m.files.add(f))
			m.pythons.set(stub, { version: "3.12.0", executable: stub })
			m.pythons.set(real, { version: "3.12.0", executable: real })
			m.pythons.set("C:\\Python311\\python.exe", { version: "3.11.0", executable: "C:\\Python311\\python.exe" })
			const c = await studioPythonCandidates(
				m.deps,
				{ home: "C:\\Users\\u", pathEnv: "C:\\Users\\u\\AppData\\Local\\Microsoft\\WindowsApps;C:\\Python312" },
				noWs,
			)
			expect(c).to.not.include(stub)
			const r = await findStudioBasePython(m.deps, [stub, real, "C:\\Python311\\python.exe"], noWs)
			expect(r.found?.path).to.equal(real)
			expect(m.calls.map((x) => x.command)).to.deep.equal([real])
			expect(m.calls[0].options?.timeoutMs).to.equal(8000)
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
			const r = await ensureStudioEnv(m.deps, {
				venvDir: STUDIO_DIR,
				pythonCandidates: ["/usr/bin/python3"],
				pythonSearch: noWs,
			})
			expect(r.ok).to.equal(true)
			expect(m.calls.find((c) => c.args.includes("venv"))?.command).to.equal("/usr/bin/python3")
		})
		it("returns the too-old message as NO_PYTHON", async () => {
			const m = createFakeStudioMachine()
			m.pythons.set("/usr/bin/python3", { version: "3.9.6", executable: "/usr/bin/python3" })
			const r = await ensureStudioEnv(m.deps, {
				venvDir: STUDIO_DIR,
				pythonCandidates: ["/usr/bin/python3"],
				pythonSearch: noWs,
			})
			expect(!r.ok && r.code).to.equal("NO_PYTHON")
			expect(!r.ok && r.message).to.contain("3.9.6 at /usr/bin/python3, which is too old")
		})
	})
})
