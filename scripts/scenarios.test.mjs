import test from 'node:test'
import assert from 'node:assert/strict'
import {compileScenario, findScenario, formatSeconds, scenarioFacts, scenarioForBriefing, scenarios} from '../src/scenarios.ts'
import {initialAgents, statusesAt} from '../src/model.ts'

// That Simulate matches Live event for event is checked in server/simulate.test.ts.

test('missions include lesson missions and team missions, each with its own trace', () => {
  assert.ok(scenarios.filter(s => s.group === 'lesson').length >= 4)
  assert.ok(scenarios.filter(s => s.group === 'team').length >= 3)
  assert.equal(new Set(scenarios.map(s => s.id)).size, scenarios.length)
  assert.equal(new Set(scenarios.map(s => s.briefing)).size, scenarios.length, 'briefings are unique, so Live can find its mission')
  const shapes = scenarios.map(s => compileScenario(s, initialAgents).map(e => `${e.kind}:${e.from || ''}>${e.to || ''}`).join('|'))
  assert.equal(new Set(shapes).size, scenarios.length, 'every mission produces a different timeline')
})

test('a mission ends with every assigned specialist complete and the others idle', () => {
  for (const scenario of scenarios) {
    const events = compileScenario(scenario, initialAgents)
    const final = statusesAt(initialAgents, events, events.length - 1)
    assert.equal(final.orchestrator, 'complete')
    for (const agent of initialAgents) assert.equal(final[agent.id], scenario.assignments.some(a => a.role === agent.id) ? 'complete' : 'idle', `${scenario.id}: ${agent.name}`)
  }
})

test('renamed specialists and the orchestrator appear by their new names', () => {
  const renamed = initialAgents.map(a => a.id === 'qa' ? {...a, name: 'Inspector'} : a)
  const text = compileScenario(findScenario('task-filters'), renamed, {name: 'Juno', model: ''}).map(e => e.title).join(' ')
  assert.match(text, /Inspector returned/)
  assert.match(text, /Juno planning/)
})

test('Live finds the mission by its briefing, and Simulate describes what Live would do', () => {
  const scenario = findScenario('lesson-guardrails')
  assert.equal(scenarioForBriefing(` ${scenario.briefing} `), scenario)
  assert.equal(scenarioForBriefing('Something else'), undefined)
  const facts = scenarioFacts(scenario, initialAgents, compileScenario(scenario, initialAgents))
  assert.deepEqual({assigned: facts.assigned, calls: facts.calls, approvals: facts.approvals, project: facts.project?.id}, {assigned: 1, calls: 5, approvals: 1, project: 'reports-app-guardrails'})
})

test('mission time formats as seconds or minutes', () => {
  assert.equal(formatSeconds(42), '42s')
  assert.equal(formatSeconds(65), '1:05')
  assert.equal(formatSeconds(120), '2:00')
})
