import { expect } from "chai"
import { afterEach, beforeEach, describe, it } from "mocha"
import type { ArtifactRef } from "../ArtifactPreviewService"
import type { KernelProfile } from "../KernelProfile"
import {
	checkLessonRequirements,
	getEnvironmentFacts,
	type InstallEnv,
	type InstallUi,
	installLessonRequirements,
	clearFailedCellNames,
	noteCellImportFailure,
	resetPreflightStateForTests,
	setPreflightClockForTests,
	UNRESOLVABLE_TTL_MS,
} from "../lessonPreflight"
import { type CheckProcessResult, RequirementsChecker } from "../requirementsCheck"
import { createFakeStudioMachine, type FakeStudioMachine, STUDIO_DIR, STUDIO_PY } from "./studioEnvFake"

const manifest = (requires: unknown) =>
	`<html><script type="application/vnd.aihydro.module+json">${JSON.stringify({ id: "m", requires })}</script></html>`

const profile = (id: string, source: KernelProfile["source"], interpreterPath: string, label: string): KernelProfile => ({
	id,
	interpreterPath,
	label,
	source,
	cwd: "/ws",
})
const VSCODE = profile("p-vscode", "vscode", "/usr/bin/python3", "Python 3.12 (VS Code)")
const WORKSPACE = profile("p-ws", "workspace_venv", "/ws/.venv/bin/python", "Workspace .venv")
const STUDIO = profile("p-studio", "aihydro_studio", STUDIO_PY, "AI-Hydro Studio environment")

interface Harness {
	env: InstallEnv
	machine: FakeStudioMachine
	/** Packages each interpreter has. */
	installed: Map<string, Set<string>>
	checkedInterpreters: string[]
	state: {
		html: string
		canExecute: boolean
		trusted: boolean
		never: boolean
		enabled: boolean
		gate: "covered" | "no-consent"
		approved: boolean
		selected: KernelProfile
		trustSource: string
	}
	active: string[]
	restarts: string[]
	kernelRuns: number
	envs: KernelProfile[]
}

function harness(opts: { html?: string; envs?: KernelProfile[]; installed?: Record<string, string[]> } = {}): Harness {
	const machine = createFakeStudioMachine()
	const installed = new Map(
		Object.entries(opts.installed ?? { [VSCODE.interpreterPath]: ["json"] }).map(([k, v]) => [k, new Set(v)]),
	)
	const checkedInterpreters: string[] = []
	const h: Harness = {
		machine,
		installed,
		checkedInterpreters,
		active: [],
		restarts: [],
		kernelRuns: 0,
		envs: opts.envs ?? [VSCODE],
		state: {
			html: opts.html ?? manifest({ python: ["numpy", "matplotlib"] }),
			canExecute: true,
			trusted: true,
			never: false,
			enabled: true,
			gate: "covered",
			approved: true,
			selected: VSCODE,
			trustSource: "learning-pack",
		},
		env: undefined as unknown as InstallEnv,
	}
	const run = async (_s: string, target: { interpreterPath: string }, names: string[]): Promise<CheckProcessResult> => {
		checkedInterpreters.push(target.interpreterPath)
		const have = installed.get(target.interpreterPath) ?? new Set()
		return { exitCode: 0, stdout: `${JSON.stringify({ missing: names.filter((n) => !have.has(n)) })}\n` }
	}
	let executionCount = 0
	const checker = new RequirementsChecker(
		() => "script",
		run,
		() => 1,
		() => 0,
	)
	h.env = {
		preview: {
			get: (id) =>
				id === "a1"
					? ({ id, html: h.state.html, trustSource: h.state.trustSource, fsPath: "/x.html" } as unknown as ArtifactRef)
					: undefined,
			canExecute: () => h.state.canExecute,
		},
		kernel: {
			resolveProfile: async () => h.state.selected,
			listEnvironments: async () => ({ environments: h.envs, activeProfileId: h.state.selected.id }),
			setActiveProfile: (id) => {
				h.active.push(id)
				h.state.selected = h.envs.find((e) => e.id === id) ?? h.state.selected
			},
			getInfo: () => (executionCount >= 0 && h.kernelRuns > 0 ? { executionCount } : null),
			restartKernel: (_id, profileId) => h.restarts.push(profileId ?? ""),
		},
		checker,
		moduleIdOf: (id) => `mod-${id}`,
		marketplaceGate: async () => h.state.gate,
		preflightEnabled: () => h.state.enabled,
		workspaceTrusted: () => h.state.trusted,
		pythonExecutionNever: () => h.state.never,
		pythonPreapproved: (covered) => h.state.approved || (covered && h.state.gate === "covered"),
		toolsDeps: machine.deps,
		studioDir: STUDIO_DIR,
		pythonCandidates: async () => ["/usr/bin/python3"],
		pythonSearch: { isWorkspaceBound: () => false, realpath: async (p) => p },
		pipEnv: () => ({ SCRUBBED: "1" }),
		displayPath: (p) => p.replace("/home/u", "~"),
		platform: "linux",
	}
	Object.defineProperty(h, "setExecutionCount", { value: (n: number) => (executionCount = n) })
	return h
}

function ui(
	answer: boolean,
	log: string[] = [],
): InstallUi & { confirms: Array<{ message: string; detail: string }>; aborts: AbortController[] } {
	const confirms: Array<{ message: string; detail: string }> = []
	const aborts: AbortController[] = []
	return {
		confirms,
		aborts,
		confirm: async (message, detail) => {
			confirms.push({ message, detail })
			log.push("confirm")
			return answer
		},
		withProgress: async (_title, task) => {
			const ctl = new AbortController()
			aborts.push(ctl)
			log.push("progress")
			return task(ctl.signal, () => {})
		},
	}
}

describe("lesson preflight (S3, S5, S6)", () => {
	beforeEach(() => resetPreflightStateForTests())
	afterEach(() => resetPreflightStateForTests())

	describe("check: who may ask (A2, A4)", () => {
		const refused: Array<[string, (h: Harness) => void]> = [
			["a document that may not execute (static, unsigned, tampered, not allowed)", (h) => (h.state.canExecute = false)],
			[
				"a marketplace lesson without covering consent",
				(h) => ((h.state.trustSource = "marketplace"), (h.state.gate = "no-consent")),
			],
			["an untrusted workspace", (h) => (h.state.trusted = false)],
			["pythonExecution set to never", (h) => (h.state.never = true)],
			["the preflight setting turned off", (h) => (h.state.enabled = false)],
			["a lesson that declares nothing", (h) => (h.state.html = "<html></html>")],
		]
		for (const [name, apply] of refused) {
			it(`runs nothing for ${name}`, async () => {
				const h = harness()
				apply(h)
				const r = await checkLessonRequirements(h.env, "a1")
				expect(r.state).to.be.oneOf(["not_applicable", "unchecked"])
				expect(r.missingRequired).to.deep.equal([])
				expect(h.checkedInterpreters).to.have.length(0)
			})
		}
		it("runs nothing, for the check, alternatives or install, until Python has been allowed (a persisted workspace selection after a restart)", async () => {
			const h = harness({ envs: [VSCODE, WORKSPACE], installed: { [WORKSPACE.interpreterPath]: [] } })
			h.state.selected = WORKSPACE
			h.state.approved = false
			const r = await checkLessonRequirements(h.env, "a1")
			expect(r.state).to.equal("unchecked")
			expect(r.message).to.equal("Run a cell once to allow Python, then the lesson's packages are checked.")
			expect(h.checkedInterpreters).to.have.length(0)
			const u = ui(true)
			expect((await installLessonRequirements(h.env, u, "a1")).status).to.equal("denied")
			expect(u.confirms).to.have.length(0)
			expect(h.checkedInterpreters).to.have.length(0)
			expect(h.machine.calls).to.have.length(0)
			// Once approved, the same selection is checked.
			h.state.approved = true
			expect((await checkLessonRequirements(h.env, "a1")).state).to.equal("missing")
		})
		it("a marketplace lesson with consent on record counts as approved", async () => {
			const h = harness()
			h.state.trustSource = "marketplace"
			h.state.approved = false
			expect((await checkLessonRequirements(h.env, "a1")).state).to.equal("missing")
		})
		it("runs nothing for an unknown artifact", async () => {
			const h = harness()
			expect((await checkLessonRequirements(h.env, "nope")).state).to.equal("not_applicable")
			expect(h.checkedInterpreters).to.have.length(0)
		})
		it("a covered marketplace lesson is checked", async () => {
			const h = harness()
			h.state.trustSource = "marketplace"
			expect((await checkLessonRequirements(h.env, "a1")).state).to.equal("missing")
		})
	})

	describe("check: what it finds", () => {
		it("looks only in the host's selected interpreter and reports what is missing, with the label", async () => {
			const h = harness({ html: manifest({ python: ["numpy"], optional_python: ["dataretrieval"] }) })
			const r = await checkLessonRequirements(h.env, "a1")
			expect(r.state).to.equal("missing")
			expect(r.missingRequired).to.deep.equal(["numpy"])
			expect(r.missingOptional).to.deep.equal(["dataretrieval"])
			expect(r.interpreterLabel).to.equal("Python 3.12 (VS Code)")
			expect(r.installable).to.deep.equal(["numpy"]) // optional is offered only after a failure that names it
			expect(h.checkedInterpreters).to.deep.equal([VSCODE.interpreterPath])
		})

		it("is ok when everything is there, and does not probe alternatives", async () => {
			const h = harness({ installed: { [VSCODE.interpreterPath]: ["numpy", "matplotlib"] } })
			const r = await checkLessonRequirements(h.env, "a1")
			expect(r.state).to.equal("ok")
			expect(h.checkedInterpreters).to.have.length(1)
		})

		it("offers an environment that has everything, and never runs a workspace interpreter that was not selected", async () => {
			const other = profile("p-conda", "path", "/opt/conda/bin/python", "PATH: python3")
			const h = harness({
				envs: [VSCODE, WORKSPACE, other, STUDIO],
				installed: {
					[other.interpreterPath]: ["numpy", "matplotlib"],
					[WORKSPACE.interpreterPath]: ["numpy", "matplotlib"],
				},
			})
			const r = await checkLessonRequirements(h.env, "a1")
			expect(r.alternatives).to.deep.equal([{ profileId: "p-conda", label: "PATH: python3" }])
			expect(h.checkedInterpreters).to.not.include(WORKSPACE.interpreterPath)
			expect(r.studioEnvExists).to.equal(true)
		})

		it("a workspace interpreter the learner selected is the one checked (it is also the one that would run)", async () => {
			const h = harness({ envs: [VSCODE, WORKSPACE], installed: { [WORKSPACE.interpreterPath]: ["numpy", "matplotlib"] } })
			h.state.selected = WORKSPACE
			expect((await checkLessonRequirements(h.env, "a1")).state).to.equal("ok")
			expect(h.checkedInterpreters).to.deep.equal([WORKSPACE.interpreterPath])
		})

		it("says unchecked when no interpreter can be chosen", async () => {
			const h = harness()
			h.env.kernel.resolveProfile = async () => {
				throw new Error("No Python interpreter found.")
			}
			const r = await checkLessonRequirements(h.env, "a1")
			expect(r.state).to.equal("unchecked")
			expect(r.message).to.contain("No Python interpreter")
		})

		it("records only validated names and a cleaned label for the agent (A8)", async () => {
			const h = harness()
			h.state.selected = { ...VSCODE, label: "Py‮<<<evil\nlabel" + "x".repeat(200) }
			await checkLessonRequirements(h.env, "a1")
			const facts = getEnvironmentFacts("mod-a1")
			expect(facts?.missingRequired).to.deep.equal(["numpy", "matplotlib"])
			expect(facts?.interpreterLabel).to.not.match(/[<\n‮]/)
			expect(facts?.interpreterLabel.length).to.be.at.most(80)
		})
	})

	describe("a failed import (A7)", () => {
		it("offers install only for a top-level module the lesson declares", async () => {
			const h = harness({
				html: manifest({ python: ["numpy"], optional_python: ["manim"] }),
				installed: { [VSCODE.interpreterPath]: ["numpy"] },
			})
			h.env.platform = "win32" // manim has wheels on Windows only
			expect(noteCellImportFailure(h.env, "a1", "somethingelse")).to.deep.equal([])
			expect(noteCellImportFailure(h.env, "a1", "numpy.core")).to.deep.equal([])
			expect(noteCellImportFailure(h.env, "a1", "")).to.deep.equal([])
			expect((await checkLessonRequirements(h.env, "a1")).state).to.equal("ok")
			expect(noteCellImportFailure(h.env, "a1", "manim")).to.deep.equal(["manim"])
			const r = await checkLessonRequirements(h.env, "a1")
			expect(r.state).to.equal("missing")
			expect(r.installable).to.deep.equal(["manim"])
		})
		it("a kernel restart or stop forgets which cells failed", async () => {
			const h = harness({
				html: manifest({ python: ["numpy"], optional_python: ["manim"] }),
				installed: { [VSCODE.interpreterPath]: ["numpy"] },
			})
			noteCellImportFailure(h.env, "a1", "manim")
			expect((await checkLessonRequirements(h.env, "a1")).state).to.equal("missing")
			clearFailedCellNames("a1")
			expect((await checkLessonRequirements(h.env, "a1")).state).to.equal("ok")
		})
		it("a declared name that is not on the allowlist is never installable", async () => {
			const h = harness({ html: manifest({ python: ["somepkg"] }) })
			const r = await checkLessonRequirements(h.env, "a1")
			expect(r.missingRequired).to.deep.equal(["somepkg"])
			expect(r.installable).to.deep.equal([])
		})
	})

	describe("install (A5, A6)", () => {
		it("shows the exact command in a modal and installs nothing after Cancel", async () => {
			const h = harness()
			const u = ui(false)
			const r = await installLessonRequirements(h.env, u, "a1")
			expect(r.status).to.equal("cancelled")
			expect(u.confirms[0].message).to.equal(
				"Install numpy and matplotlib into the AI-Hydro Studio environment? They download from PyPI into ~/.aihydro/venvs/studio. Your other Python environments are not changed. The environment is created first with /usr/bin/python3 (Python 3.12.1).",
			)
			expect(u.confirms[0].detail).to.equal(
				`"/usr/bin/python3" -I -m venv "${STUDIO_DIR}"\n"${STUDIO_PY}" -I -m pip install --disable-pip-version-check --no-input --only-binary=:all: -- numpy matplotlib`,
			)
			expect(h.machine.pipCalls()).to.have.length(0)
			expect(h.machine.calls.some((c) => c.args.includes("venv"))).to.equal(false)
			expect(h.machine.locks.taken).to.equal(0)
			expect(h.active).to.deep.equal([])
		})

		it("after Install: creates the environment, runs pip only there, selects it, and the banner clears", async () => {
			const h = harness({ envs: [VSCODE] })
			// pip "installs" into the studio interpreter; the studio profile then appears in discovery.
			h.machine.pip.onRun = async () => {
				h.installed.set(STUDIO_PY, new Set(["numpy", "matplotlib"]))
				h.envs = [VSCODE, STUDIO]
				return undefined
			}
			const u = ui(true)
			const r = await installLessonRequirements(h.env, u, "a1")
			expect(r.status).to.equal("ok")
			expect(r.installed).to.deep.equal(["numpy", "matplotlib"])
			expect(h.machine.locks.taken).to.equal(1)
			expect(h.machine.locks.released).to.equal(1)
			const pip = h.machine.pipCalls()
			expect(pip).to.have.length(1)
			expect(pip[0].command).to.equal(STUDIO_PY)
			expect(pip[0].options?.cwd).to.equal(STUDIO_DIR)
			expect(pip[0].options?.env).to.deep.equal({ SCRUBBED: "1" })
			expect(h.active).to.deep.equal(["p-studio"])
			expect((await checkLessonRequirements(h.env, "a1")).state).to.equal("ok")
		})

		it("never touches the workspace or tools environment, whatever is selected", async () => {
			const h = harness({ envs: [VSCODE, WORKSPACE] })
			h.state.selected = WORKSPACE
			h.machine.pip.onRun = async () => undefined
			await installLessonRequirements(h.env, ui(true), "a1")
			for (const call of h.machine.calls) {
				expect(call.command).to.not.include("/ws/")
				expect(call.command).to.not.include("tools-2.8")
			}
			for (const p of h.machine.pipCalls()) expect(p.command).to.equal(STUDIO_PY)
		})

		it("cancelling the progress notification aborts pip and selects nothing", async () => {
			const h = harness()
			const u = ui(true)
			h.machine.pip.onRun = async () => {
				u.aborts[u.aborts.length - 1].abort()
				return { exitCode: null, stdout: "", stderr: "", aborted: true }
			}
			const r = await installLessonRequirements(h.env, u, "a1")
			expect(r.status).to.equal("cancelled")
			expect(h.active).to.deep.equal([])
			expect(h.machine.locks.released).to.equal(1)
		})

		it("maps offline and failure to plain messages", async () => {
			const h = harness()
			h.machine.pip.result = { exitCode: 1, stdout: "", stderr: "Temporary failure in name resolution" }
			const off = await installLessonRequirements(h.env, ui(true), "a1")
			expect(off.status).to.equal("offline")
			expect(off.message).to.equal(
				"Couldn't reach PyPI. Check your connection, or switch to an environment that already has numpy and matplotlib.",
			)
			h.machine.pip.result = { exitCode: 1, stdout: "", stderr: "ERROR: boom" }
			expect((await installLessonRequirements(h.env, ui(true), "a1")).status).to.equal("failed")
		})

		it("does nothing for a document that may not execute, and for a lesson with nothing installable", async () => {
			const h = harness()
			h.state.canExecute = false
			const u = ui(true)
			expect((await installLessonRequirements(h.env, u, "a1")).status).to.equal("denied")
			expect(u.confirms).to.have.length(0)
			const h2 = harness({ html: manifest({ python: ["somepkg"] }) })
			const u2 = ui(true)
			expect((await installLessonRequirements(h2.env, u2, "a1")).status).to.equal("nothing_to_install")
			expect(u2.confirms).to.have.length(0)
			const h3 = harness({ installed: { [VSCODE.interpreterPath]: ["numpy", "matplotlib"] } })
			expect((await installLessonRequirements(h3.env, ui(true), "a1")).status).to.equal("nothing_to_install")
		})

		it("two concurrent installs show one modal; only the owner releases the slot", async () => {
			const h = harness()
			let answer!: (v: boolean) => void
			const u = ui(true)
			u.confirm = (message, detail) => {
				u.confirms.push({ message, detail })
				return new Promise<boolean>((res) => (answer = res))
			}
			const first = installLessonRequirements(h.env, u, "a1")
			const second = await installLessonRequirements(h.env, u, "a1")
			expect(second.status).to.equal("busy")
			await new Promise((r) => setTimeout(r, 20))
			expect(u.confirms).to.have.length(1)
			// The refused call did not release the slot: a third is still refused while the first waits.
			expect((await installLessonRequirements(h.env, u, "a1")).status).to.equal("busy")
			answer(false)
			expect((await first).status).to.equal("cancelled")
			// Now free again.
			const u2 = ui(false)
			expect((await installLessonRequirements(h.env, u2, "a1")).status).to.equal("cancelled")
			expect(u2.confirms).to.have.length(1)
		})

		it("says so when no Python can create the environment, before asking", async () => {
			const h = harness()
			h.env.pythonCandidates = async () => ["nothing"]
			const u = ui(true)
			const r = await installLessonRequirements(h.env, u, "a1")
			expect(r.status).to.equal("failed")
			expect(u.confirms).to.have.length(0)
		})

		it("the confirmation shows the absolute base interpreter, not a bare name", async () => {
			const h = harness()
			const u = ui(false)
			await installLessonRequirements(h.env, u, "a1")
			expect(u.confirms[0].message).to.contain("created first with /usr/bin/python3 (Python 3.12.1)")
			expect(u.confirms[0].detail).to.contain('"/usr/bin/python3" -I -m venv')
		})

		it("an existing environment is not described as being created", async () => {
			const h = harness()
			;[STUDIO_DIR, `${STUDIO_DIR}/pyvenv.cfg`, STUDIO_PY].forEach((f) => h.machine.files.add(f))
			const u = ui(false)
			await installLessonRequirements(h.env, u, "a1")
			expect(u.confirms[0].message).to.not.contain("created first")
			expect(u.confirms[0].detail).to.not.contain("-m venv")
		})

		it("a second install while one runs is refused; another window's lock is reported", async () => {
			const h = harness()
			h.machine.locks.held = true
			const r = await installLessonRequirements(h.env, ui(true), "a1")
			expect(r.status).to.equal("busy")
			expect(h.machine.pipCalls()).to.have.length(0)
			h.machine.locks.held = false
			let release!: () => void
			const gateP = new Promise<void>((res) => (release = res))
			h.machine.pip.onRun = async () => {
				await gateP
				return undefined
			}
			const first = installLessonRequirements(h.env, ui(true), "a1")
			await new Promise((r2) => setTimeout(r2, 20))
			expect((await installLessonRequirements(h.env, ui(true), "a1")).status).to.equal("busy")
			release()
			await first
		})

		it("does not switch when the Studio environment still lacks something the lesson needs", async () => {
			const h = harness({
				html: manifest({ python: ["numpy", "somepkg"] }),
				installed: { [VSCODE.interpreterPath]: ["somepkg"] },
			})
			h.machine.pip.onRun = async () => {
				h.installed.set(STUDIO_PY, new Set(["numpy"]))
				h.envs = [VSCODE, STUDIO]
				return undefined
			}
			const r = await installLessonRequirements(h.env, ui(true), "a1")
			expect(r.status).to.equal("ok")
			expect(r.message).to.contain("still lacks somepkg")
			expect(h.active).to.deep.equal([])
		})

		it("restarts a kernel that has run nothing; says to restart one that has results", async () => {
			for (const [count, expectRestart] of [
				[0, false],
				[3, true],
			] as const) {
				const h = harness()
				;(h as unknown as { setExecutionCount(n: number): void }).setExecutionCount(count)
				h.kernelRuns = 1
				h.machine.pip.onRun = async () => {
					h.installed.set(STUDIO_PY, new Set(["numpy", "matplotlib"]))
					h.envs = [VSCODE, STUDIO]
					return undefined
				}
				const r = await installLessonRequirements(h.env, ui(true), "a1")
				expect(r.restartNeeded).to.equal(expectRestart)
				expect(h.restarts).to.deep.equal(expectRestart ? [] : ["p-studio"])
				if (expectRestart) expect(r.message).to.contain("Restart the kernel to use the new packages")
			}
		})
	})

	describe("installable here (resolvability)", () => {
		const MANIM_LESSON = manifest({ python: ["numpy"], optional_python: ["manim"] })
		const NO_WHEELS: { exitCode: number; stdout: string; stderr: string } = {
			exitCode: 1,
			stdout: "",
			stderr: "ERROR: Could not find a version that satisfies the requirement pycairo>=1.13\nERROR: No matching distribution found for pycairo>=1.13",
		}

		it("does not offer Install for manim on macOS or Linux after a failed cell, and says why in plain words", async () => {
			for (const platform of ["darwin", "linux"] as const) {
				resetPreflightStateForTests()
				const h = harness({ html: MANIM_LESSON, installed: { [VSCODE.interpreterPath]: ["numpy"] } })
				h.env.platform = platform
				noteCellImportFailure(h.env, "a1", "manim")
				const r = await checkLessonRequirements(h.env, "a1")
				expect(r.state).to.equal("missing")
				expect(r.installable).to.deep.equal([])
				expect(r.installUnavailable).to.equal(
					"Manim needs system libraries that can't be installed automatically on this computer. Use an environment that already has it, or skip this cell: the lesson works without it.",
				)
				const u = ui(true)
				const i = await installLessonRequirements(h.env, u, "a1")
				expect(i.status).to.equal("unavailable")
				expect(i.message).to.equal(r.installUnavailable)
				expect(u.confirms).to.have.length(0)
				expect(h.machine.calls).to.have.length(0)
			}
		})

		it("runs a dry run before the modal, with the exact isolated argv and the install's environment", async () => {
			const h = harness()
			const log: string[] = []
			const u = ui(false, log)
			await installLessonRequirements(h.env, u, "a1")
			const dry = h.machine.dryRunCalls()
			expect(dry).to.have.length(1)
			expect(dry[0].command).to.equal("/usr/bin/python3") // the absolute base Python that would create the environment
			expect(dry[0].args).to.deep.equal([
				"-I",
				"-m",
				"pip",
				"install",
				"--dry-run",
				"--ignore-installed",
				"--quiet",
				"--disable-pip-version-check",
				"--no-input",
				"--only-binary=:all:",
				"--",
				"numpy",
				"matplotlib",
			])
			expect(dry[0].options?.env).to.deep.equal({ SCRUBBED: "1" })
			expect(dry[0].options?.cwd).to.not.include("/ws")
			expect(dry[0].options?.timeoutMs).to.be.a("number")
			expect(log).to.deep.equal(["progress", "confirm"])
		})

		it("uses the Studio environment's own pip for the dry run when it exists", async () => {
			const h = harness()
			;[STUDIO_DIR, `${STUDIO_DIR}/pyvenv.cfg`, STUDIO_PY].forEach((f) => h.machine.files.add(f))
			await installLessonRequirements(h.env, ui(false), "a1")
			expect(h.machine.dryRunCalls().map((c) => c.command)).to.deep.equal([STUDIO_PY])
		})

		it("a dry run that finds no wheels stops before the modal, and the next check no longer offers Install", async () => {
			const h = harness({ html: manifest({ python: ["xarray"] }) })
			h.machine.dryRun.resolve = () => NO_WHEELS
			const u = ui(true)
			const r = await installLessonRequirements(h.env, u, "a1")
			expect(r.status).to.equal("unavailable")
			expect(r.message).to.equal(
				"Xarray needs system libraries that can't be installed automatically on this computer. Use an environment that already has it.",
			)
			expect(u.confirms).to.have.length(0)
			expect(h.machine.pipCalls()).to.have.length(0)
			expect(h.machine.calls.some((c) => c.args.includes("venv"))).to.equal(false)
			expect(h.machine.locks.taken).to.equal(0)
			const after = await checkLessonRequirements(h.env, "a1")
			expect(after.installable).to.deep.equal([])
			expect(after.installUnavailable).to.equal(r.message)
		})

		it("forgets a no after a while, so a fixed pip index or proxy is tried again", async () => {
			let t = 1_000
			setPreflightClockForTests(() => t)
			const h = harness({ html: manifest({ python: ["xarray"] }) })
			h.machine.dryRun.resolve = () => NO_WHEELS
			expect((await installLessonRequirements(h.env, ui(true), "a1")).status).to.equal("unavailable")
			expect((await checkLessonRequirements(h.env, "a1")).installable).to.deep.equal([])
			t += UNRESOLVABLE_TTL_MS + 1
			const later = await checkLessonRequirements(h.env, "a1")
			expect(later.installable).to.deep.equal(["xarray"])
			expect(later.installUnavailable).to.equal("")
		})

		it("skips the dry run when the Studio path is not a verified virtual environment", async () => {
			const h = harness()
			;[STUDIO_DIR, STUDIO_PY].forEach((f) => h.machine.files.add(f)) // no pyvenv.cfg
			await installLessonRequirements(h.env, ui(false), "a1")
			expect(h.machine.dryRunCalls()).to.have.length(0)
		})

		it("with several names, finds which ones have no wheels and keeps offering the rest", async () => {
			const h = harness()
			h.machine.dryRun.resolve = (names) =>
				names.includes("matplotlib") ? NO_WHEELS : { exitCode: 0, stdout: "", stderr: "" }
			const r = await installLessonRequirements(h.env, ui(true), "a1")
			expect(r.status).to.equal("unavailable")
			expect(r.message).to.match(/^Matplotlib needs system libraries/)
			expect(h.machine.dryRunCalls().map((c) => c.args.slice(c.args.indexOf("--") + 1))).to.deep.equal([
				["numpy", "matplotlib"],
				["numpy"],
				["matplotlib"],
			])
			const after = await checkLessonRequirements(h.env, "a1")
			expect(after.installable).to.deep.equal(["numpy"])
		})

		it("an unclear dry run (offline, old pip, timeout, no pip) changes nothing: the modal is still shown", async () => {
			const unclear = [
				{
					exitCode: 1,
					stdout: "",
					stderr: "WARNING: Retrying ... NewConnectionError\nERROR: No matching distribution found for numpy",
				},
				{ exitCode: 2, stdout: "", stderr: "no such option: --dry-run" },
				{ exitCode: null, stdout: "", stderr: "", timedOut: true },
				{ exitCode: 1, stdout: "", stderr: "No module named pip" },
			]
			for (const result of unclear) {
				resetPreflightStateForTests()
				const h = harness()
				h.machine.dryRun.resolve = () => result
				const u = ui(false)
				expect((await installLessonRequirements(h.env, u, "a1")).status).to.equal("cancelled")
				expect(u.confirms).to.have.length(1)
				expect((await checkLessonRequirements(h.env, "a1")).installable).to.deep.equal(["numpy", "matplotlib"])
			}
		})

		it("a dependency conflict is a definite no even when a request was retried on the way", async () => {
			const h = harness({ html: manifest({ python: ["xarray"] }) })
			h.machine.dryRun.resolve = () => ({
				exitCode: 1,
				stdout: "",
				stderr: "WARNING: Retrying ... ReadTimeoutError\nERROR: ResolutionImpossible: for help visit https://pip.pypa.io/",
			})
			expect((await installLessonRequirements(h.env, ui(true), "a1")).status).to.equal("unavailable")
		})

		it("cancelling the dry run installs nothing and asks nothing", async () => {
			const h = harness()
			const u = ui(true)
			h.machine.dryRun.resolve = () => {
				u.aborts[0].abort()
				return { exitCode: null, stdout: "", stderr: "", aborted: true }
			}
			expect((await installLessonRequirements(h.env, u, "a1")).status).to.equal("cancelled")
			expect(u.confirms).to.have.length(0)
			expect(h.machine.pipCalls()).to.have.length(0)
		})

		it("an install that itself finds no wheels for one name says so and stops offering it", async () => {
			const h = harness({ html: manifest({ python: ["xarray"] }) })
			h.machine.pip.result = NO_WHEELS
			const r = await installLessonRequirements(h.env, ui(true), "a1")
			expect(r.status).to.equal("unavailable")
			expect(r.message).to.match(/^Xarray needs system libraries/)
			expect((await checkLessonRequirements(h.env, "a1")).installable).to.deep.equal([])
		})
	})

	describe("alternatives for a failed cell (optional package)", () => {
		const OTHER = profile("p-conda", "path", "/opt/conda/bin/python", "conda: base")
		const MANIM_LESSON = manifest({ python: ["numpy"], optional_python: ["manim"] })

		it("offers a non-workspace environment that has the failed optional package and everything required", async () => {
			const h = harness({
				html: MANIM_LESSON,
				envs: [VSCODE, WORKSPACE, OTHER],
				installed: {
					[VSCODE.interpreterPath]: ["numpy"],
					[WORKSPACE.interpreterPath]: ["numpy", "manim"],
					[OTHER.interpreterPath]: ["numpy", "manim"],
				},
			})
			h.env.platform = "darwin"
			// Before any failure, an optional package alone probes nothing else.
			expect((await checkLessonRequirements(h.env, "a1")).alternatives).to.deep.equal([])
			expect(h.checkedInterpreters).to.deep.equal([VSCODE.interpreterPath])
			noteCellImportFailure(h.env, "a1", "manim")
			const r = await checkLessonRequirements(h.env, "a1")
			expect(r.alternatives).to.deep.equal([{ profileId: "p-conda", label: "conda: base" }])
			expect(r.installable).to.deep.equal([])
			expect(h.checkedInterpreters).to.not.include(WORKSPACE.interpreterPath)
		})

		it("does not offer an environment that has the optional package but lacks a required one", async () => {
			const h = harness({
				html: MANIM_LESSON,
				envs: [VSCODE, OTHER],
				installed: { [VSCODE.interpreterPath]: ["numpy"], [OTHER.interpreterPath]: ["manim"] },
			})
			noteCellImportFailure(h.env, "a1", "manim")
			expect((await checkLessonRequirements(h.env, "a1")).alternatives).to.deep.equal([])
		})

		it("probes no alternative before Python is allowed", async () => {
			const h = harness({
				html: MANIM_LESSON,
				envs: [VSCODE, OTHER],
				installed: { [VSCODE.interpreterPath]: ["numpy"], [OTHER.interpreterPath]: ["numpy", "manim"] },
			})
			noteCellImportFailure(h.env, "a1", "manim")
			h.state.approved = false
			expect((await checkLessonRequirements(h.env, "a1")).state).to.equal("unchecked")
			expect(h.checkedInterpreters).to.deep.equal([])
		})
	})
})
