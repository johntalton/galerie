/** biome-ignore-all lint/complexity/noStaticOnlyClass: static */
import path from 'node:path'

import { SEC_FETCH_DEST_SCRIPT } from '@johntalton/http-util'
import { internalStaticFile } from './static.js'

/** @import { SecFetchPolicy } from './sec-fetch-policy.js' */
/** @import { OnRouteHandler } from '../router.js' */
export class ThirdParty {
	/** @type {OnRouteHandler} */
	static async load(state, params) {
		const alias = params.module
		const rest = params['*']

		const modulaMap = new Map([
			[ 'yaml', './node_modules/yaml/browser/']
		])

		const root = modulaMap.get(alias)
		if(root === undefined || root === null) {
			return {
				...state,
				type: '404',
				message: '3rd-party module not found'
			}
		}

		/** @type {SecFetchPolicy} */
		const resourceIsolationPolicy = {
			supportedDestination: [ SEC_FETCH_DEST_SCRIPT ]
		}

		const filepath = path.join(root, rest)
		return internalStaticFile(state, filepath, { cacheControl: { maxAge: 69 }, resourceIsolationPolicy })
	}
}
