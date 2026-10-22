import test from 'node:test'
import assert from 'node:assert/strict'
import {compileScenario, findScenario} from '../src/scenarios.ts'
import {createEvents, initialAgents, taskBoard, taskText} from '../src/model.ts'

test('task text keeps the first clause and drops the lesson prefix', () => {
  assert.equal(taskText('Instruction: Build accessible React UI components and report the files changed.'), 'Build accessible React UI components and report the files changed')
  assert.equal(taskText('Create a tasks API: list, create and update, with status and due-date filters.'), 'Create a tasks API')
  assert.ok(taskText('x'.repeat(200)).length <= 72)
})

test('cards move from To do to Doing to Done as the trace plays', () => {
  const events = compileScenario(findScenario('task-manager'), initialAgents)
  const at = id => events.findIndex(e => e.id === id || e.title === id)
  const backendCard = board => board.find(t => t.owner === 'backend')
  const delegated = events.findIndex(e => e.kind === 'delegate' && e.to === 'backend')
  assert.equal(backendCard(taskBoard(events, delegated)).state, 'todo')
  const started = events.findIndex((e, i) => i > delegated && e.kind === 'tool' && e.to === 'backend')
  assert.equal(backendCard(taskBoard(events, started)).state, 'doing')
  const returned = events.findIndex(e => e.kind === 'result' && e.from === 'backend')
  assert.equal(backendCard(taskBoard(events, returned)).state, 'done')
  assert.equal(at('missing'), -1)
})

test('a fix round adds a new card and the full mission ends with every card done', () => {
  const events = compileScenario(findScenario('task-manager'), initialAgents)
  const board = taskBoard(events, events.length - 1)
  assert.ok(board.filter(t => t.owner === 'frontend').length >= 2, 'the fix is its own card')
  assert.ok(board.every(t => t.state === 'done'))
  assert.deepEqual(taskBoard(events, -1), [])
})

test('lesson traces fill the board too', () => {
  const events = createEvents(initialAgents, 'Build a page')
  assert.equal(taskBoard(events, events.length - 1).length, initialAgents.length)
})

test('the plan puts every specialist\'s first task in To do before anyone is assigned', () => {
  const events = compileScenario(findScenario('task-manager'), initialAgents)
  const plan = events.findIndex(e => e.kind === 'plan')
  assert.deepEqual(taskBoard(events, plan - 1), [], 'nothing before the plan')
  const board = taskBoard(events, plan)
  assert.deepEqual(board.map(t => t.owner).sort(), ['backend', 'frontend', 'qa'])
  assert.ok(board.every(t => t.state === 'todo'))
})

test('a planned task stays in To do until its owner is assigned and starts', () => {
  const events = compileScenario(findScenario('task-manager'), initialAgents)
  const qaAssigned = events.findIndex(e => e.kind === 'delegate' && e.to === 'qa')
  const qaCard = i => taskBoard(events, i).find(t => t.owner === 'qa')
  assert.equal(qaCard(qaAssigned - 1).state, 'todo', 'still waiting while others work')
  assert.equal(qaCard(qaAssigned).state, 'todo', 'assigned but not started')
  assert.equal(qaCard(qaAssigned + 1).state, 'doing')
})

test('fix rounds join the board only when they are sent', () => {
  const events = compileScenario(findScenario('task-manager'), initialAgents)
  const fix = events.findIndex(e => e.kind === 'delegate' && /Fix/.test(e.title))
  const frontendCards = i => taskBoard(events, i).filter(t => t.owner === 'frontend')
  assert.equal(frontendCards(fix - 1).length, 1)
  assert.equal(frontendCards(fix).length, 2)
  assert.equal(frontendCards(fix).at(-1).state, 'todo')
})
