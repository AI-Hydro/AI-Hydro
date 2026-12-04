import { EmptyRequest } from "@shared/proto/cline/common"
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { AccordionSection } from "@/components/common/AccordionSection"
import { HtmlPreviewServiceClient } from "@/services/grpc-client"
import { PLATFORM_CONFIG } from "../../config/platform.config"
import { useExtensionState } from "../../context/ExtensionStateContext"
import { useHtmlPreviewContext } from "../../context/HtmlPreviewContext"
import { type ArtifactIdentity, deriveArtifactIdentity } from "./artifactIdentity"
import { CommentSidebar } from "./CommentSidebar"
import { CourseNavigator } from "./CourseNavigator"
import { chrome } from "./chromeTheme"
import { courseNavigationKey, persistThenLoadCourseModule } from "./courseAgentNavigation"
import HtmlPreviewView from "./HtmlPreviewView"
import { learningPackScopeFromItem } from "./installedPackCsp"
import ModulesMarketplaceView from "./marketplace/ModulesMarketplaceView"
import { SHELL_INSTANCE_ID, SHELL_LOADED_AT, startShellReadyHandshake } from "./shellReadyHandshake"
import { resolveModuleFilePath, useCourse } from "./useCourse"
import { useCourseProgress } from "./useCourseProgress"

/**
 * HtmlPreviewPanel — container for the HTML Preview tab.
 *
 * Layout (like MapPanel):
 *   ┌─────────────┬──────────────────────────┐
 *   │ Sidebar     │  Main Content            │
 *   │ (workspace  │  ─ Toolbar              │
 *   │  files +    │  ─ Tab bar (loaded items)│
 *   │  loaded     │  ─ Preview iframe        │
 *   │  items)     │                          │
 *   └─────────────┴──────────────────────────┘
 *
 * Features:
 *  • Workspace file browser sidebar (auto-discovered .html/.htm files)
 *  • Loaded preview items with visibility/remove controls
 *  • Drag-and-drop file loading across the whole panel
 *  • Rich empty state with actionable controls
 */
export const HtmlPreviewPanel: React.FC = () => {
	const {
		items,
		snapshotLoaded,
		activeItemId,
		setActiveItemId,
		removeItem,
		clearAllItems,
		addItemFromContent,
		loadWorkspaceFile,
		manifestsById,
	} = useHtmlPreviewContext()
	const { workspaceHtmlFiles, didHydrateState } = useExtensionState()
	// Catch-up handshake with the host (see shellReadyHandshake.ts): repeat until this shell has
	// both host state and a preview snapshot.
	const shellReadyRef = useRef(false)
	shellReadyRef.current = didHydrateState && snapshotLoaded
	useEffect(
		() =>
			startShellReadyHandshake({
				getToken: () => {
					const token = (window as { __aihydroPanelToken?: unknown }).__aihydroPanelToken
					return typeof token === "string" ? token : undefined
				},
				post: (message) =>
					PLATFORM_CONFIG.postMessage({ ...message, instance: SHELL_INSTANCE_ID, loadedAt: SHELL_LOADED_AT }),
				isReady: () => shellReadyRef.current,
			}),
		[],
	)
	// Debug trail for CI traces: which panel instance renders what, and when. Several webview
	// instances can exist across reloads, so every line carries an instance id.
	const panelInstanceId = useRef(Math.random().toString(36).slice(2, 7)).current
	useEffect(() => {
		console.debug(`[HtmlPreviewPanel:${panelInstanceId}] mounted`)
		return () => console.debug(`[HtmlPreviewPanel:${panelInstanceId}] unmounted`)
	}, [panelInstanceId])
	useEffect(() => {
		console.debug(
			`[HtmlPreviewPanel:${panelInstanceId}] render state items=${items.length} active=${activeItemId ? activeItemId.slice(0, 10) : "none"} workspaceFiles=${workspaceHtmlFiles.length}`,
		)
	}, [panelInstanceId, items.length, activeItemId, workspaceHtmlFiles.length])
	const activeItem = items.find((i) => i.id === activeItemId) || items[items.length - 1]
	const learningPackScope = useMemo(() => learningPackScopeFromItem(activeItem), [activeItem?.id, activeItem?.metadata])
	// Phase A: load course manifest for the active item's file (if any)
	const { course, courseRoot, currentModuleId } = useCourse(activeItem?.filePath)
	const courseProgress = useCourseProgress(course, learningPackScope)
	const navigationKey = courseNavigationKey(course?.courseId ?? "", learningPackScope)
	const handleCourseNavigate = useCallback(
		async (moduleId: string) => {
			if (!course || !courseRoot) return
			const target = course.modules.find((m) => m.id === moduleId)
			if (!target) {
				return
			}
			// Phase B: prerequisite gate — silently no-op if locked. The UI should
			// have prevented the click already (disabled button) but defence in depth.
			if (!courseProgress.canAccess(target)) {
				return
			}
			const fullPath = resolveModuleFilePath(courseRoot, target.path)
			try {
				const loaded = await persistThenLoadCourseModule(
					navigationKey,
					moduleId,
					currentModuleId,
					courseProgress.setCurrent,
					() => loadWorkspaceFile(fullPath, target.title),
				)
				if (!loaded) {
					console.warn("[HtmlPreviewPanel] Course navigation cancelled because progress could not be persisted")
				}
			} catch (error) {
				console.warn("[HtmlPreviewPanel] Course navigation failed:", error)
			}
		},
		[
			course,
			courseRoot,
			loadWorkspaceFile,
			courseProgress.canAccess,
			courseProgress.setCurrent,
			currentModuleId,
			navigationKey,
		],
	)

	const fileInputRef = useRef<HTMLInputElement>(null)
	const [isDragOver, setIsDragOver] = useState(false)
	const [loadStatus, setLoadStatus] = useState<{ kind: "idle" | "ok" | "err"; msg: string }>({ kind: "idle", msg: "" })
	// The status line clears itself after a few seconds; a pending clear is cancelled on unmount
	// and replaced by the next one so a stale timer cannot wipe a newer message.
	const loadStatusTimerRef = useRef<number | undefined>(undefined)
	useEffect(() => () => window.clearTimeout(loadStatusTimerRef.current), [])
	const clearLoadStatusSoon = useCallback(() => {
		window.clearTimeout(loadStatusTimerRef.current)
		loadStatusTimerRef.current = window.setTimeout(() => setLoadStatus({ kind: "idle", msg: "" }), 5000)
	}, [])
	const [confirmingClear, setConfirmingClear] = useState(false)
	const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
	const [activeSection, setActiveSection] = useState<"preview" | "modules">("preview")

	// ── File picker ─────────────────────────────────────────────────────────
	const onPickFiles = () => fileInputRef.current?.click()

	const loadFile = async (file: File): Promise<void> => {
		const text = await file.text()
		await addItemFromContent(file.name, text, file.name)
	}

	const onFilesPicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
		const files = e.target.files
		if (!files || files.length === 0) {
			return
		}
		setLoadStatus({ kind: "idle", msg: "Loading…" })
		let loaded = 0
		const errors: string[] = []

		for (const file of Array.from(files)) {
			if (!/\.html?$/i.test(file.name)) {
				errors.push(`${file.name}: not an HTML file`)
				continue
			}
			try {
				await loadFile(file)
				loaded++
			} catch (err) {
				errors.push(`${file.name}: ${err instanceof Error ? err.message : String(err)}`)
			}
		}

		if (loaded > 0 && errors.length === 0) {
			setLoadStatus({ kind: "ok", msg: `Loaded ${loaded} file${loaded > 1 ? "s" : ""}.` })
		} else if (loaded > 0) {
			setLoadStatus({ kind: "ok", msg: `Loaded ${loaded}, ${errors.length} error${errors.length > 1 ? "s" : ""}.` })
		} else {
			setLoadStatus({ kind: "err", msg: errors[0] ?? "No files loaded." })
		}

		if (fileInputRef.current) {
			fileInputRef.current.value = ""
		}
		clearLoadStatusSoon()
	}

	// ── Drag-and-drop ───────────────────────────────────────────────────────
	const onDragOver = useCallback((e: React.DragEvent) => {
		e.preventDefault()
		e.dataTransfer.dropEffect = "copy"
		setIsDragOver(true)
	}, [])

	const onDragLeave = useCallback((e: React.DragEvent) => {
		e.preventDefault()
		setIsDragOver(false)
	}, [])

	const onDrop = useCallback(
		async (e: React.DragEvent) => {
			e.preventDefault()
			setIsDragOver(false)
			const files = Array.from(e.dataTransfer.files).filter((f) => /\.html?$/i.test(f.name))
			if (files.length === 0) {
				return
			}
			setLoadStatus({ kind: "idle", msg: "Loading…" })
			let loaded = 0
			const errors: string[] = []
			for (const file of files) {
				try {
					await loadFile(file)
					loaded++
				} catch (err) {
					errors.push(`${file.name}: ${err instanceof Error ? err.message : String(err)}`)
				}
			}
			if (loaded > 0 && errors.length === 0) {
				setLoadStatus({ kind: "ok", msg: `Loaded ${loaded} file${loaded > 1 ? "s" : ""}.` })
			} else if (loaded > 0) {
				setLoadStatus({ kind: "ok", msg: `Loaded ${loaded}, ${errors.length} error${errors.length > 1 ? "s" : ""}.` })
			} else {
				setLoadStatus({ kind: "err", msg: errors[0] ?? "No files loaded." })
			}
			clearLoadStatusSoon()
		},
		[addItemFromContent, clearLoadStatusSoon],
	)

	// ── Clear all ───────────────────────────────────────────────────────────
	const handleClearAll = async () => {
		try {
			await clearAllItems()
		} catch (err) {
			console.error("Failed to clear all previews:", err)
		} finally {
			setConfirmingClear(false)
		}
	}

	// ── Activate a workspace file (load it if not already present) ─────────
	const activateWorkspaceFile = useCallback(
		async (filePath: string, name: string) => {
			const existing = items.find((i) => i.filePath === filePath)
			if (existing) {
				setActiveItemId(existing.id)
				return
			}
			// Not loaded yet — ask the extension to read and preview it
			setLoadStatus({ kind: "idle", msg: `Loading ${name}…` })
			try {
				await loadWorkspaceFile(filePath, name)
				setLoadStatus({ kind: "ok", msg: `Loaded ${name}.` })
			} catch (err) {
				const msg = err instanceof Error ? err.message : String(err)
				setLoadStatus({ kind: "err", msg: `Failed to load ${name}: ${msg}` })
			}
			clearLoadStatusSoon()
		},
		[items, setActiveItemId, loadWorkspaceFile, clearLoadStatusSoon],
	)

	const fg = "var(--vscode-foreground, #ddd)"
	const border = "var(--vscode-panel-border, rgba(255,255,255,0.12))"
	const _subtle = "var(--vscode-panel-background, rgba(255,255,255,0.06))"
	const danger = chrome.errFg
	// UI refinement: when collapsed, the sidebar disappears entirely (width 0).
	// The hamburger ≡ button in the main HtmlPreviewToolbar re-opens it.
	const sidebarWidth = sidebarCollapsed ? 0 : 240

	// (No debug-banner hiding needed — the new VscodeHtmlPreviewProvider does
	// not inject a pre-React banner.)
	useEffect(() => undefined, [])

	return (
		<div
			className="html-preview-panel"
			onDragLeave={onDragLeave}
			onDragOver={onDragOver}
			onDrop={onDrop}
			style={{
				display: "flex",
				flexDirection: "row",
				width: "100%",
				height: "100%",
				overflow: "hidden",
				position: "relative",
				background: "var(--vscode-editor-background, #1e1e1e)",
			}}>
			<input
				accept=".html,.htm"
				multiple
				onChange={onFilesPicked}
				ref={fileInputRef}
				style={{ display: "none" }}
				type="file"
			/>

			{/* Drag overlay */}
			{isDragOver && (
				<div
					style={{
						position: "absolute",
						inset: 0,
						zIndex: 50,
						background: chrome.dropBg,
						border: "2px dashed var(--vscode-focusBorder, #0e639c)",
						display: "flex",
						alignItems: "center",
						justifyContent: "center",
						pointerEvents: "none",
					}}>
					<div
						style={{
							padding: "24px 32px",
							background: "var(--vscode-editor-background)",
							borderRadius: 8,
							boxShadow: "0 4px 16px rgba(0,0,0,0.3)",
							textAlign: "center",
						}}>
						<div style={{ fontSize: 32, marginBottom: 8 }}>📄</div>
						<div style={{ fontSize: 14, fontWeight: 600, color: fg }}>Drop HTML files here</div>
						<div style={{ fontSize: 11, opacity: 0.7, marginTop: 4, color: fg }}>.html · .htm</div>
					</div>
				</div>
			)}

			{/* ── Sidebar ───────────────────────────────────────────────────────── */}
			<div
				style={{
					width: sidebarWidth,
					minWidth: sidebarWidth,
					height: "100%",
					// No border when fully collapsed (sidebarWidth === 0)
					borderRight: sidebarCollapsed ? "none" : `1px solid ${border}`,
					background: "var(--vscode-sideBar-background, var(--vscode-editor-background))",
					display: "flex",
					flexDirection: "column",
					overflow: "hidden",
					transition: "width 0.2s ease",
				}}>
				{/* Sidebar header removed — toolbar hamburger ≡ controls open/close,
				    and the accordion sections (Files/Modules/Edit requests) need no title. */}

				{!sidebarCollapsed && (
					<div style={{ flex: 1, overflow: "auto" }}>
						{/* ─── Course accordion (Phase A) — only when course.json detected ── */}
						{course && (
							<AccordionSection
								badge={course.modules.length}
								defaultOpen={true}
								icon="book"
								persistKey="course"
								title={course.title || "Course"}>
								<CourseNavigator
									course={course}
									currentModuleId={currentModuleId}
									onNavigate={handleCourseNavigate}
									progress={courseProgress}
								/>
							</AccordionSection>
						)}
						{/* ─── Files accordion ──────────────────────────────────── */}
						<AccordionSection
							badge={workspaceHtmlFiles.length + items.length || undefined}
							defaultOpen={!course}
							icon="files"
							persistKey="files"
							title="Files">
							{workspaceHtmlFiles.length > 0 && (
								<div style={{ marginBottom: 10 }}>
									<div
										style={{
											fontSize: 10,
											color: "var(--vscode-descriptionForeground, #999)",
											padding: "2px 12px 4px",
											fontWeight: 600,
										}}>
										Workspace ({workspaceHtmlFiles.length})
									</div>
									{workspaceHtmlFiles.map((file) => {
										const isLoaded = items.some((i) => i.filePath === file.path)
										return (
											<div
												key={file.path}
												onClick={() => activateWorkspaceFile(file.path, file.name)}
												style={{
													display: "flex",
													alignItems: "center",
													gap: 6,
													padding: "4px 12px",
													fontSize: 11,
													color: isLoaded ? "var(--vscode-list-activeSelectionForeground, #fff)" : fg,
													cursor: "pointer",
													background: isLoaded
														? "var(--vscode-list-activeSelectionBackground, #0e639c)"
														: "transparent",
													borderRadius: 3,
													margin: "0 4px 2px",
												}}
												title={file.path}>
												<span className="codicon codicon-globe" style={{ fontSize: 11, opacity: 0.7 }} />
												<span className="truncate" style={{ flex: 1, minWidth: 0 }}>
													{file.name}
												</span>
												{isLoaded && <span style={{ fontSize: 9, opacity: 0.5 }}>✓</span>}
											</div>
										)
									})}
								</div>
							)}
							{items.length > 0 && (
								<div>
									<div
										style={{
											fontSize: 10,
											color: "var(--vscode-descriptionForeground, #999)",
											padding: "2px 12px 4px",
											fontWeight: 600,
										}}>
										Loaded ({items.length})
									</div>
									{items.map((item) => {
										const isActive = item.id === activeItemId
										const manifest = manifestsById[item.id]
										const displayTitle = manifest?.title || item.title || "Document"
										const authorLine = manifest?.authors
											?.map((a) => a?.name)
											.filter(Boolean)
											.join(", ")
										const subParts: string[] = []
										if (manifest?.level) {
											subParts.push(String(manifest.level))
										}
										if (manifest?.estimated_minutes) {
											subParts.push(`${manifest.estimated_minutes} min`)
										}
										if (manifest?.license) {
											subParts.push(String(manifest.license))
										}
										const subline = subParts.join(" · ")
										return (
											<SidebarItemCard
												authorLine={authorLine}
												displayTitle={displayTitle}
												fg={fg}
												identity={deriveArtifactIdentity(item, manifest)}
												isActive={isActive}
												isModule={Boolean(manifest)}
												key={item.id}
												onRemove={() => removeItem(item.id)}
												onSelect={() => setActiveItemId(item.id)}
												subline={subline}
											/>
										)
									})}
								</div>
							)}
							{workspaceHtmlFiles.length === 0 && items.length === 0 && (
								<div
									style={{
										padding: "12px 12px 8px",
										fontSize: 11,
										color: "var(--vscode-descriptionForeground, #888)",
									}}>
									No documents yet.
								</div>
							)}
						</AccordionSection>

						{/* ─── Modules accordion ────────────────────────────────── */}
						<AccordionSection icon="library" persistKey="modules" title="Modules">
							<div style={{ padding: "6px 8px" }}>
								<button
									onClick={() => setActiveSection(activeSection === "modules" ? "preview" : "modules")}
									style={{
										width: "100%",
										padding: "6px 10px",
										borderRadius: 6,
										border: "1px solid var(--vscode-button-border, transparent)",
										background:
											activeSection === "modules"
												? "var(--vscode-button-background, #0e639c)"
												: "var(--vscode-button-secondaryBackground, rgba(125,211,252,0.1))",
										color:
											activeSection === "modules"
												? "var(--vscode-button-foreground, #fff)"
												: "var(--vscode-foreground, #cccccc)",
										fontFamily: "Poppins, system-ui, sans-serif",
										fontSize: 11,
										fontWeight: 600,
										cursor: "pointer",
									}}
									type="button">
									{activeSection === "modules" ? "Close Marketplace" : "Open Module Marketplace"}
								</button>
								<div
									style={{
										marginTop: 8,
										fontSize: 10,
										color: "var(--vscode-descriptionForeground, #888)",
										lineHeight: 1.4,
									}}>
									Browse the AI-Hydro catalogue. Catalogue lessons are checked against the Modules index and
									stay read-only until you allow code. Each entry shows its declared licence.
								</div>
							</div>
						</AccordionSection>

						{/* ─── Edit requests accordion (queue of pending edit instructions to the agent) ─ */}
						<AccordionSection icon="comment-discussion" persistKey="comments" title="Requests to agent">
							{activeItem ? (
								<CommentSidebar
									iframeWindow={
										null /* Send/Clear live in the Edit Mode bar; the sidebar only lists the queue */
									}
									moduleId={activeItem.id}
								/>
							) : (
								<div
									style={{
										padding: "12px",
										fontSize: 11,
										color: "var(--vscode-descriptionForeground, #888)",
									}}>
									Open a document to see its pending edit requests.
								</div>
							)}
						</AccordionSection>
					</div>
				)}

				{/* Sidebar footer — Add document + Clear All */}
				{!sidebarCollapsed && (
					<div
						style={{
							padding: "6px 8px",
							borderTop: `1px solid ${border}`,
							display: "flex",
							flexDirection: "column",
							gap: 4,
						}}>
						<button
							onClick={onPickFiles}
							style={{
								width: "100%",
								padding: "5px 0",
								minHeight: 24,
								fontSize: 11,
								fontWeight: 500,
								background: "var(--vscode-button-background, #0e639c)",
								color: "var(--vscode-button-foreground, #fff)",
								border: "none",
								borderRadius: 3,
								cursor: "pointer",
								display: "flex",
								alignItems: "center",
								justifyContent: "center",
								gap: 4,
							}}
							type="button">
							<span className="codicon codicon-add" style={{ fontSize: 11 }} />
							Add document
						</button>
						{items.length > 0 &&
							(confirmingClear ? (
								<div style={{ display: "flex", gap: 4, alignItems: "center", justifyContent: "center" }}>
									<span style={{ fontSize: 10, color: danger }}>Remove all {items.length}?</span>
									<button
										onClick={handleClearAll}
										style={{
											padding: "2px 7px",
											fontSize: 10,
											background: chrome.danger,
											color: chrome.onDanger,
											border: "none",
											borderRadius: 3,
											cursor: "pointer",
										}}
										type="button">
										Yes
									</button>
									<button
										onClick={() => setConfirmingClear(false)}
										style={{
											padding: "2px 7px",
											fontSize: 10,
											background: "transparent",
											color: fg,
											border: `1px solid ${border}`,
											borderRadius: 3,
											cursor: "pointer",
										}}
										type="button">
										No
									</button>
								</div>
							) : (
								<button
									onClick={() => setConfirmingClear(true)}
									style={{
										width: "100%",
										padding: "3px 0",
										fontSize: 10,
										background: "transparent",
										color: danger,
										border: "none",
										cursor: "pointer",
										opacity: 0.7,
									}}
									title="Remove all loaded documents"
									type="button">
									Clear all documents
								</button>
							))}
					</div>
				)}
			</div>

			{/* ── Main Content ──────────────────────────────────────────────────── */}
			<div
				style={{
					display: "flex",
					flexDirection: "column",
					flex: "1 1 auto",
					minWidth: 0,
					minHeight: 0,
					overflow: "hidden",
				}}>
				{/* Panel chrome: tab bar only (header removed — its info is in the main toolbar).
				    The "AI-Hydro Studio" title, side-panel toggle, and Modules link all live in
				    HtmlPreviewToolbar or the side-panel accordion now. Load status surfaces
				    via the inline toast at the bottom (kept for error cases). */}
				<div
					style={{
						background: "var(--vscode-editor-background)",
						flex: "0 0 auto",
					}}>
					{/* Inline load status toast — only when there's something to show */}
					{loadStatus.msg && (
						<div
							style={{
								padding: "3px 12px",
								fontSize: 11,
								color: loadStatus.kind === "err" ? danger : "var(--vscode-descriptionForeground, #888)",
								background: loadStatus.kind === "err" ? chrome.errBg : chrome.tintFaint,
								borderBottom: `1px solid ${border}`,
								overflow: "hidden",
								textOverflow: "ellipsis",
								whiteSpace: "nowrap",
							}}>
							{loadStatus.msg}
						</div>
					)}

					{/* Tab bar for multiple previews */}
					{items.length > 1 && (
						<div
							className="flex items-center border-b border-[var(--vscode-panel-border)] bg-[var(--vscode-editor-background)] overflow-x-auto"
							style={{ minHeight: 32 }}>
							{items.map((item) => {
								const isActive = item.id === activeItemId
								return (
									<div
										aria-selected={isActive}
										className={`group
													flex items-center gap-1.5 px-3 py-1.5 text-xs whitespace-nowrap
													transition-colors border-r border-[var(--vscode-panel-border)] cursor-pointer
													${
														isActive
															? "bg-[var(--vscode-list-activeSelectionBackground)] text-[var(--vscode-list-activeSelectionForeground)]"
															: "text-[var(--vscode-foreground)] hover:bg-[var(--vscode-list-hoverBackground)]"
													}
												`}
										key={item.id}
										onClick={() => setActiveItemId(item.id)}
										role="tab"
										title={item.title || "AI-Hydro Studio"}>
										<span className="truncate max-w-[120px]">{item.title || "Document"}</span>
										<span
											aria-label={`Close ${item.title || "preview"}`}
											className="ml-1 p-0.5 rounded opacity-0 group-hover:opacity-100 hover:bg-[var(--vscode-button-secondaryHoverBackground)] transition-opacity cursor-pointer"
											onClick={(e) => {
												e.stopPropagation()
												removeItem(item.id)
											}}
											onKeyDown={(e) => {
												if (e.key === "Enter" || e.key === " ") {
													e.preventDefault()
													e.stopPropagation()
													removeItem(item.id)
												}
											}}
											role="button"
											tabIndex={0}
											title="Close preview">
											<svg
												fill="none"
												height="10"
												stroke="currentColor"
												strokeLinecap="round"
												strokeLinejoin="round"
												strokeWidth="2"
												viewBox="0 0 24 24"
												width="10">
												<line x1="18" x2="6" y1="6" y2="18" />
												<line x1="6" x2="18" y1="6" y2="18" />
											</svg>
										</span>
									</div>
								)
							})}
						</div>
					)}
				</div>

				{/* Main content area */}
				<div
					style={{
						flex: "1 1 auto",
						minHeight: 0,
						minWidth: 0,
						position: "relative",
						overflow: "hidden",
						display: "flex",
						flexDirection: "column",
					}}>
					{activeSection === "modules" ? (
						<div style={{ flex: "1 1 auto", overflowY: "auto", minHeight: 0 }}>
							<ModulesMarketplaceView />
						</div>
					) : items.length === 0 ? (
						<EmptyState
							isDragOver={isDragOver}
							onAddFile={onPickFiles}
							onBrowseCourses={() => setActiveSection("modules")}
							workspaceCount={workspaceHtmlFiles.length}
						/>
					) : (
						<HtmlPreviewView
							item={activeItem}
							onToggleSidePanel={() => setSidebarCollapsed((v) => !v)}
							sidePanelOpen={!sidebarCollapsed}
						/>
					)}
				</div>
			</div>
		</div>
	)
}

// ─── Empty State ───────────────────────────────────────────────────────────

const EmptyState: React.FC<{
	onAddFile: () => void
	onBrowseCourses: () => void
	isDragOver: boolean
	workspaceCount: number
}> = ({ onAddFile, onBrowseCourses, isDragOver, workspaceCount }) => {
	// Reopens an already-installed course at its saved module; the host never installs from this button.
	const onOpenInstalledCourse = useCallback(async () => {
		try {
			await HtmlPreviewServiceClient.openInstalledLearningPack(EmptyRequest.create())
		} catch (err) {
			console.error("[HtmlPreviewPanel] Failed to open an installed course:", err)
		}
	}, [])
	const fg = "var(--vscode-foreground, #ddd)"
	const border = "var(--vscode-panel-border, rgba(255,255,255,0.12))"
	const primary: React.CSSProperties = {
		padding: "8px 16px",
		minHeight: 28,
		fontSize: 12,
		fontWeight: 500,
		background: "var(--vscode-button-background, #0e639c)",
		color: "var(--vscode-button-foreground, #fff)",
		border: "none",
		borderRadius: 4,
		cursor: "pointer",
		display: "flex",
		alignItems: "center",
		gap: 6,
	}
	const secondary: React.CSSProperties = {
		...primary,
		background: "var(--vscode-button-secondaryBackground, rgba(125,211,252,0.1))",
		color: "var(--vscode-button-secondaryForeground, var(--vscode-foreground, #ccc))",
		border: `1px solid ${border}`,
	}

	return (
		<div
			className="flex h-full w-full items-center justify-center"
			data-testid="studio-empty-state"
			style={{
				background: "var(--vscode-editor-background)",
				opacity: isDragOver ? 0.3 : 1,
				transition: "opacity 0.2s",
			}}>
			<div
				className="flex flex-col items-center gap-4"
				style={{ maxWidth: 440, padding: 32, textAlign: "center", color: fg }}>
				<h3 style={{ fontSize: 15, fontWeight: 600, margin: 0, color: fg }}>AI-Hydro Studio</h3>
				<p style={{ fontSize: 12, lineHeight: 1.6, opacity: 0.8, margin: 0, color: fg }}>
					Nothing is open yet. Start from one of these.
					{workspaceCount > 0
						? ` ${workspaceCount} HTML file${workspaceCount === 1 ? "" : "s"} in this workspace are listed under Files in the sidebar.`
						: ""}
				</p>

				<div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
					<button onClick={onBrowseCourses} style={primary} type="button">
						<span className="codicon codicon-library" />
						<span>Browse courses</span>
					</button>
					<button
						data-testid="studio-open-installed-course"
						onClick={() => void onOpenInstalledCourse()}
						style={secondary}
						type="button">
						<span className="codicon codicon-mortar-board" />
						<span>Open an installed course</span>
					</button>
					<button onClick={onAddFile} style={secondary} type="button">
						<span className="codicon codicon-add" />
						<span>Add a document</span>
					</button>
				</div>

				<ul
					style={{
						fontSize: 11,
						lineHeight: 1.7,
						opacity: 0.8,
						margin: 0,
						paddingLeft: 16,
						textAlign: "left",
						color: fg,
					}}>
					<li>
						<strong>Open a Learning Pack:</strong> use <em>Open an installed course</em> if it is already installed.
						Otherwise run <em>AI-Hydro: Install Learning Pack</em> from the Command Palette, or right-click a{" "}
						<code>.aihydropack</code> file in the Explorer.
					</li>
					<li>
						<strong>Make a report:</strong> ask the AI-Hydro agent in the chat for a report or dashboard. It opens
						here when it is ready.
					</li>
				</ul>
			</div>
		</div>
	)
}

// ─── SidebarItemCard ────────────────────────────────────────────────────────
// Rich 3-line card for loaded items: icon + title + author + metadata pill.
// Uses onMouseEnter/Leave for hover-fade close button (no CSS modules needed).

// Muted category colors for the capability badge — distinct hues, readable in
// both themes because they sit on a translucent tint of the same hue.
const CAPABILITY_BADGE_TONE: Record<ArtifactIdentity["capability"], BadgeTone> = {
	executable: "capExecutable", // green — runnable
	module: "capModule", // blue — module, non-executable
	"installed-pack": "capPack", // violet — signed pack
	static: "capStatic", // grey — inert document
}

type BadgeTone = "capExecutable" | "capModule" | "capPack" | "capStatic"

const Badge: React.FC<{ label: string; tone: BadgeTone; title?: string }> = ({ label, tone, title }) => (
	<span
		style={{
			display: "inline-flex",
			alignItems: "center",
			fontSize: 9,
			fontWeight: 600,
			lineHeight: 1.2,
			padding: "1px 5px",
			borderRadius: 3,
			color: chrome[`${tone}Fg`],
			background: chrome[`${tone}Bg`],
			border: `1px solid ${chrome[`${tone}Border`]}`,
			whiteSpace: "nowrap",
		}}
		title={title}>
		{label}
	</span>
)

const SidebarItemCard: React.FC<{
	isActive: boolean
	isModule: boolean
	displayTitle: string
	authorLine: string | undefined
	subline: string
	identity: ArtifactIdentity
	fg: string
	onSelect: () => void
	onRemove: () => void
}> = ({ isActive, isModule, displayTitle, authorLine, subline, identity, fg, onSelect, onRemove }) => {
	const [hovered, setHovered] = useState(false)

	const bg = isActive ? "var(--vscode-list-activeSelectionBackground, #0e639c)" : hovered ? chrome.hoverCard : "transparent"

	const textColor = isActive ? "var(--vscode-list-activeSelectionForeground, #fff)" : fg
	const metaColor = isActive ? chrome.selMeta : "var(--vscode-descriptionForeground, #888)"

	return (
		<div
			onClick={onSelect}
			onMouseEnter={() => setHovered(true)}
			onMouseLeave={() => setHovered(false)}
			style={{
				display: "flex",
				alignItems: "flex-start",
				gap: 6,
				padding: "6px 10px",
				cursor: "pointer",
				background: bg,
				borderLeft: isActive ? "2px solid var(--vscode-textLink-foreground, #00A3FF)" : "2px solid transparent",
				borderRadius: "0 3px 3px 0",
				margin: "0 4px 2px 2px",
				transition: "background 0.12s",
			}}>
			{/* Icon */}
			<span
				style={{
					fontSize: 14,
					flexShrink: 0,
					marginTop: 1,
					lineHeight: 1,
				}}>
				{isModule ? "🎓" : "📄"}
			</span>

			{/* Text column */}
			<span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 1 }}>
				<span
					style={{
						fontSize: 11,
						fontWeight: 600,
						color: textColor,
						overflow: "hidden",
						textOverflow: "ellipsis",
						whiteSpace: "nowrap",
					}}
					title={displayTitle}>
					{displayTitle}
				</span>
				{authorLine && (
					<span
						style={{
							fontSize: 10,
							color: metaColor,
							overflow: "hidden",
							textOverflow: "ellipsis",
							whiteSpace: "nowrap",
						}}
						title={authorLine}>
						{authorLine}
					</span>
				)}
				{subline && (
					<span
						style={{
							fontSize: 10,
							color: metaColor,
							overflow: "hidden",
							textOverflow: "ellipsis",
							whiteSpace: "nowrap",
						}}>
						{subline}
					</span>
				)}

				{/* Capability + profile badges — disambiguate same-named artifacts
				    from different build profiles / editions (redesign brief §8.1). */}
				<span style={{ display: "flex", gap: 4, marginTop: 2, flexWrap: "wrap" }}>
					<Badge
						label={identity.capabilityLabel}
						title={`Capability: ${identity.capabilityLabel}`}
						tone={CAPABILITY_BADGE_TONE[identity.capability]}
					/>
					{identity.profile && (
						<Badge
							label={identity.profile}
							title={
								identity.profileSource === "pack-edition"
									? `Learning Pack edition: ${identity.profile}`
									: `Build profile: ${identity.profile}`
							}
							tone="capModule"
						/>
					)}
				</span>

				{/* Disambiguating source path — the basename alone is often
				    identical across profiles, so show the trailing segments. */}
				<span
					style={{
						fontSize: 9,
						color: metaColor,
						overflow: "hidden",
						textOverflow: "ellipsis",
						whiteSpace: "nowrap",
						marginTop: 1,
					}}
					title={identity.sourcePath}>
					{identity.sourceLabel}
				</span>
			</span>

			{/* Close button — fades in on hover */}
			<button
				onClick={(e) => {
					e.stopPropagation()
					onRemove()
				}}
				style={{
					width: 18,
					height: 18,
					display: "inline-flex",
					alignItems: "center",
					justifyContent: "center",
					padding: 0,
					background: "transparent",
					border: "none",
					color: textColor,
					cursor: "pointer",
					opacity: hovered || isActive ? 0.6 : 0,
					transition: "opacity 0.15s",
					flexShrink: 0,
					fontSize: 13,
					borderRadius: 3,
				}}
				title="Remove preview"
				type="button">
				×
			</button>
		</div>
	)
}

export default HtmlPreviewPanel
