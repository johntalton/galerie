import { TransformStream } from 'node:stream/web'


function* commandHandler(command) {
	const listing = [
		{ id: '08caa5b5-90d0-461e-8735-641d5c1b97b1', url: 'api/image/08caa5b5-90d0-461e-8735-641d5c1b97b1' }
	]

	for(const item of listing) {
		const { url, id } = item

		yield `
			<a data-image-id="${id}" href="image/${encodeURIComponent(id)}" aria-label="Image ${id}">
				<img loading="lazy" alt="" src="${url}/thumbnail/small" />
			</a>
		`
	}

}

export class SSRStream {
	/**
	 * @returns {TransformStream<string, string>}
	 */
	static from() {
		return new TransformStream({
			start(controller) {},
			transform(chunk, controller) {

				// controller.desiredSize
				console.log('SSR Stream Chunk Type', typeof chunk)

				const startIndex = chunk.indexOf('<!--#SSR')
				const endIndex = chunk.indexOf('-->', startIndex)

				if(startIndex === -1) {
					controller.enqueue(chunk)
					return
				}

				if(endIndex === -1) {
					// cache chunk until we find the end
					controller.error('no imple of split command')
					return
				}

				const before = chunk.slice(0, startIndex)
				const command = chunk.slice(startIndex + 8, endIndex)
				const after = chunk.slice(endIndex + 3)
				console.log('SSR Command', command)



				controller.enqueue(before)
				for(const part of commandHandler(command)) {
					controller.enqueue(part)
				}
				controller.enqueue(after)

			},
			flush(controller) {},
			cancel(reason) {}
		})
	}
}