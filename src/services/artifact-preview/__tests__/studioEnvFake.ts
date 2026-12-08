/** A faked process/fs layer for the Studio environment tests: no real venv, pip or interpreter is ever run. */
import type { RunOptions, RunResult, ToolsEnvDeps } from "@/core/mcp/toolsEnv/managedVenv"

export const STUDIO_DIR = "/home/u/.aihydro/venvs/studio"
export const STUDIO_PY = `${STUDIO_DIR}/bin/python`

export interface FakeStudioMachine {
	deps: ToolsEnvDeps
	calls: Array<{ command: string; args: string[]; options?: RunOptions }>
	files: Set<string>
	locks: { held: boolean; taken: number; released: number }
	pip: { result: RunResult; onRun?: (options?: RunOptions) => Promise<RunResult | undefined> }
	/** The `pip install --dry-run` answer, by the names asked (default: everything resolves). */
	dryRun: { resolve: (names: string[]) => RunResult }
	/** Real installs only (no dry runs). */
	pipCalls(): Array<{ command: string; args: string[]; options?: RunOptions }>
	dryRunCalls(): Array<{ command: string; args: string[]; options?: RunOptions }>
	logs: string[]
}

export function createFakeStudioMachine(): FakeStudioMachine {
	const m: FakeStudioMachine = {
		calls: [],
		files: new Set(),
		locks: { held: false, taken: 0, released: 0 },
		pip: { result: { exitCode: 0, stdout: "", stderr: "" } },
		logs: [],
		dryRun: { resolve: () => ({ exitCode: 0, stdout: "", stderr: "" }) },
		pipCalls: () => m.calls.filter((c) => c.args.includes("pip") && !c.args.includes("--dry-run")),
		dryRunCalls: () => m.calls.filter((c) => c.args.includes("--dry-run")),
		deps: undefined as unknown as ToolsEnvDeps,
	}
	m.deps = {
		platform: "linux",
		pathExists: async (p) => m.files.has(p),
		listDir: async (p) => [...m.files].filter((f) => f.startsWith(`${p}/`)).map((f) => f.slice(p.length + 1).split("/")[0]),
		log: (line) => m.logs.push(line),
		lock: async () => {
			if (m.locks.held) return { ok: false, pid: 4242 }
			m.locks.taken++
			return {
				ok: true,
				release: async () => {
					m.locks.released++
				},
			}
		},
		handshake: async () => ({ ok: false }),
		run: async (command, args, options): Promise<RunResult> => {
			m.calls.push({ command, args, options })
			if (options?.signal?.aborted) return { exitCode: null, stdout: "", stderr: "", aborted: true }
			if (args.includes("--dry-run")) {
				if (command !== STUDIO_PY && command !== "python3")
					return { exitCode: null, stdout: "", stderr: "", spawnError: "spawn ENOENT" }
				return m.dryRun.resolve(args.slice(args.indexOf("--") + 1))
			}
			if (args.includes("venv")) {
				const dir = args[args.length - 1]
				m.files.add(dir)
				m.files.add(`${dir}/pyvenv.cfg`)
				m.files.add(`${dir}/bin/python`)
				return { exitCode: 0, stdout: "", stderr: "" }
			}
			if (command.endsWith("/bin/python")) {
				if (args.join(" ").includes("base_prefix")) return { exitCode: 0, stdout: "True\n", stderr: "" }
				if (args.includes("pip")) {
					const hook = await m.pip.onRun?.(options)
					return hook ?? m.pip.result
				}
			}
			if (command === "python3") return { exitCode: 0, stdout: "3.12.1\n", stderr: "" }
			return { exitCode: null, stdout: "", stderr: "", spawnError: "spawn ENOENT" }
		},
	}
	return m
}
