import { type ChildProcessWithoutNullStreams, spawn } from "node:child_process"

/**
 * Kill a kernel and anything it spawned (subprocess.Popen children, multiprocessing workers).
 * The returned promise settles once the kill has been carried out (on Windows: when `taskkill`
 * has finished walking the tree), so a caller that must release the kernel's working directory
 * can wait on an explicit signal instead of sleeping.
 */
export function killProcessTree(child: ChildProcessWithoutNullStreams, hard: boolean): Promise<void> {
	const pid = child.pid
	try {
		if (pid !== undefined && process.platform === "win32") {
			// /T walks the tree, /F because a hung kernel will not honour a polite request.
			return new Promise<void>((resolve) => {
				const killer = spawn("taskkill", ["/T", "/F", "/PID", String(pid)], { stdio: "ignore", windowsHide: true })
				killer.on("error", () => {
					try {
						child.kill()
					} catch {
						// already gone
					}
					resolve()
				})
				killer.on("close", () => resolve())
			})
		}
		if (pid !== undefined) {
			// The kernel leads its own process group (spawned detached), so -pid reaches the whole tree.
			process.kill(-pid, hard ? "SIGKILL" : "SIGTERM")
			return Promise.resolve()
		}
	} catch {
		// fall through to the single-process kill
	}
	try {
		child.kill(hard ? "SIGKILL" : undefined)
	} catch {
		// already gone
	}
	return Promise.resolve()
}
