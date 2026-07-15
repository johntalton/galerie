/** biome-ignore-all lint/complexity/noStaticOnlyClass: api */
/** biome-ignore-all lint/style/noExcessiveLinesPerFile: work horse */
import process from 'node:process'
import sharp from 'sharp'
//

import {
	CONTENT_TYPE_JSON,
	DIRECTIVE_REPRESENTATION_MINIMAL,
	ETag,
	MIME_TYPE_JPEG,
	MIME_TYPE_JSON,
	MIME_TYPE_JSON_MERGE_PATCH,
	MIME_TYPE_JSON_PATCH,
	MIME_TYPE_PNG,
	MIME_TYPE_PROTOBUF,
	MIME_TYPE_WEBP,
	MIME_TYPE_XML,
	MIME_TYPE_YAML,
	SEC_FETCH_DEST_IMAGE,
} from '@johntalton/http-util/headers'
import { ENCODER_MAP } from '@johntalton/http-util/response'

// import goog from 'google-protobuf'
// import YAML from 'js-yaml'

import { ifEtag, ifEtags, ifEtagsMatch } from '../util/if-etag.js'
import { ifLastModified } from '../util/if-last-modified.js'
import { matchSecFetchPolicy } from '../util/sec-fetch-policy.js'
import { internalStaticFile } from '../util/static.js'
import { JSONReadableStream } from '../util/json-stream.js'
import { ImageStoreCouch } from './store/store-couchdb.js'
import { generateEtag } from '../util/salt-etag.js'
import { JSONMergePatch } from '../util/json-merge-patch.js'
import { JSONPatch } from '../util/json-patch.js'
// import { ImageStoreFile } from './store/store-file.js'
// import { ImageStoreMem } from './store/store-mem.js'

//
// import { protoX } from '../../proto/message_pb.js'

/** @import { FormatEnum } from 'sharp' */
/** @import { ImageId, ImageRevision, StorageItem, StorageListing } from './store/store.js' */
/** @import { EtagItem, AppliedPreferencesInput } from '@johntalton/http-util/headers' */

/** @import { OnRouteHandler } from '../router.js' */

/**
 * @typedef {Object} ThumbnailCacheItem
 * @property {Promise<Uint8Array<ArrayBuffer>>} futureBuffer
 * @property {Promise<EtagItem>} futureEtag
 */

const DEFAULT_SUPPORTED_ENCODINGS = [ ...ENCODER_MAP.keys() ]

//
const ETAG_SALT_LIST = (process.env['ETAG_SALTS'] ?? '').split(',').map(s => s.trim())

//
const COUCH = {
	URL: process.env['COUCH_URL'] ?? 'http://localhost:5984',
	USER: process.env['COUCH_USER'] ?? '',
	PASS: process.env['COUCH_PASS'] ?? ''
}

const STORAGE = new ImageStoreCouch('./archive', new URL(COUCH.URL), COUCH.USER, COUCH.PASS)


/** @typedef {'small'|'medium'|'large'} ThumbnailSize */

/** @typedef {`${ImageId}-${ThumbnailSize}-${string}`} ThumbnailCacheKey */

/** @type {Map<ThumbnailCacheKey, ThumbnailCacheItem>} */
const THUMBNAIL_CACHE = new Map()


/**
 * @typedef {Object} PublicItemDetails
 * @property {string} name
 * @property {Array<string>} tags
 * @property {string} lastModified
 */

/**
 * @typedef {Object} PublicImageListingItem
 * @property {ImageId} id
 * @property {string} url
 * @property {ImageRevision} rev
 */

/**
 * @typedef {Object} PublicImageListing
 * @property {Array<PublicImageListingItem>} list
 */

/**
 * @typedef {Object} PublicImagePatch
 * @property {string|undefined} [name]
 * @property {'union'|'difference'|'set'} [tagsMode]
 * @property {Array<string>|undefined} [tags]
 * @property {string|undefined} [description]
 */

export const LISTING_QUERY_TYPES = [ MIME_TYPE_JSON ]

/**
 * @param {StorageItem} target
 * @param {any} patch
 * @param {string} patchMime
 * @returns {StorageItem}
 */
export function patchImageDetails(target, patch, patchMime) {
	if(patchMime === MIME_TYPE_JSON_MERGE_PATCH) {
		throw new Error('No Implementation')
		// const publicTarget = toPublicDetails(target)
		// const patchDetails = JSONMergePatch.patch(publicTarget, patch)
		// if(patchDetails === null) { throw new Error('patch resulted in null') }

		// patchDetails.lastModified = Temporal.Now.instant()

		// return {
		// 	...target,
		// 	details: fromPublicDetails(patchDetails)
		// }
	}
	else if(patchMime === MIME_TYPE_JSON_PATCH) {
		throw new Error('No Implementation')
		// const publicTarget = toPublicDetails(target)
		// const result = JSONPatch.patch(target, patch)

		// return {
		// 	...target,
		// 	details: fromPublicDetails(result)
		// }
	}
	else if(patchMime === MIME_TYPE_JSON) {
		const {
			name,
			tags,
			description
		} = patch

		if(description !== undefined) {
			target.details.description = description

			target.details.lastModified = Temporal.Now.instant()
		}

		if(tags !== undefined) {
			const newTags = new Set(tags)
			target.details.tags.union(newTags)

			target.details.lastModified = Temporal.Now.instant()
		}

		if(name !== undefined) {
			target.details.name = name

			target.details.lastModified = Temporal.Now.instant()
		}

		return target
	}

	throw new TypeError('unknown path mimetype')
}


/**
 * @param {StorageListing} list
 * @returns {Generator<PublicImageListingItem>}
 */
export function* toPublic(list)  {
	for (const item of list) {
		if(!item.active) { continue }
		yield {
			id: item.id,
			rev: item.meta?.revision,
			url: `api/image/${encodeURIComponent(item.id)}`
			// tags: item.details.tags
		}
	}
}

/**
 * @param {StorageItem} item
 * @returns {PublicItemDetails}
 */
export function toPublicDetails(item) {
	return {
		name: item.details.name,
		description: item.details.description,
		tags: Array.from(item.details.tags),
		lastModified: item.details.lastModified.toJSON()
	}
}

/**
 * @param {string|undefined} size
 * @returns {size is ThumbnailSize }
 */
export function isValidThumbnailSize(size) {
	if(size === 'small') { return true }
	if(size === 'medium') { return true }
	if(size === 'large') { return true }

	return false
}

/**
 * @param {StorageItem} item
 * @param {ThumbnailSize} size
 * @param {string} mimetype
 * @param {number} timeoutS
 * @returns {Promise<Uint8Array<ArrayBuffer>>}
 */
export async function makeThumbnail(item, size, mimetype, timeoutS) {
	/** @type {Map<ThumbnailSize, number>} */
	const SIZE_TO_VALUE = new Map([
		[ 'small', 100 ],
		[ 'medium', 200 ],
		[ 'large', 400 ],
	])

	const width = SIZE_TO_VALUE.get(size)
	if(width === undefined) { throw new Error('invalid size request') }

	/** @type {Map<string, { format: keyof Pick<FormatEnum,'gif'|'jpeg'|'png'|'webp'>, options: Object }>} */
	const MIME_TO_SHARP_FORMAT = new Map([
		[ MIME_TYPE_JPEG, { format: 'jpeg', options: {} }],
		[ MIME_TYPE_PNG, { format: 'png', options: {} }],
		[ MIME_TYPE_WEBP, { format: 'webp', options: {} }]
	])

	const negotiatedFormat = MIME_TO_SHARP_FORMAT.get(mimetype)
	if(negotiatedFormat === undefined) { throw new Error('negotiated sharp options invalid') }

	return sharp(item.filepath)
		.timeout({ seconds: timeoutS })
		.resize({ width })
		.toFormat(negotiatedFormat.format, negotiatedFormat?.options)
		.toBuffer()
}

export const DEFAULT_IMAGE_API_TIMEOUT_MS = Temporal.Duration.from({ seconds: 3 })

export class ImageAPI {
	/** @type {OnRouteHandler} */
	static async listing(state, _params) {
		//
		const wait = Temporal.Duration.from({
			seconds: state.preferences.wait ?? DEFAULT_IMAGE_API_TIMEOUT_MS.total('seconds')
		})
		const appliedPreferences = state.preferences.wait === undefined ? {} : { wait: wait.total('seconds')}
		const waitSignal = AbortSignal.timeout(wait.total('milliseconds'))

		//
		const signal = AbortSignal.any([
			state.shutdownSignal,
			waitSignal
		])

		//
		const storeListing = await STORAGE.listing({ signal })
		state.meta.performance.push({ name: 'storage', duration: storeListing.meta?.duration })

		//
		if(!matchSecFetchPolicy(state.secFetchMetadata, {
			method: state.method
		})) {
			//
			console.log('listing: REJECT - Resource Isolation Policy', state.secFetchMetadata)
			return {
				...state,
				type: 'forbidden',
				context: { appliedPreferences }
			}
		}

		//
		const acceptableTypes = [ MIME_TYPE_JSON ] // MIME_TYPE_XML, MIME_TYPE_YAML
		const negotiatedType = state.accept.select.type(acceptableTypes)
		if(negotiatedType === undefined) {
			return {
				...state,
				type: 'not-acceptable',
				acceptableTypes,
				context: { appliedPreferences }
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
				lastModified: storeListing.lastModified,
				context: { appliedPreferences }
			}
		}
		if(ifLM === 'precondition-failed') {
			return {
				...state,
				type: 'precondition-failed',
				lastModified: storeListing.lastModified,
				context: { appliedPreferences }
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
				supportedQueryTypes: LISTING_QUERY_TYPES,
				context: { appliedPreferences }
			}
			// return {
			// 	...state,
			// 	type: 'json',
			// 	obj,
			// 	encoding: negotiatedEncoding?.name,
			// 	lastModified: storeListing.lastModified,
			// 	cacheControl: { maxAge: 60 },
			// 	supportedQueryTypes: LISTING_QUERY_TYPES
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
			message: `negotiated type (${negotiatedType.mimetype}) not implemented`,
			context: { appliedPreferences }
		}

	}

	/** @type {OnRouteHandler} */
	static async query(state, _params) {
		/** @type {AppliedPreferencesInput} */
		const appliedPreferences = {}

		//
		const asyncResponse = state.preferences.asynchronous ?? false
		appliedPreferences.asynchronous = state.preferences.asynchronous

		//
		const wait = Temporal.Duration.from({
			seconds: state.preferences.wait ?? DEFAULT_IMAGE_API_TIMEOUT_MS.total('seconds')
		})
		appliedPreferences.wait = state.preferences.wait === undefined ? undefined : wait.total('seconds')
		const waitSignal = AbortSignal.timeout(wait.total('milliseconds'))

		//
		const signal = AbortSignal.any([
			state.shutdownSignal,
			waitSignal
		])

		//
		if(!matchSecFetchPolicy(state.secFetchMetadata, {
			method: state.method
		})) {
			//
			console.log('query: REJECT - Resource Isolation Policy')
			return {
				...state,
				type: 'forbidden',
				context: { appliedPreferences }
			}
		}


		//
		const acceptableTypes = [ MIME_TYPE_JSON ]
		const negotiatedType = state.accept.select.type(acceptableTypes)
		if(negotiatedType === undefined) {
			return {
				...state,
				type: 'not-acceptable',
				acceptableTypes,
				context: { appliedPreferences }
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
				supportedQueryTypes: LISTING_QUERY_TYPES,
				context: { appliedPreferences }
			}
		}

		const body = await state.body.json()

		state.meta.performance.push({ name: 'body', duration: state.body.duration })

		const tags = body.query?.split(' ') ?? []

		const storeListing = await STORAGE.listing({ signal })
		state.meta.performance.push({ name: 'storage', duration: storeListing.meta?.duration })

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
				supportedQueryTypes: LISTING_QUERY_TYPES,
				context: { appliedPreferences }
			}
		}

		return {
			...state,
			type: 'not-implemented',
			message: `negotiated type (${negotiatedType.mimetype}) not implemented`,
			context: { appliedPreferences }
		}
	}

	/** @type {OnRouteHandler} */
	static async details(state, params) {
		//
		const wait = Temporal.Duration.from({
			seconds: state.preferences.wait ?? DEFAULT_IMAGE_API_TIMEOUT_MS.total('seconds')
		})
		const appliedPreferences = state.preferences.wait === undefined ? {} : { wait: wait.total('seconds')}
		const waitSignal = AbortSignal.timeout(wait.total('milliseconds'))

		//
		const signal = AbortSignal.any([
			state.shutdownSignal,
			waitSignal
		])

		//
		if(!matchSecFetchPolicy(state.secFetchMetadata, {
			method: state.method
		})) {
			//
			console.log('details: REJECT - Resource Isolation Policy', state.secFetchMetadata)
			return {
				...state,
				type: 'forbidden',
				context: { appliedPreferences }
			}
		}

		//
		const acceptableTypes = [ MIME_TYPE_PROTOBUF, MIME_TYPE_JSON, MIME_TYPE_XML, MIME_TYPE_YAML ]
		const negotiatedType = state.accept.select.type(acceptableTypes)
		if(negotiatedType === undefined) {
			return {
				...state,
				type: 'not-acceptable',
				acceptableTypes,
				context: { appliedPreferences }
			}
		}

		//
		const negotiatedEncoding = state.accept.select.encoding(DEFAULT_SUPPORTED_ENCODINGS)

		//
		const id = decodeURIComponent(params.image)

		//
		if(!STORAGE.isImageId(id)) {
			return {
				...state,
				type: 'error',
				cause: 'Invalid id',
				context: { appliedPreferences }
			}
		}

		const item = await STORAGE.lookup(id, { signal })
		if(item === undefined) {
			return {
				...state,
				type: '404',
				message: 'Image not in Index',
				context: { appliedPreferences }
			}
		}

		state.meta.performance.push({ name: 'storage', duration: item.meta?.duration })

		if(!item.active) {
			return {
				...state,
				type: 'gone',
				context: { appliedPreferences }
			}
		}

		//
		const etags = [ item.meta?.salt, ...ETAG_SALT_LIST ]
			.map(salt => generateEtag(salt, item.meta?.revision))
			.filter(etag => etag !== undefined)

		const [ etag ] = etags

		//
		const { action: ifET } = ifEtags(state.conditions, etags)
		if(ifET === 'not-modified') {
			return {
				...state,
				type: 'not-modified',
				lastModified: item.details.lastModified,
				etag: etag,
				context: { appliedPreferences }
			}
		}
		if(ifET === 'precondition-failed') {
			return {
				...state,
				type: 'precondition-failed',
				lastModified: item.details.lastModified,
				etag: etag,
				context: { appliedPreferences }
			}
		}

		//
		const ifLM = ifLastModified(state.conditions, item.details.lastModified)
		// if(ifLM === 'not-modified') {
		// todo this can break things if the etag exists and is being used
		// 	return {
		// 		...state,
		// 		type: 'not-modified',
		// 		lastModified: item.details.lastModified,
		// 		etag: etag,
		// 		context: { appliedPreferences }
		// 	}
		// }
		if(ifLM === 'precondition-failed') {
			return {
				...state,
				type: 'precondition-failed',
				lastModified: item.details.lastModified,
				etag: etag,
				context: { appliedPreferences }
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
				etag: etag,
				cacheControl: { maxAge: 65 },
				encoding: negotiatedEncoding?.name,
				context: { appliedPreferences }
			}
		}

		//
		const obj = toPublicDetails(item)

		if(negotiatedType.mimetype === MIME_TYPE_JSON) {
			return {
				...state,
				type: 'json',
				obj,
				encoding: negotiatedEncoding?.name,
				lastModified: item.details.lastModified,
				etag: etag,
				cacheControl: { maxAge: 66 },
				context: {
					appliedPreferences,
					links: [
						{ url: item.meta?.prevId, relation: 'prev' },
						{ url: item.meta?.nextId, relation: 'next' },
					]
				}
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
			message: `negotiated type (${negotiatedType.mimetype}) not implemented`,
			context: { appliedPreferences }
		}
	}

	/** @type {OnRouteHandler} */
	static async updateDetails(state, params) {
		/** @type {AppliedPreferencesInput} */
		const appliedPreferences = {}

		//
		const wait = Temporal.Duration.from({
			seconds: state.preferences.wait ?? DEFAULT_IMAGE_API_TIMEOUT_MS.total('seconds')
		})
		appliedPreferences.wait = state.preferences.wait === undefined ? undefined : wait.total('seconds')
		const waitSignal = AbortSignal.timeout(wait.total('milliseconds'))

		//
		const signal = AbortSignal.any([
			state.shutdownSignal,
			waitSignal
		])

		//
		const representation = state.preferences.representation ?? DIRECTIVE_REPRESENTATION_MINIMAL
		appliedPreferences.representation = state.preferences.representation

		//
		if(!matchSecFetchPolicy(state.secFetchMetadata, {
			method: state.method
		})) {
			//
			console.log('updateDetails: REJECT - Resource Isolation Policy', state.secFetchMetadata)
			return {
				...state,
				type: 'forbidden',
				context: { appliedPreferences }
			}
		}

		//
		const acceptableTypes = [ MIME_TYPE_JSON, MIME_TYPE_YAML ]
		const negotiatedType = state.accept.select.type(acceptableTypes)
		if(negotiatedType === undefined) {
			return {
				...state,
				type: 'not-acceptable',
				acceptableTypes,
				context: { appliedPreferences }
			}
		}

		//
		const negotiatedEncoding = state.accept.select.encoding(DEFAULT_SUPPORTED_ENCODINGS)

		//
		const supportedPatchTypes = [ MIME_TYPE_JSON, MIME_TYPE_JSON_MERGE_PATCH, MIME_TYPE_JSON_PATCH ]
		if(state.body.contentType?.mimetype === undefined || !supportedPatchTypes.includes(state.body.contentType?.mimetype)) {
			return {
				...state,
				type: 'unsupported-media',
				supportedTypes: [ MIME_TYPE_JSON ],
				method: state.method,
				context: { appliedPreferences }
			}
		}

		//
		const futurePatchBody = state.body.json()

		//
		const id = decodeURIComponent(params.image)

		if(!STORAGE.isImageId(id)) {
			return {
				...state,
				type: 'error',
				cause: 'Invalid id',
				context: { appliedPreferences }
			}
		}

		const item = await STORAGE.lookup(id, { signal })
		if(item === undefined) {
			return {
				...state,
				type: '404',
				message: 'Image not in Index',
				context: { appliedPreferences }
			}
		}

		state.meta.performance.push({ name: 'storage', duration: item.meta?.duration })

		//
		if(!item.active) {
			return {
				...state,
				type: 'gone',
				context: { appliedPreferences }
			}
		}

		//
		const etags = [ item.meta?.salt, ...ETAG_SALT_LIST ]
			.map(salt => generateEtag(salt, item.meta?.revision))
			.filter(etag => etag !== undefined)

		//
		const currentEtag = etags.at(0)

		//
		if(!ifEtagsMatch(state.conditions, etags)) {
			return {
				...state,
				type: 'precondition-failed',
				lastModified: item.details.lastModified,
				etag: currentEtag,
				context: { appliedPreferences }
			}
		}

		//
		//
		//
		const patchBody = await futurePatchBody

		state.meta.performance.push({ name: 'body', duration: state.body.duration })

		const updatedItem = patchImageDetails(item, patchBody, state.body.contentType?.mimetype)

		//
		const storedItem = await STORAGE.store(id, updatedItem, { signal })
		if(storedItem === undefined) {
			// todo, something better here
			throw new Error('storage error')
		}

		state.meta.performance.push({ name: 'storage:store', duration: storedItem.meta?.duration })

		//
		const salt = [ item.meta?.salt, ...ETAG_SALT_LIST ].filter(salt => salt !== undefined).at(0)
		const etag = generateEtag(salt, storedItem.meta?.revision)

		//
		if(representation === DIRECTIVE_REPRESENTATION_MINIMAL) {
			//
			return {
				...state,
				type: 'no-content',
				lastModified: storedItem.details.lastModified,
				etag,
				context: { appliedPreferences }
			}
		}

		//
		const obj = toPublicDetails(storedItem)

		//
		if(negotiatedType.mimetype === MIME_TYPE_JSON) {
			return {
				...state,
				type: 'json',
				obj,
				encoding: negotiatedEncoding?.name,
				lastModified: storedItem.details.lastModified,
				etag,
				context: { appliedPreferences }
			}
		}

		return {
			...state,
			type: 'not-implemented',
			message: `negotiated type (${negotiatedType.mimetype}) not implemented`,
			context: { appliedPreferences }
		}
	}

	/** @type {OnRouteHandler} */
	static async image(state, params) {
		//
		const wait = Temporal.Duration.from({
			seconds: state.preferences.wait ?? DEFAULT_IMAGE_API_TIMEOUT_MS.total('seconds')
		})
		const appliedPreferences = state.preferences.wait === undefined ? {} : { wait: wait.total('seconds')}
		const waitSignal = AbortSignal.timeout(wait.total('milliseconds'))

		//
		const signal = AbortSignal.any([
			state.shutdownSignal,
			waitSignal
		])

		//
		if(!matchSecFetchPolicy(state.secFetchMetadata, {
			method: state.method,
			supportedDestination: [ SEC_FETCH_DEST_IMAGE ],
			allowCORSBypass: true
		})) {
			//
			console.log('image: REJECT - Resource Isolation Policy', state.secFetchMetadata)
			return {
				...state,
				type: 'forbidden',
				context: { appliedPreferences }
			}
		}

		const id = decodeURIComponent(params.image)

		if(!STORAGE.isImageId(id)) {
			return {
				...state,
				type: 'error',
				cause: 'Invalid Id',
				context: { appliedPreferences }
			}
		}

		const item = await STORAGE.lookup(id, { signal })
		if(item === undefined) {
			return {
				...state,
				type: '404',
				message: 'Image not in Index',
				context: { appliedPreferences }
			}
		}

		state.meta.performance.push({ name: 'storage', duration: item.meta?.duration })

		if(!item.active) {
			return {
				...state,
				type: 'gone',
				context: { appliedPreferences }
			}
		}

		return internalStaticFile(state, item.filepath, {
			cacheControl: { maxAge: 68 },
			type: 'bytes',
			context: {
				appliedPreferences
			// 	policy: {
			// 		CORP: 'cross-origin'
			// 	}
			}
		})
	}

	/** @type {OnRouteHandler} */
	static async imageThumbnail(state, params) {
		//
		const wait = Temporal.Duration.from({
			seconds: state.preferences.wait ?? DEFAULT_IMAGE_API_TIMEOUT_MS.total('seconds')
		})
		const appliedPreferences = state.preferences.wait === undefined ? {} : { wait: wait.total('seconds')}
		const waitSignal = AbortSignal.timeout(wait.total('milliseconds'))

		//
		const signal = AbortSignal.any([
			state.shutdownSignal,
			waitSignal
		])

		//
		if(!matchSecFetchPolicy(state.secFetchMetadata, {
			method: state.method,
			supportedDestination: [ SEC_FETCH_DEST_IMAGE ]
		})) {
			//
			console.log('imageThumbnail: REJECT - Resource Isolation Policy', state.secFetchMetadata)
			return {
				...state,
				type: 'forbidden',
				context: { appliedPreferences }
			}
		}

		//
		const acceptableTypes = [ MIME_TYPE_JPEG, MIME_TYPE_PNG, MIME_TYPE_WEBP ]
		const negotiatedType = state.accept.select.type(acceptableTypes)
		if(negotiatedType === undefined) {
			return {
				...state,
				type: 'not-acceptable',
				acceptableTypes,
				context: { appliedPreferences }
			}
		}

		const id = decodeURIComponent(params.image)
		const size = decodeURIComponent(params.size)

		//
		if(!isValidThumbnailSize(size)) {
			return {
				...state,
				type: 'bad-request',
				message: 'Invalid Size',
				context: { appliedPreferences }
			}
		}

		if(!STORAGE.isImageId(id)) {
			return {
				...state,
				type: 'error',
				cause: 'Invalid Id',
				context: { appliedPreferences }
			}
		}

		const item = await STORAGE.lookup(id, { signal })
		if(item === undefined) {
			return {
				...state,
				type: '404',
				message: 'Image not in Index',
				context: { appliedPreferences }
			}
		}

		state.meta.performance.push({ name: 'storage', duration: item.meta?.duration })

		if(!item.active) {
			return {
				...state,
				type: 'gone',
				context: { appliedPreferences }
			}
		}

		/** @type {ThumbnailCacheKey} */
		const cacheKey = `${id}-${size}-${negotiatedType.mimetype}`

		if(!THUMBNAIL_CACHE.has(cacheKey)) {
			//
			const thumbnailTimeoutS = wait.total('seconds') // todo this is a maximum, as we have expended some time already to get here
			const futureBuffer = makeThumbnail(item, size, negotiatedType.mimetype, thumbnailTimeoutS)
			const futureEtag = futureBuffer.then(async buffer => {
				const hash = await crypto.subtle.digest('SHA-1', buffer)
				return ETag.strong(new Uint8Array(hash).toBase64())
			})

			THUMBNAIL_CACHE.set(cacheKey, {
				futureBuffer,
				futureEtag
			})
		}

		//
		const cacheItem = THUMBNAIL_CACHE.get(cacheKey)
		if(cacheItem === undefined) { throw new Error('undefined item after has check') }
		const { futureEtag, futureBuffer } = cacheItem

		const etag = await futureEtag

		//
		const ifET = ifEtag(state.conditions, etag.etag)
		if(ifET === 'not-modified') {
			return {
				...state,
				type: 'not-modified',
				etag,
				context: { appliedPreferences }
			}
		}
		if(ifET === 'precondition-failed') {
			return {
				...state,
				type: 'precondition-failed',
				etag,
				context: { appliedPreferences }
			}
		}

		return {
			...state,
			type: 'bytes',
			contentType: negotiatedType.mimetype,
			obj: await futureBuffer,
			etag,
			context: { appliedPreferences }
		}
	}

	/** @type {OnRouteHandler} */
	static async deactivateImage(state, params) {
		/** @type {AppliedPreferencesInput} */
		const appliedPreferences = {}

		//
		const wait = Temporal.Duration.from({
			seconds: state.preferences.wait ?? DEFAULT_IMAGE_API_TIMEOUT_MS.total('seconds')
		})
		appliedPreferences.wait = state.preferences.wait === undefined ? undefined : wait.total('seconds')
		const waitSignal = AbortSignal.timeout(wait.total('milliseconds'))

		//
		const signal = AbortSignal.any([
			state.shutdownSignal,
			waitSignal
		])

		//
		const representation = state.preferences.representation ?? DIRECTIVE_REPRESENTATION_MINIMAL
		appliedPreferences.representation = state.preferences.representation

		//
		if(!matchSecFetchPolicy(state.secFetchMetadata, {
			method: state.method
		})) {
			//
			console.log('deactivateImage: REJECT - Resource Isolation Policy', state.secFetchMetadata)
			return {
				...state,
				type: 'forbidden',
				context: { appliedPreferences }
			}
		}

		//
		const acceptableTypes = [ MIME_TYPE_JSON, MIME_TYPE_YAML ]
		const negotiatedType = state.accept.select.type(acceptableTypes)
		if(negotiatedType === undefined) {
			return {
				...state,
				type: 'not-acceptable',
				acceptableTypes,
				context: { appliedPreferences }
			}
		}

		//
		const negotiatedEncoding = state.accept.select.encoding(DEFAULT_SUPPORTED_ENCODINGS)

		//
		const id = decodeURIComponent(params.image)

		if(!STORAGE.isImageId(id)) {
			return {
				...state,
				type: 'error',
				cause: 'Invalid Id',
				context: { appliedPreferences }
			}
		}

		const item = await STORAGE.lookup(id, { signal })
		if(item === undefined) {
			return {
				...state,
				type: '404',
				message: 'Image not in Index',
				context: { appliedPreferences }
			}
		}

		state.meta.performance.push({ name: 'storage', duration: item.meta?.duration })

		//
		if(!item.active) {
			return {
				...state,
				type: 'gone',
				context: { appliedPreferences }
			}
		}

		//
		const etags = [ item.meta?.salt, ...ETAG_SALT_LIST ]
			.map(salt => generateEtag(salt, item.meta?.revision))
			.filter(etag => etag !== undefined)

		//
		const currentEtag = etags.at(0)

		//
		if(!ifEtagsMatch(state.conditions, etags)) {
			return {
				...state,
				type: 'precondition-failed',
				lastModified: item.details.lastModified,
				etag: currentEtag,
				context: { appliedPreferences }
			}
		}

		//
		//
		//
		const storedItem = await STORAGE.store(id, item, { signal })

		state.meta.performance.push({ name: 'storage:store', duration: storedItem.meta?.duration })

		//
		const salt = [ item.meta?.salt, ...ETAG_SALT_LIST ].filter(salt => salt !== undefined).at(0)
		const etag = generateEtag(salt, storedItem.meta?.revision)

		//
		if(representation === DIRECTIVE_REPRESENTATION_MINIMAL) {
			return {
				...state,
				type: 'no-content',
				lastModified: item.details.lastModified,
				etag,
				context: { appliedPreferences }
			}
		}

		/** @type {PublicItemDetails}  */
		const obj = {
			name: storedItem.details.name,
			tags: Array.from(storedItem.details.tags),
			lastModified: storedItem.details.lastModified.toJSON(),
		}

		//
		if(negotiatedType.mimetype === MIME_TYPE_JSON) {
			return {
				...state,
				type: 'json',
				obj,
				encoding: negotiatedEncoding?.name,
				lastModified: storedItem.details.lastModified,
				etag,
				context: { appliedPreferences }
			}
		}

		return {
			...state,
			type: 'not-implemented',
			message: `negotiated type (${negotiatedType.mimetype}) not implemented`,
			context: { appliedPreferences }
		}
	}

	/** @type {OnRouteHandler} */
	static async events(state, _params) {
		//
		if(!matchSecFetchPolicy(state.secFetchMetadata, {
			method: state.method
		})) {
			//
			console.log('event: REJECT - Resource Isolation Policy', state.secFetchMetadata)
			return {
				...state,
				type: 'forbidden'
			}
		}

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
