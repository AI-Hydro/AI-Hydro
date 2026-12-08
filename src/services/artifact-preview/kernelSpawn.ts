import { scrubKernelEnv } from "./scrubKernelEnv"

/**
 * The environment the kernel process gets: secret-shaped variables scrubbed, then the profile's own, then the agent marker
 * last so a profile cannot clear it (AP1, B4). The package check uses the same function, so it sees what the kernel sees.
 */
export function kernelChildEnv(profileEnv?: Record<string, string>): NodeJS.ProcessEnv {
	return { ...scrubKernelEnv(process.env), PYTHONUNBUFFERED: "1", ...profileEnv, AIHYDRO_AGENT_CONTEXT: "1" }
}
