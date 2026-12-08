import { ProbePythonEnvironmentRequest } from "@shared/proto/cline/html_preview"
import { expect } from "chai"
import * as sinon from "sinon"
import type { Controller } from "../.."
import * as approval from "../ensurePythonExecutionAllowed"
import { probePythonEnvironment } from "../probePythonEnvironment"

describe("probePythonEnvironment", () => {
	afterEach(() => sinon.restore())

	it("refuses a document that may not execute, before any interpreter is started", async () => {
		sinon.stub(approval, "ensurePythonExecutionAllowed").resolves(true)
		const getKernel = sinon.stub()
		const controller = {
			getArtifactPreviewService: () => ({ canExecute: () => false }),
			getArtifactKernelService: getKernel,
		} as unknown as Controller
		const result = await probePythonEnvironment(
			controller,
			ProbePythonEnvironmentRequest.create({ artifactId: "a1", profileId: "p1" }),
		)
		expect(result.status).to.equal("denied")
		expect(getKernel.called).to.equal(false)
	})
})
