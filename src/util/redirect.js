
/** @import { RouteType } from '@johntalton/http-core' */
/** @import { OnRouteHandler } from '../router.js' */

/** @typedef {Extract<RouteType, 'moved-permanently'|'see-other'|'permanent-redirect'|'temporary-redirect'>} RedirectType */

/** @type {Array<RedirectType>} */
export const KNOWN_REDIRECT_TYPES = [
	'moved-permanently',
	'see-other',
	'permanent-redirect',
	'temporary-redirect',
]

/**
 * @param {URL|string} newPath
 * @param {RedirectType} type
 * @returns {OnRouteHandler}
 */
export function redirectBuilder(newPath, type = 'permanent-redirect') {
	if(!KNOWN_REDIRECT_TYPES.includes(type)) { throw new Error('unknown redirect type') }

	/** @type {OnRouteHandler} */
	return async (state, _params) => ({
			...state,
			type,
			location: newPath
		})
}
