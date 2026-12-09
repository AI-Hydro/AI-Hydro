import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import * as vscode from "vscode"
import { discoverNonWorkspacePythons, type PythonLookupDeps } from "./studioBasePython"
import { STUDIO_ENV_LABEL, studioEnvDir } from "./studioEnv"
import { buildKernelProfile, type KernelProfile } from "./KernelProfile"

function venvPythonPath(venvDir: string): string | null {
	const unix = path.join(venvDir, "bin", "python")
	if (fs.existsSync(unix)) {
		return unix
	}
	const win = path.join(venvDir, "Scripts", "python.exe")
	if (fs.existsSync(win)) {
		return win
	}
	return null
}

async function tryPythonExtensionInterpreter(): Promise<string | null> {
	try {
		const ext = vscode.extensions.getExtension("ms-python.python")
		if (!ext?.isActive) {
			await ext?.activate()
		}
		const result = await vscode.commands.executeCommand<string>("python.interpreterPath")
		if (typeof result === "string" && result.trim()) {
			return path.resolve(result.trim())
		}
	} catch {
		// Python extension not installed or command unavailable
	}
	return null
}

function realpathOr(p: string): string {
	try {
		return fs.realpathSync(p)
	} catch {
		return path.resolve(p)
	}
}

function isWithin(folder: string, candidate: string): boolean {
	const relative = path.relative(folder, candidate)
	return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative))
}

/**
 * The final path component is never followed: a workspace `.venv/bin/python` is usually a symlink to a base
 * interpreter outside the workspace, and it is still repository-supplied. The candidate counts as inside when
 * its lexical path is inside, or when its directory (symlinks resolved) is inside, the folder as written or
 * as resolved.
 */
function isInsideFolder(candidate: string, folder: string): boolean {
	const folders = [path.resolve(folder), realpathOr(folder)]
	const candidates = [
		path.resolve(candidate),
		path.join(realpathOr(path.dirname(path.resolve(candidate))), path.basename(candidate)),
	]
	return folders.some((f) => candidates.some((c) => isWithin(f, c)))
}

/** Whether a path lies inside any workspace folder (a symlinked directory into the repository counts; the final component is not followed). */
export function isInsideAnyFolder(candidate: string, folders: readonly string[]): boolean {
	return folders.some((folder) => isInsideFolder(candidate, folder))
}

/**
 * PATH and well-known install locations (python.org, conda, Homebrew), resolved in JS: no shell, no process.
 * Anything inside a workspace folder, by path or real path, is left out, so none of it is repository-supplied.
 */
async function nonWorkspaceInterpreters(workspaceFolders: readonly string[]): Promise<Array<{ path: string; label: string }>> {
	const exists = async (p: string) => {
		try {
			await fs.promises.access(p)
			return true
		} catch {
			return false
		}
	}
	const deps: PythonLookupDeps = {
		platform: process.platform,
		pathExists: exists,
		listDir: (p) => fs.promises.readdir(p),
		log: () => {},
	}
	return discoverNonWorkspacePythons(
		deps,
		{ home: os.homedir(), localAppData: process.env.LOCALAPPDATA, pathEnv: process.env.PATH, pathExt: process.env.PATHEXT },
		{
			isWorkspaceBound: (candidate) => isInsideAnyFolder(candidate, workspaceFolders),
			realpath: (p) => fs.promises.realpath(p),
		},
	)
}

/**
 * Merge PATH / well-known interpreters into the already-listed profiles. The same interpreter reached through a
 * different name is listed once (by real path; case-insensitive on Windows). A workspace-derived entry only *names*
 * an interpreter the repository does not contain (a workspace-scoped `python.defaultInterpreterPath` pointing at
 * `C:\\Python312\\python.exe`), so it must not hide the machine's own entry: the non-workspace entry replaces it at
 * the same path and is the one that can be the default. Workspace entries at other paths (a `.venv` that links to the
 * same base Python) stay listed and are not compared.
 */
export function mergeNonWorkspaceProfiles<T extends Pick<KernelProfile, "interpreterPath" | "source">>(
	profiles: readonly T[],
	found: ReadonlyArray<{ path: string; label: string }>,
	build: (found: { path: string; label: string }) => T,
	platform: NodeJS.Platform,
	realpath: (p: string) => string = realpathOr,
): T[] {
	const key = (p: string) => (platform === "win32" ? p.toLowerCase() : p)
	const out = [...profiles]
	const listedReal = new Set(out.filter((p) => !isWorkspaceDerived(p)).map((p) => key(realpath(p.interpreterPath))))
	for (const f of found) {
		const resolved = path.resolve(f.path)
		const real = key(realpath(f.path))
		if (listedReal.has(real)) {
			continue
		}
		listedReal.add(real)
		for (let i = out.length - 1; i >= 0; i--) {
			if (isWorkspaceDerived(out[i]) && key(path.resolve(out[i].interpreterPath)) === key(resolved)) {
				out.splice(i, 1)
			}
		}
		out.push(build(f))
	}
	return out
}

/** Interpreters the repository (workspace) can supply. They run only if the user picks one. */
export function isWorkspaceDerived(profile: Pick<KernelProfile, "source">): boolean {
	return profile.source === "workspace_venv" || profile.source === "aihydro_venv"
}

/**
 * Default interpreter when the user has not chosen one: the machine-scoped override, then a
 * user-level VS Code interpreter, then PATH. Workspace-derived environments are never defaults.
 */
export function pickDefaultProfile<T extends Pick<KernelProfile, "source">>(profiles: readonly T[]): T | null {
	const rank: Partial<Record<KernelProfile["source"], number>> = { custom: 0, vscode: 1, path: 2 }
	const candidates = profiles.filter((p) => !isWorkspaceDerived(p) && rank[p.source] !== undefined)
	return [...candidates].sort((a, b) => (rank[a.source] ?? 99) - (rank[b.source] ?? 99))[0] ?? null
}

export function getWorkspaceFolderPath(): string | null {
	const folder = vscode.workspace.workspaceFolders?.[0]
	return folder?.uri.fsPath ?? null
}

export function getWorkspaceKey(): string {
	const folder = vscode.workspace.workspaceFolders?.[0]
	return folder?.uri.toString() ?? "__no_workspace__"
}

/** The Studio environment as a profile, when it exists on this machine. */
function studioProfile(workspaceKey: string, workspaceFolder: string): KernelProfile | null {
	const dir = studioEnvDir()
	const python = venvPythonPath(dir)
	if (!python) {
		return null
	}
	return buildKernelProfile({
		workspaceKey,
		workspaceFolder,
		interpreterPath: python,
		label: STUDIO_ENV_LABEL,
		source: "aihydro_studio",
		env: { VIRTUAL_ENV: dir },
	})
}

/**
 * Discover ranked Python environments for HTML Preview kernels.
 */
export async function discoverPythonEnvironments(): Promise<KernelProfile[]> {
	const workspaceFolder = getWorkspaceFolderPath()
	const workspaceKey = getWorkspaceKey()
	if (!workspaceFolder) {
		const found = await nonWorkspaceInterpreters([])
		const studio = studioProfile(workspaceKey, process.cwd())
		return [
			...found.map((f) =>
				buildKernelProfile({
					workspaceKey,
					workspaceFolder: process.cwd(),
					interpreterPath: path.resolve(f.path),
					label: f.label,
					source: "path",
				}),
			),
			...(studio ? [studio] : []),
		]
	}

	const profiles: KernelProfile[] = []
	const seen = new Set<string>()

	const add = (interpreterPath: string, label: string, source: KernelProfile["source"], env?: Record<string, string>) => {
		const resolved = path.resolve(interpreterPath)
		if (seen.has(resolved)) {
			return
		}
		if (!fs.existsSync(resolved)) {
			return
		}
		seen.add(resolved)
		profiles.push(
			buildKernelProfile({
				workspaceKey,
				workspaceFolder,
				interpreterPath: resolved,
				label,
				source,
				env,
			}),
		)
	}

	// 1. User override
	const override = vscode.workspace.getConfiguration("aihydro.htmlPreview").get<string>("pythonInterpreter")
	if (override?.trim()) {
		add(override.trim(), `Custom: ${path.basename(override.trim())}`, "custom")
	}

	// 2. VS Code Python extension + setting. Anything the workspace itself supplies (an
	// interpreter inside the repository, or a workspace-scoped python.defaultInterpreterPath)
	// is repository-controlled, so it is listed as a workspace environment and is never a default.
	const fromExtension = await tryPythonExtensionInterpreter()
	if (fromExtension) {
		const allFolders = (vscode.workspace.workspaceFolders ?? []).map((f) => f.uri.fsPath)
		if (isInsideAnyFolder(fromExtension, [workspaceFolder, ...allFolders])) {
			add(fromExtension, `Workspace (Python extension): ${path.basename(fromExtension)}`, "workspace_venv")
		} else {
			add(fromExtension, `VS Code: ${path.basename(fromExtension)}`, "vscode")
		}
	}
	const configuredInspect = vscode.workspace.getConfiguration("python").inspect<string>("defaultInterpreterPath")
	const userConfigured = configuredInspect?.globalValue
	if (userConfigured?.trim()) {
		add(userConfigured.trim(), `Settings: ${path.basename(userConfigured.trim())}`, "vscode")
	}
	for (const scoped of [configuredInspect?.workspaceValue, configuredInspect?.workspaceFolderValue]) {
		if (scoped?.trim()) {
			add(scoped.trim(), `Workspace setting: ${path.basename(scoped.trim())}`, "workspace_venv")
		}
	}

	// 3. Workspace .venv
	const workspaceVenv = venvPythonPath(path.join(workspaceFolder, ".venv"))
	if (workspaceVenv) {
		add(workspaceVenv, "Workspace .venv", "workspace_venv", { VIRTUAL_ENV: path.join(workspaceFolder, ".venv") })
	}

	// 4. Agent-created .aihydro/venv
	const aihydroVenv = venvPythonPath(path.join(workspaceFolder, ".aihydro", "venv"))
	if (aihydroVenv) {
		add(aihydroVenv, "Workspace .aihydro/venv", "aihydro_venv", {
			VIRTUAL_ENV: path.join(workspaceFolder, ".aihydro", "venv"),
		})
	}

	// 5. PATH, then well-known install locations (never anything inside a workspace folder).
	const allFolders = (vscode.workspace.workspaceFolders ?? []).map((f) => f.uri.fsPath)
	const merged = mergeNonWorkspaceProfiles(
		profiles,
		await nonWorkspaceInterpreters([workspaceFolder, ...allFolders]),
		(found) =>
			buildKernelProfile({
				workspaceKey,
				workspaceFolder,
				interpreterPath: found.path,
				label: found.label,
				source: "path",
			}),
		process.platform,
	)
	profiles.length = 0
	profiles.push(...merged)
	for (const p of profiles) {
		seen.add(p.interpreterPath)
	}

	// 6. The private AI-Hydro Studio environment (created only by a confirmed install). Under the user's own
	// AI-Hydro home, so it is not workspace-derived; it is never a default (see pickDefaultProfile).
	const studio = studioProfile(workspaceKey, workspaceFolder)
	if (studio) {
		add(studio.interpreterPath, studio.label, "aihydro_studio", studio.env)
	}

	return profiles
}

export async function resolveDefaultProfile(): Promise<KernelProfile | null> {
	return pickDefaultProfile(await discoverPythonEnvironments())
}
