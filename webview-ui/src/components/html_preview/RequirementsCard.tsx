import React from "react"
import { isRealUserGesture } from "./ArtifactTrustBar"

export interface RequirementsCardModel {
	/** Names the lesson cannot run without, missing from the selected environment. */
	missingRequired: string[]
	interpreterLabel: string
	alternatives: Array<{ profileId: string; label: string }>
	/** Names the host would install (allowlisted); empty means no install is offered. */
	installable: string[]
	/** The host's plain words for missing packages it cannot install on this computer; empty when none. */
	installUnavailable?: string
	/** Set after a cell failed to import one of the lesson's declared packages. */
	failedCell?: { cellId: string; names: string[] }
}

interface RequirementsCardProps {
	model: RequirementsCardModel
	installing: boolean
	/** The host's last answer to an install, in plain words. Announced to assistive technology. */
	notice: string
	onInstall: () => void
	onUseEnvironment: (profileId: string) => void
	onExplain?: () => void
	onDismiss: () => void
}

/** "numpy", "numpy and scipy", "numpy, scipy and pandas". */
function list(names: string[]): string {
	if (names.length <= 1) return names.join("")
	return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`
}

/**
 * Tells the learner, in Studio's own interface (above the lesson frame, never inside it), that the lesson needs a package
 * the selected environment does not have, and offers the ways out. Install is real chrome: it needs a trusted click
 * (the lesson's frame is sandboxed with an opaque origin, but anything it posts is untrusted, so only a real click by the learner counts), and the host still shows its own native
 * confirmation with the exact command before anything is downloaded. The card sends no names and no environment ids
 * for the install; the host works both out again.
 */
export const RequirementsCard: React.FC<RequirementsCardProps> = ({
	model,
	installing,
	notice,
	onInstall,
	onUseEnvironment,
	onExplain,
	onDismiss,
}) => {
	const names = model.failedCell && model.missingRequired.length === 0 ? model.failedCell.names : model.missingRequired
	const sentence = model.failedCell
		? `Cell ${model.failedCell.cellId} couldn't find ${list(model.failedCell.names)}. This lesson lists ${model.failedCell.names.length === 1 ? "it" : "them"} as a requirement.`
		: `This lesson needs ${list(names)}. Your environment${model.interpreterLabel ? ` (${model.interpreterLabel})` : ""} doesn't have ${names.length === 1 ? "it" : "them"}.`
	return (
		<section
			aria-label="Packages this lesson needs"
			data-testid="requirements-card"
			style={{
				display: "flex",
				flexDirection: "column",
				gap: 6,
				padding: "8px 10px",
				fontSize: 11,
				lineHeight: 1.4,
				color: "var(--vscode-foreground, #ccc)",
				background: "var(--vscode-editorWidget-background, rgba(128,128,128,0.12))",
				borderBottom: "1px solid var(--vscode-editorWidget-border, rgba(128,128,128,0.4))",
				borderLeft: "3px solid var(--vscode-editorWarning-foreground, #cca700)",
			}}>
			<strong data-testid="requirements-card-text">{sentence}</strong>
			<div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
				{model.alternatives.map((alt) => (
					<button
						data-testid="requirements-use-environment"
						key={alt.profileId}
						onClick={(event) => {
							if (isRealUserGesture(event)) onUseEnvironment(alt.profileId)
						}}
						style={buttonStyle}
						type="button">
						{`Use ${alt.label}, which has everything`}
					</button>
				))}
				{model.installable.length > 0 && (
					<button
						data-testid="requirements-install"
						disabled={installing}
						onClick={(event) => {
							if (isRealUserGesture(event)) onInstall()
						}}
						style={buttonStyle}
						type="button">
						{installing ? "Installing…" : "Install into the AI-Hydro Studio environment"}
					</button>
				)}
				{model.failedCell && onExplain && (
					<button
						data-testid="requirements-explain"
						onClick={(event) => {
							if (isRealUserGesture(event)) onExplain()
						}}
						style={buttonStyle}
						type="button">
						Explain this error
					</button>
				)}
				<button data-testid="requirements-dismiss" onClick={onDismiss} style={buttonStyle} type="button">
					Dismiss
				</button>
			</div>
			<span aria-live="polite" data-testid="requirements-notice" role="status">
				{[model.installUnavailable, notice === model.installUnavailable ? "" : notice].filter(Boolean).join(" ")}
			</span>
		</section>
	)
}

const buttonStyle: React.CSSProperties = {
	padding: "2px 10px",
	fontSize: 11,
	cursor: "pointer",
	color: "var(--vscode-button-secondaryForeground, inherit)",
	background: "var(--vscode-button-secondaryBackground, transparent)",
	border: "1px solid var(--vscode-button-border, var(--vscode-panel-border, rgba(128,128,128,0.5)))",
	borderRadius: 3,
}
