import { createReadStream } from 'node:fs'
import fs from 'node:fs/promises'
import path from 'node:path'
import { Readable } from 'node:stream'

import { ContentType, MIME_TYPE_OCTET_STREAM, Range } from '@johntalton/http-util/headers'
import { ENCODER_MAP, isNonEmptyArray, RANGE_UNITS_BYTES } from '@johntalton/http-util/response'

import { CONTENT_TYPE_MAP } from './content-type-map.js'
import { ifLastModified } from './if-last-modified.js'
import { matchSecFetchPolicy } from './sec-fetch-policy.js'

/** @import { RouteRequest, RouteAction, RouteMethod } from '@johntalton/http-core' */
/** @import { CacheControlOptions, DispositionInput } from '@johntalton/http-util/headers' */
/** @import { SendContext } from '@johntalton/http-util/response' */

/** @import { SecFetchPolicy} from './sec-fetch-policy.js' */
/** @import { OnRouteHandler } from '../router.js' */

/**
 * @typedef {Object} StaticFileOptions
 * @property {DispositionInput} [contentDisposition]
 * @property {CacheControlOptions} [cacheControl]
 * @property {SecFetchPolicy|undefined} [resourceIsolationPolicy]
 * @property {string} [contentTypeOverride]
 * @property {'bytes'|'encoded'} [type]
 * @property {SendContext} [context]
 */

const DEFAULT_SUPPORTED_ENCODINGS = [ ...ENCODER_MAP.keys() ]

/**
 * @param {string} filepath
 * @param {StaticFileOptions} options
 */
export function internalStaticFileBuilder(filepath, options) {
	/** @type {OnRouteHandler} */
	return async state => internalStaticFile(state, filepath, options)
}

/**
 * @param {RouteRequest} state
 * @param {string} filepath
 * @param {StaticFileOptions} options
 * @returns {Promise<RouteAction>}
 */
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: base implementation
export  async function internalStaticFile(state, filepath, options) {
	const {
		contentDisposition,
		cacheControl,
		resourceIsolationPolicy,
		contentTypeOverride,
		context,
		type
	} = options

	//
	if(resourceIsolationPolicy !== undefined) {
		if(!matchSecFetchPolicy(state.secFetchMetadata, {
			method: state.method,
			...resourceIsolationPolicy
		})) {
			//
			console.log('staticFile: REJECT - Resource Isolation Policy', state.url.href, state.secFetchMetadata)
			return {
				...state,
				type: 'forbidden',
				context
			}
		}
	}

	// content type lookup
	const parsedPath = path.parse(filepath)
	const contentType = (contentTypeOverride === undefined) ? (CONTENT_TYPE_MAP.get(parsedPath.ext) ?? MIME_TYPE_OCTET_STREAM) : contentTypeOverride
	const contentTypeItem = ContentType.parse(contentType)

	//
	const acceptableTypes = (contentTypeItem === undefined) ? [] : [ contentTypeItem.mimetype ]
	const negotiatedType = state.accept.select.type(acceptableTypes)
	if(negotiatedType === undefined) {
		return {
			...state,
			type: 'not-acceptable',
			acceptableTypes,
			context
		}
	}

	//
	const negotiatedEncoding = state.accept.select.encoding(DEFAULT_SUPPORTED_ENCODINGS)


	//
	/** @type {Array<RouteMethod>} */
	const allowedMethods = [ 'GET', 'HEAD' ] // 'OPTIONS', 'DELETE'
	if(!allowedMethods.includes(state.method)) {
		return {
			...state,
			type: 'not-allowed',
			methods: allowedMethods,
			context
		}
	}

	// check access
	try {
		const mode = fs.constants.F_OK | fs.constants.R_OK
		await fs.access(filepath, mode)
	}
	catch(err) {
		if(Error.isError(err)) {
			console.log('Static No Access: ', err.message)
		}

		return {
			...state,
			type: '404',
			message: 'not found',
			context
		}
	}

	//
	const stat = await fs.stat(filepath, {
		throwIfNoEntry: false
	})

	if(stat === undefined) {
		// passed access above but failed here
		return {
			...state,
			type: 'error',
			cause: 'fs.stat error',
			context
		}
	}

	// check modified
	// const lastModified = stat.ctime
	const lastModified = stat.ctimeInstant

	const ifLM = ifLastModified(state.conditions, lastModified)
	if(ifLM === 'not-modified') {
		return {
			...state,
			type: 'not-modified',
			lastModified,
			context
		}
	}
	if(ifLM === 'precondition-failed') {
		return {
			...state,
			type: 'precondition-failed',
			lastModified,
			context
		}
	}

	//
	if(state.method === 'HEAD') {
		return {
			...state,
			type: 'bytes',
			obj: undefined,
			contentType,
			contentDisposition,
			contentLength: stat.size,
			etag: undefined,
			acceptRanges: RANGE_UNITS_BYTES,
			cacheControl,
			context
		}
	}

	// check range request
	const parsedRange = Range.parse(state.headers.range)
	const ranges = Range.normalize(parsedRange, stat.size)
	if(ranges !== undefined && ranges.ranges.length > 0) {
		// range request

		if(ranges.exceeds || ranges.overlap) {
			return {
				...state,
				type: 'not-satisfiable',
				contentLength: stat.size,
				context
			}
		}

		const objs = ranges.ranges.map(range => {
			const partialStream = Readable.toWeb(createReadStream(filepath, {
				start: range.start,
				end: range.end,
				signal: state.shutdownSignal
			}))
			return {
				obj: partialStream,
				range: { range, units: RANGE_UNITS_BYTES, size: stat.size }
			}
		})

		if(!isNonEmptyArray(objs)) {
			//
			return {
				...state,
				type: 'error',
				cause: 'partial bytes is empty',
				context
			}
		}

		return {
			...state,
			type: 'partial-bytes',
			objs,
			contentType,
			contentLength: stat.size,
			etag: undefined,
			cacheControl,
			context
		}
	}

	// file stream
	const obj = Readable.toWeb(createReadStream(filepath, { signal: state.shutdownSignal }))

	if(type === 'bytes') {
		return {
			...state,
			type: 'bytes',
			obj,
			contentType,
			contentDisposition,
			lastModified,
			cacheControl,
			acceptRanges: RANGE_UNITS_BYTES,
			context
		}
	}

	if(type === undefined || type === 'encoded') {
		return {
			...state,
			type: 'encoded',
			obj,
			contentType,
			contentDisposition,
			encoding: negotiatedEncoding?.name,
			lastModified,
			cacheControl,
			context
		}
	}

	throw new Error('unknown type parameter')
}
