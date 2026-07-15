

// https://datatracker.ietf.org/doc/html/rfc7396#section-2
// define MergePatch(Target, Patch):
//      if Patch is an Object:
//        if Target is not an Object:
//          Target = {} # Ignore the contents and set it to an empty Object
//        for each Name/Value pair in Patch:
//          if Value is null:
//            if Name exists in Target:
//              remove the Name/Value pair from Target
//          else:
//            Target[Name] = MergePatch(Target[Name], Value)
//        return Target
//      else:
//        return Patch

/**
 * @param {any} item
 */
export function isPrimitive(item) {
	if(typeof item === 'number') { return true }
	if(typeof item === 'boolean') { return true }
	if(typeof item === 'string') { return true }
	if(Array.isArray(item)) { return true }

	return false
}

export class JSONMergePatch {
	/**
	 * @template {Record<string, any>} T
	 * @param {T} target
	 * @param {any|null} patch
	 * @returns {Record<string, any>|null}
	 */
	static #mergePatch(target, patch) {
		if(patch === null) { return null }
		if(isPrimitive(patch)) { return patch }

		/** @type {Record<string, any>} */
		const actualTarget = isPrimitive(target) ? {} : target

		for(const [ key, value ] of Object.entries(patch)) {
			if(value === null) { delete actualTarget[key] }
			else { actualTarget[key] = JSONMergePatch.#mergePatch(actualTarget[key] ?? {}, value) }
		}

		return actualTarget
	}

	/**
	 * @see {@link https://datatracker.ietf.org/doc/html/rfc7396}
	 * @template {Record<string, any>} T
	 * @param {T} target
	 * @param {any|null} patch
	 * @returns {Record<string, any>|null}
	 */
	static patch(target, patch) {
		const targetClone = structuredClone(target)
		return JSONMergePatch.#mergePatch(targetClone, patch)
	}
}

/*
import assert from 'node:assert/strict'

const TESTS = [
  {
		target: {"a":"b"},
		patch: {"a":"c"},
		expected: {"a":"c"}
	},
  {
		target: {"a":"b"},
		patch: {"b":"c"},
		expected: {"a":"b" , "b":"c"}
	},
	{
		target: {"a":"b"},
		patch: {"a":null},
		expected: {}
	},
	{
		target: {"a":"b", "b":"c"},
		patch: {"a":null},
		expected: {"b":"c"}
	},
	{
		target: {"a":["b"]},
		patch: {"a":"c"},
		expected: {"a":"c"}
	},
	{
		target: {"a":"c"},
		patch: {"a":["b"]},
		expected: {"a":["b"]}
	},
	{
		target: {"a": { "b": "c"} },
		patch: {"a": { "b": "d", "c": null} },
		expected:  {"a": { "b": "d" } }
	},
	{
		target: {"a": [ {"b":"c"} ] },
		patch: {"a": [1]},
		expected: {"a": [1]}
	},
	{
		target: ["a","b"],
		patch: ["c","d"],
		expected: ["c","d"]
	},
	{
		target: {"a":"b"},
		patch: ["c"],
		expected: ["c"]
	},
	{
		target: {"a":"foo"},
		patch: null,
		expected: null
	},
	{
		target: {"a":"foo"},
		patch: "bar",
		expected: "bar"
	},
	{
		target: {"e":null},
		patch: {"a":1},
		expected: {"e":null,"a":1}
	},
	{
		target: [1,2],
		patch: {"a":"b","c":null},
		expected: {"a":"b"}
	},
	{
		target: {},
		patch: {"a": {"bb": {"ccc": null}}},
		expected: {"a": {"bb": {}}}
	}
]

for(const test of TESTS) {
	const { target, patch, expected } = test
	const result = JSONMergePatch.patch(target, patch)
	console.log('TEST', result, expected)
	assert.deepEqual(result, expected)
}
*/


// const test = {
// 	"title": "Goodbye!",
// 	"author" : {
// 		"givenName" : "John",
// 		"familyName" : "Doe"
// 	},
// 	"tags":[ "example", "sample" ],
// 	"content": "This will be unchanged"
// }

// const patch = {
// 	"title": "Hello!",
// 	"phoneNumber": "+01-123-456-7890",
// 	"author": {
// 		"familyName": null
// 	},
// 	"tags": [ "example" ]
// }

// const result = JSONMergePatch.patch(test, patch)
// console.log(result)
// {
// 	"title": "Hello!",
// 	"author" : {
// 		"givenName" : "John"
// 	},
// 	"tags": [ "example" ],
// 	"content": "This will be unchanged",
// 	"phoneNumber": "+01-123-456-7890"
// }