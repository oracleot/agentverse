import type { IncomingMessage, ServerResponse } from 'node:http'
import { hostedOrigins } from './config.ts'
import { createRuntime } from './setup.ts'
import { createMissions } from './missions.ts'
import * as blobs from './blobs.ts'

/**
 * The runtime as a Vercel function. Nitro (nitro.config.ts) routes /api/** here as a Node handler.
 * The runtime is built on first use, so a configuration error is logged and answered with 500.
 */
let runtime: ReturnType<typeof createRuntime> | undefined
export default async function handler(request: IncomingMessage, response: ServerResponse) {
  try {
    runtime ??= createRuntime(process.env, hostedOrigins(process.env), true, createMissions, blobs)
    await runtime.app(request, response)
  } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    if (!response.headersSent) response.writeHead(500, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
    response.end(response.headersSent ? undefined : JSON.stringify({ error: 'The hosted runtime is not configured correctly.' }))
  }
}
