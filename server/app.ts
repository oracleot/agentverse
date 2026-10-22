import { randomBytes, timingSafeEqual } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { parseRunInput } from '../shared/trace.ts'
import { RunManager } from './runs.ts'
import { providerInfo, type Provider } from '../shared/providers.ts'
import { modelsFor } from '../shared/models.ts'
import type { Catalogue } from './catalogue.ts'

type Session = { id: string; csrf: string; expires: number }
type RuntimeConfig = { manager: RunManager; model: string; configured: boolean; provider?: Provider; hosts: Set<string>; catalogue?: Pick<Catalogue, 'list'> }

function json(response: ServerResponse, status: number, body: unknown) {
  response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' })
  response.end(JSON.stringify(body))
}

export function createApp({ manager, model, configured, provider = 'openai', hosts, catalogue = { list: async () => modelsFor(provider) } }: RuntimeConfig) {
  const info = providerInfo[provider]
  const sessions = new Map<string, Session>()
  return async (request: IncomingMessage, response: ServerResponse) => {
    const host = request.headers.host || ''
    const origin = request.headers.origin
    const site = request.headers['sec-fetch-site']
    if (!hosts.has(host) || (origin && origin !== `http://${host}`) || (site && site !== 'same-origin' && site !== 'none')) {
      json(response, 403, { error: 'Use the local AgentVerse app to access this runtime.' })
      return
    }
    const url = new URL(request.url || '/', `http://${host}`)
    const cookie = request.headers.cookie?.split(';').map(part => part.trim()).find(part => part.startsWith('agentverse_session='))?.slice('agentverse_session='.length)
    const now = Date.now()
    for (const [id, session] of sessions) if (session.expires < now) sessions.delete(id)
    let session = cookie ? sessions.get(cookie) : undefined
    if (url.pathname === '/api/session' && request.method === 'GET') {
      if (!session) {
        if (sessions.size >= 32) { json(response, 429, { error: 'Too many local sessions. Restart the runtime to clear them.' }); return }
        session = { id: randomBytes(32).toString('hex'), csrf: randomBytes(32).toString('hex'), expires: now + 86_400_000 }
        sessions.set(session.id, session)
      }
      session.expires = now + 86_400_000
      response.setHeader('Set-Cookie', `agentverse_session=${session.id}; HttpOnly; SameSite=Strict; Path=/api; Max-Age=86400`)
      json(response, 200, { csrf: session.csrf, model, configured, provider })
      return
    }
    if (!session) { json(response, 401, { error: 'Reconnect to the local runtime to start a new session.' }); return }
    if (request.method !== 'GET') {
      const token = request.headers['x-csrf-token']
      if (typeof token !== 'string' || Buffer.byteLength(token) !== Buffer.byteLength(session.csrf) || !timingSafeEqual(Buffer.from(token), Buffer.from(session.csrf))) {
        json(response, 403, { error: 'Invalid session token. Reconnect to the runtime.' }); return
      }
    }
    if (url.pathname === '/api/models' && request.method === 'GET') {
      json(response, 200, { models: await catalogue.list(), defaultModel: model })
      return
    }
    if (url.pathname === '/api/runs' && request.method === 'POST') {
      if (!configured) { json(response, 503, { error: `Set ${info.keyVariable} and ${info.modelVariable} in the server .env file, then restart the runtime.` }); return }
      if (!request.headers['content-type']?.startsWith('application/json')) { json(response, 415, { error: 'Expected application/json.' }); return }
      const requestedId = request.headers['x-run-id']
      if (requestedId !== undefined && (typeof requestedId !== 'string' || !/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(requestedId))) { json(response, 400, { error: 'Invalid mission identifier.' }); return }
      const chunks: Buffer[] = []
      let bytes = 0
      try {
        for await (const chunk of request) {
          bytes += Buffer.byteLength(chunk)
          if (bytes > 64_000) { json(response, 413, { error: 'Mission payload is too large.' }); return }
          chunks.push(Buffer.from(chunk))
        }
        const input = parseRunInput(JSON.parse(Buffer.concat(chunks).toString('utf8')))
        const available = new Set((await catalogue.list()).map(option => option.id))
        const unknown = [input.orchestrator.model, ...input.agents.map(agent => agent.model)].find(chosen => chosen && !available.has(chosen))
        if (unknown) { json(response, 400, { error: `${unknown} is not available from ${info.label}. Choose a model from the list.` }); return }
        const run = manager.start(input, session.id, requestedId)
        json(response, 201, { runId: run.id })
      } catch (error) {
        const message = error instanceof SyntaxError ? 'Invalid mission JSON.' : error instanceof Error ? error.message : 'Invalid mission.'
        json(response, message.startsWith('Another mission') ? 409 : 400, { error: message })
      }
      return
    }
    const match = url.pathname.match(/^\/api\/runs\/([\w-]+)(\/events)?$/)
    const run = match ? manager.get(match[1], session.id) : undefined
    if (!run) { json(response, 404, { error: 'Mission not found. Runtime traces are kept in memory until restart.' }); return }
    if (request.method === 'DELETE' && !match![2]) {
      run.controller.abort()
      json(response, 200, { state: run.state })
      return
    }
    if (request.method === 'GET' && !match![2]) {
      json(response, 200, { runId: run.id, state: run.state, events: run.events })
      return
    }
    if (request.method === 'GET' && match![2] === '/events') {
      const after = Number(url.searchParams.get('after') || 0)
      if (!Number.isSafeInteger(after) || after < 0 || after > run.events.length) { json(response, 400, { error: 'Invalid trace cursor.' }); return }
      response.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' })
      for (const event of run.events) if (event.sequence > after) response.write(`id: ${event.sequence}\ndata: ${JSON.stringify(event)}\n\n`)
      if (run.state !== 'running') { response.end(); return }
      const heartbeat = setInterval(() => response.write(': heartbeat\n\n'), 15_000)
      const send = (event: typeof run.events[number]) => {
        if (response.writableLength > 1_000_000) { response.destroy(); return }
        response.write(`id: ${event.sequence}\ndata: ${JSON.stringify(event)}\n\n`)
        if (run.state !== 'running') response.end()
      }
      run.listeners.add(send)
      response.on('close', () => { clearInterval(heartbeat); run.listeners.delete(send) })
      return
    }
    json(response, 405, { error: 'Method not allowed.' })
  }
}
