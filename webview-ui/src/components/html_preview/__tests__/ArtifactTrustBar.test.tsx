import { readArtifactTrust } from "@shared/artifactTrust"
import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { ArtifactTrustBar } from "../ArtifactTrustBar"

describe("ArtifactTrustBar", () => {
	const noop = () => {}

	it("labels a plain document as static, with no allow control", () => {
		render(<ArtifactTrustBar onAllow={noop} onRevoke={noop} trust={readArtifactTrust({})} />)
		expect(screen.getByTestId("artifact-trust-badge")).toHaveTextContent("Static document")
		expect(screen.queryByTestId("artifact-trust-allow")).not.toBeInTheDocument()
		expect(screen.queryByTestId("artifact-trust-revoke")).not.toBeInTheDocument()
	})

	it("labels an unsigned module as a read-only copy, says why, and offers no allow control", () => {
		render(<ArtifactTrustBar onAllow={noop} onRevoke={noop} trust={readArtifactTrust({ trustSource: "unsigned-module" })} />)
		expect(screen.getByTestId("artifact-trust-badge")).toHaveTextContent("Read-only course copy")
		expect(screen.getByTestId("artifact-trust-bar")).toHaveTextContent(
			"This copy was downloaded without a signature, so AI-Hydro will not run its Python. Install the signed Learning Pack to run cells.",
		)
		expect(screen.getByTestId("artifact-trust-bar")).not.toHaveTextContent("Unsigned module")
		expect(screen.queryByTestId("artifact-trust-allow")).not.toBeInTheDocument()
	})

	describe("marketplace content", () => {
		const base = { trustSource: "marketplace", marketplaceScope: "course" }

		it("before consent: read-only until you allow code, with a Run code button that asks the host", () => {
			const onAllow = vi.fn()
			render(
				<ArtifactTrustBar
					onAllow={onAllow}
					onInstallPack={noop}
					onRevoke={noop}
					trust={readArtifactTrust({ ...base, marketplaceState: "needs-consent", executionAllowed: "false" })}
				/>,
			)
			expect(screen.getByTestId("artifact-trust-bar")).toHaveTextContent("Read-only until you allow code.")
			expect(screen.getByTestId("artifact-trust-bar")).not.toHaveTextContent("Install the signed Learning Pack")
			expect(screen.getByTestId("artifact-trust-allow")).toHaveTextContent("Run code…")
			expect(screen.queryByTestId("artifact-trust-install-pack")).not.toBeInTheDocument()
			fireEvent.click(screen.getByTestId("artifact-trust-allow"))
			expect(onAllow).toHaveBeenCalledTimes(1)
		})

		it("a changed course (consent on an older version) is read-only again until re-allowed", () => {
			render(
				<ArtifactTrustBar
					onAllow={noop}
					onRevoke={noop}
					trust={readArtifactTrust({ ...base, marketplaceState: "reconsent", executionAllowed: "false" })}
				/>,
			)
			expect(screen.getByTestId("artifact-trust-bar")).toHaveTextContent("Read-only until you allow code.")
			expect(screen.getByTestId("artifact-trust-allow")).toBeInTheDocument()
		})

		it("after consent: execution allowed, with a revoke control", () => {
			render(
				<ArtifactTrustBar
					onAllow={noop}
					onRevoke={noop}
					trust={readArtifactTrust({ ...base, marketplaceState: "consented", executionAllowed: "true" })}
				/>,
			)
			expect(screen.getByTestId("artifact-trust-badge")).toHaveTextContent("Execution allowed")
			expect(screen.getByTestId("artifact-trust-revoke")).toBeInTheDocument()
			expect(screen.queryByTestId("artifact-trust-allow")).not.toBeInTheDocument()
		})

		it("on a hash mismatch: says the lesson changed on disk, offers no run or install control", () => {
			render(
				<ArtifactTrustBar
					onAllow={noop}
					onInstallPack={noop}
					onRevoke={noop}
					trust={readArtifactTrust({
						trustSource: "unsigned-module",
						marketplaceState: "tampered",
						executionAllowed: "true",
					})}
				/>,
			)
			expect(screen.getByTestId("artifact-trust-bar")).toHaveTextContent(
				"This lesson changed on disk since it was installed, so its code will not run. Reinstall it from the marketplace.",
			)
			expect(screen.queryByTestId("artifact-trust-allow")).not.toBeInTheDocument()
			expect(screen.queryByTestId("artifact-trust-revoke")).not.toBeInTheDocument()
			expect(screen.queryByTestId("artifact-trust-install-pack")).not.toBeInTheDocument()
		})

		it("cannot be run from metadata alone: an unverifiable copy keeps the read-only message", () => {
			render(
				<ArtifactTrustBar
					onAllow={noop}
					onRevoke={noop}
					trust={readArtifactTrust({
						trustSource: "unsigned-module",
						marketplaceState: "unverifiable",
						executionAllowed: "true",
					})}
				/>,
			)
			expect(readArtifactTrust({ trustSource: "unsigned-module", executionAllowed: "true" }).canExecute).toBe(false)
			expect(screen.getByTestId("artifact-trust-badge")).toHaveTextContent("Read-only course copy")
			expect(screen.getByTestId("artifact-trust-bar")).toHaveTextContent("Reinstall it from the marketplace to verify it.")
			expect(screen.getByTestId("artifact-trust-bar")).not.toHaveTextContent("Learning Pack")
			expect(screen.queryByTestId("artifact-trust-allow")).not.toBeInTheDocument()
			expect(screen.queryByTestId("artifact-trust-install-pack")).not.toBeInTheDocument()
		})
	})

	describe("Install Learning Pack button", () => {
		const unsigned = readArtifactTrust({ trustSource: "unsigned-module" })

		it("shows only on a read-only copy and only when the host supplies the action", () => {
			const { rerender } = render(<ArtifactTrustBar onAllow={noop} onRevoke={noop} trust={unsigned} />)
			expect(screen.queryByTestId("artifact-trust-install-pack")).not.toBeInTheDocument()
			rerender(<ArtifactTrustBar onAllow={noop} onInstallPack={noop} onRevoke={noop} trust={unsigned} />)
			expect(screen.getByTestId("artifact-trust-install-pack")).toHaveTextContent("Install Learning Pack…")
			for (const trustSource of ["document", "learning-pack"]) {
				rerender(
					<ArtifactTrustBar
						onAllow={noop}
						onInstallPack={noop}
						onRevoke={noop}
						trust={readArtifactTrust({ trustSource })}
					/>,
				)
				expect(screen.queryByTestId("artifact-trust-install-pack")).not.toBeInTheDocument()
			}
		})

		it("runs the action on a click in tests, but not on a scripted click in a real build", () => {
			const onInstallPack = vi.fn()
			render(<ArtifactTrustBar onAllow={noop} onInstallPack={onInstallPack} onRevoke={noop} trust={unsigned} />)
			fireEvent.click(screen.getByTestId("artifact-trust-install-pack"))
			expect(onInstallPack).toHaveBeenCalledTimes(1)

			vi.stubEnv("MODE", "production")
			try {
				const button = screen.getByTestId("artifact-trust-install-pack")
				button.click()
				button.dispatchEvent(new MouseEvent("click", { bubbles: true }))
				fireEvent.click(button)
				expect(onInstallPack).toHaveBeenCalledTimes(1)
			} finally {
				vi.unstubAllEnvs()
			}
		})
	})

	it("offers Allow for a trusted source and Revoke once allowed", () => {
		const onAllow = vi.fn()
		const onRevoke = vi.fn()
		const { rerender } = render(
			<ArtifactTrustBar
				onAllow={onAllow}
				onRevoke={onRevoke}
				trust={readArtifactTrust({ trustSource: "learning-pack" })}
			/>,
		)
		fireEvent.click(screen.getByTestId("artifact-trust-allow"))
		expect(onAllow).toHaveBeenCalledTimes(1)
		rerender(
			<ArtifactTrustBar
				onAllow={onAllow}
				onRevoke={onRevoke}
				trust={readArtifactTrust({ trustSource: "learning-pack", executionAllowed: "true" })}
			/>,
		)
		expect(screen.getByTestId("artifact-trust-bar")).toHaveAttribute("data-trust-state", "allowed")
		fireEvent.click(screen.getByTestId("artifact-trust-revoke"))
		expect(onRevoke).toHaveBeenCalledTimes(1)
	})
})

describe("integrity failure", () => {
	it("states the reason instead of a silent static document", () => {
		const trust = readArtifactTrust({ trustIntegrityFailure: "SHA-256 mismatch for modules/m/module.html" })
		render(<ArtifactTrustBar onAllow={() => {}} onRevoke={() => {}} trust={trust} />)
		expect(screen.getByTestId("artifact-trust-badge")).toHaveTextContent("Failed integrity check")
		expect(screen.getByTestId("artifact-trust-bar")).toHaveTextContent(
			"Learning Pack failed integrity check: SHA-256 mismatch for modules/m/module.html",
		)
		expect(trust.canExecute).toBe(false)
		expect(screen.queryByTestId("artifact-trust-allow")).not.toBeInTheDocument()
	})
})

describe("readArtifactTrust", () => {
	it("fails closed on missing, unknown or malformed metadata", () => {
		expect(readArtifactTrust(undefined)).toEqual({ source: "document", trusted: false, allowed: false, canExecute: false })
		expect(readArtifactTrust({ trustSource: "root", executionAllowed: "true" }).canExecute).toBe(false)
	})

	it("ignores an allowance on an untrusted source", () => {
		expect(readArtifactTrust({ trustSource: "unsigned-module", executionAllowed: "true" }).canExecute).toBe(false)
		expect(readArtifactTrust({ trustSource: "document", executionAllowed: "true" }).canExecute).toBe(false)
	})

	it("requires both a trusted source and the allowance", () => {
		expect(readArtifactTrust({ trustSource: "learning-pack" }).canExecute).toBe(false)
		expect(readArtifactTrust({ trustSource: "learning-pack", executionAllowed: "true" }).canExecute).toBe(true)
	})
})
