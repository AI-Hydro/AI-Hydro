/**
 * Finding a Python 3.10+ to create the AI-Hydro Studio environment with (`python -m venv`). It is only ever used to
 * make the private environment; nothing is installed into it.
 *
 * Candidates come only from machine/user-level settings and fixed, well-known install locations, never from workspace
 * settings or documents. Any interpreter that lies inside a workspace folder (or whose real path does) is rejected,
 * because a cloned repository can plant one. The tools environment keeps its own, shorter search (`findBasePython`).
 *
 * Host-neutral: no `vscode` import. Everything that touches the machine goes through `ToolsEnvDeps`.
 */
import * as path from "node:path"
import { pythonMeetsMinimum } from "@shared/aihydro/toolsEnv"
import { type BasePython, defaultPythonNames, type ToolsEnvDeps } from "@/core/mcp/toolsEnv/managedVenv"

/** Prints the version, then the absolute path of the running interpreter. */
const PROBE_SNIPPET = "import sys;print('%d.%d.%d' % sys.version_info[:3]);print(sys.executable)"

export interface StudioPythonInput {
	/** Machine-scope `aihydro.tools.pythonPath`. */
	toolsPythonPath?: string
	/** Machine-scope `aihydro.htmlPreview.pythonInterpreter`. */
	htmlPreviewInterpreter?: string
	/** The user-level (global) `python.defaultInterpreterPath`; never a workspace or folder value. */
	userDefaultInterpreter?: string
	home: string
	/** `%LOCALAPPDATA%` on Windows. */
	localAppData?: string
	/** The `PATH` value; names are resolved against it here, in JS, without starting anything. */
	pathEnv?: string
	/** `PATHEXT` on Windows. */
	pathExt?: string
}

export interface StudioPythonSearch {
	/** True when the path lies inside any workspace folder (the final symlink is not followed). */
	isWorkspaceBound(candidate: string): boolean
	/** Real path of a file; resolves to the input when it cannot be resolved. */
	realpath(p: string): Promise<string>
}

export interface StudioPythonResult {
	found?: BasePython
	/** Interpreters that run but are older than 3.10. */
	tooOld: BasePython[]
	/** Candidates that did not start. */
	unusable: string[]
	/** Candidates ignored because they are inside a workspace folder. */
	workspaceBound: string[]
}

/** Microsoft Store "app execution alias" stubs live here; they open the Store or hang instead of reporting a version. */
function isStoreAliasStub(p: string): boolean {
	return /[\\/]Microsoft[\\/]WindowsApps[\\/]/i.test(p)
}

const PROBE_TIMEOUT_MS = 8_000

function isBareName(p: string): boolean {
	return !p.includes("/") && !p.includes("\\")
}

function launcherArgs(candidate: string): string[] {
	// `py` is the Windows launcher: it needs `-3` to pick a Python 3.
	const base = candidate
		.replace(/\.exe$/i, "")
		.split(/[\\/]/)
		.pop()
	return base === "py" ? ["-3"] : []
}

function pathExtensions(pathExt: string | undefined): string[] {
	const wanted = (pathExt || ".COM;.EXE;.BAT;.CMD")
		.split(";")
		.map((e) => e.trim().toLowerCase())
		.filter((e) => e === ".exe" || e === ".com")
	return wanted.length > 0 ? wanted : [".exe"]
}

/**
 * PATH directories that may be searched: absolute only (an empty or relative entry means the current directory), and
 * never one inside a workspace folder, by its own path or its real path.
 */
async function usablePathDirs(
	deps: PythonLookupDeps,
	pathEnv: string | undefined,
	search: StudioPythonSearch,
): Promise<string[]> {
	const win = deps.platform === "win32"
	const isAbs = (d: string) => (win ? path.win32.isAbsolute(d) : path.posix.isAbsolute(d))
	const dirs: string[] = []
	for (const raw of (pathEnv ?? "").split(win ? ";" : ":")) {
		const dir = raw.trim().replace(/^"(.*)"$/, "$1")
		if (!dir || !isAbs(dir) || dirs.includes(dir)) continue
		if (win && isStoreAliasStub(`${dir}\\`)) continue
		let real = dir
		try {
			real = await search.realpath(dir)
		} catch {
			// keep the lexical path
		}
		if (search.isWorkspaceBound(dir) || search.isWorkspaceBound(real)) {
			deps.log(`[python] PATH entry ${dir}: inside a workspace folder, skipped`)
			continue
		}
		dirs.push(dir)
	}
	return dirs
}

/** What the PATH resolver and the well-known-location list need from the machine; no process is ever started. */
export type PythonLookupDeps = Pick<ToolsEnvDeps, "platform" | "pathExists" | "listDir" | "log">

/**
 * Looks `name` up on PATH in JS: absolute, non-workspace directories only, `.exe`/`.com` only on Windows, never a
 * Microsoft Store alias stub. Nothing is started and no shell is involved.
 */
export async function resolveNameOnPath(
	deps: PythonLookupDeps,
	name: string,
	pathEnv: string | undefined,
	pathExt: string | undefined,
	search: StudioPythonSearch,
): Promise<string | undefined> {
	const win = deps.platform === "win32"
	const p = win ? path.win32 : path.posix
	const exts = win ? pathExtensions(pathExt) : [""]
	for (const dir of await usablePathDirs(deps, pathEnv, search)) {
		for (const ext of exts) {
			const file = p.join(dir, /\.[A-Za-z0-9]+$/.test(name) ? name : name + ext)
			if (await deps.pathExists(file)) return file
		}
	}
	return undefined
}

/** Well-known, non-workspace Python install locations for the platform (not checked for existence), with a plain label. */
export async function wellKnownPythonLocations(
	deps: PythonLookupDeps,
	home: string,
	localAppData?: string,
): Promise<Array<{ path: string; label: string }>> {
	const out: Array<{ path: string; label: string }> = []
	const conda = (file: string) => out.push({ path: file, label: "Conda: python" })
	if (deps.platform === "win32") {
		const p = path.win32
		if (localAppData) {
			const programs = p.join(localAppData, "Programs", "Python")
			let entries: string[] = []
			try {
				entries = (await deps.listDir(programs)).filter((e) => /^Python3\d*$/i.test(e))
			} catch {
				// no per-user Python installs
			}
			entries.sort((a, b) => Number(b.slice(6)) - Number(a.slice(6)))
			for (const e of entries) {
				const digits = e.slice(6)
				const label = digits.length > 1 ? `Python 3.${digits.slice(1)} (python.org)` : "Python 3 (python.org)"
				out.push({ path: p.join(programs, e, "python.exe"), label })
			}
		}
		for (const d of ["miniconda3", "anaconda3", "miniforge3"]) conda(p.join(home, d, "python.exe"))
		conda("C:\\ProgramData\\miniconda3\\python.exe")
		conda("C:\\ProgramData\\anaconda3\\python.exe")
	} else if (deps.platform === "darwin") {
		const p = path.posix
		out.push({ path: "/opt/homebrew/bin/python3", label: "Homebrew: python3" })
		out.push({ path: "/usr/local/bin/python3", label: "Homebrew (Intel) or python.org: python3" })
		for (const d of ["miniconda3", "anaconda3", "miniforge3"]) conda(p.join(home, d, "bin", "python"))
		conda("/opt/miniconda3/bin/python")
		conda("/opt/anaconda3/bin/python")
	} else {
		for (const d of ["miniconda3", "anaconda3"]) conda(path.posix.join(home, d, "bin", "python"))
	}
	return out
}

/** Candidate interpreters in priority order, not yet checked. Bare names are looked up on PATH here, never by the OS. */
export async function studioPythonCandidates(
	deps: ToolsEnvDeps,
	input: StudioPythonInput,
	search: StudioPythonSearch,
): Promise<string[]> {
	const out: string[] = []
	// A bare name is looked up on PATH here and never handed to the OS; only absolute paths are ever started.
	const add = async (v: string | undefined) => {
		const t = v?.trim()
		if (!t) return
		if (!isBareName(t)) {
			if (path.posix.isAbsolute(t) || path.win32.isAbsolute(t)) out.push(t)
			else deps.log(`[python] ${t}: a relative interpreter path from settings is not used`)
			return
		}
		const found = await resolveNameOnPath(deps, t, input.pathEnv, input.pathExt, search)
		if (found) out.push(found)
	}
	await add(input.toolsPythonPath)
	await add(input.htmlPreviewInterpreter)
	await add(input.userDefaultInterpreter)
	for (const name of defaultPythonNames(deps.platform)) await add(name)
	for (const w of await wellKnownPythonLocations(deps, input.home, input.localAppData)) out.push(w.path)
	if (deps.platform !== "win32" && deps.platform !== "darwin") out.push("/usr/bin/python3")
	return out
}

/**
 * Interpreters the kernel picker may list from PATH and well-known locations: no process is started, nothing inside a
 * workspace folder (by path or real path) is returned, and each real path appears once (PATH first).
 */
export async function discoverNonWorkspacePythons(
	deps: PythonLookupDeps,
	input: { home: string; localAppData?: string; pathEnv?: string; pathExt?: string },
	search: StudioPythonSearch,
): Promise<Array<{ path: string; label: string }>> {
	const win = deps.platform === "win32"
	const out: Array<{ path: string; label: string }> = []
	const seen = new Set<string>()
	const offer = async (file: string, label: string) => {
		if (isStoreAliasStub(file) || !(await deps.pathExists(file))) return
		let real = file
		try {
			real = await search.realpath(file)
		} catch {
			// keep the lexical path
		}
		if (search.isWorkspaceBound(file) || search.isWorkspaceBound(real)) return
		const key = win ? real.toLowerCase() : real
		if (seen.has(key)) return
		seen.add(key)
		out.push({ path: file, label })
	}
	// The `py` launcher is not listed: a kernel needs an interpreter path, and python.exe on PATH or a known install covers it.
	for (const name of win ? ["python"] : ["python3", "python"]) {
		const found = await resolveNameOnPath(deps, name, input.pathEnv, input.pathExt, search)
		if (found) await offer(found, `PATH: ${(win ? path.win32 : path.posix).basename(found)}`)
	}
	for (const w of await wellKnownPythonLocations(deps, input.home, input.localAppData)) await offer(w.path, w.label)
	return out
}

/**
 * First candidate that is outside every workspace folder, runs under `-I`, and is Python >= 3.10. The reported path is
 * the interpreter's own `sys.executable`, always absolute. Duplicates (by real path) are tried once. Bare names are never started.
 */
export async function findStudioBasePython(
	deps: ToolsEnvDeps,
	candidates: readonly string[],
	search: StudioPythonSearch,
	signal?: AbortSignal,
): Promise<StudioPythonResult> {
	const result: StudioPythonResult = { tooOld: [], unusable: [], workspaceBound: [] }
	const seen = new Set<string>()
	const seenExe = new Set<string>()
	const real = async (p: string) => {
		try {
			return await search.realpath(p)
		} catch {
			return p
		}
	}
	for (const candidate of candidates) {
		if (!candidate) continue
		if (signal?.aborted) return result
		// Only absolute, already-vetted paths are started; a bare name is never handed to the OS.
		if (isBareName(candidate)) {
			deps.log(`[python] ${candidate}: not an absolute path, not started`)
			continue
		}
		if (isStoreAliasStub(candidate)) {
			deps.log(`[python] ${candidate}: Microsoft Store alias, skipped`)
			continue
		}
		// Fixed locations that are not there are not worth a process.
		if (!(await deps.pathExists(candidate))) continue
		const resolved = await real(candidate)
		if (search.isWorkspaceBound(candidate) || search.isWorkspaceBound(resolved)) {
			deps.log(`[python] ${candidate}: inside a workspace folder, ignored`)
			result.workspaceBound.push(candidate)
			continue
		}
		if (seen.has(resolved)) continue
		seen.add(resolved)
		const r = await deps.run(candidate, [...launcherArgs(candidate), "-I", "-c", PROBE_SNIPPET], {
			signal,
			timeoutMs: PROBE_TIMEOUT_MS,
		})
		const [version = "", exe = ""] =
			r.exitCode === 0
				? r.stdout
						.trim()
						.split(/\r?\n/)
						.map((l) => l.trim())
				: []
		if (!version) {
			deps.log(`[python] ${candidate}: not usable${r.spawnError ? ` (${r.spawnError})` : ""}`)
			result.unusable.push(candidate)
			continue
		}
		const executable = exe && (path.posix.isAbsolute(exe) || path.win32.isAbsolute(exe)) ? exe : candidate
		const executableReal = await real(executable)
		if (search.isWorkspaceBound(executable) || search.isWorkspaceBound(executableReal)) {
			deps.log(`[python] ${candidate}: resolves into a workspace folder (${executable}), ignored`)
			result.workspaceBound.push(executable)
			continue
		}
		if (seenExe.has(executableReal)) continue
		seenExe.add(executableReal)
		seen.add(executableReal)
		if (!pythonMeetsMinimum(version)) {
			deps.log(`[python] ${executable}: ${version} is older than 3.10, skipped`)
			result.tooOld.push({ path: executable, version })
			continue
		}
		result.found = { path: executable, version }
		return result
	}
	return result
}

/** Plain-words explanation for the learner when no interpreter qualified: what was found, and what to do. */
export function noPythonMessage(r: StudioPythonResult): string {
	const parts: string[] = []
	if (r.tooOld.length > 0) {
		parts.push(
			r.tooOld
				.slice(0, 4)
				.map((t) => `Found Python ${t.version} at ${t.path}, which is too old.`)
				.join(" "),
		)
	} else {
		parts.push("No Python 3.10 or newer was found to create the environment.")
	}
	if (r.workspaceBound.length > 0) {
		parts.push(
			`Ignored ${r.workspaceBound.length === 1 ? "an interpreter" : "interpreters"} inside the workspace (${r.workspaceBound.slice(0, 2).join(", ")}).`,
		)
	}
	parts.push("Install Python 3.10 or newer, or set aihydro.tools.pythonPath to one.")
	return parts.join(" ")
}

/** The user-level value of a setting from `inspect()`; workspace and folder values are never read. */
export function userScopeValue(
	inspected: { globalValue?: string; workspaceValue?: string; workspaceFolderValue?: string } | undefined,
): string | undefined {
	return inspected?.globalValue
}
