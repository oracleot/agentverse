import test from 'node:test'
import assert from 'node:assert/strict'
import {advanceLesson, initialLessonProgress, lessons} from '../src/lessons.ts'
import {createEvents, initialAgents} from '../src/model.ts'

test('every lesson watches real simulation events and finishes through its own question', () => {
  for (const lesson of lessons) {
    const events = createEvents(initialAgents, lesson.task)
    let state = advanceLesson(initialLessonProgress, {type: 'begin'}, lesson)
    for (let index = 0; index < lesson.steps.length; index++) {
      assert.ok(events.some(event => event.id === lesson.steps[index].eventId))
      assert.equal(state.step, index)
      assert.deepEqual(advanceLesson(state, {type: 'next'}, lesson), state, 'watching is required before Next')
      state = advanceLesson(state, {type: 'observe'}, lesson)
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

test('back revisits a moment without retaining the previous answer or observation', () => {
  const lesson = lessons[0]
  let state = {...initialLessonProgress, phase: 'check', step: 2, observed: true, answer: 0}
  state = advanceLesson(state, {type: 'back'}, lesson)
  assert.deepEqual(state, {phase: 'observe', step: 2, observed: false, answer: null})
  assert.equal(advanceLesson(state, {type: 'back'}, lesson).step, 1)
  assert.equal(advanceLesson(initialLessonProgress, {type: 'answer', answer: lesson.correctAnswer}, lesson).phase, 'intro')
})
