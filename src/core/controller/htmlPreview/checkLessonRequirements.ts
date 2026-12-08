import {
	type CheckLessonRequirementsRequest,
	CheckLessonRequirementsResponse,
	RequirementsAlternative,
} from "@shared/proto/cline/html_preview"
import { checkLessonRequirements as runCheck } from "@/services/artifact-preview/lessonPreflight"
import type { Controller } from ".."
import { getPreflightEnv } from "./preflightHost"

/**
 * Which packages the open lesson declares that the selected interpreter lacks. The request names only the document;
 * the host reads the declared packages from the snapshot it verified and looks in the interpreter it has selected.
 * Read-only and never prompts: a document that may not run, an untrusted workspace, `pythonExecution: never` or the
 * `aihydro.studio.preflight` switch all end in a plain "not applicable" or "unchecked".
 */
export async function checkLessonRequirements(
	controller: Controller,
	request: CheckLessonRequirementsRequest,
): Promise<CheckLessonRequirementsResponse> {
	try {
		const r = await runCheck(getPreflightEnv(controller), request.artifactId?.trim() || "", { refresh: request.refresh })
		return CheckLessonRequirementsResponse.create({
			state: r.state,
			missingRequired: r.missingRequired,
			missingOptional: r.missingOptional,
			interpreterLabel: r.interpreterLabel,
			alternatives: r.alternatives.map((a) => RequirementsAlternative.create({ profileId: a.profileId, label: a.label })),
			installable: r.installable,
			installUnavailable: r.installUnavailable,
			studioEnvExists: r.studioEnvExists,
			message: r.message,
		})
	} catch (error) {
		console.error("[checkLessonRequirements]", error)
		return CheckLessonRequirementsResponse.create({ state: "unchecked", message: "The package check could not run." })
	}
}
