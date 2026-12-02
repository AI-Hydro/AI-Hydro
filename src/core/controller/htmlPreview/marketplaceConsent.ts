import type { MarketplaceTrustInfo } from "@shared/artifactTrust"
import * as vscode from "vscode"
import type { ArtifactRef } from "@/services/artifact-preview/ArtifactPreviewService"
import {
	clearMarketplaceConsent,
	evaluateMarketplaceFile,
	type MarketplaceEvaluation,
	recordMarketplaceConsent,
} from "@/services/htmlPreview/marketplaceTrust"
import { getPythonExecutionMode } from "./ensurePythonExecutionAllowed"

/** The one combined prompt (ADR-010 Amendment 1): it also stands in for the per-document Python permission. */
export function marketplaceConsentPrompt(info: Pick<MarketplaceTrustInfo, "state" | "scope">): string {
	const what = info.scope === "course" ? "course" : "module"
	return info.state === "reconsent"
		? `This ${what} was updated. Run code from the new version? It runs Python on your computer and lets you send this lesson's cells and errors to the AI-Hydro agent.`
		: `Run code from this ${what}? It runs Python on your computer, like a notebook from GitHub, and lets you send this lesson's cells and errors to the AI-Hydro agent.`
}

export const RUN_CODE = "Run code"
export const KEEP_READ_ONLY = "Keep read-only"

export interface MarketplaceConsentDeps {
	evaluate(fsPath: string): Promise<MarketplaceEvaluation>
	workspaceTrusted(): boolean
	/** `aihydro.htmlPreview.pythonExecution` is `never`: no prompt, no consent recorded. */
	pythonExecutionNever?(): boolean
	/** Resolves true only for an explicit "Run code". */
	prompt(message: string): Promise<boolean>
	warnUntrustedWorkspace(): void
	record(info: MarketplaceTrustInfo): Promise<void>
}

export const defaultMarketplaceConsentDeps: MarketplaceConsentDeps = {
	evaluate: (fsPath) => evaluateMarketplaceFile(fsPath),
	workspaceTrusted: () => vscode.workspace.isTrusted,
	pythonExecutionNever: () => getPythonExecutionMode() === "never",
	prompt: async (message) =>
		(await vscode.window.showWarningMessage(message, { modal: true }, RUN_CODE, KEEP_READ_ONLY)) === RUN_CODE,
	warnUntrustedWorkspace: () => {
		void vscode.window
			.showWarningMessage(
				"This workspace is not trusted. Trust the workspace to run Python in AI-Hydro Studio.",
				"Manage Workspace Trust",
			)
			.then((choice) => {
				if (choice === "Manage Workspace Trust") {
					void vscode.commands.executeCommand("workbench.trust.manage")
				}
			})
	},
	record: recordMarketplaceConsent,
}

/**
 * Decide whether a marketplace document may be allowed to run now. Re-verifies the bytes on disk,
 * respects workspace trust, shows the single combined prompt unless consent for the current
 * `content_sha256` is already on record, and persists the consent. Returns the verified info to
 * allow with, or undefined when execution must stay refused.
 */
export async function resolveMarketplaceConsent(
	ref: Pick<ArtifactRef, "fsPath" | "trustSource">,
	deps: MarketplaceConsentDeps = defaultMarketplaceConsentDeps,
): Promise<MarketplaceTrustInfo | undefined> {
	if (ref.trustSource !== "marketplace") {
		return undefined
	}
	const { info } = await deps.evaluate(ref.fsPath)
	if (info.state !== "needs-consent" && info.state !== "reconsent" && info.state !== "consented") {
		return undefined
	}
	if (!deps.workspaceTrusted()) {
		deps.warnUntrustedWorkspace()
		return undefined
	}
	if (deps.pythonExecutionNever?.()) {
		return undefined
	}
	if (info.state !== "consented") {
		if (!(await deps.prompt(marketplaceConsentPrompt(info)))) {
			return undefined
		}
		await deps.record(info)
	}
	return { ...info, state: "consented" }
}

export async function revokeMarketplaceConsent(info: MarketplaceTrustInfo): Promise<MarketplaceTrustInfo> {
	await clearMarketplaceConsent(info)
	return { ...info, state: "needs-consent" }
}

export type MarketplaceRunGate = "covered" | "changed-on-disk" | "no-consent"

/**
 * Run-time gate for a marketplace document that already holds an allowance: re-check, with no
 * prompt, that the bytes still equal the index hash and that consent for the current
 * `content_sha256` is on record. "covered" also means the course consent stands in for the
 * per-document Python permission prompt (workspace trust and the `never` setting still apply).
 */
export async function marketplaceRunGate(
	ref: Pick<ArtifactRef, "fsPath">,
	evaluate: (fsPath: string) => Promise<MarketplaceEvaluation> = (p) => evaluateMarketplaceFile(p),
): Promise<MarketplaceRunGate> {
	const { info } = await evaluate(ref.fsPath)
	if (info.state === "tampered") {
		return "changed-on-disk"
	}
	return info.state === "consented" ? "covered" : "no-consent"
}
