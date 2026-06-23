// https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/MIME_types/Common_types
// https://www.iana.org/assignments/media-types/media-types.xhtml
// https://mimetype.io/all-types

// optimized for https://httpwg.org/specs/rfc9204.html#static-table

import {
	CONTENT_TYPE_HTML,
	CONTENT_TYPE_JS,
	CONTENT_TYPE_JSON,
	CONTENT_TYPE_TEXT,
	CONTENT_TYPE_XML,
	CONTENT_TYPE_YAML,

	MIME_TYPE_JPEG,
	MIME_TYPE_PNG,
	MIME_TYPE_WEBP
} from '@johntalton/http-util/headers'

export const CONTENT_TYPE_MAP = new Map([
	[ '.html', CONTENT_TYPE_HTML ],
	[ '.htm',  CONTENT_TYPE_HTML ],
	[ '.css',  'text/css; charset=utf-8' ],
	[ '.js',   CONTENT_TYPE_JS ],
	[ '.csv',  'text/csv' ],
	[ '.md',   'text/markdown' ],
	[ '.txt',  CONTENT_TYPE_TEXT ],
	[ '.yaml', CONTENT_TYPE_YAML ],

	[ '.json', CONTENT_TYPE_JSON],
	[ '.wasm', 'application/wasm' ],
	[ '.xml',  CONTENT_TYPE_XML ],
	[ '.xsd',  CONTENT_TYPE_XML ],
	[ '.xsl',  CONTENT_TYPE_XML ],
	[ '.xslt', CONTENT_TYPE_XML ],
	[ '.pdf',  'application/pdf' ],

	[ '.svg',  'image/svg+xml' ],
	[ '.tif',  'image/tiff' ],
	[ '.tiff', 'image/tiff' ],
	[ '.jpg',  MIME_TYPE_JPEG ],
	[ '.jpeg', MIME_TYPE_JPEG ],
	[ '.png',  MIME_TYPE_PNG ],
	[ '.webp', MIME_TYPE_WEBP ],
	[ '.gif',  'image/gif' ],
	[ '.tif',  'image/tiff' ],
	[ '.tiff', 'image/tiff' ],

	[ '.mp3',  'audio/mpeg' ],
	[ '.mpeg', 'audio/mpeg' ],
	[ '.flac', 'audio/flac' ],
	[ '.ogg',  'audio/ogg' ],
	[ '.mp4',  'video/mp4' ],
	[ '.mov',  'video/quicktime' ],

	[ '.otf',  'font/otf' ],
	[ '.ttf',  'font/ttf' ],
	[ '.woff', 'font/woff' ],
	[ '.wof2', 'font/woff2' ],

	[ '.gz',  'application/gzip' ],
	[ '.zip', 'application/zip' ]
])
