import { matchSecFetchPolicy } from '../util/sec-fetch-policy.js'
import {
	MIME_TYPE_CSP_REPORT,
	MIME_TYPE_REPORTING_JSON,
	SEC_FETCH_DEST_DOCUMENT,
	SEC_FETCH_DEST_EMPTY
} from '@johntalton/http-util'

/** @import { OnRouteHandler } from '../router.js' */

/**
 * @typedef {Object} CSPViolationReportBody
 * @property {string} effectiveDirective
 * @property {string} documentURL
 * @property {string} blockedURL
 * @property {number} lineNumber
 */

/**
 * @typedef {Object} CSPViolationReport
 * @property {'csp_violation'} type
 * @property {string} url
 * @property {string} user_agent
 * @property {number} age
 * @property {CSPViolationReportBody} body
 */

/**
 * @param {CSPViolationReport} report
 */
export function _processCSPViolation(report) {
	console.log('process CSP Violation')
	console.log('	effective directive', report.body.effectiveDirective)
	console.log('	document URL', report.body.documentURL)
	console.log('	blocked URL', report.body.blockedURL)
	console.log('	Line', report.body.lineNumber)
}

/**
 * @param {Array<CSPViolationReport>|CSPViolationReport} reports
 */
export function processCSPViolation(reports) {
	// todo postMessage or at minimum async and do not await
	//  (aka, make background)

	if(!Array.isArray(reports)) { return _processCSPViolation(reports) }

	for(const report of reports) {
		_processCSPViolation(report)
	}
}


export class ReportingEndpoint {
	/**
	 * @returns {OnRouteHandler}
	 */
	static build() {
		/** @type {OnRouteHandler} */
		return async (state, params) => {
			//
			if(!matchSecFetchPolicy(state.secFetchMetadata, {
				method: state.method,
				supportedDestination: [ SEC_FETCH_DEST_EMPTY, SEC_FETCH_DEST_DOCUMENT ],
				allowDirect: true,
				allowUnsupported: true
			})) {
				//
				console.log('updateDetails: REJECT - Resource Isolation Policy', state.secFetchMetadata)
				return {
					...state,
					type: 'forbidden'
				}
			}

			//
			const contentType = state.body.contentType?.mimetype
			const supportedContentTypes = [ MIME_TYPE_REPORTING_JSON, MIME_TYPE_CSP_REPORT ]
			if(contentType === undefined || !supportedContentTypes.includes(contentType)) {
				return {
					...state,
					type: 'unsupported-media',
					supportedTypes: supportedContentTypes,
					method: state.method,
				}
			}

			/** @type {Array<CSPViolationReport>|CSPViolationReport} */
			const reports = await state.body.json()
			processCSPViolation(reports)

			//
			return {
				...state,
				type: 'no-content'
			}
		}
	}
}
