import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import axios from "axios"
import { expect } from "chai"
import { afterEach, beforeEach, describe, it } from "mocha"
import sinon from "sinon"
import { MARKETPLACE_RAW_BASE } from "@/services/htmlPreview/marketplaceIndex"
import type { Controller } from "../../index"
import { installCourse } from "../installCourse"

const MANIFEST_URL = `${MARKETPLACE_RAW_BASE}courses/c1/course.json`
const MODULE_URL = `${MARKETPLACE_RAW_BASE}modules/m1/module.html`
const toBuffer = (text: string) => {
	const b = Buffer.from(text)
	return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)
}

describe("installCourse on a clean profile", () => {
	let home: string
	let previous: string | undefined
	beforeEach(() => {
		home = fs.mkdtempSync(path.join(os.tmpdir(), "aihydro-install-course-"))
		previous = process.env.AIHYDRO_HOME
		process.env.AIHYDRO_HOME = home
		sinon.stub(axios, "get").callsFake(async (url: string) => {
			if (url === MANIFEST_URL) {
				return {
					data: toBuffer(
						JSON.stringify({
							courseId: "c1",
							version: "1.0.0",
							modules: [{ id: "m1", title: "M1", downloadUrl: MODULE_URL }],
						}),
					),
				}
			}
			if (url === MODULE_URL) return { data: toBuffer("<html>lesson</html>") }
			throw new Error("index unreachable in this test")
		})
	})
	afterEach(() => {
		sinon.restore()
		if (previous === undefined) delete process.env.AIHYDRO_HOME
		else process.env.AIHYDRO_HOME = previous
		fs.rmSync(home, { recursive: true, force: true })
	})

	it("creates the modules folder and writes the registry instead of failing with ENOENT", async () => {
		expect(fs.existsSync(path.join(home, "modules"))).to.equal(false)
		// The controller is only used to open the lesson afterwards; the install itself is what is checked.
		const response = await installCourse({} as Controller, { courseId: "c1", manifestUrl: MANIFEST_URL } as never)
		expect(response.error ?? "").to.not.match(/ENOENT/)
		const registry = JSON.parse(fs.readFileSync(path.join(home, "modules", "installed.json"), "utf8"))
		expect(registry.m1.courseId).to.equal("c1")
		expect(fs.existsSync(path.join(home, "courses", "c1", "m1", "module.html"))).to.equal(true)
	})
})
