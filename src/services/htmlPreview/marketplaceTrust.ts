/**
 * Decides whether an installed marketplace file may run (ADR-010 Amendment 1, step 2). Host-side only.
 *
 * A file under ~/.aihydro/modules or ~/.aihydro/courses is trusted to run only when BOTH hold:
 *   (a) its on-disk bytes still equal the index sha256 recorded at install, and
 *   (b) the learner consented for that course/module id AND its current `content_sha256`.
 * Anything else is read-only. No hash recorded means "unverifiable", never "trusted".
 */

import * as fs from "node:fs/promises"
import * as path from "node:path"
import type { MarketplaceTrustInfo } from "@shared/artifactTrust"
import { sha256Hex } from "./marketplaceIndex"
import {
	type CourseRegistryEntry,
	type ModuleRegistryEntry,
	readCourseRegistry,
	readModuleRegistry,
	writeCourseRegistry,
	writeModuleRegistry,
} from "./moduleRegistry"

export interface MarketplaceRegistries {
	modules: Record<string, ModuleRegistryEntry>
	courses: Record<string, CourseRegistryEntry>
}

export async function readMarketplaceRegistries(): Promise<MarketplaceRegistries> {
	return { modules: await readModuleRegistry(), courses: await readCourseRegistry() }
}

async function realpathOr(candidate: string): Promise<string> {
	try {
		return await fs.realpath(candidate)
	} catch {
		return path.resolve(candidate)
	}
}

export interface MarketplaceEvaluation {
	info: MarketplaceTrustInfo
	/** sha256 the on-disk/served bytes must equal (from the index at install), when recorded. */
	expectedSha256?: string
}

/**
 * Evaluate one installed file. `registries` and `bytes` are injectable for tests; by default the
 * registries are read from disk and the file is read from `fsPath`.
 */
export async function evaluateMarketplaceFile(
	fsPath: string,
	opts: { registries?: MarketplaceRegistries; bytes?: Uint8Array } = {},
): Promise<MarketplaceEvaluation> {
	const registries = opts.registries ?? (await readMarketplaceRegistries())
	const resolved = await realpathOr(fsPath)
	let entry: ModuleRegistryEntry | undefined
	for (const candidate of Object.values(registries.modules)) {
		if (candidate?.localPath && (await realpathOr(candidate.localPath)) === resolved) {
			entry = candidate
			break
		}
	}
	const unverifiable = (kind: "course" | "module", id: string, title: string): MarketplaceEvaluation => ({
		info: { state: "unverifiable", scope: kind, scopeId: id, title },
	})
	if (!entry) {
		return unverifiable("module", "", "")
	}

	const course = entry.courseId ? registries.courses[entry.courseId] : undefined
	const scope: "course" | "module" = entry.courseId ? "course" : "module"
	const scopeId = entry.courseId ?? entry.id
	const title = entry.title
	// Course members are checked against the hash the course install recorded; standalone modules against their own.
	const expected = entry.courseId ? course?.moduleSha256?.[entry.id] : entry.indexSha256
	const contentSha256 = entry.courseId ? course?.contentSha256 : entry.contentSha256
	const consent = entry.courseId ? course?.consent : entry.consent
	if (!expected || !contentSha256 || (entry.courseId && !course)) {
		return unverifiable(scope, scopeId, title)
	}

	let bytes = opts.bytes
	if (!bytes) {
		try {
			bytes = await fs.readFile(resolved)
		} catch {
			return { info: { state: "tampered", scope, scopeId, title, contentSha256 }, expectedSha256: expected }
		}
	}
	if (sha256Hex(bytes) !== expected) {
		return { info: { state: "tampered", scope, scopeId, title, contentSha256 }, expectedSha256: expected }
	}
	const state = !consent ? "needs-consent" : consent.contentSha256 === contentSha256 ? "consented" : "reconsent"
	return { info: { state, scope, scopeId, title, contentSha256 }, expectedSha256: expected }
}

/** Persist consent on the existing registry entry (course entry for course members, module entry otherwise). */
export async function recordMarketplaceConsent(info: MarketplaceTrustInfo): Promise<void> {
	if (!info.contentSha256) {
		throw new Error("no content hash to bind consent to")
	}
	const consent = { contentSha256: info.contentSha256, at: new Date().toISOString() }
	if (info.scope === "course") {
		const courses = await readCourseRegistry()
		const entry = courses[info.scopeId]
		if (!entry) throw new Error("course is not installed")
		entry.consent = consent
		await writeCourseRegistry(courses)
	} else {
		const modules = await readModuleRegistry()
		const entry = modules[info.scopeId]
		if (!entry) throw new Error("module is not installed")
		entry.consent = consent
		await writeModuleRegistry(modules)
	}
}

export async function clearMarketplaceConsent(info: MarketplaceTrustInfo): Promise<void> {
	if (info.scope === "course") {
		const courses = await readCourseRegistry()
		if (courses[info.scopeId]?.consent) {
			delete courses[info.scopeId].consent
			await writeCourseRegistry(courses)
		}
	} else {
		const modules = await readModuleRegistry()
		if (modules[info.scopeId]?.consent) {
			delete modules[info.scopeId].consent
			await writeModuleRegistry(modules)
		}
	}
}
