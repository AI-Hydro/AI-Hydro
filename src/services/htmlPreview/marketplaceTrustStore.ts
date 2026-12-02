/**
 * Host-side store for marketplace trust: the index hashes verified at install and the learner's
 * consent. It lives in the extension's `globalState`, NOT under ~/.aihydro: the agent's file tools
 * (and any process running as the user) can write under ~/.aihydro, so a registry file there can be
 * forged. The registry files (`installed.json`) only list what is installed, for display.
 *
 * Records are keyed by scope: `course:<courseId>` for every member of a course, `module:<moduleId>`
 * for a standalone module. Two courses, or a course and a standalone install, that share a module
 * id therefore never share a hash or a consent.
 */

export interface MementoLike {
	get<T>(key: string, defaultValue?: T): T | undefined
	update(key: string, value: unknown): PromiseLike<void>
}

export interface MarketplaceTrustRecord {
	/** Index `content_sha256` verified at install. Absent when the install could not be verified. */
	contentSha256?: string
	/** moduleId → index sha256 of that member's module.html, verified at install. */
	files?: Record<string, string>
	/** Consent to run this scope's code, bound to a `content_sha256`. */
	consent?: { contentSha256: string; at: string }
}

const STORAGE_KEY = "aihydro.marketplaceTrust.v1"

export const scopeKey = (scope: "course" | "module", id: string): string => `${scope}:${id}`

export class MarketplaceTrustStore {
	constructor(private readonly memento: MementoLike) {}

	private all(): Record<string, MarketplaceTrustRecord> {
		const value = this.memento.get<Record<string, MarketplaceTrustRecord>>(STORAGE_KEY)
		return value && typeof value === "object" ? value : {}
	}

	read(key: string): MarketplaceTrustRecord | undefined {
		return this.all()[key]
	}

	private async write(key: string, record: MarketplaceTrustRecord | undefined): Promise<void> {
		const all = { ...this.all() }
		if (record) {
			all[key] = record
		} else {
			delete all[key]
		}
		await this.memento.update(STORAGE_KEY, all)
	}

	/**
	 * Record what an install verified (or, with no hashes, that it could not verify anything). A consent
	 * from an earlier install is kept: it only applies while it equals the new `contentSha256`.
	 */
	async recordInstall(
		key: string,
		verified: { contentSha256: string; files: Record<string, string> } | undefined,
	): Promise<void> {
		const previous = this.read(key)
		await this.write(key, {
			...(verified ? { contentSha256: verified.contentSha256, files: verified.files } : {}),
			...(previous?.consent ? { consent: previous.consent } : {}),
		})
	}

	/** Record consent for the scope's current content. */
	async recordConsent(key: string, contentSha256: string): Promise<void> {
		const record = this.read(key)
		if (!record) {
			throw new Error("nothing is installed for this scope")
		}
		await this.write(key, { ...record, consent: { contentSha256, at: new Date().toISOString() } })
	}

	async clearConsent(key: string): Promise<void> {
		const record = this.read(key)
		if (record?.consent) {
			const { consent: _drop, ...rest } = record
			await this.write(key, rest)
		}
	}
}

let active: MarketplaceTrustStore | undefined

/** Set once by the controller from `ExtensionContext.globalState`. Without it nothing is verifiable. */
export function setActiveMarketplaceTrustStore(store: MarketplaceTrustStore | undefined): void {
	active = store
}

export function getActiveMarketplaceTrustStore(): MarketplaceTrustStore | undefined {
	return active
}
