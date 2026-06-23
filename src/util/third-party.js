/** biome-ignore-all lint/complexity/noStaticOnlyClass: static */
import path from 'node:path'

import { staticFile } from './static.js'

/** @import { RouteRequest, RouteAction, RouteMethod } from '@johntalton/http-core' */
export class ThirdParty {
	/**
	 * @param {RouteRequest} state
	 * @param {Record<string, string>} params
	 * @returns {Promise<RouteAction>}
	 */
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

		const filepath = path.join(root, rest)
		return staticFile(state, filepath, { maxAge: 69 })
	}
}
