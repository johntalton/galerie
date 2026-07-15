import { Conditional } from '@johntalton/http-util'

import { toSaltedEtag } from './salt-etag.js'

/** @import { RouteConditions, RouteType } from '@johntalton/http-core' */
/** @import { EtagItem } from '@johntalton/http-util' */
/** @import { SaltedEtagItem } from './salt-etag.js' */

/** @typedef {Extract<RouteType, 'precondition-failed'|'not-modified'>} ConditionalAction */

/**
 * @typedef {Object} IfEtagResult
 * @property {ConditionalAction|undefined} action
 * @property {SaltedEtagItem|undefined} etag
 */

/**
 * @param {RouteConditions} conditions
 * @param {string|undefined} etag
 * @returns {ConditionalAction|undefined}
 */
export function ifEtag(conditions, etag) {
	if(etag === undefined) { return undefined }

	//
	const { match, noneMatch } = conditions

	const hasMatch = match.length > 0
	const hasNoneMatch = noneMatch.length > 0

	if(hasMatch && Conditional.hasAny(match)) {
		// match any - pass
	}
	else if(hasMatch && !Conditional.hasEtag(match, etag)) {
		// not found in etag list
		return 'precondition-failed'
	}

	if(hasNoneMatch && Conditional.hasAny(noneMatch)) {
		// match any - pass
		// todo: what nonsense is this
		// return not-modified
	}
	else if(hasNoneMatch && Conditional.hasEtag(noneMatch, etag)) {
		// found match in etag list
		return 'not-modified'
	}

	return undefined
}

/**
 * @param {RouteConditions} conditions
 * @param {Array<SaltedEtagItem>|undefined} etags
 * @returns {IfEtagResult}
 */
export function ifEtags(conditions, etags) {
	/** @type {IfEtagResult} */
	const result = { action: undefined, etag: undefined }

	if(etags === undefined) { return result }

	return etags.reduce((acc, etag) => {
		if(acc.action !== undefined) { return acc }
		return { action: ifEtag(conditions, etag.etag), etag: toSaltedEtag(etag) }
	}, result)
}

/**
 * @param {RouteConditions} conditions
 * @param {Array<SaltedEtagItem>|undefined} etags
 * @returns {boolean}
 */
export function ifEtagsMatch(conditions, etags) {
	if(etags === undefined) { return false }

	return etags.some(etag => Conditional.hasEtag(conditions.match, etag.etag))
}