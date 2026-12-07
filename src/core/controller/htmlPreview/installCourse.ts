import { aihydroPath } from "@shared/aihydro/aihydroHome"
import type { InstallCourseRequest, InstallCourseResponse } from "@shared/proto/cline/html_preview"
import { InstallCourseResponse as InstallCourseResponseProto } from "@shared/proto/cline/html_preview"
import * as fs from "fs/promises"
import * as path from "path"
import { type IndexHashes, sha256Hex } from "@/services/htmlPreview/marketplaceIndex"
import { getActiveMarketplaceTrustStore, scopeKey } from "@/services/htmlPreview/marketplaceTrustStore"
import {
	type CourseRegistryEntry,
	type ModuleRegistryEntry,
	readCourseRegistry,
	writeCourseRegistry,
} from "@/services/htmlPreview/moduleRegistry"
import { MarketplaceRecognitionService } from "@/services/recognition/MarketplaceRecognitionService"
import type { Controller } from "../index"
import {
	fetchIndexLookup,
	fetchVerifiedBytes,
	type IndexLookup,
	MarketplaceIndexStaleError,
	notifyReadOnlyInstall,
} from "./marketplaceFetch"
import {
	assertTrustedModuleContentUrl,
	MAX_MANIFEST_BYTES,
	MAX_MODULE_BYTES,
	resolveContainedInstallDir,
	sanitizeMarketplaceId,
} from "./marketplaceUrlAllowlist"

/**
 * Install a whole course: fetch the course.json manifest, download every member
 * module to a self-contained course directory under ~/.aihydro/courses/<courseId>,
 * register each module in installed.json (tagged with courseId), then open the
 * entry module so the course runtime (useCourse) walks up to course.json and
 * renders the navigator + progress.
 */
export async function installCourse(controller: Controller, request: InstallCourseRequest): Promise<InstallCourseResponse> {
	const { courseId, manifestUrl } = request
	try {
		if (!manifestUrl) throw new Error("Missing course manifest URL")
		assertTrustedModuleContentUrl(manifestUrl, "installCourse manifestUrl")

		// 1. Fetch the course manifest as raw bytes and check them against the index hash (when the
		// index lists one for this exact URL) before parsing. The index is read once and re-read only on a retry.
		let indexHashes: IndexHashes | undefined
		let indexLoaded = false
		let lookup: IndexLookup = { status: "no-hashes" }
		const loadHashes = async (refresh: boolean) => {
			if (!indexLoaded || refresh) {
				lookup = await fetchIndexLookup("courses", courseId)
				indexHashes = lookup.hashes
				indexLoaded = true
			}
			return indexHashes
		}
		const manifestFetch = await fetchVerifiedBytes(manifestUrl, "installCourse manifestUrl", MAX_MANIFEST_BYTES, loadHashes)
		const manifest = JSON.parse(manifestFetch.bytes.toString("utf-8"))
		// Consent binds to the index content_sha256, so every file must have verified (all-or-nothing).
		let allVerified = Boolean(manifestFetch.verifiedSha256)
		const moduleSha256: Record<string, string> = {}
		const resolvedCourseId = String(manifest.courseId || manifest.course_id || courseId || "")
		if (!resolvedCourseId) throw new Error("Course manifest has no courseId")
		// The hashes and the consent are looked up by the id the learner picked; a manifest that names a
		// different course must not be installed under (or verified as) that id.
		if (courseId && resolvedCourseId !== courseId) {
			throw new Error(`Course manifest id "${resolvedCourseId}" does not match the requested course "${courseId}"`)
		}

		const courseDir = resolveContainedInstallDir(aihydroPath("courses"), resolvedCourseId, "installCourse courseId")
		await fs.mkdir(courseDir, { recursive: true })

		// Drop module entries whose id is not a plain path segment. The id names a
		// directory and the (rewritten) manifest path is later resolved from the
		// course root, so an unsafe entry must not survive into course.json.
		const modules: any[] = (Array.isArray(manifest.modules) ? manifest.modules : []).filter((m: any) => {
			try {
				sanitizeMarketplaceId(String(m?.id || m?.moduleId || m?.module_id || ""), "installCourse moduleId")
				return true
			} catch (err) {
				console.warn("[installCourse] dropping module with unsafe id:", err)
				return false
			}
		})
		manifest.modules = modules
		if (modules.length === 0) throw new Error("Course manifest has no modules")

		// 2. Load the module registry once.
		const registryPath = aihydroPath("modules", "installed.json")
		let registry: Record<string, ModuleRegistryEntry> = {}
		try {
			registry = JSON.parse(await fs.readFile(registryPath, "utf-8"))
		} catch {
			// fresh registry
		}
		const courseVersion = String(manifest.version || "0.1.0")
		const moduleVersions: Record<string, string> = {}

		// 3. Download each module into the course directory. We NORMALIZE the
		// on-disk layout to "<moduleId>/module.html" (ignoring any "../" in the
		// manifest path) so the install is self-contained and can't escape the
		// course directory, then rewrite the manifest paths to match so the
		// runtime resolves modules correctly from courseRoot.
		let installed = 0
		const manifestBase = manifestUrl.slice(0, manifestUrl.lastIndexOf("/") + 1)
		for (const m of modules) {
			const moduleId = String(m.id || m.moduleId || m.module_id || "")
			if (!moduleId) continue
			const manifestPath = String(m.path || `${moduleId}/module.html`)
			const downloadUrl = String(m.downloadUrl || m.download_url || manifestBase + manifestPath)
			if (!downloadUrl) continue
			const relPath = `${moduleId}/module.html`
			try {
				assertTrustedModuleContentUrl(downloadUrl, `installCourse module ${moduleId} downloadUrl`)
				const fetched = await fetchVerifiedBytes(
					downloadUrl,
					`installCourse module ${moduleId} downloadUrl`,
					MAX_MODULE_BYTES,
					loadHashes,
				)
				if (fetched.verifiedSha256) {
					moduleSha256[moduleId] = fetched.verifiedSha256
				} else {
					allVerified = false
				}
				const dest = path.join(courseDir, relPath)
				await fs.mkdir(path.dirname(dest), { recursive: true })
				await fs.writeFile(dest, fetched.bytes)
				// Rewrite the manifest entry to the normalized, contained path.
				m.path = relPath
				const moduleVersion = String(m.version || courseVersion)
				moduleVersions[moduleId] = moduleVersion
				registry[moduleId] = {
					id: moduleId,
					title: String(m.title || moduleId),
					localPath: dest,
					installedAt: new Date().toISOString(),
					courseId: resolvedCourseId,
					version: moduleVersion,
					sha256: sha256Hex(fetched.bytes),
					...(fetched.verifiedSha256 ? { indexSha256: fetched.verifiedSha256 } : {}),
				}
				installed++
			} catch (err) {
				// A hash mismatch aborts the whole install: never leave a half-verified course behind.
				if (err instanceof MarketplaceIndexStaleError) throw err
				allVerified = false
				console.warn(`[installCourse] failed to download module ${moduleId}:`, err)
			}
		}

		if (installed === 0) throw new Error("No modules could be downloaded for this course")

		// 4. Persist the (path-normalized) course.json so the runtime resolves paths.
		await fs.writeFile(path.join(courseDir, "course.json"), JSON.stringify(manifest, null, 2), "utf-8")
		// A clean profile has no ~/.aihydro/modules yet (installModule creates it; a first course install must too).
		await fs.mkdir(path.dirname(registryPath), { recursive: true })
		await fs.writeFile(registryPath, JSON.stringify(registry, null, 2))

		// Record the course-level install (version + per-module versions) so the
		// marketplace can detect when a newer course version ships.
		const courseRegistry = await readCourseRegistry()
		const courseEntry: CourseRegistryEntry = {
			courseId: resolvedCourseId,
			version: courseVersion,
			installedAt: new Date().toISOString(),
			moduleVersions,
			// Display only. The hashes the host trusts, and any consent, go to host storage below.
			...(allVerified && installed === modules.length && indexHashes
				? { contentSha256: (indexHashes as IndexHashes).contentSha256 }
				: {}),
		}
		courseRegistry[resolvedCourseId] = courseEntry
		await writeCourseRegistry(courseRegistry)

		// Trusted hashes into host storage (globalState), recorded only when the manifest and every member
		// verified against the index and all members installed; otherwise the course stays read-only. An
		// earlier consent is kept but only applies while it equals the new content_sha256 (re-consent on update).
		const finalHashes = indexHashes as IndexHashes | undefined
		const fullyVerified = allVerified && installed === modules.length ? finalHashes : undefined
		await getActiveMarketplaceTrustStore()?.recordInstall(
			scopeKey("course", resolvedCourseId),
			fullyVerified ? { contentSha256: fullyVerified.contentSha256, files: moduleSha256 } : undefined,
		)
		if (!fullyVerified) notifyReadOnlyInstall(lookup.status, "course")

		// 5. Open the entry module — useCourse will discover course.json from here.
		const entry = modules[0]
		const entryModuleId = String(entry.id || entry.moduleId || entry.module_id || "")
		// Always the normalized layout used at download time, never a manifest-supplied path.
		const entryPath = path.join(courseDir, entryModuleId, "module.html")
		const { PreviewHtmlRequest } = await import("@shared/proto/cline/html_preview")
		const { previewHtml } = await import("@core/controller/htmlPreview/previewHtml")
		await previewHtml(
			controller,
			PreviewHtmlRequest.create({ htmlContent: "", title: String(entry.title || entryModuleId), filePath: entryPath }),
		)

		void MarketplaceRecognitionService.recordEvent({
			marketplace: "courses",
			itemId: resolvedCourseId,
			eventType: "install",
			source: "ui",
		})

		return InstallCourseResponseProto.create({
			courseId: resolvedCourseId,
			success: true,
			modulesInstalled: installed,
			entryModuleId,
		})
	} catch (error) {
		const msg = error instanceof Error ? error.message : "Course install failed"
		return InstallCourseResponseProto.create({ courseId, success: false, modulesInstalled: 0, entryModuleId: "", error: msg })
	}
}
