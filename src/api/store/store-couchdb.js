import fs from 'node:fs/promises'
import path from 'node:path'

import { ImageStore } from './store.js'
import { ETag } from '@johntalton/http-util'

/** @import { ImageId, StorageItem, StoreOptions, ListingOptions, LookupOptions, StorageListingItem } from './store.js' */

const GALERIE_ITEM_TYPE_V1 = 'galerie.v1'

/**
 * @typedef {Object} CouchGalerieItemDetailsV1
 * @property {string} name
 * @property {Array<string>} tags
 * @property {string} lastModified
 */

/**
 * @typedef {Object} CouchGalerieItemV1
 * @property {string} _id
 * @property {string} _rev
 * @property {GALERIE_ITEM_TYPE_V1} type
 * @property {string} salt
 * @property {string} filepath
 * @property {boolean} active
 * @property {CouchGalerieItemDetailsV1} details
 */

/**
 * @template D
 * @typedef {Object} CouchViewResponse
 * @property {number} total_rows
 * @property {number} offset
 * @property {string} update_seq
 * @property {Array<{ id: string, key: string, value: string, doc: D }>} rows
 */

/**
 * @typedef {Object} CouchCreateResponse
 * @property {string} id
 * @property {string} rev
 * @property {boolean} ok
 */

/**
 * @typedef {Object} ScanOptions
 * @property {string} archivePath
 * @property {AbortSignal} signal
 */

/**
 * @param {string} username
 * @param {string} password
 */
function basicAuthHeader(username, password) {
	const encoder = new TextEncoder()
	const u8 = encoder.encode(`${username}:${password}`)
	const encodedCredentials = u8.toBase64()

	return {
		'Authorization': `Basic ${encodedCredentials}`
	}
}

/**
 * @param {Promise<any>} p
 * @param {AbortSignal|undefined} signal
 * @returns {Promise<void>}
 */
export async function awaitPromise(p, signal) {
	if(signal === undefined) { return p }

	const { promise, resolve, reject } = Promise.withResolvers()

	const rejectFn = () => reject(new Error())

	signal.addEventListener('abort', rejectFn, { once: true })

	p
		.then(() => {
			signal.removeEventListener('abort', rejectFn)
			if(signal.aborted) { return }
			resolve(undefined)
		})
		.catch(reject)

	return promise
}


export class ImageStoreCouch extends ImageStore {
	#url
	#user
	#pass

	#archivePath

	/** @type {Promise<void>|undefined} */
	#ready

	// #eventSource

	/**
	 * @param {string} archivePath
	 * @param {URL} url
	 * @param {string} user
	 * @param {string} pass
	 */
	constructor(archivePath, url, user, pass) {
		super()

		this.#archivePath = archivePath

		this.#url = url
		this.#user = user
		this.#pass = pass

		// const esUrl = new URL('/galerie/_changes?stream=true', this.#url)
		// this.#eventSource = new EventSource(esUrl, { withCredentials: true })
		// this.#eventSource.addEventListener('open', event => console.log('couchDB ES open', event))
		// this.#eventSource.addEventListener('close', event => console.log('couchDB ES close', event))
		// this.#eventSource.addEventListener('error', event => console.log('couchDB ES error', event))
	}


	/**
	 * @param {ScanOptions} options
	 * @returns {AsyncGenerator<StorageItem, void, unknown>}
	 */
	async *#scanArchive(options) {
		const { archivePath, signal } = options

		using dirIter = await fs.opendir(archivePath, {})

		for await (const { name } of dirIter) {
			if(name.startsWith('.')) { continue }
			if(signal.aborted) { break }

			const id = crypto.randomUUID()
			if(!this.isImageId(id)) { continue }

			const now = Temporal.Now.instant()

			yield {
				id,
				filepath: path.join(archivePath, name),
				active: true,
				details: {
					name: 'unnamed',
					tags: new Set(),
					lastModified: now
				}
			}
		}
	}

	/**
	 * @param {string} archivePath
	 */
	async #buildIndex(archivePath) {
		let queue = Promise.resolve()

		const controller = new AbortController()
		const { signal } = controller

		for await (const item of this.#scanArchive({ archivePath, signal })) {
			// console.log('checking item', item.filepath)

			const url = new URL('/galerie/_design/basics/_view/by_filepath', this.#url)
			url.searchParams.set('key', `"${item.filepath}"`)
			url.searchParams.set('limit', '1')
			url.searchParams.set('reduce', 'false')
			url.searchParams.set('include_docs', 'false')

			const response = await fetch(url, {
				method: 'GET',
				headers: {
					'accept': 'application/json',
					...basicAuthHeader(this.#user, this.#pass)
				},
				signal
			})

			if(!response.ok) { continue }

			/** @type {CouchViewResponse<never>}} */
			const json = await response.json()
			const { rows } = json

			if(rows.length === 0) {
				console.log('filepath not found', item.filepath)

				/** @type {CouchGalerieItemV1} */
				const body = {
					_id: item.id,
					_rev: undefined,
					type: 'galerie.v1',
					salt: undefined,
					filepath: item.filepath,
					active: item.active,
					details: {
						name: item.details.name ,
						tags: Array.from(item.details.tags.keys()),
						lastModified: item.details.lastModified.toJSON()
					}
				}

				queue = queue.then(async () => {
					console.log('insert', item.id)
					const insertResponse = await fetch(new URL('/galerie', this.#url), {
						method: 'POST',
						headers: {
							'content-type': 'application/json',
							'accept': 'application/json',
							...basicAuthHeader(this.#user, this.#pass)
						},
						body: JSON.stringify(body),
						signal
					})

					if(!insertResponse.ok) {
						console.warn('error inserting into db', item.id, await insertResponse.text())
					}
				})

			}
			else if(rows.length === 1){
				// console.log('existing filepath', item.filepath)
				//
			}
			else {
				console.warn('rows returns multiple', item.filepath)
			}
		}

		return queue
	}

	/**
	 * @returns {Promise<void>}
	 */
	get ready() {
		if(this.#ready === undefined) {
			const { promise, resolve, reject } = Promise.withResolvers()
			this.#buildIndex(this.#archivePath)
				.then(resolve)
				.catch(reject)

			this.#ready = promise
		}

		return this.#ready
	}

	/**
	 * @param {ListingOptions} [options]
	 * @returns {Promise<StorageListingItem>}
	 */
	async #listingTags(options = {}) {
		const { full, signal } = options

		const startMs = performance.now()

		await awaitPromise(this.ready, signal)

		//
		const url = new URL('/galerie/_design/basics/_view/by_tags', this.#url)
		url.searchParams.set('include_docs', 'true')
		url.searchParams.set('update_seq', 'true')

		const response = await fetch(url, {
			method: 'GET',
			headers: {
				'accept': 'application/json',
				...basicAuthHeader(this.#user, this.#pass)
			},
			signal
		})

		if(!response.ok) {
			console.log(response.status)
			console.log(await response.text())
			throw new Error('couch bad response (by tags)')
		}

		/** @type {CouchViewResponse<CouchGalerieItemV1>} */
		const json = await response.json()

		const etag = ETag.strong(json.update_seq)

		const listing = json.rows.map(item => {
			const id = this.idFromString(item.id)
			if(id === undefined) { throw new Error('invalid image id') }

			return {
				id,
				filepath: item.doc.filepath,
				active: item.doc.active,
				details: {
					name: item.doc.details.name,
					tags: new Set(item.doc.details.tags),
					lastModified: Temporal.Instant.from(item.doc.details.lastModified)
				}
			}
		}).values()

		const durationMs = performance.now() - startMs

		return {
			lastModified: Temporal.Now.instant(),
			listing,
			etag,
			meta: {
				duration: durationMs
			}
		}
	}

	/**
	 * @param {ListingOptions} [options]
	 * @returns {Promise<StorageListingItem>}
	 */
	async listing(options = {}) {
		if(options?.tags !== undefined) { return this.#listingTags(options) }

		const { full, signal } = options

		const startMs = performance.now()

		await awaitPromise(this.ready, signal)

		const url = new URL('/galerie/_design/basics/_view/by_id', this.#url)
		url.searchParams.set('include_docs', 'true')
		url.searchParams.set('update_seq', 'true')

		const response = await fetch(url, {
			method: 'GET',
			headers: {
				'accept': 'application/json',
				...basicAuthHeader(this.#user, this.#pass)
			},
			signal
		})

		if(!response.ok) {
			if(response.status === 401) {
				throw new Error('Not Authorized to DB')
			}

			console.log(response.status)
			console.log(await response.text())
			throw new Error('couch bad response')
		}

		/** @type {CouchViewResponse<CouchGalerieItemV1>} */
		const json = await response.json()

		const etag = ETag.strong(json.update_seq)

		const listing = json.rows.map(item => {
			const id = this.idFromString(item.id)
			if(id === undefined) { throw new Error('invalid image id') }

			return {
				id,
				filepath: item.doc.filepath,
				active: item.doc.active,
				details: {
					name: item.doc.details.name,
					tags: new Set(item.doc.details.tags),
					lastModified: Temporal.Instant.from(item.doc.details.lastModified)
				}
			}
		}).values()

		const durationMs = performance.now() - startMs

		// console.log(json)
		return {
			lastModified: Temporal.Now.instant(),
			listing,
			etag,
			meta: {
				duration: durationMs
			}
		}
	}

	/**
	 * @param {ImageId} id
	 * @param {LookupOptions} [options]
	 * @returns {Promise<StorageItem|undefined>}
	 */
	async lookup(id, options = {}) {
		const { withMeta, signal } = options

		const startMs = performance.now()

		await awaitPromise(this.ready, signal)

		const prevUrl = new URL('/galerie/_design/basics/_view/by_id', this.#url)
		prevUrl.searchParams.set('startkey', `"${id}"`)
		prevUrl.searchParams.set('limit', '2')
		prevUrl.searchParams.set('include_docs', 'false')
		prevUrl.searchParams.set('descending', 'true')

		const futurePrevResponse = fetch(prevUrl, {
			method: 'GET',
			headers: {
				'accept': 'application/json',
				...basicAuthHeader(this.#user, this.#pass)
			},
			signal
		})

		const url = new URL('/galerie/_design/basics/_view/by_id', this.#url)
		url.searchParams.set('startkey', `"${id}"`)
		url.searchParams.set('limit', '2')
		url.searchParams.set('include_docs', 'true')
		url.searchParams.set('descending', 'false')

		const response = await fetch(url, {
			method: 'GET',
			headers: {
				'accept': 'application/json',
				...basicAuthHeader(this.#user, this.#pass)
			},
			signal
		})

		if(!response.ok) { return undefined }

		/** @type {CouchViewResponse<CouchGalerieItemV1>} */
		const json = await response.json()
		const firstItem = json.rows[0]?.doc
		const nextItem = json.rows[1]
		let prevItemId = undefined

		const prevResponse = await futurePrevResponse
		if(prevResponse.ok) {
			/** @type {CouchViewResponse<never>} */
			const prevJson = await prevResponse.json()
			prevItemId = prevJson.rows[1]?.id
		}
		else { console.warn('failed to get previous item', await prevResponse.text()) }

		const durationMs = performance.now() - startMs

		return {
			id,
			filepath: firstItem.filepath,
			active: firstItem.active,
			details: {
				name: firstItem.details.name,
				lastModified: Temporal.Instant.from(firstItem.details.lastModified),
				tags: new Set(firstItem.details.tags)
			},
			meta: {
				salt: firstItem.salt,
				revision: firstItem._rev,
				prevId: this.idFromString(prevItemId),
				nextId: this.idFromString(nextItem?.id),
				duration: durationMs
			}
		}
	}

	/**
	 * @param {ImageId} id
	 * @param {StorageItem} item
	 * @param {StoreOptions} [options]
	 * @returns {Promise<StorageItem>}
	 */
	async store(id, item, options = {}) {
		const { signal } = options

		const startMs = performance.now()

		await awaitPromise(this.ready, signal)

		/** @type {CouchGalerieItemV1} */
		const body = {
			_id: id,
			_rev: item.meta?.revision,
			type: GALERIE_ITEM_TYPE_V1,
			filepath: item.filepath,
			salt: item.meta?.salt,
			active: item.active,
			details: {
				name: item.details.name,
				tags: Array.from(item.details.tags),
				lastModified: item.details.lastModified.toJSON()
			}
		}

		const url = new URL('/galerie', this.#url)
		const response = await fetch(url, {
			method: 'POST',
			headers: {
				'content-type': 'application/json',
				'accept': 'application/json',
				...basicAuthHeader(this.#user, this.#pass)
			},
			body: JSON.stringify(body),
			signal
		})

		if(!response.ok) {
			console.warn('failed to update document', response.status, await response.text())
			throw new Error('couch error updating')
		}

		if(response.status === 201) {
			// created
		}
		else if(response.status === 202) {
			// accepted ... not stored!
			console.log('couch accepted - not stored')
		}

		/** @type {CouchCreateResponse} */
		const json = await response.json()

		const durationMs = performance.now() - startMs
		// console.log('updated response', json)

		if(!json.ok) {
			// error creating
			console.log('couch store not ok!')
		}

		// return this.lookup(id, options)


		return {
			id, // : this.idFromString(json.id)
			filepath: item.filepath,
			active: item.active,
			details: {
				name: item.details.name,
				lastModified: Temporal.Instant.from(item.details.lastModified),
				tags: new Set(item.details.tags)
			},
			meta: {
				salt: body.salt,
				revision: json.rev,
				// prevId: this.idFromString(prevItemId),
				// nextId: this.idFromString(nextItem?.id),
				duration: durationMs
			}
		}
	}
}
