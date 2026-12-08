/**
 * The AI-Hydro Studio environment: one private virtual environment, `<aihydro_home>/venvs/studio`, that Studio may
 * create and install lesson packages into after the learner confirms. It is never the workspace's `.aihydro/venv`
 * (a cloned repository can plant that), never the managed tools environment, and never conda or the system Python.
 *
 * Everything that touches the machine goes through `ToolsEnvDeps`, so the tests use the same fake as the tools
 * environment and no test runs pip or creates a real environment. Host-neutral: no `vscode` import.
 */
import * as path from "node:path"
import { venvPythonPath } from "@shared/aihydro/toolsEnv"
import {
	createVirtualEnv,
	DEBIAN_VENV_HINT,
	findBasePython,
	INSTALL_LOCK_NAME,
	OFFLINE_PATTERN,
	type RunResult,
	tail,
	type ToolsEnvDeps,
	verifyIsVenv,
} from "@/core/mcp/toolsEnv/managedVenv"
import { aihydroHome } from "@/shared/aihydro/aihydroHome"
import { findStudioBasePython, noPythonMessage, type StudioPythonSearch } from "./studioBasePython"
import { isInstallable, isValidRequirementName, normalizeRequirementName } from "./lessonRequirements"

export const STUDIO_ENV_LABEL = "AI-Hydro Studio environment"

export function studioEnvDir(home: string = aihydroHome()): string {
	return path.join(home, "venvs", "studio")
}

export function studioEnvPython(venvDir: string, platform: NodeJS.Platform = process.platform): string {
	return venvPythonPath(venvDir, platform)
}

export type StudioEnvErrorCode = "NO_PYTHON" | "VENV_FAILED" | "NOT_A_VENV" | "VENV_BROKEN" | "CANCELLED"

export type EnsureStudioEnvResult =
	| { ok: true; python: string; created: boolean }
	| { ok: false; code: StudioEnvErrorCode; message: string }

/**
 * Make sure the Studio environment exists and is a real virtual environment. Never `--clear`s anything, never touches
 * a directory that is not a virtual environment. The caller holds the install lock.
 */
export async function ensureStudioEnv(
	deps: ToolsEnvDeps,
	opts: {
		venvDir: string
		pythonCandidates: string[]
		/** A base interpreter already found (and shown to the learner); skips the search. */
		basePython?: { path: string; version: string }
		/** When given, the base interpreter is searched with the Studio rules (outside the workspace, absolute path). */
		pythonSearch?: StudioPythonSearch
		signal?: AbortSignal
		onStep?: (step: string) => void
	},
): Promise<EnsureStudioEnvResult> {
	const { venvDir } = opts
	const python = studioEnvPython(venvDir, deps.platform)
	const sep = deps.platform === "win32" ? "\\" : "/"
	const base = venvDir.replace(/[\\/]+$/, "")
	if (await deps.pathExists(python)) {
		if (await verifyIsVenv(deps, venvDir, opts.signal)) {
			return { ok: true, python, created: false }
		}
		if (opts.signal?.aborted) return { ok: false, code: "CANCELLED", message: "Install cancelled." }
		return {
			ok: false,
			code: "NOT_A_VENV",
			message: `${venvDir} is not a Python virtual environment, so AI-Hydro will not install into it. Move or delete that folder.`,
		}
	}
	if (await deps.pathExists(venvDir)) {
		const hasCfg = await deps.pathExists(`${base}${sep}pyvenv.cfg`)
		const entries = (await deps.listDir(venvDir)).filter((e) => e !== INSTALL_LOCK_NAME)
		if (hasCfg) {
			return {
				ok: false,
				code: "VENV_BROKEN",
				message: `The AI-Hydro Studio environment in ${venvDir} has lost its interpreter. Delete that folder and try again.`,
			}
		}
		if (entries.length > 0) {
			return {
				ok: false,
				code: "NOT_A_VENV",
				message: `${venvDir} exists and is not a Python virtual environment, so AI-Hydro will not overwrite it. Move or delete that folder.`,
			}
		}
	}
	opts.onStep?.("Looking for Python 3.10 or newer")
	let found = opts.basePython
	let noPython = "No Python 3.10 or newer was found to create the environment. Install Python, or set aihydro.tools.pythonPath."
	if (!found && opts.pythonSearch) {
		const searched = await findStudioBasePython(deps, opts.pythonCandidates, opts.pythonSearch, opts.signal)
		found = searched.found
		noPython = noPythonMessage(searched)
	} else if (!found) {
		found = await findBasePython(deps, opts.pythonCandidates, opts.signal)
	}
	if (opts.signal?.aborted) return { ok: false, code: "CANCELLED", message: "Install cancelled." }
	if (!found) {
		return { ok: false, code: "NO_PYTHON", message: noPython }
	}
	opts.onStep?.("Creating the AI-Hydro Studio environment")
	const created = await createVirtualEnv(deps, found.path, venvDir, { signal: opts.signal, killTree: true })
	if (opts.signal?.aborted || created.aborted) return { ok: false, code: "CANCELLED", message: "Install cancelled." }
	if (created.exitCode !== 0) {
		const debian = DEBIAN_VENV_HINT.test(created.stderr) ? " On Debian or Ubuntu, install the python3-venv package." : ""
		return {
			ok: false,
			code: "VENV_FAILED",
			message: `Could not create the environment: ${tail(created.stderr, 3) || created.spawnError || "unknown error"}.${debian}`,
		}
	}
	if (!(await verifyIsVenv(deps, venvDir, opts.signal))) {
		return { ok: false, code: "NOT_A_VENV", message: `${venvDir} was created but is not a virtual environment.` }
	}
	return { ok: true, python, created: true }
}

/** The names that may be installed: valid, allowlisted, normalised, unique, in order. Anything else is dropped. */
export function installableNames(names: readonly string[]): string[] {
	const out: string[] = []
	for (const name of names) {
		if (!isValidRequirementName(name) || !isInstallable(name)) continue
		const normalized = normalizeRequirementName(name)
		if (!out.includes(normalized)) out.push(normalized)
	}
	return out
}

/** The pip arguments after the interpreter: isolated, wheels only, names after `--` so none can be read as an option. */
export function pipInstallArgs(names: readonly string[]): string[] {
	return [
		"-I",
		"-m",
		"pip",
		"install",
		"--disable-pip-version-check",
		"--no-input",
		"--only-binary=:all:",
		"--",
		...installableNames(names),
	]
}

/** The command as the confirmation dialog shows it (display only; the process is started from argv). */
export function describePipCommand(python: string, names: readonly string[]): string {
	return [`"${python}"`, ...pipInstallArgs(names)].join(" ")
}

export type PipOutcome = "ok" | "cancelled" | "offline" | "failed"

/** Run pip in the verified Studio environment. The only pip invocation Studio makes. */
export async function runStudioPip(
	deps: ToolsEnvDeps,
	opts: { venvDir: string; names: readonly string[]; signal?: AbortSignal; env?: NodeJS.ProcessEnv; timeoutMs?: number },
): Promise<{ outcome: PipOutcome; message: string; result?: RunResult }> {
	const names = installableNames(opts.names)
	if (names.length === 0) return { outcome: "failed", message: "There is nothing to install." }
	const python = studioEnvPython(opts.venvDir, deps.platform)
	// Never pip into anything that is not a real virtual environment.
	if (!(await verifyIsVenv(deps, opts.venvDir, opts.signal))) {
		if (opts.signal?.aborted) return { outcome: "cancelled", message: "Install cancelled." }
		return { outcome: "failed", message: `${opts.venvDir} is not a Python virtual environment, so nothing was installed.` }
	}
	const args = pipInstallArgs(names)
	deps.log(`$ ${describePipCommand(python, names)}`)
	const result = await deps.run(python, args, {
		signal: opts.signal,
		timeoutMs: opts.timeoutMs ?? 600_000,
		cwd: opts.venvDir,
		env: opts.env,
		killTree: true,
		onLine: (l) => deps.log(l),
	})
	if (opts.signal?.aborted || result.aborted) return { outcome: "cancelled", message: "Install cancelled.", result }
	if (result.exitCode === 0) return { outcome: "ok", message: "", result }
	if (result.timedOut) return { outcome: "failed", message: "The install took too long and was stopped.", result }
	if (OFFLINE_PATTERN.test(result.stderr) || OFFLINE_PATTERN.test(result.stdout)) {
		return { outcome: "offline", message: "", result }
	}
	return { outcome: "failed", message: tail(result.stderr, 4) || result.spawnError || "pip failed.", result }
}
