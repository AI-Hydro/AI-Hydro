/**
 * Decides whether an installed marketplace file may run (ADR-010 Amendment 1, step 2). Host-side only.
 *
 * A file under ~/.aihydro/modules or ~/.aihydro/courses is trusted to run only when BOTH hold:
 *   (a) its on-disk bytes still equal the index sha256 recorded at install, and
 *   (b) the learner consented for that course/module id AND its current `content_sha256`.
 * Both the recorded hash and the consent come from host storage (MarketplaceTrustStore, i.e. the
 * extension's globalState), never from a file under ~/.aihydro: the agent's file tools can write
 * there. The scope is derived from the file's path, so a forged registry entry cannot name one.
 * No record means "unverifiable", never "trusted".
 */

import * as fs from "node:fs/promises"
import * as path from "node:path"
import { aihydroHome } from "@shared/aihydro/aihydroHome"
import type { MarketplaceTrustInfo } from "@shared/artifactTrust"
import { containedBy } from "@/services/artifact-preview/artifactTrust"
import { sha256Hex } from "./marketplaceIndex"
import { getActiveMarketplaceTrustStore, type MarketplaceTrustStore, scopeKey } from "./marketplaceTrustStore"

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
 * Which course/module a file belongs to, from where it sits:
 *   <home>/modules/<moduleId>/module.html            -> module scope
 *   <home>/courses/<courseId>/<moduleId>/module.html  -> course scope
 */
export async function marketplaceScopeOf(
	fsPath: string,
	aihydroDir = aihydroHome(),
): Promise<{ scope: "course" | "module"; scopeId: string; memberId: string } | undefined> {
	const resolved = await realpathOr(fsPath)
	const modulesRoot = await realpathOr(path.join(aihydroDir, "modules"))
	const coursesRoot = await realpathOr(path.join(aihydroDir, "courses"))
	if (containedBy(resolved, modulesRoot)) {
		const parts = path.relative(modulesRoot, resolved).split(path.sep)
		return parts.length === 2 && parts[1] === "module.html"
			? { scope: "module", scopeId: parts[0], memberId: parts[0] }
			: undefined
	}
	if (containedBy(resolved, coursesRoot)) {
		const parts = path.relative(coursesRoot, resolved).split(path.sep)
		return parts.length === 3 && parts[2] === "module.html"
			? { scope: "course", scopeId: parts[0], memberId: parts[1] }
			: undefined
	}
	return undefined
}

/**
 * Evaluate one installed file. `store`, `bytes` and `aihydroDir` are injectable for tests; by default
 * the host store is used and the file is read from `fsPath`.
 */
export async function evaluateMarketplaceFile(
	fsPath: string,
	opts: { store?: MarketplaceTrustStore; bytes?: Uint8Array; aihydroDir?: string } = {},
): Promise<MarketplaceEvaluation> {
	const where = await marketplaceScopeOf(fsPath, opts.aihydroDir)
	const store = opts.store ?? getActiveMarketplaceTrustStore()
	const base = { scope: where?.scope ?? "module", scopeId: where?.scopeId ?? "", title: where?.memberId ?? "" } as const
	const unverifiable: MarketplaceEvaluation = { info: { state: "unverifiable", ...base } }
	if (!where || !store) {
		return unverifiable
	}
	const record = store.read(scopeKey(where.scope, where.scopeId))
	const expected = record?.files?.[where.memberId]
	const contentSha256 = record?.contentSha256
	if (!record || !expected || !contentSha256) {
		return unverifiable
	}

	let bytes = opts.bytes
	if (!bytes) {
		try {
			bytes = await fs.readFile(await realpathOr(fsPath))
		} catch {
			return { info: { state: "tampered", ...base, contentSha256 }, expectedSha256: expected }
		}
	}
	if (sha256Hex(bytes) !== expected) {
		return { info: { state: "tampered", ...base, contentSha256 }, expectedSha256: expected }
	}
	const consent = record.consent
	const state = !consent ? "needs-consent" : consent.contentSha256 === contentSha256 ? "consented" : "reconsent"
	return { info: { state, ...base, contentSha256 }, expectedSha256: expected }
}

/** Persist consent in host storage, bound to the scope's current `content_sha256`. */
export async function recordMarketplaceConsent(
	info: MarketplaceTrustInfo,
	store = getActiveMarketplaceTrustStore(),
): Promise<void> {
	if (!info.contentSha256 || !store) {
		throw new Error("no verified install to bind consent to")
	}
	await store.recordConsent(scopeKey(info.scope, info.scopeId), info.contentSha256)
}

export async function clearMarketplaceConsent(
	info: MarketplaceTrustInfo,
	store = getActiveMarketplaceTrustStore(),
): Promise<void> {
	await store?.clearConsent(scopeKey(info.scope, info.scopeId))
}
