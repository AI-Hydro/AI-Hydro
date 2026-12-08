import { expect } from "chai"
import { describe, it } from "mocha"
import {
	declaredNameForMissingModule,
	isInstallable,
	isInstallableOn,
	isValidRequirementName,
	MAX_REQUIREMENT_NAMES,
	normalizeRequirementName,
	readLessonRequirements,
	STUDIO_INSTALL_ALLOWLIST,
} from "../lessonRequirements"

const doc = (manifest: unknown, extra = "") =>
	`<html><body><script type="application/vnd.aihydro.module+json">${typeof manifest === "string" ? manifest : JSON.stringify(manifest)}</script>${extra}</body></html>`

describe("lessonRequirements (S1)", () => {
	it("reads required, optional_python and the whole-lesson optional flag", () => {
		expect(
			readLessonRequirements(doc({ requires: { python: ["numpy", "Matplotlib"], optional_python: ["dataretrieval"] } })),
		).to.deep.equal({
			required: ["numpy", "matplotlib"],
			optional: ["dataretrieval"],
		})
		expect(readLessonRequirements(doc({ requires: { python: ["manim"], optional: true } }))).to.deep.equal({
			required: [],
			optional: ["manim"],
		})
	})

	it("needs exactly one manifest block and strict JSON (A1: forged blocks and messages add nothing)", () => {
		const good = { requires: { python: ["numpy"] } }
		expect(readLessonRequirements("<html></html>").required).to.deep.equal([])
		expect(readLessonRequirements(doc(good, doc({ requires: { python: ["scipy"] } }))).required).to.deep.equal([])
		expect(readLessonRequirements(doc("{ not json")).required).to.deep.equal([])
		expect(readLessonRequirements(doc("[1,2]")).required).to.deep.equal([])
		expect(readLessonRequirements(doc({ requires: "numpy" })).required).to.deep.equal([])
		// Text that only looks like a block (escaped, or another script type) is not a block.
		expect(
			readLessonRequirements(doc(good, '<pre>&lt;script type="application/vnd.aihydro.module+json"&gt;</pre>')).required,
		).to.deep.equal(["numpy"])
	})

	it("rejects every name that could be an option, specifier, URL, path or look-alike (A3)", () => {
		const bad = [
			"-r x",
			"-rx",
			"--index-url=https://evil.example/simple",
			"numpy>=1",
			"a[b]",
			"git+https://example.com/x.git",
			"./pkg",
			"../x",
			"/abs",
			"pkg @ https://example.com/p.whl",
			"a".repeat(65),
			"numpу",
			"numpy ",
			" numpy",
			"numpy\n",
			"",
			".numpy",
			"numpy-",
			"num py",
			"numpy;python_version<'3'",
		]
		for (const name of bad) expect(isValidRequirementName(name), JSON.stringify(name)).to.equal(false)
		expect(readLessonRequirements(doc({ requires: { python: [...bad.slice(0, 15), "scipy"] } })).required).to.deep.equal([
			"scipy",
		])
		for (const name of ["numpy", "netCDF4", "ruamel.yaml", "a", "a".repeat(64), "typing_extensions"]) {
			expect(isValidRequirementName(name), name).to.equal(true)
		}
	})

	it("ignores a declaration with more than the allowed number of names", () => {
		const many = Array.from({ length: MAX_REQUIREMENT_NAMES + 1 }, (_, i) => `pkg${i}`)
		expect(readLessonRequirements(doc({ requires: { python: many } })).required).to.deep.equal([])
		expect(
			readLessonRequirements(doc({ requires: { python: many.slice(0, MAX_REQUIREMENT_NAMES) } })).required,
		).to.have.length(16)
	})

	it("installs only allowlisted names, compared after PEP 503 normalisation", () => {
		expect(normalizeRequirementName("Net_CDF.4")).to.equal("net-cdf-4")
		expect(isInstallable("NumPy")).to.equal(true)
		expect(isInstallable("netCDF4")).to.equal(true)
		for (const name of ["requests", "geopandas", "numpy2", "numpy-quaternion", "evil"])
			expect(isInstallable(name), name).to.equal(false)
		expect(STUDIO_INSTALL_ALLOWLIST).to.include.members(["numpy", "matplotlib", "manim"])
	})

	it("the shipped lessons only declare names that are valid; allowlist covers the core they need", () => {
		// The public lessons and examples declare these (see src/test/fixtures/modules-course and examples/artifacts).
		for (const name of ["numpy", "matplotlib", "pandas", "pygeohydro", "dataretrieval", "manim"]) {
			expect(isValidRequirementName(name)).to.equal(true)
			expect(isInstallable(name), name).to.equal(true)
		}
	})

	it("a failed import counts only for a top-level module the lesson declares", () => {
		const req = { required: ["matplotlib"], optional: ["manim"] }
		expect(declaredNameForMissingModule("matplotlib", req)).to.equal("matplotlib")
		expect(declaredNameForMissingModule("Manim", req)).to.equal("manim")
		expect(declaredNameForMissingModule("matplotlib.pyplot", req)).to.equal(undefined)
		expect(declaredNameForMissingModule("somethingelse", req)).to.equal(undefined)
		expect(declaredNameForMissingModule("", req)).to.equal(undefined)
	})

	describe("isInstallableOn", () => {
		it("limits manim to the systems PyPI has every wheel for, and leaves the rest alone", () => {
			expect(isInstallableOn("manim", "win32")).to.equal(true)
			expect(isInstallableOn("Manim", "darwin")).to.equal(false)
			expect(isInstallableOn("manim", "linux")).to.equal(false)
			expect(isInstallableOn("numpy", "darwin")).to.equal(true)
			expect(isInstallableOn("requests", "win32")).to.equal(false) // not allowlisted anywhere
		})
	})
})
