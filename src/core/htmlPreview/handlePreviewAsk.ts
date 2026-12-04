import type { Controller } from "@core/controller"
import { formatStudioRef, isStudioId, type StudioRef, type StudioRefMode } from "@shared/studio/studioRef"
import { startPreviewAgentTask } from "./startPreviewAgentTask"

/** The course a document belongs to, from the host's own records. Never from the document. */
function hostCourseId(controller: Controller, artifactId: string): string | undefined {
	const ref = controller.getArtifactPreviewService().get(artifactId)
	if (!ref) return undefined
	if (ref.marketplace?.scope === "course" && isStudioId(ref.marketplace.scopeId)) return ref.marketplace.scopeId
	const packCourse = ref.metadata?.learningPackCourseId
	return isStudioId(packCourse) ? packCourse : undefined
}

function prompts(ref: StudioRef): { prompt: string; composerText: string } {
	const line = formatStudioRef(ref)
	if (ref.mode === "explain") {
		return {
			prompt: `I ran cell ${ref.cell_id} in an AI-Hydro Studio lesson and it failed. Explain this error and what I should change. ${line}`,
			composerText: "Explain the error in this cell:",
		}
	}
	return {
		prompt: `I have a question about cell ${ref.cell_id} in an AI-Hydro Studio lesson. Say what the cell does and what I should look at. ${line}`,
		composerText: "I have a question about this cell:",
	}
}

/**
 * Handles `aihydro-preview-ask` from the preview shell: the learner clicked "Ask AI-Hydro" (or "Explain this error")
 * on a cell and confirmed in the shell's own prompt. The message carries ids only. The host decides everything else:
 *
 * - the document must be allowed to run code (`canExecute`), so a static, unsigned, untrusted or read-only marketplace
 *   document is refused no matter who sent the message;
 * - the cell must exist in the host's registry for that document;
 * - "explain" needs a recorded failure;
 * - the module and course ids come from host records, and the prompt text is written here.
 */
export async function handlePreviewAskMessage(
	controller: Controller,
	message: { requestId?: string; artifactId?: string; cellId?: string; mode?: string },
	postMessage: (response: Record<string, unknown>) => void | Promise<void>,
): Promise<void> {
	const requestId = message.requestId ?? "unknown"
	const reply = (extra: Record<string, unknown>) => postMessage({ type: "aihydro-preview-ask-result", requestId, ...extra })
	const artifactId = typeof message.artifactId === "string" ? message.artifactId : ""
	if (!artifactId || !controller.getArtifactPreviewService().canExecute(artifactId)) {
		await reply({ ok: false, error: "denied: this document is not allowed to send a cell to the agent" })
		return
	}
	const cellId = message.cellId
	const mode: StudioRefMode | undefined = message.mode === "ask" || message.mode === "explain" ? message.mode : undefined
	if (!isStudioId(cellId) || !mode) {
		await reply({ ok: false, error: "That is not a cell the host knows." })
		return
	}
	const moduleId = controller.resolvePreviewModuleId(artifactId)
	const cell = controller.previewSessionService.getSnapshot(moduleId)?.cells.find((c) => c.cellId === cellId)
	if (!cell || !isStudioId(moduleId)) {
		await reply({ ok: false, error: "That cell is not in this lesson's record. Reload the lesson and try again." })
		return
	}
	if (mode === "explain" && cell.lastStatus !== "error") {
		await reply({ ok: false, error: "This cell has no recorded error. Run it first." })
		return
	}
	const ref: StudioRef = { module_id: moduleId, cell_id: cellId, mode, course_id: hostCourseId(controller, artifactId) }
	if (!ref.course_id) delete ref.course_id
	const { prompt, composerText } = prompts(ref)
	const result = await startPreviewAgentTask(controller, prompt, { ref, composerText })
	await reply({ ok: result.ok, error: result.error, addedToChat: Boolean(result.addedToChat) })
}
