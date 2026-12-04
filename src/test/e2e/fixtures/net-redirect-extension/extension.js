// Test-only helper (src/test/e2e). Loaded into the isolated e2e VS Code only when the spec sets
// AIHYDRO_E2E_NET_REDIRECT = {"hosts":["raw.githubusercontent.com", ...],"port":<local port>}.
//
// AI-Hydro's marketplace installer fetches https URLs on two allowlisted hosts with axios. The extension
// host is one Node process shared by every extension, and every https request, however VS Code's proxy
// support wraps it, ends in tls.connect(). For exactly the listed hosts this helper answers tls.connect()
// with a plain TCP connection to 127.0.0.1:<port>, so the request goes, unencrypted and with its original
// Host header and path, to a server in the test process. The product's own fetch, URL allowlist and
// SHA-256 checks run unchanged; only the destination differs. Other hosts are untouched.
const net = require("node:net")
const tls = require("node:tls")

function parseConfig() {
	try {
		const parsed = JSON.parse(process.env.AIHYDRO_E2E_NET_REDIRECT || "null")
		if (parsed && Array.isArray(parsed.hosts) && Number.isInteger(parsed.port)) {
			return { hosts: new Set(parsed.hosts.map(String)), port: parsed.port }
		}
	} catch {
		// not configured
	}
	return undefined
}

function activate() {
	const config = parseConfig()
	if (!config) {
		return
	}
	const originalConnect = tls.connect
	tls.connect = function redirectedConnect(...args) {
		// tls.connect(options[, callback]) or tls.connect(port[, host][, options][, callback]).
		const options = args.find((arg) => arg && typeof arg === "object")
		const host = String((options && (options.servername || options.host)) || "")
		if (!config.hosts.has(host)) {
			return originalConnect.apply(this, args)
		}
		const callback = args.find((arg) => typeof arg === "function")
		const socket = net.connect({ host: "127.0.0.1", port: config.port })
		if (callback) {
			socket.once("connect", callback)
		}
		return socket
	}
}

exports.activate = activate
exports.deactivate = () => {}
