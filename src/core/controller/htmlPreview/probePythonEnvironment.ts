import { type ProbePythonEnvironmentRequest, ProbePythonEnvironmentResponse } from "@shared/proto/cline/html_preview"
import type { Controller } from ".."
import { checkLessonRequirements } from "@/services/artifact-preview/lessonPreflight"
import { ensurePythonExecutionAllowed } from "./ensurePythonExecutionAllowed"
import { getPreflightEnv } from "./preflightHost"

export async function probePythonEnvironment(
	controller: Controller,
	request: ProbePythonEnvironmentRequest,
): Promise<ProbePythonEnvironmentResponse> {
	const allowed = await ensurePythonExecutionAllowed()
	if (!allowed) {
		return ProbePythonEnvironmentResponse.create({
			status: "denied",
			error: "Python execution was denied.",
		})
	}

	const artifactId = request.artifactId?.trim() || ""
	if (!artifactId) {
		return ProbePythonEnvironmentResponse.create({
			status: "error",
			error: "artifact_id is required for environment probe",
		})
	}

	// Same gate as running a cell: a static, unsigned or not-allowed document cannot start a kernel here either.
	if (!controller.getArtifactPreviewService().canExecute(artifactId)) {
		return ProbePythonEnvironmentResponse.create({
			status: "denied",
			error: "This document is not allowed to run Python.",
		})
	}

	try {
		// The packages are the lesson's own declarations (no fixed list), looked up in the interpreter the host has
		// selected; the profile id the webview sent is not used.
		const result = await checkLessonRequirements(getPreflightEnv(controller), artifactId, { refresh: true })
		if (result.state === "not_applicable" || result.state === "unchecked") {
			return ProbePythonEnvironmentResponse.create({
				status: "ok",
				stdout: result.message || "This lesson does not list any packages to check.",
			})
		}
		const missing = [...result.missingRequired, ...result.missingOptional]
		return ProbePythonEnvironmentResponse.create({
			status: "ok",
			stdout: JSON.stringify({ ok: result.missingRequired.length === 0, missing, interpreter: result.interpreterLabel }),
		})
	} catch (error) {
		const msg = error instanceof Error ? error.message : String(error)
		return ProbePythonEnvironmentResponse.create({
			status: "error",
			error: msg,
		})
	}
}
