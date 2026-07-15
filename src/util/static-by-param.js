import path from 'node:path'

import { internalStaticFile } from './static.js'

/** @import { CacheControlOptions } from '@johntalton/http-util' */
/** @import { SecFetchPolicy } from './sec-fetch-policy.js' */
/** @import { OnRouteHandler } from '../router.js' */

/**
 * @param {string} root
 * @param {CacheControlOptions} cacheControl
 * @param {SecFetchPolicy} resourceIsolationPolicy
 */
export function staticByParamBuilder(root, cacheControl, resourceIsolationPolicy) {
	/** @type {OnRouteHandler} */
	return (state, params) => {
		const filepath = path.join(root, params['filename'])
		return internalStaticFile(state, filepath, { cacheControl, resourceIsolationPolicy })
	}
}