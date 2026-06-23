import { createReadStream } from 'node:fs'
import fs from 'node:fs/promises'
import path from 'node:path'
import { Readable } from 'node:stream'

import { ContentType, MIME_TYPE_OCTET_STREAM, Range } from '@johntalton/http-util/headers'
import { isNonEmptyArray, RANGE_UNITS_BYTES } from '@johntalton/http-util/response'

import { CONTENT_TYPE_MAP } from './content-type-map.js'
import { ifLastModified } from './if-last-modified.js'

/** @import { Router, RouteRequest, RouteAction, RouteMethod } from '@johntalton/http-core' */
/** @import { CacheControlOptions } from '@johntalton/http-util/headers' */

/**
 * @param {string} filepath
 * @param {CacheControlOptions} cacheControl
 */
export function staticFileBuilder(filepath, cacheControl) {
	/** @type {Router} */
	return async state => staticFile(state, filepath, cacheControl)
}

/**
 * @param {RouteRequest|RouteAction} state
 * @param {string} filepath
 * @param {CacheControlOptions} cacheControl
 * @returns {Promise<RouteAction>}
 */

// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: base implementation
export  async function staticFile(state, filepath, cacheControl) {
	if(state.type !== 'request') { return state }

	// content type lookup
	const parsedPath = path.parse(filepath)
	const contentType = CONTENT_TYPE_MAP.get(parsedPath.ext) ?? MIME_TYPE_OCTET_STREAM
	const mimeTypeItem = ContentType.parse(contentType)

	//
	const acceptableTypes = (mimeTypeItem === undefined) ? [] : [ mimeTypeItem.mimetype ]
	const negotiatedType = state.accept.select.type(acceptableTypes)
	if(negotiatedType === undefined) {
		return {
			...state,
			type: 'not-acceptable',
			acceptableTypes
		}
	}

	//
	/** @type {Array<RouteMethod>} */
	const allowedMethods = [ 'GET', 'HEAD' ] // 'OPTIONS', 'DELETE'
	if(!allowedMethods.includes(state.method)) {
		return {
			...state,
			type: 'not-allowed',
			methods: allowedMethods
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
			message: 'not found'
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
			cause: 'fs.stat error'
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
			lastModified
		}
	}
	if(ifLM === 'precondition-failed') {
		return {
			...state,
			type: 'precondition-failed',
			lastModified
		}
	}

	//
	if(state.method === 'HEAD') {
		return {
			...state,
			type: 'bytes',
			obj: undefined,
			contentType,
			contentLength: stat.size,
			etag: undefined,
			acceptRanges: RANGE_UNITS_BYTES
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
				contentLength: stat.size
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
				cause: 'partial bytes is empty'
			}
		}

		return {
			...state,
			type: 'partial-bytes',
			objs,
			contentType,
			contentLength: stat.size,
			etag: undefined
		}
	}

	// file stream
	const obj = Readable.toWeb(createReadStream(filepath, { signal: state.shutdownSignal }))

	return {
		...state,
		type: 'bytes',
		obj,
		contentType,
		lastModified,
		cacheControl,
		acceptRanges: RANGE_UNITS_BYTES
	}
}
