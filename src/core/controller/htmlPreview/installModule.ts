import { aihydroPath } from "@shared/aihydro/aihydroHome"
import type { InstallModuleRequest, InstallModuleResponse } from "@shared/proto/cline/html_preview"
import { InstallModuleResponse as InstallModuleResponseProto } from "@shared/proto/cline/html_preview"
import * as fs from "fs/promises"
import * as path from "path"
import { sha256Hex } from "@/services/htmlPreview/marketplaceIndex"
import type { ModuleRegistryEntry } from "@/services/htmlPreview/moduleRegistry"
import { MarketplaceRecognitionService } from "@/services/recognition/MarketplaceRecognitionService"
import type { Controller } from "../index"
import { fetchIndexHashes, fetchVerifiedBytes } from "./marketplaceFetch"
import { assertTrustedModuleContentUrl, MAX_MODULE_BYTES, resolveContainedInstallDir } from "./marketplaceUrlAllowlist"

export async function installModule(controller: Controller, request: InstallModuleRequest): Promise<InstallModuleResponse> {
	const { moduleId, downloadUrl, title, version } = request
	try {
		assertTrustedModuleContentUrl(downloadUrl, "installModule downloadUrl")
		const modulesDir = resolveContainedInstallDir(aihydroPath("modules"), moduleId, "installModule moduleId")
		await fs.mkdir(modulesDir, { recursive: true })
		const localPath = path.join(modulesDir, "module.html")

		// Verify the exact bytes against the index hash (when the index has one) before anything is
		// written. No hash for this URL: installed, but it stays read-only.
		const { bytes, verifiedSha256, hashes } = await fetchVerifiedBytes(
			downloadUrl,
			"installModule downloadUrl",
			MAX_MODULE_BYTES,
			() => fetchIndexHashes("modules", moduleId),
		)
		await fs.writeFile(localPath, bytes)
		const sha256 = sha256Hex(bytes)

		// Register in installed.json
		const registryPath = aihydroPath("modules", "installed.json")
		let registry: Record<string, ModuleRegistryEntry> = {}
		try {
			registry = JSON.parse(await fs.readFile(registryPath, "utf-8"))
		} catch {
			// registry doesn't exist yet — start fresh
		}
		const previous = registry[moduleId]
		registry[moduleId] = {
			id: moduleId,
			title,
			localPath,
			installedAt: new Date().toISOString(),
			version,
			sha256,
			// Recorded only when the bytes were verified. A stale consent from an earlier version is kept
			// on purpose: it no longer matches contentSha256, so the learner is asked again ("updated").
			...(verifiedSha256 && hashes ? { indexSha256: verifiedSha256, contentSha256: hashes.contentSha256 } : {}),
			...(previous?.consent ? { consent: previous.consent } : {}),
		}
		await fs.writeFile(registryPath, JSON.stringify(registry, null, 2))

		// Open in preview
		const { PreviewHtmlRequest } = await import("@shared/proto/cline/html_preview")
		const { previewHtml } = await import("@core/controller/htmlPreview/previewHtml")
		await previewHtml(controller, PreviewHtmlRequest.create({ htmlContent: "", title, filePath: localPath }))
		void MarketplaceRecognitionService.recordEvent({
			marketplace: "modules",
			itemId: moduleId,
			eventType: "install",
			source: "ui",
		})

		return InstallModuleResponseProto.create({ moduleId, localPath, success: true })
	} catch (error) {
		const msg = error instanceof Error ? error.message : "Install failed"
		return InstallModuleResponseProto.create({ moduleId, localPath: "", success: false, error: msg })
	}
}
