import { FixDate } from '@johntalton/http-util'

/** @import { RouteConditions } from '@johntalton/http-core' */
/** @import { IMFFixDateInput } from '@johntalton/http-util' */

/**
 * @param {RouteConditions} conditions
 * @param {IMFFixDateInput} lastModified
 */
export function ifLastModified(conditions, lastModified) {
	const hasModHeader = conditions.modifiedSince !== undefined
	const hasUnModHeader = conditions.unmodifiedSince !== undefined

	if(hasUnModHeader && FixDate.isAfter(conditions.unmodifiedSince, lastModified)) {
		return 'precondition-failed'
	}
	if(hasModHeader && !FixDate.isAfter(conditions.modifiedSince, lastModified)) {
		return 'not-modified'
	}

	return undefined
}
