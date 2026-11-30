import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { type ArtifactTrustSource, describeArtifactTrust, readArtifactTrust } from "@shared/artifactTrust"
import { expect } from "chai"
import { afterEach, beforeEach, describe, it } from "mocha"
import { resolvePythonExecutionPermission } from "@/core/controller/htmlPreview/ensurePythonExecutionAllowed"
import {
	type MarketplaceConsentDeps,
	marketplaceConsentPrompt,
	marketplaceRunGate,
	resolveMarketplaceConsent,
} from "@/core/controller/htmlPreview/marketplaceConsent"
import { ArtifactTrustStore, classifyArtifactFile, executionDenialMessage } from "@/services/artifact-preview/artifactTrust"
import { computeContentSha256, expectedShaForUrl, MARKETPLACE_RAW_BASE, readIndexHashes, sha256Hex } from "../marketplaceIndex"
import { evaluateMarketplaceFile, type MarketplaceRegistries } from "../marketplaceTrust"
import type { CourseRegistryEntry, ModuleRegistryEntry } from "../moduleRegistry"

const HTML = "<html><body>lesson</body></html>"
const CONTENT_V1 = "c".repeat(64)
const CONTENT_V2 = "d".repeat(64)

describe("marketplace trust (ADR-010 Amendment 1, step 2)", () => {
	let tmp: string
	let aihydroDir: string
	beforeEach(() => {
		tmp = mkdtempSync(path.join(os.tmpdir(), "aihydro-mkt-"))
		aihydroDir = path.join(tmp, "home", ".aihydro")
	})
	afterEach(() => rmSync(tmp, { recursive: true, force: true }))

	function write(rel: string, body: string): string {
		const file = path.join(aihydroDir, rel)
		mkdirSync(path.dirname(file), { recursive: true })
		writeFileSync(file, body)
		return file
	}
	function moduleEntry(file: string, extra: Partial<ModuleRegistryEntry> = {}): ModuleRegistryEntry {
		return { id: "m1", title: "M1", localPath: file, installedAt: "t", ...extra }
	}
	function standalone(file: string, extra: Partial<ModuleRegistryEntry> = {}): MarketplaceRegistries {
		return {
			modules: { m1: moduleEntry(file, { indexSha256: sha256Hex(HTML), contentSha256: CONTENT_V1, ...extra }) },
			courses: {},
		}
	}
	function course(file: string, courseExtra: Partial<CourseRegistryEntry> = {}): MarketplaceRegistries {
		return {
			modules: { m1: moduleEntry(file, { courseId: "c1" }) },
			courses: {
				c1: {
					courseId: "c1",
					version: "1",
					installedAt: "t",
					moduleVersions: {},
					contentSha256: CONTENT_V1,
					moduleSha256: { m1: sha256Hex(HTML) },
					...courseExtra,
				},
			},
		}
	}

	describe("evaluateMarketplaceFile", () => {
		it("verified bytes without consent need consent", async () => {
			const file = write("modules/m1/module.html", HTML)
			expect((await evaluateMarketplaceFile(file, { registries: standalone(file) })).info.state).to.equal("needs-consent")
		})

		it("verified bytes with consent for the current content_sha256 are consented", async () => {
			const file = write("modules/m1/module.html", HTML)
			const regs = standalone(file, { consent: { contentSha256: CONTENT_V1, at: "t" } })
			const { info } = await evaluateMarketplaceFile(file, { registries: regs })
			expect(info.state).to.equal("consented")
			expect(info.scope).to.equal("module")
		})

		it("refuses a hash mismatch as changed on disk", async () => {
			const file = write("modules/m1/module.html", HTML + "<script>evil()</script>")
			const regs = standalone(file, { consent: { contentSha256: CONTENT_V1, at: "t" } })
			expect((await evaluateMarketplaceFile(file, { registries: regs })).info.state).to.equal("tampered")
		})

		it("refuses a missing index hash as unverifiable, even with consent on record", async () => {
			const file = write("modules/m1/module.html", HTML)
			const regs = standalone(file, { indexSha256: undefined, consent: { contentSha256: CONTENT_V1, at: "t" } })
			expect((await evaluateMarketplaceFile(file, { registries: regs })).info.state).to.equal("unverifiable")
			const noContent = standalone(file, { contentSha256: undefined })
			expect((await evaluateMarketplaceFile(file, { registries: noContent })).info.state).to.equal("unverifiable")
		})

		it("a file with no registry entry is unverifiable", async () => {
			const file = write("modules/stray/module.html", HTML)
			expect((await evaluateMarketplaceFile(file, { registries: { modules: {}, courses: {} } })).info.state).to.equal(
				"unverifiable",
			)
		})

		it("consent for the old content_sha256 does not cover the new one", async () => {
			const file = write("modules/m1/module.html", HTML)
			const regs = standalone(file, { contentSha256: CONTENT_V2, consent: { contentSha256: CONTENT_V1, at: "t" } })
			expect((await evaluateMarketplaceFile(file, { registries: regs })).info.state).to.equal("reconsent")
		})

		it("a course member is checked against the course hashes and the course consent", async () => {
			const file = write("courses/c1/m1/module.html", HTML)
			const ok = await evaluateMarketplaceFile(file, {
				registries: course(file, { consent: { contentSha256: CONTENT_V1, at: "t" } }),
			})
			expect(ok.info).to.include({ state: "consented", scope: "course", scopeId: "c1" })
			const updated = await evaluateMarketplaceFile(file, {
				registries: course(file, { contentSha256: CONTENT_V2, consent: { contentSha256: CONTENT_V1, at: "t" } }),
			})
			expect(updated.info.state).to.equal("reconsent")
			const noHashes = await evaluateMarketplaceFile(file, {
				registries: course(file, { contentSha256: undefined, moduleSha256: undefined }),
			})
			expect(noHashes.info.state).to.equal("unverifiable")
			const changed = write("courses/c1/m1/module.html", HTML + " ")
			expect((await evaluateMarketplaceFile(changed, { registries: course(changed) })).info.state).to.equal("tampered")
		})
	})

	describe("classifyArtifactFile and isTrustedArtifactSource", () => {
		it("assigns marketplace only to verified files under the install roots", async () => {
			const file = write("modules/m1/module.html", HTML)
			const cls = async (state: "needs-consent" | "reconsent" | "consented" | "tampered" | "unverifiable" | undefined) =>
				classifyArtifactFile(file, {
					installedPack: false,
					aihydroDir,
					env: {},
					marketplace: state ? { state, scope: "module", scopeId: "m1", title: "M1" } : undefined,
				})
			expect(await cls("needs-consent")).to.equal("marketplace")
			expect(await cls("reconsent")).to.equal("marketplace")
			expect(await cls("consented")).to.equal("marketplace")
			expect(await cls("tampered")).to.equal("unsigned-module")
			expect(await cls("unverifiable")).to.equal("unsigned-module")
			expect(await cls(undefined)).to.equal("unsigned-module")
		})

		it("never assigns marketplace outside the install roots, whatever the verdict says", async () => {
			const elsewhere = path.join(tmp, "ws", "a.html")
			mkdirSync(path.dirname(elsewhere), { recursive: true })
			writeFileSync(elsewhere, HTML)
			const source = await classifyArtifactFile(elsewhere, {
				installedPack: false,
				aihydroDir,
				env: {},
				marketplace: { state: "consented", scope: "module", scopeId: "m1", title: "M1" },
			})
			expect(source).to.equal("document")
		})

		it("keeps Learning Pack classification unchanged and ahead of marketplace", async () => {
			const file = write("modules/m1/module.html", HTML)
			expect(
				await classifyArtifactFile(file, {
					installedPack: true,
					aihydroDir,
					env: {},
					marketplace: { state: "tampered", scope: "module", scopeId: "m1", title: "M1" },
				}),
			).to.equal("learning-pack")
		})

		it("trust store: marketplace is eligible, unverified and static sources are not", () => {
			const store = new ArtifactTrustStore()
			const subj = (trustSource: ArtifactTrustSource) => ({
				id: "a",
				contentHash: "h",
				trustSource,
				servedFromSnapshot: true,
			})
			expect(store.allow(subj("marketplace"))).to.equal(true)
			for (const s of ["unsigned-module", "document"] as const) {
				expect(store.allow(subj(s))).to.equal(false)
			}
			expect(readArtifactTrust({ trustSource: "marketplace" }).trusted).to.equal(true)
			expect(readArtifactTrust({ trustSource: "marketplace" }).canExecute).to.equal(false)
			expect(readArtifactTrust({ trustSource: "marketplace", executionAllowed: "true" }).canExecute).to.equal(true)
			expect(readArtifactTrust({ trustSource: "unsigned-module", executionAllowed: "true" }).canExecute).to.equal(false)
		})
	})

	describe("combined consent prompt", () => {
		function deps(
			over: Partial<MarketplaceConsentDeps> & { info?: Awaited<ReturnType<typeof evaluateMarketplaceFile>>["info"] },
		) {
			const calls = { prompts: [] as string[], recorded: [] as string[], warned: 0 }
			const info = over.info ?? {
				state: "needs-consent" as const,
				scope: "course" as const,
				scopeId: "c1",
				title: "C",
				contentSha256: CONTENT_V1,
			}
			const d: MarketplaceConsentDeps = {
				evaluate: async () => ({ info }),
				workspaceTrusted: () => true,
				prompt: async (m) => {
					calls.prompts.push(m)
					return true
				},
				warnUntrustedWorkspace: () => {
					calls.warned++
				},
				record: async (i) => {
					calls.recorded.push(i.contentSha256 ?? "")
				},
				...over,
			}
			return { d, calls }
		}
		const ref = { fsPath: "/x/module.html", trustSource: "marketplace" as ArtifactTrustSource }

		it("shows the exact course text once, records consent bound to content_sha256, and allows", async () => {
			const { d, calls } = deps({})
			const out = await resolveMarketplaceConsent(ref, d)
			expect(out?.state).to.equal("consented")
			expect(calls.prompts).to.deep.equal([
				"Run code from this course? It runs Python on your computer, like a notebook from GitHub.",
			])
			expect(calls.recorded).to.deep.equal([CONTENT_V1])
		})

		it("uses the update text on re-consent", async () => {
			const { d, calls } = deps({
				info: { state: "reconsent", scope: "course", scopeId: "c1", title: "C", contentSha256: CONTENT_V2 },
			})
			await resolveMarketplaceConsent(ref, d)
			expect(calls.prompts).to.deep.equal(["This course was updated. Run code from the new version?"])
			expect(marketplaceConsentPrompt({ state: "reconsent", scope: "module" })).to.equal(
				"This module was updated. Run code from the new version?",
			)
		})

		it("does not ask again when consent for the current content is on record", async () => {
			const { d, calls } = deps({
				info: { state: "consented", scope: "course", scopeId: "c1", title: "C", contentSha256: CONTENT_V1 },
			})
			expect((await resolveMarketplaceConsent(ref, d))?.state).to.equal("consented")
			expect(calls.prompts).to.be.empty
			expect(calls.recorded).to.be.empty
		})

		it("Keep read-only records nothing and refuses", async () => {
			const { d, calls } = deps({ prompt: async () => false })
			expect(await resolveMarketplaceConsent(ref, d)).to.equal(undefined)
			expect(calls.recorded).to.be.empty
		})

		it("an untrusted workspace never prompts, records nothing and refuses, even with consent on record", async () => {
			for (const state of ["needs-consent", "consented"] as const) {
				const { d, calls } = deps({
					workspaceTrusted: () => false,
					info: { state, scope: "course", scopeId: "c1", title: "C", contentSha256: CONTENT_V1 },
				})
				expect(await resolveMarketplaceConsent(ref, d)).to.equal(undefined)
				expect(calls.prompts).to.be.empty
				expect(calls.recorded).to.be.empty
				expect(calls.warned).to.equal(1)
			}
		})

		it("refuses, without prompting, a changed or unverifiable file or a non-marketplace document", async () => {
			for (const state of ["tampered", "unverifiable"] as const) {
				const { d, calls } = deps({ info: { state, scope: "course", scopeId: "c1", title: "C" } })
				expect(await resolveMarketplaceConsent(ref, d)).to.equal(undefined)
				expect(calls.prompts).to.be.empty
			}
			const { d } = deps({})
			for (const trustSource of ["document", "unsigned-module", "learning-pack"] as const) {
				expect(await resolveMarketplaceConsent({ fsPath: "/x", trustSource }, d)).to.equal(undefined)
			}
		})
	})

	describe("run gate", () => {
		const evalWith = (state: "consented" | "needs-consent" | "reconsent" | "tampered" | "unverifiable") => async () => ({
			info: { state, scope: "course" as const, scopeId: "c1", title: "C", contentSha256: CONTENT_V1 },
		})
		it("covers a verified, consented file; refuses everything else", async () => {
			expect(await marketplaceRunGate({ fsPath: "/x" }, evalWith("consented"))).to.equal("covered")
			expect(await marketplaceRunGate({ fsPath: "/x" }, evalWith("tampered"))).to.equal("changed-on-disk")
			for (const s of ["needs-consent", "reconsent", "unverifiable"] as const) {
				expect(await marketplaceRunGate({ fsPath: "/x" }, evalWith(s))).to.equal("no-consent")
			}
		})

		it("consent stands in for the per-document prompt but never overrides workspace trust or never", async () => {
			const base = {
				workspaceKey: "w",
				approvedWorkspaceKeys: new Set<string>(),
				coveredByConsent: true,
			}
			const prompts: string[] = []
			const requestDecision = async (p: string) => {
				prompts.push(p)
				return false
			}
			expect(
				await resolvePythonExecutionPermission({ ...base, workspaceTrusted: true, mode: "prompt", requestDecision }),
			).to.equal(true)
			expect(prompts).to.be.empty
			expect(base.approvedWorkspaceKeys.size).to.equal(0)
			expect(
				await resolvePythonExecutionPermission({ ...base, workspaceTrusted: false, mode: "prompt", requestDecision }),
			).to.equal(false)
			expect(
				await resolvePythonExecutionPermission({ ...base, workspaceTrusted: true, mode: "never", requestDecision }),
			).to.equal(false)
			// Without consent the per-document prompt is still asked.
			expect(
				await resolvePythonExecutionPermission({
					...base,
					coveredByConsent: false,
					workspaceTrusted: true,
					mode: "prompt",
					requestDecision,
				}),
			).to.equal(false)
			expect(prompts).to.include("python-execution")
		})

		it("denial text for a changed lesson is the honest one", () => {
			expect(executionDenialMessage("unsigned-module", "changed-on-disk")).to.contain("changed on disk")
		})
	})

	describe("banner and index helpers", () => {
		it("describes the marketplace states with the specified texts", () => {
			const meta = (m: Record<string, string>) => describeArtifactTrust(readArtifactTrust(m))
			expect(
				meta({ trustSource: "marketplace", marketplaceState: "needs-consent", marketplaceScope: "course" }).detail,
			).to.equal("Read-only until you allow code.")
			expect(meta({ trustSource: "unsigned-module", marketplaceState: "tampered" }).detail).to.equal(
				"This lesson changed on disk since it was installed, so its code will not run. Reinstall it from the marketplace.",
			)
			expect(meta({ trustSource: "unsigned-module" }).detail).to.contain("Install the signed Learning Pack to run cells.")
			expect(meta({ trustSource: "learning-pack" }).label).to.equal("Trusted, execution off")
		})

		it("reads only a self-consistent index entry and matches the exact URL", () => {
			const files = [{ path: "modules/m1/module.html", sha256: sha256Hex(HTML) }]
			const entry = { files, content_sha256: computeContentSha256(files) }
			const hashes = readIndexHashes(entry)
			expect(hashes?.contentSha256).to.equal(entry.content_sha256)
			expect(expectedShaForUrl(hashes, `${MARKETPLACE_RAW_BASE}modules/m1/module.html`)).to.equal(sha256Hex(HTML))
			expect(expectedShaForUrl(hashes, `${MARKETPLACE_RAW_BASE}modules/other/module.html`)).to.equal(undefined)
			expect(readIndexHashes({ files, content_sha256: CONTENT_V1 })).to.equal(undefined)
			expect(readIndexHashes({})).to.equal(undefined)
			expect(readIndexHashes({ files: [{ path: "p", sha256: "zz" }], content_sha256: CONTENT_V1 })).to.equal(undefined)
		})
	})
})
