/** biome-ignore-all lint/complexity/noStaticOnlyClass: api */
/** biome-ignore-all lint/style/noExcessiveLinesPerFile: work horse */
import fs from 'node:fs/promises'
import path from 'node:path'

import sharp from 'sharp'
//

import {
	CONTENT_TYPE_JSON,
	MIME_TYPE_JPEG,
	MIME_TYPE_JSON,
	MIME_TYPE_PNG,
	MIME_TYPE_PROTOBUF,
	MIME_TYPE_WEBP,
	MIME_TYPE_XML,
	MIME_TYPE_YAML,
} from '@johntalton/http-util/headers'
import { ENCODER_MAP } from '@johntalton/http-util/response'

// import goog from 'google-protobuf'
// import YAML from 'js-yaml'

import { ifLastModified } from '../util/if-last-modified.js'
import { staticFile } from '../util/static.js'
import { JSONReadableStream } from './json-stream.js'

//
// import { protoX } from '../../proto/message_pb.js'

const DEFAULT_SUPPORTED_ENCODINGS = [ ...ENCODER_MAP.keys() ]

/** @import { RouteRequest, RouteAction } from '@johntalton/http-core' */

/** @typedef {string & { __brand: 'imageId' }} ImageId */

/**
 * @typedef {Object} PublicItemDetails
 * @property {string} name
 * @property {Array<string>} tags
 * @property {Temporal.Instant} lastModified
 */

/**
 * @typedef {Object} PublicImageListingItem
 * @property {ImageId} id
 * @property {string} url
 */

/**
 * @typedef {Object} PublicImageListing
 * @property {Array<PublicImageListingItem>} list
 */

/**
 * @typedef {Object} StorageItemDetails
 * @property {string} name
 * @property {Set<string>} tags
 * @property {Temporal.Instant} lastModified
 */

/**
 * @typedef {Object} StorageItem
 * @property {ImageId} id
 * @property {string} filepath
 * @property {StorageItemDetails} details
 * @property {boolean} active
 */
/**
 * @typedef {Object} Storage
 * @property {Map<ImageId, StorageItem>} listing
 * @property {Temporal.Instant|undefined} lastModified
 */

/**
 * @typedef {Generator<StorageItem>|IteratorObject<StorageItem>} StorageListing
 */

/**
 * @typedef {Object} StorageListingItem
 * @property {Temporal.Instant|undefined} lastModified
 * @property {StorageListing} listing
 */

/** @type {Storage} */
const memStore = {
	listing: new Map(),
	lastModified: undefined
}

export class ImageStore {
	static #internalChannel = new BroadcastChannel('image:events')

	/** @type {Promise<void>|undefined} */
	static #ready = undefined

	/** @type {Map<string, Promise<ArrayBufferView>>} */
	static thumbnailCache = new Map()

	/**
	 * @param {Object} data
	 */
	static postMessage(data) {
		ImageStore.#internalChannel.postMessage({ data: [ JSON.stringify(data) ] })
	}

	/**
	 * @param {string|undefined} id
	 * @returns {id is ImageId}
	 */
	static isImageId(id) {
		if(id === undefined) { return false }
		return true
	}

	/**
	 * @param {string|undefined} str
	 * @returns {ImageId|undefined}
	 */
	static idFromString(str) {
		if(!ImageStore.isImageId(str)) { return undefined }
		return str
	}

	/**
	 *
	 */
	static get ready() {
		if(ImageStore.#ready === undefined) {
			const { promise, resolve, reject } = Promise.withResolvers()
			ImageStore.buildIndex()
				.then(resolve)
				.catch(reject)

			ImageStore.#ready = promise
		}

		return ImageStore.#ready
	}

	/**
	 *
	 */
	static async buildIndex() {
		const archive = './archive'
		using dirIter = await fs.opendir(archive, {})

		let index = 0

		console.log('ImageStore: building index')
		for await (const { name } of dirIter) {
			// console.log('ImageStore: indexing', name)
			if(name.startsWith('.')) { continue }

			index += 1
			// if(index > 20) { break }
			const id = `${index}`
			if(id === undefined) { continue }
			if(!ImageStore.isImageId(id)) { continue }

			if(memStore.listing.has(id)) {
				//
			}
			else {
				const now = Temporal.Now.instant()

				memStore.listing.set(id, {
					id,
					filepath: path.join(archive, name),
					active: true,
					details: {
						name: `Unnamed (${name})`,
						tags: (index % 2 === 0) ? new Set([ 'red', 'blue', 'green' ]) : new Set([ 'yellow', 'orange' ]),
						lastModified: now
					}
				})

				memStore.lastModified = now
			}
		}

		ImageStore.postMessage({ type: 'image:store:rebuild' })
	}

	/**
	 * @returns {StorageListing}
	 */
	static *#listing(full = false) {
		for (const [ _, value ] of memStore.listing) {
			if(!(full || value.active)) { continue }
			yield value
		}
	}

	/**
	 * @returns {Promise<StorageListingItem>}
	 */
	static async listing(full = false) {
		await ImageStore.ready

		return {
			lastModified: memStore.lastModified,
			listing: ImageStore.#listing(full)
		}
	}

	/**
	 * @param {ImageId} id
	 */
	static async lookup(id) {
		await ImageStore.ready

		const item = memStore.listing.get(id)
		if(item === undefined) { return undefined }
		return item
	}

	/**
	 * @param {ImageId} id
	 * @param {StorageItem} item
	 */
	static async store(id, item) {
		await ImageStore.ready

		memStore.lastModified = Temporal.Now.instant()
		memStore.listing.set(id, item)

		ImageStore.postMessage({ type: 'image:store:update', id })
	}

	/**
	 * @param {ImageId} id
	 */
	static async deactivate(id) {
		await ImageStore.ready

		const item = memStore.listing.get(id)
		if(item === undefined) { return }
		if(!item.active) { return }

		memStore.lastModified = Temporal.Now.instant()
		memStore.listing.set(id, {
			...item,
			active: false,
			// todo details.lastModified
		})

		ImageStore.postMessage({ type: 'image:store:delete', id })
	}
}

export const LISTING_QUERY_TYPES = [ MIME_TYPE_JSON ]

/**
 * @param {StorageListing} list
 * @returns {Generator<PublicImageListingItem>}
 */
export function* toPublic(list)  {
	for (const item of list) {
		if(!item.active) { continue }
		yield {
			id: item.id,
			url: `api/image/${encodeURIComponent(item.id)}`,
			// tags: item.details.tags
		}
	}
}

/**
 * @param {StorageItem} item
 * @param {'small'|'medium'|'large'} size
 * @param {string} mimetype
 */
export async function makeThumbnail(item, size, mimetype) {
	const SIZE_TO_VALUE = new Map([
		[ 'small', 100 ],
		[ 'medium', 200 ],
		[ 'large', 400 ],
	])

	const width = SIZE_TO_VALUE.get(size)
	if(width === undefined) { throw new Error('invalid size request') }

	/** @type {Map<string, { format: keyof sharp.FormatEnum, options: Object }>} */
	const MIME_TO_SHARP_FORMAT = new Map([
		[ MIME_TYPE_JPEG, { format: 'jpeg', options: {} }],
		[ MIME_TYPE_PNG, { format: 'png', options: {} }],
		[ MIME_TYPE_WEBP, { format: 'webp', options: {} }]
	])

	const negotiatedFormat = MIME_TO_SHARP_FORMAT.get(mimetype)
	if(negotiatedFormat === undefined) { throw new Error('negotiated sharp options invalid') }

	return sharp(item.filepath)
		.resize({ width })
		.toFormat(negotiatedFormat.format, negotiatedFormat?.options)
		.toBuffer()
}

export class ImageAPI {
	/**
	 * @param {RouteRequest} state
	 * @param {Record<string, string>} _params
	 * @returns {Promise<RouteAction>}
	 */
	static async listing(state, _params) {
		const storeListing = await ImageStore.listing()

		//
		const acceptableTypes = [ MIME_TYPE_JSON, MIME_TYPE_XML, MIME_TYPE_YAML ]
		const negotiatedType = state.accept.select.type(acceptableTypes)
		if(negotiatedType === undefined) {
			return {
				...state,
				type: 'not-acceptable',
				acceptableTypes
			}
		}

		//
		const negotiatedEncoding = state.accept.select.encoding(DEFAULT_SUPPORTED_ENCODINGS)

		//
		// /** @type {Array<RouteMethod>} */
		// const allowedMethods = [ 'GET', 'HEAD' ] // 'OPTIONS', 'DELETE'
		// if(!allowedMethods.includes(state.method)) {
		// 	return {
		// 		...state,
		// 		type: 'not-allowed',
		// 		methods: allowedMethods
		// 	}
		// }


		//
		const ifLM = ifLastModified(state.conditions, storeListing.lastModified)
		if(ifLM === 'not-modified') {
			return {
				...state,
				type: 'not-modified',
				lastModified: storeListing.lastModified
			}
		}
		if(ifLM === 'precondition-failed') {
			return {
				...state,
				type: 'precondition-failed',
				lastModified: storeListing.lastModified
			}
		}

		//
		// if(state.method === 'HEAD') {}

		//
		const obj = JSONReadableStream.from({
				lastModified: storeListing.lastModified
			},
			toPublic(storeListing.listing))

		// const list = await Array.fromAsync(toPublic(storeListing.listing))
		// /** @type {PublicImageListing} */
		// const obj = {
		// 	list
		// }

		//
		if(negotiatedType.mimetype === MIME_TYPE_JSON) {
			return {
				...state,
				type: 'encoded',
				contentType: CONTENT_TYPE_JSON,
				obj,
				encoding: negotiatedEncoding?.name,
				lastModified: storeListing.lastModified,
				cacheControl: { maxAge: 61 },
				supportedQueryTypes: LISTING_QUERY_TYPES
			}
			// return {
			// 	...state,
			// 	type: 'json',
			// 	obj,
			// 	encoding: negotiatedEncoding?.name,
			// 	lastModified: storeListing.lastModified,
			// 	cacheControl: { maxAge: 60 },
			//	supportedQueryTypes: LISTING_QUERY_TYPES
			// }
		}
		// if(negotiatedType?.mimetype === MIME_TYPE_YAML) {
		// 	const yaml = YAML.dump(obj)

		// 	return {
		// 		...state,
		// 		type: 'encoded',
		// 		contentType: CONTENT_TYPE_YAML,
		// 		obj: yaml,
		// 		lastModified: storeListing.lastModified,
		// 		cacheControl: { maxAge: 64 },
		// 		encoding: negotiatedEncoding?.name,
		// 		supportedQueryTypes: LISTING_QUERY_TYPES
		// 	}
		// }

		return {
			...state,
			type: 'not-implemented',
			message: `negotiated type (${negotiatedType.mimetype}) not implemented`
		}

	}

	/**
	 * @param {RouteRequest} state
	 * @param {Record<string, string>} _params
	 * @returns {Promise<RouteAction>}
	 */
	static async query(state, _params) {
		//
		const acceptableTypes = [ MIME_TYPE_JSON ]
		const negotiatedType = state.accept.select.type(acceptableTypes)
		if(negotiatedType === undefined) {
			return {
				...state,
				type: 'not-acceptable',
				acceptableTypes
			}
		}

		//
		const negotiatedEncoding = state.accept.select.encoding(DEFAULT_SUPPORTED_ENCODINGS)

		//
		if(state.body.contentType?.mimetype !== MIME_TYPE_JSON) {
			return {
				...state,
				type: 'unsupported-media',
				method: state.method,
				supportedTypes: [],
				supportedQueryTypes: LISTING_QUERY_TYPES
			}
		}

		const body = await state.body.json()
		const tags = body.query?.split(' ') ?? []

		const storeListing = await ImageStore.listing()
		const listing = storeListing.listing.filter(item => {
			if(!item.active) { return false }
			if(item.details.tags.intersection(new Set(tags)).size > 0) { return true }

			return false
		})

		if(negotiatedType.mimetype === MIME_TYPE_JSON) {
			const obj = {
				lastModified: Temporal.Now.instant(),
				list: [ ...toPublic(listing) ]
			}


			return {
				...state,
				type: 'json',
				obj,
				encoding: negotiatedEncoding?.name,
				supportedQueryTypes: LISTING_QUERY_TYPES
			}
		}

		return {
			...state,
			type: 'not-implemented',
			message: `negotiated type (${negotiatedType.mimetype}) not implemented`
		}
	}

	/**
	 * @param {RouteRequest} state
	 * @param {Record<string, string>} params
	 * @returns {Promise<RouteAction>}
	 */
	static async details(state, params) {
		const id = decodeURIComponent(params.image)

		//
		if(!ImageStore.isImageId(id)) {
			return {
				...state,
				type: 'error',
				cause: 'Invalid id'
			}
		}

		const item = await ImageStore.lookup(id)
		if(item === undefined) {
			return {
				...state,
				type: '404',
				message: 'Image not in Index'
			}
		}

		if(!item.active) {
			return {
				...state,
				type: 'gone'
			}
		}

		//
		const acceptableTypes = [ MIME_TYPE_PROTOBUF, MIME_TYPE_JSON, MIME_TYPE_XML, MIME_TYPE_YAML ]
		const negotiatedType = state.accept.select.type(acceptableTypes)
		if(negotiatedType === undefined) {
			return {
				...state,
				type: 'not-acceptable',
				acceptableTypes
			}
		}

		//
		const negotiatedEncoding = state.accept.select.encoding(DEFAULT_SUPPORTED_ENCODINGS)

		//
		const ifLM = ifLastModified(state.conditions, item.details.lastModified)
		if(ifLM === 'not-modified') {
			return {
				...state,
				type: 'not-modified',
				lastModified: item.details.lastModified
			}
		}
		if(ifLM === 'precondition-failed') {
			return {
				...state,
				type: 'precondition-failed',
				lastModified: item.details.lastModified
			}
		}

		//
		if(state.method === 'HEAD') {
			return {
				...state,
				type: 'encoded',
				contentType: CONTENT_TYPE_JSON,
				obj: undefined,
				lastModified: item.details.lastModified,
				cacheControl: { maxAge: 65 },
				encoding: negotiatedEncoding?.name
			}
		}

		//
		/** @type {PublicItemDetails}  */
		const obj = {
			name: item.details.name,
			tags: Array.from(item.details.tags),
			lastModified: item.details.lastModified
		}

		if(negotiatedType.mimetype === MIME_TYPE_JSON) {
			return {
				...state,
				type: 'json',
				obj,
				encoding: negotiatedEncoding?.name,
				lastModified: obj.lastModified,
				cacheControl: { maxAge: 66 },
			}
		}
		// if(negotiatedType.mimetype === MIME_TYPE_YAML) {
		// 	/**
		// 	 * @param {string} key
		// 	 * @param {any} value
		// 	 */
		// 	function temporalReplacer(key, value) {
		// 		if(key !== 'lastModified') { return value }
		// 		return Conditional.encodeFixDate(value)
		// 	}
		// 	const yaml = YAML.dump(obj, { replacer: temporalReplacer })

		// 	return {
		// 		...state,
		// 		type: 'encoded',
		// 		contentType: CONTENT_TYPE_YAML,
		// 		obj: yaml,
		// 		lastModified: obj.lastModified,
		// 		cacheControl: { maxAge: 67 },
		// 		encoding: negotiatedEncoding?.name
		// 	}
		// }
		// if(negotiatedType.mimetype === MIME_TYPE_PROTOBUF) {
		// 	const protoDetails = new protoX.ImageDetails()
		// 	protoDetails.setName(item.id)
		// 	protoDetails.setTagsList(Array.from(item.details.tags))
		// 	// protoDetails.setLastModified(item.details.lastModified)
		// 	const obj = protoDetails.serializeBinary()

		// 	return {
		// 		...state,
		// 		type: 'bytes',
		// 		contentType: CONTENT_TYPE_PROTOBUF,
		// 		obj
		// 	}
		// }

		return {
			...state,
			type: 'not-implemented',
			message: `negotiated type (${negotiatedType.mimetype}) not implemented`
		}
	}

	/**
	 * @param {RouteRequest} state
	 * @param {Record<string, string>} params
	 * @returns {Promise<RouteAction>}
	 */
	static async updateDetails(state, params) {
		const id = decodeURIComponent(params.image)

		if(!ImageStore.isImageId(id)) {
			return {
				...state,
				type: 'error',
				cause: 'Invalid id'
			}
		}

		const item = await ImageStore.lookup(id)
		if(item === undefined) {
			return {
				...state,
				type: '404',
				message: 'Image not in Index'
			}
		}

		if(!item.active) {
			return {
				...state,
				type: 'gone'
			}
		}

		//
		const acceptableTypes = [ MIME_TYPE_JSON, MIME_TYPE_YAML ]
		const negotiatedType = state.accept.select.type(acceptableTypes)
		if(negotiatedType === undefined) {
			return {
				...state,
				type: 'not-acceptable',
				acceptableTypes
			}
		}

		//
		const negotiatedEncoding = state.accept.select.encoding(DEFAULT_SUPPORTED_ENCODINGS)

		//
		if(state.body.contentType?.mimetype !== MIME_TYPE_JSON) {
			return {
				...state,
				type: 'unsupported-media',
				supportedTypes: [ MIME_TYPE_JSON ],
				method: state.method,
			}
		}

		//
		const patchBody = await state.body.json()
		const { name, tags } = patchBody

		if(tags !== undefined) {
			const newTags = new Set(tags)
			item.details.tags.union(newTags)

			item.details.lastModified = Temporal.Now.instant()
		}

		if(name !== undefined) {
			item.details.name = name

			item.details.lastModified = Temporal.Now.instant()
		}


		//
		await ImageStore.store(id, item)

		/** @type {PublicItemDetails}  */
		const obj = {
			name: item.details.name,
			tags: Array.from(item.details.tags),
			lastModified: item.details.lastModified
		}

		//
		if(negotiatedType.mimetype === MIME_TYPE_JSON) {
			return {
				...state,
				type: 'json',
				obj,
				encoding: negotiatedEncoding?.name,
				lastModified: item.details.lastModified
			}
		}

		return {
			...state,
			type: 'not-implemented',
			message: `negotiated type (${negotiatedType.mimetype}) not implemented`
		}
	}

	/**
	 * @param {RouteRequest} state
	 * @param {Record<string, string>} params
	 * @returns {Promise<RouteAction>}
	 */
	static async image(state, params) {
		const id = decodeURIComponent(params.image)

		if(!ImageStore.isImageId(id)) {
			return {
				...state,
				type: 'error',
				cause: 'Invalid Id'
			}
		}

		const item = await ImageStore.lookup(id)
		if(item === undefined) {
			return {
				...state,
				type: '404',
				message: 'Image not in Index'
			}
		}

		if(!item.active) {
			return {
				...state,
				type: 'gone'
			}
		}

		return staticFile(state, item.filepath, { maxAge: 68 })
	}

	/**
	 * @param {RouteRequest} state
	 * @param {Record<string, string>} params
	 * @returns {Promise<RouteAction>}
	 */
	static async imageThumbnail(state, params) {
		const id = decodeURIComponent(params.image)
		const size = decodeURIComponent(params.size)

		if(!ImageStore.isImageId(id)) {
			return {
				...state,
				type: 'error',
				cause: 'Invalid Id'
			}
		}

		const item = await ImageStore.lookup(id)
		if(item === undefined) {
			return {
				...state,
				type: '404',
				message: 'Image not in Index'
			}
		}

		if(!item.active) {
			return {
				...state,
				type: 'gone'
			}
		}

		//
		const acceptableTypes = [ MIME_TYPE_JPEG, MIME_TYPE_PNG, MIME_TYPE_WEBP ]
		const negotiatedType = state.accept.select.type(acceptableTypes)
		if(negotiatedType === undefined) {
			return {
				...state,
				type: 'not-acceptable',
				acceptableTypes
			}
		}

		const cacheKey = `${id}-${size}-${negotiatedType.mimetype}`

		const existingFutureBuffer = ImageStore.thumbnailCache.get(cacheKey)
		if(existingFutureBuffer !== undefined) {
			console.log('from cache', cacheKey)
			return {
				...state,
				type: 'bytes',
				contentType: negotiatedType.mimetype,
				obj: await existingFutureBuffer
			}
		}

		//
		const futureBuffer = makeThumbnail(item, size, negotiatedType.mimetype)
		ImageStore.thumbnailCache.set(cacheKey, futureBuffer)

		return {
			...state,
			type: 'bytes',
			contentType: negotiatedType.mimetype,
			obj: await futureBuffer
		}
	}

	/**
	 * @param {RouteRequest} state
	 * @param {Record<string, string>} params
	 * @returns {Promise<RouteAction>}
	 */
	static async deactivateImage(state, params) {
		const id = decodeURIComponent(params.image)

		if(!ImageStore.isImageId(id)) {
			return {
				...state,
				type: 'error',
				cause: 'Invalid Id'
			}
		}

		const item = await ImageStore.lookup(id)
		if(item === undefined) {
			return {
				...state,
				type: '404',
				message: 'Image not in Index'
			}
		}

		//
		if(item.active) {
			await ImageStore.deactivate(id)
		}

		return {
			...state,
			type: 'no-content'
		}

	}

	/**
	 * @param {RouteRequest} state
	 * @param {Record<string, string>} _params
	 * @returns {Promise<RouteAction>}
	 */
	static async events(state, _params) {
		const channel = new BroadcastChannel('image:events')
		const { port1: port, port2 } = new MessageChannel()
		const controller = new AbortController()
		const signal = AbortSignal.any([ controller.signal, state.shutdownSignal ])

		// proxy to port
		channel.addEventListener('message', event => {
			port2.postMessage(event.data)
		}, { signal })

		channel.addEventListener('messageerror', event => {
			console.warn('storage message error', event)
		}, { signal })

		state.stream.once('close', () => {
			controller.abort('stream closed for sse')
			port.close()
		})

		//
		port2.postMessage({ data: [ 'Galerie/1 🖼️' ] })

		return {
			...state,
			type: 'sse',
			active: true,
			bom: true,
			port
		}
	}
}
