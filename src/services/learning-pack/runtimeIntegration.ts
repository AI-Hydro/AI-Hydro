import { createHash } from "node:crypto"
import * as fsSync from "node:fs"
import * as fs from "node:fs/promises"
import * as path from "node:path"
import { aihydroPath } from "@shared/aihydro/aihydroHome"
import { minVersion } from "semver"
import { type InstalledLearningPackVersion, loadLearningPackRegistry } from "./learningPackLifecycle"
import { learningPackStoragePaths } from "./lifecycleStorage"
import type { LearningPackCourse, LearningPackEdition } from "./types"
import { validateLearningPackFiles } from "./validateLearningPack"

export const LEARNING_PACK_ARTIFACT_KIND = "learning-pack-v1"

export interface InstalledLearningPackScope {
	readonly packId: string
	readonly courseId: string
	readonly edition: LearningPackEdition
	readonly moduleId: string
}

export interface InstalledLearningPackProvenance {
	readonly sourceCommit: string
	readonly buildKind: string
}

export interface InstalledLearningPackArtifact {
	readonly scope: InstalledLearningPackScope
	readonly installationRoot: string
	readonly version: string
	/** null when provenance/provenance.json is missing or malformed: a badge omission, not a load failure. */
	readonly provenance: InstalledLearningPackProvenance | null
}

export function parseInstalledLearningPackScope(value: unknown): InstalledLearningPackScope | null {
	if (!value || typeof value !== "object") return null
	const candidate = value as Record<string, unknown>
	if (
		typeof candidate.packId !== "string" ||
		typeof candidate.courseId !== "string" ||
		typeof candidate.moduleId !== "string" ||
		(candidate.edition !== "student" && candidate.edition !== "instructor")
	) {
		return null
	}
	return {
		packId: candidate.packId,
		courseId: candidate.courseId,
		edition: candidate.edition,
		moduleId: candidate.moduleId,
	}
}

export function defaultLearningPackRoot(): string {
	return process.env.AIHYDRO_LEARNING_PACK_ROOT || aihydroPath("learning-packs")
}

export function containedBy(candidate: string, parent: string): boolean {
	const relative = path.relative(parent, candidate)
	return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative))
}

/**
 * OS-generated junk the file manager may drop into an installation directory. These carry no
 * code the module can load, so they are ignored when checking for undeclared files:
 * `.DS_Store` (macOS), `Thumbs.db` / `desktop.ini` (Windows) and `._*` AppleDouble files.
 * Any other undeclared file still fails verification.
 */
export function isIgnoredOsJunk(relativePath: string): boolean {
	const name = relativePath.split("/").pop() ?? ""
	return name === ".DS_Store" || name === "Thumbs.db" || name === "desktop.ini" || name.startsWith("._")
}

async function listFiles(directory: string, base = directory): Promise<string[]> {
	const out: string[] = []
	for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
		const full = path.join(directory, entry.name)
		if (entry.isDirectory()) out.push(...(await listFiles(full, base)))
		else if (entry.isFile()) out.push(path.relative(base, full).split(path.sep).join("/"))
		else out.push(`${path.relative(base, full).split(path.sep).join("/")}\u0000non-regular`)
	}
	return out
}

export type PackIntegrity = { ok: true } | { ok: false; reason: string }

/**
 * Re-verify an installed pack at load time, not only at install: every checksummed file
 * must still hash to its signed value, the Ed25519 signature must still verify, the
 * signer must be the one recorded at install, and no undeclared file may live in the
 * installation directory (an unlisted script would load unsigned code under a signed name;
 * OS junk files are ignored, see isIgnoredOsJunk). A failure carries a human-readable reason.
 */
export async function checkInstalledLearningPack(
	installation: string,
	recorded: InstalledLearningPackVersion,
): Promise<PackIntegrity> {
	try {
		const present = await listFiles(installation)
		const files = new Map<string, Uint8Array>()
		for (const relative of present) {
			if (relative.includes("\u0000"))
				return { ok: false, reason: `unexpected non-regular entry ${relative.split("\u0000")[0]}` }
			if (isIgnoredOsJunk(relative)) continue
			files.set(relative, await fs.readFile(path.join(installation, ...relative.split("/"))))
		}
		const manifestBytes = files.get("pack.json")
		if (!manifestBytes) return { ok: false, reason: "pack.json is missing" }
		const range = (JSON.parse(Buffer.from(manifestBytes).toString("utf8")) as { compatibility?: { aiHydro?: string } })
			.compatibility?.aiHydro
		const version = range ? minVersion(range)?.version : undefined
		if (!version) return { ok: false, reason: "pack compatibility range is unreadable" }
		const verified = validateLearningPackFiles(files, { aiHydroVersion: version })
		if (verified.status !== "valid" || !verified.verified) {
			return { ok: false, reason: verified.diagnostics[0]?.message ?? "pack contents no longer match the signed checksums" }
		}
		if (verified.verified.signerFingerprint !== recorded.signerFingerprint) {
			return { ok: false, reason: "the signer differs from the one recorded at install" }
		}
		return { ok: true }
	} catch (error) {
		return { ok: false, reason: error instanceof Error ? error.message : "installation could not be read" }
	}
}

export async function verifyInstalledLearningPack(
	installation: string,
	recorded: InstalledLearningPackVersion,
): Promise<boolean> {
	return (await checkInstalledLearningPack(installation, recorded)).ok
}

function activeRoot(root: string, active: InstalledLearningPackVersion): string {
	return path.resolve(learningPackStoragePaths(root).root, ...active.relativePath.split("/"))
}

/**
 * Best-effort read of the pack's own provenance/provenance.json for chrome
 * display (edition/version/source-commit chip). Deliberately tolerant: a
 * missing or malformed file just omits the detail and never blocks the module.
 * Signature and integrity were already verified before this runs; this is
 * redisplay, not re-verification.
 */
async function readProvenance(installationRoot: string): Promise<InstalledLearningPackProvenance | null> {
	try {
		const raw = JSON.parse(await fs.readFile(path.join(installationRoot, "provenance", "provenance.json"), "utf8")) as Record<
			string,
			unknown
		>
		const { sourceCommit, buildKind } = raw
		if (typeof sourceCommit !== "string" || typeof buildKind !== "string" || !sourceCommit || !buildKind) {
			return null
		}
		return { sourceCommit, buildKind }
	} catch {
		return null
	}
}

async function realpathOr(candidate: string): Promise<string> {
	try {
		return await fs.realpath(candidate)
	} catch {
		return path.resolve(candidate)
	}
}

export type InstalledPackStatus =
	| { kind: "verified"; artifact: InstalledLearningPackArtifact }
	/** The file lives in a pack installation but is not trustworthy; `reason` is for the user. */
	| { kind: "failed"; packId: string; reason: string }
	| { kind: "none" }

export async function resolveInstalledLearningPackStatus(
	filePath: string,
	root = defaultLearningPackRoot(),
	options: { verifyIntegrity?: boolean } = {},
): Promise<InstalledPackStatus> {
	// Symlink-safe: compare real paths so a link placed inside (or pointing into) the
	// pack store cannot make a foreign file look like a pack module.
	const resolvedFile = await realpathOr(filePath)
	let registry
	try {
		registry = await loadLearningPackRegistry(root)
	} catch {
		return { kind: "none" }
	}
	for (const [packId, record] of Object.entries(registry.packs)) {
		const installation = await realpathOr(activeRoot(root, record.active))
		if (!containedBy(resolvedFile, installation)) continue
		try {
			// Trust decisions always verify; only unit fixtures with synthetic installs opt out.
			if (options.verifyIntegrity !== false) {
				const integrity = await checkInstalledLearningPack(installation, record.active)
				if (!integrity.ok) return { kind: "failed", packId, reason: integrity.reason }
			}
			const course = JSON.parse(await fs.readFile(path.join(installation, "course.json"), "utf8")) as LearningPackCourse
			const module = course.modules.find((entry) => path.resolve(installation, ...entry.path.split("/")) === resolvedFile)
			if (!module) return { kind: "none" }
			return {
				kind: "verified",
				artifact: Object.freeze({
					installationRoot: installation,
					version: record.active.version,
					provenance: await readProvenance(installation),
					scope: Object.freeze({
						packId,
						courseId: record.active.courseId,
						edition: record.active.edition,
						moduleId: module.id,
					}),
				}),
			}
		} catch {
			return { kind: "none" }
		}
	}
	return { kind: "none" }
}

/** macOS OS-owned aliases: the spelled prefix and the real prefix it resolves to. Not user-writable. */
const MACOS_ALIAS_PREFIXES: readonly (readonly [string, string])[] = [
	["/var", "/private/var"],
	["/tmp", "/private/tmp"],
	["/etc", "/private/etc"],
]

/** A Windows 8.3 short name as the filesystem generates it (`RUNNER~1`, `PROGRA~1`, `FILE~1.TXT`). */
const WINDOWS_SHORT_NAME = /^[^.~\\/]{1,6}~\d+(\.[^.\\/]{0,3})?$/

/**
 * The installation root spelled the way the pack store spells its documents, but only when the two spellings
 * differ by something the OS itself produces and not by a link a user could create:
 * - macOS: the `/var`, `/tmp`, `/etc` aliases of `/private/...`;
 * - Windows: 8.3 short names (a temporary directory under `C:\Users\RUNNER~1`) and letter case.
 *
 * `installationRoot` is a real path while the document path the shell serves is spelled through the alias, and
 * the webview grants resource access by comparing path text. A root that does not textually contain the
 * document makes every module directory a root of its own (see pruneNestedRoots) and reloads the Studio shell
 * once per module. Any other difference (a user-writable link, a link inside the pack) returns undefined: such
 * a spelling could be retargeted later, so only the real root is granted. Callers must also re-check
 * `spelledRootStillResolves` whenever the roots are computed.
 *
 * `spelledFile` is the document path as spelled by the pack store; only the Windows case needs it.
 */
export function osAliasSpelling(
	installationRoot: string,
	spelledFile?: string,
	platform: NodeJS.Platform = process.platform,
): string | undefined {
	if (platform === "darwin") {
		for (const [alias, real] of MACOS_ALIAS_PREFIXES) {
			if (installationRoot === real || installationRoot.startsWith(`${real}/`)) {
				return alias + installationRoot.slice(real.length)
			}
		}
		return undefined
	}
	if (platform === "win32" && spelledFile) {
		const win = path.win32
		const real = win.resolve(installationRoot).split(win.sep).filter(Boolean)
		const spelled = win.resolve(spelledFile).split(win.sep).filter(Boolean)
		if (spelled.length <= real.length) return undefined
		const head = spelled.slice(0, real.length)
		const sameDepth = head.every(
			(segment, index) => segment.toLowerCase() === real[index].toLowerCase() || WINDOWS_SHORT_NAME.test(segment),
		)
		if (!sameDepth) return undefined
		const root = win.resolve(`${head[0]}${win.sep}`, ...head.slice(1))
		return root === win.resolve(installationRoot) ? undefined : root
	}
	return undefined
}

/** True while `spelledRoot` still resolves to exactly `installationRoot` (checked at use, never cached). */
export function spelledRootStillResolves(spelledRoot: string, installationRoot: string): boolean {
	try {
		return fsSync.realpathSync.native(spelledRoot) === installationRoot
	} catch {
		return false
	}
}

export async function resolveInstalledLearningPackArtifact(
	filePath: string,
	root = defaultLearningPackRoot(),
	options: { verifyIntegrity?: boolean } = {},
): Promise<InstalledLearningPackArtifact | null> {
	const status = await resolveInstalledLearningPackStatus(filePath, root, options)
	return status.kind === "verified" ? status.artifact : null
}

export async function resolveInstalledLearningPackScope(
	filePath: string,
	root = defaultLearningPackRoot(),
	options: { verifyIntegrity?: boolean } = {},
): Promise<InstalledLearningPackScope | null> {
	return (await resolveInstalledLearningPackArtifact(filePath, root, options))?.scope ?? null
}

export function learningPackArtifactMetadata(
	scope: InstalledLearningPackScope,
	provenanceInfo?: { version?: string; provenance?: InstalledLearningPackProvenance | null },
): Readonly<Record<string, string>> {
	return Object.freeze({
		artifactKind: LEARNING_PACK_ARTIFACT_KIND,
		learningPackId: scope.packId,
		learningPackCourseId: scope.courseId,
		learningPackEdition: scope.edition,
		learningPackModuleId: scope.moduleId,
		...(provenanceInfo?.version ? { learningPackVersion: provenanceInfo.version } : {}),
		...(provenanceInfo?.provenance
			? {
					learningPackSourceCommit: provenanceInfo.provenance.sourceCommit,
					learningPackBuildKind: provenanceInfo.provenance.buildKind,
				}
			: {}),
	})
}

function scopedKey(kind: "progress" | "controls", values: readonly string[]): string {
	const digest = createHash("sha256")
		.update(JSON.stringify([kind, ...values]), "utf8")
		.digest("hex")
	return `learning-pack-v1-${kind}-${digest}`
}

export function learningPackProgressKey(scope: Pick<InstalledLearningPackScope, "packId" | "courseId" | "edition">): string {
	return scopedKey("progress", [scope.packId, scope.courseId, scope.edition])
}

export function learningPackControlsKey(scope: InstalledLearningPackScope): string {
	return scopedKey("controls", [scope.packId, scope.courseId, scope.edition, scope.moduleId])
}

export async function resolveActiveLearningPackEntry(
	root: string,
	packId: string,
): Promise<{ readonly filePath: string; readonly title: string; readonly scope: InstalledLearningPackScope }> {
	return resolveActiveLearningPackLaunch(root, packId)
}

export async function resolveActiveLearningPackLaunch(
	root: string,
	packId: string,
	preferredModuleId?: string | null,
): Promise<{ readonly filePath: string; readonly title: string; readonly scope: InstalledLearningPackScope }> {
	const record = (await loadLearningPackRegistry(root)).packs[packId]
	if (!record) throw new Error(`Pack ${packId} is not installed`)
	const installation = activeRoot(root, record.active)
	const manifest = JSON.parse(await fs.readFile(path.join(installation, "pack.json"), "utf8")) as {
		entryModuleId: string
	}
	const course = JSON.parse(await fs.readFile(path.join(installation, "course.json"), "utf8")) as LearningPackCourse
	const module =
		course.modules.find((entry) => entry.id === preferredModuleId) ??
		course.modules.find((entry) => entry.id === manifest.entryModuleId)
	if (!module) throw new Error(`Pack ${packId} entry module is missing from course.json`)
	return Object.freeze({
		filePath: path.resolve(installation, ...module.path.split("/")),
		title: module.title,
		scope: Object.freeze({
			packId,
			courseId: record.active.courseId,
			edition: record.active.edition,
			moduleId: module.id,
		}),
	})
}
