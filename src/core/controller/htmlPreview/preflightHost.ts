import * as os from "node:os"
import * as path from "node:path"
import { scrubbedEnv } from "@/core/mcp/toolsEnv/nodeDeps"
import { createNodeToolsEnvDeps } from "@/core/mcp/toolsEnv/nodeDeps"
import { defaultPythonNames } from "@/core/mcp/toolsEnv/managedVenv"
import { type InstallEnv, type PreflightEnv } from "@/services/artifact-preview/lessonPreflight"
import { RequirementsChecker } from "@/services/artifact-preview/requirementsCheck"
import { scrubKernelEnv } from "@/services/artifact-preview/scrubKernelEnv"
import { studioEnvDir } from "@/services/artifact-preview/studioEnv"
import * as vscode from "vscode"
import type { Controller } from ".."
import { getPythonExecutionMode, isPythonExecutionPreapproved, isWorkspaceTrustedForPython } from "./ensurePythonExecutionAllowed"
import { marketplaceRunGate } from "./marketplaceConsent"

/** One checker (and its short result cache) for the window. */
let checker: RequirementsChecker | undefined

function scriptPath(controller: Controller): string {
	return path.join(controller.context.extensionPath, "dist", "services", "artifact-preview", "requirements_check.py")
}

/** The host side of the package check: reads the extension's own state, never a request. */
export function getPreflightEnv(controller: Controller): PreflightEnv {
	checker ??= new RequirementsChecker(() => scriptPath(controller))
	const preview = controller.getArtifactPreviewService()
	const kernel = controller.getArtifactKernelService()
	return {
		preview,
		kernel,
		checker,
		moduleIdOf: (id) => controller.resolvePreviewModuleId(id),
		marketplaceGate: (ref) => marketplaceRunGate(ref),
		preflightEnabled: () => vscode.workspace.getConfiguration("aihydro.studio").get<boolean>("preflight", true),
		workspaceTrusted: () => isWorkspaceTrustedForPython(),
		pythonExecutionNever: () => getPythonExecutionMode() === "never",
		pythonPreapproved: (coveredByConsent) => isPythonExecutionPreapproved({ coveredByConsent }),
		platform: process.platform,
	}
}

export function getInstallEnv(controller: Controller): InstallEnv {
	const kernel = controller.getArtifactKernelService()
	const configured = vscode.workspace.getConfiguration("aihydro.tools").get<string>("pythonPath", "")?.trim()
	const home = os.homedir()
	return {
		...getPreflightEnv(controller),
		toolsDeps: createNodeToolsEnvDeps((line) => kernel.log(`[studio env] ${line}`)),
		studioDir: studioEnvDir(),
		pythonCandidates: () => [...(configured ? [configured] : []), ...defaultPythonNames(process.platform)],
		pipEnv: () => scrubbedEnv(scrubKernelEnv(process.env)),
		displayPath: (p) => (p.startsWith(home) ? `~${p.slice(home.length)}` : p),
	}
}
