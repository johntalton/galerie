import { FixDate } from '@johntalton/http-util'

/** @import { RouteConditions, RouteType } from '@johntalton/http-core' */
/** @import { IMFFixDateInput } from '@johntalton/http-util' */

/** @typedef {Extract<RouteType, 'precondition-failed'|'not-modified'>} ConditionalAction */

/**
 * @param {RouteConditions} conditions
 * @param {IMFFixDateInput} lastModified
 * @return {ConditionalAction|undefined}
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
