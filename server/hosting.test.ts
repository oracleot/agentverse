import assert from 'node:assert/strict'
import { test } from 'node:test'
import { EventEmitter } from 'node:events'
import { Readable } from 'node:stream'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { createApp, requestLimit, type SessionKey, type WorkspaceBlobs } from './app.ts'
import { RunManager } from './runs.ts'
import { createStore, memoryStore, type Store } from './store.ts'
import { createSealer } from './seal.ts'
import { hostedOrigins, readSecret } from './config.ts'
import { createCode, listCodes, normalizeCode, revokeCode } from './access.ts'
import { parseRunInput } from '../shared/trace.ts'
import { initialAgents } from '../src/model.ts'
import { defaultOrchestrator } from '../shared/models.ts'
import type { Generator } from './responses.ts'
import type { MissionRecord, Missions } from './missions.ts'

class ResponseCapture extends EventEmitter {
  status = 200
  headers = new Map<string, string>()
  chunks: string[] = []
  headersSent = false
  writableLength = 0
  setHeader(name: string, value: string) { this.headers.set(name.toLowerCase(), value) }
  writeHead(status: number, headers: Record<string, string> = {}) { this.status = status; this.headersSent = true; for (const [name, value] of Object.entries(headers)) this.setHeader(name, value); return this }
  write(chunk: string) { this.chunks.push(chunk); return true }
  end(chunk?: string) { if (chunk) this.chunks.push(chunk); this.emit('close') }
  json() { return JSON.parse(this.chunks.join('')) }
}

const origin = 'https://agentverse-git-new-ui.vercel.app'
const apiKey = 'sk-or-v1-' + 'a'.repeat(40)
const never: Generator = async () => { throw new Error('must not run') }

/** One "instance" of the hosted runtime. Two built on the same store and secret act like two Vercel instances. */
function instance(store: Store, secret = 'x'.repeat(32), access = false, generate = never, missions?: Missions, blobs?: WorkspaceBlobs, limitRequests = false) {
  const connect = (_key: SessionKey) => generate
  const app = createApp({ manager: new RunManager(generate), model: '', configured: false, provider: 'openrouter', origins: new Set([origin]), store, sealer: createSealer(secret), access, limitRequests, connect, ...(missions ? { missions } : {}), ...(blobs ? { blobs } : {}), catalogue: { list: async () => [{ id: 'm', label: 'M', vendor: 'V', input: 1, output: 1 }] as never }, catalogues: { openrouter: { list: async () => [{ id: 'm', label: 'M', vendor: 'V', input: 1, output: 1 }] as never } } })
  return async (method: string, url: string, headers: Record<string, string> = {}, body?: unknown) => {
    const incoming = Readable.from(body === undefined ? [] : [Buffer.from(JSON.stringify(body))]) as unknown as IncomingMessage
    Object.assign(incoming, { method, url, headers: { host: new URL(origin).host, ...headers } })
    const response = new ResponseCapture()
    await app(incoming, response as unknown as ServerResponse)
    return response
  }
}

test('the memory store copies values and forgets them when they expire', async () => {
  const store = memoryStore()
  const value = { a: 1 }
  await store.set('k', value, 60)
  value.a = 2
  assert.deepEqual(await store.get('k'), { a: 1 }, 'a change counts only once saved')
  await store.set('gone', 1, 0.001)
  await new Promise(resolve => setTimeout(resolve, 5))
  assert.equal(await store.get('gone'), undefined)
  assert.equal(store.size!(''), 1)
})

test('Redis is used only when the Vercel integration variables are set', () => {
  assert.ok(createStore({}).size, 'memory store without them')
  assert.equal(createStore({ KV_REST_API_URL: 'https://example.upstash.io', KV_REST_API_TOKEN: 't' }).size, undefined)
})

test('sealed keys open only with the same secret and are refused when altered', () => {
  const sealer = createSealer('s'.repeat(32))
  const sealed = sealer.seal(apiKey)
  assert.ok(!sealed.includes(apiKey))
  assert.equal(sealer.open(sealed), apiKey)
  assert.equal(createSealer('t'.repeat(32)).open(sealed), undefined)
  assert.equal(sealer.open(sealed.slice(0, -2) + (sealed.endsWith('A') ? 'BB' : 'AA')), undefined)
  assert.equal(sealer.open('not-sealed'), undefined)
})

test('a hosted runtime accepts its own Vercel URLs and listed https origins only', () => {
  const origins = hostedOrigins({ VERCEL_URL: 'agentverse-abc123.vercel.app', VERCEL_BRANCH_URL: 'agentverse-git-new-ui.vercel.app', VERCEL_PROJECT_PRODUCTION_URL: 'agentverse.vercel.app', AGENTVERSE_ALLOWED_ORIGINS: 'https://agents.example.com, ' })
  assert.deepEqual([...origins], ['https://agentverse-abc123.vercel.app', 'https://agentverse-git-new-ui.vercel.app', 'https://agentverse.vercel.app', 'https://agents.example.com'])
  assert.throws(() => hostedOrigins({ AGENTVERSE_ALLOWED_ORIGINS: 'http://agents.example.com' }), /https/)
  assert.throws(() => hostedOrigins({ AGENTVERSE_ALLOWED_ORIGINS: 'https://agents.example.com/app' }), /https origins only/)
  assert.throws(() => readSecret({}, true), /AGENTVERSE_SECRET/)
  assert.throws(() => readSecret({ AGENTVERSE_SECRET: 'short' }, false), /32/)
  assert.equal(readSecret({}, false), undefined)
})

test('hosted sessions are Secure, refuse other origins, and keep keys sealed across instances', async () => {
  const store = memoryStore()
  const first = instance(store)
  const created = await first('GET', '/api/session')
  const cookie = created.headers.get('set-cookie')!
  assert.match(cookie, /HttpOnly; SameSite=Strict; Path=\/api; Max-Age=86400; Secure$/)
  assert.equal((await first('GET', '/api/session', { origin: 'https://agentverse.vercel.app' })).status, 403, 'another deployment is another origin')
  assert.equal((await first('GET', '/api/session', { host: 'agentverse.vercel.app' })).status, 403)

  const headers = { cookie: cookie.split(';')[0], 'x-csrf-token': created.json().csrf, 'content-type': 'application/json', origin }
  const saved = await first('PUT', '/api/key', headers, { provider: 'openrouter', apiKey })
  assert.equal(saved.status, 200)
  assert.equal(saved.json().byok, true)
  const id = cookie.split(';')[0].split('=')[1]
  const record = JSON.stringify(await store.get(`session:${id}`))
  assert.ok(!record.includes(apiKey), 'the store never holds the key in plain text')

  // Another instance with the same store and secret sees the same session and its key.
  const second = instance(store)
  const again = await second('GET', '/api/session', { cookie: headers.cookie })
  assert.equal(again.json().csrf, headers['x-csrf-token'])
  assert.equal(again.json().byok, true)

  // After the secret changes, the old sealed key is forgotten rather than used.
  const rotated = instance(store, 'y'.repeat(32))
  assert.equal((await rotated('GET', '/api/session', { cookie: headers.cookie })).json().byok, false)
})

test('access codes are typed loosely, stored only as hashes, and can be revoked by id or name', async () => {
  const store = memoryStore()
  const { code, record } = await createCode(store, { label: 'Ada' })
  assert.match(code, /^AV-[0-9A-HJKMNP-TV-Z]{4}(-[0-9A-HJKMNP-TV-Z]{4}){3}$/)
  assert.equal(normalizeCode(code.toLowerCase().replace(/-/g, ' ')), code.slice(3).replace(/-/g, ''))
  assert.equal(normalizeCode('AV-1234'), null)
  assert.ok(!JSON.stringify(await store.get('access:index')).includes(code.slice(3).replace(/-/g, '')))
  await createCode(store, { label: 'Grace' })
  assert.deepEqual((await listCodes(store)).map(code => code.label), ['Ada', 'Grace'])
  assert.equal((await revokeCode(store, 'Ada')).id, record.id)
  await assert.rejects(revokeCode(store, 'Nobody'), /No code/)
})

const mission = parseRunInput({ task: 'Plan a launch', agents: initialAgents.slice(0, 1), orchestrator: { ...defaultOrchestrator, model: 'm' } })

test('a hosted runtime locks everything but connecting until a valid access code is entered', async () => {
  const store = memoryStore()
  const { code, record } = await createCode(store, { label: 'Ada', missionsPerDay: 1 })
  let finish = () => {}
  const generate: Generator = async () => { await new Promise<void>(resolve => { finish = resolve }); throw new Error('stopped') }
  const request = instance(store, 'x'.repeat(32), true, generate)
  const created = await request('GET', '/api/session')
  assert.equal(created.json().access, 'required')
  const headers = { cookie: created.headers.get('set-cookie')!.split(';')[0], 'x-csrf-token': created.json().csrf, 'content-type': 'application/json', origin, 'x-real-ip': '203.0.113.7' }
  assert.equal((await request('GET', '/api/models', headers)).status, 401)
  assert.equal((await request('PUT', '/api/key', headers, { provider: 'openrouter', apiKey })).json().access, 'required')
  assert.equal((await request('POST', '/api/access', { ...headers, 'x-csrf-token': 'wrong' }, { code })).status, 403, 'needs the session token')
  assert.equal((await request('POST', '/api/access', headers, { code: 'AV-0000-0000-0000-0000' })).status, 403)

  const unlocked = await request('POST', '/api/access', headers, { code: code.toLowerCase() })
  assert.equal(unlocked.status, 200)
  assert.deepEqual([unlocked.json().access, unlocked.json().accessLabel], ['granted', 'Ada'])
  assert.equal((await request('GET', '/api/models', headers)).status, 200)
  assert.equal((await request('PUT', '/api/key', headers, { provider: 'openrouter', apiKey })).json().access, 'granted')

  // One mission at a time per code, then the daily allowance.
  assert.equal((await request('POST', '/api/runs', headers, mission)).status, 201)
  assert.equal((await request('POST', '/api/runs', headers, mission)).status, 409)
  finish()
  await new Promise(resolve => setTimeout(resolve, 10))
  assert.equal(await store.get(`access:running:${(await store.get<{ access: string }>(`session:${headers.cookie.split('=')[1]}`))!.access}`), undefined, 'the running mark clears when the mission ends')
  const over = await request('POST', '/api/runs', headers, mission)
  assert.equal(over.status, 429)
  assert.match(over.json().error, /1 missions for today/)

  // Revoking locks the session again on its next request.
  await revokeCode(store, record.id)
  const after = await request('GET', '/api/session', { cookie: headers.cookie })
  assert.equal(after.json().access, 'required')
  assert.equal((await request('GET', '/api/models', headers)).status, 401)
})

test('wrong access codes are throttled by address', async () => {
  const store = memoryStore()
  const { code } = await createCode(store, { label: 'Ada' })
  const request = instance(store, 'x'.repeat(32), true)
  const created = await request('GET', '/api/session')
  const headers = { cookie: created.headers.get('set-cookie')!.split(';')[0], 'x-csrf-token': created.json().csrf, 'content-type': 'application/json', origin, 'x-real-ip': '198.51.100.9' }
  for (let attempt = 0; attempt < 10; attempt++) assert.equal((await request('POST', '/api/access', headers, { code: 'AV-0000-0000-0000-0000' })).status, 403)
  assert.equal((await request('POST', '/api/access', headers, { code })).status, 429, 'even the right code waits')
  assert.equal((await request('POST', '/api/access', { ...headers, 'x-real-ip': '198.51.100.10' }, { code })).status, 200, 'other addresses are not affected')
})

test('hosted missions go to the workflow runner, with only the chosen models and the access code', async () => {
  const store = memoryStore()
  const { code } = await createCode(store, { label: 'Ada' })
  const records = new Map<string, MissionRecord>()
  const jobs: unknown[] = []
  const streamed: number[] = []
  const missions: Missions = {
    find: async (id, owner) => records.get(id)?.owner === owner ? records.get(id) : undefined,
    running: async owner => [...records.values()].some(record => record.owner === owner && record.state === 'running'),
    begin: async job => { jobs.push(job); const record: MissionRecord = { id: job.id, owner: job.owner, input: job.input, state: 'running', workflow: 'wrun_1', started: 0 }; records.set(job.id, record); return record },
    cancel: async record => { record.state = 'cancelled'; return 'cancelled' },
    approve: async () => false,
    stream: async (_record, after, response) => { streamed.push(after); response.writeHead(200); response.end() },
  }
  const request = instance(store, 'x'.repeat(32), true, never, missions)
  const created = await request('GET', '/api/session')
  const headers = { cookie: created.headers.get('set-cookie')!.split(';')[0], 'x-csrf-token': created.json().csrf, 'content-type': 'application/json', origin }
  await request('POST', '/api/access', headers, { code })
  await request('PUT', '/api/key', headers, { provider: 'openrouter', apiKey })
  const id = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b'
  const started = await request('POST', '/api/runs', { ...headers, 'x-run-id': id }, mission)
  assert.deepEqual([started.status, started.json().runId], [201, id])
  const job = jobs[0] as { owner: string; models: { id: string }[]; access?: string; deadline: number }
  assert.deepEqual(job.models.map(model => model.id), ['m'])
  assert.ok(job.access && job.deadline === 600_000)
  assert.equal((await request('PUT', '/api/key', headers, { provider: 'openrouter', apiKey })).status, 409, 'no key changes while it runs')
  assert.equal((await request('GET', `/api/runs/${id}`, headers)).json().state, 'running')
  await request('GET', `/api/runs/${id}/events?after=4`, headers)
  assert.deepEqual(streamed, [4])
  assert.equal((await request('POST', `/api/runs/${id}/approvals/call_1`, headers, { approved: true })).status, 404)
  assert.equal((await request('DELETE', `/api/runs/${id}`, headers)).json().state, 'cancelled')
  assert.equal((await request('GET', '/api/runs/00000000-0000-4000-8000-000000000000', headers)).status, 404)
})

test('hosted workspaces go through Blob, and missions with tools get the workspace and approvals', async () => {
  const store = memoryStore()
  const { code } = await createCode(store, { label: 'Ada' })
  const calls: string[] = []
  const blobs: WorkspaceBlobs = {
    signUpload: async (_request, body, _store, owner) => { calls.push(`sign ${(body as { payload: { pathname: string } }).payload.pathname} ${owner.length}`); return { type: 'blob.generate-presigned-url', presignedUrlPayload: {} as never } },
    acceptUpload: async (_store, _owner, id, name) => { calls.push(`accept ${id}`); if (id !== 'u1') throw new Error('Upload the folder again.'); return { id: 'u1', name, files: 3, skipped: 1 } },
    touchWorkspace: async (_store, _owner, id) => { calls.push(`touch ${id}`) },
    deleteWorkspace: async (_store, id) => { calls.push(`delete ${id}`) },
    sweep: async () => { calls.push('sweep') },
  }
  const records = new Map<string, MissionRecord>()
  const jobs: { workspace?: string; deadline: number }[] = []
  const answers: [string, boolean][] = []
  const missions: Missions = {
    find: async (id, owner) => records.get(id)?.owner === owner ? records.get(id) : undefined,
    running: async owner => [...records.values()].some(record => record.owner === owner && record.state === 'running'),
    begin: async job => { jobs.push(job); const record: MissionRecord = { id: job.id, owner: job.owner, input: job.input, state: 'running', workflow: 'wrun_1', started: 0 }; records.set(job.id, record); return record },
    cancel: async record => { record.state = 'cancelled'; return 'cancelled' },
    approve: async (_record, callId, approved) => { answers.push([callId, approved]); return callId === 'call-1' },
    stream: async (_record, _after, response) => { response.writeHead(200); response.end() },
  }
  const request = instance(store, 'x'.repeat(32), true, never, missions, blobs)
  const created = await request('GET', '/api/session')
  assert.equal(created.json().upload, 'blob', 'the browser is told to upload to Blob')
  const headers = { cookie: created.headers.get('set-cookie')!.split(';')[0], 'x-csrf-token': created.json().csrf, 'content-type': 'application/json', origin }
  await request('POST', '/api/access', headers, { code })
  await request('PUT', '/api/key', headers, { provider: 'openrouter', apiKey })

  assert.equal((await request('POST', '/api/workspace/upload', headers, { type: 'blob.generate-presigned-url', payload: { pathname: 'uploads/x.json' } })).status, 200)
  assert.equal((await request('PUT', '/api/workspace', headers, { name: 'demo', upload: 'nope' })).status, 400)
  const stored = await request('PUT', '/api/workspace', headers, { name: 'demo', upload: 'u1' })
  assert.deepEqual(stored.json().workspace, { name: 'demo', files: 3 })
  assert.deepEqual((await request('GET', '/api/session', { cookie: headers.cookie })).json().workspace, { name: 'demo', files: 3 }, 'the session keeps it across instances')
  assert.ok(calls.includes('touch u1'))

  const builder = parseRunInput({ task: 'Build it', agents: [{ ...initialAgents[0], tools: ['read_file', 'write_file'] }], orchestrator: { ...defaultOrchestrator, model: 'm' } })
  const id = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b'
  assert.equal((await request('POST', '/api/runs', { ...headers, 'x-run-id': id }, builder)).status, 201)
  assert.deepEqual([jobs[0].workspace, jobs[0].deadline], ['u1', 1_800_000], 'a building mission gets the workspace and the longer deadline')
  assert.equal((await request('PUT', '/api/workspace', headers, { name: 'other', upload: 'u1' })).status, 409, 'no workspace changes while it runs')
  assert.equal((await request('POST', `/api/runs/${id}/approvals/call-1`, headers, { approved: true })).status, 200)
  assert.equal((await request('POST', `/api/runs/${id}/approvals/call-9`, headers, { approved: false })).status, 404)
  assert.deepEqual(answers, [['call-1', true], ['call-9', false]])
  await request('DELETE', `/api/runs/${id}`, headers)
  assert.equal((await request('POST', `/api/runs/${id}/approvals/call-1`, headers, { approved: true })).status, 404, 'a finished mission waits for nothing')

  const removed = await request('DELETE', '/api/workspace', headers)
  assert.equal(removed.json().workspace, null)
  assert.ok(calls.includes('delete u1'))
})

test('a hosted runtime limits requests per address and minute', async () => {
  const request = instance(memoryStore(), 'x'.repeat(32), true, never, undefined, undefined, true)
  const from = (ip: string) => ({ origin, 'x-real-ip': ip })
  // Without a session, /api/models answers 401: every request counts, answered or not.
  for (let count = 0; count < requestLimit.perMinute; count++) assert.equal((await request('GET', '/api/models', from('198.51.100.20'))).status, 401)
  const limited = await request('GET', '/api/models', from('198.51.100.20'))
  assert.deepEqual([limited.status, limited.headers.get('retry-after')], [429, '60'])
  assert.equal((await request('GET', '/api/models', from('198.51.100.21'))).status, 401, 'other addresses are not affected')
})
