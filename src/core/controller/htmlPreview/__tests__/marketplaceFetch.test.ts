import axios from "axios"
import { expect } from "chai"
import { afterEach, beforeEach, describe, it } from "mocha"
import sinon from "sinon"
import { computeContentSha256, MARKETPLACE_RAW_BASE, readIndexHashes, sha256Hex } from "@/services/htmlPreview/marketplaceIndex"
import { fetchVerifiedBytes, MarketplaceIndexStaleError } from "../marketplaceFetch"

const URL_ = `${MARKETPLACE_RAW_BASE}modules/m1/module.html`
// A BOM and a lone invalid byte: decoding to text and re-encoding would change these bytes.
const RAW = Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from("<html>lesson</html>"), Buffer.from([0xff])])

function hashesFor(bytes: Buffer) {
	const files = [{ path: "modules/m1/module.html", sha256: sha256Hex(bytes) }]
	return readIndexHashes({ files, content_sha256: computeContentSha256(files) })
}
const arrayBuffer = (b: Buffer) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)

describe("fetchVerifiedBytes", () => {
	let get: sinon.SinonStub
	beforeEach(() => {
		get = sinon.stub(axios, "get")
	})
	afterEach(() => sinon.restore())

	it("requests raw bytes and verifies them exactly (BOM and invalid UTF-8 included)", async () => {
		get.resolves({ data: arrayBuffer(RAW) })
		const out = await fetchVerifiedBytes(URL_, "t", 1000, async () => hashesFor(RAW))
		expect(get.firstCall.args[1].responseType).to.equal("arraybuffer")
		expect(out.verifiedSha256).to.equal(sha256Hex(RAW))
		expect(Buffer.compare(out.bytes, RAW)).to.equal(0)
	})

	it("returns unverified bytes when the index lists no hash for that exact URL (stays read-only)", async () => {
		get.resolves({ data: arrayBuffer(RAW) })
		for (const loader of [async () => undefined, async () => hashesFor(Buffer.from("other"))]) {
			const out = await fetchVerifiedBytes(`${MARKETPLACE_RAW_BASE}modules/m2/module.html`, "t", 1000, loader)
			expect(out.verifiedSha256).to.equal(undefined)
		}
	})

	it("retries a mismatch once, re-reading the index, and succeeds when the index caught up", async () => {
		get.resolves({ data: arrayBuffer(RAW) })
		const refreshes: boolean[] = []
		const out = await fetchVerifiedBytes(
			URL_,
			"t",
			1000,
			async (refresh) => {
				refreshes.push(refresh)
				return hashesFor(refresh ? RAW : Buffer.from("stale"))
			},
			{ retryDelayMs: 1 },
		)
		expect(out.verifiedSha256).to.equal(sha256Hex(RAW))
		expect(refreshes).to.deep.equal([false, true])
		expect(get.callCount).to.equal(2)
	})

	it("fails with the index-updating message after one retry", async () => {
		get.resolves({ data: arrayBuffer(RAW) })
		let error: unknown
		try {
			await fetchVerifiedBytes(URL_, "t", 1000, async () => hashesFor(Buffer.from("stale")), { retryDelayMs: 1 })
		} catch (e) {
			error = e
		}
		expect(error).to.be.instanceOf(MarketplaceIndexStaleError)
		expect((error as Error).message).to.equal("The marketplace index is updating; try again shortly.")
		expect(get.callCount).to.equal(2)
	})
})
