import assert from 'node:assert/strict'
import { test } from 'node:test'
import { EventEmitter } from 'node:events'
import { randomUUID } from 'node:crypto'
import { Readable } from 'node:stream'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { createApp } from './app.ts'
import { createResponses, type Generator } from './responses.ts'
import { readMaxOutputTokens, readProviderConfig } from './config.ts'
import type { Provider } from '../shared/providers.ts'
import { createRedactor, RunManager } from './runs.ts'
import { parseRunInput, type RunInput, type LiveEvent } from '../shared/trace.ts'
import { readEventStream } from '../src/runtime.ts'
import { initialAgents, statusesAt } from '../src/model.ts'
import { defaultOrchestrator, recommendedModels } from '../shared/models.ts'
import { createCatalogue, type Catalogue } from './catalogue.ts'

const orchestrator = { ...defaultOrchestrator }

const input: RunInput = { task: 'Draft a task manager', agents: [{ id: 'frontend', name: 'Frontend', role: 'Engineer', instructions: 'Design the interface.', tools: ['write_file'], color: '#58d5ed', emoji: '✦' }], orchestrator }
const plan = JSON.stringify({ summary: 'Design a useful interface.', assignments: [{ agentId: 'frontend', task: 'Draft the components.' }] })
function successfulGenerator(): Generator {
  let calls = 0
  return async () => ({ text: [plan, 'Component draft', 'Integrated answer'][calls++], responseId: `resp_${calls}` })
}

class ResponseCapture extends EventEmitter {
  status = 200
  headers = new Map<string, string>()
  chunks: string[] = []
  ended = false
  writableLength = 0
  setHeader(name: string, value: string) { this.headers.set(name.toLowerCase(), value) }
  writeHead(status: number, headers: Record<string, string> = {}) { this.status = status; for (const [name, value] of Object.entries(headers)) this.setHeader(name, value); return this }
  write(chunk: string) { this.chunks.push(chunk); return true }
  end(chunk?: string) { if (chunk) this.chunks.push(chunk); this.ended = true; this.emit('close') }
  destroy() { this.ended = true; this.emit('close') }
  json() { return JSON.parse(this.chunks.join('')) }
}

function harness(generate = successfulGenerator(), configured = true, provider: Provider = 'openai', catalogue?: Catalogue) {
  const manager = new RunManager(generate)
  const app = createApp({ manager, model: 'test-model', configured, provider, origins: new Set(['http://127.0.0.1:5173']), catalogue })
  const request = async (method: string, url: string, headers: Record<string, string> = {}, body: Buffer[] = []) => {
    const incoming = Readable.from(body) as unknown as IncomingMessage
    incoming.method = method
    incoming.url = url
    incoming.headers = { host: '127.0.0.1:5173', ...headers }
    const response = new ResponseCapture()
    await app(incoming, response as unknown as ServerResponse)
    return response
  }
  const session = async () => {
    const response = await request('GET', '/api/session')
    return { cookie: response.headers.get('set-cookie')!.split(';')[0], 'x-csrf-token': response.json().csrf, 'content-type': 'application/json' }
  }
  return { manager, request, session }
}

test('live orchestration records observed Responses results and no fictional tool events', async () => {
  const manager = new RunManager(successfulGenerator())
  const run = manager.start(input, 'owner')
  await run.done
  assert.equal(run.state, 'complete')
  assert.deepEqual(run.events.map(event => event.kind), ['request', 'working', 'plan', 'delegate', 'working', 'result', 'working', 'complete'])
  assert.deepEqual(run.events.filter(event => event.responseId).map(event => event.responseId), ['resp_1', 'resp_2', 'resp_3'])
  assert.equal(run.events.at(-1)?.detail, 'Integrated answer')
  assert.ok(run.events.every((event, index) => event.sequence === index + 1 && event.source === 'live'))
  assert.equal(manager.get(run.id, 'another-owner'), undefined)
  assert.equal(statusesAt(input.agents, run.events, run.events.length - 1).frontend, 'complete')
})

test('a frontend-only mission dispatches only the selected specialist and leaves others idle', async () => {
  const mission = { task: "This is a frontend task; tell me which is better for a Task App, ReactJS or NuxtJS. It's a purely client-side app", agents: initialAgents, orchestrator }
  const requests: Parameters<Generator>[0][] = []
  const generate = successfulGenerator()
  const manager = new RunManager(async options => { requests.push(options); return generate(options) })
  const run = manager.start(mission, 'owner')
  await run.done
  assert.equal(run.state, 'complete')
  assert.equal(requests.length, 3)
  assert.equal(JSON.parse(requests[0].input as string).mission, mission.task)
  assert.match(requests[0].instructions, /only.*relevant/i)
  assert.deepEqual(run.events.filter(event => event.kind === 'delegate').map(event => event.to), ['frontend'])
  assert.deepEqual(run.events.filter(event => event.kind === 'result').map(event => event.from), ['frontend'])
  assert.equal(JSON.parse(requests[1].input as string).mission, mission.task)
  assert.deepEqual(JSON.parse(requests[2].input as string).results.map((result: { agent: string }) => result.agent), ['Frontend'])
  const statuses = statusesAt(mission.agents, run.events, run.events.length - 1)
  assert.equal(statuses.frontend, 'complete')
  assert.equal(statuses.backend, 'idle')
  assert.equal(statuses.qa, 'idle')
})

test('a mission can select multiple relevant specialists without assigning the whole team', async () => {
  const assignments = [{ agentId: 'frontend', task: 'Draft the interface.' }, { agentId: 'qa', task: 'Suggest interface tests.' }]
  let calls = 0
  const manager = new RunManager(async () => ({ text: [JSON.stringify({ summary: 'Design and test the interface.', assignments }), 'UI draft', 'Test suggestions', 'Reviewed answer'][calls++], responseId: `resp_${calls}` }))
  const run = manager.start({ task: 'Design a task interface and suggest tests.', agents: initialAgents, orchestrator }, 'owner')
  await run.done
  assert.equal(run.state, 'complete')
  assert.equal(calls, 4)
  assert.deepEqual(run.events.filter(event => event.kind === 'delegate').map(event => event.to), ['frontend', 'qa'])
})

test('a plan can still assign all specialists when the mission needs them', async () => {
  const assignments = initialAgents.map(agent => ({ agentId: agent.id, task: `Contribute as ${agent.role}.` }))
  let calls = 0
  const manager = new RunManager(async () => ({ text: calls++ === 0 ? JSON.stringify({ summary: 'Build and test the full app.', assignments }) : 'Draft', responseId: `resp_${calls}` }))
  const run = manager.start({ task: 'Design a full-stack task app and its tests.', agents: initialAgents, orchestrator }, 'owner')
  await run.done
  assert.equal(run.state, 'complete')
  assert.equal(calls, initialAgents.length + 2)
  assert.deepEqual(run.events.filter(event => event.kind === 'delegate').map(event => event.to), initialAgents.map(agent => agent.id))
})

test('invalid subset plans never dispatch specialists', async () => {
  const assignment = { agentId: 'frontend', task: 'Compare frontend frameworks.' }
  for (const assignments of [[], [assignment, assignment], [{ ...assignment, agentId: 'unknown' }], [null], [{ ...assignment, task: ' ' }], [{ ...assignment, task: 'x'.repeat(8001) }]]) {
    let calls = 0
    const manager = new RunManager(async () => { calls++; return { text: JSON.stringify({ summary: 'Plan', assignments }), responseId: 'resp_plan' } })
    const run = manager.start({ ...input, agents: initialAgents }, 'owner')
    await run.done
    assert.equal(run.state, 'error')
    assert.equal(calls, 1)
    assert.ok(!run.events.some(event => event.kind === 'delegate'))
  }
})

test('cancellation aborts the provider and emits exactly one terminal event', async () => {
  let signal: AbortSignal | undefined
  const manager = new RunManager(async options => {
    signal = options.signal
    return new Promise((_, reject) => options.signal.addEventListener('abort', () => reject(options.signal.reason), { once: true }))
  })
  const run = manager.start(input, 'owner')
  await Promise.resolve()
  run.controller.abort()
  await run.done
  assert.equal(signal?.aborted, true)
  assert.equal(run.state, 'cancelled')
  assert.equal(run.events.filter(event => event.kind === 'cancelled').length, 1)
  assert.ok(!run.events.some(event => event.kind === 'complete' || event.kind === 'error'))
  assert.match(run.events.find(event => event.kind === 'cancelled')!.detail, /^The mission was cancelled/)
  assert.equal(statusesAt(input.agents, run.events, run.events.length - 1).orchestrator, 'cancelled')
})

test('provider failures redact credentials and mark active agents as failed', async () => {
  let calls = 0
  const secret = 'sk-private-example-key'
  const manager = new RunManager(async () => {
    if (!calls++) return { text: plan, responseId: 'resp_plan' }
    throw new Error(`Failure ${secret} Bearer secret-token`)
  }, createRedactor(secret))
  const run = manager.start(input, 'owner')
  await run.done
  assert.equal(run.state, 'error')
  assert.ok(!JSON.stringify(run.events).includes(secret))
  assert.ok(!JSON.stringify(run.events).includes('secret-token'))
  assert.equal(statusesAt(input.agents, run.events, run.events.length - 1).frontend, 'error')
  assert.ok(!run.events.some(event => event.kind === 'complete'))
})

test('a malformed or misrouted plan never dispatches a specialist', async () => {
  for (const text of ['not json', JSON.stringify({ summary: 'Plan', assignments: [] }), JSON.stringify({ summary: 'Plan', assignments: [{ agentId: 'unknown', task: 'Task' }] })]) {
    let calls = 0
    const manager = new RunManager(async () => { calls++; return { text, responseId: 'resp_plan' } })
    const run = manager.start(input, 'owner')
    await run.done
    assert.equal(run.state, 'error')
    assert.equal(calls, 1)
    assert.ok(!run.events.some(event => event.kind === 'delegate'))
  }
})

test('only one mission can make provider requests at a time', async () => {
  const manager = new RunManager(successfulGenerator())
  const run = manager.start(input, 'owner')
  assert.throws(() => manager.start(input, 'other'), /Another mission/)
  await run.done
})

test('retrying the same start ID returns the existing run without another API call', async () => {
  const { request, session, manager } = harness()
  const id = randomUUID()
  const headers = { ...await session(), 'x-run-id': id }
  const body = [Buffer.from(JSON.stringify(input))]
  const first = await request('POST', '/api/runs', headers, body)
  const second = await request('POST', '/api/runs', headers, body)
  assert.equal(first.json().runId, id)
  assert.equal(second.json().runId, id)
  const run = manager.runs.get(id)!
  await run.done
  assert.equal(run.events.filter(event => event.kind === 'request').length, 1)
  assert.equal(manager.runs.size, 1)
})

test('request validation rejects oversized, duplicate and reserved agent input', () => {
  assert.throws(() => parseRunInput({ ...input, task: 'x'.repeat(8001) }))
  assert.throws(() => parseRunInput({ ...input, agents: [] }))
  assert.throws(() => parseRunInput({ ...input, agents: Array(7).fill(input.agents[0]) }))
  assert.throws(() => parseRunInput({ ...input, agents: [input.agents[0], input.agents[0]] }))
  for (const id of ['orchestrator', '__proto__', 'constructor']) assert.throws(() => parseRunInput({ ...input, agents: [{ ...input.agents[0], id }] }))
  assert.deepEqual(parseRunInput(input), input)
})

test('session cookie is HttpOnly and mutations require a matching CSRF token', async () => {
  const { request, session } = harness()
  const response = await request('GET', '/api/session')
  assert.match(response.headers.get('set-cookie')!, /HttpOnly; SameSite=Strict; Path=\/api/)
  assert.equal((await request('POST', '/api/runs')).status, 401)
  const headers = await session()
  assert.equal((await request('POST', '/api/runs', { ...headers, 'x-csrf-token': 'x'.repeat(64) })).status, 403)
  assert.equal((await request('POST', '/api/runs', { ...headers, 'x-csrf-token': 'é'.repeat(64) })).status, 403)
})

test('cross origin, cross site and untrusted Host requests are rejected', async () => {
  const { request } = harness()
  assert.equal((await request('GET', '/api/session', { origin: 'https://untrusted.example' })).status, 403)
  assert.equal((await request('GET', '/api/session', { host: 'untrusted.example:5173' })).status, 403)
  assert.equal((await request('GET', '/api/session', { 'sec-fetch-site': 'cross-site' })).status, 403)
})

test('unconfigured runtime and malformed bodies do not call the provider', async () => {
  let calls = 0
  const unconfigured = harness(async () => { calls++; throw Error('must not run') }, false)
  assert.equal((await unconfigured.request('POST', '/api/runs', await unconfigured.session(), [Buffer.from(JSON.stringify(input))])).status, 503)
  const { request, session } = harness(async () => { calls++; throw Error('must not run') })
  const headers = await session()
  assert.equal((await request('POST', '/api/runs', headers, [Buffer.from('{')])).status, 400)
  assert.equal((await request('POST', '/api/runs', headers, [Buffer.alloc(64001)])).status, 413)
  assert.equal(calls, 0)
})

test('HTTP flow starts a mission, isolates owners and replays SSE after a cursor', async () => {
  const { request, session, manager } = harness()
  const headers = await session()
  const body = Buffer.from(JSON.stringify(input))
  const created = await request('POST', '/api/runs', headers, [body])
  assert.equal(created.status, 201)
  const run = manager.get(created.json().runId, headers.cookie.split('=')[1])!
  await run.done
  const other = await session()
  assert.equal((await request('GET', `/api/runs/${run.id}`, other)).status, 404)
  const streamed = await request('GET', `/api/runs/${run.id}/events?after=3`, headers)
  assert.equal(streamed.headers.get('content-type'), 'text/event-stream')
  assert.equal(streamed.ended, true)
  const data = streamed.chunks.join('')
  assert.ok(!data.includes('id: 3\n'))
  assert.ok(data.includes('id: 4\n'))
  const received: LiveEvent[] = []
  await readEventStream(new ReadableStream({ start(controller) { for (const character of data) controller.enqueue(new TextEncoder().encode(character)); controller.close() } }), run.id, 3, event => received.push(event), new AbortController().signal)
  assert.deepEqual(received.map(event => event.sequence), [4, 5, 6, 7, 8])
  assert.equal((await request('GET', `/api/runs/${run.id}/events?after=999`, headers)).status, 400)
})

test('SSE subscription detaches on disconnect; cancellation remains available', async () => {
  const { request, session, manager } = harness(async ({ signal }) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true })))
  const headers = await session()
  const created = await request('POST', '/api/runs', headers, [Buffer.from(JSON.stringify(input))])
  const run = manager.get(created.json().runId, headers.cookie.split('=')[1])!
  const stream = await request('GET', `/api/runs/${run.id}/events`, headers)
  assert.equal(run.listeners.size, 1)
  stream.destroy()
  assert.equal(run.listeners.size, 0)
  assert.equal((await request('DELETE', `/api/runs/${run.id}`, headers)).status, 200)
  await run.done
  assert.equal(run.state, 'cancelled')
})

test('UTF-8 mission input survives request chunks splitting a character', async () => {
  const mission = { ...input, task: 'Draft café components' }
  let seen = ''
  const { request, session, manager } = harness(async options => { seen = options.input as string; throw new Error('Stop after capture') })
  const encoded = Buffer.from(JSON.stringify(mission))
  const split = encoded.indexOf(Buffer.from('é')) + 1
  const created = await request('POST', '/api/runs', await session(), [encoded.subarray(0, split), encoded.subarray(split)])
  await manager.runs.get(created.json().runId)!.done
  assert.match(seen, /café/)
})

test('Responses adapter sends credentials only upstream and extracts REST output items', async () => {
  const generate = createResponses({ apiKey: 'test-key', model: 'test-model', request: (async (url, options) => {
    assert.equal(url, 'https://api.openai.com/v1/responses')
    assert.equal((options!.headers as Record<string, string>).Authorization, 'Bearer test-key')
    const body = JSON.parse(options!.body as string)
    assert.equal(body.store, false)
    assert.equal(body.text.format.type, 'json_schema')
    assert.equal(body.text.format.strict, true)
    assert.equal(body.tools, undefined)
    return Response.json({ id: 'resp_123', status: 'completed', output: [{ type: 'reasoning' }, { type: 'message', content: [{ type: 'output_text', text: 'Result' }] }] })
  }) as typeof fetch })
  assert.deepEqual(await generate({ instructions: 'Instructions', input: 'Task', schema: { type: 'object' }, signal: new AbortController().signal }), { text: 'Result', responseId: 'resp_123', usage: { inputTokens: 0, outputTokens: 0 } })
})

test('Responses errors, refusal and incomplete output never masquerade as success', async () => {
  for (const response of [new Response('do not disclose sk-private-secret', { status: 401 }), Response.json({ status: 'incomplete' }), Response.json({ id: 'resp_x', status: 'completed', output: [{ type: 'message', content: [{ type: 'refusal' }] }] })]) {
    const generate = createResponses({ apiKey: 'secret', model: 'test-model', request: (async () => response) as typeof fetch })
    await assert.rejects(generate({ instructions: '', input: '', signal: new AbortController().signal }), error => error instanceof Error && !error.message.includes('sk-private-secret'))
  }
})

test('stream parser rejects gaps, foreign runs and truncated frames', async () => {
  const event = { id: 'run:1', runId: 'run', source: 'live', sequence: 1, timestamp: new Date().toISOString(), seconds: 0, kind: 'request', title: 'Request', detail: 'Task' }
  for (const data of [`data: ${JSON.stringify({ ...event, runId: 'foreign' })}\n\n`, `data: ${JSON.stringify({ ...event, sequence: 3 })}\n\n`, 'data: {']) {
    const stream = new ReadableStream<Uint8Array>({ start(controller) { controller.enqueue(new TextEncoder().encode(data)); controller.close() } })
    await assert.rejects(readEventStream(stream, 'run', 0, () => assert.fail('Must not accept invalid event'), new AbortController().signal))
  }
})

test('a stream that goes quiet, as when a proxy holds a dead connection open, is reported instead of hanging', async () => {
  const stream = new ReadableStream<Uint8Array>({ start(controller) { controller.enqueue(new TextEncoder().encode(': heartbeat\n\n')) } })
  await assert.rejects(readEventStream(stream, 'run', 0, () => {}, new AbortController().signal, { idleLimit: 50 }), /went quiet/)
})

test('provider selection keeps existing OpenAI config and isolates OpenRouter credentials', () => {
  const environment = { OPENAI_API_KEY: 'openai-secret', OPENAI_MODEL: 'openai-model', OPENROUTER_API_KEY: 'router-secret', OPENROUTER_MODEL: 'vendor/model' }
  assert.deepEqual(readProviderConfig(environment), { provider: 'openai', apiKey: 'openai-secret', model: 'openai-model', maxOutputTokens: 16000, configured: true })
  assert.deepEqual(readProviderConfig({ ...environment, AGENTVERSE_PROVIDER: 'openrouter' }), { provider: 'openrouter', apiKey: 'router-secret', model: 'vendor/model', maxOutputTokens: 16000, configured: true })
  assert.equal(readProviderConfig({ AGENTVERSE_PROVIDER: 'openrouter', OPENAI_API_KEY: 'must-not-use', OPENAI_MODEL: 'must-not-use' }).configured, false)
  assert.throws(() => readProviderConfig({ AGENTVERSE_PROVIDER: 'unsupported' }), /AGENTVERSE_PROVIDER/)
})

test('OpenRouter readiness and setup messages identify the selected provider', async () => {
  const { request, session } = harness(successfulGenerator(), false, 'openrouter')
  const metadata = (await request('GET', '/api/session')).json()
  assert.equal(metadata.provider, 'openrouter')
  assert.equal(metadata.configured, false)
  assert.equal(metadata.apiKey, undefined)
  const response = await request('POST', '/api/runs', await session(), [Buffer.from(JSON.stringify(input))])
  assert.equal(response.status, 503)
  assert.match(response.json().error, /OPENROUTER_API_KEY and OPENROUTER_MODEL/)
  assert.ok(!response.json().error.includes('OPENAI_API_KEY'))
})

test('OpenRouter completes the entire plan, specialist and review flow through its own endpoint', async () => {
  let calls = 0
  const generate = createResponses({ provider: 'openrouter', apiKey: 'router-secret', model: 'vendor/model', request: (async (url, options) => {
    assert.equal(url, 'https://openrouter.ai/api/v1/responses')
    assert.equal((options!.headers as Record<string, string>).Authorization, 'Bearer router-secret')
    assert.equal(options!.redirect, 'error')
    const body = JSON.parse(options!.body as string)
    assert.equal(body.model, 'vendor/model')
    assert.equal(body.store, false)
    assert.equal(body.previous_response_id, undefined)
    if (calls === 0) {
      assert.equal(body.text.format.type, 'json_schema')
      assert.equal(body.text.format.strict, true)
    } else assert.equal(body.text, undefined)
    const text = [plan, 'Specialist draft', 'Integrated draft'][calls++]
    return Response.json({ id: `gen_router_${calls}`, status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text }] }] })
  }) as typeof fetch })
  const manager = new RunManager(generate, createRedactor('router-secret'))
  const run = manager.start(input, 'owner')
  await run.done
  assert.equal(run.state, 'complete')
  assert.equal(calls, 3)
  assert.equal(run.events.at(-1)?.detail, 'Integrated draft')
  assert.ok(!JSON.stringify(run.events).includes('OpenAI'))
  assert.ok(!JSON.stringify(run.events).includes('router-secret'))
})

test('OpenRouter authentication, credits and quota errors are actionable without disclosing provider payloads', async () => {
  for (const [status, expected] of [[401, /OpenRouter.*OPENROUTER_API_KEY/], [402, /OpenRouter.*credits/], [429, /OpenRouter.*quota/], [400, /OpenRouter.*Structured Outputs/]] as const) {
    const generate = createResponses({ provider: 'openrouter', apiKey: 'router-secret', model: 'vendor/model', request: (async () => new Response('sensitive upstream payload', { status })) as typeof fetch })
    await assert.rejects(generate({ instructions: '', input: '', signal: new AbortController().signal }), failure => {
      assert.ok(failure instanceof Error)
      assert.match(failure.message, expected)
      assert.ok(!failure.message.includes('sensitive upstream payload'))
      return true
    })
  }
})

test('responses that hit the output-token limit retry once with double the budget', async () => {
  const limits: number[] = []
  const generate = createResponses({ apiKey: 'k', model: 'm', maxOutputTokens: 2000, request: (async (_url, options) => {
    const body = JSON.parse(options!.body as string)
    limits.push(body.max_output_tokens)
    return limits.length === 1
      ? Response.json({ id: 'r1', status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' }, output: [] })
      : Response.json({ id: 'r2', status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: 'Done' }] }] })
  }) as typeof fetch })
  assert.deepEqual(await generate({ instructions: '', input: '', signal: new AbortController().signal }), { text: 'Done', responseId: 'r2', usage: { inputTokens: 0, outputTokens: 0 } })
  assert.deepEqual(limits, [2000, 4000])
})

test('a response still over the limit explains how to raise it', async () => {
  const generate = createResponses({ apiKey: 'k', model: 'm', maxOutputTokens: 2000, request: (async () => Response.json({ status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' } })) as typeof fetch })
  await assert.rejects(generate({ instructions: '', input: '', signal: new AbortController().signal }), /AGENTVERSE_MAX_OUTPUT_TOKENS/)
})

test('the output-token budget defaults high and validates its setting', () => {
  assert.equal(readMaxOutputTokens(undefined), 16000)
  assert.equal(readMaxOutputTokens('32000'), 32000)
  for (const bad of ['10', 'lots', '999999']) assert.throws(() => readMaxOutputTokens(bad))
  assert.equal(readProviderConfig({}).maxOutputTokens, 16000)
})

test('mission input accepts per-agent models and a named orchestrator', () => {
  const parsed = parseRunInput({ task: 'Build it', agents: [{ ...input.agents[0], model: 'anthropic/claude-haiku-5.5' }], orchestrator: { name: '  Ada ', model: 'openai/gpt-6.1-sol' } })
  assert.equal(parsed.agents[0].model, 'anthropic/claude-haiku-5.5')
  assert.deepEqual(parsed.orchestrator, { name: 'Ada', model: 'openai/gpt-6.1-sol' })
  const plain = parseRunInput({ task: 'Build it', agents: input.agents })
  assert.deepEqual(plain.orchestrator, { name: 'Orchestrator', model: '' })
  assert.equal('model' in plain.agents[0], false, 'no model means the server default')
  assert.throws(() => parseRunInput({ task: 'x', agents: [{ ...input.agents[0], model: 'bad model; rm' }] }), /Invalid specialist model/)
  assert.throws(() => parseRunInput({ task: 'x', agents: input.agents, orchestrator: { name: '' } }), /Orchestrator name/)
  assert.throws(() => parseRunInput({ task: 'x', agents: input.agents, orchestrator: { name: 'A', model: 42 } }), /Invalid orchestrator model/)
})

test('each call uses its own model and the trace names the orchestrator and models', async () => {
  const requests: Parameters<Generator>[0][] = []
  const generate = successfulGenerator()
  const manager = new RunManager(async options => { requests.push(options); return generate(options) })
  const run = manager.start({ task: 'Draft it', agents: [{ ...input.agents[0], model: 'anthropic/claude-sonnet-5.5' }], orchestrator: { name: 'Ada', model: 'openai/gpt-6.1-sol' } }, 'owner')
  await run.done
  assert.deepEqual(requests.map(request => request.model), ['openai/gpt-6.1-sol', 'anthropic/claude-sonnet-5.5', 'openai/gpt-6.1-sol'])
  assert.match(requests[0].instructions, /You are Ada/)
  assert.equal(run.events[1].title, 'Ada planning')
  assert.match(run.events[1].detail, /openai\/gpt-6\.1-sol/)
  assert.match(run.events.find(event => event.kind === 'working' && event.to === 'frontend')!.detail, /claude-sonnet-5\.5/)
  const defaults = new RunManager(successfulGenerator()).start(input, 'owner')
  await defaults.done
  assert.match(defaults.events[1].detail, /the default model/)
})

test('a per-request model overrides the default, and OpenAI receives the bare model name', async () => {
  const bodies: Record<string, unknown>[] = []
  const reply = (async (_url: string, options: RequestInit) => { bodies.push(JSON.parse(String(options.body))); return Response.json({ id: 'r', status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: 'ok' }] }] }) }) as typeof fetch
  const signal = new AbortController().signal
  await createResponses({ provider: 'openrouter', apiKey: 'k', model: 'openai/gpt-6-luna', request: reply })({ instructions: '', input: '', signal, model: 'anthropic/claude-haiku-5.5' })
  await createResponses({ provider: 'openrouter', apiKey: 'k', model: 'openai/gpt-6-luna', request: reply })({ instructions: '', input: '', signal })
  await createResponses({ provider: 'openai', apiKey: 'k', model: 'gpt-6-luna', request: reply })({ instructions: '', input: '', signal, model: 'openai/gpt-6.1-sol' })
  assert.deepEqual(bodies.map(body => body.model), ['anthropic/claude-haiku-5.5', 'openai/gpt-6-luna', 'gpt-6.1-sol'])
})

test('the OpenRouter catalogue lists curated models first and keeps only text models with Structured Outputs', async () => {
  const listing = { data: [
    { id: 'openai/gpt-6.1-sol', name: 'OpenAI: GPT-6.1 Sol', created: 3, pricing: { prompt: '0.0000025', completion: '0.000012' }, supported_parameters: ['structured_outputs'] },
    { id: 'anthropic/claude-new', name: 'Anthropic: Claude New', created: 9, pricing: { prompt: '0.000001', completion: '0.000005' }, supported_parameters: ['structured_outputs'] },
    { id: 'openai/gpt-old', name: 'OpenAI: Old', created: 1, pricing: { prompt: '0', completion: '0' }, supported_parameters: ['tools'] },
    { id: 'openai/gpt-6.1-sol:batch', created: 3, supported_parameters: ['structured_outputs'] },
    { id: 'openai/gpt-image', created: 5, supported_parameters: ['structured_outputs'], architecture: { output_modalities: ['image', 'text'] } },
    { id: 'meta/llama', created: 5, supported_parameters: ['structured_outputs'] },
  ] }
  let fetches = 0
  const catalogue = createCatalogue({ provider: 'openrouter', request: (async () => { fetches++; return Response.json(listing) }) as typeof fetch })
  const models = await catalogue.list()
  assert.deepEqual(models.slice(0, recommendedModels.length).map(model => model.id), recommendedModels.map(model => model.id))
  assert.deepEqual(models.slice(recommendedModels.length).map(model => model.id), ['anthropic/claude-new'])
  assert.deepEqual([models[0].input, models[0].output], [2.5, 12], 'curated prices follow the live listing')
  assert.equal(models.at(-1)!.label, 'Claude New')
  await catalogue.list()
  assert.equal(fetches, 1, 'cached between calls')
  const offline = createCatalogue({ provider: 'openrouter', request: (async () => { throw new Error('offline') }) as typeof fetch })
  assert.deepEqual((await offline.list()).map(model => model.id), recommendedModels.map(model => model.id))
  assert.ok((await createCatalogue({ provider: 'openai' }).list()).every(model => model.vendor === 'OpenAI'))
})

test('the runtime lists models and rejects a mission that names an unavailable one', async () => {
  const { request, session, manager } = harness(successfulGenerator(), true, 'openrouter', { list: async () => recommendedModels })
  const headers = await session()
  const listed = await request('GET', '/api/models', headers)
  assert.equal(listed.status, 200)
  assert.equal(listed.json().defaultModel, 'test-model')
  assert.equal(listed.json().models.length, recommendedModels.length)
  const send = (body: unknown) => request('POST', '/api/runs', headers, [Buffer.from(JSON.stringify(body))])
  const rejected = await send({ task: 'Build', agents: [{ ...input.agents[0], model: 'openai/not-a-model' }] })
  assert.equal(rejected.status, 400)
  assert.match(rejected.json().error, /openai\/not-a-model is not available/)
  const accepted = await send({ task: 'Build', agents: [{ ...input.agents[0], model: 'anthropic/claude-haiku-5.5' }], orchestrator: { name: 'Ada', model: 'openai/gpt-6.1-sol' } })
  assert.equal(accepted.status, 201)
  await manager.get(accepted.json().runId, [...manager.runs.values()][0].owner)?.done
})

/** A provider's streamed reply: text deltas, then the finished response. */
const sse = (...events: unknown[]) => new Response(events.map(event => `event: x\ndata: ${JSON.stringify(event)}\n\n`).join(''), { headers: { 'Content-Type': 'text/event-stream' } })
const completed = (text: string, id = 'resp_s') => ({ type: 'response.completed', response: { id, status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text }] }], usage: { input_tokens: 10, output_tokens: 5 } } })

test('a streamed response passes on its text as it arrives and returns the finished response', async () => {
  const bodies: Record<string, unknown>[] = []
  const generate = createResponses({ apiKey: 'k', model: 'm', request: (async (_url, options) => {
    bodies.push(JSON.parse(options!.body as string))
    return sse({ type: 'response.created' }, { type: 'response.output_text.delta', delta: 'Hel' }, { type: 'response.output_text.delta', delta: 'lo' }, completed('Hello'))
  }) as typeof fetch })
  const pieces: string[] = []
  const result = await generate({ instructions: '', input: '', signal: new AbortController().signal, onText: text => pieces.push(text) })
  assert.equal(bodies[0].stream, true)
  assert.deepEqual(pieces, ['Hel', 'lo'])
  assert.equal(result.text, 'Hello')
  assert.deepEqual(result.usage, { inputTokens: 10, outputTokens: 5 })
  // Without onText nothing streams.
  await generate({ instructions: '', input: '', signal: new AbortController().signal }).catch(() => {})
  assert.equal(bodies[1].stream, undefined)
})

test('a streamed retry restarts the text, and a broken stream is an error', async () => {
  let calls = 0
  const generate = createResponses({ apiKey: 'k', model: 'm', maxOutputTokens: 2000, request: (async () => calls++
    ? sse({ type: 'response.output_text.delta', delta: 'Full answer' }, completed('Full answer'))
    : sse({ type: 'response.output_text.delta', delta: 'Thinking…' }, { type: 'response.incomplete', response: { id: 'r', status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' } } })) as typeof fetch })
  const seen: [string, boolean | undefined][] = []
  const result = await generate({ instructions: '', input: '', signal: new AbortController().signal, onText: (text, restart) => seen.push([text, restart]) })
  assert.deepEqual(seen, [['Thinking…', undefined], ['', true], ['Full answer', undefined]])
  assert.equal(result.text, 'Full answer')
  for (const broken of [sse({ type: 'response.output_text.delta', delta: 'cut' }), sse({ type: 'error', message: 'overloaded' })]) {
    const failing = createResponses({ apiKey: 'k', model: 'm', request: (async () => broken) as typeof fetch })
    await assert.rejects(failing({ instructions: '', input: '', signal: new AbortController().signal, onText: () => {} }), /ended the stream|overloaded/)
  }
})

test('specialist and review text streams as drafts that end before each result, redacted, never in the trace', async () => {
  let calls = 0
  const manager = new RunManager(async ({ onText }) => {
    const text = [plan, 'Component draft with sk-test-1234567890 inside', 'Integrated answer'][calls++]
    if (calls > 1) for (const piece of text.match(/.{1,6}/g)!) { onText?.(piece); await new Promise(resolve => setTimeout(resolve, 30)) }
    return { text, responseId: `resp_${calls}` }
  }, createRedactor())
  const run = manager.start(input, 'owner')
  const log: string[] = []
  const texts = new Map<string, string>()
  let sentText = ''
  run.draftListeners.add(draft => {
    log.push(`${draft.agentId}:${draft.done ? 'done' : draft.append ? 'append' : 'replace'}`)
    if (!draft.done) texts.set(draft.agentId, (draft.append ? texts.get(draft.agentId) ?? '' : '') + draft.text)
    sentText += draft.text
  })
  run.listeners.add(event => log.push(`event:${event.kind}`))
  await run.done
  assert.equal(run.state, 'complete')
  // The plan is JSON and does not stream; each streamed call ends its draft before its result.
  assert.ok(!log.some(entry => entry.startsWith('orchestrator:') && log.indexOf(entry) < log.indexOf('event:result')))
  assert.ok(log.indexOf('frontend:done') < log.indexOf('event:result'))
  assert.ok(log.indexOf('orchestrator:done') < log.indexOf('event:complete'))
  assert.ok(log.filter(entry => entry === 'frontend:append').length >= 2, 'drafts arrive in several batches')
  // Only whole words are sent, so no piece of the key was ever sent before redaction.
  assert.equal(texts.get('frontend'), 'Component draft with [REDACTED] ')
  assert.ok(!sentText.includes('sk-'), sentText)
  assert.equal(texts.get('orchestrator'), 'Integrated ')
  assert.equal(run.drafts.size, 0)
  assert.equal(run.events.length, 8)
})

test('the event stream sends drafts written so far and new ones as draft frames, and a run returns its input', async () => {
  let release!: () => void
  let calls = 0
  const { request, session, manager } = harness(async ({ onText }) => {
    const call = calls++
    if (call === 0) return { text: plan, responseId: 'resp_plan' }
    if (call === 1) { onText?.('Early text'); await new Promise<void>(resolve => { release = resolve }) }
    return { text: call === 1 ? 'Component draft' : 'Integrated answer', responseId: `resp_${calls}` }
  })
  const headers = await session()
  const created = await request('POST', '/api/runs', headers, [Buffer.from(JSON.stringify(input))])
  const run = manager.get(created.json().runId, headers.cookie.split('=')[1])!
  while (!run.drafts.size) await new Promise(resolve => setTimeout(resolve, 20))
  const stream = await request('GET', `/api/runs/${run.id}/events`, headers)
  assert.equal(run.draftListeners.size, 1)
  release()
  await run.done
  const drafts: unknown[] = []
  const events: LiveEvent[] = []
  await readEventStream(new ReadableStream({ start(controller) { controller.enqueue(new TextEncoder().encode(stream.chunks.join(''))); controller.close() } }), run.id, 0, event => events.push(event), new AbortController().signal, { onDraft: draft => drafts.push(draft) })
  assert.deepEqual(drafts[0], { agentId: 'frontend', text: 'Early ', append: false })
  assert.deepEqual(drafts.at(-1), { agentId: 'frontend', text: '', append: false, done: true })
  assert.equal(events.at(-1)!.kind, 'complete')
  assert.equal(run.draftListeners.size, 0)
  const fetched = await request('GET', `/api/runs/${run.id}`, headers)
  assert.deepEqual(parseRunInput(fetched.json().input), input)
})
