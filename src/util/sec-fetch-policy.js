import {

	SEC_FETCH_DEST_EMBED,
	SEC_FETCH_DEST_EMPTY,
	SEC_FETCH_DEST_OBJECT,
	SEC_FETCH_MODE_CORS,
	SEC_FETCH_MODE_NAVIGATE,

	SEC_FETCH_MODE_SAME_ORIGIN,

	SEC_FETCH_SITE_CROSS_SITE,
	SEC_FETCH_SITE_NONE,
	SEC_FETCH_SITE_SAME_ORIGIN,
	SEC_FETCH_SITE_SAME_SITE,

} from '@johntalton/http-util/headers'

/** @import { SecFetchMetadata } from '@johntalton/http-core' */
/** @import { SecFetchDest } from '@johntalton/http-util/headers' */

/**
 * @typedef {Object} SecFetchPolicy Resource Isolation Policy {@link https://web.dev/articles/fetch-metadata}
 * @property {string|undefined} [method]
 * @property {boolean|undefined} [allowUnsupported]
 * @property {boolean|undefined} [allowSubdomains]
 * @property {boolean|undefined} [allowDirect]
 * @property {Array<SecFetchDest>|undefined} [supportedDestination]
 * @property {boolean|undefined} [allowCORSBypass]
 */

/**
 * @param {SecFetchMetadata} secFetchMetadata
 * @param {SecFetchPolicy} resourceIsolationPolicy
 * @returns {boolean}
 */

// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: is it though
export function matchSecFetchPolicy(secFetchMetadata, resourceIsolationPolicy) {
	const { site, mode, dest } = secFetchMetadata
	const {
		method,
		allowUnsupported,
		allowSubdomains,
		allowDirect,
		supportedDestination,
		allowCORSBypass
	} = resourceIsolationPolicy

	const supportedDest = supportedDestination ?? [ SEC_FETCH_DEST_EMPTY ]
	if(dest !== undefined && !supportedDest.includes(dest)) { return false }

	// unsupported - allow (if supported)
	if(site === undefined) { return allowUnsupported ?? false }

	// direct user navigation - allow (if supported)
	if(site === SEC_FETCH_SITE_NONE) { return allowDirect ?? false }

	// same origin - allow
	if(site === SEC_FETCH_SITE_SAME_ORIGIN) { return true }

	// same site (subdomain) - allow (if supported)
	if(site === SEC_FETCH_SITE_SAME_SITE) { return allowSubdomains ?? false }

	//
	// site is cross-site
	if(site !== SEC_FETCH_SITE_CROSS_SITE) { return false }

	// allow navigation-get from cross-site (if not embedded or object)
	if(mode === SEC_FETCH_MODE_NAVIGATE && method === 'GET') {
		if(dest === undefined) { return false }

		// explicitly reject any embedded and object destination in cross-site
		if(supportedDest.includes(SEC_FETCH_DEST_EMBED)) { return false }
		if(supportedDest.includes(SEC_FETCH_DEST_OBJECT)) { return false }

		return true // dest filtered at start
	}

	// allow for exception for CORS
	//
	if(allowCORSBypass) { return true }

	// reject - disallow all other request
	return false
}

/**
 * @description RFC 9842 9.3.3
 * @param {SecFetchMetadata} secFetchMetadata
 * @param {string|undefined} allowedOrigin
 * @returns {boolean}
 */
export function matchNotCrossOrigin(secFetchMetadata, allowedOrigin) {
	// the following algorithm will return FALSE for cross-origin
	//  requests where the precautions such as not using dictionary-based
	//  compression should be considered

	const { site, mode, dest } = secFetchMetadata

	// 1
	if(site === undefined) { return true }

	// 2
	if(site === SEC_FETCH_SITE_SAME_ORIGIN) { return true }

	// 3
	if(mode === undefined) { return true }

	// 4
	if(mode === SEC_FETCH_MODE_NAVIGATE) { return true }
	if(mode === SEC_FETCH_MODE_SAME_ORIGIN) { return true }

	// 5
	if(mode === SEC_FETCH_MODE_CORS) {
		if(allowedOrigin === undefined) { return false }
		return true
	}

	// 6
	return false
}
