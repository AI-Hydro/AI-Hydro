import type { Controller } from "@core/controller"
import { sendAddToInputEvent } from "@core/controller/ui/subscribeToAddToInput"
import { focusChat, type MapAskDeps } from "@core/map/startMapAgentTask"
import { formatStudioRef, type StudioRef } from "@shared/studio/studioRef"

/** What the preview knows about a launch: the cell the user pointed at and the short text that leads the composer line. */
export interface PreviewLaunchContext {
	ref?: StudioRef
	/** Goes in an open chat's input ahead of the ref. Without it the whole prompt goes in. */
	composerText?: string
}

export interface PreviewLaunchResult {
	ok: boolean
	error?: string
	/** An open chat took the text into its input; no new chat was started and nothing was cleared. */
	addedToChat?: boolean
}

/** True when a chat is open and alive. A finished or running chat is still the user's chat; asking never discards it. */
function hasOpenChat(controller: Controller): boolean {
	const task = controller.task as { taskState?: { abort?: boolean } } | undefined
	return !!task && !task.taskState?.abort
}

/**
 * Hand something from the preview to the agent. Same shape as `startMapAgentTask`: with a chat open, whether idle or
 * running, the text goes into that chat's input and nothing is sent, cleared, aborted or replaced; the user reads it
 * and sends it. With no chat open, a new chat starts with the prompt (origin "preview").
 *
 * This path never calls `clearTask`. (`initTask` clears a leftover finished task itself, which is not an open chat.)
 */
export async function startPreviewAgentTask(
	controller: Controller,
	prompt: string,
	launch?: PreviewLaunchContext,
	deps: MapAskDeps = { focusChat, addToInput: sendAddToInputEvent },
): Promise<PreviewLaunchResult> {
	if (!prompt?.trim()) {
		return { ok: false, error: "Empty prompt" }
	}
	try {
		if (hasOpenChat(controller)) {
			const lead = launch?.composerText?.trim() || (launch?.ref ? "" : prompt.trim())
			const text = [lead, launch?.ref ? formatStudioRef(launch.ref) : ""].filter(Boolean).join(" ")
			await deps.focusChat()
			if (!(await deps.addToInput(text))) {
				return {
					ok: false,
					error: "The chat input is not open, so nothing was added. Open the AI-Hydro chat and ask again.",
				}
			}
			return { ok: true, addedToChat: true }
		}
		await deps.focusChat()
		await controller.initTask(prompt.trim(), [], [], undefined, undefined, {
			origin: "preview",
			// The ref the host validated for this ask, not text parsed from the prompt.
			...(launch?.ref ? { studioRef: launch.ref } : {}),
		})
		return { ok: true }
	} catch (err) {
		const message = err instanceof Error ? err.message : String(err)
		console.error("[startPreviewAgentTask]", message)
		return { ok: false, error: message }
	}
}
