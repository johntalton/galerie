/** biome-ignore-all lint/complexity/noStaticOnlyClass: becase */

// import { parseDocument } from 'yaml'

/**
 * @param {number} start
 * @param {number} end
 * @param {number} [step=1]
 */
export function* range(start, end, step = 1) {
	for(let i = start; i <= end; i += step) {
		yield i
	}
}

export class Link {
	/**
	 * @param {string} link
	 */
	static parseLink(link) {
		if(!link.startsWith('<')) { return undefined }
		const index = link.indexOf('>')
		const url = link.slice(1, index).trim()
		const params = link.slice(index + 1).trim()

		const parameters = new Map(params.split(';')
			.filter(p => p !== '')
			.map(p => {
				const [ key, quotedValue ] = p.trim().split('=')
				const value = quotedValue.trim().slice(1, quotedValue.length - 1)
				return [ key.trim(), value ]
			}))

		const relation = parameters.get('rel')

		return {
			url,
			relation,
			parameters
		}
	}

	/**
	 * @param {string|undefined|null} header
	 */
	static parse(header) {
		if(header === undefined) { return undefined }
		if(header === null) { return undefined }

		return header.split(',')
			.map(link => Link.parseLink(link.trim()))
			.filter(link => link !== undefined)
	}
}

const FEATURE_TEMPORAL = typeof Temporal !== 'undefined'

/** @typedef {string & { __brand: 'imageId' }} ImageId */

/** @typedef {string} ImageRevision */

/**
 * @typedef {Object} PublicItemDetails
 * @property {string} name
 * @property {Array<string>} tags
 * @property {string} lastModified
 */

/**
 * @typedef {Object} PublicImageListingItem
 * @property {string} id
 * @property {string} url
 * @property {string} rev
 */

/**
 * @typedef {Object} PublicImageListing
 * @property {Array<PublicImageListingItem>} list
 */

/**
 * @typedef {Object} ImageListingItem
 * @property {string} url
 * @property {ImageId} id
 * @property {ImageRevision} rev
 */

/**
 * @typedef {Object} ImageDetailsMeta
 * @property {ImageRevision|undefined} revision
 * @property {ImageId|undefined} prevId
 * @property {ImageId|undefined} nextId
 */

/**
 * @typedef {Object} ImageDetails
 * @property {string} name
 * @property {Set<string>} tags
 * @property {Temporal.Instant|Date} lastModified
 * @property {ImageDetailsMeta} meta
 */

/**
 * @typedef {Object} SearchContext
 * @property {number|undefined} timer
 * @property {AbortController|undefined} controller
 */

export const DEFAULT_FETCH_TIMEOUT = Temporal.Duration.from({ seconds: 1 })

export const DEFAULT_FETCH_TIMEOUT_S = DEFAULT_FETCH_TIMEOUT.total('seconds')
export const DEFAULT_FETCH_TIMEOUT_MS = DEFAULT_FETCH_TIMEOUT.total('milliseconds')

class ImageAPI {
	/**
	 * @returns {Promise<{ list: Array<ImageListingItem> }>}
	 */
	static async listing() {
		const signal = AbortSignal.timeout(DEFAULT_FETCH_TIMEOUT_MS)

		const response = await fetch('./api/image/list', {
			cache: 'no-cache',
			// mode: 'same-origin',
			headers: {
				'accept': 'application/json',
				'prefer': `wait=${DEFAULT_FETCH_TIMEOUT_S}`
			},
			signal
		})

		if(!response.ok) {
			const message = await response.text()
			throw new Error(`Failure in Image Listing: ${message}`)
		}

		// console.log('list fetch status/type', response.status, response.type)
		// console.log('headers', [ ...response.headers ])

		/** @type {PublicImageListing} */
		return response.json()
	}

	/**
	 * @param {ImageId} imageId
	 * @returns {Promise<ImageDetails>}
	 */
	static async details(imageId) {
		const signal = AbortSignal.timeout(DEFAULT_FETCH_TIMEOUT_MS)

		const response = await fetch(`./api/image/${imageId}/details`, {
			headers: {
				'accept': 'application/json, application/yaml, application/protobuf;q=.1',
				'prefer': `wait=${DEFAULT_FETCH_TIMEOUT_S}`
			},
			signal
		})

		if(!response.ok) {
			const message = await response.text()
			throw new Error(`Failure in Image details: ${message}`)
		}

		const linkHeader = response.headers.get('link')
		const links = Link.parse(linkHeader)
		const prevLink = links?.find(link => link.relation === 'prev')
		const nextLink = links?.find(link => link.relation === 'next')

		const etag = response.headers.get('etag') ?? undefined

		const contentType = response.headers.get('content-type')
		if(contentType?.includes('application/json')) {
			/** @type {PublicItemDetails} */
			const raw = await response.json()

			return {
				name: raw.name,
				tags: new Set(raw.tags),
				lastModified: FEATURE_TEMPORAL ? Temporal.Instant.from(raw.lastModified) : new Date(Date.parse(raw.lastModified)),
				meta: {
					revision: etag,
					prevId: prevLink?.url,
					nextId: nextLink?.url
				}
			}
		}
		// else if(contentType?.includes('application/yaml')) {
		// 	const raw = await response.text()
		// 	const yamlDoc = parseDocument(raw)

		// 	const name = yamlDoc.get('name')
		// 	const tagsList = yamlDoc.get('tags')
		// 	const lastModified = yamlDoc.get('lastModified')

		// 	const tags = new Set(tagsList.toJSON())
		// 	console.log(tags)
		// 	console.log(lastModified)

		// 	return {
		// 		name,
		// 		tags,
		// 		lastModified: FEATURE_TEMPORAL ? Temporal.Instant.from(lastModified) : new Date(Date.parse(lastModified))
		// 	}
		// }

		throw new Error(`Unknown content-type ${contentType}`)
	}

	/**
	 * @param {ImageId} imageId
	 * @param {ImageRevision} revision
	 * @param {Partial<Pick<ImageDetails, 'name'|'tags'>>} patchDetails
	 * @returns {Promise<ImageDetails>}
	 */
	static async updateDetails(imageId, revision, patchDetails) {
		const signal = AbortSignal.timeout(DEFAULT_FETCH_TIMEOUT_MS)

		const response = await fetch(`./api/image/${imageId}/details`, {
			method: 'PATCH',
			headers: {
				'content-type': 'application/json',
				'accept': 'application/json',
				'prefer': `wait=${DEFAULT_FETCH_TIMEOUT_S}`,
				'if-match': revision
			},
			body: JSON.stringify(patchDetails),
			signal
		})

		if(!response.ok) {
			const message = await response.text()
			throw new Error(`Failure in Image details: ${message}`)
		}

		if(response.status === 204) {
			// no content
			return {}
		}


		/** @type {PublicItemDetails} */
		return response.json()
	}

	/**
	 * @param {string} query
	 * @param {SearchContext} context
	 */
	static async search(query, context) {
		const { controller } = context

		const timeoutSignal = AbortSignal.timeout(DEFAULT_FETCH_TIMEOUT_MS)
		const signal = (controller === undefined) ? timeoutSignal : AbortSignal.any([ controller?.signal, timeoutSignal ])

		try {
			const response = await fetch('./api/image/list', {
				method: 'QUERY',
				headers: {
					'content-type': 'application/json',
					'accept': 'application/json',
					'prefer': `wait=${DEFAULT_FETCH_TIMEOUT_S}`
				},
				body: JSON.stringify({ query }),
				signal
			})

			if(!response.ok) { throw new Error('search no ok') }
			if(response.headers.get('content-type') !== 'application/json') { throw new Error('search no json')}

			return response.json()
		}
		catch(e) {
			if(!Error.isError(e)) {
				console.log('search got not an error', e)
				return
			}

			if(e.name === 'AbortError') {
				// aborted via signal
				console.log('search abandoned', query)
			}
		}
	}
}

class UI {
	/**
	 * @param {Error | string} err
	 */
	static showError(err) {
		console.error(err)
	}

	/**
	 * @param {boolean} show
	 */
	static showDetails(show) {
		const figureCaptionElem = document.getElementById('FigureCaption')
		figureCaptionElem?.toggleAttribute('data-active', show)
	}

	static toggleDetails() {
		const figureCaptionElem = document.getElementById('FigureCaption')
		const toggle = !figureCaptionElem?.hasAttribute('data-active')
		figureCaptionElem?.toggleAttribute('data-active', toggle)
	}

	/**
	 * @param {ImageId} imageId
	 * @param {ImageDetails} details
	 */
	static setImageDetails(imageId, details) {
		const imageView = document.getElementById('ImageView')
		imageView?.setAttribute('data-image-rev', details.meta.revision)

		const imageNameInput = document.getElementById('ImageName')
		if(!(imageNameInput instanceof HTMLInputElement)) { throw new Error('name element not input') }

		imageNameInput.value = details.name

		const imageTagsElem = document.getElementById('ImageTagGroup')
		for(const children of imageTagsElem.querySelectorAll(':scope > tag-item')) { children.remove() }

		imageTagsElem?.append(...details.tags.values().map(tag => {
			const tagItemElem = document.createElement('TAG-ITEM')
			tagItemElem.innerText = tag
			return tagItemElem
		}))
	}

	static enableDetailsNameEdit() {
		const toggle = document.getElementById('ImageNameEditToggle')
		toggle?.toggleAttribute('data-edit-mode', true)

		const nameInput = document.getElementById('ImageName')
		nameInput?.toggleAttribute('readonly', false)

		nameInput?.focus()
	}

	static disableDetailsNameEdit() {
		const toggle = document.getElementById('ImageNameEditToggle')
		toggle?.toggleAttribute('data-edit-mode', true)

		const nameInput = document.getElementById('ImageName')
		nameInput?.toggleAttribute('readonly', true)

	}

	static clearImageGallery() {
		const galleryElement = document.getElementById('Gallery')
		const items = galleryElement?.querySelectorAll(':scope > :not(template)')
		if(items === undefined) { return }
		for(const item of items) { item.remove() }
	}

	static markDirtyImageGallery() {
		const galleryElement = document.getElementById('Gallery')
		const items = galleryElement?.querySelectorAll(':scope > :not(template)')
		if(items === undefined) { return }
		for(const item of items) { item.toggleAttribute('data-dirty', true) }
	}

	static clearDirtyImageGallery() {
		const galleryElement = document.getElementById('Gallery')
		const items = galleryElement?.querySelectorAll(':scope > [data-dirty]:not(template)')
		if(items === undefined) { return }
		for(const item of items) { item.remove() }
	}

	/**
	 * @param {ImageListingItem} image
	 */
	static hasImageInGallery(image) {
		const { url, id } = image

		const galleryElement = document.getElementById('Gallery')
		const existing = galleryElement?.querySelector(`a[href="image/${encodeURIComponent(id)}"]`)

		return existing !== null && existing !== undefined
	}

	/**
	 * @param {ImageListingItem} image
	 */
	static addImageToGallery(image) {
		const { url, id, rev } = image

		const galleryElement = document.getElementById('Gallery')
		const galleryImageTemplate = document.getElementById('GalleryImageTemplate')
		if(!(galleryImageTemplate instanceof HTMLTemplateElement)) { throw new Error() }

		const fragment = galleryImageTemplate.content.cloneNode(true)
		if(!(fragment instanceof DocumentFragment)) { throw new Error() }

		const firstChild = fragment.children.item(0)
		firstChild?.setAttribute('data-image-id', id)

		const imgElem = fragment.querySelector('img')
		const aElem = fragment.querySelector('a')

		if(!(aElem instanceof HTMLAnchorElement)) { throw new Error() }
		aElem.href = `image/${encodeURIComponent(id)}`
		aElem.ariaLabel = `Image ${id}`

		if(!(imgElem instanceof HTMLImageElement)) { throw new Error() }
		imgElem.src = `${url}/thumbnail/small`
		imgElem.loading = 'lazy'
		imgElem.alt = `${id}`

		galleryElement?.append(...fragment.children)
	}

	/**
	 * @param {ImageListingItem} image
	 */
	static updateImageInGalley(image) {
		const { url, id } = image

		const galleryElement = document.getElementById('Gallery')

		const aElem = galleryElement?.querySelector(`a[href="image/${encodeURIComponent(id)}"]`)
		// const imgElem = galleryElement?.querySelector(`img[src="${url}"]`)

		if(!(aElem instanceof HTMLAnchorElement)) { throw new Error() }
		// aElem.href = `image/${id}`
		// aElem.ariaLabel = `Image ${id}`
		aElem.toggleAttribute('data-dirty', false)

		// if(!(imgElem instanceof HTMLImageElement)) { throw new Error() }
		// imgElem.src = url
		// imgElem.loading = 'lazy'
		// imgElem.alt = `${id}`
	}

	/**
	 * @param {ImageId} imageId
	 */
	static setImageViewImage(imageId) {
		const imageView = document.getElementById('ImageView')
		const imgElem = imageView?.querySelector('figure > img')
		if(!(imgElem instanceof HTMLImageElement)) { throw new Error('element is not an img tag') }

		imageView?.setAttribute('data-image-id', imageId)


		imgElem.src = `./api/image/${encodeURIComponent(imageId)}`
		imgElem.loading = 'eager'
		imgElem.alt = `Image ${imageId}`

	}

	/**
	 * @param {string} sectionId
	 */
	static activateSection(sectionId, skipTransition = false) {
		function update() {
			const currents = document.querySelectorAll('main > section[data-active]')
			currents.forEach(current => { current.toggleAttribute('data-active', false) })
			const next = document.getElementById(sectionId)
			next?.toggleAttribute('data-active', true)
		}

		if (!document.startViewTransition || skipTransition) { update() }
		else {
			const transition = document.startViewTransition({ update })
		}
	}

	static clearImageGallerySearch() {
		const galleryElement = document.getElementById('Gallery')
		const items = galleryElement?.querySelectorAll(':scope > :not(template)')
		if(items === undefined) { return }
		for(const item of items) { item.toggleAttribute('data-match-search', false) }

		galleryElement?.toggleAttribute('data-has-search', false)
	}

	/**
	 * @param {Array<ImageListingItem>} listing
	 */
	static updateImageGallerySearch(listing) {
		const galleryElement = document.getElementById('Gallery')
		const items = galleryElement?.querySelectorAll(':scope > :not(template)')

		function update() {
			galleryElement?.toggleAttribute('data-has-search', true)

			if(items === undefined) { return }

			for(const item of items) {
				const imageId = item.getAttribute('data-image-id')
				const match = listing.some(match => match.id === imageId)
				item.toggleAttribute('data-match-search', match)
			}
		}

		// update()
		if (!document.startViewTransition) { update() }
		else {
			const transition = document.startViewTransition({ update })
		}
	}
}

class Handler {
	/**
	 * @param {string} path
	 */
	static loadFromPath(path) {
		if(path === './' || path === './index.html') {
			Handler.loadRootView()
		}
		else if(path.startsWith('./image/') && !path.endsWith('/details')) {
			const imageId = path.replace('./image/', '')
			Handler.loadImageView(imageId)
		}
		else if(path.startsWith('./image/') && path.endsWith('/details')) {
			const imageId = path.replace('./image/', '').replace('/details', '')
			Handler.loadImageView(imageId, true)
		}
		else {
			console.warn('unknown load path', path)
		}
	}

	static loadRootView() {
		ImageAPI.listing()
			.then(({ list }) => {
				UI.activateSection('Loading', true)
				UI.markDirtyImageGallery()

				for(const image of list) {
					if(UI.hasImageInGallery(image)) {
						UI.updateImageInGalley(image)
					}
					else {
						UI.addImageToGallery(image)
					}
				}

				UI.clearDirtyImageGallery()
				UI.activateSection('Gallery')
			})
			.catch(err => {
				UI.showError(err)
			})
	}

	/**
	 * @param {ImageId} imageId
	 */
	static loadImageView(imageId, showDetails = false) {
		UI.showDetails(false)
		UI.setImageViewImage(imageId)
		UI.activateSection('ImageView')

		ImageAPI.details(imageId)
			.then(details => {
				UI.setImageDetails(imageId, details)
				UI.showDetails(showDetails)
				// UI.showPrevNext(details.meta)
			})
			.catch(e => { UI.showError(e) })
	}

	/**
	 * @param {FormData} fd
	 */
	static updateDetailsName(fd) {
		UI.disableDetailsNameEdit()

		const name = fd.get('Name') ?? undefined
		if(name instanceof File) { throw new Error('name is a File?') }

		const imageView = document.getElementById('ImageView')
		const imageId = imageView?.getAttribute('data-image-id')
		const imageRev = imageView?.getAttribute('data-image-rev')
		if(imageId === undefined || imageId === null) { throw new Error('imageId invalid') }

		ImageAPI.updateDetails(imageId, imageRev, { name })
			.then(details => {
				if(details === undefined) {
					console.log('No Content from update details - edits will failed')
					return
				}

				UI.setImageDetails(imageId, details)
			})
			.catch(err => {
				UI.showError(err)
			})

	}

	/**
	 * @param {string} query
	 * @param {SearchContext} context
	 * @param {boolean} [immediate]
	 */
	static search(query, context, immediate = false) {
		function _search() {
			if(context.controller !== undefined) { context.controller.abort('outdated') }
			context.controller = new AbortController()

			if(query === '') {
				// not a search
				UI.clearImageGallerySearch()
				return
			}

			ImageAPI.search(query, context)
				.then(results => {
					// console.log('RESULTS for query', query, results)
					UI.updateImageGallerySearch(results.list)

				})
				.catch(err => {
					UI.showError(err)
				})
		}

		if(context.timer !== undefined) {
			window.clearTimeout(context.timer)
			context.timer = undefined
		}

		if(immediate) {
			_search()
			return
		}

		context.timer = window.setTimeout(() => {
			_search()
		}, 500)
	}
}

async function onContentLoadedAsync() {
	console.log('onContentLoaded (🚀)')

	//
	const searchContext = { timer: undefined, controller: undefined }
	const searchElem = document.getElementById('GallerySearch')
	if(!(searchElem instanceof HTMLInputElement)) { throw new Error('search not an input') }
	searchElem?.addEventListener('input', event => {
		const query = searchElem.value
		Handler.search(query, searchContext)
	})
	searchElem.addEventListener('search', event => {
		const query = searchElem.value
		Handler.search(query, searchContext)
	})


	//
	const figureCaptionElem = document.getElementById('FigureCaption')
	figureCaptionElem?.addEventListener('command', event => {
		const { command } = event

		if(command === '--show-details') {
			UI.showDetails(true)
		}
		else if(command === '--hide-details') {
			UI.showDetails(false)
		}
		else if(command === '--toggle-details') {
			UI.toggleDetails()
		}
	})

	//
	const imageViewImage = document.getElementById('ImageViewImage')
	imageViewImage?.addEventListener('error', event => {
		console.log('image load error', event)

		navigation.navigate(document.baseURI)
	})

	//
	const imageNameForm = document.getElementById('ImageNameForm')
	imageNameForm?.addEventListener('command', event => {
		const { command } = event

		if(command === '--edit-image-name') {
			UI.enableDetailsNameEdit()
		}
		else {
			// unknown command
		}
	})

	imageNameForm?.addEventListener('submit', event => {
		const fd = new FormData(event.target)
		console.log('submit', [ ...fd.entries() ])
		Handler.updateDetailsName(fd)
	})
	imageNameForm?.addEventListener('abort', event => {
		console.log('abort')
		// todo return value to is original
		UI.disableDetailsNameEdit()
	})

	const nameInput = document.getElementById('ImageName')
	nameInput?.addEventListener('blur', evnet => {
		console.log('Blur')
		// todo return value to is original
		UI.disableDetailsNameEdit()
	})

	//
	const eventStream = new EventSource('./api/image/events', { })
	eventStream.addEventListener('open', () => {
		console.log('event source open')
	})
	eventStream.addEventListener('error', event => {
		console.log('event source error', event)
	})
	eventStream.addEventListener('message', event => {
		console.log('event source message', event.data)
	})

	//
	navigation.addEventListener('navigate', event => {
		if(!event.canIntercept) { return }
		if(event.downloadRequest) { return }
		// if(e.hashChange) { return }

		const { signal } = event
		const url = new URL(event.destination.url)

		event.intercept({
			async handler() {
				const path = url.href.replace(document.baseURI, './')
				console.log('navigate intercept handler', path)
				Handler.loadFromPath(path)
			}
		})
	})

	navigation.addEventListener('navigatesuccess', event => { })
	navigation.addEventListener('navigateerror', event => { console.log('navigation error', event) })

	//
	// const observer = new ReportingObserver((reports, observer) => {
	// 	for (const report of reports) {
	// 		console.log("Report Type:", report.type)
	// 		console.log("Report Body:", report.body)
	// 		}
	// })
	// observer.observe()

	//
	Handler.loadFromPath(document.URL.replace(document.baseURI, './'))
}

function onContentLoaded() {
	onContentLoadedAsync()
		.catch(e => {
			console.warn(e)
		})
}

(document.readyState === 'loading') ?
	document.addEventListener('DOMContentLoaded', onContentLoaded, { once: true }) :
	onContentLoaded()


globalThis.UI = UI
globalThis.Handler = Handler
globalThis.ImageAPI = ImageAPI