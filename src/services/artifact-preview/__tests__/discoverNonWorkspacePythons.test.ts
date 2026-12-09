import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { expect } from "chai"
import { describe, it } from "mocha"
import { mergeNonWorkspaceProfiles, pickDefaultProfile } from "../discoverPythonEnvironments"
import { discoverNonWorkspacePythons, type PythonLookupDeps } from "../studioBasePython"

/** A fake machine: only the listed files exist; nothing is started. */
function fake(platform: NodeJS.Platform, files: string[], dirs: Record<string, string[]> = {}) {
	const have = new Set(files)
	const deps: PythonLookupDeps = {
		platform,
		pathExists: async (p) => have.has(p),
		listDir: async (p) => {
			if (!dirs[p]) throw new Error("ENOENT")
			return dirs[p]
		},
		log: () => {},
	}
	return deps
}
const none = { isWorkspaceBound: () => false, realpath: async (p: string) => p }
const labels = (r: Array<{ path: string; label: string }>) => r.map((x) => `${x.label} | ${x.path}`)

describe("discoverNonWorkspacePythons", () => {
	it("does not use a shell or start a process", () => {
		const src = fs.readFileSync(path.join(__dirname, "..", "discoverPythonEnvironments.ts"), "utf8")
		expect(src).to.not.match(/child_process|execSync|command -v/)
		const base = fs.readFileSync(path.join(__dirname, "..", "studioBasePython.ts"), "utf8")
		expect(base).to.not.match(/child_process|execSync/)
	})

	it("finds python.exe on a Windows PATH (';', PATHEXT) and does not list the py launcher", async () => {
		const deps = fake("win32", ["C:\\Tools\\python.exe", "C:\\Tools\\py.exe"])
		const r = await discoverNonWorkspacePythons(
			deps,
			{ home: "C:\\Users\\u", pathEnv: "C:\\Other;C:\\Tools", pathExt: ".COM;.EXE;.BAT" },
			none,
		)
		expect(r).to.deep.equal([{ path: "C:\\Tools\\python.exe", label: "PATH: python.exe" }])
	})

	it("skips the Microsoft Store alias directory, empty and relative PATH entries", async () => {
		const stub = "C:\\Users\\u\\AppData\\Local\\Microsoft\\WindowsApps\\python.exe"
		const deps = fake("win32", [stub, "python.exe", "rel\\python.exe"])
		const r = await discoverNonWorkspacePythons(
			deps,
			{
				home: "C:\\Users\\u",
				pathEnv: ";.;rel;C:\\Users\\u\\AppData\\Local\\Microsoft\\WindowsApps",
				pathExt: ".EXE",
			},
			none,
		)
		expect(r).to.deep.equal([])
	})

	it("skips a PATH directory inside a workspace folder", async () => {
		const deps = fake("win32", ["C:\\repo\\bin\\python.exe", "C:\\Tools\\python.exe"])
		const r = await discoverNonWorkspacePythons(
			deps,
			{ home: "C:\\Users\\u", pathEnv: "C:\\repo\\bin;C:\\Tools", pathExt: ".EXE" },
			{ isWorkspaceBound: (c) => c.toLowerCase().startsWith("c:\\repo"), realpath: async (p) => p },
		)
		expect(r.map((x) => x.path)).to.deep.equal(["C:\\Tools\\python.exe"])
	})

	it("lists well-known Windows installs newest first, with plain labels", async () => {
		const lad = "C:\\Users\\u\\AppData\\Local"
		const programs = `${lad}\\Programs\\Python`
		const files = [
			`${programs}\\Python310\\python.exe`,
			`${programs}\\Python312\\python.exe`,
			"C:\\Users\\u\\miniconda3\\python.exe",
			"C:\\ProgramData\\anaconda3\\python.exe",
		]
		const deps = fake("win32", files, { [programs]: ["Python310", "Python312", "Python2", "Other"] })
		const r = await discoverNonWorkspacePythons(deps, { home: "C:\\Users\\u", localAppData: lad, pathEnv: "" }, none)
		expect(labels(r)).to.deep.equal([
			`Python 3.12 (python.org) | ${programs}\\Python312\\python.exe`,
			`Python 3.10 (python.org) | ${programs}\\Python310\\python.exe`,
			"Conda: python | C:\\Users\\u\\miniconda3\\python.exe",
			"Conda: python | C:\\ProgramData\\anaconda3\\python.exe",
		])
	})

	it("lists Homebrew and conda on macOS, and conda on Linux, only when present", async () => {
		const mac = fake("darwin", ["/opt/homebrew/bin/python3", "/Users/u/miniforge3/bin/python", "/opt/miniconda3/bin/python"])
		expect(labels(await discoverNonWorkspacePythons(mac, { home: "/Users/u" }, none))).to.deep.equal([
			"Homebrew: python3 | /opt/homebrew/bin/python3",
			"Conda: python | /Users/u/miniforge3/bin/python",
			"Conda: python | /opt/miniconda3/bin/python",
		])
		const linux = fake("linux", ["/home/u/anaconda3/bin/python"])
		expect(labels(await discoverNonWorkspacePythons(linux, { home: "/home/u" }, none))).to.deep.equal([
			"Conda: python | /home/u/anaconda3/bin/python",
		])
	})

	it("finds python3 then python on a POSIX PATH and lists a known location once", async () => {
		const deps = fake("darwin", ["/usr/bin/python3", "/usr/bin/python", "/opt/homebrew/bin/python3"])
		const r = await discoverNonWorkspacePythons(deps, { home: "/Users/u", pathEnv: "/nope:/usr/bin:/opt/homebrew/bin" }, none)
		expect(r.map((x) => x.path)).to.deep.equal(["/usr/bin/python3", "/usr/bin/python", "/opt/homebrew/bin/python3"])
		expect(r[0].label).to.equal("PATH: python3")
	})

	it("never lists a well-known location inside a workspace folder (home opened as workspace)", async () => {
		const deps = fake("darwin", ["/Users/u/miniconda3/bin/python", "/opt/homebrew/bin/python3"])
		const r = await discoverNonWorkspacePythons(
			deps,
			{ home: "/Users/u" },
			{ isWorkspaceBound: (c) => c.startsWith("/Users/u/"), realpath: async (p) => p },
		)
		expect(r.map((x) => x.path)).to.deep.equal(["/opt/homebrew/bin/python3"])
	})

	describe("default selection on Windows (no settings, no Python extension)", () => {
		// discoverPythonEnvironments lists these as source "path"; the default is the first non-workspace candidate.
		const asProfiles = (r: Array<{ path: string; label: string }>) =>
			r.map((x) => ({ source: "path" as const, interpreterPath: x.path, label: x.label }))
		const stub = "C:\\Users\\u\\AppData\\Local\\Microsoft\\WindowsApps"

		it("defaults to the Python312 on PATH, behind a WindowsApps stub", async () => {
			const py = "C:\\Users\\u\\AppData\\Local\\Programs\\Python\\Python312\\python.exe"
			const deps = fake("win32", [`${stub}\\python.exe`, py])
			const r = await discoverNonWorkspacePythons(
				deps,
				{
					home: "C:\\Users\\u",
					pathEnv: `${stub};C:\\Users\\u\\AppData\\Local\\Programs\\Python\\Python312`,
					pathExt: ".EXE",
				},
				none,
			)
			expect(pickDefaultProfile(asProfiles(r))?.interpreterPath).to.equal(py)
		})

		it("defaults to a miniconda that is not on PATH", async () => {
			const py = "C:\\Users\\u\\miniconda3\\python.exe"
			const deps = fake("win32", [py])
			const r = await discoverNonWorkspacePythons(deps, { home: "C:\\Users\\u", pathEnv: stub, pathExt: ".EXE" }, none)
			expect(pickDefaultProfile(asProfiles(r))?.interpreterPath).to.equal(py)
		})

		it("a workspace interpreter from the Python extension stays out of the default", () => {
			const ws = { source: "workspace_venv" as const, interpreterPath: "C:\\repo\\.venv\\Scripts\\python.exe" }
			const path_ = { source: "path" as const, interpreterPath: "C:\\Py\\python.exe" }
			expect(pickDefaultProfile([ws, path_])?.interpreterPath).to.equal("C:\\Py\\python.exe")
			expect(pickDefaultProfile([ws])).to.equal(null)
		})
	})

	describe("mergeNonWorkspaceProfiles", () => {
		type P = { interpreterPath: string; source: "workspace_venv" | "aihydro_venv" | "path" | "vscode"; label: string }
		const build = (f: { path: string; label: string }): P => ({ interpreterPath: f.path, source: "path", label: f.label })
		const id = (p: string) => p

		it("a workspace entry at the same path does not suppress the PATH one, which becomes the default", () => {
			const ws: P = {
				interpreterPath: "/opt/py/bin/python3",
				source: "workspace_venv",
				label: "Workspace setting: python3",
			}
			const merged = mergeNonWorkspaceProfiles(
				[ws],
				[{ path: "/opt/py/bin/python3", label: "PATH: python3" }],
				build,
				"linux",
				id,
			)
			expect(merged.map((p) => p.source)).to.deep.equal(["path"])
			expect(pickDefaultProfile(merged)?.interpreterPath).to.equal("/opt/py/bin/python3")
		})

		it("keeps a workspace venv at another path (even linked to the same base) and still adds the PATH one", () => {
			const venv: P = { interpreterPath: "/repo/.venv/bin/python", source: "workspace_venv", label: "Workspace .venv" }
			const real = (p: string) => (p === "/repo/.venv/bin/python" ? "/usr/bin/python3" : p)
			const merged = mergeNonWorkspaceProfiles(
				[venv],
				[{ path: "/usr/bin/python3", label: "PATH: python3" }],
				build,
				"linux",
				real,
			)
			expect(merged.map((p) => p.source)).to.deep.equal(["workspace_venv", "path"])
			expect(pickDefaultProfile(merged)?.interpreterPath).to.equal("/usr/bin/python3")
		})

		it("lists one interpreter once against a non-workspace entry (Windows: case-insensitive)", () => {
			const user: P = { interpreterPath: "C:\\Python312\\python.exe", source: "vscode", label: "Settings: python.exe" }
			const found = [{ path: "c:\\python312\\PYTHON.EXE", label: "PATH: python.exe" }]
			expect(mergeNonWorkspaceProfiles([user], found, build, "win32", id)).to.have.length(1)
			expect(mergeNonWorkspaceProfiles([user], found, build, "linux", id)).to.have.length(2)
		})
	})

	// Real files: a POSIX ':' PATH cannot be built from Windows temp paths.
	;(process.platform === "win32" ? describe.skip : describe)("on a real file system", () => {
		it("dedupes a PATH entry and a symlink to the same interpreter by real path, and skips a symlinked workspace PATH dir", async () => {
			const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "kd-")))
			try {
				const bin = path.join(root, "bin")
				const alias = path.join(root, "alias")
				const ws = path.join(root, "ws")
				fs.mkdirSync(bin)
				fs.mkdirSync(ws)
				fs.writeFileSync(path.join(bin, "python3"), "")
				fs.symlinkSync(bin, alias)
				fs.symlinkSync(bin, path.join(ws, "linked"))
				const deps: PythonLookupDeps = {
					platform: "linux", // only ~/miniconda3 and ~/anaconda3 are known there, so the host's own installs stay out
					pathExists: async (p) => fs.existsSync(p),
					listDir: async (p) => fs.readdirSync(p),
					log: () => {},
				}
				const search = {
					isWorkspaceBound: (c: string) => c === ws || c.startsWith(ws + path.sep),
					realpath: async (p: string) => fs.realpathSync(p),
				}
				const r = await discoverNonWorkspacePythons(deps, { home: root, pathEnv: `${alias}:${bin}` }, search)
				expect(r.map((x) => x.path)).to.deep.equal([path.join(alias, "python3")])
				const viaWs = await discoverNonWorkspacePythons(deps, { home: root, pathEnv: path.join(ws, "linked") }, search)
				expect(viaWs).to.deep.equal([])
			} finally {
				fs.rmSync(root, { recursive: true, force: true })
			}
		})
	})
})
