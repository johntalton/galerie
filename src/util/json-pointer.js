

/**
 * @typedef {Object} PathPointer
 * @property {Array<string>} path
 * @property {string} leaf
 * @property {false} isRoot
 */

/**
 * @typedef {Object} RootPointer
 * @property {[]} path
 * @property {undefined} leaf
 * @property {true} isRoot
 */

/** @typedef {PathPointer|RootPointer} Pointer */

export const RESERVED_KEYS = [ '__proto__', 'constructor', 'prototype' ]

export class JSONPointer {

	/**
	 * @param {string|undefined} str
	 * @returns {Pointer|undefined}
	 */
	static parse(str) {
		if(str === undefined) { return undefined }

		const [ root, ...rest ] = str.split('/')
		if(root !== '') { throw new TypeError('invalid root') }

		const parts = rest.map(r => r.replaceAll('~1', '/').replaceAll('~0', '~'))

		if(parts.some(p => RESERVED_KEYS.includes(p))) {
			throw new Error('path included reserved key')
		}

		const path = parts.slice(0, -1)
		const leaf = parts.at(-1)

		if(path.length === 0 && leaf === undefined) {
			return { path: [], leaf, isRoot: true }
		}

		if(leaf === undefined) { throw new Error('undefined leaf') }

		return { path, leaf, isRoot: false }
	}
}

// console.log(JSONPointer.parse(undefined))
// console.log(JSONPointer.parse(''))
// console.log(JSONPointer.parse('/'))
// console.log(JSONPointer.parse('/foo/0'))
// console.log(JSONPointer.parse('/foo/bar/-'))
// console.log(JSONPointer.parse('/foo/~1~0 ~0~1')) // 'foo', '/~ ~/'