import assert from 'node:assert/strict'
import { test } from 'node:test'
import { orchestrate, maxFixRounds, type TraceEntry } from './orchestrate.ts'
import { copyWorkspace, storeWorkspace, tooling } from './tools.ts'
import { createMeter, priceList } from './meter.ts'
import type { GenerateInput, Generated, Generator } from './responses.ts'
import type { RunInput } from '../shared/trace.ts'
import { defaultOrchestrator, recommendedModels } from '../shared/models.ts'

/**
 * Fix rounds in Live: after reviewing the results the orchestrator can send work back with
 * `send_back`, specialists can wait for each other's results, and each handover is a
 * message between specialists. These run the real orchestrator, tools and test sandbox
 * with a scripted model.
 */
const orchestrator = { ...defaultOrchestrator }
const agent = (id: string, tools: string[] = []) => ({ id, name: id[0].toUpperCase() + id.slice(1), role: 'Engineer', instructions: 'Help.', tools, color: '#58d5ed', emoji: '✦' })
const usage = { inputTokens: 1000, outputTokens: 500 }
const call = (name: string, args: Record<string, unknown>, id: string): Generated => ({ text: '', responseId: id, usage, calls: [{ callId: id, name, arguments: JSON.stringify(args) }], items: [{ type: 'function_call', call_id: id, name, arguments: JSON.stringify(args) }] })
const answer = (text: string): Generated => ({ text, responseId: text, usage })
const plan = (...assignments: { agentId: string; task: string; needs?: string[] }[]): Generated => ({ text: JSON.stringify({ summary: 'Plan.', assignments: assignments.map(item => ({ needs: [], ...item })) }), responseId: 'plan', usage })
const sendBack = (note: string, ...fixes: { agentId: string; task: string; needs?: string[] }[]) => call('send_back', { note, fixes: fixes.map(item => ({ needs: [], ...item })) }, 'review')

/** Answers each request in turn from `script`, recording what was asked. */
function scripted(script: ((request: GenerateInput) => Generated)[]) {
  const requests: GenerateInput[] = []
  const generate: Generator = async request => { requests.push(request); const next = script[requests.length - 1]; if (!next) throw new Error(`Unexpected call ${requests.length}`); return next(request) }
  return { requests, generate }
}
const inputOf = (request: GenerateInput) => JSON.parse(typeof request.input === 'string' ? request.input : request.input[0].content as string)

async function run(input: RunInput, generate: Generator, files: { path: string; content: string }[] = [], budget?: number) {
  const events: TraceEntry[] = []
  const folder = await storeWorkspace('app', files)
  const meter = createMeter({ price: priceList(recommendedModels), defaultModel: 'openai/gpt-6.1-sol', budget })
  let error: unknown
  try {
    await orchestrate({ input: { ...input, ...(budget ? { budget } : {}) }, generate, emit: event => events.push(event), signal: new AbortController().signal, meter, openWorkspace: () => copyWorkspace(folder), tools: tooling, approve: async () => true })
  } catch (caught) { error = caught } finally { await folder.dispose() }
  return { events, error }
}

const sum = (body: string) => `export const sum = (values: number[]) => ${body}\n`
const project = [
  { path: 'api/sum.ts', content: sum('0') },
  { path: 'tests/sum.test.ts', content: "import { sum } from '../api/sum'\n\ntest('adds numbers', () => expect(sum([1, 2, 3])).toBe(6))\ntest('an empty list is 0', () => expect(sum([])).toBe(0))\n" },
]

test('QA runs the tests, the orchestrator sends a fix back, and QA re-checks it', async () => {
  const { requests, generate } = scripted([
    () => plan({ agentId: 'backend', task: 'Implement sum in api/sum.ts.' }, { agentId: 'qa', task: 'Run the tests against Backend\'s change.', needs: ['backend'] }),
    () => call('write_file', { path: 'api/sum.ts', content: sum('values.reduce((total, value) => total + value, 1)') }, 'b1'),
    () => answer('Implemented sum with reduce.'),
    () => call('run_tests', {}, 'q1'),
    () => answer('Both tests fail: sum starts from 1 instead of 0.'),
    () => sendBack('QA found a failing test.', { agentId: 'backend', task: 'Start the sum from 0.', needs: ['qa'] }, { agentId: 'qa', task: 'Run the tests again.', needs: ['backend'] }),
    () => call('write_file', { path: 'api/sum.ts', content: sum('values.reduce((total, value) => total + value, 0)') }, 'b2'),
    () => answer('Fixed: the sum starts from 0.'),
    () => call('run_tests', {}, 'q2'),
    () => answer('Both tests pass.'),
    () => answer('Sum works, and both tests pass after one fix.'),
  ])
  const { events, error } = await run({ task: 'Add sum', agents: [agent('backend', ['read_file', 'write_file']), agent('qa', ['read_file', 'run_tests'])], orchestrator }, generate, project)
  assert.equal(error, undefined)
  assert.deepEqual(events.filter(event => event.kind !== 'approval').map(event => `${event.kind}: ${event.title}`), [
    'request: Mission received', 'working: Workspace ready', 'working: Orchestrator planning', 'plan: Plan created',
    'delegate: Assigned to Backend', 'delegate: Assigned to Qa',
    'working: Backend working', 'tool: Backend: write_file api/sum.ts', 'result: Backend returned',
    'working: Backend → Qa', 'working: Qa working', 'tool: Qa: run_tests', 'result: Qa returned',
    'working: Reviewing specialist results', 'plan: Fix round 1', 'delegate: Sent back to Backend', 'delegate: Sent back to Qa',
    'working: Qa → Backend', 'working: Backend working', 'tool: Backend: write_file api/sum.ts', 'result: Backend returned',
    'working: Backend → Qa', 'working: Qa working', 'tool: Qa: run_tests', 'result: Qa returned',
    'working: Reviewing specialist results', 'complete: Mission complete',
  ])
  const [failing, passing] = events.filter(event => event.title === 'Qa: run_tests').map(event => event.detail)
  assert.match(failing, /✗ adds numbers\n {6}Expected: 6\n {6}Received: 7/)
  assert.match(failing, /0 passed, 2 failed\.$/)
  assert.match(passing, /✓ adds numbers[\s\S]*2 passed, 0 failed\.$/)
  // Messages travel between specialists, as the office draws them.
  const messages = events.filter(event => event.kind === 'working' && event.from && event.to && event.from !== 'orchestrator')
  assert.deepEqual(messages.map(event => [event.from, event.to, event.detail]), [['backend', 'qa', 'Implemented sum with reduce.'], ['qa', 'backend', 'Both tests fail: sum starts from 1 instead of 0.'], ['backend', 'qa', 'Fixed: the sum starts from 0.']])
  assert.equal(events.find(event => event.title === 'Fix round 1')?.detail, 'QA found a failing test.')
  // The fixer hears QA's findings and sees its own earlier result; the re-check hears the fix.
  assert.deepEqual(inputOf(requests[6]), { mission: 'Add sum', plan: 'Plan.', assignment: 'Start the sum from 0.', round: 1, messages: [{ from: 'Qa', result: 'Both tests fail: sum starts from 1 instead of 0.' }], yourEarlierResult: 'Implemented sum with reduce.' })
  assert.deepEqual(inputOf(requests[8]).messages, [{ from: 'Backend', result: 'Fixed: the sum starts from 0.' }])
  // Each review may send work back while rounds are left, and sees every result so far.
  assert.deepEqual(requests[5].tools?.map(tool => tool.name), ['send_back'])
  assert.deepEqual([inputOf(requests[5]).fixRoundsLeft, inputOf(requests[10]).fixRoundsLeft], [maxFixRounds, maxFixRounds - 1])
  assert.deepEqual(inputOf(requests[10]).results.map((result: { agent: string; round: number }) => `${result.agent} ${result.round}`), ['Backend 0', 'Qa 0', 'Backend 1', 'Qa 1'])
  assert.match(requests[3].instructions, /run_tests runs the workspace's tests in a sandbox/)
  assert.doesNotMatch(requests[1].instructions, /run_tests/)
})

test('after the last fix round the orchestrator must answer', async () => {
  const fixes = Array.from({ length: maxFixRounds }, (_, index) => [() => sendBack(`Again ${index + 1}.`, { agentId: 'backend', task: 'Fix it.' }), () => answer(`Fix ${index + 1}.`)]).flat()
  const { requests, generate } = scripted([() => plan({ agentId: 'backend', task: 'Build it.' }), () => answer('Built.'), ...fixes, () => answer('Final.')])
  const { events, error } = await run({ task: 'Build', agents: [agent('backend')], orchestrator }, generate)
  assert.equal(error, undefined)
  assert.equal(events.filter(event => event.title.startsWith('Fix round')).length, maxFixRounds)
  assert.equal(requests.at(-1)!.tools, undefined, 'the last review offers no send_back')
  assert.equal(events.at(-1)!.detail, 'Final.')
})

test('a fix round respects the budget: the review sees the spend, and calls stop once it is reached', async () => {
  // GPT-6.1 Sol: each scripted call costs $0.007, so the third call reaches a $0.02 budget.
  const { requests, generate } = scripted([() => plan({ agentId: 'backend', task: 'Build it.' }), () => answer('Built.'), () => sendBack('Fix.', { agentId: 'backend', task: 'Fix it.' })])
  const { events, error } = await run({ task: 'Build', agents: [agent('backend')], orchestrator }, generate, [], 0.02)
  assert.deepEqual(inputOf(requests[2]).spend, { estimatedUsd: 0.014, budgetUsd: 0.02 })
  assert.match(String(error), /budget/)
  assert.equal(requests.length, 3, 'no specialist call starts after the budget is reached')
  assert.equal(events.at(-1)!.title, 'Backend working', 'the fix round was sent; its first call was stopped')
})

test('a specialist may only need one listed before it, or one that has already returned', async () => {
  const { generate } = scripted([() => plan({ agentId: 'frontend', task: 'UI.', needs: ['backend'] }, { agentId: 'backend', task: 'API.' })])
  const { error } = await run({ task: 'Build', agents: [agent('frontend'), agent('backend')], orchestrator }, generate)
  assert.match(String(error), /invalid team assignment/)
  const fixes = scripted([() => plan({ agentId: 'backend', task: 'API.' }), () => answer('Built.'), () => sendBack('Fix.', { agentId: 'backend', task: 'Fix.', needs: ['frontend'] })])
  assert.match(String((await run({ task: 'Build', agents: [agent('frontend'), agent('backend')], orchestrator }, fixes.generate)).error), /invalid fix round/)
})

test('a specialist waits for the one it needs, and never starts if that one fails', async () => {
  const order: string[] = []
  const generate: Generator = async request => {
    if (request.schema) return plan({ agentId: 'backend', task: 'API.' }, { agentId: 'frontend', task: 'UI.', needs: ['backend'] }, { agentId: 'qa', task: 'Review.' })
    const who = /You are (\w+)/.exec(request.instructions)?.[1] ?? 'review'
    order.push(who)
    if (who === 'Backend') { await new Promise(resolve => setTimeout(resolve, 20)); throw new Error('Backend failed.') }
    return answer(`${who} done.`)
  }
  const { events, error } = await run({ task: 'Build', agents: [agent('backend'), agent('frontend'), agent('qa')], orchestrator }, generate)
  assert.match(String(error), /Backend failed/)
  assert.deepEqual(order, ['Backend', 'Qa'], 'QA works in parallel; Frontend waits for Backend and never starts')
  assert.ok(!events.some(event => event.to === 'frontend' && event.kind === 'working'))
})
