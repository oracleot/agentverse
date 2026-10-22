import assert from 'node:assert/strict'
import { test } from 'node:test'
import { orchestrate, type TraceEntry } from './orchestrate.ts'
import { copyWorkspace, describeCall as liveDescribeCall, runTool, storeWorkspace, tools, toolsFor } from './tools.ts'
import type { Generator } from './responses.ts'
import type { Agent, RunEvent } from '../shared/trace.ts'
import { defaultOrchestrator, type Orchestrator } from '../shared/models.ts'
import { compileScenario, scenarios, type Scenario } from '../src/scenarios.ts'
import { findProject, sampleProjects } from '../src/sampleProjects.ts'
import { describeCall, SimulatedWorkspace, toolNames, usableTools } from '../src/simulatedTools.ts'
import { initialAgents } from '../src/model.ts'

/**
 * Simulate promises to show what Live would do. These tests hold it to that: the real
 * orchestrator and the real tools run each mission's script, and must emit exactly the
 * events Simulate compiles, apart from timing.
 */

/** Runs a mission through the real orchestrator, with a model that follows the mission's script. */
async function runLive(scenario: Scenario, agents: Agent[], orchestrator: Orchestrator) {
  const project = findProject(scenario.project)
  const plan = compileScenario(scenario, agents, orchestrator).find(event => event.kind === 'plan')
  const assigned = scenario.assignments.filter(assignment => agents.some(agent => agent.id === assignment.role))
  const rounds = new Map<string, number>()
  const generate: Generator = async request => {
    if (request.schema) return { text: JSON.stringify({ summary: plan?.detail, assignments: assigned.map(assignment => ({ agentId: assignment.role, task: assignment.task })) }), responseId: 'plan' }
    const agent = agents.find(item => request.instructions.startsWith(`You are ${item.name},`))
    if (!agent) return { text: scenario.answer, responseId: 'final' }
    const assignment = assigned.find(item => item.role === agent.id)!
    const round = rounds.get(agent.id) ?? 0
    rounds.set(agent.id, round + 1)
    const offered = (request.tools ?? []).map(tool => tool.name)
    if (!assignment.calls.length || !assignment.calls.every(call => offered.includes(call.tool))) return { text: assignment.withoutTools, responseId: 'no-tools' }
    const call = assignment.calls[round]
    if (!call) return { text: assignment.result, responseId: 'answer' }
    const args = JSON.stringify(call.args)
    return { text: '', responseId: call.id, calls: [{ callId: call.id, name: call.tool, arguments: args }], items: [{ type: 'function_call', call_id: call.id, name: call.tool, arguments: args }] }
  }
  const entries: TraceEntry[] = []
  const declined = new Set(assigned.flatMap(assignment => assignment.calls.filter(call => call.declined).map(call => call.id)))
  let approvals = 0
  const order = assigned.flatMap(assignment => assignment.calls.filter(call => tools[call.tool]?.risk === 'write'))
  await orchestrate({
    input: { task: scenario.briefing, agents, orchestrator },
    generate,
    emit: entry => entries.push(entry),
    signal: new AbortController().signal,
    ...(project ? { openWorkspace: async () => copyWorkspace(await storeWorkspace(project.name, project.files)) } : {}),
    approve: async () => !declined.has(order[approvals++]?.id),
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
