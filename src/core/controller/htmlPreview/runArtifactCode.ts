import { isTrustedArtifactSource } from "@shared/artifactTrust"
import { ArtifactCodeLanguage, type RunArtifactCodeRequest, RunArtifactCodeResponse } from "@shared/proto/cline/html_preview"
import { executionDenialMessage } from "@/services/artifact-preview/artifactTrust"
import { mapRunResultToOutputs } from "@/services/artifact-preview/mapRunResultToOutputs"
import { executeWorkspacePython } from "@/services/artifact-preview/workspacePythonExecution"
import { head, MAX_RECORDED_CODE_CHARS, MAX_RECORDED_TRACEBACK_CHARS, tail } from "@/services/htmlPreview/cellRecord"
import type { Controller } from ".."
import { ensurePythonExecutionAllowed } from "./ensurePythonExecutionAllowed"
import { marketplaceRunGate } from "./marketplaceConsent"
import { noteCellImportFailure } from "@/services/artifact-preview/lessonPreflight"
import { getPreflightEnv } from "./preflightHost"

/**
 * Emit a PreviewEvent into the session service.  Non-fatal — never throws.
 */
function emitPreviewEvent(
	controller: Controller,
	kind: string,
	moduleId: string,
	cellId: string | undefined,
	payload: Record<string, unknown>,
): void {
	try {
		controller.previewSessionService.appendEvent({
			moduleId,
			cellId: cellId || undefined,
			kind,
			payloadJson: JSON.stringify(payload),
			source: "kernel",
		})
	} catch {
		/* non-fatal */
	}
}

/** Whether the host's own registry (built from the document's registered cells) knows this cell id. */
function isRegisteredCell(controller: Controller, moduleId: string, cellId: string): boolean {
	try {
		return Boolean(controller.previewSessionService.getSnapshot(moduleId)?.cells.some((c) => c.cellId === cellId))
	} catch {
		return false
	}
}

/**
 * Execute Python code in a persistent kernel for an HTML artifact preview.
 */
export async function runArtifactCode(controller: Controller, request: RunArtifactCodeRequest): Promise<RunArtifactCodeResponse> {
	const artifactId = request.artifactId?.trim() || ""
	const code = request.code ?? ""
	const profileId = request.profileId?.trim() || ""
	const cellId = request.cellId?.trim() || ""
	const moduleId = controller.resolvePreviewModuleId?.(artifactId) ?? artifactId

	if (request.language !== ArtifactCodeLanguage.ARTIFACT_CODE_LANGUAGE_PYTHON) {
		return RunArtifactCodeResponse.create({
			status: "error",
			error: "Only Python execution is supported in v1",
		})
	}

	if (!artifactId) {
		return RunArtifactCodeResponse.create({
			status: "error",
			error: "artifact_id is required. Refresh AI-Hydro Studio.",
		})
	}

	if (!code.trim()) {
		return RunArtifactCodeResponse.create({
			status: "error",
			error: "code is empty",
		})
	}

	const ref = controller.getArtifactPreviewService().get(artifactId)
	if (!ref) {
		return RunArtifactCodeResponse.create({
			status: "error",
			error: `Unknown artifact: ${artifactId}. Refresh AI-Hydro Studio.`,
		})
	}

	// Trust gate (before any prompt or kernel start): only a trusted document the
	// user has explicitly allowed may run Python. Static documents and unsigned
	// marketplace modules are refused here regardless of what the webview sent.
	if (!controller.getArtifactPreviewService().canExecute(artifactId)) {
		return RunArtifactCodeResponse.create({
			status: "denied",
			error: executionDenialMessage(
				ref.trustSource,
				isTrustedArtifactSource(ref.trustSource) ? "not-allowed" : "untrusted",
			),
		})
	}

	// Marketplace documents: re-verify the bytes and the consent on every run (no prompt here). The
	// course consent then stands in for the per-document Python prompt; workspace trust still applies.
	let coveredByConsent = false
	if (ref.trustSource === "marketplace") {
		const gate = await marketplaceRunGate(ref)
		if (gate !== "covered") {
			return RunArtifactCodeResponse.create({
				status: "denied",
				error: executionDenialMessage(ref.trustSource, gate === "changed-on-disk" ? "changed-on-disk" : "not-allowed"),
			})
		}
		coveredByConsent = true
	}

	const allowed = await ensurePythonExecutionAllowed({ coveredByConsent })
	if (!allowed) {
		return RunArtifactCodeResponse.create({
			status: "denied",
			error: "Python execution was denied. Trust the workspace, set aihydro.htmlPreview.pythonExecution to always, or click Allow when prompted.",
		})
	}

	// ── Phase 1: tell the agent a cell run is starting ───────────────────
	emitPreviewEvent(controller, "cell.run.started", moduleId, cellId || undefined, {
		cellId: cellId || undefined,
		moduleId,
		// The code the kernel runs, capped. The session records it as the cell's `source`.
		code: head(code, MAX_RECORDED_CODE_CHARS),
	})

	try {
		const svc = controller.getArtifactKernelService()
		const result = await executeWorkspacePython(svc, code, {
			artifactId,
			profileId: profileId || undefined,
			cellId: cellId || undefined,
		})
		const info = await svc.getInfoOrDefault(artifactId, profileId || undefined)
		const protoStatus = result.status === "ok" ? "success" : result.status === "interrupted" ? "interrupted" : result.status

		// ── Phase 1: emit outcome event ───────────────────────────────────
		if (result.status === "ok") {
			emitPreviewEvent(controller, "cell.run.completed", moduleId, cellId || undefined, {
				cellId: cellId || undefined,
				moduleId,
				stdout: result.stdout,
				stderr: result.stderr,
				resultRepr: result.resultRepr,
				truncated: result.truncated ?? false,
				executionCount: info.executionCount,
			})
		} else {
			// "error" or "interrupted" status reported by the kernel
			emitPreviewEvent(controller, "cell.error", moduleId, cellId || undefined, {
				cellId: cellId || undefined,
				moduleId,
				status: result.status,
				message: result.error ?? result.stderr ?? "Unknown kernel error",
				traceback: tail(result.error ?? result.stderr ?? "", MAX_RECORDED_TRACEBACK_CHARS),
				stdout: result.stdout,
				stderr: result.stderr,
			})
		}

		// A ModuleNotFoundError for a package this lesson declares: the host (not the webview) names it, so the
		// card can offer the install. An undeclared module is only the learner's or the lesson's own error.
		let missingRequirements: string[] = []
		if (result.status === "error" && result.missingModule && cellId && isRegisteredCell(controller, moduleId, cellId)) {
			try {
				missingRequirements = noteCellImportFailure(getPreflightEnv(controller), artifactId, result.missingModule)
			} catch {
				missingRequirements = []
			}
		}

		return RunArtifactCodeResponse.create({
			missingRequirements,
			stdout: result.stdout,
			stderr: result.stderr,
			status: protoStatus,
			error: result.error,
			resultRepr: result.resultRepr,
			imagesPngBase64: result.imagesPngBase64,
			cellId,
			executionCount: info.executionCount,
			outputs: mapRunResultToOutputs(result),
			truncated: result.truncated,
			provenanceId: result.provenanceId ?? "",
		})
	} catch (error) {
		const msg = error instanceof Error ? error.message : String(error)
		// ── Phase 1: emit caught exceptions as cell.error ─────────────────
		emitPreviewEvent(controller, "cell.error", moduleId, cellId || undefined, {
			cellId: cellId || undefined,
			moduleId,
			status: "error",
			message: msg,
		})
		return RunArtifactCodeResponse.create({
			status: "error",
			error: msg,
		})
	}
}
