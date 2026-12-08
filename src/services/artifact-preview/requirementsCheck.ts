/**
 * Ask an interpreter which of a lesson's declared packages it can find (S2 of the Studio package check).
 *
 * Runs the bundled `requirements_check.py` the way the kernel is run: argv with no shell, the kernel's scrubbed
 * environment plus the profile's own, the profile's working directory, a 20 s timeout and a process-tree kill. The
 * script reads package metadata and `sys.path`; it imports nothing, uses no network and writes nothing. The result is
 * cached for a few seconds per (interpreter, its modification time, names) so opening a lesson and switching tabs do
 * not start a Python process each time. Host-neutral: no `vscode` import.
 */
import { spawn } from "node:child_process"
import * as fs from "node:fs"
import { killProcessTree } from "./killProcessTree"
import { isValidRequirementName, normalizeRequirementName } from "./lessonRequirements"
import { kernelChildEnv } from "./kernelSpawn"

export interface CheckTarget {
	interpreterPath: string
	cwd: string
	env?: Record<string, string>
}

export type CheckResult = { checked: true; missing: string[] } | { checked: false; reason: string }

export interface CheckProcessResult {
	exitCode: number | null
	stdout: string
	timedOut?: boolean
	spawnError?: string
}

export type CheckRunner = (
	scriptPath: string,
	target: CheckTarget,
	names: string[],
	timeoutMs: number,
) => Promise<CheckProcessResult>

export const CHECK_TIMEOUT_MS = 20_000
const CACHE_TTL_MS = 10_000
const MAX_STDOUT = 64 * 1024

/**
 * The argv, environment and working directory of the check: exactly the kernel's (no interpreter flags, `kernelChildEnv`,
 * the profile's cwd), so it sees what the kernel sees. The script is run by path, so sys.path[0] is the extension's own
 * folder, never the workspace.
 */
export function checkSpawnSpec(scriptPath: string, target: CheckTarget, names: string[]) {
	return {
		command: target.interpreterPath,
		args: [scriptPath, ...names],
		options: { cwd: target.cwd, env: kernelChildEnv(target.env) },
	}
}

/** The real runner. */
export const spawnCheck: CheckRunner = (scriptPath, target, names, timeoutMs) =>
	new Promise((resolve) => {
		let child: ReturnType<typeof spawn>
		try {
			const spec = checkSpawnSpec(scriptPath, target, names)
			child = spawn(spec.command, spec.args, {
				...spec.options,
				stdio: ["pipe", "pipe", "pipe"],
				detached: process.platform !== "win32",
				windowsHide: true,
			})
		} catch (error) {
			resolve({ exitCode: null, stdout: "", spawnError: error instanceof Error ? error.message : String(error) })
			return
		}
		let stdout = ""
		let timedOut = false
		let settled = false
		const finish = (result: CheckProcessResult) => {
			if (settled) return
			settled = true
			clearTimeout(timer)
			resolve(result)
		}
		const timer = setTimeout(() => {
			timedOut = true
			void killProcessTree(child as Parameters<typeof killProcessTree>[0], true)
		}, timeoutMs)
		child.stdin?.end()
		child.stdout?.on("data", (d: Buffer) => {
			if (stdout.length < MAX_STDOUT) stdout += d.toString("utf-8")
		})
		child.stderr?.on("data", () => {
			// Nothing to keep: a failing interpreter is reported through its exit code.
		})
		child.on("error", (error) => finish({ exitCode: null, stdout, timedOut, spawnError: error.message }))
		child.on("close", (code) => finish({ exitCode: timedOut ? null : code, stdout, timedOut }))
	})

/** The names the script reported missing, kept only if they are names we asked about. Null when the output is not ours. */
export function parseCheckOutput(stdout: string, asked: readonly string[]): string[] | null {
	const lines = stdout.trim().split(/\r?\n/)
	const last = lines[lines.length - 1] ?? ""
	try {
		const parsed: unknown = JSON.parse(last)
		if (typeof parsed !== "object" || parsed === null || !Array.isArray((parsed as { missing?: unknown }).missing))
			return null
		const askedSet = new Set(asked)
		const missing = (parsed as { missing: unknown[] }).missing
		return missing.filter((m): m is string => typeof m === "string" && askedSet.has(m))
	} catch {
		return null
	}
}

export class RequirementsChecker {
	private readonly cache = new Map<string, { at: number; missing: string[] }>()

	constructor(
		private readonly scriptPath: () => string,
		private readonly run: CheckRunner = spawnCheck,
		private readonly mtimeOf: (file: string) => number = defaultMtime,
		private readonly now: () => number = Date.now,
	) {}

	invalidate(interpreterPath?: string): void {
		if (!interpreterPath) {
			this.cache.clear()
			return
		}
		for (const key of [...this.cache.keys()]) {
			if (key.startsWith(`${interpreterPath}\0`)) this.cache.delete(key)
		}
	}

	async check(target: CheckTarget, names: readonly string[], opts: { refresh?: boolean } = {}): Promise<CheckResult> {
		const asked = [...new Set(names.filter(isValidRequirementName).map(normalizeRequirementName))]
		if (asked.length === 0) return { checked: true, missing: [] }
		const key = `${target.interpreterPath}\0${this.mtimeOf(target.interpreterPath)}\0${[...asked].sort().join(",")}`
		const hit = this.cache.get(key)
		if (!opts.refresh && hit && this.now() - hit.at < CACHE_TTL_MS) return { checked: true, missing: hit.missing }
		const result = await this.run(this.scriptPath(), target, asked, CHECK_TIMEOUT_MS)
		if (result.timedOut) return { checked: false, reason: "The check took too long." }
		if (result.spawnError || result.exitCode !== 0) return { checked: false, reason: "The selected Python did not run." }
		const missing = parseCheckOutput(result.stdout, asked)
		if (!missing) return { checked: false, reason: "The check gave no usable answer." }
		this.cache.set(key, { at: this.now(), missing })
		return { checked: true, missing }
	}
}

function defaultMtime(file: string): number {
	try {
		return fs.statSync(file).mtimeMs
	} catch {
		return 0
	}
}
