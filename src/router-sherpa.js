import { Sherpa } from './util/sherpa.js'

/** @import { Router, RouteRequest, RouteAction } from '@johntalton/http-core' */

/** @typedef {(state: RouteRequest, param:Record<string, string>) => Promise<RouteAction>} OnRouteHandler */

/** @type {Sherpa<OnRouteHandler>} */
const SHERPA = new Sherpa()

/** @type {Router} */
export async function router(state) {
	if(state.type !== 'request') { return state }

	const routeStart = performance.now()

	const route = SHERPA.lookup(state.method, state.url.pathname)
	if(route === undefined) {
		return {
			...state,
			type: '404',
			message: `Got Lost: ${state.url.pathname}`
		}
	}

	state.meta.performance.push({ name: 'route', duration: performance.now() - routeStart })

	const handlerStart = performance.now()

	try {
		const { handler, parameters } = route
		const result = await Promise.try(handler, state, Object.fromEntries(parameters.entries()))

		state.meta.performance.push({ name: 'handler', duration: performance.now() - handlerStart })
		return {
			...state,
			...result
		}
	}
	catch(err) {
		if(!Error.isError(err)) {
			console.log('handler error (not Error)', err)
			return {
				...state,
				type: 'error',
				cause: 'Unknown Error'
			}
		}

		return {
			...state,
			type: 'error',
			cause: `Handler Error: ${err.message}`,
			error: err
		}
	}
}

// /**
//  * @param {string} method
//  * @param {string} path
//  * @param {OnRouteHandler} handler
//  */
// export const on = (method, path, handler) => SHERPA.on(method, path, handler)

export const on = SHERPA.on.bind(SHERPA)