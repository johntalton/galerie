/** @import { RoutePreflight } from '@johntalton/http-core' */
/** @import { OnRouteHandler } from '../router.js' */

/**
 * @typedef {Partial<Pick<RoutePreflight, 'methods'|'supportedHeaders'|'supportedTypes'|'supportedQueryTypes'>>} PreflightOptions
 */

export class Preflight {
	/**
	 * @param {PreflightOptions} [options]
	 */
	static build(options) {


		/** @type {OnRouteHandler} */
		return async (state, _param) => {
			console.log('accessControlRequest', state.accessControlRequest)

			return {
				...state,
				type: 'preflight',
				methods: options?.methods ?? [],
				supportedHeaders: options?.supportedHeaders ?? [],
				supportedTypes: options?.supportedTypes ?? [],
				supportedQueryTypes: options?.supportedQueryTypes ?? [],
				context: {
				}
			}
		}
	}
}
