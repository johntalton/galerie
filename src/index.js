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

import { ImageAPI } from './api/api.js'
import { on, router } from './router.js'
import { redirectBuilder } from './util/redirect.js'
import { staticFileBuilder } from './util/static.js'
import { staticByParamBuilder } from './util/static-by-param.js'
import { ThirdParty } from './util/third-party.js'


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
const spaRoot = staticFileBuilder('./public/index.html', { maxAge: 60 })

// SPA
on('GET', '/app', spaRedirect)
on('GET', '/app/', spaRoot)
on('GET', '/app/index.html', spaRoot)
on('GET', '/app/:filename', staticByParamBuilder('./public', { maxAge: 62 }))
on('GET', '/app/icons/:filename', staticByParamBuilder('./public/icons', { maxAge: 63 }))
on('GET', '/app/image/:id', spaRoot)
on('GET', '/app/image/:id/details', spaRoot)

// API
on('QUERY',  '/app/api/image/list', ImageAPI.query)
on('HEAD',   '/app/api/image/list', ImageAPI.listing)
on('GET',    '/app/api/image/list', ImageAPI.listing)
on('GET',    '/app/api/image/:image', ImageAPI.image)
on('GET',    '/app/api/image/:image/thumbnail/:size', ImageAPI.imageThumbnail)
on('DELETE', '/app/api/image/:image', ImageAPI.deactivateImage)
on('GET',    '/app/api/image/:image/details', ImageAPI.details)
on('HEAD',   '/app/api/image/:image/details', ImageAPI.details)
on('PATCH',  '/app/api/image/:image/details', ImageAPI.updateDetails)
on('GET',    '/app/api/image/events', ImageAPI.events)

// Dependencies
on('GET', '/3rd-party/:module/*', ThirdParty.load)

//
const resolver = new Resolver({ maxTimeout: 5000})
console.log(resolver.getServers())
console.log(await resolver.resolve('galerie.internal'))
console.log(await lookup('galerie.internal', { family: 4 }))

//
const config = {
	maintenance_mode: false,
	archive: './archive'
}

//
const server = new H2CoreServer(router, {
	config,
	credentials: [ 'galerie.internal' ],
	ipv6Only: false,
	host: 'galerie.internal',
	port: 9413,
	serverName: 'Galerie/1',
	allowedOrigins: [],
	allowTrace: true
})

server.listen()

process.on('SIGINT', () => {
	if (server.closed) { process.exit(-1) }
	server.close()
})
