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

/** Candidate interpreters in priority order, not yet checked. Bare names are looked up on PATH by the OS. */
export async function studioPythonCandidates(deps: ToolsEnvDeps, input: StudioPythonInput): Promise<string[]> {
	const win = deps.platform === "win32"
	const p = win ? path.win32 : path.posix
	const { home } = input
	const out: string[] = []
	const add = (v: string | undefined) => {
		const t = v?.trim()
		if (t) out.push(t)
	}
	add(input.toolsPythonPath)
	add(input.htmlPreviewInterpreter)
	add(input.userDefaultInterpreter)
	out.push(...defaultPythonNames(deps.platform))
	if (win) {
		if (input.localAppData) {
			const programs = p.join(input.localAppData, "Programs", "Python")
			let entries: string[] = []
			try {
				entries = (await deps.listDir(programs)).filter((e) => /^Python3\d*$/i.test(e))
			} catch {
				// no per-user Python installs
			}
			entries.sort((a, b) => Number(b.slice(6)) - Number(a.slice(6)))
			for (const e of entries) out.push(p.join(programs, e, "python.exe"))
		}
		out.push(p.join(home, "miniconda3", "python.exe"), p.join(home, "anaconda3", "python.exe"))
	} else if (deps.platform === "darwin") {
		out.push(
			"/opt/homebrew/bin/python3",
			"/usr/local/bin/python3",
			p.join(home, "miniconda3", "bin", "python"),
			p.join(home, "anaconda3", "bin", "python"),
			p.join(home, "miniforge3", "bin", "python"),
			"/opt/miniconda3/bin/python",
			"/opt/anaconda3/bin/python",
		)
	} else {
		out.push(p.join(home, "miniconda3", "bin", "python"), p.join(home, "anaconda3", "bin", "python"), "/usr/bin/python3")
	}
	return out
}

/**
 * First candidate that is outside every workspace folder, runs under `-I`, and is Python >= 3.10. The reported path is
 * the interpreter's own `sys.executable`, always absolute. Duplicates (by real path) are tried once.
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
		const bare = isBareName(candidate)
		if (!bare) {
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
		} else {
			if (seen.has(candidate)) continue
			seen.add(candidate)
		}
		const r = await deps.run(candidate, [...launcherArgs(candidate), "-I", "-c", PROBE_SNIPPET], {
			signal,
			timeoutMs: 20_000,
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
		// A bare name (PATH) is only known by what the interpreter says it is.
		const executable = exe && (path.posix.isAbsolute(exe) || path.win32.isAbsolute(exe)) ? exe : bare ? "" : candidate
		if (!executable) {
			deps.log(`[python] ${candidate}: did not report its location, skipped`)
			result.unusable.push(candidate)
			continue
		}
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
