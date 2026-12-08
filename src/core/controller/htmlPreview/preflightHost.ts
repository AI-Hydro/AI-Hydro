import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { scrubbedEnv } from "@/core/mcp/toolsEnv/nodeDeps"
import { createNodeToolsEnvDeps } from "@/core/mcp/toolsEnv/nodeDeps"
import { type InstallEnv, type PreflightEnv } from "@/services/artifact-preview/lessonPreflight"
import { RequirementsChecker } from "@/services/artifact-preview/requirementsCheck"
import { scrubKernelEnv } from "@/services/artifact-preview/scrubKernelEnv"
import { isInsideAnyFolder } from "@/services/artifact-preview/discoverPythonEnvironments"
import { studioPythonCandidates, userScopeValue } from "@/services/artifact-preview/studioBasePython"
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
	const home = os.homedir()
	const toolsDeps = createNodeToolsEnvDeps((line) => kernel.log(`[studio env] ${line}`))
	const workspaceFolders = () => (vscode.workspace.workspaceFolders ?? []).map((f) => f.uri.fsPath)
	const pythonSearch = {
		isWorkspaceBound: (p: string) => isInsideAnyFolder(p, workspaceFolders()),
		realpath: async (p: string) => fs.promises.realpath(p),
	}
	return {
		...getPreflightEnv(controller),
		toolsDeps,
		studioDir: studioEnvDir(),
		// Machine/user-level settings only (inspect().globalValue for the Python extension's setting); never workspace values.
		pythonCandidates: () => {
			// Same vetting as the search: PATH entries inside the workspace are never used.
			const setting = (section: string, key: string) =>
				userScopeValue(vscode.workspace.getConfiguration(section).inspect<string>(key))
			return studioPythonCandidates(
				toolsDeps,
				{
					toolsPythonPath: setting("aihydro.tools", "pythonPath"),
					htmlPreviewInterpreter: setting("aihydro.htmlPreview", "pythonInterpreter"),
					userDefaultInterpreter: setting("python", "defaultInterpreterPath"),
					home,
					localAppData: process.env.LOCALAPPDATA,
					pathEnv: process.env.PATH ?? process.env.Path,
					pathExt: process.env.PATHEXT,
				},
				pythonSearch,
			)
		},
		pythonSearch,
		pipEnv: () => scrubbedEnv(scrubKernelEnv(process.env)),
		displayPath: (p) => (p.startsWith(home) ? `~${p.slice(home.length)}` : p),
	}
}
