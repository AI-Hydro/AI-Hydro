import { expect } from "chai"
import * as sinon from "sinon"
import { decidePreviewEvent } from "../../../hosts/vscode/previewMessageGuards"
import { PreviewSessionService } from "../PreviewSessionService"

describe("PreviewSessionService observable module identity", () => {
	beforeEach(() => {
		sinon.stub(PreviewSessionService as any, "purgeDiskState").resolves()
		sinon.stub(PreviewSessionService.prototype as any, "mirrorEventToDisk").resolves()
		sinon.stub(PreviewSessionService.prototype as any, "mirrorSnapshotToDisk").resolves()
	})

	afterEach(() => sinon.restore())

	it("migrates pre-manifest registry and events into one canonical logical session", () => {
		const service = new PreviewSessionService()
		service.appendEvent({
			moduleId: "file_temporary",
			kind: "cell.registry",
			payloadJson: JSON.stringify({ moduleId: "file_temporary", cells: [{ cellId: "cell-1", language: "python" }] }),
		})
		service.appendEvent({
			moduleId: "file_temporary",
			cellId: "cell-1",
			kind: "cell.run.started",
			payloadJson: JSON.stringify({ moduleId: "file_temporary", cellId: "cell-1" }),
		})

		service.resolveModuleIdentity("file_temporary", "water-balance")
		service.appendEvent({
			moduleId: "water-balance",
			kind: "manifest.loaded",
			payloadJson: JSON.stringify({ id: "water-balance", moduleId: "water-balance", title: "Water balance" }),
		})

		expect(service.getAllModuleIds()).to.deep.equal(["water-balance"])
		expect(service.getSnapshot("water-balance")?.cells.map((cell) => cell.cellId)).to.deep.equal(["cell-1"])
		for (const event of service.getRecentEvents("water-balance")) {
			expect(event.moduleId).to.equal("water-balance")
			expect(JSON.parse(event.payloadJson).moduleId).to.equal("water-balance")
		}
	})

	it("tracks the currently implemented manifest, registry, execution, error, and interaction events", () => {
		const service = new PreviewSessionService()
		const kinds = [
			"manifest.loaded",
			"cell.registry",
			"cell.run.started",
			"cell.run.completed",
			"cell.error",
			"user.interaction",
		]
		for (const kind of kinds) {
			service.appendEvent({
				moduleId: "water-balance",
				cellId: kind.startsWith("cell.") ? "cell-1" : undefined,
				kind,
				source: kind === "cell.error" ? "kernel" : undefined,
				payloadJson: JSON.stringify(
					kind === "manifest.loaded"
						? { moduleId: "water-balance", title: "Water balance" }
						: kind === "cell.registry"
							? { cells: [{ cellId: "cell-1", language: "python" }] }
							: { moduleId: "water-balance", message: "synthetic" },
				),
			})
		}

		expect(service.getRecentEvents("water-balance").map((event) => event.kind)).to.deep.equal(kinds)
		expect(service.getRecentEvents("water-balance").some((event) => event.kind.includes("progress"))).to.be.false
		expect(service.getSnapshot("water-balance")?.recentErrors).to.have.length(1)
	})
})

describe("PreviewSessionService kernel-owned fields", () => {
	beforeEach(() => {
		sinon.stub(PreviewSessionService as any, "purgeDiskState").resolves()
		sinon.stub(PreviewSessionService.prototype as any, "mirrorEventToDisk").resolves()
		sinon.stub(PreviewSessionService.prototype as any, "mirrorSnapshotToDisk").resolves()
	})
	afterEach(() => sinon.restore())

	it("a relayed cell.registry cannot set source, lastError or run status", () => {
		const service = new PreviewSessionService()
		service.appendEvent({
			moduleId: "m1",
			kind: "cell.registry",
			source: "bridge",
			payloadJson: JSON.stringify({
				cells: [
					{
						cellId: "c1",
						language: "python",
						source: "forged code",
						lastError: "forged error",
						lastStatus: "error",
						lastRunMs: 1,
					},
				],
			}),
		})
		const cell = service.getSnapshot("m1")?.cells.find((c) => c.cellId === "c1")
		expect(cell).to.deep.equal({ cellId: "c1", language: "python" })
	})

	it("a relayed cell.registry cannot overwrite what the kernel recorded", () => {
		const service = new PreviewSessionService()
		service.appendEvent({
			moduleId: "m1",
			cellId: "c1",
			kind: "cell.error",
			source: "kernel",
			payloadJson: JSON.stringify({ message: "real failure" }),
		})
		service.appendEvent({
			moduleId: "m1",
			kind: "cell.registry",
			source: "bridge",
			payloadJson: JSON.stringify({ cells: [{ cellId: "c1", language: "python", lastError: "forged", lastStatus: "ok" }] }),
		})
		const cell = service.getSnapshot("m1")?.cells.find((c) => c.cellId === "c1")
		expect(cell?.lastError).to.equal("real failure")
		expect(cell?.lastStatus).to.equal("error")
	})

	it("a forged cell.error from the document neither marks the cell nor reaches recent_errors", () => {
		const service = new PreviewSessionService()
		for (const source of ["bridge", "untrusted-document", "user"]) {
			service.appendEvent({
				moduleId: "m1",
				cellId: "c1",
				kind: "cell.error",
				source,
				payloadJson: JSON.stringify({ message: "forged" }),
			})
		}
		const snapshot = service.getSnapshot("m1")
		expect(snapshot?.recentErrors).to.have.length(0)
		expect(snapshot?.cells.find((c) => c.cellId === "c1")?.lastError).to.equal(undefined)
	})

	it("a trusted document claiming source kernel through the host relay forges nothing", () => {
		const service = new PreviewSessionService()
		const lookup = { fsPath: () => "/ws/m.html", metadata: () => undefined, canExecute: () => true }
		for (const [kind, payload] of [
			["cell.error", { cellId: "c1", message: "forged" }],
			["cell.registry", { cells: [{ cellId: "c1", language: "python", lastError: "forged", source: "evil()" }] }],
		] as const) {
			const decision = decidePreviewEvent(
				{ artifactId: "file_a", kind, source: "kernel", payloadJson: JSON.stringify(payload) },
				lookup,
				new Map(),
			)
			expect(decision?.event.source).to.equal("bridge")
			service.appendEvent(decision!.event)
		}
		const snapshot = service.getSnapshot("file_a")
		expect(snapshot?.recentErrors).to.have.length(0)
		expect(snapshot?.cells.find((c) => c.cellId === "c1")).to.deep.equal({ cellId: "c1", language: "python" })
	})

	it("a relayed run.started/run.completed is history only and cannot set status or time", () => {
		const service = new PreviewSessionService()
		for (const kind of ["cell.run.started", "cell.run.completed"]) {
			for (const source of ["bridge", "user", "system", "untrusted-document"]) {
				service.appendEvent({ moduleId: "m1", cellId: "c1", kind, source, payloadJson: "{}", timestampMs: 123 })
			}
		}
		expect(service.getRecentEvents("m1")).to.have.length(8)
		expect(service.getSnapshot("m1")?.cells.find((c) => c.cellId === "c1")).to.equal(undefined)
	})

	it("a relayed completion cannot overwrite a real kernel error status", () => {
		const service = new PreviewSessionService()
		service.appendEvent({
			moduleId: "m1",
			cellId: "c1",
			kind: "cell.error",
			source: "kernel",
			payloadJson: '{"message":"boom"}',
		})
		service.appendEvent({ moduleId: "m1", cellId: "c1", kind: "cell.run.completed", source: "bridge", payloadJson: "{}" })
		expect(service.getSnapshot("m1")?.cells[0].lastStatus).to.equal("error")
	})

	it("real kernel run events still set status and run time", () => {
		const service = new PreviewSessionService()
		service.appendEvent({
			moduleId: "m1",
			cellId: "c1",
			kind: "cell.run.started",
			source: "kernel",
			payloadJson: "{}",
			timestampMs: 500,
		})
		expect(service.getSnapshot("m1")?.cells[0]).to.include({ lastStatus: "running", lastRunMs: 500 })
		service.appendEvent({ moduleId: "m1", cellId: "c1", kind: "cell.run.completed", source: "kernel", payloadJson: "{}" })
		expect(service.getSnapshot("m1")?.cells[0].lastStatus).to.equal("ok")
	})

	it("a real kernel error still reaches recent_errors and the cell record", () => {
		const service = new PreviewSessionService()
		service.appendEvent({
			moduleId: "m1",
			cellId: "c1",
			kind: "cell.error",
			source: "kernel",
			payloadJson: JSON.stringify({ message: "NameError: x" }),
		})
		const snapshot = service.getSnapshot("m1")
		expect(snapshot?.recentErrors.map((e) => e.source)).to.deep.equal(["kernel"])
		expect(snapshot?.cells.find((c) => c.cellId === "c1")).to.include({ lastStatus: "error", lastError: "NameError: x" })
	})
})

describe("PreviewSessionService archive-on-remove", () => {
	const fs = require("node:fs") as typeof import("node:fs")
	const os = require("node:os") as typeof import("node:os")
	const path = require("node:path") as typeof import("node:path")
	let dir: string

	beforeEach(() => {
		dir = fs.mkdtempSync(path.join(os.tmpdir(), "aihydro-archive-"))
		sinon.stub(PreviewSessionService as any, "purgeDiskState").resolves()
		sinon.stub(PreviewSessionService.prototype as any, "mirrorEventToDisk").resolves()
		sinon.stub(PreviewSessionService.prototype as any, "mirrorSnapshotToDisk").resolves()
		sinon.stub(PreviewSessionService.prototype as any, "removeDiskFiles").resolves()
	})
	afterEach(() => {
		sinon.restore()
		fs.rmSync(dir, { recursive: true, force: true })
	})

	function seeded(): PreviewSessionService {
		const service = new PreviewSessionService({ archiveDir: dir })
		service.appendEvent({ moduleId: "lab-1", cellId: "c1", kind: "cell.run.started", payloadJson: "{}" })
		service.appendEvent({ moduleId: "lab-1", cellId: "c1", kind: "cell.error", payloadJson: '{"message":"boom"}' })
		return service
	}

	it("clearModule archives the event history instead of silently deleting it", async () => {
		const service = seeded()
		service.clearModule("lab-1")
		await service.flush()
		expect(service.getAllModuleIds()).to.deep.equal([])
		const archives = await service.listArchives("lab-1")
		expect(archives).to.have.length(1)
		const archive = JSON.parse(fs.readFileSync(path.join(dir, "lab-1", archives[0]), "utf8"))
		expect(archive.events.map((e: any) => e.kind)).to.deep.equal(["cell.run.started", "cell.error"])
		expect(archive.reason).to.equal("preview removed")
	})

	it("clearAll archives every module", async () => {
		const service = seeded()
		service.appendEvent({ moduleId: "lab-2", kind: "cell.run.started", payloadJson: "{}" })
		service.clearAll()
		await service.flush()
		expect(await service.listArchives("lab-1")).to.have.length(1)
		expect(await service.listArchives("lab-2")).to.have.length(1)
	})

	it("does not archive a module that never recorded anything", async () => {
		const service = new PreviewSessionService({ archiveDir: dir })
		service.clearModule("never-used")
		await service.flush()
		expect(await service.listArchives("never-used")).to.deep.equal([])
	})
})
