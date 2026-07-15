
import findMyWay from 'find-my-way'

/** @import { Router, RouteRequest, RouteAction } from '@johntalton/http-core' */

/** @typedef {(state: RouteRequest, param:Record<string, string>) => Promise<RouteAction>} OnRouteHandler */

const routes = findMyWay({
	// ignoreTrailingSlash: true,
	// caseSensitive: false,
	// ignoreDuplicateSlashes: true
})

/** @type {Router} */
export async function router(state) {
	if(state.type !== 'request') { return state }

	// console.log('Request Verb', state.method)
	// if(state.method === 'OPTIONS') {
	// 	console.log('access control request', state.accessControlRequest)
	// }

	const routeStart = performance.now()

	// @ts-expect-error
	const route = routes.find(`${state.method}`, state.url.pathname)

	if(route === undefined || route === null) {
		// state.meta.performance.push({ name: '', duration: 0 })
		return {
			...state,
			type: '404',
			message: `Got Lost: ${state.url.pathname}`
		}
	}

	const { handler, params, store: _ } = route

	try {
		state.meta.performance.push({ name: 'route', duration: performance.now() - routeStart })

		const handlerStart = performance.now()

		// @ts-expect-error
		const result = await Promise.try(handler, state, params)
		state.meta.performance.push({ name: 'handler', duration: performance.now() - handlerStart })
		return {
			...state,
			...result
		}
	}
	catch(err) {
		// state.meta.performance.push({ name: '', duration: 0 })
		if(err instanceof Error) {
			return {
				...state,
				type: 'error',
				cause: `Handler Error: ${err.message}`,
				error: err
			}
		}

		console.log('Handler Catch Error (not Error)', err)
		return {
			...state,
			type: 'error',
			cause: 'Unknown Error'
		}
	}
}

export const on = (...args) => routes.on(...args)
