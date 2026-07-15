import crypto from 'node:crypto'

import { ETag } from '@johntalton/http-util/headers'

/** @import { EtagItem } from '@johntalton/http-util/headers' */

/** @typedef {EtagItem & {readonly __brand: unique symbol }} SaltedEtagItem */

export const ETAG_SALT_VERSION = 'v1'
export const ETAG_ALGORITHM = 'sha256'
export const ETAG_ENCODING = 'hex'

/**
 * @param {EtagItem} etag
 * @returns {etag is SaltedEtagItem}
 */
export function isSaltedEtag(etag) {
	return true
}

/**
 * @param {EtagItem} etag
 * @returns {SaltedEtagItem}
 */
export function toSaltedEtag(etag) {
	if(!isSaltedEtag(etag)) { throw new Error('etag is not salted') }
	return etag
}

/**
 * @param {string|undefined} salt
 * @param {string|undefined} rev
 * @returns {SaltedEtagItem|undefined}
 */
export function generateEtag(salt, rev) {
	if(salt === undefined) { return undefined }
	if(rev === undefined) { return undefined }

	const versionedSalt = `${ETAG_SALT_VERSION}.${salt}`
	const hash = crypto
			.createHmac(ETAG_ALGORITHM, versionedSalt)
			.update(rev)
			.digest(ETAG_ENCODING)

	return toSaltedEtag(ETag.strong(hash))
}
