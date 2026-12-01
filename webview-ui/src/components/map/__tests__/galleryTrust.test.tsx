import { act, fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { DRAFT_AI_REVIEW_LABEL } from "../../html_preview/reviewLabels"
import { galleryTrustLabel, matchesSourceFilter, SOURCE_FILTER_OPTIONS } from "../galleryTrust"

describe("gallery trust labels", () => {
	it("an official item with no attestation shows the Draft label, never Official", () => {
		for (const level of ["official", "reviewed"] as const) {
			const label = galleryTrustLabel({ trustLevel: level })
			expect(label.text).toBe(DRAFT_AI_REVIEW_LABEL)
			expect(label.text).not.toMatch(/official|^reviewed/i)
		}
		expect(galleryTrustLabel({ trustLevel: "official", scientificReview: "  " }).text).toBe(DRAFT_AI_REVIEW_LABEL)
	})

	it("shows Official or Reviewed only with a recorded attestation", () => {
		expect(galleryTrustLabel({ trustLevel: "official", scientificReview: "Dr. A" }).text).toBe("Official")
		expect(galleryTrustLabel({ trustLevel: "reviewed", scientificReview: "reviewed" }).text).toBe("Reviewed")
	})

	it("community and local stay as provenance labels", () => {
		expect(galleryTrustLabel({ trustLevel: "community" }).text).toBe("Community")
		expect(galleryTrustLabel({ trustLevel: "local" }).text).toBe("Local")
	})

	it("the filter offers sources, not review states", () => {
		const labels = SOURCE_FILTER_OPTIONS.map((o) => o.label)
		expect(labels).toEqual(["All sources", "AI-Hydro", "Community", "Local"])
		expect(labels.join(" ")).not.toMatch(/official|reviewed/i)
		expect(matchesSourceFilter("official", "aihydro")).toBe(true)
		expect(matchesSourceFilter("reviewed", "aihydro")).toBe(true)
		expect(matchesSourceFilter("community", "aihydro")).toBe(false)
		expect(matchesSourceFilter("local", "local")).toBe(true)
		expect(matchesSourceFilter("local", "all")).toBe(true)
	})
})

const posted: any[] = vi.hoisted(() => [])
vi.mock("../../../config/platform.config", async (orig) => {
	const mod: any = await orig()
	return { ...mod, PLATFORM_CONFIG: { ...mod.PLATFORM_CONFIG, postMessage: (m: unknown) => posted.push(m) } }
})

describe("ResearchGalleryPanel", () => {
	it("official item with no attestation shows the Draft chip and no Official; Community stays; filter has no Official/Reviewed", async () => {
		const { ResearchGalleryPanel } = await import("../ResearchGalleryPanel")
		const base = { type: "map_scene", description: "", version: "1", author: "A", license: "x", tags: [], contributors: [] }
		render(
			<ResearchGalleryPanel
				bookmarkedIds={[]}
				importCallbacks={{} as any}
				mapStyle="dark"
				myItems={[]}
				onDeleteMyItem={() => {}}
				onSaveScene={() => {}}
				onToggleBookmark={() => {}}
				onUpdateMyItem={() => {}}
			/>,
		)
		fireEvent.click(screen.getByText(/Community/))
		const req = posted.find((m) => m.type === "aihydro-research-gallery-catalog")
		await act(async () => {
			window.dispatchEvent(
				new MessageEvent("message", {
					data: {
						type: "aihydro-research-gallery-catalog-result",
						requestId: req.requestId,
						ok: true,
						items: [
							{ ...base, id: "a", title: "Alpha", trustLevel: "official", scientificReview: "" },
							{ ...base, id: "b", title: "Beta", trustLevel: "community", scientificReview: "" },
						],
					},
				}),
			)
		})
		const chips = await screen.findAllByTestId("gallery-trust")
		expect(chips.map((c) => c.textContent)).toEqual([DRAFT_AI_REVIEW_LABEL, "Community"])
		expect(screen.queryByText("Official")).not.toBeInTheDocument()
		const select = screen.getByDisplayValue("All sources")
		expect(Array.from(select.querySelectorAll("option")).map((o) => o.textContent)).toEqual([
			"All sources",
			"AI-Hydro",
			"Community",
			"Local",
		])
	})

	it("an attested official item shows Official, also in the expanded Source row", async () => {
		const { ResearchGalleryPanel } = await import("../ResearchGalleryPanel")
		const base = { type: "map_scene", description: "", version: "1", author: "A", license: "x", tags: [], contributors: [] }
		posted.length = 0
		render(
			<ResearchGalleryPanel
				bookmarkedIds={[]}
				importCallbacks={{} as any}
				mapStyle="dark"
				myItems={[]}
				onDeleteMyItem={() => {}}
				onSaveScene={() => {}}
				onToggleBookmark={() => {}}
				onUpdateMyItem={() => {}}
			/>,
		)
		fireEvent.click(screen.getByText(/Community/))
		const req = posted.find((m) => m.type === "aihydro-research-gallery-catalog")
		await act(async () => {
			window.dispatchEvent(
				new MessageEvent("message", {
					data: {
						type: "aihydro-research-gallery-catalog-result",
						requestId: req.requestId,
						ok: true,
						items: [{ ...base, id: "a", title: "Alpha", trustLevel: "official", scientificReview: "Dr. A" }],
					},
				}),
			)
		})
		expect((await screen.findAllByTestId("gallery-trust")).map((c) => c.textContent)).toEqual(["Official"])
		fireEvent.click(screen.getByText("Alpha"))
		expect(screen.getByText("Source:")).toBeInTheDocument()
		expect((await screen.findAllByTestId("gallery-trust")).map((c) => c.textContent)).toEqual(["Official", "Official"])
		expect(screen.queryByText(DRAFT_AI_REVIEW_LABEL)).not.toBeInTheDocument()
	})
})
