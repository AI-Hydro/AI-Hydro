import { StringRequest } from "@shared/proto/cline/common"
import { type HtmlPreviewItem, HtmlPreviewMode } from "@shared/proto/cline/html_preview"
import { act, fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import HtmlPreviewView, { sanitizeFrameDiag } from "../HtmlPreviewView"

const copyToClipboardMock = vi.fn().mockResolvedValue({})
const openUrlMock = vi.fn().mockResolvedValue({})
const openFileMock = vi.fn().mockResolvedValue({})
const runArtifactCodeMock = vi.fn().mockResolvedValue({
	stdout: "42\n",
	stderr: "",
	status: "ok",
	error: "",
	resultRepr: "",
})
const getArtifactKernelInfoMock = vi.fn().mockResolvedValue({
	artifactId: "html_test",
	interpreterPath: "/usr/bin/python3",
	state: 3,
	cwd: "/tmp",
	lastError: "",
	workspaceTrusted: true,
	kernelDirty: false,
	executionCount: 0,
})
const restartArtifactKernelMock = vi.fn().mockResolvedValue({})
const interruptArtifactKernelMock = vi.fn().mockResolvedValue({ recovered: true, error: "" })
const listPythonEnvironmentsMock = vi.fn().mockResolvedValue({
	environments: [{ profileId: "profile_1", interpreterPath: "/usr/bin/python3", label: "PATH: python3", cwd: "/tmp" }],
	activeProfileId: "profile_1",
})
const setExecutionAllowanceMock = vi.fn().mockResolvedValue({ allowed: true })
const openInstallLearningPackMock = vi.fn().mockResolvedValue({})
const startPreviewAgentTaskMock = vi.fn().mockResolvedValue({ ok: true })
const askAboutCellMock = vi.fn().mockResolvedValue({ ok: true, addedToChat: true })
const setArtifactKernelProfileMock = vi.fn().mockResolvedValue({})
const checkLessonRequirementsMock = vi
	.fn()
	.mockResolvedValue({ state: "not_applicable", missingRequired: [], missingOptional: [], alternatives: [], installable: [] })
const installLessonRequirementsMock = vi
	.fn()
	.mockResolvedValue({ status: "ok", message: "Installed. This lesson now uses the AI-Hydro Studio environment." })
const probePythonEnvironmentMock = vi.fn().mockResolvedValue({ stdout: '{"ok":true}', status: "ok", stderr: "", error: "" })

vi.mock("../previewBridge", async (importOriginal) => ({
	...(await importOriginal<typeof import("../previewBridge")>()),
	startPreviewAgentTask: (...args: unknown[]) => startPreviewAgentTaskMock(...args),
	askAboutCell: (...args: unknown[]) => askAboutCellMock(...args),
}))

vi.mock("@/services/grpc-client", () => ({
	FileServiceClient: {
		copyToClipboard: (...args: unknown[]) => copyToClipboardMock(...args),
		openFile: (...args: unknown[]) => openFileMock(...args),
	},
	UiServiceClient: {
		openUrl: (...args: unknown[]) => openUrlMock(...args),
	},
	HtmlPreviewServiceClient: {
		setArtifactExecutionAllowance: (...args: unknown[]) => setExecutionAllowanceMock(...args),
		openInstallLearningPack: (...args: unknown[]) => openInstallLearningPackMock(...args),
		runArtifactCode: (...args: unknown[]) => runArtifactCodeMock(...args),
		getArtifactKernelInfo: (...args: unknown[]) => getArtifactKernelInfoMock(...args),
		restartArtifactKernel: (...args: unknown[]) => restartArtifactKernelMock(...args),
		listPythonEnvironments: (...args: unknown[]) => listPythonEnvironmentsMock(...args),
		setArtifactKernelProfile: (...args: unknown[]) => setArtifactKernelProfileMock(...args),
		probePythonEnvironment: (...args: unknown[]) => probePythonEnvironmentMock(...args),
		checkLessonRequirements: (...args: unknown[]) => checkLessonRequirementsMock(...args),
		installLessonRequirements: (...args: unknown[]) => installLessonRequirementsMock(...args),
		interruptArtifactKernel: (...args: unknown[]) => interruptArtifactKernelMock(...args),
	},
}))

const baseItem: HtmlPreviewItem = {
	id: "html_test",
	title: "Test Preview",
	htmlContent: "",
	filePath: "/abs/path/to/test.html",
	interactive: false,
	metadata: { source: "file" },
	webviewUri: "https://example.vscode-cdn.net/file/abs/path/to/test.html?h=abc12345",
	dirUri: "https://example.vscode-cdn.net/file/abs/path/to",
	contentHash: "abc12345deadbeef",
	resolvedMode: HtmlPreviewMode.INTERACTIVE,
}

const inlineItem: HtmlPreviewItem = {
	...baseItem,
	id: "html_test_inline",
	htmlContent: "<!doctype html><html><body><h1>hello</h1></body></html>",
}

// Host-assigned trust metadata (the webview only displays it; the host enforces).
const trustedAllowedItem: HtmlPreviewItem = {
	...inlineItem,
	id: "html_trusted",
	metadata: { ...inlineItem.metadata, trustSource: "learning-pack", executionAllowed: "true" },
}
const trustedNotAllowedItem: HtmlPreviewItem = {
	...trustedAllowedItem,
	metadata: { ...inlineItem.metadata, trustSource: "learning-pack", executionAllowed: "false" },
}
const unsignedItem: HtmlPreviewItem = {
	...inlineItem,
	id: "html_unsigned",
	// A spoofed allowance on an untrusted source must not enable anything.
	metadata: { ...inlineItem.metadata, trustSource: "unsigned-module", executionAllowed: "true" },
}

function postFromIframe(iframe: HTMLIFrameElement, data: Record<string, unknown>) {
	const postMessage = vi.fn()
	Object.defineProperty(iframe, "contentWindow", { value: { postMessage }, configurable: true })
	const event = new MessageEvent("message", { data })
	Object.defineProperty(event, "source", { value: iframe.contentWindow, configurable: true })
	window.dispatchEvent(event)
	return postMessage
}

// Low-frequency toolbar actions (diagnostics, copy path, open in editor/browser,
// reload, restart kernel, remove) live behind the "More actions" kebab menu
// (see HtmlPreviewToolbar.tsx's kebabItems) rather than as directly-titled
// buttons. Items render as visible text, not a `title` attribute.
function openKebabMenu() {
	fireEvent.click(screen.getByTitle("More actions"))
}

describe("HtmlPreviewView", () => {
	it("renders empty state when no item is provided", () => {
		render(<HtmlPreviewView />)
		expect(screen.getByText("No document open in AI-Hydro Studio")).toBeInTheDocument()
	})

	it("falls back to src=item.webviewUri when htmlContent is empty", () => {
		render(<HtmlPreviewView item={baseItem} />)
		const iframe = screen.getByTitle("Test Preview") as HTMLIFrameElement
		expect(iframe).toBeInTheDocument()
		expect(iframe.getAttribute("src")).to.equal(baseItem.webviewUri)
		expect(iframe.getAttribute("srcdoc")).to.equal(null)
	})

	it("prefers srcdoc when htmlContent is present", () => {
		render(<HtmlPreviewView item={inlineItem} />)
		const iframe = screen.getByTitle("Test Preview") as HTMLIFrameElement
		expect(iframe.getAttribute("srcdoc")).to.contain("<h1>hello</h1>")
		expect(iframe.getAttribute("src")).to.equal(null)
	})

	it("applies the host-owned CSP only to installed Learning Pack srcdoc", () => {
		const authored =
			'<html><head><meta http-equiv="Content-Security-Policy" content="default-src *"></head><body>pack</body></html>'
		const packItem = {
			...inlineItem,
			htmlContent: authored,
			metadata: { ...inlineItem.metadata, artifactKind: "learning-pack-v1" },
		}
		const { rerender } = render(<HtmlPreviewView item={packItem} />)
		let iframe = screen.getByTitle("Test Preview") as HTMLIFrameElement
		const securedSrcdoc = iframe.getAttribute("srcdoc") ?? ""
		expect(securedSrcdoc).to.contain("default-src 'none'")
		expect(securedSrcdoc).not.to.contain("default-src *")
		expect(securedSrcdoc.indexOf("Content-Security-Policy")).to.be.lessThan(securedSrcdoc.indexOf("<script"))

		rerender(<HtmlPreviewView item={{ ...inlineItem, htmlContent: authored }} />)
		iframe = screen.getByTitle("Test Preview") as HTMLIFrameElement
		expect(iframe.getAttribute("srcdoc")).to.contain("default-src *")
	})

	it("skips the Google Fonts network request for a generic artifact and for an installed pack", () => {
		// CSS ownership boundary (PR 4): a plain report or Folium map never
		// references .aihydro-* classes, and an installed pack is offline-
		// capable — neither should pay for the font <link> network request.
		const plainReport = { ...inlineItem, htmlContent: "<html><head></head><body><h1>Report</h1></body></html>" }
		const { rerender } = render(<HtmlPreviewView item={plainReport} />)
		let iframe = screen.getByTitle("Test Preview") as HTMLIFrameElement
		expect(iframe.getAttribute("srcdoc")).not.to.contain("fonts.googleapis.com")

		const packItem = {
			...inlineItem,
			htmlContent: '<html><body class="aihydro-module">pack content</body></html>',
			metadata: { ...inlineItem.metadata, artifactKind: "learning-pack-v1" },
		}
		rerender(<HtmlPreviewView item={packItem} />)
		iframe = screen.getByTitle("Test Preview") as HTMLIFrameElement
		expect(iframe.getAttribute("srcdoc")).not.to.contain("fonts.googleapis.com")

		// A genuine, non-pack AI-Hydro module DOES get the branded fonts.
		const module = { ...inlineItem, htmlContent: '<html><body class="aihydro-module">module content</body></html>' }
		rerender(<HtmlPreviewView item={module} />)
		iframe = screen.getByTitle("Test Preview") as HTMLIFrameElement
		expect(iframe.getAttribute("srcdoc")).to.contain("fonts.googleapis.com")
	})

	it("uses a single sandboxed profile: scripts allowed, never same-origin with the shell", () => {
		render(<HtmlPreviewView item={baseItem} />)
		const iframe = screen.getByTitle("Test Preview") as HTMLIFrameElement
		expect(iframe.getAttribute("sandbox")).to.equal("allow-scripts allow-popups allow-forms allow-modals")
		expect(iframe.getAttribute("sandbox")).not.to.contain("allow-same-origin")
	})

	it("does not expose safe/interactive mode toggles", () => {
		render(<HtmlPreviewView item={baseItem} />)
		expect(screen.queryByText("Safe")).not.toBeInTheDocument()
		expect(screen.queryByText("Interactive")).not.toBeInTheDocument()
		expect(screen.queryByTitle(/Switch to (safe|interactive) mode/i)).not.toBeInTheDocument()
	})

	it("shows technical diagnostics only when Details is clicked", () => {
		render(<HtmlPreviewView item={inlineItem} />)
		expect(screen.queryByText(/PREVIEW/)).not.toBeInTheDocument()
		openKebabMenu()
		fireEvent.click(screen.getByText("Show diagnostics"))
		expect(screen.getByText(/PREVIEW/)).toBeInTheDocument()
	})

	it("displays title in the toolbar", () => {
		render(<HtmlPreviewView item={baseItem} />)
		expect(screen.getAllByText("Test Preview").length).toBeGreaterThan(0)
	})

	it("copies the file path via the extension clipboard API", async () => {
		copyToClipboardMock.mockClear()
		render(<HtmlPreviewView item={baseItem} />)
		openKebabMenu()
		fireEvent.click(screen.getByText("Copy file path"))
		expect(copyToClipboardMock).toHaveBeenCalled()
		const req = copyToClipboardMock.mock.calls[0][0] as ReturnType<typeof StringRequest.create>
		expect(req.value).to.equal(baseItem.filePath)
		openKebabMenu()
		expect(await screen.findByText("Path copied!")).toBeInTheDocument()
	})

	it("cancels the copied-flag timer when unmounted right after a copy", async () => {
		vi.useFakeTimers()
		const clearSpy = vi.spyOn(window, "clearTimeout")
		const errors: unknown[] = []
		const onError = (event: ErrorEvent) => errors.push(event.error)
		window.addEventListener("error", onError)
		try {
			const { unmount } = render(<HtmlPreviewView item={baseItem} />)
			openKebabMenu()
			await act(async () => {
				fireEvent.click(screen.getByText("Copy file path"))
			})
			const clearsBeforeUnmount = clearSpy.mock.calls.length
			unmount()
			// Unmount must clear the pending 1.5s reset (otherwise it fires after teardown).
			expect(clearSpy.mock.calls.length).toBeGreaterThan(clearsBeforeUnmount)
			expect(() => vi.advanceTimersByTime(5000)).not.toThrow()
			expect(errors).toEqual([])
		} finally {
			window.removeEventListener("error", onError)
			clearSpy.mockRestore()
			vi.useRealTimers()
		}
	})

	it("opens the source file in the default browser via the extension", () => {
		openUrlMock.mockClear()
		render(<HtmlPreviewView item={baseItem} />)
		openKebabMenu()
		fireEvent.click(screen.getByText("Open in external browser"))
		expect(openUrlMock).toHaveBeenCalled()
		const req = openUrlMock.mock.calls[0][0] as ReturnType<typeof StringRequest.create>
		expect(req.value).to.equal(baseItem.filePath)
	})

	it("opens the source file in VS Code", () => {
		openFileMock.mockClear()
		render(<HtmlPreviewView item={baseItem} />)
		openKebabMenu()
		fireEvent.click(screen.getByText("Open source in editor"))
		expect(openFileMock).toHaveBeenCalled()
	})

	it("dispatches htmlPreviewClear on Clear click", () => {
		const spy = vi.spyOn(window, "dispatchEvent")
		render(<HtmlPreviewView item={baseItem} />)
		openKebabMenu()
		fireEvent.click(screen.getByText("Remove this preview"))
		const evt = spy.mock.calls[spy.mock.calls.length - 1][0] as CustomEvent
		expect(evt.type).to.equal("htmlPreviewClear")
		expect(evt.detail).to.deep.equal({ id: "html_test" })
		spy.mockRestore()
	})

	it("remounts the iframe with a new key after Refresh", () => {
		render(<HtmlPreviewView item={baseItem} />)
		const before = screen.getByTitle("Test Preview")
		openKebabMenu()
		fireEvent.click(screen.getByText("Reload preview iframe"))
		const after = screen.getByTitle("Test Preview")
		expect(after).toBeInTheDocument()
		expect(after).not.to.equal(before)
	})

	it("shows a helpful message when webviewUri is missing", () => {
		const item: HtmlPreviewItem = { ...baseItem, webviewUri: "", htmlContent: "" }
		render(<HtmlPreviewView item={item} />)
		expect(screen.getByText("The extension has not yet supplied a webview URI for this artifact.")).toBeInTheDocument()
	})

	it("forwards artifact/runCode postMessage to gRPC and replies to the iframe", async () => {
		runArtifactCodeMock.mockClear()
		const { container } = render(<HtmlPreviewView item={trustedAllowedItem} />)
		const iframe = container.querySelector("iframe") as HTMLIFrameElement
		expect(iframe).toBeTruthy()

		const postMessage = vi.fn()
		Object.defineProperty(iframe, "contentWindow", {
			value: { postMessage },
			configurable: true,
		})

		const event = new MessageEvent("message", {
			data: {
				source: "aihydro-artifact",
				type: "artifact/runCode",
				language: "python",
				code: "print(42)",
			},
		})
		Object.defineProperty(event, "source", { value: iframe.contentWindow, configurable: true })
		window.dispatchEvent(event)

		await vi.waitFor(() => {
			expect(runArtifactCodeMock).toHaveBeenCalled()
		})

		await vi.waitFor(() => {
			expect(postMessage).toHaveBeenCalledWith(
				expect.objectContaining({
					type: "artifact/runCodeResult",
					stdout: "42\n",
					status: "ok",
				}),
				"*",
			)
		})
	})

	it("runs A, B and C clicked while the kernel is busy in order, answering each cell once", async () => {
		runArtifactCodeMock.mockReset()
		let releaseA: (() => void) | undefined
		const calls: string[] = []
		runArtifactCodeMock.mockImplementation(async (req: { code: string }) => {
			calls.push(req.code)
			if (req.code === "A") {
				await new Promise<void>((resolve) => {
					releaseA = resolve
				})
			}
			return { stdout: `${req.code}\n`, stderr: "", status: "ok", error: "", resultRepr: "" }
		})
		const { container } = render(<HtmlPreviewView item={trustedAllowedItem} />)
		const iframe = container.querySelector("iframe") as HTMLIFrameElement
		const postMessage = vi.fn()
		Object.defineProperty(iframe, "contentWindow", { value: { postMessage }, configurable: true })
		const send = (code: string, cellId: string) => {
			const event = new MessageEvent("message", {
				data: { source: "aihydro-artifact", type: "artifact/runCode", language: "python", code, cellId },
			})
			Object.defineProperty(event, "source", { value: iframe.contentWindow, configurable: true })
			window.dispatchEvent(event)
		}
		send("A", "cell-a")
		await vi.waitFor(() => expect(calls).toEqual(["A"]))
		send("B", "cell-b")
		send("C", "cell-c")
		send("C2", "cell-c") // same cell still waiting: coalesces to the newest code, keeps its place
		releaseA?.()
		await vi.waitFor(() => expect(calls).toEqual(["A", "B", "C2"]))
		await vi.waitFor(() => {
			const answered = postMessage.mock.calls
				.map((c) => c[0])
				.filter((m) => m?.type === "artifact/runCodeResult")
				.map((m) => m.cellId)
			expect(answered).toEqual(["cell-a", "cell-b", "cell-c"])
		})
		runArtifactCodeMock.mockReset()
	})

	it("shows kernel restart in the toolbar", () => {
		render(<HtmlPreviewView item={baseItem} />)
		openKebabMenu()
		expect(screen.getByText("Restart kernel")).toBeInTheDocument()
	})

	it("shows Run Cell control in the toolbar", () => {
		render(<HtmlPreviewView item={baseItem} />)
		expect(screen.getAllByTitle(/Run focused cell \(or first cell\)|No Python cells detected/).length).toBeGreaterThan(0)
	})

	describe("execution trust gate", () => {
		const runCodeMessage = { source: "aihydro-artifact", type: "artifact/runCode", language: "python", code: "print(1)" }

		it("injects no kernel bridge into a static document", () => {
			render(<HtmlPreviewView item={inlineItem} />)
			const srcdoc = (screen.getByTitle("Test Preview") as HTMLIFrameElement).getAttribute("srcdoc") ?? ""
			expect(srcdoc).not.to.contain("artifact/runCode")
			// 3D is never offered to untrusted content: no helper, only the explicit unavailable notice.
			expect(srcdoc).not.to.contain("window.aihydro = api")
			expect(srcdoc).to.contain("3D view unavailable: this document is untrusted")
			expect(screen.getByTestId("artifact-trust-badge")).toHaveTextContent("Static document")
			expect(screen.getByText(/This is a static document\./)).toBeInTheDocument()
		})

		it("injects the kernel bridge only once a trusted document is allowed", () => {
			const { rerender } = render(<HtmlPreviewView item={trustedNotAllowedItem} />)
			let srcdoc = (screen.getByTitle("Test Preview") as HTMLIFrameElement).getAttribute("srcdoc") ?? ""
			expect(srcdoc).not.to.contain("artifact/runCode")
			rerender(<HtmlPreviewView item={trustedAllowedItem} />)
			srcdoc = (screen.getByTitle("Test Preview") as HTMLIFrameElement).getAttribute("srcdoc") ?? ""
			expect(srcdoc).to.contain("artifact/runCode")
		})

		it("never forwards runCode from a static document, even if the document posts it", async () => {
			runArtifactCodeMock.mockClear()
			const { container } = render(<HtmlPreviewView item={inlineItem} />)
			const reply = postFromIframe(container.querySelector("iframe") as HTMLIFrameElement, runCodeMessage)
			await vi.waitFor(() =>
				expect(reply).toHaveBeenCalledWith(
					expect.objectContaining({ type: "artifact/runCodeResult", status: "denied" }),
					"*",
				),
			)
			expect(runArtifactCodeMock).not.toHaveBeenCalled()
		})

		it("never forwards runCode from an unsigned module, labels it a read-only copy, and ignores a spoofed allowance", async () => {
			runArtifactCodeMock.mockClear()
			const { container } = render(<HtmlPreviewView item={unsignedItem} />)
			expect(screen.getByTestId("artifact-trust-badge")).toHaveTextContent("Read-only course copy")
			expect(screen.getByTestId("artifact-trust-bar")).toHaveTextContent(
				"This copy was downloaded without a signature, so AI-Hydro will not run its Python. Install the signed Learning Pack to run cells.",
			)
			expect(screen.queryByTestId("artifact-trust-allow")).not.toBeInTheDocument()
			expect(screen.queryByTestId("artifact-trust-revoke")).not.toBeInTheDocument()
			postFromIframe(container.querySelector("iframe") as HTMLIFrameElement, runCodeMessage)
			await Promise.resolve()
			expect(runArtifactCodeMock).not.toHaveBeenCalled()
		})

		describe("Install Learning Pack button (host chrome)", () => {
			it("is offered on a read-only course copy and opens the install flow from a real click", async () => {
				openInstallLearningPackMock.mockClear()
				render(<HtmlPreviewView item={unsignedItem} />)
				fireEvent.click(screen.getByTestId("artifact-trust-install-pack"))
				await vi.waitFor(() => expect(openInstallLearningPackMock).toHaveBeenCalledTimes(1))
			})

			it("is not offered on a static document, a trusted pack module or a failed-integrity module", () => {
				for (const item of [inlineItem, trustedNotAllowedItem, trustedAllowedItem]) {
					const { unmount } = render(<HtmlPreviewView item={item} />)
					expect(screen.queryByTestId("artifact-trust-install-pack")).not.toBeInTheDocument()
					unmount()
				}
			})

			it("cannot be triggered by messages from the document, whatever they claim", async () => {
				openInstallLearningPackMock.mockClear()
				const { container } = render(<HtmlPreviewView item={unsignedItem} />)
				const iframe = container.querySelector("iframe") as HTMLIFrameElement
				for (const type of [
					"artifact/installLearningPack",
					"artifact/openInstallLearningPack",
					"aihydro.learningPacks.install",
					"installLearningPack",
					"executeCommand",
				]) {
					postFromIframe(iframe, { source: "aihydro-artifact", type, command: "aihydro.learningPacks.install" })
				}
				await Promise.resolve()
				expect(openInstallLearningPackMock).not.toHaveBeenCalled()
			})

			it("ignores a scripted (untrusted) click on the button, which is what document script could produce", async () => {
				openInstallLearningPackMock.mockClear()
				vi.stubEnv("MODE", "production")
				try {
					render(<HtmlPreviewView item={unsignedItem} />)
					const button = screen.getByTestId("artifact-trust-install-pack")
					button.click()
					button.dispatchEvent(new MouseEvent("click", { bubbles: true }))
					fireEvent.click(button)
					await Promise.resolve()
					expect(openInstallLearningPackMock).not.toHaveBeenCalled()
				} finally {
					vi.unstubAllEnvs()
				}
			})
		})

		it("does not forward runCode from a trusted document the user has not allowed", async () => {
			runArtifactCodeMock.mockClear()
			const { container } = render(<HtmlPreviewView item={trustedNotAllowedItem} />)
			postFromIframe(container.querySelector("iframe") as HTMLIFrameElement, runCodeMessage)
			await Promise.resolve()
			expect(runArtifactCodeMock).not.toHaveBeenCalled()
		})

		it("shows Allow for a trusted document and asks the host to allow it on click", async () => {
			setExecutionAllowanceMock.mockClear()
			render(<HtmlPreviewView item={trustedNotAllowedItem} />)
			expect(screen.getByTestId("artifact-trust-badge")).toHaveTextContent("Trusted, execution off")
			fireEvent.click(screen.getByTestId("artifact-trust-allow"))
			await vi.waitFor(() => expect(setExecutionAllowanceMock).toHaveBeenCalled())
			const req = setExecutionAllowanceMock.mock.calls[0][0] as { artifactId: string; allowed: boolean }
			expect(req).toMatchObject({ artifactId: "html_trusted", allowed: true })
		})

		it("shows a visible badge and a Revoke action once allowed", async () => {
			setExecutionAllowanceMock.mockClear()
			render(<HtmlPreviewView item={trustedAllowedItem} />)
			expect(screen.getByTestId("artifact-trust-badge")).toHaveTextContent("Execution allowed")
			fireEvent.click(screen.getByTestId("artifact-trust-revoke"))
			await vi.waitFor(() => expect(setExecutionAllowanceMock).toHaveBeenCalled())
			expect(setExecutionAllowanceMock.mock.calls[0][0]).toMatchObject({ artifactId: "html_trusted", allowed: false })
		})

		describe("agent hand-off", () => {
			const batchMessage = {
				type: "aihydro-preview-event",
				kind: "user.batch_changes",
				payloadJson: JSON.stringify({ changes: [{}, {}] }),
			}

			it("does not start an agent task from a document; it stages the prompt for a user click", async () => {
				startPreviewAgentTaskMock.mockClear()
				const { container } = render(<HtmlPreviewView item={trustedAllowedItem} />)
				postFromIframe(container.querySelector("iframe") as HTMLIFrameElement, batchMessage)
				const prompt = await screen.findByTestId("agent-handoff-prompt-text")
				expect(prompt).toHaveTextContent("The user has submitted 2 changes")
				expect(startPreviewAgentTaskMock).not.toHaveBeenCalled()

				fireEvent.click(screen.getByTestId("agent-handoff-send"))
				await vi.waitFor(() => expect(startPreviewAgentTaskMock).toHaveBeenCalledTimes(1))
				expect(startPreviewAgentTaskMock.mock.calls[0][0]).toContain("The user has submitted 2 changes")
				// The host re-checks trust per document, so the artifact id travels with the request.
				expect(startPreviewAgentTaskMock.mock.calls[0][1]).toBe("html_trusted")
			})

			it("dismissing the staged prompt sends nothing", async () => {
				startPreviewAgentTaskMock.mockClear()
				const { container } = render(<HtmlPreviewView item={trustedAllowedItem} />)
				postFromIframe(container.querySelector("iframe") as HTMLIFrameElement, batchMessage)
				await screen.findByTestId("agent-handoff-prompt")
				fireEvent.click(screen.getByTestId("agent-handoff-dismiss"))
				expect(screen.queryByTestId("agent-handoff-prompt")).not.toBeInTheDocument()
				expect(startPreviewAgentTaskMock).not.toHaveBeenCalled()
			})

			it("offers no prompt at all for a static document", async () => {
				startPreviewAgentTaskMock.mockClear()
				const { container } = render(<HtmlPreviewView item={inlineItem} />)
				postFromIframe(container.querySelector("iframe") as HTMLIFrameElement, batchMessage)
				expect(await screen.findByTestId("agent-handoff-notice")).toBeInTheDocument()
				expect(screen.queryByTestId("agent-handoff-prompt")).not.toBeInTheDocument()
				expect(startPreviewAgentTaskMock).not.toHaveBeenCalled()
			})

			it("does not stage a prompt for a trusted document that is not allowed", async () => {
				const { container } = render(<HtmlPreviewView item={trustedNotAllowedItem} />)
				postFromIframe(container.querySelector("iframe") as HTMLIFrameElement, batchMessage)
				expect(await screen.findByTestId("agent-handoff-notice")).toBeInTheDocument()
				expect(screen.queryByTestId("agent-handoff-prompt")).not.toBeInTheDocument()
			})
		})
	})
})

describe("frame diagnostics over postMessage", () => {
	it("coerces a hostile or malformed reply into clamped plain data", () => {
		const hostile = sanitizeFrameDiag({
			scriptCount: "many",
			scriptSrcs: ["a".repeat(5000), 7, { toString: () => "x" }],
			bodySize: Number.POSITIVE_INFINITY,
			errors: new Array(50).fill("e"),
			diagInstalled: "yes",
			leafletPresent: 1,
		})
		expect(hostile.scriptCount).to.equal(0)
		expect(hostile.scriptSrcs).to.have.length(1)
		expect(hostile.scriptSrcs[0]).to.have.length(400)
		expect(hostile.bodySize).to.equal(0)
		expect(hostile.errors).to.have.length(6)
		expect(hostile.diagInstalled).to.equal(false)
		expect(hostile.leafletPresent).to.equal(false)
	})

	it("treats a non-object reply as an error state", () => {
		expect(sanitizeFrameDiag(null).errors[0]).to.match(/malformed/)
	})
})

describe("lesson theme signal", () => {
	const themedHtml =
		'<!doctype html><html><head><title>t</title></head><body class="aihydro-module"><h1>lesson</h1></body></html>'
	const lesson: HtmlPreviewItem = { ...inlineItem, id: "html_theme", htmlContent: themedHtml }
	const srcdocOf = () => (screen.getByTitle("Test Preview") as HTMLIFrameElement).getAttribute("srcdoc") ?? ""

	function setBodyTheme(cls: string) {
		document.body.className = cls
	}

	it("injects the theme script into a static document (no execution bridge) before author scripts", () => {
		setBodyTheme("vscode-light")
		render(<HtmlPreviewView item={lesson} />)
		const srcdoc = srcdocOf()
		expect(srcdoc).to.contain("data-aihydro-theme")
		expect(srcdoc).not.to.contain("artifact/runCode")
		// baked initial kind, placed right after <head> and ahead of the diagnostic hook
		expect(srcdoc).to.contain('apply("light")')
		expect(srcdoc.indexOf("data-aihydro-theme")).to.be.lessThan(srcdoc.indexOf("__aihydroDiag"))
	})

	it("injects it into an installed pack, and the host CSP is still emitted ahead of it", () => {
		setBodyTheme("vscode-dark")
		render(<HtmlPreviewView item={{ ...lesson, metadata: { ...lesson.metadata, artifactKind: "learning-pack-v1" } }} />)
		const srcdoc = srcdocOf()
		expect(srcdoc).to.contain("script-src 'unsafe-inline'")
		expect(srcdoc).to.contain('apply("dark")')
		expect(srcdoc.indexOf("Content-Security-Policy")).to.be.lessThan(srcdoc.indexOf("data-aihydro-theme"))
	})

	it("bakes the high-contrast kinds", () => {
		setBodyTheme("vscode-high-contrast-light")
		const { unmount } = render(<HtmlPreviewView item={lesson} />)
		expect(srcdocOf()).to.contain('apply("hc-light")')
		unmount()
		setBodyTheme("vscode-high-contrast")
		render(<HtmlPreviewView item={lesson} />)
		expect(srcdocOf()).to.contain('apply("hc-dark")')
	})

	it("pushes a theme change into the open lesson without reloading it, and answers a late request", async () => {
		setBodyTheme("vscode-light")
		render(<HtmlPreviewView item={lesson} />)
		const iframe = screen.getByTitle("Test Preview") as HTMLIFrameElement
		const before = iframe.getAttribute("srcdoc")
		const postMessage = vi.fn()
		Object.defineProperty(iframe, "contentWindow", { value: { postMessage }, configurable: true })

		await act(async () => {
			setBodyTheme("vscode-dark")
			await Promise.resolve()
		})
		expect(postMessage).toHaveBeenCalledWith({ type: "aihydro-theme", kind: "dark" }, "*")
		// same document: the iframe is not re-created or re-rendered with a new srcdoc
		expect((screen.getByTitle("Test Preview") as HTMLIFrameElement).getAttribute("srcdoc")).to.equal(before)

		postMessage.mockClear()
		const event = new MessageEvent("message", { data: { type: "aihydro-theme-request" } })
		Object.defineProperty(event, "source", { value: iframe.contentWindow, configurable: true })
		window.dispatchEvent(event)
		expect(postMessage).toHaveBeenCalledWith({ type: "aihydro-theme", kind: "dark" }, "*")

		// a message from some other window is ignored
		postMessage.mockClear()
		window.dispatchEvent(new MessageEvent("message", { data: { type: "aihydro-theme-request" } }))
		expect(postMessage).not.toHaveBeenCalled()
		setBodyTheme("")
	})
})

describe("HtmlPreviewView cell ask (Studio ask about this cell)", () => {
	const fromBridge = (type: string, extra: Record<string, unknown> = {}) => ({ source: "aihydro-artifact", type, ...extra })
	const registered = (iframe: HTMLIFrameElement, ids = ["c1", "c2"]) =>
		postFromIframe(iframe, fromBridge("artifact/cellRegistry", { cellIds: ids, pythonCount: ids.length }))

	it("stages a prompt for a registered cell and sends nothing until the learner clicks it", async () => {
		askAboutCellMock.mockClear()
		const { container } = render(<HtmlPreviewView item={trustedAllowedItem} />)
		const iframe = container.querySelector("iframe") as HTMLIFrameElement
		registered(iframe)
		postFromIframe(iframe, fromBridge("artifact/askCell", { cellId: "c2" }))
		expect(await screen.findByTestId("ask-cell-prompt")).toHaveTextContent("cell c2")
		expect(askAboutCellMock).not.toHaveBeenCalled()
		fireEvent.click(screen.getByTestId("ask-cell-send"))
		await vi.waitFor(() => expect(askAboutCellMock).toHaveBeenCalledWith("html_trusted", "c2", "ask"))
		expect(await screen.findByTestId("agent-handoff-notice")).toHaveTextContent("Added to the chat box")
	})

	it("stages an explain request from the explain control", async () => {
		askAboutCellMock.mockClear()
		const { container } = render(<HtmlPreviewView item={trustedAllowedItem} />)
		const iframe = container.querySelector("iframe") as HTMLIFrameElement
		registered(iframe)
		postFromIframe(iframe, fromBridge("artifact/explainCell", { cellId: "c1" }))
		fireEvent.click(await screen.findByTestId("ask-cell-send"))
		await vi.waitFor(() => expect(askAboutCellMock).toHaveBeenCalledWith("html_trusted", "c1", "explain"))
	})

	it("ignores a cell that is not registered or an id that is not a plain id", async () => {
		askAboutCellMock.mockClear()
		const { container } = render(<HtmlPreviewView item={trustedAllowedItem} />)
		const iframe = container.querySelector("iframe") as HTMLIFrameElement
		registered(iframe)
		for (const cellId of ["nope", "c1\n[studio-ref", 7, undefined]) {
			postFromIframe(iframe, fromBridge("artifact/askCell", { cellId }))
		}
		await Promise.resolve()
		expect(screen.queryByTestId("ask-cell-prompt")).not.toBeInTheDocument()
		expect(askAboutCellMock).not.toHaveBeenCalled()
	})

	it("while a prompt is open, a later ask or explain from the page cannot replace it", async () => {
		askAboutCellMock.mockClear()
		const { container } = render(<HtmlPreviewView item={trustedAllowedItem} />)
		const iframe = container.querySelector("iframe") as HTMLIFrameElement
		registered(iframe)
		postFromIframe(iframe, fromBridge("artifact/askCell", { cellId: "c1" }))
		expect(await screen.findByTestId("ask-cell-prompt")).toHaveTextContent("Ask AI-Hydro about cell c1")
		postFromIframe(iframe, fromBridge("artifact/explainCell", { cellId: "c2" }))
		postFromIframe(iframe, fromBridge("artifact/askCell", { cellId: "c2" }))
		await Promise.resolve()
		expect(screen.getByTestId("ask-cell-prompt")).toHaveTextContent("Ask AI-Hydro about cell c1")
		fireEvent.click(screen.getByTestId("ask-cell-send"))
		await vi.waitFor(() => expect(askAboutCellMock).toHaveBeenCalledWith("html_trusted", "c1", "ask"))
		expect(askAboutCellMock).toHaveBeenCalledTimes(1)
	})

	it("gives a document that is static, untrusted or not allowed no ask at all", async () => {
		askAboutCellMock.mockClear()
		for (const item of [inlineItem, unsignedItem, trustedNotAllowedItem]) {
			const { container, unmount } = render(<HtmlPreviewView item={item} />)
			const iframe = container.querySelector("iframe") as HTMLIFrameElement
			registered(iframe)
			postFromIframe(iframe, fromBridge("artifact/askCell", { cellId: "c1" }))
			await Promise.resolve()
			expect(screen.queryByTestId("ask-cell-prompt")).not.toBeInTheDocument()
			unmount()
		}
		expect(askAboutCellMock).not.toHaveBeenCalled()
	})
})

describe("HtmlPreviewView kernel picker (host selection is the single source of truth)", () => {
	const envA = { profileId: "profile_A", interpreterPath: "/venv/bin/python", label: "AI-Hydro .aihydro/venv", cwd: "/tmp" }
	const envB = { profileId: "profile_B", interpreterPath: "/usr/bin/python3", label: "PATH: python3", cwd: "/tmp" }

	// Host: A is the explicit selection. A python3 (B) session is still alive for this artifact,
	// and an unspecified profile resolves to that live session, which is how the old webview
	// came to adopt B and ping-pong against the host's A.
	function installHost() {
		listPythonEnvironmentsMock.mockReset()
		listPythonEnvironmentsMock.mockResolvedValue({ environments: [envA, envB], activeProfileId: "profile_A" })
		getArtifactKernelInfoMock.mockReset()
		getArtifactKernelInfoMock.mockImplementation(async (req: { profileId: string }) => {
			const live = !req.profileId || req.profileId === "profile_B"
			const env = live ? envB : envA
			return {
				artifactId: "html_trusted",
				profileId: env.profileId,
				label: env.label,
				interpreterPath: env.interpreterPath,
				state: live ? 2 : 1, // READY : STOPPED
				cwd: "/tmp",
				lastError: "",
				workspaceTrusted: true,
				kernelDirty: false,
				executionCount: 0,
			}
		})
		runArtifactCodeMock.mockReset()
		runArtifactCodeMock.mockResolvedValue({ stdout: "", stderr: "", status: "ok", error: "", resultRepr: "" })
	}

	it("settles on the host's selection, with a bounded number of kernel-info calls, and Run uses it", async () => {
		installHost()
		const { container } = render(<HtmlPreviewView item={trustedAllowedItem} />)
		await vi.waitFor(() => {
			expect(screen.getByRole("status").getAttribute("aria-label")).toContain("AI-Hydro .aihydro/venv")
		})
		// Give a ping-pong time to show itself if it were still there.
		await new Promise((r) => setTimeout(r, 150))
		expect(getArtifactKernelInfoMock.mock.calls.length).toBeLessThanOrEqual(3)
		expect(listPythonEnvironmentsMock.mock.calls.length).toBeLessThanOrEqual(3)
		expect(screen.getByRole("status").getAttribute("aria-label")).toContain("AI-Hydro .aihydro/venv")
		expect(screen.getByRole("status").getAttribute("aria-label")).not.toContain("PATH: python3")

		const iframe = container.querySelector("iframe") as HTMLIFrameElement
		postFromIframe(iframe, { source: "aihydro-artifact", type: "artifact/runCode", language: "python", code: "1+1" })
		await vi.waitFor(() => expect(runArtifactCodeMock).toHaveBeenCalled())
		expect(runArtifactCodeMock.mock.calls[0][0].profileId).toBe("profile_A")
		// Every kernel-info request after the first list names the selected profile.
		for (const [req] of getArtifactKernelInfoMock.mock.calls) {
			expect(req.profileId).toBe("profile_A")
		}
	})

	it("restart acts on the selected profile too", async () => {
		installHost()
		render(<HtmlPreviewView item={trustedAllowedItem} />)
		await vi.waitFor(() => {
			expect(screen.getByRole("status").getAttribute("aria-label")).toContain("AI-Hydro .aihydro/venv")
		})
		restartArtifactKernelMock.mockClear()
		openKebabMenu()
		fireEvent.click(screen.getByText(/restart kernel/i))
		await vi.waitFor(() => expect(restartArtifactKernelMock).toHaveBeenCalled())
		expect(restartArtifactKernelMock.mock.calls[0][0].profileId).toBe("profile_A")
	})
})

describe("HtmlPreviewView package check", () => {
	const missing = {
		state: "missing",
		missingRequired: ["matplotlib"],
		missingOptional: [],
		interpreterLabel: ".venv",
		alternatives: [{ profileId: "p9", label: "Python 3.12 (VS Code)" }],
		installable: ["matplotlib"],
		studioEnvExists: false,
		message: "",
	}
	beforeEach(() => {
		checkLessonRequirementsMock.mockReset()
		installLessonRequirementsMock.mockClear()
	})

	it("shows the card above the lesson when the host says a package is missing, asking only about the open document", async () => {
		checkLessonRequirementsMock.mockResolvedValue(missing)
		render(<HtmlPreviewView item={trustedAllowedItem} />)
		await vi.waitFor(() => expect(screen.getByTestId("requirements-card")).toBeInTheDocument())
		expect(screen.getByTestId("requirements-card-text")).toHaveTextContent(
			"This lesson needs matplotlib. Your environment (.venv) doesn't have it.",
		)
		const req = checkLessonRequirementsMock.mock.calls[0][0]
		expect(req.artifactId).toBe("html_trusted")
		expect(Object.keys(req).sort()).toEqual(["artifactId", "refresh"])
	})

	it("Install sends only the document id and shows the host's message", async () => {
		checkLessonRequirementsMock.mockResolvedValue(missing)
		render(<HtmlPreviewView item={trustedAllowedItem} />)
		await vi.waitFor(() => expect(screen.getByTestId("requirements-install")).toBeInTheDocument())
		fireEvent.click(screen.getByTestId("requirements-install"))
		await vi.waitFor(() => expect(installLessonRequirementsMock).toHaveBeenCalledOnce())
		const req = installLessonRequirementsMock.mock.calls[0][0]
		expect(Object.keys(req)).toEqual(["artifactId"])
		await vi.waitFor(() =>
			expect(screen.getByTestId("requirements-notice")).toHaveTextContent(
				"Installed. This lesson now uses the AI-Hydro Studio environment.",
			),
		)
	})

	it("Dismiss hides the card for this lesson and interpreter", async () => {
		checkLessonRequirementsMock.mockResolvedValue(missing)
		render(<HtmlPreviewView item={trustedAllowedItem} />)
		await vi.waitFor(() => expect(screen.getByTestId("requirements-dismiss")).toBeInTheDocument())
		fireEvent.click(screen.getByTestId("requirements-dismiss"))
		expect(screen.queryByTestId("requirements-card")).not.toBeInTheDocument()
	})

	it("shows nothing for a document the host does not check, and nothing for a static one", async () => {
		checkLessonRequirementsMock.mockResolvedValue({ ...missing, state: "not_applicable" })
		render(<HtmlPreviewView item={trustedAllowedItem} />)
		await new Promise((r) => setTimeout(r, 100))
		expect(screen.queryByTestId("requirements-card")).not.toBeInTheDocument()
		render(<HtmlPreviewView item={inlineItem} />)
		expect(checkLessonRequirementsMock.mock.calls.every(([r]) => r.artifactId !== "html_test_inline")).toBe(true)
	})

	it("a cell that failed on a declared package brings the card back with the cell id", async () => {
		checkLessonRequirementsMock.mockResolvedValue({ ...missing, state: "ok", missingRequired: [] })
		runArtifactCodeMock.mockResolvedValue({
			stdout: "",
			stderr: "",
			status: "error",
			error: "ModuleNotFoundError",
			resultRepr: "",
			cellId: "lh-filter",
			missingRequirements: ["matplotlib"],
		})
		const { container } = render(<HtmlPreviewView item={trustedAllowedItem} />)
		await vi.waitFor(() => expect(checkLessonRequirementsMock).toHaveBeenCalled())
		checkLessonRequirementsMock.mockResolvedValue({ ...missing, missingRequired: [] })
		const iframe = container.querySelector("iframe") as HTMLIFrameElement
		postFromIframe(iframe, {
			source: "aihydro-artifact",
			type: "artifact/runCode",
			language: "python",
			code: "import matplotlib",
			cellId: "lh-filter",
		})
		await vi.waitFor(() =>
			expect(screen.getByTestId("requirements-card-text")).toHaveTextContent(
				"Cell lh-filter couldn't find matplotlib. This lesson lists it as a requirement.",
			),
		)
	})
})
