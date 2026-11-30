import { act, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { CourseHeader } from "../CourseHeader"
import type { LearningPackScope } from "../installedPackCsp"
import type { CourseManifest } from "../useCourse"
import type { CourseProgress, CourseProgressHook } from "../useCourseProgress"

const course: CourseManifest = {
	courseId: "phase2-course",
	title: "Phase 2 course",
	modules: [
		{ id: "module-1", path: "module-1/module.html", title: "Module 1" },
		{
			id: "module-2",
			path: "module-2/module.html",
			title: "Module 2",
			prerequisites: ["module-1"],
		},
	],
}

const initialProgress: CourseProgress = {
	courseId: course.courseId,
	startedAt: 1,
	lastVisitedAt: 1,
	currentModuleId: "module-1",
	completed: {},
}

function progressHook(markComplete: CourseProgressHook["markComplete"]): CourseProgressHook {
	return {
		progress: initialProgress,
		loading: false,
		isCompleted: () => false,
		// These helpers intentionally represent the current render's stale snapshot.
		canAccess: () => false,
		missingPrerequisites: () => ["module-1"],
		completionPct: 0,
		markComplete,
		markUncomplete: vi.fn().mockResolvedValue(undefined),
		reset: vi.fn().mockResolvedValue(undefined),
		setCurrent: vi.fn().mockResolvedValue(undefined),
		refresh: vi.fn().mockResolvedValue(undefined),
	}
}

async function markCompleteAndFlush(): Promise<void> {
	await act(async () => {
		fireEvent.click(screen.getByRole("button", { name: "Mark complete" }))
		await Promise.resolve()
	})
}

describe("CourseHeader completion navigation", () => {
	beforeEach(() => vi.useFakeTimers())
	afterEach(() => {
		vi.clearAllTimers()
		vi.useRealTimers()
	})

	it("auto-advances using the freshly persisted progress snapshot", async () => {
		const fresh: CourseProgress = {
			...initialProgress,
			lastVisitedAt: 2,
			completed: { "module-1": { completedAt: 2 } },
		}
		const markComplete = vi.fn().mockResolvedValue(fresh)
		const onNavigate = vi.fn()

		render(
			<CourseHeader
				course={course}
				currentModuleId="module-1"
				onNavigate={onNavigate}
				progress={progressHook(markComplete)}
			/>,
		)

		await markCompleteAndFlush()
		expect(markComplete).toHaveBeenCalledWith("module-1")
		expect(onNavigate).not.toHaveBeenCalled()

		act(() => vi.advanceTimersByTime(350))
		expect(onNavigate).toHaveBeenCalledOnce()
		expect(onNavigate).toHaveBeenCalledWith("module-2")
	})

	it("does not navigate when completion persistence fails", async () => {
		const onNavigate = vi.fn()
		render(
			<CourseHeader
				course={course}
				currentModuleId="module-1"
				onNavigate={onNavigate}
				progress={progressHook(vi.fn().mockResolvedValue(null))}
			/>,
		)

		await markCompleteAndFlush()
		act(() => vi.advanceTimersByTime(350))
		expect(onNavigate).not.toHaveBeenCalled()
	})

	it("does not navigate while another prerequisite remains incomplete", async () => {
		const courseWithAnotherPrerequisite: CourseManifest = {
			...course,
			modules: [course.modules[0], { ...course.modules[1], prerequisites: ["module-1", "required-lab"] }],
		}
		const fresh: CourseProgress = {
			...initialProgress,
			lastVisitedAt: 2,
			completed: { "module-1": { completedAt: 2 } },
		}
		const onNavigate = vi.fn()

		render(
			<CourseHeader
				course={courseWithAnotherPrerequisite}
				currentModuleId="module-1"
				onNavigate={onNavigate}
				progress={progressHook(vi.fn().mockResolvedValue(fresh))}
			/>,
		)

		await markCompleteAndFlush()
		act(() => vi.advanceTimersByTime(350))
		expect(onNavigate).not.toHaveBeenCalled()
	})
})
describe("CourseHeader module metadata", () => {
	const courseWithStatus: CourseManifest = {
		...course,
		modules: [{ ...course.modules[0], status: "draft" }, course.modules[1]],
	}

	it("renders the module status badge when the current module has one", () => {
		render(
			<CourseHeader
				course={courseWithStatus}
				currentModuleId="module-1"
				onNavigate={vi.fn()}
				progress={progressHook(vi.fn().mockResolvedValue(null))}
			/>,
		)
		expect(screen.getByText("Draft")).toBeInTheDocument()
	})

	it("renders no status badge when the module omits status", () => {
		render(
			<CourseHeader
				course={course}
				currentModuleId="module-1"
				onNavigate={vi.fn()}
				progress={progressHook(vi.fn().mockResolvedValue(null))}
			/>,
		)
		expect(screen.queryByText("Draft")).not.toBeInTheDocument()
		expect(screen.queryByText("Reviewed")).not.toBeInTheDocument()
		expect(screen.queryByText("Canonical")).not.toBeInTheDocument()
	})

	it("renders an installed-edition chip with version when packScope is present", () => {
		const packScope: LearningPackScope = {
			packId: "hmfp",
			courseId: course.courseId,
			edition: "student",
			moduleId: "module-1",
			version: "1.2.0",
		}
		render(
			<CourseHeader
				course={course}
				currentModuleId="module-1"
				onNavigate={vi.fn()}
				packScope={packScope}
				progress={progressHook(vi.fn().mockResolvedValue(null))}
			/>,
		)
		expect(screen.getByText("Student edition \u00b7 v1.2.0")).toBeInTheDocument()
	})

	it("renders no installed-edition chip for a generic (non-pack) course", () => {
		render(
			<CourseHeader
				course={course}
				currentModuleId="module-1"
				onNavigate={vi.fn()}
				progress={progressHook(vi.fn().mockResolvedValue(null))}
			/>,
		)
		expect(screen.queryByText(/edition/i)).not.toBeInTheDocument()
	})

	it("shows Draft when the course itself is draft, once, even if the module is also draft", () => {
		render(
			<CourseHeader
				course={{ ...courseWithStatus, status: "draft" }}
				currentModuleId="module-1"
				onNavigate={vi.fn()}
				progress={progressHook(vi.fn().mockResolvedValue(null))}
			/>,
		)
		expect(screen.getAllByText("Draft")).toHaveLength(1)
	})

	it("shows Draft for an installed development-build pack even when course.json carries no status", () => {
		const packScope: LearningPackScope = {
			packId: "hmfp",
			courseId: course.courseId,
			edition: "student",
			moduleId: "module-1",
			version: "0.1.0-dev",
			buildKind: "development",
		}
		render(
			<CourseHeader
				course={course}
				currentModuleId="module-1"
				onNavigate={vi.fn()}
				packScope={packScope}
				progress={progressHook(vi.fn().mockResolvedValue(null))}
			/>,
		)
		expect(screen.getByText("Draft")).toBeInTheDocument()
		expect(screen.getByText("Student edition \u00b7 v0.1.0-dev")).toBeInTheDocument()
	})

	it("never shows Official for a course header", () => {
		render(
			<CourseHeader
				course={courseWithStatus}
				currentModuleId="module-1"
				onNavigate={vi.fn()}
				progress={progressHook(vi.fn().mockResolvedValue(null))}
			/>,
		)
		expect(screen.queryByText(/official/i)).not.toBeInTheDocument()
	})

	it("does not render Reviewed or Canonical as badges (content cannot grant itself review)", () => {
		render(
			<CourseHeader
				course={{
					...course,
					modules: [
						{ ...course.modules[0], status: "canonical" },
						{ ...course.modules[1], status: "reviewed" },
					],
				}}
				currentModuleId="module-1"
				onNavigate={vi.fn()}
				progress={progressHook(vi.fn().mockResolvedValue(null))}
			/>,
		)
		expect(screen.queryByText("Canonical")).not.toBeInTheDocument()
		expect(screen.queryByText("Reviewed")).not.toBeInTheDocument()
		expect(screen.queryByText("Draft")).not.toBeInTheDocument()
	})

	it("explains why Draft shows: development build versus no recorded review on a release pack", () => {
		const base: LearningPackScope = {
			packId: "hmfp",
			courseId: course.courseId,
			edition: "student",
			moduleId: "module-1",
			version: "1.0.0",
		}
		const { unmount } = render(
			<CourseHeader
				course={course}
				currentModuleId="module-1"
				onNavigate={vi.fn()}
				packScope={{ ...base, buildKind: "development" }}
				progress={progressHook(vi.fn().mockResolvedValue(null))}
			/>,
		)
		expect(screen.getByText("Draft")).toHaveAttribute("title", "Development build \u2014 treated as Draft")
		unmount()
		render(
			<CourseHeader
				course={course}
				currentModuleId="module-1"
				onNavigate={vi.fn()}
				packScope={{ ...base, buildKind: "release" }}
				progress={progressHook(vi.fn().mockResolvedValue(null))}
			/>,
		)
		expect(screen.getByText("Draft").getAttribute("title")).toMatch(/No human scientific review is recorded/)
	})

	it("uses a neutral package icon, not a verified mark, for the edition chip", () => {
		const { container } = render(
			<CourseHeader
				course={course}
				currentModuleId="module-1"
				onNavigate={vi.fn()}
				packScope={{
					packId: "hmfp",
					courseId: course.courseId,
					edition: "student",
					moduleId: "module-1",
					version: "1.0.0",
				}}
				progress={progressHook(vi.fn().mockResolvedValue(null))}
			/>,
		)
		expect(container.querySelector(".codicon-package")).not.toBeNull()
		expect(container.querySelector(".codicon-verified-filled")).toBeNull()
	})
})
