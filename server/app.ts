import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { parseRunInput, type LiveDraft } from '../shared/trace.ts'
import { buildDeadline, missionDeadline, RunManager } from './runs.ts'
import { providerInfo, type Provider } from '../shared/providers.ts'
import { modelsFor, starterModel } from '../shared/models.ts'
import type { Catalogue } from './catalogue.ts'
import type { Generator } from './responses.ts'
import { createMeter, priceList } from './meter.ts'
import { copyWorkspace, storeWorkspace, toolsFor, type Workspace } from './tools.ts'
import { workspaceLimits } from '../shared/workspace.ts'
import { memoryStore, type Store } from './store.ts'
import { createSealer, type Sealer } from './seal.ts'
import { accessAttempts, checkCode, usableCode, type AccessCode } from './access.ts'
import type { Missions } from './missions.ts'
import type * as Blobs from './blobs.ts'

/** Hosted workspace storage (blobs.ts), passed in so tests can replace it. */
export type WorkspaceBlobs = Pick<typeof Blobs, 'signUpload' | 'acceptUpload' | 'touchWorkspace' | 'deleteWorkspace' | 'sweep'>

/** A key the user entered in the app. It is saved with the session only in sealed (encrypted) form. */
export type SessionKey = { provider: Provider; apiKey: string }
/** What the store keeps for a browser. `key.sealed` is the session's own API key, encrypted; `access` is the hash of the access code it entered. */
type Session = { id: string; csrf: string; expires: number; key?: { provider: Provider; sealed: string }; access?: string; workspace?: Blobs.StoredWorkspace }
/**
 * Requests one address may make per minute when `limitRequests` is on. A person using the app makes a few a
 * minute, plus one per approval and stream reconnect; this leaves room for several people behind one address.
 */
export const requestLimit = { perMinute: 120 }
/** How long a session lasts after its browser last connected. */
const sessionSeconds = 86_400
type RuntimeConfig = {
  manager: RunManager; model: string; configured: boolean; provider?: Provider
  /** Origins the app is served from, such as `http://127.0.0.1:5173` or `https://agentverse.vercel.app`. Requests from anywhere else are refused. */
  origins: Set<string>
  /** Where sessions are kept: memory by default, Redis when hosted. `sealer` encrypts the API keys saved with them. */
  store?: Store; sealer?: Sealer
  /** Require an access code (see access.ts) before anything but connecting. The hosted runtime always does. */
  access?: boolean
  /** Cap requests per address (`requestLimit`). The hosted runtime does, so no one can run up Redis, Blob or function use. */
  limitRequests?: boolean
  /** Hosted: missions run as workflows (missions.ts) instead of in `manager`, and uploaded folders are kept in Blob (`blobs`). */
  missions?: Missions; blobs?: WorkspaceBlobs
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

export function createApp({ manager, model, configured, provider = 'openai', origins, store = memoryStore(), sealer = createSealer(), access = false, limitRequests = false, missions, blobs, catalogue = { list: async () => modelsFor(provider) }, catalogues = {}, connect }: RuntimeConfig) {
  /** The origin each allowed Host belongs to, so a request's Origin can be checked against its Host. */
  const allowed = new Map([...origins].map(origin => [new URL(origin).host, new URL(origin).origin]))
  /**
   * Locally, uploaded folders stay in this process's temporary folder, by session, until the session expires.
   * Hosted, a session's requests can reach different instances, so the folder is kept in Blob and the session
   * records it (`session.workspace`).
   */
  const workspaces = new Map<string, { workspace: Workspace; expires: number }>()
  const save = (session: Session) => store.set(`session:${session.id}`, session, (session.expires - Date.now()) / 1000)
  /** The session's own key, decrypted for this request. */
  const keyOf = (session: Session): SessionKey | undefined => {
    const apiKey = session.key && sealer.open(session.key.sealed)
    return session.key && apiKey ? { provider: session.key.provider, apiKey } : undefined
  }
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
  /** `access` is absent when no code is needed; otherwise whether this session has entered a usable one, and whose it is. */
  const describe = (session: Session, code?: AccessCode) => {
    const { provider, model, configured } = effective(session)
    const workspace = blobs ? session.workspace : workspaces.get(session.id)?.workspace
    return { csrf: session.csrf, model, configured, provider, byok: Boolean(session.key), keyEntry: Boolean(connect), workspace: workspace ? { name: workspace.name, files: workspace.files } : null, ...(blobs ? { upload: 'blob' } : {}), ...(access ? { access: code ? 'granted' : 'required', accessLabel: code?.label } : {}) }
  }
  /** The caller's address, for throttling wrong codes. Vercel sets x-real-ip; locally it is the socket's. */
  const addressOf = (request: IncomingMessage) => {
    const forwarded = request.headers['x-real-ip'] ?? request.headers['x-forwarded-for']
    return (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(',')[0].trim() || request.socket?.remoteAddress || 'unknown'
  }
  const handle = async (request: IncomingMessage, response: ServerResponse) => {
    const host = request.headers.host || ''
    const expected = allowed.get(host)
    const origin = request.headers.origin
    const site = request.headers['sec-fetch-site']
    if (!expected || (origin && origin !== expected) || (site && site !== 'same-origin' && site !== 'none')) {
      json(response, 403, { error: 'Use the AgentVerse app to access this runtime.' })
      return
    }
    if (limitRequests && await store.increment(`rate:${addressOf(request)}:${Math.floor(Date.now() / 60_000)}`, 60) > requestLimit.perMinute) {
      response.setHeader('Retry-After', '60')
      json(response, 429, { error: 'Too many requests from this address. Wait a minute and try again.' })
      return
    }
    const url = new URL(request.url || '/', expected)
    const cookie = request.headers.cookie?.split(';').map(part => part.trim()).find(part => part.startsWith('agentverse_session='))?.slice('agentverse_session='.length)
    const now = Date.now()
    for (const [id, entry] of workspaces) if (entry.expires < now) { void entry.workspace.dispose(); workspaces.delete(id) }
    let session = cookie && /^[\da-f]{64}$/.test(cookie) ? await store.get<Session>(`session:${cookie}`) : undefined
    // A key sealed under another secret (after the secret changed) cannot be used: forget it.
    if (session?.key && !keyOf(session)) { delete session.key; await save(session) }
    // The session's access code is checked on every request, so a revoked or expired code stops working at once.
    let code = access && session?.access ? await usableCode(store, session.access) : undefined
    if (session?.access && access && !code) { delete session.access; await save(session) }
    if (url.pathname === '/api/session' && request.method === 'GET') {
      if (!session) {
        if (store.size && store.size('session:') >= 32) { json(response, 429, { error: 'Too many local sessions. Restart the runtime to clear them.' }); return }
        session = { id: randomBytes(32).toString('hex'), csrf: randomBytes(32).toString('hex'), expires: now }
      }
      session.expires = now + sessionSeconds * 1000
      await save(session)
      const kept = workspaces.get(session.id)
      if (kept) kept.expires = session.expires
      if (blobs) {
        if (session.workspace) await blobs.touchWorkspace(store, session.id, session.workspace.id)
        await blobs.sweep(store).catch(error => console.error('Blob sweep failed:', error instanceof Error ? error.message : error))
      }
      response.setHeader('Set-Cookie', `agentverse_session=${session.id}; HttpOnly; SameSite=Strict; Path=/api; Max-Age=${sessionSeconds}${expected.startsWith('https:') ? '; Secure' : ''}`)
      json(response, 200, describe(session, code))
      return
    }
    if (!session) { json(response, 401, { error: 'Reconnect to the runtime to start a new session.' }); return }
    if (request.method !== 'GET') {
      const token = request.headers['x-csrf-token']
      if (typeof token !== 'string' || Buffer.byteLength(token) !== Buffer.byteLength(session.csrf) || !timingSafeEqual(Buffer.from(token), Buffer.from(session.csrf))) {
        json(response, 403, { error: 'Invalid session token. Reconnect to the runtime.' }); return
      }
    }
    if (url.pathname === '/api/access' && access) {
      if (request.method !== 'POST') { json(response, 405, { error: 'Method not allowed.' }); return }
      const failures = `access:failures:${addressOf(request)}`
      if ((await store.get<number>(failures) ?? 0) >= accessAttempts.limit) { json(response, 429, { error: 'Too many wrong access codes. Try again in 15 minutes.' }); return }
      const body = await readJson(request, response, 1_000) as Record<string, unknown> | undefined
      if (body === undefined) return
      const checked = await checkCode(store, body?.code)
      if (!checked) { await store.increment(failures, accessAttempts.seconds); json(response, 403, { error: 'That access code is not valid. Check it and try again.' }); return }
      session.access = checked.hash
      code = checked.record
      await save(session)
      json(response, 200, describe(session, code))
      return
    }
    if (access && !code) { json(response, 401, { error: 'Enter your access code to use Live.', access: 'required' }); return }
    const active = effective(session)
    const info = providerInfo[active.provider]
    if (url.pathname === '/api/models' && request.method === 'GET') {
      json(response, 200, { models: await active.catalogue.list(), defaultModel: active.model })
      return
    }
    const running = missions ? await missions.running(session.id) : [...manager.runs.values()].some(run => run.owner === session.id && run.state === 'running')
    if (url.pathname === '/api/workspace/upload' && blobs) {
      if (request.method !== 'POST') { json(response, 405, { error: 'Method not allowed.' }); return }
      if (running) { json(response, 409, { error: 'Wait for the mission to finish before changing the workspace.' }); return }
      const body = await readJson(request, response, 4_000)
      if (body === undefined) return
      try { json(response, 200, await blobs.signUpload(request, body as Parameters<WorkspaceBlobs['signUpload']>[1], store, session.id)) } catch (error) { json(response, 400, { error: error instanceof Error ? error.message : 'The upload could not be prepared.' }) }
      return
    }
    if (url.pathname === '/api/workspace' && blobs) {
      if (running) { json(response, 409, { error: 'Wait for the mission to finish before changing the workspace.' }); return }
      if (request.method !== 'PUT' && request.method !== 'DELETE') { json(response, 405, { error: 'Method not allowed.' }); return }
      // The folder itself went straight to Blob (`/api/workspace/upload`); this names the upload to keep.
      const body = request.method === 'PUT' ? await readJson(request, response, 1_000) as Record<string, unknown> | undefined : {}
      if (body === undefined) return
      const name = typeof body?.name === 'string' ? body.name.trim().replace(/[^\w .@()+-]/g, '').slice(0, workspaceLimits.name) : ''
      if (request.method === 'PUT' && !name) { json(response, 400, { error: 'Choose a folder.' }); return }
      try {
        const stored = request.method === 'PUT' ? await blobs.acceptUpload(store, session.id, body.upload, name) : undefined
        if (session.workspace) await blobs.deleteWorkspace(store, session.workspace.id)
        session.workspace = stored
        if (!stored) delete session.workspace
        await save(session)
        json(response, 200, describe(session, code))
      } catch (error) {
        json(response, 400, { error: error instanceof Error ? error.message : 'The folder could not be stored.' })
      }
      return
    }
    if (url.pathname === '/api/workspace') {
      if (running) { json(response, 409, { error: 'Wait for the mission to finish before changing the workspace.' }); return }
      if (request.method === 'DELETE') { await workspaces.get(session.id)?.workspace.dispose(); workspaces.delete(session.id); json(response, 200, describe(session, code)); return }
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
        await workspaces.get(session.id)?.workspace.dispose()
        workspaces.set(session.id, { workspace: stored, expires: session.expires })
        json(response, 200, describe(session, code))
      } catch (error) {
        json(response, 400, { error: error instanceof Error ? error.message : 'The folder could not be stored.' })
      }
      return
    }
    if (url.pathname === '/api/key') {
      if (running) { json(response, 409, { error: 'Wait for the mission to finish before changing the key.' }); return }
      if (request.method === 'DELETE') { delete session.key; await save(session); json(response, 200, describe(session, code)); return }
      if (request.method !== 'PUT') { json(response, 405, { error: 'Method not allowed.' }); return }
      if (!connect) { json(response, 404, { error: 'This runtime does not accept keys from the app.' }); return }
      const body = await readJson(request, response, 4_000) as Record<string, unknown> | undefined
      if (body === undefined) return
      const chosen = body?.provider
      if (chosen !== 'openai' && chosen !== 'openrouter') { json(response, 400, { error: 'Choose OpenAI or OpenRouter.' }); return }
      if (typeof body.apiKey !== 'string' || !/^[\x21-\x7e]{20,300}$/.test(body.apiKey.trim())) { json(response, 400, { error: `That does not look like a ${providerInfo[chosen].label} API key.` }); return }
      session.key = { provider: chosen, sealed: sealer.seal(body.apiKey.trim()) }
      await save(session)
      json(response, 200, describe(session, code))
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
        const key = connect ? keyOf(session) : undefined
        const workspace = blobs ? session.workspace : workspaces.get(session.id)?.workspace
        const tooled = Boolean(workspace && input.agents.some(agent => toolsFor(agent.tools).length))
        const building = Boolean(workspace && input.agents.some(agent => toolsFor(agent.tools).some(tool => tool.risk === 'write')))
        const deadline = building ? buildDeadline : missionDeadline
        // Per access code: one mission at a time, and a daily allowance. A retried start of the same mission is not counted again.
        const retried = typeof requestedId === 'string' && Boolean(missions ? await missions.find(requestedId, session.id) : manager.get(requestedId, session.id))
        const limited = code && session.access && !retried ? session.access : undefined
        if (limited) {
          if (await store.get(`access:running:${limited}`)) { json(response, 409, { error: 'A mission is already running with this access code. Wait for it to finish or cancel it first.' }); return }
          const today = new Date().toISOString().slice(0, 10)
          if (await store.increment(`access:missions:${limited}:${today}`, 2 * 86_400) > code!.missionsPerDay) { json(response, 429, { error: `This access code has used its ${code!.missionsPerDay} missions for today. The allowance resets at midnight UTC.` }); return }
        }
        if (missions) {
          const used = new Set(chosen.map(id => id || active.model))
          const record = await missions.begin({ id: typeof requestedId === 'string' ? requestedId : randomUUID(), owner: session.id, input, provider: active.provider, model: active.model, models: models.filter(option => used.has(option.id)), deadline, ...(tooled && session.workspace ? { workspace: session.workspace.id } : {}), ...(limited ? { access: limited } : {}) })
          if (limited) await store.set(`access:running:${limited}`, record.id, deadline / 1000 + 60)
          json(response, 201, { runId: record.id })
          return
        }
        const run = manager.start(input, session.id, requestedId, {
          ...(key ? { generate: connect!(key), secret: key.apiKey } : {}),
          meter: createMeter({ price, defaultModel: active.model, budget: input.budget }),
          ...(tooled ? { openWorkspace: () => copyWorkspace(workspaces.get(session.id)!.workspace) } : {}),
          ...(building ? { deadline: buildDeadline } : {}),
        })
        if (limited) {
          await store.set(`access:running:${limited}`, run.id, deadline / 1000)
          void run.done.finally(() => store.delete(`access:running:${limited}`))
        }
        json(response, 201, { runId: run.id })
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Invalid mission.'
        json(response, message.startsWith('Another mission') ? 409 : 400, { error: message })
      }
      return
    }
    const approval = url.pathname.match(/^\/api\/runs\/([\w-]+)\/approvals\/([\w-]+)$/)
    if (approval && request.method === 'POST') {
      const gone = () => json(response, 404, { error: 'This request is no longer waiting for approval.' })
      const record = missions ? await missions.find(approval[1], session.id) : undefined
      const settle = missions ? undefined : manager.get(approval[1], session.id)?.approvals.get(approval[2])
      if (missions ? record?.state !== 'running' : !settle) { gone(); return }
      const body = await readJson(request, response, 1_000) as Record<string, unknown> | undefined
      if (body === undefined) return
      if (typeof body?.approved !== 'boolean') { json(response, 400, { error: 'Expected approved: true or false.' }); return }
      if (record) { if (!await missions!.approve(record, approval[2], body.approved)) { gone(); return } } else settle!(body.approved)
      json(response, 200, { approved: body.approved })
      return
    }
    const match = url.pathname.match(/^\/api\/runs\/([\w-]+)(\/events)?$/)
    if (missions && match) {
      const record = await missions.find(match[1], session.id)
      if (!record) { json(response, 404, { error: 'Mission not found. Finished missions are kept for a day.' }); return }
      if (request.method === 'DELETE' && !match[2]) { json(response, 200, { state: await missions.cancel(record) }); return }
      if (request.method === 'GET' && !match[2]) { json(response, 200, { runId: record.id, state: record.state, events: [], input: record.input }); return }
      if (request.method === 'GET' && match[2] === '/events') {
        const after = Number(url.searchParams.get('after') || 0)
        if (!Number.isSafeInteger(after) || after < 0) { json(response, 400, { error: 'Invalid trace cursor.' }); return }
        await missions.stream(record, after, response)
        return
      }
      json(response, 405, { error: 'Method not allowed.' })
      return
    }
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
  const dispose = () => Promise.all([...workspaces.values()].map(entry => entry.workspace.dispose()))
  return Object.assign(handle, { dispose })
}
