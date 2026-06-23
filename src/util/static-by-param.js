import path from 'node:path'

import { staticFile } from './static.js'

/** @import { RouteRequest, RouteAction } from '@johntalton/http-core' */
/** @import { CacheControlOptions } from '@johntalton/http-util' */

/**
 * @param {string} root
 * @param {CacheControlOptions} cacheControl
 */
export function staticByParamBuilder(root, cacheControl) {
	/**
	 * @param {RouteRequest} state
	 * @param {Record<string, string>} params
	 * @returns {Promise<RouteAction>}
	 */
	return (state, params) => {
		const filepath = path.join(root, params['filename'])
		return staticFile(state, filepath, cacheControl)
	}
}