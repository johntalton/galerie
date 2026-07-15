
/** @import { OnRouteHandler } from '../router.js' */

/**
 * @typedef {Object} PickRouteItem
 * @property {string} types
 * @property {OnRouteHandler} route
 */

/**
 * @param {Array<PickRouteItem>} choices
 */
export function pickRoute(choices) {

	const acceptableTypes = choices.map(choice => choice.types)

	/** @type {OnRouteHandler} */
	return async (state, params) => {

		const negotiatedType = state.accept.select.type(acceptableTypes)
		if(negotiatedType === undefined) {
			return {
				...state,
				type: 'not-acceptable',
				acceptableTypes
			}
		}

		console.log('Pick: ', negotiatedType)
		const handler = choices.find(choice => choice.types === negotiatedType.mimetype)
		if(handler === undefined) {
			return {
				...state,
				type: 'error',
				cause: 'No Impl'
			}
		}

		return handler.route(state, params)
	}
}