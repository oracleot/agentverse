import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {advanceLesson, catalogue, initialLessonProgress, lessonTrace, lessons, parts} from '../src/lessons.ts'

test('every lesson watches real trace events and finishes through its own question', () => {
  for (const lesson of lessons) {
    const events = lessonTrace(lesson)
    assert.equal(new Set(events.map(event => event.id)).size, events.length, `${lesson.id}: event ids are unique`)
    let state = advanceLesson(initialLessonProgress, {type: 'begin'}, lesson)
    for (let index = 0; index < lesson.steps.length; index++) {
      const step = lesson.steps[index]
      assert.equal(state.step, index)
      if (step.kind === 'concept') {
        assert.deepEqual(advanceLesson(state, {type: 'observe'}, lesson), state, 'an idea has nothing to watch')
      } else {
        assert.ok(events.some(event => event.id === step.eventId), `${lesson.id}: ${step.eventId} is in the trace`)
        assert.deepEqual(advanceLesson(state, {type: 'next'}, lesson), state, 'watching is required before Next')
        if (step.kind === 'predict') {
          assert.ok(step.options[step.correct], `${lesson.id}: the prediction has a correct option`)
          assert.deepEqual(advanceLesson(state, {type: 'observe'}, lesson), state, 'predicting is required before watching')
          state = advanceLesson(state, {type: 'predict', answer: (step.correct + 1) % step.options.length}, lesson)
        }
        state = advanceLesson(state, {type: 'observe'}, lesson)
        if (step.kind === 'predict') assert.deepEqual(advanceLesson(state, {type: 'predict', answer: step.correct}, lesson), state, 'a prediction is locked once watched')
      }
      state = advanceLesson(state, {type: 'next'}, lesson)
    }
    assert.equal(state.phase, 'check')
    const wrongAnswer = (lesson.correctAnswer + 1) % lesson.answers.length
    state = advanceLesson(state, {type: 'answer', answer: wrongAnswer}, lesson)
    assert.equal(state.phase, 'check')
    assert.equal(state.answer, wrongAnswer)
    assert.equal(advanceLesson(state, {type: 'observe'}, lesson).phase, 'check', 'inspecting an event cannot complete a challenge')
    state = advanceLesson(state, {type: 'answer', answer: lesson.correctAnswer}, lesson)
    assert.equal(state.phase, 'complete')
    assert.equal(advanceLesson(state, {type: 'back'}, lesson).phase, 'complete')
  }
})

test('back revisits a step without retaining the previous answer, prediction or observation', () => {
  const lesson = lessons.find(item => item.steps.at(-1).kind === 'watch')
  const last = lesson.steps.length - 1
  let state = {...initialLessonProgress, phase: 'check', step: last, observed: true, prediction: 1, answer: 0}
  state = advanceLesson(state, {type: 'back'}, lesson)
  assert.deepEqual(state, {phase: 'observe', step: last, observed: false, prediction: null, answer: null})
  assert.equal(advanceLesson(state, {type: 'back'}, lesson).step, last - 1)
  assert.equal(advanceLesson(initialLessonProgress, {type: 'answer', answer: lesson.correctAnswer}, lesson).phase, 'intro')
})

test('code excerpts are real lines from the files they name', () => {
  const normalise = line => line.trim()
  for (const lesson of lessons) for (const step of lesson.steps) {
    if (!step.snippet) continue
    const source = readFileSync(new URL(`../${step.snippet.file}`, import.meta.url), 'utf8')
    for (const line of step.snippet.code.split('\n').map(normalise)) {
      if (!line || line === '…') continue
      assert.ok(source.includes(line), `${lesson.id} · “${step.title}”: not found in ${step.snippet.file}:\n${line}`)
    }
  }
})

test('lessons are grouped into parts, and each part has lessons', () => {
  for (const lesson of catalogue) assert.ok(parts.some(part => part.id === lesson.part), `${lesson.id} belongs to a part`)
  for (const part of parts) assert.ok(catalogue.some(lesson => lesson.part === part.id), `part ${part.id} has lessons`)
  assert.deepEqual(catalogue.map(lesson => lesson.part), [...catalogue.map(lesson => lesson.part)].sort(), 'lessons are listed in part order')
})
