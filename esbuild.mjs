import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import * as esbuild from "esbuild"
import { UNBUNDLED_MODULES, writeBundledLicenses } from "./scripts/third-party/bundled-licenses.mjs"

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const production = process.argv.includes("--production") || process.env["IS_DEBUG_BUILD"] === "false"
const watch = process.argv.includes("--watch")
const standalone = process.argv.includes("--standalone")
const e2eBuild = process.argv.includes("--e2e-build")
const packCli = process.argv.includes("--pack-cli")
const destDir = standalone ? "dist-standalone" : "dist"
const metafilePath = process.env.AIHYDRO_ESBUILD_METAFILE

/**
 * @type {import('esbuild').Plugin}
 */
const aliasResolverPlugin = {
	name: "alias-resolver",
	setup(build) {
		const aliases = {
			"@": path.resolve(__dirname, "src"),
			"@core": path.resolve(__dirname, "src/core"),
			"@integrations": path.resolve(__dirname, "src/integrations"),
			"@services": path.resolve(__dirname, "src/services"),
			"@shared": path.resolve(__dirname, "src/shared"),
			"@generated": path.resolve(__dirname, "src/generated"),
			"@utils": path.resolve(__dirname, "src/utils"),
			"@packages": path.resolve(__dirname, "src/packages"),
		}

		// For each alias entry, create a resolver
		Object.entries(aliases).forEach(([alias, aliasPath]) => {
			const aliasRegex = new RegExp(`^${alias}($|/.*)`)
			build.onResolve({ filter: aliasRegex }, (args) => {
				const importPath = args.path.replace(alias, aliasPath)

				// First, check if the path exists as is
				if (fs.existsSync(importPath)) {
					const stats = fs.statSync(importPath)
					if (stats.isDirectory()) {
						// If it's a directory, try to find index files
						const extensions = [".ts", ".tsx", ".js", ".jsx"]
						for (const ext of extensions) {
							const indexFile = path.join(importPath, `index${ext}`)
							if (fs.existsSync(indexFile)) {
								return { path: indexFile }
							}
						}
					} else {
						// It's a file that exists, so return it
						return { path: importPath }
					}
				}

				// If the path doesn't exist, try appending extensions
				const extensions = [".ts", ".tsx", ".js", ".jsx"]
				for (const ext of extensions) {
					const pathWithExtension = `${importPath}${ext}`
					if (fs.existsSync(pathWithExtension)) {
						return { path: pathWithExtension }
					}
				}

				// If nothing worked, return the original path and let esbuild handle the error
				return { path: importPath }
			})
		})
	},
}

// jsonc-parser's CommonJS entry is a UMD wrapper that performs relative
// requires through a factory parameter. esbuild cannot statically follow
// those calls, leaving `require("./impl/format")` in the single-file extension
// bundle. The package's ESM entry is equivalent and fully bundleable.
const jsoncParserEsmPlugin = {
	name: "jsonc-parser-esm",
	setup(build) {
		build.onResolve({ filter: /^jsonc-parser$/ }, () => ({
			path: path.join(__dirname, "node_modules", "jsonc-parser", "lib", "esm", "main.js"),
		}))
	},
}

const esbuildProblemMatcherPlugin = {
	name: "esbuild-problem-matcher",

	setup(build) {
		build.onStart(() => {
			console.log("[watch] build started")
		})
		build.onEnd((result) => {
			result.errors.forEach(({ text, location }) => {
				console.error(`✘ [ERROR] ${text}`)
				console.error(`    ${location.file}:${location.line}:${location.column}:`)
			})
			console.log("[watch] build finished")
		})
	},
}

const copyArtifactKernelRunner = {
	name: "copy-artifact-kernel-runner",
	setup(build) {
		build.onEnd(() => {
			const source = path.join(__dirname, "src/services/artifact-preview/artifact_kernel_runner.py")
			const targetDir = path.join(__dirname, destDir, "services", "artifact-preview")
			fs.mkdirSync(targetDir, { recursive: true })
			fs.copyFileSync(source, path.join(targetDir, "artifact_kernel_runner.py"))
			// The package check run before a lesson (a plain Python script, not bundled).
			fs.copyFileSync(
				path.join(__dirname, "src/services/artifact-preview/requirements_check.py"),
				path.join(targetDir, "requirements_check.py"),
			)
		})
	},
}

const buildEnvVars = { "import.meta.url": "_importMetaUrl" }
// The test-only `e2e-fixture` trust source exists only in builds made for the Playwright suite
// (npm run test:e2e:build sets AIHYDRO_E2E_BUILD=true). Everywhere else it is dead code and is
// removed from the bundle; scripts/verify-development-vsix.mjs asserts it is absent.
buildEnvVars["__AIHYDRO_E2E__"] = process.env.AIHYDRO_E2E_BUILD === "true" ? "true" : "false"
if (production) {
	// IS_DEV is always disable in production builds.
	buildEnvVars["process.env.IS_DEV"] = "false"
}
// Set the environment and telemetry env vars. The API key env vars need to be populated in the GitHub
// workflows from the secrets.
if (process.env.CLINE_ENVIRONMENT) {
	buildEnvVars["process.env.CLINE_ENVIRONMENT"] = JSON.stringify(process.env.CLINE_ENVIRONMENT)
}
if (process.env.TELEMETRY_SERVICE_API_KEY) {
	buildEnvVars["process.env.TELEMETRY_SERVICE_API_KEY"] = JSON.stringify(process.env.TELEMETRY_SERVICE_API_KEY)
}
if (process.env.ERROR_SERVICE_API_KEY) {
	buildEnvVars["process.env.ERROR_SERVICE_API_KEY"] = JSON.stringify(process.env.ERROR_SERVICE_API_KEY)
}

if (process.env.POSTHOG_TELEMETRY_ENABLED) {
	buildEnvVars["process.env.POSTHOG_TELEMETRY_ENABLED"] = JSON.stringify(process.env.POSTHOG_TELEMETRY_ENABLED)
}

// OpenTelemetry configuration (injected at build time from GitHub secrets)
// These provide production defaults that can be overridden at runtime via environment variables
if (process.env.OTEL_TELEMETRY_ENABLED) {
	buildEnvVars["process.env.OTEL_TELEMETRY_ENABLED"] = JSON.stringify(process.env.OTEL_TELEMETRY_ENABLED)
}
if (process.env.OTEL_LOGS_EXPORTER) {
	buildEnvVars["process.env.OTEL_LOGS_EXPORTER"] = JSON.stringify(process.env.OTEL_LOGS_EXPORTER)
}
if (process.env.OTEL_METRICS_EXPORTER) {
	buildEnvVars["process.env.OTEL_METRICS_EXPORTER"] = JSON.stringify(process.env.OTEL_METRICS_EXPORTER)
}
if (process.env.OTEL_EXPORTER_OTLP_PROTOCOL) {
	buildEnvVars["process.env.OTEL_EXPORTER_OTLP_PROTOCOL"] = JSON.stringify(process.env.OTEL_EXPORTER_OTLP_PROTOCOL)
}
if (process.env.OTEL_EXPORTER_OTLP_ENDPOINT) {
	buildEnvVars["process.env.OTEL_EXPORTER_OTLP_ENDPOINT"] = JSON.stringify(process.env.OTEL_EXPORTER_OTLP_ENDPOINT)
}
if (process.env.OTEL_EXPORTER_OTLP_HEADERS) {
	buildEnvVars["process.env.OTEL_EXPORTER_OTLP_HEADERS"] = JSON.stringify(process.env.OTEL_EXPORTER_OTLP_HEADERS)
}
if (process.env.OTEL_METRIC_EXPORT_INTERVAL) {
	buildEnvVars["process.env.OTEL_METRIC_EXPORT_INTERVAL"] = JSON.stringify(process.env.OTEL_METRIC_EXPORT_INTERVAL)
}
// Base configuration shared between extension and standalone builds
const baseConfig = {
	bundle: true,
	// Production builds always record what was bundled: the licence list is generated from it.
	metafile: Boolean(metafilePath) || production,
	minify: production,
	sourcemap: !production,
	logLevel: "silent",
	define: buildEnvVars,
	tsconfig: path.resolve(__dirname, "tsconfig.json"),
	plugins: [
		copyArtifactKernelRunner,
		jsoncParserEsmPlugin,
		aliasResolverPlugin,
		/* add to the end of plugins array */
		esbuildProblemMatcherPlugin,
	],
	format: "cjs",
	sourcesContent: false,
	platform: "node",
	banner: {
		js: "const _importMetaUrl=require('url').pathToFileURL(__filename)",
	},
}

// Extension-specific configuration
const extensionConfig = {
	...baseConfig,
	entryPoints: ["src/extension.ts"],
	outfile: `${destDir}/extension.js`,
	// jschardet is LGPL-2.1+: it ships as a separate, replaceable module in node_modules/jschardet (with its source
	// and licence) instead of being compiled into extension.js. See DECISIONS.md and scripts/third-party/README.md.
	external: ["vscode", ...UNBUNDLED_MODULES],
}

// Standalone-specific configuration
const standaloneConfig = {
	...baseConfig,
	entryPoints: ["src/standalone/cline-core.ts"],
	outfile: `${destDir}/cline-core.js`,
	// These modules need to load files from the module directory at runtime,
	// so they cannot be bundled.
	external: ["vscode", "@grpc/reflection", "grpc-health-check", "better-sqlite3"],
}

// E2E build script configuration
const e2eBuildConfig = {
	...baseConfig,
	entryPoints: ["src/test/e2e/utils/build.ts"],
	outfile: `${destDir}/e2e-build.mjs`,
	external: ["@vscode/test-electron", "execa"],
	sourcemap: false,
	plugins: [jsoncParserEsmPlugin, aliasResolverPlugin, esbuildProblemMatcherPlugin],
}

// Learning Pack authoring CLI (build/sign/verify). A separate bundle from extension.js on purpose: the signer
// must never ship inside the extension (scripts/verify-extension-bundle.mjs enforces it; .vscodeignore excludes it).
const packCliConfig = {
	...baseConfig,
	entryPoints: ["scripts/aihydro-pack.ts"],
	outfile: `${destDir}/aihydro-pack.cjs`,
	external: [],
	sourcemap: false,
	plugins: [jsoncParserEsmPlugin, aliasResolverPlugin, esbuildProblemMatcherPlugin],
	banner: {
		js: "#!/usr/bin/env node\nconst _importMetaUrl=require('url').pathToFileURL(__filename)",
	},
}

async function main() {
	const config = standalone ? standaloneConfig : e2eBuild ? e2eBuildConfig : packCli ? packCliConfig : extensionConfig
	const extensionCtx = await esbuild.context(config)
	if (watch) {
		await extensionCtx.watch()
	} else {
		const result = await extensionCtx.rebuild()
		if (production && config === extensionConfig) {
			writeBundledLicenses({
				metafile: result.metafile,
				output: config.outfile,
				out: `${destDir}/THIRD_PARTY_LICENSES.txt`,
				label: "AI-Hydro Studio extension host bundle (dist/extension.js)",
				unbundled: UNBUNDLED_MODULES,
			})
		}
		if (metafilePath) {
			const resolvedMetafilePath = path.resolve(__dirname, metafilePath)
			fs.mkdirSync(path.dirname(resolvedMetafilePath), { recursive: true })
			fs.writeFileSync(resolvedMetafilePath, `${JSON.stringify(result.metafile, null, 2)}\n`)
		}
		await extensionCtx.dispose()
	}
}

main().catch((e) => {
	console.error(e)
	process.exit(1)
})
