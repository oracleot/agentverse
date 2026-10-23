import assert from 'node:assert/strict'
import { test } from 'node:test'
import { maxFixRounds, orchestrate, type TraceEntry } from './orchestrate.ts'
import { copyWorkspace, describeCall as liveDescribeCall, runTool, storeWorkspace, tooling, tools, toolsFor } from './tools.ts'
import type { Generator } from './responses.ts'
import type { Agent, RunEvent } from '../shared/trace.ts'
import { defaultOrchestrator, type Orchestrator } from '../shared/models.ts'
import { compileScenario, resolveScript, scenarios, type Batch, type Scenario, type ScriptedCall } from '../src/scenarios.ts'
import { findProject, sampleProjects } from '../src/sampleProjects.ts'
import { describeCall, SimulatedWorkspace, toolNames, usableTools } from '../src/simulatedTools.ts'
import { initialAgents } from '../src/model.ts'

/**
 * Simulate promises to show what Live would do. These tests hold it to that: the real
 * orchestrator and the real tools run each mission's script, and must emit exactly the
 * events Simulate compiles, apart from timing: dependencies, messages between
 * specialists and fix rounds included. Recorded `run_tests` output is checked against
 * the real sandbox, since it appears in both traces.
 */

/** Runs a mission through the real orchestrator, with a model that follows the mission's script. */
async function runLive(scenario: Scenario, agents: Agent[], orchestrator: Orchestrator) {
  const project = findProject(scenario.project)
  const plan = compileScenario(scenario, agents, orchestrator).find(event => event.kind === 'plan')
  const script = resolveScript(scenario, agents)
  const batches = [script.plan, ...script.fixRounds]
  const assignments = (batch: Batch) => batch.steps.map(step => ({ agentId: step.agent.id, task: step.assignment.task, needs: step.needs.map(need => need.id) }))
  const toolCall = (name: string, args: Record<string, unknown>, id: string) => ({ text: '', responseId: id, calls: [{ callId: id, name, arguments: JSON.stringify(args) }], items: [{ type: 'function_call', call_id: id, name, arguments: JSON.stringify(args) }] })
  /** The scripted call each specialist made last, so an approval can be answered as scripted. */
  const pending = new Map<string, ScriptedCall>()
  let reviews = 0
  const generate: Generator = async request => {
    if (request.schema) return { text: JSON.stringify({ summary: plan?.detail, assignments: assignments(script.plan) }), responseId: 'plan' }
    const agent = agents.find(item => request.instructions.startsWith(`You are ${item.name},`))
    if (!agent) {
      // The review: send the next fix round back while one is scripted, then answer.
      const round = request.tools?.some(tool => tool.name === 'send_back') ? script.fixRounds[reviews++] : undefined
      return round ? toolCall('send_back', { note: round.note, fixes: assignments(round) }, `review-${reviews}`) : { text: script.answer, responseId: 'final' }
    }
    const input = typeof request.input === 'string' ? request.input : request.input[0].content as string
    const { round = 0, assignment: task } = JSON.parse(input)
    const step = batches[round].steps.find(item => item.agent === agent && item.assignment.task === task)!
    if (!step.works) return { text: step.assignment.withoutTools, responseId: 'no-tools' }
    const call = step.assignment.calls[typeof request.input === 'string' ? 0 : request.input.filter(item => item.type === 'function_call_output').length]
    if (!call) return { text: step.assignment.result, responseId: 'answer' }
    pending.set(agent.id, call)
    return toolCall(call.tool, call.args, call.id)
  }
  const entries: TraceEntry[] = []
  await orchestrate({
    input: { task: scenario.briefing, agents, orchestrator },
    generate,
    emit: entry => entries.push(entry),
    signal: new AbortController().signal,
    ...(project ? { openWorkspace: async () => copyWorkspace(await storeWorkspace(project.name, project.files)), tools: tooling } : {}),
    approve: async callId => !pending.get(entries.find(entry => entry.kind === 'approval' && entry.callId === callId)!.to!)?.declined,
  })
  return entries
}

/** Events by the party they belong to, in order, without timing or ids. */
function byParty(events: (RunEvent | TraceEntry)[]) {
  const parties = new Map<string, string[][]>()
  for (const event of events) {
    const party = event.kind === 'result' ? event.from! : event.to ?? event.from ?? 'orchestrator'
    parties.set(party, [...(parties.get(party) ?? []), [event.kind, event.title, event.detail, event.from ?? '', event.to ?? '']])
  }
  return Object.fromEntries([...parties].sort(([a], [b]) => a.localeCompare(b)))
}

const renamed = defaultOrchestrator.name === 'Atlas' ? 'Juno' : 'Atlas'
const teams: [string, Agent[], Orchestrator][] = [
  ['the starter team', initialAgents, defaultOrchestrator],
  ['a renamed team with models and a recruit', [
    ...initialAgents.map(agent => agent.id === 'backend' ? { ...agent, name: 'Server', model: 'openai/gpt-5-mini' } : agent),
    { id: 'agent-x', name: 'Researcher', role: 'Research specialist', instructions: 'Investigate.', tools: ['read_file'], color: '#b29cff', emoji: '✧' },
  ], { name: renamed, model: '' }],
  ['a team without workspace tools', initialAgents.map(agent => ({ ...agent, tools: [] })), defaultOrchestrator],
  ['a team that can read but not write', initialAgents.map(agent => ({ ...agent, tools: agent.tools.filter(tool => tool !== 'write_file') })), defaultOrchestrator],
]

for (const scenario of scenarios) for (const [label, agents, orchestrator] of teams) {
  test(`Simulate matches Live: ${scenario.id} with ${label}`, async () => {
    const simulated = compileScenario(scenario, agents, orchestrator)
    const live = await runLive(scenario, agents, orchestrator)
    assert.deepEqual(byParty(simulated), byParty(live))
  })
}

test('every mission is a valid, ordered trace that leaves unassigned specialists idle', () => {
  for (const scenario of scenarios) {
    const events = compileScenario(scenario, initialAgents)
    assert.equal(new Set(events.map(event => event.id)).size, events.length, `${scenario.id}: unique ids`)
    assert.equal(events[0].kind, 'request')
    assert.equal(events.at(-1)!.kind, 'complete')
    events.forEach((event, index) => { if (index) assert.ok(event.seconds >= events[index - 1].seconds, `${scenario.id}: time never goes backwards at ${event.id}`) })
    assert.doesNotMatch(events.map(event => event.title + event.detail).join(' '), /\{(frontend|backend|qa)\}/, 'placeholders are filled')
    if (scenario.project) assert.ok(findProject(scenario.project), `${scenario.id}: its project exists`)
    for (const assignment of scenario.assignments) for (const call of assignment.calls) {
      assert.ok(tools[call.tool], `${scenario.id}: ${call.tool} is a real tool`)
      assert.ok(!events.find(event => event.id === `${scenario.id}-${call.id}`)?.detail.startsWith('Error:'), `${scenario.id}: ${call.id} succeeds on the sample project`)
    }
  }
})

test('missions script needs, fix rounds and recorded test runs as Live can play them', () => {
  for (const scenario of scenarios) {
    const batches = [scenario.assignments, ...(scenario.fixRounds ?? []).map(round => round.assignments)]
    batches.forEach((batch, round) => batch.forEach((assignment, index) => {
      for (const need of assignment.needs ?? []) assert.ok(batch.slice(0, index).some(earlier => earlier.role === need) || (round > 0 && batches.slice(0, round).flat().some(earlier => earlier.role === need)), `${scenario.id}: ${assignment.role} needs ${need}, who is listed earlier or has returned`)
      for (const call of assignment.calls) assert.equal(call.tool === 'run_tests', call.output !== undefined, `${scenario.id}: ${call.id} records output only for run_tests`)
    }))
    assert.ok((scenario.fixRounds?.length ?? 0) <= maxFixRounds, `${scenario.id}: at most ${maxFixRounds} fix rounds`)
    assert.equal(!!scenario.fixRounds?.length, !!scenario.answerWithoutFixes, `${scenario.id}: a mission with fix rounds also answers without them`)
  }
})

test('the sync covers a QA → fix → re-check loop with messages and real test runs', () => {
  const events = compileScenario(scenarios.find(scenario => scenario.fixRounds?.length)!, initialAgents)
  const titles = events.map(event => event.title)
  for (const title of ['Backend → Frontend', 'QA Tester: run_tests', 'Fix round 1', 'Sent back to Backend', 'QA Tester → Backend', 'Backend → QA Tester']) assert.ok(titles.includes(title), title)
  const runs = events.filter(event => event.title === 'QA Tester: run_tests').map(event => event.detail.split('\n').at(-1))
  assert.deepEqual(runs, ['4 passed, 1 failed.', '5 passed, 0 failed.'])
  // Teams that cannot do the scripted work skip the fix round, as the scripted model would.
  assert.ok(!compileScenario(scenarios.find(scenario => scenario.fixRounds?.length)!, initialAgents.map(agent => ({ ...agent, tools: [] }))).some(event => event.title.startsWith('Fix round')))
})

test('a team without any of a mission\'s specialists fails the plan, as Live would', () => {
  const events = compileScenario(scenarios[0], [{ ...initialAgents[0], id: 'designer', name: 'Designer' }])
  assert.equal(events.at(-1)!.kind, 'error')
})

test('every sample project uploads whole, so Live gets the same files as Simulate', async () => {
  for (const project of sampleProjects) {
    const stored = await storeWorkspace(project.name, project.files)
    try { assert.deepEqual({ files: stored.files, skipped: stored.skipped }, { files: project.files.length, skipped: 0 }, project.id) } finally { await stored.dispose() }
  }
})

test('the browser copies of the tools behave like the real ones', async () => {
  assert.deepEqual([...toolNames].sort(), Object.keys(tools).sort())
  for (const names of [['read_file', 'write_file', 'run_tests'], ['list_files', 'search'], ['delegate']]) assert.deepEqual(usableTools(names), toolsFor(names).map(tool => tool.name))
  const calls: [string, Record<string, unknown>][] = [
    ['list_files', {}], ['list_files', { path: 'api' }], ['list_files', { path: 'api/../src' }], ['list_files', { path: 'README.md' }], ['list_files', { path: 'missing' }], ['list_files', { path: '../x' }],
    ['read_file', { path: 'api/reports.ts' }], ['read_file', { path: 'src/TaskList.tsx', start_line: 2, end_line: 4 }], ['read_file', { path: 'api' }], ['read_file', { path: 'nope.ts' }],
    ['search', { query: 'DB' }], ['search', { query: 'task', path: 'src' }], ['search', { query: 'zzz' }], ['search', { query: ' ' }], ['search', { query: 'x', path: 'README.md' }],
    ['write_file', { path: 'api/new.ts', content: 'export const x = 1\n' }], ['list_files', { path: 'api' }], ['read_file', { path: 'api/new.ts' }],
    ['create_files', { files: [{ path: 'docs/a.md', content: 'a' }, { path: 'docs/b.md', content: 'b\nc' }] }], ['list_files', {}],
  ]
  for (const project of sampleProjects) {
    const copy = await copyWorkspace(await storeWorkspace(project.name, project.files))
    const simulated = new SimulatedWorkspace(project.files)
    try {
      for (const [name, args] of calls) {
        assert.equal(describeCall(name, args), liveDescribeCall(name, args))
        assert.equal(simulated.run(name, args), (await runTool(tools[name], args, copy.root)).output, `${project.id}: ${name} ${JSON.stringify(args)}`)
      }
    } finally { await copy.dispose() }
  }
})
