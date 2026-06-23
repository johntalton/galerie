/** biome-ignore-all lint/complexity/noStaticOnlyClass: stream builder */
/** biome-ignore-all lint/suspicious/noVar: makes life easier> */

import { ReadableStream } from 'node:stream/web'

export class JSONReadableStream {
	/**
	 * @param {Record<string, any>} header
	 * @param {IterableIterator<any>} list
	 */
	static from(header, list, listKey = 'list') {
    let first = true

		return new ReadableStream({
			async start(controller) {
        let firstHeader = true

				controller.enqueue('{')
				for(const [ key, value ] of Object.entries(header)) {
          if(!firstHeader) {
            controller.enqueue(',')
          }
          firstHeader = false
					controller.enqueue(`"${key}":${JSON.stringify(value)}`)
				}
        controller.enqueue(',')
				controller.enqueue(`"${listKey}":[`)
			},
			async pull(controller) {
        const { value, done } = await list.next()
        if(done) {
          controller.enqueue(']}')
          controller.close()
        }
        else {
          if(!first) { controller.enqueue(',') }
          first = false
          controller.enqueue(JSON.stringify(value))
        }
      }
			// cancel(reason) {}
		})
	}
}

