/**
 * CourseHeader — strip that renders ABOVE HtmlPreviewToolbar when the active
 * module belongs to a course (i.e. a `course.json` was found in a parent folder).
 *
 * Phase A: identity, position bar, prev/next.
 * Phase B: completion-% progress bar (replaces position bar), Mark Complete /
 *          Mark Incomplete button, prerequisite-aware navigation, course menu
 *          with Reset Progress.
 *
 * Layout:
 *   ┌────────────────────────────────────────────────────────────────────────┐
 *   │ 📚 Course Title · authors · v1.0 · ⏱ 6h          3/5 done (60%)  ⋮   │
 *   │ ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░ 60% complete         │
 *   │ ◀ Prev  │  Module 2 of 5: Loading streamflow  │ ✓ Mark complete  Next ▶│
 *   └────────────────────────────────────────────────────────────────────────┘
 */

import React, { useEffect, useRef, useState } from "react"
import type { LearningPackScope } from "./installedPackCsp"
import type { CourseManifest, CourseModuleStatus } from "./useCourse"
import { type CourseProgressHook, canAccessCourseModule } from "./useCourseProgress"
import { chrome, ensureChromeThemeStyle } from "./chromeTheme"
import { editionLabel } from "./reviewLabels"

interface CourseHeaderProps {
	course: CourseManifest
	currentModuleId: string | null
	progress: CourseProgressHook
	onNavigate: (moduleId: string) => void
	/** Set when the active module comes from an installed Learning Pack; renders an edition/provenance chip. */
	packScope?: LearningPackScope | null
}

const ACCENT = chrome.accent
const ACCENT_DIM = chrome.accentBorder
const GREEN = chrome.ok

const STATUS_LABEL: Record<CourseModuleStatus, string> = {
	draft: "Draft",
	reviewed: "Reviewed",
	canonical: "Canonical",
}

const STATUS_STYLE: Record<CourseModuleStatus, { fg: string; bg: string; border: string }> = {
	draft: { fg: chrome.draftFg, bg: chrome.draftBg, border: chrome.draftBorder },
	reviewed: { fg: chrome.accent, bg: chrome.accentTint, border: chrome.accentBorder },
	canonical: { fg: chrome.ok, bg: chrome.okTint, border: chrome.okBorder },
}

const StatusBadge: React.FC<{ status: CourseModuleStatus; scope: "Course" | "Module" }> = ({ status, scope }) => (
	<span
		style={{
			display: "inline-flex",
			alignItems: "center",
			marginLeft: 8,
			padding: "1px 7px",
			borderRadius: 8,
			fontSize: 9,
			fontWeight: 700,
			letterSpacing: 0.3,
			textTransform: "uppercase",
			color: STATUS_STYLE[status].fg,
			border: `1px solid ${STATUS_STYLE[status].border}`,
			background: STATUS_STYLE[status].bg,
			flexShrink: 0,
		}}
		title={`${scope} editorial status: ${STATUS_LABEL[status]}`}>
		{STATUS_LABEL[status]}
	</span>
)

const PackProvenanceChip: React.FC<{ scope: LearningPackScope }> = ({ scope }) => {
	const title = [
		`Installed Learning Pack: ${scope.packId}`,
		scope.buildKind ? `build: ${scope.buildKind}` : null,
		scope.sourceCommit ? `source: ${scope.sourceCommit}` : null,
	]
		.filter(Boolean)
		.join(" \u00b7 ")
	return (
		<span style={{ fontSize: 11, display: "inline-flex", alignItems: "center", gap: 3, flexShrink: 0 }} title={title}>
			<span className="codicon codicon-verified-filled" style={{ fontSize: 11, color: chrome.ok }} />
			<span style={{ color: chrome.textDesc }}>{editionLabel(scope.edition, scope.version)}</span>
		</span>
	)
}

export const CourseHeader: React.FC<CourseHeaderProps> = ({ course, currentModuleId, progress, onNavigate, packScope }) => {
	ensureChromeThemeStyle()
	const total = course.modules.length
	const idx = currentModuleId ? course.modules.findIndex((m) => m.id === currentModuleId) : -1
	const currentIdx = idx
	const prev = currentIdx > 0 ? course.modules[currentIdx - 1] : null
	const next = currentIdx >= 0 && currentIdx < total - 1 ? course.modules[currentIdx + 1] : null
	const currentModule = currentIdx >= 0 ? course.modules[currentIdx] : null
	// A course or module marked draft, or an installed development build, is shown as Draft.
	const courseIsDraft = course.status === "draft" || packScope?.buildKind === "development"

	// Count only IDs that exist in the current course to avoid stale entries inflating the tally.
	const completedCount = course.modules.filter((m) => !!progress.progress.completed[m.id]).length
	const completionPct = progress.completionPct
	const isCurrentCompleted = currentModule ? progress.isCompleted(currentModule.id) : false

	const authorsLine = (course.authors ?? [])
		.map((a) => a.name)
		.filter(Boolean)
		.join(", ")

	const [menuOpen, setMenuOpen] = useState(false)
	const [confirmReset, setConfirmReset] = useState(false)
	const [isMarkingComplete, setIsMarkingComplete] = useState(false)
	// Auto-advance is delayed; cancel it if the header unmounts so it neither navigates nor sets state late.
	const advanceTimerRef = useRef<number | undefined>(undefined)
	useEffect(() => () => window.clearTimeout(advanceTimerRef.current), [])

	const handleMarkComplete = async () => {
		if (!currentModule || isMarkingComplete) {
			return
		}
		if (isCurrentCompleted) {
			await progress.markUncomplete(currentModule.id)
		} else {
			setIsMarkingComplete(true)
			let fresh: Awaited<ReturnType<typeof progress.markComplete>>
			try {
				fresh = await progress.markComplete(currentModule.id)
			} catch (error) {
				setIsMarkingComplete(false)
				throw error
			}
			// Auto-advance after a tick so the user sees the ✓ before navigating.
			// Keep the spinner up across the delay so the click has visible feedback.
			if (next && fresh && canAccessCourseModule(next, fresh)) {
				window.clearTimeout(advanceTimerRef.current)
				advanceTimerRef.current = window.setTimeout(() => {
					onNavigate(next.id)
					setIsMarkingComplete(false)
				}, 350)
			} else {
				setIsMarkingComplete(false)
			}
		}
	}

	const handleReset = async () => {
		await progress.reset()
		setConfirmReset(false)
		setMenuOpen(false)
	}

	return (
		<div
			style={{
				display: "flex",
				flexDirection: "column",
				background: chrome.headerBg,
				borderBottom: `1px solid ${ACCENT_DIM}`,
				flexShrink: 0,
				fontFamily: "Poppins, system-ui, sans-serif",
				position: "relative",
			}}>
			{/* ── Row 1: course identity ────────────────────────────────────── */}
			<div
				style={{
					display: "flex",
					alignItems: "center",
					gap: 10,
					padding: "6px 10px 6px 12px",
					fontSize: 12,
					color: "var(--vscode-foreground, #ddd)",
					minHeight: 28,
				}}>
				<span style={{ fontSize: 15 }} title="Course">
					📚
				</span>
				<strong style={{ color: ACCENT, fontWeight: 700, letterSpacing: 0.2 }}>{course.title}</strong>
				{courseIsDraft && <StatusBadge status="draft" scope="Course" />}
				{packScope && <PackProvenanceChip scope={packScope} />}
				{authorsLine && <span style={{ fontSize: 11, color: chrome.textDesc }}>· {authorsLine}</span>}
				{course.version && <span style={{ fontSize: 11, color: chrome.textDesc }}>· v{course.version}</span>}
				{course.estimatedHours !== undefined && (
					<span style={{ fontSize: 11, color: chrome.textDesc }}>· ⏱ {course.estimatedHours}h</span>
				)}
				<div style={{ flex: 1 }} />
				{/* Progress count */}
				<span
					style={{
						fontSize: 10,
						color: completedCount > 0 ? GREEN : chrome.textDesc,
						fontWeight: 600,
					}}
					title={`${completedCount} of ${total} modules completed`}>
					{completedCount}/{total} done
				</span>
				{/* Kebab menu */}
				<button
					aria-label="Course options"
					onClick={() => setMenuOpen((v) => !v)}
					style={{
						display: "inline-flex",
						alignItems: "center",
						justifyContent: "center",
						width: 22,
						height: 22,
						borderRadius: 4,
						background: menuOpen ? chrome.hoverMenu : "transparent",
						border: "none",
						color: "var(--vscode-foreground, #ddd)",
						cursor: "pointer",
						flexShrink: 0,
					}}
					title="Course options"
					type="button">
					<span className="codicon codicon-kebab-vertical" style={{ fontSize: 14 }} />
				</button>
			</div>

			{/* ── Kebab menu popover ─────────────────────────────────────────── */}
			{menuOpen && (
				<>
					{/* backdrop */}
					<div
						onClick={() => {
							setMenuOpen(false)
							setConfirmReset(false)
						}}
						style={{
							position: "fixed",
							inset: 0,
							zIndex: 1000,
						}}
					/>
					<div
						style={{
							position: "absolute",
							top: 32,
							right: 8,
							zIndex: 1001,
							background: "var(--vscode-menu-background, #252526)",
							border: `1px solid var(--vscode-menu-border, ${chrome.menuLine})`,
							borderRadius: 6,
							boxShadow: "0 8px 24px rgba(0,0,0,0.4)",
							padding: 4,
							minWidth: 200,
							fontSize: 12,
						}}>
						{!confirmReset ? (
							<>
								<MenuItem
									danger
									disabled={completedCount === 0}
									icon="trash"
									label={
										completedCount === 0
											? "No progress to reset"
											: `Reset progress (${completedCount} completed)`
									}
									onClick={() => setConfirmReset(true)}
								/>
								<MenuDivider />
								<MenuItem
									disabled
									icon="info"
									label={`${course.modules.length} modules · ${course.estimatedHours ?? "?"} h estimated`}
									onClick={() => {}}
								/>
							</>
						) : (
							<div style={{ padding: "6px 8px" }}>
								<div style={{ fontSize: 11, marginBottom: 8, color: "var(--vscode-foreground)" }}>
									Wipe progress for <strong>{course.title}</strong>? This cannot be undone.
								</div>
								<div style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
									<button
										onClick={() => setConfirmReset(false)}
										style={{
											padding: "3px 9px",
											fontSize: 11,
											background: "transparent",
											color: "var(--vscode-foreground)",
											border: `1px solid ${chrome.menuLine}`,
											borderRadius: 4,
											cursor: "pointer",
										}}
										type="button">
										Cancel
									</button>
									<button
										onClick={handleReset}
										style={{
											padding: "3px 9px",
											fontSize: 11,
											background: chrome.danger,
											color: chrome.onDanger,
											border: "none",
											borderRadius: 4,
											cursor: "pointer",
											fontWeight: 600,
										}}
										type="button">
										Reset
									</button>
								</div>
							</div>
						)}
					</div>
				</>
			)}

			{/* ── Completion progress bar (Phase B) ──────────────────────────── */}
			<div
				style={{
					height: 3,
					background: chrome.track,
					position: "relative",
					margin: "0 12px",
				}}>
				<div
					style={{
						position: "absolute",
						left: 0,
						top: 0,
						height: "100%",
						width: `${completionPct}%`,
						background:
							completionPct === 100
								? `linear-gradient(90deg, ${GREEN}, ${chrome.ok2})`
								: `linear-gradient(90deg, ${chrome.accent2}, ${ACCENT})`,
						transition: "width 0.35s ease",
						boxShadow: completionPct > 0 ? (completionPct === 100 ? chrome.glowOk : chrome.glowAccent) : "none",
					}}
				/>
			</div>

			{/* ── Row 2: navigation ─────────────────────────────────────────── */}
			{currentIdx >= 0 && currentModule && (
				<div
					style={{
						display: "flex",
						alignItems: "center",
						gap: 8,
						padding: "5px 12px",
						fontSize: 11,
						minHeight: 30,
					}}>
					<NavBtn direction="prev" label="Prev" onClick={() => prev && onNavigate(prev.id)} target={prev} />
					<div
						style={{
							flex: 1,
							textAlign: "center",
							color: "var(--vscode-foreground, #ddd)",
							overflow: "hidden",
							textOverflow: "ellipsis",
							whiteSpace: "nowrap",
						}}>
						{isCurrentCompleted && (
							<span className="codicon codicon-check" style={{ color: GREEN, marginRight: 6, fontSize: 12 }} />
						)}
						Module <strong>{currentIdx + 1}</strong> of <strong>{total}</strong>
						<span style={{ marginLeft: 8, opacity: 0.85 }}>· {currentModule.title}</span>
						{currentModule.status && !(courseIsDraft && currentModule.status === "draft") && (
							<StatusBadge status={currentModule.status} scope="Module" />
						)}
					</div>
					<button
						disabled={isMarkingComplete}
						onClick={handleMarkComplete}
						style={{
							display: "inline-flex",
							alignItems: "center",
							gap: 5,
							padding: "3px 11px",
							height: 22,
							background: isCurrentCompleted ? chrome.okTintStrong : chrome.accentTintMid,
							border: `1px solid ${isCurrentCompleted ? chrome.okBorder : ACCENT_DIM}`,
							borderRadius: 4,
							color: isCurrentCompleted ? GREEN : ACCENT,
							cursor: isMarkingComplete ? "default" : "pointer",
							fontSize: 11,
							fontWeight: 600,
							fontFamily: "Poppins, system-ui, sans-serif",
							flexShrink: 0,
							transition: "all 0.12s",
						}}
						title={
							isCurrentCompleted
								? "Mark this module as incomplete"
								: next
									? "Mark complete & continue to next module"
									: "Mark complete (last module)"
						}
						type="button">
						<span
							className={`codicon codicon-${isMarkingComplete ? "loading codicon-modifier-spin" : isCurrentCompleted ? "check-all" : "check"}`}
							style={{ fontSize: 12 }}
						/>
						{isMarkingComplete ? "Saving…" : isCurrentCompleted ? "Completed" : "Mark complete"}
					</button>
					<NavBtn
						blocked={next ? !progress.canAccess(next) : false}
						blockedReason={
							next
								? progress
										.missingPrerequisites(next)
										.map((id) => course.modules.find((m) => m.id === id)?.title ?? id)
										.join(", ")
								: ""
						}
						direction="next"
						label="Next"
						onClick={() => next && progress.canAccess(next) && onNavigate(next.id)}
						target={next}
					/>
				</div>
			)}
		</div>
	)
}

// ─── Submenu helpers ───────────────────────────────────────────────────────

const MenuItem: React.FC<{
	icon: string
	label: string
	onClick: () => void
	disabled?: boolean
	danger?: boolean
}> = ({ icon, label, onClick, disabled = false, danger = false }) => {
	const [hovered, setHovered] = useState(false)
	return (
		<button
			disabled={disabled}
			onClick={onClick}
			onMouseEnter={() => setHovered(true)}
			onMouseLeave={() => setHovered(false)}
			style={{
				display: "flex",
				alignItems: "center",
				gap: 8,
				width: "100%",
				padding: "5px 10px",
				background: hovered && !disabled ? chrome.hover : "transparent",
				border: "none",
				color: disabled
					? "var(--vscode-disabledForeground, #555)"
					: danger
						? "var(--vscode-errorForeground, #f48771)"
						: "var(--vscode-foreground, #ddd)",
				cursor: disabled ? "default" : "pointer",
				fontSize: 11,
				fontFamily: "Nunito, system-ui, sans-serif",
				textAlign: "left",
				borderRadius: 4,
			}}
			type="button">
			<span className={`codicon codicon-${icon}`} style={{ fontSize: 12 }} />
			{label}
		</button>
	)
}

const MenuDivider = () => <div style={{ height: 1, background: chrome.divider, margin: "3px 4px" }} />

const NavBtn: React.FC<{
	direction: "prev" | "next"
	label: string
	target: { id: string; title: string } | null
	onClick: () => void
	blocked?: boolean
	blockedReason?: string
}> = ({ direction, label, target, onClick, blocked = false, blockedReason = "" }) => {
	const enabled = !!target && !blocked
	const title = !target
		? `No ${direction === "prev" ? "previous" : "next"} module`
		: blocked
			? `Locked — complete prerequisite${blockedReason.includes(",") ? "s" : ""} first: ${blockedReason}`
			: `${direction === "prev" ? "Previous" : "Next"}: ${target.title}`
	return (
		<button
			disabled={!enabled}
			onClick={onClick}
			style={{
				display: "inline-flex",
				alignItems: "center",
				gap: 4,
				padding: "3px 10px",
				height: 22,
				background: enabled ? chrome.accentTint : "transparent",
				border: `1px solid ${enabled ? ACCENT_DIM : chrome.track}`,
				borderRadius: 4,
				color: enabled ? ACCENT : "var(--vscode-descriptionForeground, #666)",
				cursor: enabled ? "pointer" : "not-allowed",
				opacity: enabled ? 1 : blocked ? 0.5 : 0.4,
				fontSize: 11,
				fontWeight: 600,
				fontFamily: "Poppins, system-ui, sans-serif",
				flexShrink: 0,
				transition: "all 0.12s",
			}}
			title={title}
			type="button">
			{direction === "prev" && <span className="codicon codicon-arrow-left" style={{ fontSize: 11 }} />}
			{blocked && <span className="codicon codicon-lock" style={{ fontSize: 11 }} />}
			{label}
			{direction === "next" && !blocked && <span className="codicon codicon-arrow-right" style={{ fontSize: 11 }} />}
		</button>
	)
}
