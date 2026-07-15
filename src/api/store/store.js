/** biome-ignore-all lint/nursery/useThisInClassMethods: abstract class */

/** @import { ETag } from '@johntalton/http-util/headers' */

/** @typedef {string & { readonly __brand: unique symbol }} ImageId */

/** @typedef {string} ImageRevision */

/**
 * @typedef {Object} LookupOptions
 * @property {AbortSignal} [signal]
 * @property {boolean} [withMeta]
 */

/**
 * @typedef {Object} StoreOptions
 * @property {AbortSignal} [signal]
 */

/**
 * @typedef {Object} StorageItemDetails
 * @property {string} name
 * @property {Set<string>} tags
 * @property {Temporal.Instant} lastModified
 */

/**
 * @typedef {Object} StorageItemMeta
 * @property {ImageId|undefined} [prevId]
 * @property {ImageId|undefined} [nextId]
 * @property {string|undefined} salt
 * @property {ImageRevision} revision
 * @property {number} duration
 */

/**
 * @typedef {Object} StorageItem
 * @property {ImageId} id
 * @property {string} filepath
 * @property {StorageItemDetails} details
 * @property {boolean} active
 * @property {StorageItemMeta|undefined} [meta]
 */

/**
 * @typedef {Object} ListingOptions
 * @property {boolean} [full]
 * @property {Set<string>} [tags]
 * @property {AbortSignal} [signal]
 */

/**
 * @typedef {Generator<StorageItem>|IteratorObject<StorageItem>} StorageListing
 */

/**
 * @typedef {Object} StorageListingItemMeta
 * @property {number} duration
 */

/**
 * @typedef {Object} StorageListingItem
 * @property {Temporal.Instant} lastModified
 * @property {StorageListing} listing
 * @property {StorageListingItemMeta|undefined} [meta]
 */


export class ImageStore {
	/**
	 * @param {string|undefined} id
	 * @returns {id is ImageId}
	 */
	isImageId(id) {
		if(id === undefined) { return false }
		if(id === '') { return false }
		return true
	}

	/**
	 * @param {string|undefined} str
	 * @returns {ImageId|undefined}
	 */
	idFromString(str) {
		if(!this.isImageId(str)) { return undefined }
		return str
	}

	/**
	 * @returns {Promise<void>}
	 */
	get ready() {
		return Promise.resolve()
	}

	/**
	 * @param {ListingOptions} [options]
	 * @returns {Promise<StorageListingItem>}
	 */
	async listing(options) {
		return Promise.reject(new Error('no impl'))
	}

	/**
	 * @param {ImageId} id
	 * @param {LookupOptions} [options]
	 * @returns {Promise<StorageItem|undefined>}
	 */
	async lookup(id, options) {
		return Promise.reject(new Error('no impl'))
	}

	/**
	 * @param {ImageId} id
	 * @param {StorageItem} item
	 * @param {StoreOptions} [options]
	 * @returns {Promise<StorageItem>}
	 */
	async store(id, item, options) {
		return Promise.reject(new Error('no impl'))
	}
}
