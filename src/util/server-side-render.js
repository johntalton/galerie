import { createReadStream } from 'node:fs'
import fs from 'node:fs/promises'
import path from 'node:path'
import { Readable } from 'node:stream'
import { TextDecoderStream } from 'node:stream/web'

import { SSRStream } from './ssr-stream.js'


/** @import { CacheControlOptions } from '@johntalton/http-util/headers' */
/** @import { SendContext } from '@johntalton/http-util/response' */
/** @import { SecFetchPolicy} from './sec-fetch-policy.js' */
/** @import { OnRouteHandler } from '../router.js' */

/**
 * @typedef {Object} SSROptions
 * @property {CacheControlOptions} [cacheControl]
 * @property {SecFetchPolicy|undefined} [resourceIsolationPolicy]
* @property {SendContext} [context]
 */

/**
 * @param {string} template
 * @param {SSROptions} [options]
 */
export function buildSSR(template, options) {



	/** @type {OnRouteHandler} */
	return async (state) =>{

		const controller = new AbortController()
		const { signal } = controller

		// file stream
		const templateStream = Readable.toWeb(createReadStream(template, { signal: state.shutdownSignal }))
		const transform = SSRStream.from()
		const obj = templateStream
			.pipeThrough(new TextDecoderStream())
			.pipeThrough(transform, { signal })

		return {
			...state,
			type: 'encoded',
			obj,
			// contentType,
			// encoding: negotiatedEncoding?.name,
			// lastModified,
			// cacheControl,
			// context
		}
	}
}
