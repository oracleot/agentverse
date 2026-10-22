import test from 'node:test'
import assert from 'node:assert/strict'
import {compileScenario, findScenario} from '../src/scenarios.ts'
import {initialAgents, taskBoard, taskText} from '../src/model.ts'

const mission = () => compileScenario(findScenario('task-filters'), initialAgents)

test('task text keeps the first clause and drops the lesson prefix', () => {
  assert.equal(taskText('Instruction: Build accessible React UI components and report the files changed.'), 'Build accessible React UI components and report the files changed')
  assert.equal(taskText('Create a tasks API: list, create and update, with status and due-date filters.'), 'Create a tasks API')
  assert.ok(taskText('x'.repeat(200)).length <= 72)
})

test('cards move from To do to Doing to Done as the trace plays', () => {
  const events = mission()
  const backendCard = board => board.find(t => t.owner === 'backend')
  const delegated = events.findIndex(e => e.kind === 'delegate' && e.to === 'backend')
  assert.equal(backendCard(taskBoard(events, delegated)).state, 'todo')
  const started = events.findIndex((e, i) => i > delegated && e.kind === 'working' && e.to === 'backend')
  assert.equal(backendCard(taskBoard(events, started)).state, 'doing')
  const returned = events.findIndex(e => e.kind === 'result' && e.from === 'backend')
  assert.equal(backendCard(taskBoard(events, returned)).state, 'done')
})

test('the full mission ends with every card done, fix round included', () => {
  const events = mission()
  const board = taskBoard(events, events.length - 1)
  assert.deepEqual(board.map(t => t.owner), ['backend', 'frontend', 'qa', 'backend', 'qa'])
  assert.ok(board.every(t => t.state === 'done'))
  assert.deepEqual(taskBoard(events, -1), [])
})

test('fix-round cards join the board when the fix is sent back', () => {
  const events = mission()
  const fixRound = events.findIndex(e => e.kind === 'plan' && e.title === 'Fix round 1')
  assert.equal(taskBoard(events, fixRound).length, 3)
  const sent = events.findIndex(e => e.kind === 'delegate' && e.title === 'Sent back to Backend')
  assert.equal(taskBoard(events, sent).at(-1).state, 'todo')
})

test('the plan puts every specialist\'s first task in To do before anyone is assigned', () => {
  const events = mission()
  const plan = events.findIndex(e => e.kind === 'plan')
  assert.deepEqual(taskBoard(events, plan - 1), [], 'nothing before the plan')
  const board = taskBoard(events, plan)
  assert.deepEqual(board.map(t => t.owner).sort(), ['backend', 'frontend', 'qa'])
  assert.ok(board.every(t => t.state === 'todo'))
})

test('a later assignment to the same specialist becomes its own card when it is sent', () => {
  const events = [
    {id: 'p', kind: 'plan', title: 'Plan', detail: '', seconds: 1},
    {id: 'd1', kind: 'delegate', title: 'Assigned', detail: 'Build the list.', from: 'orchestrator', to: 'frontend', seconds: 2},
    {id: 'w1', kind: 'working', title: 'Working', detail: '', to: 'frontend', seconds: 3},
    {id: 'r1', kind: 'result', title: 'Returned', detail: '', from: 'frontend', to: 'orchestrator', seconds: 4},
    {id: 'd2', kind: 'delegate', title: 'Fix sent back', detail: 'Fix the empty state.', from: 'orchestrator', to: 'frontend', seconds: 5},
    {id: 'w2', kind: 'working', title: 'Working', detail: '', to: 'frontend', seconds: 6},
  ]
  assert.equal(taskBoard(events, 3).length, 1)
  assert.deepEqual(taskBoard(events, 4).map(t => t.state), ['done', 'todo'])
  assert.deepEqual(taskBoard(events, 5).map(t => t.state), ['done', 'doing'])
})
