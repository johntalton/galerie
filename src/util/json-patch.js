import { JSONPointer } from './json-pointer.js'

/** @import { Pointer } from './json-pointer.js' */

/** @typedef {string} PatchPath */
/** @typedef {any} PatchValue */
/** @typedef {'add'|'remove'|'replace'|'move'|'copy'|'test'} PatchOperationType */

/**
 * @typedef {Object} PatchOperationAdd
 * @property {'add'} op
 * @property {PatchPath} path
 * @property {PatchValue} value
 */

/**
 * @typedef {Object} PatchOperationRemove
 * @property {'remove'} op
 * @property {PatchPath} path
 */

/**
 * @typedef {Object} PatchOperationReplace
 * @property {'replace'} op
 * @property {PatchPath} path
 * @property {PatchValue} value
 */

/**
 * @typedef {Object} PatchOperationMove
 * @property {'move'} op
 * @property {PatchPath} path
 * @property {PatchPath} from
 */

/**
 * @typedef {Object} PatchOperationCopy
 * @property {'copy'} op
 * @property {PatchPath} path
 * @property {PatchPath} from
 */

/**
 * @typedef {Object} PatchOperationTest
 * @property {'test'} op
 * @property {PatchPath} path
 * @property {PatchValue} value
 */

/** @typedef {PatchOperationAdd|PatchOperationRemove|PatchOperationReplace|PatchOperationMove|PatchOperationCopy|PatchOperationTest } PatchOperation */
/** @typedef {Array<PatchOperation>} PatchDefinition */

export const OP_ADD = 'add'
export const OP_REMOVE = 'remove'
export const OP_REPLACE = 'replace'
export const OP_MOVE = 'move'
export const OP_COPY = 'copy'
export const OP_TEST = 'test'

export const KNOWN_OPS = [
	OP_ADD,
	OP_REMOVE,
	OP_REPLACE,
	OP_MOVE,
	OP_COPY,
	OP_TEST
]

export const END_OF_ARRAY = '-'

/**
 * @param {PatchOperation} operation
 * @returns {operation is PatchOperationAdd}
 */
export function operationIsAdd(operation) {
	if(operation.op !== OP_ADD) { return false }
	if(operation.path === undefined) { return false }
	if(operation.value === undefined) { return false }
	return true
}

/**
 * @param {PatchOperation} operation
 * @returns {operation is PatchOperationRemove}
 */
export function operationIsRemove(operation) {
	if(operation.op !== OP_REMOVE) { return false }
	if(operation.path === undefined) { return false }
	return true
}

/**
 * @param {PatchOperation} operation
 * @returns {operation is PatchOperationReplace}
 */
export function operationIsReplace(operation) {
	if(operation.op !== OP_REPLACE) { return false }
	if(operation.path === undefined) { return false }
	if(operation.value === undefined) { return false }
	return true
}

/**
 * @param {PatchOperation} operation
 * @returns {operation is PatchOperationMove}
 */
export function operationIsMove(operation) {
	if(operation.op !== OP_MOVE) { return false }
	if(operation.path === undefined) { return false }
	if(operation.from === undefined) { return false }
	return true
}

/**
 * @param {PatchOperation} operation
 * @returns {operation is PatchOperationCopy}
 */
export function operationIsCopy(operation) {
	if(operation.op !== OP_COPY) { return false }
	if(operation.path === undefined) { return false }
	if(operation.from === undefined) { return false }
	return true
}

/**
 * @param {PatchOperation} operation
 * @returns {operation is PatchOperationTest}
 */
export function operationIsTest(operation) {
	if(operation.op !== OP_TEST) { return false }
	if(operation.path === undefined) { return false }
	if(operation.value === undefined) { return false }
	return true
}

/**
 * @param {Record<string, any>} target
 * @param {Pointer} pointer
 * @returns {Record<string, any>|undefined}
 */
export function lookupParent(target, pointer) {
	return pointer.path.reduce((acc,next) => {
		if(Array.isArray(acc)) {
			const index = validIndex(acc, next)
			return acc[index]
		}
		return acc[next]
	}, target)
}

/**
 * @param {Array<unknown>} ary
 * @param {string} value
 * @param {boolean} [allowPlusOne = false]
 * @return {number}
 */
export function validIndex(ary, value, allowPlusOne = false) {
	const index = Number.parseInt(value, 10)
	if(Number.isNaN(index)) { throw new Error('invalid array index') }
	if(index < 0) { throw new Error('negative index not allowed') }
	if(index > ary.length) { throw new Error('index out of range') }
	if(!allowPlusOne && index === ary.length) { throw new Error('index out of range') }
	return index
}

export class JSONPatch {
	/**
	 * @param {Record<string, any>|undefined} target
	 * @param {PatchOperationAdd} operation
	 */
	static #add(target, operation) {
		const { path, value } = operation

		const pointer = JSONPointer.parse(path)
		if(pointer === undefined) { throw new Error('undefined pointer') }
		if(pointer.isRoot) { return value }

		if(target === undefined) { throw new Error('undefined object') }

		const parent = lookupParent(target, pointer)
		if(parent === undefined) { throw new Error('invalid path') }

		//
		//
		if(Array.isArray(parent)) {
			if(pointer.leaf === END_OF_ARRAY) {
				parent.push(value)
			}
			else {
				const index = validIndex(parent, pointer.leaf, true)
				if(index === parent.length) { parent.push(value) }
				else { parent.splice(index, 0, value) }
			}
		}
		else {
			parent[pointer.leaf] = value
		}

		return target
	}

	/**
	 * @param {Record<string, any>|undefined} target
	 * @param {PatchOperationRemove} operation
	 */
	static #remove(target, operation) {
		const { path } = operation

		const pointer = JSONPointer.parse(path)
		if(pointer === undefined) { throw new Error('undefined pointer') }
		if(pointer.isRoot) { return undefined }

		if(target === undefined) { throw new Error('undefined object') }

		const parent = lookupParent(target, pointer)
		if(parent === undefined) { throw new Error('invalid path') }

		//
		//
		if(Array.isArray(parent)) {
			if(pointer.leaf === END_OF_ARRAY) { throw new Error('invalid array item to remove (-)') }
			const index = validIndex(parent, pointer.leaf)
			parent.splice(index, 1)
		}
		else {
			delete parent[pointer.leaf]
		}

		return target
	}

	/**
	 * @param {Record<string, any>|undefined} target
	 * @param {PatchOperationReplace} operation
	 */
	static #replace(target, operation) {
		const { path, value } = operation

		const pointer = JSONPointer.parse(path)
		if(pointer === undefined) { throw new Error('undefined pointer') }
		if(pointer.isRoot) { return value }

		if(target === undefined) { throw new Error('undefined object') }

		const parent = lookupParent(target, pointer)
		if(parent === undefined) { throw new Error('invalid path') }

		//
		//
		if(Array.isArray(parent)) {
			if(pointer.leaf === END_OF_ARRAY) { throw new Error('invalid array item to replace (-)') }
			const index = validIndex(parent, pointer.leaf)
			parent.splice(index, 1, value)
		}
		else {
			if(parent[pointer.leaf] === undefined) { throw new Error('replace item does not exist') }
			parent[pointer.leaf] = value
		}

		return target
	}

	/**
	 * @param {Record<string, any>|undefined} target
	 * @param {PatchOperationMove} operation
	 */
	static #move(target, operation) {
		const { path, from } = operation

		const toPointer = JSONPointer.parse(path)
		if(toPointer === undefined) { throw new Error('undefined To pointer') }

		const fromPointer = JSONPointer.parse(from)
		if(fromPointer === undefined) { throw new Error('undefined From pointer') }

		if(fromPointer.isRoot) {
			if(!toPointer.isRoot) { throw new Error('unable to move from root to non root') }
			return target
		}

		if(target === undefined) { throw new Error('undefined object') }

		// todo To pointer can not be subpath of From

		const fromParent = lookupParent(target, fromPointer)
		if(fromParent === undefined) { throw new Error('invalid path') }

		if(Array.isArray(fromParent)) {
			if(fromPointer.leaf === END_OF_ARRAY) { throw new Error('can not move from end of array (-)') }
			const index = validIndex(fromParent, fromPointer.leaf)
			const [ source ] = fromParent.splice(index, 1)

			return JSONPatch.#add(target, { op: OP_ADD, path, value: source })
		}

		const source = fromParent[fromPointer.leaf]
		JSONPatch.#remove(target, { op: OP_REMOVE, path: from })
		return JSONPatch.#add(target, { op: OP_ADD, path, value: source })
	}

	/**
	 * @param {Record<string, any>|undefined} target
	 * @param {PatchOperationCopy} operation
	 */
	static #copy(target, operation) {
		const { path, from } = operation

		const toPointer = JSONPointer.parse(path)
		if(toPointer === undefined) { throw new Error('undefined To pointer') }

		const fromPointer = JSONPointer.parse(from)
		if(fromPointer === undefined) { throw new Error('undefined From pointer') }

		if(fromPointer.isRoot) {
			if(!toPointer.isRoot) { throw new Error('unable to copy from root to non root') }
			return target
		}

		if(target === undefined) { throw new Error('undefined object') }

		// todo test for subtree overlap

		const fromParent = lookupParent(target, fromPointer)
		if(fromParent === undefined) { throw new Error('invalid path') }

		if(Array.isArray(fromParent)) {
			if(fromPointer.leaf === END_OF_ARRAY) { throw new Error('can not copy from end of array (-)') }
			const index = validIndex(fromParent, fromPointer.leaf)
			const source = structuredClone(fromParent.at(index))

			return JSONPatch.#add(target, { op: OP_ADD, path, value: source })
		}

		const source = structuredClone(fromParent[fromPointer.leaf])
		return JSONPatch.#add(target, { op: OP_ADD, path, value: source })
	}

	/**
	 * @param {Record<string, any>|undefined} target
	 * @param {PatchOperationTest} operation
	 */
	static #test(target, operation) {
		const { path, value } = operation

		const pointer = JSONPointer.parse(path)
		if(pointer === undefined) { throw new Error('undefined pointer') }
		if(pointer.isRoot) {
			if(target !== value) { throw new Error('test failed') }
			return target
		 }

		if(target === undefined) { throw new Error('undefined object') }

		const parent = lookupParent(target, pointer)
		if(parent === undefined) { throw new Error('invalid path') }

		if(Array.isArray(parent)) {
			if(pointer.leaf === END_OF_ARRAY) { throw new Error('invalid array index (-)') }
			const index = validIndex(parent, pointer.leaf)

			if(parent[index] !== value) { throw new Error('test failed') }
		}
		else {
			if(parent[pointer.leaf] !== value) { throw new Error('test failed') }
		}

		return target
	}


	/**
	 * @param {Record<string, any>|undefined} target
	 * @param {PatchDefinition} patch
	 * @returns {Record<string, any>|undefined}
	 */
	static patch(target, patch) {
		let targetClone = structuredClone(target)

		for (const operation of patch) {
			if(operationIsAdd(operation)) { targetClone = JSONPatch.#add(targetClone, operation) }
			else if(operationIsRemove(operation)) { targetClone = JSONPatch.#remove(targetClone, operation) }
			else if(operationIsReplace(operation)) { targetClone = JSONPatch.#replace(targetClone, operation) }
			else if(operationIsMove(operation)) { targetClone = JSONPatch.#move(targetClone, operation) }
			else if(operationIsCopy(operation)) { targetClone = JSONPatch.#copy(targetClone, operation) }
			else if(operationIsTest(operation)) { targetClone = JSONPatch.#test(targetClone, operation)}
			else { throw new TypeError('unknown operation') }
		}

		return targetClone
	}
}

// console.log(JSONPatch.patch({}, [ { op: 'add', path: '/foo', value: 42 } ]))


// const patch = [
//      { "op": "test", "path": "/a/b/c", "value": "foo" },
//      { "op": "remove", "path": "/a/b/c" },
//      { "op": "add", "path": "/a/b/c", "value": [ "foo", "bar" ] },
//      { "op": "replace", "path": "/a/b/c", "value": 42 },
//      { "op": "move", "from": "/a/b/c", "path": "/a/b/d" },
//      { "op": "copy", "from": "/a/b/d", "path": "/a/b/e" }
//    ]


// import assert from 'node:assert/strict'

/** @type {Array<{ name: string, target: any, patch: PatchDefinition, expected: any }>} */
// const TESTS = [
// 	{
// 		name: 'A.1.  Adding an Object Member',
// 		target: { "foo": "bar" },
// 		patch: [
// 			{ "op": "add", "path": "/baz", "value": "qux" }
// 		],
// 		expected: {
// 			"baz": "qux",
// 			"foo": "bar"
// 		}
// 	},
// 	{
// 		name: 'A.2.  Adding an Array Element',
// 		target: { "foo": ["bar", "baz"] },
// 		patch: [
// 			{ "op": "add", "path": "/foo/1", "value": "qux" }
// 		],
// 		expected: { "foo": ["bar", "qux", "baz"] }
// 	},
// 	{
// 		name: 'A.3.  Removing an Object Member',
// 		target: {
// 			"baz": "qux",
// 			"foo": "bar"
// 		},
// 		patch: [
// 			{ "op": "remove", "path": "/baz" }
// 		],
// 		expected: { "foo": "bar" }
// 	},
// 	{
// 		name: 'A.4.  Removing an Array Element',
// 		target: { "foo": ["bar", "qux", "baz"] },
// 		patch: [
// 			{ "op": "remove", "path": "/foo/1" }
// 		],
// 		expected: { "foo": ["bar", "baz"] }
// 	},
// 	{
// 		name: 'A.5.  Replacing a Value',
// 		target: {
// 			"baz": "qux",
// 			"foo": "bar"
// 		},
// 		patch: [
// 			{ "op": "replace", "path": "/baz", "value": "boo" }
// 		],
// 		expected: {
// 			"baz": "boo",
// 			"foo": "bar"
// 		}
// 	},
// 	{
// 		name: 'A.6.  Moving a Value',
// 		target: {
// 			"foo": {
// 				"bar": "baz",
// 				"waldo": "fred"
// 			},
// 			"qux": {
// 				"corge": "grault"
// 			}
// 		},
// 		patch: [
// 			{ "op": "move", "from": "/foo/waldo", "path": "/qux/thud" }
// 		],
// 		expected: {
// 			"foo": {
// 				"bar": "baz"
// 			},
// 			"qux": {
// 				"corge": "grault",
// 				"thud": "fred"
// 			}
// 		}
// 	},
// 	{
// 		name: 'A.7.  Moving an Array Element',
// 		target: { "foo": ["all", "grass", "cows", "eat"] },
// 		patch: [
// 			{ "op": "move", "from": "/foo/1", "path": "/foo/3" }
// 		],
// 		expected: { "foo": ["all", "cows", "eat", "grass"] }
// 	},
// 	{
// 		name: 'A.7.  Moving an Array Element (modified index)',
// 		target: { "foo": ["all", "grass", "cows", "eat"] },
// 		patch: [
// 			{ "op": "move", "from": "/foo/1", "path": "/foo/-" }
// 		],
// 		expected: { "foo": ["all", "cows", "eat", "grass"] }
// 	},
// 	{
// 		name: 'A.8.  Testing a Value: Success',
// 		target: {
// 			"baz": "qux",
// 			"foo": ["a", 2, "c"]
// 		},
// 		patch: [
// 			{ "op": "test", "path": "/baz", "value": "qux" },
// 			{ "op": "test", "path": "/foo/1", "value": 2 }
// 		],
// 		expected: undefined
// 	},
// 	{
// 		name: 'A.9.  Testing a Value: Error',
// 		target: { "baz": "qux" },
// 		patch: [
// 			{ "op": "test", "path": "/baz", "value": "bar" }
// 		],
// 		expected: new Error('test failed')
// 	},
// 	{
// 		name: 'A.10.  Adding a Nested Member Object',
// 		target: { "foo": "bar" },
// 		patch: [
// 			{ "op": "add", "path": "/child", "value": { "grandchild": {} } }
// 		],
// 		expected: {
// 			"foo": "bar",
// 			"child": {
// 				"grandchild": {
// 				}
// 			}
// 		}
// 	},
// 	{
// 		name: 'A.11.  Ignoring Unrecognized Elements',
// 		target: { "foo": "bar" },
// 		patch: [
// 			{ "op": "add", "path": "/baz", "value": "qux", "xyz": 123 }
// 		],
// 		expected: {
// 			"foo": "bar",
// 			"baz": "qux"
// 		}
// 	},
// 	{
// 		name: 'A.12.  Adding to a Nonexistent Target',
// 		target: { "foo": "bar" },
// 		patch: [
// 			{ "op": "add", "path": "/baz/bat", "value": "qux" }
// 		]
// 		,
// 		expected: new Error('invalid path')
// 	},
// 	// {
// 	// 	name: 'A.13.  Invalid JSON Patch Document',
// 	// 	target: {},
// 	// 	patch: [
// 	// 		{ "op": "add", "path": "/baz", "value": "qux", "op": "remove" }
// 	// 	],
// 	// 	expected: undefined
// 	// },
// 	{
// 		name: 'A.14.  ~ Escape Ordering',
// 		target: {
// 			"/": 9,
// 			"~1": 10
// 		},
// 		patch: [
// 			{ "op": "test", "path": "/~01", "value": 10 }
// 		],
// 		expected: {
// 			"/": 9,
// 			"~1": 10
// 		}
// 	},
// 	{
// 		name: 'A.15.  Comparing Strings and Numbers',
// 		target: {
// 			"/": 9,
// 			"~1": 10
// 		},
// 		patch: [
// 			{ "op": "test", "path": "/~01", "value": "10" }
// 		],
// 		expected: new Error('test failed')
// 	},
// 	{
// 		name: 'A.16 Adding an Array Value',
// 		target: { "foo": ["bar"] },
// 		patch: [
// 			{ "op": "add", "path": "/foo/-", "value": ["abc", "def"] }
// 		],
// 		expected: { "foo": ["bar", ["abc", "def"]] }
// 	},

// 	///
// 	{
// 		name: 'jsonpatch-js add 1',
// 		target: {},
// 		patch: [{op: 'add', path: '/foo', value: 'bar'}],
// 		expected: {foo: 'bar'}
// 	},
// 	{
// 		name: 'jsonpatch-js add 2',
// 		target: {foo: [1, 3]},
// 		patch: [{op: 'add', path: '/foo/1', value: 2}],
// 		expected: {foo: [1, 2, 3]}
// 	},
// 	{
// 		name: 'jsonpatch-js add 3',
// 		target: {foo: [{}]},
// 		patch: [{op: 'add', path: '/foo/0/bar', value: 'baz'}],
// 		expected: {foo: [{bar: 'baz'}]}
// 	},
// 	{
// 		name: 'jsonpatch-js remove 1',
// 		target: {foo: 'bar'},
// 		patch: [{op: 'remove', path: '/foo'}],
// 		expected: {}
// 	},
// 	{
// 		name: 'jsonpatch-js remove 2',
// 		target: {foo: [1, 2, 3]},
// 		patch: [{op: 'remove', path: '/foo/1'}],
// 		expected: {foo: [1, 3]}
// 	},
// 	{
// 		name: 'jsonpatch-js remvoe 3',
// 		target: {foo: [{bar: 'baz'}]},
// 		patch: [{op: 'remove', path: '/foo/0/bar'}],
// 		expected: {foo: [{}]}
// 	},
// 	{
// 		name: 'jsonpatch-js replace 1',
// 		target: {foo: 'bar'},
// 		patch: [{op: 'replace', path: '/foo', value: 1}],
// 		expected: {foo: 1}
// 	},
// 	{
// 		name: 'jsonpatch-js replace 2',
// 		target: {foo: [1, 2, 3]},
// 		patch: [{op: 'replace', path: '/foo/1', value: 4}],
// 		expected: {foo: [1, 4, 3]}
// 	},
// 	{
// 		name: 'jsonpatch-js replace 3',
// 		target: {foo: [{bar: 'baz'}]},
// 		patch: [{op: 'replace', path: '/foo/0/bar', value: 1}],
// 		expected: {foo: [{bar: 1}]}
// 	},
// 	{
// 		name: 'jsonpatch-js move',
// 		target: {foo: [1, 2, 3]},
// 		patch: [{op: 'move', from: '/foo', path: '/bar'}],
// 		expected: {bar: [1, 2, 3]}
// 	},
// 	{
// 		name: 'jsonpatch-js copy',
// 		target: {foo: [1, 2, 3]},
// 		patch: [{op: 'copy', from: '/foo/1', path: '/bar'}],
// 		expected: {foo: [1, 2, 3], bar: 2}
// 	},
// 	{
// 		name: 'jsonpatch-js test',
// 		target: {foo: 'bar'},
// 		patch: [{op: 'test', path: '/foo', value: 'bar'}],
// 		expected: undefined
// 	},


// 	///
// 	{
// 		name: 'chbrown/rfc6902 issues/3',
// 		target: {arr: ['1', '2', '2']},
// 		patch: [
// 			{op: 'remove', path: '/arr/1'},
// 			{op: 'remove', path: '/arr/1'},
// 		],
// 		expected: {arr: ['1']}
// 	},
// 	{
// 		name: 'chbrown/rfc6902 issues/4',
// 		target: ['A', 'B'],
// 		patch: [
// 			{op: 'add', path: '/0', value: 'B'},
// 			{op: 'remove', path: '/2'},
// 		],
// 		expected: ['B', 'A']
// 	},
// 	{
// 		name: 'chbrown/rfc6902 issues/5',
// 		target: [],
// 		patch: [
// 			{op: 'add', path: '/-', value: 'A'},
// 			{op: 'add', path: '/-', value: 'B'},
// 		],
// 		expected: ['A', 'B']
// 	},
// 	{
// 		name: 'chbrown/rfc6902 issues/9',
// 		target: [{A: 1, B: 2}, {C: 3}],
// 		patch: [
// 			{op: 'replace', path: '/0/B', value: 20},
// 		],
// 		expected: [{A: 1, B: 20}, {C: 3}]
// 	},
// 	{
// 		name: 'chbrown/rfc6902 issues/12',
// 		target: {name: 'ABC', repositories: ['a', 'e']},
// 		patch: [
// 			{op: 'add', path: '/repositories/1', value: 'b'},
// 			{op: 'add', path: '/repositories/2', value: 'c'},
// 			{op: 'add', path: '/repositories/3', value: 'd'},
// 		],
// 		expected: {name: 'ABC', repositories: ['a', 'b', 'c', 'd', 'e']}
// 	},
// 	{
// 		name: 'chbrown/rfc6902 issues/15',
// 		target: {date: new Date(0)},
// 		patch: [
// 			{op: 'replace', path: '/date', value: new Date(1)},
// 		],
// 		expected: {date: new Date(1)}
// 	},
// 	{
// 		name: 'chbrown/rfc6902 issues/15/array',
// 		target: [new Date(0)],
// 		patch: [
// 			{op: 'replace', path: '/0', value: new Date(1)},
// 		],
// 		expected: [new Date(1)]
// 	},
// 	{
// 		name: 'chbrown/rfc6902 issues/38',
// 		target: {
// 			current: {timestamp: 23},
// 			history: [],
// 		},
// 		patch: [
// 			{op: 'copy',    from: '/current', path: '/history/-'},
// 			{op: 'replace', path: '/current/timestamp', value: 24},
// 			{op: 'copy',    from: '/current', path: '/history/-'},
// 		],
// 		expected: {
// 			current: {timestamp: 24},
// 			history: [
// 				{timestamp: 23},
// 				{timestamp: 24},
// 			],
// 		}
// 	},
// 	// {
// 	// 	name: 'chbrown/rfc6902 ',
// 	// 	target: ,
// 	// 	patch: ,
// 	// 	expected:
// 	// },
// 	// {
// 	// 	name: 'chbrown/rfc6902 ',
// 	// 	target: ,
// 	// 	patch: ,
// 	// 	expected:
// 	// },

// ]


// for(const test of TESTS) {
// 	console.log(test.name)
// 	const originalTargetJSON = JSON.stringify(test.target)
// 	const originalPatchJSON = JSON.stringify(test.patch)

// 	if(Error.isError(test.expected)) {
// 		assert.throws(() => JSONPatch.patch(test.target, test.patch), {
// 			name: test.expected.name,
// 			message: test.expected.message
// 		})
// 	}
// 	else {
// 		const result = JSONPatch.patch(test.target, test.patch)
// 		if(test.expected === undefined) {
// 			//
// 		}
// 		else { assert.deepEqual(result, test.expected) }
// 	}

// 	assert.equal(originalTargetJSON, JSON.stringify(test.target))
// 	assert.equal(originalPatchJSON, JSON.stringify(test.patch))
// }
