import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { expect } from "chai"
import { describe, it } from "mocha"
import { runProcess } from "../nodeDeps"

const PYTHON = process.env.AIHYDRO_TEST_PYTHON || process.env.AIHYDRO_E2E_PYTHON || "python3"

function alive(pid: number): boolean {
	try {
		process.kill(pid, 0)
		return true
	} catch {
		return false
	}
}

describe("runProcess killTree", function () {
	this.timeout(30_000)
	before(function () {
		if (process.platform === "win32") this.skip()
	})

	const script = (pidFile: string) =>
		`import subprocess, sys, time
child = subprocess.Popen([sys.executable, "-c", "import time; time.sleep(60)"])
open(${JSON.stringify(pidFile)}, "w").write(str(child.pid))
time.sleep(60)
`

	async function run(killTree: boolean): Promise<number> {
		const dir = fs.mkdtempSync(path.join(os.tmpdir(), "killtree-"))
		try {
			const pidFile = path.join(dir, "pid")
			const ctl = new AbortController()
			const done = runProcess(PYTHON, ["-c", script(pidFile)], { signal: ctl.signal, killTree })
			for (let i = 0; i < 100 && !fs.existsSync(pidFile); i++) await new Promise((r) => setTimeout(r, 50))
			const grandchild = Number(fs.readFileSync(pidFile, "utf8"))
			ctl.abort()
			const result = await done
			expect(result.aborted).to.equal(true)
			await new Promise((r) => setTimeout(r, 500))
			return grandchild
		} finally {
			fs.rmSync(dir, { recursive: true, force: true })
		}
	}

	it("kills the whole tree on abort when asked to", async () => {
		const grandchild = await run(true)
		expect(alive(grandchild)).to.equal(false)
	})
})
