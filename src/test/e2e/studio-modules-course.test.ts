import { spawnSync } from "node:child_process"
import { appendFileSync, cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { expect, type Frame, type Page } from "@playwright/test"
import { E2ETestHelper, e2e, writeUserSettings } from "./utils/helpers"
import { type LifecycleSession, lifecycleFixture } from "./utils/lifecycle"
import {
	COURSE_MANIFEST_PATH,
	INDEX_HOST,
	type ModulesFixtureServer,
	MODULES_FIXTURE_DIR,
	modulePath,
	RAW_HOST,
	RAW_PREFIX,
	readFixtureCourse,
	readFixtureProvenance,
	sha256,
	startModulesFixtureServer,
} from "./utils/modulesMarketplaceFixture"

/**
 * Real-panel end-to-end for the public Modules course, in the installed Studio: the learner's path the AGU
 * poster describes, from finding a lesson in the Module Marketplace to a checkpoint that gives feedback.
 *
 * Content: four real lessons of AI-Hydro/Modules "Introduction to Hydrology" (src/test/fixtures/modules-course,
 * byte-for-byte; provenance.json pins the Modules commit and hashes) served by a local server through the
 * product's own marketplace installer (network redirect for two hosts only, see utils/modulesMarketplaceFixture.ts).
 * The index hashes are computed from those served bytes, so the SHA-256 check, the consent prompt and the
 * course progress store are the product's, not a stand-in.
 *
 * Runs against the development host and, in studio-vsix-e2e.yml, against the packaged VSIX. The test that
 * executes Python needs AIHYDRO_E2E_PYTHON (like the other Python-backed specs).
 */

const COURSE = readFixtureCourse()
const IDS = COURSE.modules.map((module) => module.id)
const [WATER, READING, BASEFLOW, STREAMFLOW] = IDS
const TITLE = Object.fromEntries(COURSE.modules.map((module) => [module.id, module.title])) as Record<string, string>
const PREREQUISITES = Object.fromEntries(COURSE.modules.map((module) => [module.id, module.prerequisites ?? []])) as Record<
	string,
	string[]
>
/** A cell that each lesson defines, used to recognise the lesson's document frame. */
const CELL = {
	[WATER]: "dewpoint-lapse",
	[READING]: "hydrograph-camels",
	[BASEFLOW]: "lh-filter",
	[STREAMFLOW]: "streamflow-fetch",
}

const modulesE2E = e2e
	.extend<{ fixtureServer: ModulesFixtureServer; workspaceDir: string }>({
		// The redirect is read when VS Code launches, so the server must exist (and the variable be set) first.
		fixtureServer: async ({}, use) => {
			const server = await startModulesFixtureServer()
			process.env.AIHYDRO_E2E_NET_REDIRECT = JSON.stringify({ hosts: [INDEX_HOST, RAW_HOST], port: server.port })
			try {
				await use(server)
			} finally {
				delete process.env.AIHYDRO_E2E_NET_REDIRECT
				await server.close()
			}
		},
		workspaceDir: async ({ userDataDir, fixtureServer: _fixtureServer }, use) => {
			const root = mkdtempSync(path.join(os.tmpdir(), "aihydro-modules-e2e-"))
			const workspace = path.join(root, "workspace")
			cpSync(path.join(E2ETestHelper.E2E_TESTS_DIR, "fixtures", "workspace"), workspace, { recursive: true })
			const python = process.env.AIHYDRO_E2E_PYTHON
			// pythonExecution is left at its default on purpose: the course consent must stand in for the
			// per-document Python prompt, so a second prompt would hang the run and fail the test.
			writeUserSettings(
				userDataDir,
				python ? { "aihydro.htmlPreview.pythonInterpreter": python, "aihydro.htmlPreview.pythonTimeoutSeconds": 60 } : {},
			)
			try {
				await use(workspace)
			} finally {
				rmSync(root, { recursive: true, force: true })
			}
		},
	})
	.extend<{ lifecycle: LifecycleSession }>(lifecycleFixture)
modulesE2E.setTimeout(300_000)

const pythonSkip = !process.env.AIHYDRO_E2E_PYTHON && !process.env.AIHYDRO_CONTRACT_REQUIRED
function requirePython(): void {
	if (process.env.AIHYDRO_CONTRACT_REQUIRED && !process.env.AIHYDRO_E2E_PYTHON) {
		throw new Error("AIHYDRO_E2E_PYTHON must be set when AIHYDRO_CONTRACT_REQUIRED is set")
	}
}

// ─── frames, commands and dialogs ───────────────────────────────────────────────────────────────────────

async function findFrame(page: Page, predicate: (frame: Frame) => Promise<boolean>, timeout = 60_000): Promise<Frame> {
	let result: Frame | undefined
	await expect
		.poll(
			async () => {
				for (const frame of page.frames()) {
					if (frame.isDetached()) continue
					try {
						if (await predicate(frame)) {
							result = frame
							return true
						}
					} catch {
						// Panel frames are replaced while the shell loads and documents switch.
					}
				}
				return false
			},
			{ timeout },
		)
		.toBe(true)
	return result as Frame
}

const anyShell = (page: Page) => findFrame(page, async (frame) => (await frame.title()) === "AI-Hydro Studio")
const courseShell = (page: Page) =>
	findFrame(
		page,
		async (frame) => (await frame.title()) === "AI-Hydro Studio" && (await frame.getByTitle("Course options").count()) === 1,
	)
/** The document frame of a lesson (found by a cell id the lesson defines). */
const lessonFrame = (page: Page, moduleId: string, timeout = 60_000) =>
	findFrame(page, async (frame) => (await frame.locator(`[data-aihydro-cell-id="${CELL[moduleId]}"]`).count()) === 1, timeout)

async function framesWith(page: Page, selector: string): Promise<number> {
	let count = 0
	for (const frame of page.frames()) {
		if (frame.isDetached()) continue
		try {
			count += await frame.locator(selector).count()
		} catch {
			// frame replaced
		}
	}
	return count
}

async function openSidebar(page: Page): Promise<void> {
	await E2ETestHelper.openAiHydroSidebar(page)
	await findFrame(page, async (frame) => (await frame.title()).startsWith("AI-Hydro"), 30_000)
}

async function runCommand(page: Page, commandTitle: string): Promise<void> {
	const input = page.locator(".quick-input-widget input:visible").last()
	const row = page.locator(".quick-input-list .monaco-list-row").filter({ hasText: commandTitle }).first()
	let lastError: unknown
	for (let attempt = 1; attempt <= 6; attempt++) {
		await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur?.())
		// Keys typed while focus sits inside a webview never reach the workbench: focus the editor area first.
		await page
			.locator(".part.editor")
			.click({ position: { x: 40, y: 40 }, timeout: 3_000 })
			.catch(() => undefined)
		await page.keyboard.press(attempt % 2 === 0 ? `${process.platform === "darwin" ? "Meta" : "Control"}+Shift+P` : "F1")
		try {
			await input.waitFor({ state: "visible", timeout: 10_000 })
			await input.fill(`>${commandTitle}`)
			await expect(row).toBeVisible({ timeout: 15_000 })
			await page.keyboard.press("Enter")
			await expect(input).not.toBeVisible({ timeout: 10_000 })
			return
		} catch (error) {
			lastError = error
			await page.keyboard.press("Escape")
		}
	}
	throw lastError
}

/** The one marketplace consent prompt (a modal in the workbench; the test profile renders dialogs in-page). */
async function answerConsentPrompt(page: Page, choice: "Run code" | "Keep read-only"): Promise<string> {
	const dialog = page.locator(".monaco-dialog-box").filter({ hasText: "Run code from this course?" })
	await expect(dialog).toBeVisible({ timeout: 30_000 })
	const message = (await dialog.innerText()).replace(/\s+/g, " ")
	await dialog.getByRole("button", { name: choice, exact: true }).click()
	await expect(dialog).toBeHidden({ timeout: 30_000 })
	return message
}
const consentDialogCount = (page: Page) => page.locator(".monaco-dialog-box").filter({ hasText: "Run code from this" }).count()

// ─── course state ───────────────────────────────────────────────────────────────────────────────────────

interface PersistedProgress {
	currentModuleId: string | null
	completed: Record<string, unknown>
}

/** The host-written progress record (one course per profile here); read-only, never written by the test. */
function readProgress(homeDir: string): PersistedProgress | undefined {
	const directory = path.join(homeDir, ".aihydro", "course_progress")
	if (!existsSync(directory)) return undefined
	const files = readdirSync(directory).filter((entry) => entry.endsWith(".json"))
	if (files.length !== 1) return undefined
	try {
		return JSON.parse(readFileSync(path.join(directory, files[0]), "utf8")) as PersistedProgress
	} catch {
		return undefined
	}
}
const completedIds = (homeDir: string) => Object.keys(readProgress(homeDir)?.completed ?? {}).sort()
const installedLesson = (homeDir: string, moduleId: string) =>
	path.join(homeDir, ".aihydro", "courses", COURSE.courseId, moduleId, "module.html")

const lockedRow = (titles: string[]) => `Locked — complete first: ${titles.join(", ")}`

/** Rows of the course navigator whose prerequisites are not all completed are disabled and name what is missing. */
async function expectNavigatorLocks(shell: Frame, completed: ReadonlySet<string>): Promise<void> {
	const expected = new Map<string, number>()
	for (const id of IDS) {
		const missing = PREREQUISITES[id].filter((prerequisite) => !completed.has(prerequisite))
		if (missing.length === 0) continue
		const title = lockedRow(missing.map((m) => TITLE[m]))
		expected.set(title, (expected.get(title) ?? 0) + 1)
	}
	const total = [...expected.values()].reduce((sum, count) => sum + count, 0)
	await expect(shell.getByTitle(/^Locked — complete first:/)).toHaveCount(total, { timeout: 15_000 })
	for (const [title, count] of expected) {
		const rows = shell.getByTitle(title, { exact: true })
		await expect(rows).toHaveCount(count, { timeout: 15_000 })
		expect(await rows.evaluateAll((elements) => elements.every((element) => (element as HTMLButtonElement).disabled))).toBe(
			true,
		)
	}
}

/** Mark the open lesson complete and wait for the tally; the shell may advance by itself, so Next is clicked only if needed. */
async function completeAndOpenNext(page: Page, nextId: string, completedAfter: number): Promise<Frame> {
	const shell = await courseShell(page)
	await shell.getByTitle("Mark complete & continue to next module").evaluate((element: HTMLElement) => element.click())
	await expect(shell.getByTitle(`${completedAfter} of ${IDS.length} modules completed`)).toBeVisible({ timeout: 30_000 })
	await expect(shell.getByTitle(`Next: ${TITLE[nextId]}`)).toBeEnabled({ timeout: 30_000 })
	await page.waitForTimeout(1_500)
	const advanced = await lessonFrame(page, nextId, 3_000).then(
		() => true,
		() => false,
	)
	if (!advanced) {
		await (await courseShell(page)).getByTitle(`Next: ${TITLE[nextId]}`).evaluate((element: HTMLElement) => element.click())
	}
	return lessonFrame(page, nextId)
}

// ─── marketplace ────────────────────────────────────────────────────────────────────────────────────────

/** Open Studio, then the Module Marketplace; returns the Studio shell frame. */
async function openMarketplace(page: Page): Promise<Frame> {
	await openSidebar(page)
	await runCommand(page, "Show Studio")
	const shell = await anyShell(page)
	await shell.getByRole("button", { name: "Browse courses" }).click()
	return shell
}

/**
 * A learner's first course install on a profile with no ~/.aihydro/modules folder must succeed.
 * It used to fail with "ENOENT ... installed.json" (installCourse wrote the registry without creating
 * the folder; fixed in #195). The spec fails with that message if the regression returns.
 */
async function installOnFreshProfile(page: Page, shell: Frame, homeDir: string): Promise<void> {
	const failure = shell.getByRole("alert").filter({ hasText: /installed\.json/ })
	const opened = lessonFrame(page, WATER, 20_000).then(
		() => "opened" as const,
		() => "no-lesson" as const,
	)
	const failed = failure
		.waitFor({ state: "visible", timeout: 20_000 })
		.then(() => "failed" as const)
		.catch(() => "no-error" as const)
	const first = await Promise.race([opened, failed])
	if (first === "failed") {
		const message = (await failure.innerText()).replace(/\s+/g, " ").slice(0, 200)
		throw new Error(`First install on a fresh profile failed (regression of #195): ${message.replace(homeDir, "<home>")}`)
	}
}

// ─── trust bar ──────────────────────────────────────────────────────────────────────────────────────────

const trustBadge = (shell: Frame) => shell.getByTestId("artifact-trust-badge")
const trustBar = (shell: Frame) => shell.getByTestId("artifact-trust-bar")
const wiredRunButtons = (page: Page) => framesWith(page, '.aihydro-run[data-aihydro-wired="1"]')

async function currentShell(page: Page): Promise<Frame> {
	return findFrame(
		page,
		async (frame) =>
			(await frame.title()) === "AI-Hydro Studio" && (await frame.getByTestId("artifact-trust-bar").count()) === 1,
	)
}

/** Click "Run code…" and wait until the open lesson's Run buttons are wired (consent given, bytes verified). */
async function allowCode(page: Page, cellId: string): Promise<void> {
	const shell = await currentShell(page)
	await shell.getByTestId("artifact-trust-allow").click()
	await answerConsentPrompt(page, "Run code")
	await findFrame(
		page,
		async (frame) =>
			(await frame.locator(`[data-aihydro-cell-id="${cellId}"] .aihydro-run[data-aihydro-wired="1"]`).count()) === 1,
	)
}

/** A later lesson of a consented course: its Run buttons are live and no prompt was shown for it. */
async function expectRunnableWithoutPrompt(page: Page, cellId: string): Promise<void> {
	await findFrame(
		page,
		async (frame) =>
			(await frame.locator(`[data-aihydro-cell-id="${cellId}"] .aihydro-run[data-aihydro-wired="1"]`).count()) === 1,
	)
	await expect(trustBadge(await currentShell(page))).toHaveText("Execution allowed")
	expect(await consentDialogCount(page)).toBe(0)
}

// ─── specs ──────────────────────────────────────────────────────────────────────────────────────────────

modulesE2E("fixture bytes are the published Modules lessons @phase1-modules", async () => {
	const provenance = readFixtureProvenance()
	for (const id of IDS) {
		const file = modulePath(id)
		expect(sha256(readFileSync(path.join(MODULES_FIXTURE_DIR, ...file.split("/")))), file).toBe(provenance.files[file])
	}
})

/** Open a lesson's Studio tab state for the walk: install, then step through the first two lessons to reach the baseflow lesson. */
async function walkToBaseflow(page: Page, homeDir: string): Promise<void> {
	await completeAndOpenNext(page, READING, 1)
	await expect.poll(() => completedIds(homeDir), { timeout: 30_000 }).toEqual([WATER])
	await completeAndOpenNext(page, BASEFLOW, 2)
	await expect.poll(() => completedIds(homeDir), { timeout: 30_000 }).toEqual([READING, WATER].sort())
}

/** Open the marketplace, install the course from its card and wait for its first lesson. Returns the Studio shell. */
async function installCourseFromCard(page: Page, homeDir: string): Promise<Frame> {
	const shell = await openMarketplace(page)
	await shell.getByRole("button", { name: /^Courses\s*\d*$/ }).click()
	await expect(shell.getByText(`Course · ${IDS.length} modules`)).toBeVisible({ timeout: 15_000 })
	await shell.getByRole("button", { name: "Install course", exact: true }).click()
	await installOnFreshProfile(page, shell, homeDir)
	await lessonFrame(page, WATER)
	return currentShell(page)
}

const runButton = (frame: Frame, cellId: string) => frame.locator(`[data-aihydro-cell-id="${cellId}"] .aihydro-run`)
const cellOutput = (frame: Frame, cellId: string) => frame.locator(`[data-aihydro-cell-id="${cellId}"] .aihydro-output`)
const cell = (frame: Frame, cellId: string) => frame.locator(`[data-aihydro-cell-id="${cellId}"]`)

modulesE2E(
	"marketplace course: find, install read-only, locked until prerequisites, one consent, slider, checkpoint reaches progress @phase1-modules",
	async ({ lifecycle, homeDir, fixtureServer }) => {
		const { page } = await lifecycle.launch()
		await page.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, (route) => route.abort("blockedbyclient"))

		// (1) Find a lesson in the Module Marketplace: it is listed with the course it belongs to.
		const shell = await openMarketplace(page)
		await shell.getByRole("button", { name: /^Modules\s*\d+$/ }).click()
		await shell.locator('input[placeholder="Search modules..."]').fill("Splitting the Flow")
		await expect(shell.getByText(TITLE[BASEFLOW])).toBeVisible({ timeout: 15_000 })
		await expect(shell.getByText(`Part of: ${COURSE.title}`)).toBeVisible()
		// (2) Install the course from its card: the product fetches the index and the files and checks every
		// downloaded file against the index SHA-256 before it is written.
		await shell.getByRole("button", { name: /^Courses\s*\d*$/ }).click()
		await expect(shell.getByText(`Course · ${IDS.length} modules`)).toBeVisible({ timeout: 15_000 })
		await shell.getByRole("button", { name: "Install course", exact: true }).click()
		await installOnFreshProfile(page, shell, homeDir)
		await lessonFrame(page, WATER)
		for (const id of IDS) {
			expect(sha256(readFileSync(installedLesson(homeDir, id))), id).toBe(readFixtureProvenance().files[modulePath(id)])
		}
		// Everything came from the fixture server (the redirect), nothing from the real hosts.
		for (const file of [COURSE_MANIFEST_PATH, ...IDS.map(modulePath)]) {
			expect(fixtureServer.requests).toContain(`${RAW_HOST}${RAW_PREFIX}${file}`)
		}

		// (3) Read-only until the learner allows code: the trust bar says so and offers "Run code…"; no Run button works.
		let lessonShell = await currentShell(page)
		await expect(trustBadge(lessonShell)).toHaveText("Read-only")
		await expect(trustBar(lessonShell)).toContainText("Read-only until you allow code.")
		await expect(lessonShell.getByTestId("artifact-trust-allow")).toHaveText("Run code…")
		await expect(lessonShell.getByTitle(`0 of ${IDS.length} modules completed`)).toBeVisible({ timeout: 30_000 })
		expect(await wiredRunButtons(page)).toBe(0)

		// (4) Prerequisites: every lesson with an unmet prerequisite is a disabled, named row.
		await expectNavigatorLocks(lessonShell, new Set())
		await expect(
			lessonShell.getByTitle(lockedRow([TITLE[READING]]), { exact: true }).filter({ hasText: TITLE[BASEFLOW] }),
		).toBeDisabled()
		// The header's Next button agrees: the second lesson cannot be opened before the first is completed.
		await expect(
			lessonShell.getByTitle(new RegExp(`^Locked — complete prerequisites? first: ${TITLE[WATER]}$`)),
		).toBeDisabled()
		// (5) Walk the course: each completed lesson releases the lessons that were waiting on it.
		await walkToBaseflow(page, homeDir)
		lessonShell = await currentShell(page)
		await expectNavigatorLocks(lessonShell, new Set([WATER, READING]))
		await expect(lessonShell.getByTitle(lockedRow([TITLE[BASEFLOW]]))).toHaveCount(0)

		// (6) The baseflow lesson is still read-only; declining the one prompt keeps it that way.
		await lessonFrame(page, BASEFLOW)
		await expect(trustBadge(lessonShell)).toHaveText("Read-only")
		expect(await wiredRunButtons(page)).toBe(0)
		await lessonShell.getByTestId("artifact-trust-allow").click()
		const prompt = await answerConsentPrompt(page, "Keep read-only")
		expect(prompt).toContain("It runs Python on your computer")
		expect(prompt).toContain("lets you send this lesson's cells and errors to the AI-Hydro agent")
		await expect(trustBadge(await currentShell(page))).toHaveText("Read-only")
		expect(await wiredRunButtons(page)).toBe(0)

		// (7) "Run code" allows this lesson; the prompt is not shown again for the rest of the course.
		await allowCode(page, CELL[BASEFLOW])
		lessonShell = await currentShell(page)
		await expect(trustBadge(lessonShell)).toHaveText("Execution allowed")
		await expect(trustBar(lessonShell)).toContainText("Marketplace course, checked against the catalogue.")
		// (8) Drag the slider: the lesson's baseflow estimate and the cell's code respond.
		const lesson = await lessonFrame(page, BASEFLOW)
		const bfiBefore = await lesson.locator("#bfiEstDisplay").innerText()
		await lesson.locator("#alphaSlider").fill("0.98")
		await expect(lesson.locator("#alphaDisplay")).toHaveText("0.980")
		await expect(lesson.locator("#bfiEstDisplay")).not.toHaveText(bfiBefore)
		await expect(lesson.locator("#lhSource")).toContainText(/alpha = 0\.98/)
		const pageBfi = (await lesson.locator("#bfiEstDisplay").innerText()).trim()
		expect(Number(pageBfi)).toBeLessThan(Number(bfiBefore))

		// (9) The checkpoint: a wrong answer gets feedback (and does not complete the lesson), right answers are confirmed.
		const quiz = lesson.locator("#bfQuiz")
		const item = (id: string) => quiz.locator(`[data-hq-item="${id}"]`)
		const check = async (id: string, option: number) => {
			await item(id).locator(`input[type="radio"][value="${option}"]`).check()
			await item(id).locator(".hq-check").click()
		}
		await check("q1", 0)
		await expect(item("q1")).toHaveAttribute("data-state", "incorrect")
		await expect(item("q1").locator(".hq-feedback")).toContainText("✗ Not quite.")
		await expect(quiz.locator(".hq-summary")).toHaveAttribute("data-complete", "0")
		await check("q1", 1)
		await expect(item("q1")).toHaveAttribute("data-state", "correct")
		await expect(item("q1").locator(".hq-feedback")).toContainText("✓ Correct.")
		await check("q2", 2)
		await check("q3", 0)
		// The numeric item asks for the BFI at alpha = 0.98: the learner reads it off the lesson's BFI bar.
		await item("q4").locator("input.hq-input").fill(pageBfi)
		await item("q4").locator(".hq-check").click()
		await expect(item("q4")).toHaveAttribute("data-state", "correct")
		// Four of five items right is not a completed lesson: course progress has not moved yet.
		await page.waitForTimeout(2_000)
		expect(completedIds(homeDir)).not.toContain(BASEFLOW)
		// The last item: the learner tries the options until the feedback confirms one (wrong tries are allowed).
		for (let option = 0; option < 4; option++) {
			await check("q5", option)
			if ((await item("q5").getAttribute("data-state")) === "correct") break
		}
		await expect(item("q5")).toHaveAttribute("data-state", "correct")
		await expect(quiz.locator(".hq-summary")).toHaveAttribute("data-complete", "1")
		await expect(quiz.locator(".hq-summary")).toContainText("Checkpoint complete.")
		// The lesson reported completion to the Studio shell, addressed to the webview origin (not "*") ...
		const report = (await lesson.evaluate(() =>
			(window as unknown as { HydroQuiz: { lastReport(): unknown } }).HydroQuiz.lastReport(),
		)) as { quizId: string; passed: boolean; score: number; total: number; origin: string | null; posted: boolean }
		expect(report).toMatchObject({ quizId: "baseflow-separation-checkpoint", passed: true, score: 5, total: 5, posted: true })
		expect(report.origin).toMatch(/^vscode-webview:\/\//)

		// ... and that reached the course progress record the Studio keeps on disk and the course header.
		await expect.poll(() => completedIds(homeDir), { timeout: 30_000 }).toEqual([BASEFLOW, READING, WATER].sort())
		await expect((await currentShell(page)).getByTitle(`3 of ${IDS.length} modules completed`)).toBeVisible({
			timeout: 30_000,
		})
	},
)

modulesE2E(
	"a lesson whose bytes changed after install will not run and says why @phase1-modules",
	async ({ lifecycle, homeDir }) => {
		const { page } = await lifecycle.launch()
		await page.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, (route) => route.abort("blockedbyclient"))
		await installCourseFromCard(page, homeDir)

		// Consent is given for the entry lesson (verified bytes), so its Run button is live.
		await allowCode(page, CELL[WATER])
		await expect(trustBadge(await currentShell(page))).toHaveText("Execution allowed")

		// Change bytes on disk after the install: the open lesson and the next one.
		for (const id of [WATER, READING]) appendFileSync(installedLesson(homeDir, id), "\n<!-- edited after install -->\n")

		// The open lesson still has its allowance, but every run re-checks the bytes: refused, with the reason.
		const lesson = await lessonFrame(page, WATER)
		await runButton(lesson, CELL[WATER]).evaluate((element: HTMLElement) => element.click())
		await expect(cellOutput(lesson, CELL[WATER])).toContainText(
			"this lesson changed on disk since it was installed, so its code will not run. Reinstall it from the marketplace.",
			{ timeout: 30_000 },
		)
		await expect(cell(lesson, CELL[WATER])).not.toHaveAttribute("data-aihydro-cell-status", "done")

		// Opening the changed lesson shows the mismatch in the trust bar, offers no way to allow it, and wires no Run button.
		await completeAndOpenNext(page, READING, 1)
		const shell = await currentShell(page)
		await expect(trustBadge(shell)).toHaveText("Changed on disk")
		await expect(trustBar(shell)).toContainText(
			"This lesson changed on disk since it was installed, so its code will not run. Reinstall it from the marketplace.",
		)
		await expect(shell.getByTestId("artifact-trust-allow")).toHaveCount(0)
		await expect(shell.getByTestId("artifact-trust-revoke")).toHaveCount(0)
		await page.waitForTimeout(3_000)
		expect(await wiredRunButtons(page)).toBe(0)
	},
)

modulesE2E.describe("Python in marketplace lessons", () => {
	modulesE2E.skip(pythonSkip, "needs AIHYDRO_E2E_PYTHON")
	modulesE2E.describe.configure({ mode: "serial" })

	modulesE2E(
		"runs the CAMELS flow and baseflow cells after consent, with live (not pre-rendered) results @phase1-modules",
		async ({ lifecycle, homeDir }) => {
			requirePython()
			const { page } = await lifecycle.launch()
			await page.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, (route) => route.abort("blockedbyclient"))
			await installCourseFromCard(page, homeDir)
			await allowCode(page, CELL[WATER])
			// One consent for the course: the next lessons are runnable with no second prompt (neither the course's nor the per-document Python prompt).
			await completeAndOpenNext(page, READING, 1)
			await expectRunnableWithoutPrompt(page, CELL[READING])

			// Real CAMELS-US flow: the lesson ships a pre-rendered result, a live run replaces it.
			const camels = await lessonFrame(page, READING)
			await expect(cellOutput(camels, CELL[READING]).locator('[data-static-output="prerendered"]')).toHaveCount(1)
			await runButton(camels, CELL[READING]).evaluate((element: HTMLElement) => element.click())
			await expect(cell(camels, CELL[READING])).toHaveAttribute("data-aihydro-cell-status", "done", { timeout: 120_000 })
			await expect(cellOutput(camels, CELL[READING]).locator('[data-static-output="prerendered"]')).toHaveCount(0)
			const camelsText = await cellOutput(camels, CELL[READING]).innerText()
			expect(camelsText).toContain("Source file  : basin_dataset_public_v1p2/usgs_streamflow/01/01031500_streamflow_qc.txt")
			expect(camelsText).toMatch(/Mean Q\s+: 17\.106 m3\/s/)
			await expect(
				cell(camels, CELL[READING]).locator('.aihydro-output-images img[src^="data:image/png;base64,"]').first(),
			).toBeVisible({
				timeout: 30_000,
			})

			// Baseflow: drag alpha, run the rewritten cell, and the Python BFI equals the lesson's own (JavaScript) BFI bar.
			await completeAndOpenNext(page, BASEFLOW, 2)
			await expectRunnableWithoutPrompt(page, CELL[BASEFLOW])
			const lesson = await lessonFrame(page, BASEFLOW)
			await lesson.locator("#alphaSlider").fill("0.98")
			await expect(lesson.locator("#alphaDisplay")).toHaveText("0.980")
			const pageBfi = Number((await lesson.locator("#bfiEstDisplay").innerText()).trim())
			await runButton(lesson, CELL[BASEFLOW]).evaluate((element: HTMLElement) => element.click())
			await expect(cell(lesson, CELL[BASEFLOW])).toHaveAttribute("data-aihydro-cell-status", "done", { timeout: 120_000 })
			const text = await cellOutput(lesson, CELL[BASEFLOW]).innerText()
			expect(text).toContain("α = 0.980")
			const pythonBfi = Number(/BFI \(filter\)\s+= ([0-9.]+)/.exec(text)?.[1])
			expect(pythonBfi).toBeCloseTo(pageBfi, 3)
			expect(pythonBfi).not.toBeCloseTo(0.7419, 2)

			// Real CAMELS gauge picked in the lesson: a different basin than the pre-rendered one.
			await completeAndOpenNext(page, STREAMFLOW, 3)
			await expectRunnableWithoutPrompt(page, CELL[STREAMFLOW])
			const flow = await lessonFrame(page, STREAMFLOW)
			await flow.locator("#gaugeSelect").selectOption("14305500")
			await runButton(flow, CELL[STREAMFLOW]).evaluate((element: HTMLElement) => element.click())
			await expect(cell(flow, CELL[STREAMFLOW])).toHaveAttribute("data-aihydro-cell-status", "done", { timeout: 120_000 })
			const flowText = await cellOutput(flow, CELL[STREAMFLOW]).innerText()
			expect(flowText).toContain("14305500")
			expect(flowText).toMatch(/Mean Q\s+: [0-9.]+ m3\/s/)
			expect(flowText).not.toMatch(/Mean Q\s+: 43\.81 m3\/s/)
			await expect(cellOutput(flow, CELL[STREAMFLOW]).locator('[data-static-output="prerendered"]')).toHaveCount(0)
		},
	)
})

// ─── package check (preflight) ──────────────────────────────────────────────────────────────────────────

/** A bare virtual environment (no numpy, no matplotlib), made by the stock `python -m venv`: no network, no pip. */
function makeBareVenv(root: string): string {
	const base = process.env.AIHYDRO_E2E_PYTHON || (process.platform === "win32" ? "python" : "python3")
	const dir = path.join(root, "bare-venv")
	const made = spawnSync(base, ["-m", "venv", "--without-pip", dir], { encoding: "utf8" })
	if (made.status !== 0) throw new Error(`could not create a bare venv with ${base}: ${made.stderr}`)
	return path.join(
		dir,
		process.platform === "win32" ? "Scripts" : "bin",
		process.platform === "win32" ? "python.exe" : "python",
	)
}

const studioEnvPath = (homeDir: string) => path.join(homeDir, ".aihydro", "venvs", "studio")

modulesE2E(
	"a lesson that needs packages the environment lacks says so, shows the exact install command, and Cancel changes nothing @preflight",
	async ({ lifecycle, homeDir, userDataDir }) => {
		const scratch = mkdtempSync(path.join(os.tmpdir(), "aihydro-preflight-"))
		try {
			writeUserSettings(userDataDir, { "aihydro.htmlPreview.pythonInterpreter": makeBareVenv(scratch) })
			const { page } = await lifecycle.launch()
			await page.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, (route) => route.abort("blockedbyclient"))
			await installCourseFromCard(page, homeDir)
			await allowCode(page, CELL[WATER])
			// The water-cycle lesson lists no required package, so it shows no card.
			expect(await framesWith(page, '[data-testid="requirements-card"]')).toBe(0)

			// The next lesson needs numpy and matplotlib, which a bare environment does not have.
			await completeAndOpenNext(page, READING, 1)
			const shell = await currentShell(page)
			const card = shell.getByTestId("requirements-card")
			await expect(card).toBeVisible({ timeout: 60_000 })
			await expect(card.getByTestId("requirements-card-text")).toContainText("matplotlib")
			await expect(card.getByTestId("requirements-card-text")).toContainText("doesn't have")

			// Install asks first, in the workbench's own modal, and shows the exact command.
			await card.getByTestId("requirements-install").click()
			const dialog = page.locator(".monaco-dialog-box").filter({ hasText: "AI-Hydro Studio environment" })
			await expect(dialog).toBeVisible({ timeout: 30_000 })
			const text = (await dialog.innerText()).replace(/\s+/g, " ")
			expect(text).toContain("Install numpy and matplotlib into the AI-Hydro Studio environment?")
			expect(text).toContain("They download from PyPI into")
			expect(text).toContain("Your other Python environments are not changed.")
			expect(text).toMatch(
				/-I -m pip install --disable-pip-version-check --no-input --only-binary=:all: -- numpy matplotlib/,
			)

			// Cancel: nothing is created and the card is still there.
			await dialog.getByRole("button", { name: "Cancel", exact: true }).click()
			await expect(dialog).toBeHidden({ timeout: 30_000 })
			await page.waitForTimeout(1_500)
			expect(existsSync(studioEnvPath(homeDir))).toBe(false)
			await expect(card).toBeVisible()

			// Dismiss hides the card for this lesson and interpreter.
			await card.getByTestId("requirements-dismiss").click()
			await expect(card).toHaveCount(0)
		} finally {
			rmSync(scratch, { recursive: true, force: true })
		}
	},
)

modulesE2E.describe("package check with a ready interpreter", () => {
	modulesE2E.skip(pythonSkip, "needs AIHYDRO_E2E_PYTHON")

	modulesE2E("shows no card when the environment has what the lesson needs @preflight", async ({ lifecycle, homeDir }) => {
		requirePython()
		const { page } = await lifecycle.launch()
		await page.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, (route) => route.abort("blockedbyclient"))
		await installCourseFromCard(page, homeDir)
		await allowCode(page, CELL[WATER])
		await completeAndOpenNext(page, READING, 1)
		await expectRunnableWithoutPrompt(page, CELL[READING])
		await page.waitForTimeout(3_000)
		expect(await framesWith(page, '[data-testid="requirements-card"]')).toBe(0)
		expect(existsSync(studioEnvPath(homeDir))).toBe(false)
	})
})
