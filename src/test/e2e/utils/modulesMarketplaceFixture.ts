import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import * as http from "node:http"
import type { AddressInfo } from "node:net"
import * as path from "node:path"
import { E2ETestHelper } from "./helpers"

/**
 * A local stand-in for the public Modules marketplace, for real-panel specs.
 *
 * Content is real: `src/test/fixtures/modules-course/` holds byte-for-byte copies of four lessons of the
 * public AI-Hydro/Modules course "Introduction to Hydrology" (see provenance.json there for the commit and
 * the SHA-256 that Modules' own published index lists for each file), plus a `course.json` cut down to
 * those four lessons with their prerequisites unchanged. The index is built here at run time, with the same
 * layout as Modules' `api/courses.json` (`files[]` of `{path, sha256}` and `content_sha256`), so the
 * product's installer verifies the served bytes against hashes that were computed from them.
 *
 * Transport: the product fetches only https URLs on two allowlisted hosts. The test extension host runs
 * `fixtures/net-redirect-extension`, which sends exactly those two hosts to this server over loopback;
 * nothing else about the product's fetch, allowlist or hash check is replaced.
 */

export const MODULES_FIXTURE_DIR = path.join(E2ETestHelper.CODEBASE_ROOT_DIR, "src", "test", "fixtures", "modules-course")
export const INDEX_HOST = "ai-hydro.github.io"
export const RAW_HOST = "raw.githubusercontent.com"
export const RAW_PREFIX = "/AI-Hydro/Modules/main/"
export const INDEX_PREFIX = "/Modules/api/"

export const COURSE_MANIFEST_PATH = "courses/intro-to-hydrology/course.json"

interface FixtureModule {
	id: string
	title: string
	prerequisites?: string[]
	estimatedMinutes: number
	abstract: string
}

interface FixtureCourse {
	courseId: string
	title: string
	version: string
	authors: { name: string; affiliation?: string }[]
	abstract: string
	license: string
	estimatedHours: number
	tags: string[]
	topic: string
	trustLevel: string
	citation: string
	citationUrl: string
	authorUrl: string
	modules: FixtureModule[]
}

export const sha256 = (bytes: Uint8Array | string) => createHash("sha256").update(bytes).digest("hex")

const readFixture = (relativePath: string) => readFileSync(path.join(MODULES_FIXTURE_DIR, ...relativePath.split("/")))

export const modulePath = (moduleId: string) => `modules/${moduleId}/module.html`

export function readFixtureCourse(): FixtureCourse {
	return JSON.parse(readFixture(COURSE_MANIFEST_PATH).toString("utf8")) as FixtureCourse
}

/** `{path: sha256}` of the fixture's published files, as the repository's provenance.json pins them. */
export function readFixtureProvenance(): { source: { repository: string; commit: string }; files: Record<string, string> } {
	return JSON.parse(readFixture("provenance.json").toString("utf8"))
}

/** Modules' content_sha256: the sha256 of the lines "<sha256>  <path>\n" in `files` order. */
const contentSha256 = (files: { path: string; sha256: string }[]) =>
	sha256(files.map((file) => `${file.sha256}  ${file.path}\n`).join(""))

/** Index entries shaped like Modules' api/courses.json and api/modules.json, with hashes of the served bytes. */
export function buildIndexes(): { courses: unknown[]; modules: unknown[]; courseFiles: { path: string; sha256: string }[] } {
	const course = readFixtureCourse()
	const courseFiles = [
		{ path: COURSE_MANIFEST_PATH, sha256: sha256(readFixture(COURSE_MANIFEST_PATH)) },
		...course.modules
			.map((module) => modulePath(module.id))
			.sort()
			.map((file) => ({ path: file, sha256: sha256(readFixture(file)) })),
	]
	const rawUrl = (file: string) => `https://${RAW_HOST}${RAW_PREFIX}${file}`
	const courseEntry = {
		courseId: course.courseId,
		title: course.title,
		abstract: course.abstract,
		version: course.version,
		author: course.authors[0].name,
		authorAffiliation: course.authors[0].affiliation ?? "",
		trustLevel: course.trustLevel,
		citation: course.citation,
		citationUrl: course.citationUrl,
		license: course.license,
		estimatedHours: course.estimatedHours,
		level: "intro",
		topic: course.topic,
		tags: course.tags,
		isFeatured: true,
		manifestUrl: rawUrl(COURSE_MANIFEST_PATH),
		modules: course.modules.map((module) => ({
			moduleId: module.id,
			title: module.title,
			estimatedMinutes: module.estimatedMinutes,
			prerequisites: module.prerequisites ?? [],
		})),
		files: courseFiles,
		content_sha256: contentSha256(courseFiles),
		updatedAt: "2026-12-05",
	}
	const modules = course.modules.map((module, index) => {
		const files = [{ path: modulePath(module.id), sha256: sha256(readFixture(modulePath(module.id))) }]
		return {
			moduleId: module.id,
			title: module.title,
			description: module.abstract,
			version: course.version,
			license: course.license,
			topic: course.topic,
			level: "intro",
			estimatedMinutes: module.estimatedMinutes,
			tags: course.tags,
			author: course.authors[0].name,
			courseId: course.courseId,
			courseOrder: index + 1,
			downloadUrl: rawUrl(modulePath(module.id)),
			files,
			content_sha256: contentSha256(files),
			updatedAt: "2026-12-05",
		}
	})
	return { courses: [courseEntry], modules, courseFiles }
}

export interface ModulesFixtureServer {
	port: number
	/** `host + path` of every request served, in order (no bodies, no headers). */
	requests: string[]
	close(): Promise<void>
}

/** Serve the index and the raw files by Host header and path. Anything else is a 404, never a pass-through. */
export async function startModulesFixtureServer(): Promise<ModulesFixtureServer> {
	const { courses, modules } = buildIndexes()
	const requests: string[] = []
	const server = http.createServer((request, response) => {
		const host = String(request.headers.host ?? "").replace(/:\d+$/, "")
		const url = new URL(request.url ?? "/", "http://fixture.invalid")
		requests.push(`${host}${url.pathname}`)
		const send = (status: number, body: Uint8Array | string, type: string) => {
			response.writeHead(status, { "Content-Type": type, "Content-Length": Buffer.byteLength(body) })
			response.end(body)
		}
		try {
			if (host === INDEX_HOST && url.pathname === `${INDEX_PREFIX}courses.json`) {
				return send(200, JSON.stringify(courses), "application/json")
			}
			if (host === INDEX_HOST && url.pathname === `${INDEX_PREFIX}modules.json`) {
				return send(200, JSON.stringify(modules), "application/json")
			}
			if (host === RAW_HOST && url.pathname.startsWith(RAW_PREFIX)) {
				const relative = url.pathname.slice(RAW_PREFIX.length)
				// Only the files this fixture publishes; the path never reaches the filesystem otherwise.
				const published = new Set([
					COURSE_MANIFEST_PATH,
					...readFixtureCourse().modules.map((module) => modulePath(module.id)),
				])
				if (published.has(relative)) {
					return send(200, readFixture(relative), relative.endsWith(".json") ? "application/json" : "text/html")
				}
			}
		} catch {
			// fall through to 404
		}
		send(404, "not found", "text/plain")
	})
	await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
	const { port } = server.address() as AddressInfo
	return {
		port,
		requests,
		close: () => new Promise<void>((resolve) => server.close(() => resolve())),
	}
}
