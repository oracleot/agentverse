import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {unitLessons, sourceQuestion, traceOf, variableValue, spanLabel} from '../src/learn/unit1.ts'
import {advanceUnit, canOpen, initialUnitProgress, readUnitProgress, sections} from '../src/learn/progress.ts'
import {catalogue, isUnitLesson, lessons} from '../src/lessons.ts'

// The Learn view's words must stay true to the versioned unit 1 content they present.
const root = new URL('../shared/learning/unit1/', import.meta.url)
const read = name => JSON.parse(readFileSync(new URL(name, root), 'utf8'))
const content = read('lessons.json')
const evidence = read('evidence-examples.json')
const manifest = read('fixture-manifest.json')
const checks = read('local-checks.json')
const fileLines = path => readFileSync(new URL(manifest.files.find(file => file.path === path).storagePath, root), 'utf8').split('\n')
const exampleOf = lesson => evidence.examples.find(example => example.id === content.lessons.find(item => item.id === lesson.id).scriptedObservation.exampleId)

test('unit lessons follow the content’s order and rows', () => {
  assert.deepEqual(unitLessons.map(lesson => lesson.id), content.lessons.map(lesson => lesson.id))
  for (const lesson of unitLessons) {
    const source = content.lessons.find(item => item.id === lesson.id)
    assert.equal(lesson.title, source.title)
    assert.deepEqual(lesson.rows, source.rows)
    assert.equal(lesson.outcomes.length, source.outcomes.length, `${lesson.id}: one outcome sentence per content outcome`)
  }
})

test('each question uses the content’s option ids, and its answer key is the scripted example’s', () => {
  for (const lesson of unitLessons) {
    const source = sourceQuestion(lesson.question.row)
    const ids = source.options.map(option => option.id)
    for (const option of lesson.question.options) assert.ok(ids.includes(option.id), `${lesson.id}: ${option.id} is a content option`)
    assert.equal(new Set(lesson.question.options.map(option => option.id)).size, lesson.question.options.length)
    assert.equal(lesson.question.correct, exampleOf(lesson).expectedInterpretation.optionId)
    assert.ok(lesson.question.options.some(option => option.id === lesson.question.correct), `${lesson.id}: the correct option is offered`)
    assert.ok(lesson.question.options.length >= 3, `${lesson.id}: at least two wrong answers`)
    assert.equal(lesson.question.hints.length, source.hints.length, `${lesson.id}: one hint per content hint level`)
  }
})

test('the two branches are the example’s pair, differing only in the named variable', () => {
  for (const lesson of unitLessons) {
    const source = content.lessons.find(item => item.id === lesson.id)
    const example = exampleOf(lesson)
    assert.equal(example.comparison.variable, source.oneVariable.name)
    assert.equal(lesson.variable.name, source.oneVariable.name)
    assert.deepEqual(lesson.branches.map(branch => branch.id), example.comparison.runIds)
    const [baseline, changed] = example.comparison.runIds.map(id => evidence.runTemplates[example.runs.find(run => run.id === id).templateId].config)
    const field = {context: config => config.context, tools: config => config.tools, modelCalls: config => config.limits.modelCalls}[source.oneVariable.name]
    assert.deepEqual(field(baseline), source.oneVariable.baseline)
    assert.deepEqual(field(changed), source.oneVariable.changed)
    const strip = config => JSON.stringify({...config, context: source.oneVariable.name === 'context' ? null : config.context, tools: source.oneVariable.name === 'tools' ? null : config.tools, limits: {...config.limits, modelCalls: source.oneVariable.name === 'modelCalls' ? null : config.limits.modelCalls}})
    assert.equal(strip(baseline), strip(changed), `${lesson.id}: nothing else differs`)
    assert.deepEqual(lesson.branches.map(branch => branch.value), [variableValue(source.oneVariable.name, baseline), variableValue(source.oneVariable.name, changed)])
    assert.notEqual(lesson.branches[0].value, lesson.branches[1].value)
  }
})

test('evidence links point at steps that exist in the shown runs', () => {
  for (const lesson of unitLessons) {
    assert.ok(lesson.evidence.length > 0)
    for (const item of lesson.evidence) {
      const branch = lesson.branches.find(candidate => candidate.id === item.runId)
      assert.ok(branch?.steps.some(step => step.id === item.eventId), `${lesson.id}: ${item.runId}/${item.eventId}`)
    }
  }
})

test('code excerpts are the fixture’s exact lines', () => {
  const spans = unitLessons.flatMap(lesson => [...lesson.idea.flatMap(item => item.span ? [item.span] : []), ...lesson.branches.flatMap(branch => branch.steps.flatMap(step => step.spans))])
  assert.ok(spans.length > 5)
  for (const span of spans) assert.equal(span.text, fileLines(span.path).slice(span.start - 1, span.end).join('\n'), spanLabel(span))
  const marker = manifest.forbidden.map(item => item.marker)
  const shown = JSON.stringify(unitLessons)
  for (const value of marker) assert.ok(!shown.includes(value), 'forbidden markers never reach the lesson view')
})

test('each exercise lists every local check its row requires', () => {
  for (const lesson of unitLessons) {
    const row = lesson.rows.find(item => item.startsWith('P'))
    assert.deepEqual(lesson.practice.checks.map(check => check.id), checks.cases.filter(item => item.requiredFor.includes(row)).map(item => item.id))
    for (const check of lesson.practice.checks) assert.ok(check.expect, `${check.id} says what to expect`)
  }
})

test('facts in the words match the runs', () => {
  const [one, two, three] = unitLessons
  assert.match(one.prediction, new RegExp(one.branches[1].value.replace('–', '.')))
  const enabled = two.branches[1].steps
  assert.ok(enabled.some(step => step.kind === 'request' && step.lines.some(line => line.includes('read_file returned tasks.py lines 4–6'))), 'request 2 carries the read result')
  const [small, normal] = three.branches.map(branch => branch.steps.at(-1))
  assert.equal(small.title, 'The run stops: model-call limit reached')
  assert.ok(small.lines.some(line => line.startsWith('Not run: read_file')))
  assert.equal(normal.title, 'The run stops: the model answered')
  assert.match(normal.lines[0], /^3 model calls of 8 allowed/)
  assert.match(three.question.solution, /after three calls/)
  assert.match(three.observation, /after three of its eight calls/)
})

test('a run becomes ordered steps that keep unknown usage unknown', () => {
  const run = {config: {context: [], tools: ['read_file'], limits: {modelCalls: 2, toolDispatches: 4}}, events: [
    {id: 'q1', seq: 1, type: 'model.request', callId: 'c1', input: {prior: [], results: []}},
    {id: 'r1', seq: 2, type: 'model.response', callId: 'c1', stop: 'tools', toolRequests: [{id: 't1', name: 'read_file', args: {path: 'tasks.py'}}], answer: null, usage: {inputTokens: null, outputTokens: null, cost: null}},
    {id: 'x1', seq: 3, type: 'tool.result', requestId: 't1', decision: 'denied', spans: [], paths: []},
    {id: 'q2', seq: 4, type: 'model.request', callId: 'c2', input: {prior: ['r1'], results: ['x1']}},
    {id: 'r2', seq: 5, type: 'model.response', callId: 'c2', stop: 'tools', toolRequests: [{id: 't2', name: 'read_file', args: {path: 'app.py'}}], answer: null, usage: {inputTokens: 10, outputTokens: null, cost: null}},
    {id: 's', seq: 6, type: 'run.stop', reason: 'model-limit', counts: {modelCalls: 2, toolDispatches: 1, toolBytes: 0}, pending: ['t2']},
  ]}
  const steps = traceOf(run)
  assert.deepEqual(steps.map(step => step.kind), ['request', 'response', 'tool', 'request', 'response', 'stop'])
  assert.ok(steps[1].lines.includes('Token usage: not reported, so record it as unknown.'))
  assert.ok(steps[4].lines.includes('Token usage: 10 input, unknown output.'))
  assert.equal(steps[2].title, 'Your code runs read_file: denied')
  assert.ok(steps[3].lines.includes('Results sent back: read_file returned no content.'))
  assert.ok(steps[5].lines.includes('Not run: read_file(path: "app.py"). The limit was reached first.'))
})

test('the runs stay hidden until the learner commits a prediction', () => {
  let state = initialUnitProgress
  assert.equal(advanceUnit(state, {type: 'go', section: 'compare'}).section, 'idea')
  assert.ok(canOpen(state, 'predict'))
  assert.deepEqual(advanceUnit(state, {type: 'predict'}), state, 'an empty prediction is not saved')
  state = advanceUnit(state, {type: 'draft', text: '  It will guess.  '})
  state = advanceUnit(state, {type: 'predict'})
  assert.equal(state.predicted, true)
  assert.equal(state.prediction, 'It will guess.')
  assert.equal(state.section, 'baseline')
  assert.equal(advanceUnit(state, {type: 'draft', text: 'changed my mind'}).prediction, 'It will guess.', 'a saved prediction is locked')
  for (const section of sections) assert.equal(advanceUnit(state, {type: 'go', section}).section, section)
})

test('hints open one level at a time; the solution needs its own action', () => {
  let state = initialUnitProgress
  for (let count = 0; count < 5; count++) state = advanceUnit(state, {type: 'hint'})
  assert.equal(state.hints, 3)
  assert.equal(state.solution, false)
  state = advanceUnit(state, {type: 'answer', option: 'wrong'})
  state = advanceUnit(state, {type: 'answer', option: 'right'})
  assert.equal(state.answer, 'right')
  assert.equal(advanceUnit(state, {type: 'solution'}).solution, true)
  assert.deepEqual(advanceUnit(state, {type: 'restart'}), initialUnitProgress)
})

test('saved progress is checked before it is trusted', () => {
  const ids = unitLessons.map(lesson => lesson.id)
  const saved = readUnitProgress({
    [ids[0]]: {section: 'compare', prediction: 'A guess', predicted: true, answer: 'x', hints: 9, solution: true},
    [ids[1]]: {section: 'compare', prediction: '', predicted: true},
    [ids[2]]: {section: 'nowhere', hints: -2},
    'not-a-lesson': {section: 'idea'},
  }, ids)
  assert.deepEqual(Object.keys(saved), ids)
  assert.equal(saved[ids[0]].section, 'compare')
  assert.equal(saved[ids[0]].hints, 3)
  assert.equal(saved[ids[1]].predicted, false, 'a prediction needs words')
  assert.equal(saved[ids[1]].section, 'predict', 'the runs stay locked without one')
  assert.equal(saved[ids[2]].section, 'idea')
  assert.equal(saved[ids[2]].hints, 0)
  assert.deepEqual(readUnitProgress('nonsense', ids), {})
})

test('Learn lists unit 1 first, then the office lessons', () => {
  assert.deepEqual(catalogue.map(entry => entry.id), [...unitLessons.map(lesson => lesson.id), ...lessons.map(lesson => lesson.id)])
  assert.equal(new Set(catalogue.map(entry => entry.id)).size, catalogue.length)
  for (const entry of catalogue) assert.equal(isUnitLesson(entry.id), !entry.office)
  assert.ok(catalogue.filter(entry => !entry.office).every(entry => entry.part === 1))
})
