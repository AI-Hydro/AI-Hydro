import React from "react"
import { isRealUserGesture } from "./ArtifactTrustBar"
import type { AskCellMode } from "./previewBridge"

interface AskCellPromptProps {
	cellId: string
	mode: AskCellMode
	sending?: boolean
	onSend: () => void
	onDismiss: () => void
}

/**
 * The learner clicked "Ask AI-Hydro" or "Explain this error" on a cell. The click came from inside the document, so it
 * proves nothing: this prompt is the shell's own, and nothing goes to the agent until the learner clicks it here. It
 * names only what the host will share: the cell id, the code that ran, its error and its last output.
 */
export const AskCellPrompt: React.FC<AskCellPromptProps> = ({ cellId, mode, sending, onSend, onDismiss }) => (
	<div
		aria-label="Ask AI-Hydro about a cell"
		data-testid="ask-cell-prompt"
		role="alertdialog"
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
		}}>
		<strong>{mode === "explain" ? `Explain the error in cell ${cellId}?` : `Ask AI-Hydro about cell ${cellId}?`}</strong>
		<span data-testid="ask-cell-prompt-detail">
			AI-Hydro will see this cell's id, the code that ran, its error and the end of its output. It will not see the lesson
			text. With a chat open, the question is added to the chat box and you send it.
		</span>
		<div style={{ display: "flex", gap: 8 }}>
			<button
				data-testid="ask-cell-send"
				disabled={sending}
				onClick={(event) => {
					if (isRealUserGesture(event)) onSend()
				}}
				style={{ padding: "2px 10px", fontSize: 11, cursor: "pointer" }}
				type="button">
				{mode === "explain" ? "Explain" : "Ask"}
			</button>
			<button
				data-testid="ask-cell-dismiss"
				onClick={onDismiss}
				style={{ padding: "2px 10px", fontSize: 11, cursor: "pointer" }}
				type="button">
				Cancel
			</button>
		</div>
	</div>
)
