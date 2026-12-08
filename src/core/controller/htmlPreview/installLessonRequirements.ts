import { type InstallLessonRequirementsRequest, InstallLessonRequirementsResponse } from "@shared/proto/cline/html_preview"
import * as vscode from "vscode"
import { type InstallUi, installLessonRequirements as runInstall } from "@/services/artifact-preview/lessonPreflight"
import type { Controller } from ".."
import { getInstallEnv } from "./preflightHost"

const INSTALL = "Install"

/** The native modal and the cancellable progress notification. Nothing in the webview can stand in for either. */
const vscodeUi: InstallUi = {
	confirm: async (message, detail) => {
		const choice = await vscode.window.showWarningMessage(message, { modal: true, detail }, INSTALL)
		return choice === INSTALL
	},
	withProgress: (title, task) =>
		Promise.resolve(
			vscode.window.withProgress(
				{ location: vscode.ProgressLocation.Notification, title, cancellable: true },
				(progress, token) => {
					const abort = new AbortController()
					const sub = token.onCancellationRequested(() => abort.abort())
					let last = ""
					return task(abort.signal, (text) => {
						if (text !== last) {
							progress.report({ message: text })
							last = text
						}
					}).finally(() => sub.dispose())
				},
			),
		),
}

/**
 * Install the open lesson's missing, allowlisted packages into the private AI-Hydro Studio environment, after a
 * native confirmation that shows the exact command. The request carries only the document id: the host recomputes
 * the package names and the target environment, so a webview or a lesson can neither add a name nor pick a place.
 */
export async function installLessonRequirements(
	controller: Controller,
	request: InstallLessonRequirementsRequest,
	ui: InstallUi = vscodeUi,
): Promise<InstallLessonRequirementsResponse> {
	try {
		const r = await runInstall(getInstallEnv(controller), ui, request.artifactId?.trim() || "")
		return InstallLessonRequirementsResponse.create({
			status: r.status,
			message: r.message,
			restartNeeded: r.restartNeeded,
			installed: r.installed,
		})
	} catch (error) {
		console.error("[installLessonRequirements]", error)
		return InstallLessonRequirementsResponse.create({ status: "failed", message: "The install could not start." })
	}
}
