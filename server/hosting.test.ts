import assert from 'node:assert/strict'
import { test } from 'node:test'
import { EventEmitter } from 'node:events'
import { Readable } from 'node:stream'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { createApp, type SessionKey } from './app.ts'
import { RunManager } from './runs.ts'
import { createStore, memoryStore, type Store } from './store.ts'
import { createSealer } from './seal.ts'
import { hostedOrigins, readSecret } from './config.ts'
import type { Generator } from './responses.ts'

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
function instance(store: Store, secret = 'x'.repeat(32)) {
  const connect = (_key: SessionKey) => never
  const app = createApp({ manager: new RunManager(never), model: '', configured: false, provider: 'openrouter', origins: new Set([origin]), store, sealer: createSealer(secret), connect })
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
  assert.equal(store.size!(), 1)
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
