
export const SHERPA_PATH_SEPARATOR = '/'
export const SHERPA_PARAMETER_PREFIX = ':'

/**
 * @template T
 * @param {Map<string, any>} current
 * @param {Array<string>} pathParts
 * @param {T} handler
 */
export function buildMap(current, pathParts, handler) {
	const [ front, ...rest ] = pathParts

	if(current.has(front)) {
		const route = current.get(front)
		return buildMap(route, rest, handler)
	}
	else if(rest.length !== 0) {
		const route = new Map()
		current.set(front, route)
		return buildMap(route, rest, handler)
	}

	current.set(front, handler)
}

/**
 * @template T
 * @param {Map<string, any>} current
 * @param {Array<string>} pathParts
 * @param {Map<string, string>} parameters
 * @returns {{ handler: T, parameters: Map<string, string> }|undefined}
 */
export function lookupMap(current, pathParts, parameters) {
	// console.log('lookupMap', pathParts, parameters)
	const [ front, ...rest ] = pathParts
	if(current.has(front)) {
		const route = current.get(front)
		if(route instanceof Map) { return lookupMap(route, rest, parameters) }
		return { handler: route, parameters }
	}

	const param = current.keys().find(k => k.startsWith(SHERPA_PARAMETER_PREFIX))
	if(param !== undefined) {
		parameters.set(param.slice(1), front)
		const route = current.get(param)
		if(route instanceof Map) { return lookupMap(route, rest, parameters) }
		return { handler: route, parameters }
	}

	return undefined
}


/**
 * @template T
 */
export class Sherpa {
  #routes = new Map()
	get routes() { return this.#routes }

	/**
	 * @param {string} method
	 * @param {string} path
	 * @param {T} handler
	 */
  on(method, path, handler) {
		const [ _, ...rest ] = [ ...path.split(SHERPA_PATH_SEPARATOR), method ]
		buildMap(this.#routes, rest, handler)
  }

	/**
	 * @param {string} method
	 * @param {string} path
	 * @returns {{ handler: T, parameters: Map<string, string> }|undefined}
	 */
	lookup(method, path) {
		const [ _, ...rest ] = [ ...path.split(SHERPA_PATH_SEPARATOR), method ]
		return lookupMap(this.#routes, rest, new Map())
	}
}

// /**
//  * @param {Map<any, any>} m
//  * @param {number} level
//  */
// function dumpMap(m, level = 0) {
// 	const tab = '  '

// 	for(const [ key, value ] of m.entries()) {
// 		if(value instanceof Map) {
// 			console.log(tab.repeat(level), key)
// 			dumpMap(value, level + 1)
// 		}
// 		else { console.log(tab.repeat(level), key, value) }
// 	}
// }


// const s = new Sherpa()

// s.on('POST', '/reporting', function postReporting() {})

// s.on('OPTIONS', '/app/api/image/list', function a()  {})
// s.on('QUERY',   '/app/api/image/list', function b()  {})
// s.on('HEAD',    '/app/api/image/list', function c()  {})
// s.on('GET',     '/app/api/image/list', function d()  {})
// s.on('OPTIONS', '/app/api/image/:image', function e()  {})
// s.on('GET',     '/app/api/image/:image/thumbnail/:size', function f()  {})
// s.on('OPTIONS', '/app/api/image/:image/details', function g()  {})
// s.on('GET',     '/app/api/image/:image/details', function h()  {})
// s.on('HEAD',    '/app/api/image/:image/details', function i()  {})
// s.on('PATCH',   '/app/api/image/:image/details', function j()  {})
// s.on('GET',     '/app/api/image/events', function k()  {})


// dumpMap(s.routes)
// console.log(s.lookup('GET', '/app/api/image/42/thumbnail/large'))

