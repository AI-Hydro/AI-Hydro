/**
 * The Studio package check and its one-click install (S3 and S5), host-neutral.
 *
 * Everything the webview asks arrives as an artifact id. From it the host decides, on its own:
 *  - whether the document may be checked at all (the same trust gate as running a cell, plus workspace trust, the
 *    `never` setting and the `aihydro.studio.preflight` switch);
 *  - which packages the lesson declares (read from the verified snapshot, see lessonRequirements.ts);
 *  - which interpreter to look in (the host's own selection, never an id from the webview);
 *  - which packages may be installed (declared, valid, on the allowlist) and where (the private Studio environment).
 * Nothing in a request, a document message or a cell result can name a package or an environment.
 */
import type { MarketplaceRunGate } from "@/core/controller/htmlPreview/marketplaceConsent"
import type { ToolsEnvDeps } from "@/core/mcp/toolsEnv/managedVenv"
import { INSTALL_LOCK_NAME, verifyIsVenv } from "@/core/mcp/toolsEnv/managedVenv"
import type { ArtifactRef } from "./ArtifactPreviewService"
import { isWorkspaceDerived } from "./discoverPythonEnvironments"
import type { KernelProfile } from "./KernelProfile"
import {
	declaredNameForMissingModule,
	declaredNames,
	isInstallableOn,
	isValidRequirementName,
	type LessonRequirements,
	normalizeRequirementName,
	readLessonRequirements,
} from "./lessonRequirements"
import type { CheckTarget, RequirementsChecker } from "./requirementsCheck"
import { findStudioBasePython, noPythonMessage, type StudioPythonSearch } from "./studioBasePython"
import {
	checkStudioResolvable,
	describePipCommand,
	ensureStudioEnv,
	installableNames,
	runStudioPip,
	STUDIO_ENV_LABEL,
	studioEnvDir,
	studioEnvPython,
} from "./studioEnv"

export type PreflightState = "ok" | "missing" | "unchecked" | "not_applicable"

export interface PreflightResult {
	state: PreflightState
	missingRequired: string[]
	missingOptional: string[]
	interpreterLabel: string
	alternatives: Array<{ profileId: string; label: string }>
	installable: string[]
	/** Plain words for packages the lesson needs that Studio cannot install on this computer; empty when none. */
	installUnavailable: string
	studioEnvExists: boolean
	message: string
}

/** What the agent may be told about the learner's environment: validated names and a cleaned label, nothing else. */
export interface EnvironmentFacts {
	interpreterLabel: string
	missingRequired: string[]
	missingOptional: string[]
}

export interface PreflightEnv {
	preview: { get(id: string): ArtifactRef | undefined; canExecute(id: string): boolean }
	kernel: {
		resolveProfile(profileId?: string): Promise<KernelProfile>
		listEnvironments(): Promise<{ environments: KernelProfile[]; activeProfileId: string }>
		setActiveProfile(profileId: string): void
		getInfo(artifactId: string, profileId?: string): { executionCount: number } | null
		restartKernel(artifactId: string, profileId?: string): void
	}
	checker: RequirementsChecker
	moduleIdOf(artifactId: string): string
	marketplaceGate(ref: ArtifactRef): Promise<MarketplaceRunGate>
	preflightEnabled(): boolean
	workspaceTrusted(): boolean
	pythonExecutionNever(): boolean
	/** Whether Python may run now with no prompt (see isPythonExecutionPreapproved); the check never asks. */
	pythonPreapproved(coveredByConsent: boolean): boolean
	/** The host's platform: some allowlisted packages have wheels for some systems only. */
	platform: NodeJS.Platform
}

// ── per-process state (module level, like the tools-environment instance) ────────────────────────────────────────

const environmentFacts = new Map<string, EnvironmentFacts>()
/** Names a ModuleNotFoundError named in a cell of this document that the document declares (set by the host only). */
const failedCellNames = new Map<string, Set<string>>()
/**
 * Names a dry run found no wheels for on this computer (normalised), with when. Process-wide: the answer depends on the
 * system, not on the lesson. It expires, so a learner who fixes their pip index or proxy is asked again.
 */
const unresolvableNames = new Map<string, number>()
export const UNRESOLVABLE_TTL_MS = 10 * 60_000
let now: () => number = Date.now

export function setPreflightClockForTests(clock: (() => number) | undefined): void {
	now = clock ?? Date.now
}

function rememberUnresolvable(name: string): void {
	unresolvableNames.set(normalizeRequirementName(name), now())
}

function knownUnresolvable(name: string): boolean {
	const key = normalizeRequirementName(name)
	const at = unresolvableNames.get(key)
	if (at === undefined) return false
	if (now() - at > UNRESOLVABLE_TTL_MS) {
		unresolvableNames.delete(key)
		return false
	}
	return true
}
/** The install call that owns the single install slot; only that call releases it. */
let installOwner: object | undefined

/** The cleaned facts for the agent context, by module id (the id the Studio context block uses). */
export function getEnvironmentFacts(moduleId: string): EnvironmentFacts | undefined {
	return environmentFacts.get(moduleId)
}

export function resetPreflightStateForTests(): void {
	environmentFacts.clear()
	failedCellNames.clear()
	unresolvableNames.clear()
	now = Date.now
	installOwner = undefined
}

/** Cap, strip control characters and keep a label to one short line. */
export function cleanLabel(label: string): string {
	// biome-ignore lint/suspicious/noControlCharactersInRegex: stripping control characters is the point
	return label
		.replace(/[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u2028-\u202E\u2060-\u206F\uFEFF<>]/g, " ")
		.replace(/\s+/g, " ")
		.trim()
		.slice(0, 80)
}

// ── gate ─────────────────────────────────────────────────────────────────────────────────────────────────────

type Gate =
	| { ok: true; ref: ArtifactRef; requirements: LessonRequirements }
	| { ok: false; state: "not_applicable" | "unchecked"; message: string }

async function gate(env: PreflightEnv, artifactId: string): Promise<Gate> {
	if (!env.preflightEnabled()) return { ok: false, state: "not_applicable", message: "" }
	const ref = artifactId ? env.preview.get(artifactId) : undefined
	if (!ref) return { ok: false, state: "not_applicable", message: "" }
	// The same gate as running a cell: static, unsigned, tampered or not-allowed documents are never checked.
	if (!env.preview.canExecute(artifactId)) return { ok: false, state: "not_applicable", message: "" }
	let coveredByConsent = false
	if (ref.trustSource === "marketplace") {
		if ((await env.marketplaceGate(ref)) !== "covered") return { ok: false, state: "not_applicable", message: "" }
		coveredByConsent = true
	}
	if (!env.workspaceTrusted()) {
		return { ok: false, state: "unchecked", message: "Packages are not checked in a workspace you have not trusted." }
	}
	if (env.pythonExecutionNever()) {
		return { ok: false, state: "unchecked", message: "Python is turned off in the settings, so packages are not checked." }
	}
	const requirements = readLessonRequirements(ref.html)
	if (declaredNames(requirements).length === 0) return { ok: false, state: "not_applicable", message: "" }
	// The check starts the selected interpreter, which can be one the repository supplied: it waits for the same Python
	// permission a cell run gets (it never asks for it itself).
	if (!env.pythonPreapproved(coveredByConsent)) {
		return {
			ok: false,
			state: "unchecked",
			message: "Run a cell once to allow Python, then the lesson's packages are checked.",
		}
	}
	return { ok: true, ref, requirements }
}

function targetOf(profile: KernelProfile): CheckTarget {
	return { interpreterPath: profile.interpreterPath, cwd: profile.cwd, env: profile.env }
}

const MAX_ALTERNATIVE_PROBES = 4

/** Whether Studio can offer to install `name` here: allowlisted, wheels exist for this platform, no dry run said no. */
function installableHere(name: string, platform: NodeJS.Platform): boolean {
	return isInstallableOn(name, platform) && !knownUnresolvable(name)
}

function capitalize(name: string): string {
	return name ? `${name[0].toUpperCase()}${name.slice(1)}` : name
}

/** The learner-facing sentence for allowlisted packages Studio cannot install on this computer. */
export function unavailableMessage(names: string[], optional: boolean): string {
	if (names.length === 0) return ""
	const one = names.length === 1
	const it = one ? "it" : "them"
	return `${capitalize(joinNames(names))} ${one ? "needs" : "need"} system libraries that can't be installed automatically on this computer. Use an environment that already has ${it}${optional ? `, or skip this cell: the lesson works without ${it}` : ""}.`
}

/** The allowlisted names among `wanted` that cannot be installed here, and the sentence about them. */
function unavailableAmong(
	wanted: string[],
	requirements: LessonRequirements,
	platform: NodeJS.Platform,
): { names: string[]; message: string } {
	const names = installableNames(wanted).filter((n) => !installableHere(n, platform))
	const optional = names.length > 0 && names.every((n) => !requirements.required.includes(n))
	return { names, message: unavailableMessage(names, optional) }
}

// ── check ────────────────────────────────────────────────────────────────────────────────────────────────────

function emptyResult(state: PreflightState, message = ""): PreflightResult {
	return {
		state,
		missingRequired: [],
		missingOptional: [],
		interpreterLabel: "",
		alternatives: [],
		installable: [],
		installUnavailable: "",
		studioEnvExists: false,
		message,
	}
}

export async function checkLessonRequirements(
	env: PreflightEnv,
	artifactId: string,
	opts: { refresh?: boolean } = {},
): Promise<PreflightResult> {
	const g = await gate(env, artifactId)
	if (!g.ok) return emptyResult(g.state, g.message)
	const { requirements } = g
	let profile: KernelProfile
	try {
		profile = await env.kernel.resolveProfile()
	} catch (error) {
		return emptyResult("unchecked", error instanceof Error ? error.message : "No Python interpreter is selected.")
	}
	const names = declaredNames(requirements)
	const checked = await env.checker.check(targetOf(profile), names, { refresh: opts.refresh })
	if (!checked.checked) {
		return { ...emptyResult("unchecked", checked.reason), interpreterLabel: cleanLabel(profile.label) }
	}
	const missing = new Set(checked.missing)
	const missingRequired = requirements.required.filter((n) => missing.has(n))
	const failed = failedCellNames.get(artifactId) ?? new Set<string>()
	const missingOptional = requirements.optional.filter((n) => missing.has(n))
	const failedMissing = missingOptional.filter((n) => failed.has(n))
	const { environments } = await env.kernel.listEnvironments()
	const studioEnvExists = environments.some((e) => e.source === "aihydro_studio")
	const alternatives: PreflightResult["alternatives"] = []
	// An environment is offered when it has everything the card is about: the required packages, plus any optional one
	// a cell has just failed to import. Only environments the workspace did not supply are started, and only after
	// Python was allowed (the gate above), as for the selected one.
	if (missingRequired.length > 0 || failedMissing.length > 0) {
		const needed = [...requirements.required, ...failedMissing]
		const candidates = environments
			.filter((e) => e.id !== profile.id && !isWorkspaceDerived(e))
			.slice(0, MAX_ALTERNATIVE_PROBES)
		for (const candidate of candidates) {
			const other = await env.checker.check(targetOf(candidate), needed, { refresh: opts.refresh })
			if (other.checked && other.missing.length === 0) {
				alternatives.push({ profileId: candidate.id, label: cleanLabel(candidate.label) })
			}
		}
	}
	const result: PreflightResult = {
		state: missingRequired.length > 0 || failedMissing.length > 0 ? "missing" : "ok",
		missingRequired,
		missingOptional,
		interpreterLabel: cleanLabel(profile.label),
		alternatives,
		installable: installableNames([...missingRequired, ...failedMissing]).filter((n) => installableHere(n, env.platform)),
		installUnavailable: unavailableAmong([...missingRequired, ...failedMissing], requirements, env.platform).message,
		studioEnvExists,
		message: "",
	}
	environmentFacts.set(env.moduleIdOf(artifactId), {
		interpreterLabel: result.interpreterLabel,
		missingRequired: [...missingRequired],
		missingOptional: [...missingOptional],
	})
	return result
}

/**
 * A cell failed to import a module. Only a top-level module the lesson itself declares is remembered (and reported to
 * the webview); anything else is the learner's or the lesson's own business and offers no install.
 */
/** A kernel restart or stop invalidates what a failed cell said about the environment. */
export function clearFailedCellNames(artifactId: string): void {
	failedCellNames.delete(artifactId)
}

export function noteCellImportFailure(env: PreflightEnv, artifactId: string, moduleName: string | undefined): string[] {
	const ref = env.preview.get(artifactId)
	if (!ref || !moduleName) return []
	const declared = declaredNameForMissingModule(moduleName, readLessonRequirements(ref.html))
	if (!declared || !isValidRequirementName(declared)) return []
	const set = failedCellNames.get(artifactId) ?? new Set<string>()
	set.add(declared)
	failedCellNames.set(artifactId, set)
	return [declared]
}

// ── install ──────────────────────────────────────────────────────────────────────────────────────────────────

export interface InstallResult {
	status: "ok" | "cancelled" | "offline" | "unavailable" | "failed" | "denied" | "busy" | "nothing_to_install"
	message: string
	restartNeeded: boolean
	installed: string[]
}

export interface InstallUi {
	/** A native, modal confirmation. `detail` is the exact command. Resolves true only on an explicit Install. */
	confirm(message: string, detail: string): Promise<boolean>
	/** Cancellable progress; `signal` aborts when the learner cancels. */
	withProgress<T>(title: string, task: (signal: AbortSignal, step: (text: string) => void) => Promise<T>): Promise<T>
}

export interface InstallEnv extends PreflightEnv {
	toolsDeps: ToolsEnvDeps
	/** Where the Studio environment lives (`<aihydro_home>/venvs/studio`). */
	studioDir: string
	/** Base-interpreter candidates for creating the Studio environment, in priority order (machine/user settings and fixed locations only). */
	pythonCandidates(): Promise<string[]>
	/** Rejects workspace-supplied interpreters and resolves real paths. */
	pythonSearch: StudioPythonSearch
	/** Environment for the pip child: the kernel's scrubbed environment without PYTHONPATH/PYTHONHOME. */
	pipEnv(): NodeJS.ProcessEnv
	/** The learner-facing form of a path, with the home directory shown as `~`. */
	displayPath(p: string): string
}

function joinNames(names: string[]): string {
	if (names.length <= 1) return names.join("")
	return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`
}

export async function installLessonRequirements(env: InstallEnv, ui: InstallUi, artifactId: string): Promise<InstallResult> {
	// Taken synchronously, before any await, so two clicks can never both reach the confirmation.
	if (installOwner) {
		return { status: "busy", message: "Another install is already running.", restartNeeded: false, installed: [] }
	}
	const token = {}
	installOwner = token
	try {
		return await installInner(env, ui, artifactId)
	} finally {
		if (installOwner === token) installOwner = undefined
	}
}

async function installInner(env: InstallEnv, ui: InstallUi, artifactId: string): Promise<InstallResult> {
	const none = (status: InstallResult["status"], message = ""): InstallResult => ({
		status,
		message,
		restartNeeded: false,
		installed: [],
	})
	const g = await gate(env, artifactId)
	if (!g.ok) return none("denied", g.message)
	// The host recomputes everything: what is missing now in the selected interpreter, and what the lesson declares.
	const current = await checkLessonRequirements(env, artifactId, { refresh: true })
	if (current.state !== "missing") return none("nothing_to_install")
	if (current.installable.length === 0) {
		return current.installUnavailable ? none("unavailable", current.installUnavailable) : none("nothing_to_install")
	}
	const failed = failedCellNames.get(artifactId) ?? new Set<string>()
	const wanted = installableNames([...g.requirements.required, ...g.requirements.optional.filter((n) => failed.has(n))])
	const names = wanted.filter((n) => installableHere(n, env.platform))
	if (names.length === 0) {
		const blocked = unavailableAmong(wanted, g.requirements, env.platform)
		return blocked.names.length > 0 ? none("unavailable", blocked.message) : none("nothing_to_install")
	}

	{
		const venvDir = env.studioDir
		const python = studioEnvPython(venvDir, env.toolsDeps.platform)
		const exists = await env.toolsDeps.pathExists(python)
		const where = env.displayPath(venvDir)
		// When the environment does not exist yet, say which Python will create it and how, before asking.
		let base: { path: string; version: string } | undefined
		let candidates: string[] = []
		if (!exists) {
			candidates = await env.pythonCandidates()
			const searched = await findStudioBasePython(env.toolsDeps, candidates, env.pythonSearch)
			base = searched.found
			if (!base) return none("failed", noPythonMessage(searched))
		}
		// Ask pip first, installing nothing, whether these names can be installed from wheels here at all. A definite no
		// never reaches the confirmation; an unclear answer (offline, old pip, timeout) changes nothing.
		const resolve = await ui.withProgress(`Checking that ${joinNames(names)} can be installed`, async (signal) => {
			// Never run an interpreter at the Studio path that is not a verified virtual environment (the install checks
			// again); an unverified one simply skips the dry run.
			if (exists && !(await verifyIsVenv(env.toolsDeps, venvDir, signal))) {
				return { cancelled: signal.aborted, unresolvable: [] as string[] }
			}
			const python = exists ? studioEnvPython(venvDir, env.toolsDeps.platform) : (base?.path ?? "")
			const check = (subset: string[]) =>
				checkStudioResolvable(env.toolsDeps, { python, names: subset, signal, env: env.pipEnv() })
			const all = await check(names)
			if (all.cancelled) return { cancelled: true, unresolvable: [] as string[] }
			if (all.verdict !== "unresolvable") return { cancelled: false, unresolvable: [] as string[] }
			if (names.length === 1) return { cancelled: false, unresolvable: [...names] }
			// Find which ones: each alone. If every one resolves alone, they only fail together, so none is offered.
			const alone: string[] = []
			for (const name of names) {
				const one = await check([name])
				if (one.cancelled) return { cancelled: true, unresolvable: [] as string[] }
				if (one.verdict === "unresolvable") alone.push(name)
			}
			return { cancelled: false, unresolvable: alone.length > 0 ? alone : [...names] }
		})
		if (resolve.cancelled) return none("cancelled", "Install cancelled.")
		if (resolve.unresolvable.length > 0) {
			for (const n of resolve.unresolvable) rememberUnresolvable(n)
			return none("unavailable", unavailableAmong(wanted, g.requirements, env.platform).message)
		}

		const message = `Install ${joinNames(names)} into the ${STUDIO_ENV_LABEL}? They download from PyPI into ${where}. Your other Python environments are not changed.${base ? ` The environment is created first with ${base.path} (Python ${base.version}).` : ""}`
		const detail = [...(base ? [`"${base.path}" -I -m venv "${venvDir}"`] : []), describePipCommand(python, names)].join("\n")
		const confirmed = await ui.confirm(message, detail)
		if (!confirmed) return none("cancelled", "Nothing was installed.")

		const outcome = await ui.withProgress("Installing into the AI-Hydro Studio environment", async (signal, step) => {
			const lock = await env.toolsDeps.lock(
				`${venvDir.replace(/[\\/]+$/, "")}${env.toolsDeps.platform === "win32" ? "\\" : "/"}${INSTALL_LOCK_NAME}`,
			)
			if (!lock.ok) {
				return {
					status: "busy" as const,
					message: "Another AI-Hydro window is installing into this environment. Try again when it finishes.",
				}
			}
			try {
				const ensured = await ensureStudioEnv(env.toolsDeps, {
					venvDir,
					pythonCandidates: candidates,
					pythonSearch: env.pythonSearch,
					basePython: base,
					signal,
					onStep: step,
				})
				if (!ensured.ok) {
					return {
						status: ensured.code === "CANCELLED" ? ("cancelled" as const) : ("failed" as const),
						message: ensured.message,
					}
				}
				step(`Installing ${joinNames(names)} (this can take a few minutes)`)
				const pip = await runStudioPip(env.toolsDeps, { venvDir, names, signal, env: env.pipEnv() })
				return { status: pip.outcome, message: pip.message }
			} finally {
				await lock.release()
			}
		})
		if (outcome.status === "cancelled") return none("cancelled", "Install cancelled.")
		if (outcome.status === "busy") return none("busy", outcome.message)
		if (outcome.status === "offline") {
			return none(
				"offline",
				`Couldn't reach PyPI. Check your connection, or switch to an environment that already has ${joinNames(names)}.`,
			)
		}
		if (outcome.status === "unavailable") {
			// The dry run could not tell, but the install itself found no wheels. With one name that name is the cause
			// and is remembered like a dry-run no; with several, which one is not known, so nothing is remembered.
			if (names.length === 1) {
				rememberUnresolvable(names[0])
				return none("unavailable", unavailableAmong(wanted, g.requirements, env.platform).message)
			}
			return none(
				"unavailable",
				`Some of ${joinNames(names)} can't be installed automatically on this computer. Use an environment that already has them.`,
			)
		}
		if (outcome.status !== "ok") return none("failed", outcome.message || "The install did not finish.")

		// Look again, in the Studio environment itself, before anything is switched.
		env.checker.invalidate()
		const { environments } = await env.kernel.listEnvironments()
		const studio = environments.find((e) => e.source === "aihydro_studio")
		if (!studio)
			return {
				status: "ok",
				message: "Installed. Choose the AI-Hydro Studio environment in the kernel picker.",
				restartNeeded: false,
				installed: names,
			}
		const after = await env.checker.check(targetOf(studio), g.requirements.required, { refresh: true })
		if (!(after.checked && after.missing.length === 0)) {
			return {
				status: "ok",
				message: `Installed, but the ${STUDIO_ENV_LABEL} still lacks ${joinNames(after.checked ? after.missing : g.requirements.required)}, so your selection was not changed.`,
				restartNeeded: false,
				installed: names,
			}
		}
		env.kernel.setActiveProfile(studio.id)
		let restartNeeded = false
		const info = env.kernel.getInfo(artifactId, studio.id)
		if (info) {
			if (info.executionCount > 0) restartNeeded = true
			else env.kernel.restartKernel(artifactId, studio.id)
		}
		failedCellNames.delete(artifactId)
		return {
			status: "ok",
			message: restartNeeded
				? "Installed. Restart the kernel to use the new packages."
				: "Installed. This lesson now uses the AI-Hydro Studio environment.",
			restartNeeded,
			installed: names,
		}
	}
}

export { normalizeRequirementName }
export { studioEnvDir }
