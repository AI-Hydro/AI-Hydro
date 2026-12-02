import {
	type SetArtifactExecutionAllowanceRequest,
	SetArtifactExecutionAllowanceResponse,
} from "@shared/proto/cline/html_preview"
import type { Controller } from ".."
import { resolveMarketplaceConsent, revokeMarketplaceConsent } from "./marketplaceConsent"

/**
 * Allow or revoke Python/agent execution for one document. The service refuses
 * to allow a document whose source is not trusted, so this RPC cannot upgrade a
 * static or unsigned document. Revoking also stops that document's kernel so the
 * badge reflects what is actually running.
 *
 * A marketplace document cannot be allowed from here without the learner's consent: the host
 * re-verifies its bytes, shows the one combined prompt (or finds consent for the current
 * `content_sha256` on record) and only then allows. Revoking also withdraws that consent.
 */
export async function setArtifactExecutionAllowance(
	controller: Controller,
	request: SetArtifactExecutionAllowanceRequest,
): Promise<SetArtifactExecutionAllowanceResponse> {
	const artifactId = request.artifactId?.trim() || ""
	if (!artifactId) {
		return SetArtifactExecutionAllowanceResponse.create({ allowed: false })
	}
	const svc = controller.getArtifactPreviewService()
	const ref = svc.get(artifactId)
	if (ref?.trustSource === "marketplace") {
		if (request.allowed) {
			const verified = await resolveMarketplaceConsent(ref)
			if (!verified) {
				return SetArtifactExecutionAllowanceResponse.create({ allowed: false })
			}
			svc.setMarketplace(artifactId, verified)
		} else if (ref.marketplace) {
			svc.setMarketplace(artifactId, await revokeMarketplaceConsent(ref.marketplace))
		}
	}
	const allowed = controller.setArtifactExecutionAllowed(artifactId, Boolean(request.allowed))
	return SetArtifactExecutionAllowanceResponse.create({ allowed })
}
