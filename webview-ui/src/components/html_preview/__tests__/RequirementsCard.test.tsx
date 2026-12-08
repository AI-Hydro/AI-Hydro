import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { RequirementsCard, type RequirementsCardModel } from "../RequirementsCard"

const base: RequirementsCardModel = {
	missingRequired: ["matplotlib"],
	interpreterLabel: ".venv",
	alternatives: [{ profileId: "p1", label: "Python 3.12 (VS Code)" }],
	installable: ["matplotlib"],
}
const noop = () => {}
const view = (model: Partial<RequirementsCardModel> = {}, extra: Partial<React.ComponentProps<typeof RequirementsCard>> = {}) =>
	render(
		<RequirementsCard
			installing={false}
			model={{ ...base, ...model }}
			notice=""
			onDismiss={noop}
			onInstall={noop}
			onUseEnvironment={noop}
			{...extra}
		/>,
	)

describe("RequirementsCard", () => {
	it("says what the lesson needs and which environment lacks it, in plain words", () => {
		view()
		expect(screen.getByTestId("requirements-card-text")).toHaveTextContent(
			"This lesson needs matplotlib. Your environment (.venv) doesn't have it.",
		)
		expect(screen.getByRole("region", { name: "Packages this lesson needs" })).toBeInTheDocument()
	})

	it("offers switching, install and dismiss as real buttons", () => {
		const onInstall = vi.fn()
		const onUse = vi.fn()
		const onDismiss = vi.fn()
		view({}, { onInstall, onUseEnvironment: onUse, onDismiss })
		fireEvent.click(screen.getByRole("button", { name: "Use Python 3.12 (VS Code), which has everything" }))
		expect(onUse).toHaveBeenCalledWith("p1")
		fireEvent.click(screen.getByRole("button", { name: "Install into the AI-Hydro Studio environment" }))
		expect(onInstall).toHaveBeenCalledOnce()
		fireEvent.click(screen.getByRole("button", { name: "Dismiss" }))
		expect(onDismiss).toHaveBeenCalledOnce()
		// The install callback carries no names and no ids: nothing a lesson could influence.
		expect(onInstall.mock.calls[0]).toEqual([])
	})

	it("offers no install when the host says nothing may be installed, but still offers the other ways out", () => {
		view({ installable: [] })
		expect(screen.queryByTestId("requirements-install")).not.toBeInTheDocument()
		expect(screen.getByTestId("requirements-use-environment")).toBeInTheDocument()
		expect(screen.getByTestId("requirements-dismiss")).toBeInTheDocument()
	})

	it("names the failed cell and offers Explain", () => {
		const onExplain = vi.fn()
		view({ missingRequired: [], failedCell: { cellId: "lh-filter", names: ["matplotlib"] } }, { onExplain })
		expect(screen.getByTestId("requirements-card-text")).toHaveTextContent(
			"Cell lh-filter couldn't find matplotlib. This lesson lists it as a requirement.",
		)
		fireEvent.click(screen.getByRole("button", { name: "Explain this error" }))
		expect(onExplain).toHaveBeenCalledOnce()
	})

	it("announces progress politely and disables Install while it runs", () => {
		view({}, { installing: true, notice: "Installed. This lesson now uses the AI-Hydro Studio environment." })
		expect(screen.getByRole("status")).toHaveTextContent("Installed. This lesson now uses the AI-Hydro Studio environment.")
		expect(screen.getByRole("status")).toHaveAttribute("aria-live", "polite")
		expect(screen.getByTestId("requirements-install")).toBeDisabled()
	})

	it("does not rely on colour alone: the warning is text", () => {
		view()
		expect(screen.getByTestId("requirements-card")).toHaveTextContent("doesn't have it")
	})

	it("for a package that cannot be installed here, offers no install, says why once, and keeps the other ways out", () => {
		const why =
			"Manim needs system libraries that can't be installed automatically on this computer. Use an environment that already has it, or skip this cell: the lesson works without it."
		view(
			{
				missingRequired: [],
				installable: [],
				installUnavailable: why,
				alternatives: [{ profileId: "p2", label: "conda: base" }],
				failedCell: { cellId: "film", names: ["manim"] },
			},
			{ notice: why },
		)
		expect(screen.queryByTestId("requirements-install")).not.toBeInTheDocument()
		expect(screen.getByRole("status")).toHaveTextContent(why)
		expect(screen.getByRole("status").textContent).toBe(why) // not repeated when the install answer says the same
		expect(screen.getByRole("button", { name: "Use conda: base, which has everything" })).toBeInTheDocument()
	})
})
