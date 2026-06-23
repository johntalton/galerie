
/** @import { RouteRequest, RouteAction  } from '@johntalton/http-core' */

/**
 * @param {URL|string} newPath
 */
export function redirectBuilder(newPath) {
	/**
	 * @param {RouteRequest} state
	 * @param {Record<string, string>} _params
	 * @returns {Promise<RouteAction>}
	 */
	return async (state, _params) => ({
			...state,
			type: 'permanent-redirect',
			location: newPath
		})
}
