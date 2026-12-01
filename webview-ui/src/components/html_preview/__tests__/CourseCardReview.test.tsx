import type { CourseCatalogItem } from "@shared/proto/cline/html_preview"
import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import CourseCard from "../marketplace/CourseCard"
import { DRAFT_AI_REVIEW_LABEL } from "../reviewLabels"

vi.mock("@/services/grpc-client", () => ({
	HtmlPreviewServiceClient: { installCourse: vi.fn(), starCourse: vi.fn() },
	MarketplaceServiceClient: {},
}))

function makeCourse(overrides: Partial<CourseCatalogItem> = {}): CourseCatalogItem {
	return {
		courseId: "intro-hydro-2026",
		title: "Introduction to Hydrology",
		abstract: "",
		author: "A",
		authorAffiliation: "",
		version: "0.2.0",
		license: "CC-BY-4.0",
		estimatedHours: 5,
		level: "intro",
		tags: [],
		thumbnailUrl: "",
		courseUrl: "",
		githubUrl: "",
		manifestUrl: "",
		isFeatured: false,
		createdAt: "",
		updatedAt: "",
		modules: [],
		modulesCompleted: 0,
		isInstalled: false,
		installedVersion: "",
		updateAvailable: false,
		aiHydroInstalls: 0,
		aiHydroStars: 0,
		starredByClient: false,
		topic: "",
		contributors: [],
		trustLevel: "official",
		citation: "",
		citationUrl: "",
		authorUrl: "",
		scientificReview: "",
		...overrides,
	}
}

const mount = (course: CourseCatalogItem) => render(<CourseCard course={course} setError={vi.fn()} />)

describe("CourseCard review label", () => {
	it("scientific_review null shows the draft chip and never Official", () => {
		mount(makeCourse({ trustLevel: "official", scientificReview: "" }))
		expect(screen.getByText(DRAFT_AI_REVIEW_LABEL)).toBeInTheDocument()
		expect(screen.queryByText("Official")).not.toBeInTheDocument()
	})

	it("never shows Reviewed alone either when no human review is recorded", () => {
		mount(makeCourse({ trustLevel: "reviewed", scientificReview: "" }))
		expect(screen.getByText(DRAFT_AI_REVIEW_LABEL)).toBeInTheDocument()
		expect(screen.queryByText("Reviewed")).not.toBeInTheDocument()
	})

	it("keeps the Community badge beside the draft chip (it claims no review)", () => {
		mount(makeCourse({ trustLevel: "community", scientificReview: "" }))
		expect(screen.getByText(DRAFT_AI_REVIEW_LABEL)).toBeInTheDocument()
		expect(screen.getByText("Community")).toBeInTheDocument()
	})

	it("shows Official and no draft chip once a human review is recorded", () => {
		mount(makeCourse({ trustLevel: "official", scientificReview: "reviewed" }))
		expect(screen.getByText("Official")).toBeInTheDocument()
		expect(screen.queryByText(DRAFT_AI_REVIEW_LABEL)).not.toBeInTheDocument()
	})
})
