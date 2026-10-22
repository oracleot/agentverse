import { randomBytes, timingSafeEqual } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { parseRunInput, type LiveDraft } from '../shared/trace.ts'
import { buildDeadline, RunManager } from './runs.ts'
import { providerInfo, type Provider } from '../shared/providers.ts'
import { modelsFor, starterModel } from '../shared/models.ts'
import type { Catalogue } from './catalogue.ts'
import type { Generator } from './responses.ts'
import { createMeter, priceList } from './meter.ts'
import { copyWorkspace, storeWorkspace, toolsFor, type Workspace } from './tools.ts'
import { workspaceLimits } from '../shared/workspace.ts'

/** A key the user entered in the app. It lives only in this server's memory, with the session. */
export type SessionKey = { provider: Provider; apiKey: string }
/** `workspace` is the folder the user chose in the app, kept in a temporary folder until the session ends. */
type Session = { id: string; csrf: string; expires: number; key?: SessionKey; workspace?: Workspace }
type RuntimeConfig = {
  manager: RunManager; model: string; configured: boolean; provider?: Provider; hosts: Set<string>
  /** Models for the `.env` provider; `catalogues` covers a provider chosen with a session key. */
  catalogue?: Pick<Catalogue, 'list'>; catalogues?: Partial<Record<Provider, Pick<Catalogue, 'list'>>>
  /** Builds a model client for a session's own key. Without it, keys cannot be entered. */
  connect?: (key: SessionKey) => Generator
}

function json(response: ServerResponse, status: number, body: unknown) {
  response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' })
  response.end(JSON.stringify(body))
}

/** Reads a small JSON body, or answers with an error and returns undefined. */
async function readJson(request: IncomingMessage, response: ServerResponse, limit: number): Promise<unknown> {
  if (!request.headers['content-type']?.startsWith('application/json')) { json(response, 415, { error: 'Expected application/json.' }); return undefined }
  const chunks: Buffer[] = []
  let bytes = 0
  for await (const chunk of request) {
    bytes += Buffer.byteLength(chunk)
    if (bytes > limit) { json(response, 413, { error: 'Request payload is too large.' }); return undefined }
    chunks.push(Buffer.from(chunk))
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')) } catch { json(response, 400, { error: 'Invalid JSON.' }); return undefined }
}

export function createApp({ manager, model, configured, provider = 'openai', hosts, catalogue = { list: async () => modelsFor(provider) }, catalogues = {}, connect }: RuntimeConfig) {
  const sessions = new Map<string, Session>()
  /** The provider, default model and models a session's missions use: its own key's, or the `.env` configuration. */
  const effective = (session: Session) => {
    const chosen = session.key?.provider ?? provider
    return {
      provider: chosen,
      model: session.key ? (chosen === provider && model ? model : starterModel) : model,
      configured: Boolean(session.key) || configured,
      catalogue: chosen === provider ? catalogue : catalogues[chosen] ?? { list: async () => modelsFor(chosen) },
    }
  }
  const describe = (session: Session) => {
    const { provider, model, configured } = effective(session)
    return { csrf: session.csrf, model, configured, provider, byok: Boolean(session.key), keyEntry: Boolean(connect), workspace: session.workspace ? { name: session.workspace.name, files: session.workspace.files } : null }
  }
  const handle = async (request: IncomingMessage, response: ServerResponse) => {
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
    for (const [id, session] of sessions) if (session.expires < now) { void session.workspace?.dispose(); sessions.delete(id) }
    let session = cookie ? sessions.get(cookie) : undefined
    if (url.pathname === '/api/session' && request.method === 'GET') {
      if (!session) {
        if (sessions.size >= 32) { json(response, 429, { error: 'Too many local sessions. Restart the runtime to clear them.' }); return }
        session = { id: randomBytes(32).toString('hex'), csrf: randomBytes(32).toString('hex'), expires: now + 86_400_000 }
        sessions.set(session.id, session)
      }
      session.expires = now + 86_400_000
      response.setHeader('Set-Cookie', `agentverse_session=${session.id}; HttpOnly; SameSite=Strict; Path=/api; Max-Age=86400`)
      json(response, 200, describe(session))
      return
    }
    if (!session) { json(response, 401, { error: 'Reconnect to the local runtime to start a new session.' }); return }
    if (request.method !== 'GET') {
      const token = request.headers['x-csrf-token']
      if (typeof token !== 'string' || Buffer.byteLength(token) !== Buffer.byteLength(session.csrf) || !timingSafeEqual(Buffer.from(token), Buffer.from(session.csrf))) {
        json(response, 403, { error: 'Invalid session token. Reconnect to the runtime.' }); return
      }
    }
    const active = effective(session)
    const info = providerInfo[active.provider]
    if (url.pathname === '/api/models' && request.method === 'GET') {
      json(response, 200, { models: await active.catalogue.list(), defaultModel: active.model })
      return
    }
    const running = [...manager.runs.values()].some(run => run.owner === session.id && run.state === 'running')
    if (url.pathname === '/api/workspace') {
      if (running) { json(response, 409, { error: 'Wait for the mission to finish before changing the workspace.' }); return }
      if (request.method === 'DELETE') { await session.workspace?.dispose(); delete session.workspace; json(response, 200, describe(session)); return }
      if (request.method !== 'PUT') { json(response, 405, { error: 'Method not allowed.' }); return }
      // Text files plus JSON escaping of up to 20 MB of content.
      const body = await readJson(request, response, workspaceLimits.bytes * 1.5) as Record<string, unknown> | undefined
      if (body === undefined) return
      const name = typeof body?.name === 'string' ? body.name.trim().replace(/[^\w .@()+-]/g, '').slice(0, workspaceLimits.name) : ''
      // An empty list starts a new project in an empty folder.
      if (!name || !Array.isArray(body.files) || body.files.length > workspaceLimits.files * 2) { json(response, 400, { error: 'Choose a folder.' }); return }
      try {
        const stored = await storeWorkspace(name, body.files)
        if (!stored.files && body.files.length) { await stored.dispose(); json(response, 400, { error: 'That folder has no text files the agents can read. To start a new project, choose an empty folder.' }); return }
        await session.workspace?.dispose()
        session.workspace = stored
        json(response, 200, describe(session))
      } catch (error) {
        json(response, 400, { error: error instanceof Error ? error.message : 'The folder could not be stored.' })
      }
      return
    }
    if (url.pathname === '/api/key') {
      if (running) { json(response, 409, { error: 'Wait for the mission to finish before changing the key.' }); return }
      if (request.method === 'DELETE') { delete session.key; json(response, 200, describe(session)); return }
      if (request.method !== 'PUT') { json(response, 405, { error: 'Method not allowed.' }); return }
      if (!connect) { json(response, 404, { error: 'This runtime does not accept keys from the app.' }); return }
      const body = await readJson(request, response, 4_000) as Record<string, unknown> | undefined
      if (body === undefined) return
      const chosen = body?.provider
      if (chosen !== 'openai' && chosen !== 'openrouter') { json(response, 400, { error: 'Choose OpenAI or OpenRouter.' }); return }
      if (typeof body.apiKey !== 'string' || !/^[\x21-\x7e]{20,300}$/.test(body.apiKey.trim())) { json(response, 400, { error: `That does not look like a ${providerInfo[chosen].label} API key.` }); return }
      session.key = { provider: chosen, apiKey: body.apiKey.trim() }
      json(response, 200, describe(session))
      return
    }
    if (url.pathname === '/api/runs' && request.method === 'POST') {
      if (!active.configured) { json(response, 503, { error: `Enter an API key in the app, or set ${info.keyVariable} and ${info.modelVariable} in the server .env file and restart the runtime.` }); return }
      const requestedId = request.headers['x-run-id']
      if (requestedId !== undefined && (typeof requestedId !== 'string' || !/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(requestedId))) { json(response, 400, { error: 'Invalid mission identifier.' }); return }
      const body = await readJson(request, response, 64_000)
      if (body === undefined) return
      try {
        const input = parseRunInput(body)
        const models = await active.catalogue.list()
        const available = new Set(models.map(option => option.id))
        const chosen = [input.orchestrator.model, ...input.agents.map(agent => agent.model)]
        const unknown = chosen.find(id => id && !available.has(id))
        if (unknown) { json(response, 400, { error: `${unknown} is not available from ${info.label}. Choose a model from the list.` }); return }
        const price = priceList(models)
        const unpriced = input.budget !== undefined && [...new Set(chosen.map(id => id || active.model))].find(id => !price(id))
        if (unpriced) { json(response, 400, { error: `No price is known for ${unpriced}, so a budget cannot be enforced. Choose a listed model or remove the budget.` }); return }
        const key = session.key && connect ? session.key : undefined
        const run = manager.start(input, session.id, requestedId, {
          ...(key ? { generate: connect!(key), secret: key.apiKey } : {}),
          meter: createMeter({ price, defaultModel: active.model, budget: input.budget }),
          ...(session.workspace && input.agents.some(agent => toolsFor(agent.tools).length) ? { openWorkspace: () => copyWorkspace(session.workspace!) } : {}),
          ...(session.workspace && input.agents.some(agent => toolsFor(agent.tools).some(tool => tool.risk === 'write')) ? { deadline: buildDeadline } : {}),
        })
        json(response, 201, { runId: run.id })
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Invalid mission.'
        json(response, message.startsWith('Another mission') ? 409 : 400, { error: message })
      }
      return
    }
    const approval = url.pathname.match(/^\/api\/runs\/([\w-]+)\/approvals\/([\w-]+)$/)
    if (approval && request.method === 'POST') {
      const run = manager.get(approval[1], session.id)
      const settle = run?.approvals.get(approval[2])
      if (!settle) { json(response, 404, { error: 'This request is no longer waiting for approval.' }); return }
      const body = await readJson(request, response, 1_000) as Record<string, unknown> | undefined
      if (body === undefined) return
      if (typeof body?.approved !== 'boolean') { json(response, 400, { error: 'Expected approved: true or false.' }); return }
      settle(body.approved)
      json(response, 200, { approved: body.approved })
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
      json(response, 200, { runId: run.id, state: run.state, events: run.events, input: run.input })
      return
    }
    if (request.method === 'GET' && match![2] === '/events') {
      const after = Number(url.searchParams.get('after') || 0)
      if (!Number.isSafeInteger(after) || after < 0 || after > run.events.length) { json(response, 400, { error: 'Invalid trace cursor.' }); return }
      response.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' })
      for (const event of run.events) if (event.sequence > after) response.write(`id: ${event.sequence}\ndata: ${JSON.stringify(event)}\n\n`)
      if (run.state !== 'running') { response.end(); return }
      // Drafts are not numbered: send what each agent has written so far, then each update.
      const sendDraft = (draft: LiveDraft) => { if (response.writableLength <= 1_000_000) response.write(`event: draft\ndata: ${JSON.stringify(draft)}\n\n`) }
      for (const [agentId, text] of run.drafts) sendDraft({ agentId, text, append: false })
      run.draftListeners.add(sendDraft)
      const heartbeat = setInterval(() => response.write(': heartbeat\n\n'), 15_000)
      const send = (event: typeof run.events[number]) => {
        if (response.writableLength > 1_000_000) { response.destroy(); return }
        response.write(`id: ${event.sequence}\ndata: ${JSON.stringify(event)}\n\n`)
        if (run.state !== 'running') response.end()
      }
      run.listeners.add(send)
      response.on('close', () => { clearInterval(heartbeat); run.listeners.delete(send); run.draftListeners.delete(sendDraft) })
      return
    }
    json(response, 405, { error: 'Method not allowed.' })
  }
  /** Deletes every session's uploaded folder, for shutdown. */
  const dispose = () => Promise.all([...sessions.values()].map(session => session.workspace?.dispose()))
  return Object.assign(handle, { dispose })
}
