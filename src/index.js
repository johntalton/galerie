import { lookup, Resolver } from 'node:dns/promises'
import process from 'node:process'
//

// import { context, trace } from '@opentelemetry/api'
// import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node'
// import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-http'
// import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http'
// import {
//   ConsoleMetricExporter,
// 	PeriodicExportingMetricReader,
// } from '@opentelemetry/sdk-metrics'
// import { NodeSDK } from '@opentelemetry/sdk-node'
// import { ConsoleSpanExporter } from '@opentelemetry/sdk-trace-node'

//

import { H2CoreServer } from '@johntalton/http-core'
import {
	ContentSecurityPolicy,
	MIME_TYPE_JSON,
	MIME_TYPE_JSON_MERGE_PATCH,
	MIME_TYPE_JSON_PATCH,
	ReportingEndpoints,
	SEC_FETCH_DEST_DOCUMENT,
	SEC_FETCH_DEST_IMAGE,
	SEC_FETCH_DEST_SCRIPT,
	SEC_FETCH_DEST_STYLE
} from '@johntalton/http-util'

import { ImageAPI } from './api/api.js'
// import { on, router } from './router.js'
import { on, router } from './router-sherpa.js'
import { redirectBuilder } from './util/redirect.js'
import { internalStaticFileBuilder } from './util/static.js'
import { staticByParamBuilder } from './util/static-by-param.js'
import { ThirdParty } from './util/third-party.js'
import { ReportingEndpoint } from './api/reporting.js'
import { Preflight } from './util/preflight.js'
// import { pickRoute } from './util/pick-route.js'
// import { buildSSR } from './util/server-side-render.js'


//
// const traceExporter = new OTLPTraceExporter({ url: 'http://localhost:4318/v1/traces' })
// const metricExporter = new OTLPMetricExporter({ url: 'http://localhost:4318/v1/metrics' })

// const sdk = new NodeSDK({
//   // traceExporter: new ConsoleSpanExporter(),
//   // instrumentations: [getNodeAutoInstrumentations()],
// 	// traceExporter: new ConsoleSpanExporter(),
// 	traceExporter,

//   metricReader: new PeriodicExportingMetricReader({
//   //   exporter: new ConsoleMetricExporter(),
// 		exporter: metricExporter,
//   }),
//   instrumentations: [getNodeAutoInstrumentations()],
// })

// sdk.start()

// const tracer = trace.getTracer('http2-custom-tracer')

// const span = tracer.startSpan('http2.request')
// span.setAttributes({
// 	'http.method': headers[':method'],
// 	'http.target': headers[':path'],
// })
// span.end()


//
const spaRedirect = redirectBuilder('/app/')
const spaRoot = internalStaticFileBuilder('./public/index.html', {
	cacheControl: { maxAge: 60 },
	resourceIsolationPolicy: { allowDirect: true, supportedDestination: [ SEC_FETCH_DEST_DOCUMENT ] },
	context: {
		// acceptClientHints: [ 'Sec-CH-Prefers-Color-Scheme', 'Save-Data' ],
		policy: {
			reportingEndpoints: {
				name: ReportingEndpoints.name('reporting'),
				url: '/reporting'
			},
			// permissions: {
			// 	directive: 'cross-origin-isolated',
			// 	allowList: '*',
			// 	reportOnly: true
			// },
			// integrity: {
			// 	endpoints: ReportingEndpoints.name('reporting'),
			// 	blockedDestinations: [ 'script', 'style' ],
			// 	sources: 'inline',
			// 	reportOnly: false
			// },
			CSP: {
				baseUri: 'self',
				defaultSrc: 'self',
				connectSrc: ContentSecurityPolicy.host('https://galerie.internal:9413'),
				scriptSrc: [
					'self',
					'sha256-ZPz40KkPtXRwfruJ32ezgnmAAAY9sNNH1ZBQbHMzMb4=', // importmap
					// openssl dgst -sha256 -binary public/index.js | openssl base64
				],
				reportTo: ReportingEndpoints.name('reporting')
			},
			// COEP: {
			// 	directive: 'require-corp',
			// 	reportTo: ReportingEndpoints.name('reporting')
			// },
			// CORP: 'same-origin'
		}
	}
})

// Well Known
on('GET', '/.well-known/webauthn', internalStaticFileBuilder(
	'./well-known/webauthn', {
	cacheControl: { maxAge: 100 },
	resourceIsolationPolicy: {
		supportedDestination: [SEC_FETCH_DEST_DOCUMENT ],
		allowDirect: true
	},
	contentTypeOverride: 'application/json'
	}
))

// Reporting Endpoints
on('POST', '/reporting', ReportingEndpoint.build())

// SPA
on('GET', '/app', spaRedirect)
on('GET', '/app/', spaRoot)
on('GET', '/app/index.html', spaRoot)
on('GET', '/app/:filename', staticByParamBuilder('./public', { maxAge: 62 }, { supportedDestination: [ SEC_FETCH_DEST_SCRIPT, SEC_FETCH_DEST_STYLE ] }))
on('GET', '/app/favicon.svg', internalStaticFileBuilder('./public/favicon.svg', { cacheControl: { maxAge: 100 }, resourceIsolationPolicy: { supportedDestination: [ SEC_FETCH_DEST_IMAGE ] } }))
on('GET', '/app/icons/:filename', staticByParamBuilder('./public/icons', { maxAge: 63 }, { supportedDestination: [ SEC_FETCH_DEST_IMAGE ] }))
on('GET', '/app/image/:id', spaRoot)
on('GET', '/app/image/:id/details', spaRoot)

// API
on('OPTIONS', '/app/api/image/list', Preflight.build({
	methods: [ 'QUERY', 'GET', 'HEAD' ],
	supportedQueryTypes: [ MIME_TYPE_JSON ]
}))
on('QUERY',   '/app/api/image/list', ImageAPI.query)
on('HEAD',    '/app/api/image/list', ImageAPI.listing)
on('GET',     '/app/api/image/list', ImageAPI.listing)
// on('GET',  '/app/api/image/list', redirectBuilder('/app/', 'temporary-redirect'))
//
on('OPTIONS', '/app/api/image/:image', Preflight.build({
	methods: [ 'GET', 'DELETE' ]
}))
on('GET',     '/app/api/image/:image', ImageAPI.image)
on('DELETE',  '/app/api/image/:image', ImageAPI.deactivateImage)
//
on('GET',     '/app/api/image/:image/thumbnail/:size', ImageAPI.imageThumbnail)
//
on('OPTIONS', '/app/api/image/:image/details', Preflight.build({
	methods: [ 'GET', 'HEAD', 'PATCH' ],
	supportedTypes: { patch: [
		MIME_TYPE_JSON,
		MIME_TYPE_JSON_MERGE_PATCH,
		MIME_TYPE_JSON_PATCH ] }
}))
on('GET',     '/app/api/image/:image/details', ImageAPI.details)
on('HEAD',    '/app/api/image/:image/details', ImageAPI.details)
on('PATCH',   '/app/api/image/:image/details', ImageAPI.updateDetails)
//
on('GET',     '/app/api/image/events', ImageAPI.events)

// Mixed
// on('GET', '/app/', pickRoute([
// 	{ types: 'application/json', route: ImageAPI.listing },
// 	{ types: 'text/html', route: buildSSR('./public/index.html') },
// ]))

// Dependencies
on('GET', '/3rd-party/:module/*', ThirdParty.load)

//
const resolver = new Resolver({ maxTimeout: 1000 })
console.log('DNS resolvers:', resolver.getServers())
console.log('Host resolve', await resolver.resolve('galerie.internal'))
console.log('Host lookup', await lookup('galerie.internal', { family: 4 }))

//
const storage = undefined

//
const config = {
	maintenance_mode: false,
	archive: './archive',
	storage
}

//
const server = new H2CoreServer(router, {
	debug: false,
	config,
	credentials: [ 'galerie.internal' ],
	ipv6Only: false,
	host: 'galerie.internal',
	port: 9413,
	serverName: 'Galerie/1',
	allowedOrigins: [ ],
	allowTrace: true
})

server.listen()

process.on('SIGINT', () => {
	console.log('SIGINT')
	if (server.closed) { process.exit(-1) }
	server.close()
})
