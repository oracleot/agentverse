import test from 'node:test'
import assert from 'node:assert/strict'
import {compileScenario, scenarios, formatSeconds} from '../src/scenarios.ts'
import {initialAgents, statusesAt} from '../src/model.ts'

const team = [...initialAgents, {id: 'agent-x', name: 'Researcher', role: 'Research specialist', instructions: 'Investigate.', tools: ['read_file'], color: '#b29cff', emoji: '✧'}]

test('there are five distinct simulate missions', () => {
  assert.equal(scenarios.length, 5)
  assert.equal(new Set(scenarios.map(s => s.id)).size, 5)
  const shapes = scenarios.map(s => compileScenario(s, initialAgents).map(e => `${e.kind}:${e.from || ''}>${e.to || ''}@${e.seconds}`).join('|'))
  assert.equal(new Set(shapes).size, 5, 'every mission produces a different timeline')
})

test('each mission compiles to a valid, ordered trace for the team', () => {
  for (const scenario of scenarios) {
    const events = compileScenario(scenario, team)
    const ids = new Set(['orchestrator', ...team.map(a => a.id)])
    assert.equal(new Set(events.map(e => e.id)).size, events.length, `${scenario.id}: unique ids`)
    assert.equal(events[0].kind, 'request')
    assert.equal(events.at(-1).kind, 'complete')
    events.forEach((e, i) => {
      if (i) assert.ok(e.seconds >= events[i - 1].seconds, `${scenario.id}: time never goes backwards at ${e.id}`)
      for (const party of [e.from, e.to]) if (party) assert.ok(ids.has(party), `${scenario.id}: ${party} is on the team`)
      assert.doesNotMatch(e.title + e.detail, /\{(frontend|backend|qa)\}/, 'placeholders are filled')
    })
    const final = statusesAt(team, events, events.length - 1)
    assert.equal(final.orchestrator, 'complete')
    for (const agent of team) assert.equal(final[agent.id], scenario.roles.includes(agent.id) ? 'complete' : 'idle', `${scenario.id}: ${agent.name}`)
    assert.match(events[1].detail, /Researcher/, 'the plan says a recruited specialist is not needed')
  }
})

test('missions teach dependencies and review loops', () => {
  const all = scenarios.flatMap(s => compileScenario(s, initialAgents))
  assert.ok(all.some(e => e.kind === 'working' && e.from && e.to && e.from !== 'orchestrator'), 'specialist-to-specialist handoffs')
  assert.ok(scenarios.filter(s => s.steps.some(step => /changes requested/.test(step.title))).length >= 3, 'at least three QA fix rounds')
  assert.ok(scenarios.some(s => s.roles.length < 3), 'some missions leave a specialist idle')
})

test('renamed specialists appear by their new names', () => {
  const renamed = initialAgents.map(a => a.id === 'qa' ? {...a, name: 'Inspector'} : a)
  const text = compileScenario(scenarios[0], renamed).map(e => e.title).join(' ')
  assert.match(text, /Inspector approved/)
})

test('mission time formats as seconds or minutes', () => {
  assert.equal(formatSeconds(42), '42s')
  assert.equal(formatSeconds(65), '1:05')
  assert.equal(formatSeconds(120), '2:00')
})
