import {initialAgents} from './model.ts'
import {compileScenario, findScenario} from './scenarios.ts'
import {unitOutline} from './learn/outline.ts'

/**
 * An excerpt of the app's own source. Every line except a lone `…` must appear in
 * `file` (ignoring indentation), so the lessons cannot drift from the real code;
 * `scripts/lessons.test.mjs` checks this.
 */
export type Snippet = {file: string; code: string}

/**
 * A lesson moves through its steps in order:
 * - `concept` explains an idea, usually with real code. Next is available straight away.
 * - `watch` shows one trace event in the office, then explains it.
 * - `predict` asks what will happen first, then shows the event and explains it.
 */
export type LessonStep =
  | {kind: 'concept'; title: string; body: string[]; snippet?: Snippet; eventId?: undefined}
  | {kind: 'watch'; title: string; instruction: string; eventId: string; watchLabel: string; explanation: string; snippet?: Snippet}
  | {kind: 'predict'; title: string; question: string; options: string[]; correct: number; eventId: string; watchLabel: string; explanation: string; snippet?: Snippet}

export type Lesson = {
  id: string
  part: number
  title: string
  topic: string
  summary: string
  /** The prepared mission the lesson plays. The same mission can be simulated with your team or run live. */
  mission: string
  takeaway: string
  steps: LessonStep[]
  question: string
  answers: {text: string; explanation: string}[]
  correctAnswer: number
}

export const parts = [
  {id: 1, title: 'What an agent is', summary: 'One model, its tools and the loop that runs them.'},
  {id: 2, title: 'Many agents together', summary: 'How an orchestrator hands work to specialists and closes the mission.'},
]

export const lessons: Lesson[] = [
  {
    id: 'handoffs', part: 2, title: 'Follow a handoff', topic: 'Delegation',
    summary: 'Learn how one request becomes an assignment for a specialist.',
    mission: 'task-filters',
    takeaway: 'The coordinator plans the work. Delegation gives a specialist a focused assignment.',
    steps: [
      {kind: 'watch', title: 'First, make a plan', eventId: 'task-filters-plan', watchLabel: 'Show the plan',
        instruction: 'See where the coordinator splits the request into smaller assignments.',
        explanation: 'The plan is the coordinator’s outline of who should do what. It comes before any specialist starts working.'},
      {kind: 'watch', title: 'Hand off an assignment', eventId: 'task-filters-delegate-frontend', watchLabel: 'Watch the handoff',
        instruction: 'Watch the path from the coordinator to Frontend. Its status changes to Assigned.',
        explanation: 'This is delegation: Frontend receives its own instructions. Assigned means it has a task, but has not started work yet.'},
      {kind: 'watch', title: 'Work begins', eventId: 'task-filters-working-frontend', watchLabel: 'Watch Frontend work',
        instruction: 'Look at Frontend’s workstation as its status changes from Assigned to Working.',
        explanation: 'Working is a separate stage from being assigned. Frontend has sent its first request to its model; in this simulation, nothing is really called.'},
    ],
    question: 'What does a delegation event tell you?', correctAnswer: 1,
    answers: [
      {text: 'The whole mission is finished.', explanation: 'A mission finishes at the Complete event. Delegation happens earlier.'},
      {text: 'A specialist has received an assignment.', explanation: 'Exactly. Delegation hands a focused assignment from the coordinator to a specialist.'},
      {text: 'A specialist has returned its result.', explanation: 'A Result event shows work coming back. Delegation sends an assignment out.'},
    ],
  },
  {
    id: 'specialists', part: 2, title: 'Specialists at work', topic: 'Agent states',
    summary: 'Tell the difference between receiving work, doing it and returning a result.',
    mission: 'task-filters',
    takeaway: 'Assigned, Working and Complete describe different moments in a specialist’s contribution.',
    steps: [
      {kind: 'watch', title: 'An assignment arrives', eventId: 'task-filters-delegate-backend', watchLabel: 'Watch the assignment',
        instruction: 'Look for the amber Assigned label on Backend’s station.',
        explanation: 'Backend now has a focused task. An assignment is a handoff, not evidence that the work is already finished.'},
      {kind: 'watch', title: 'The specialist gets to work', eventId: 'task-filters-backend-read', watchLabel: 'Watch the specialist',
        instruction: 'Watch Backend walk to the server racks and the green Working label.',
        explanation: 'Backend is reading the file it has to change. The card shows exactly what the `read_file` tool returned.'},
      {kind: 'watch', title: 'A result comes back', eventId: 'task-filters-result-backend', watchLabel: 'Watch the result return',
        instruction: 'Follow the return path to the coordinator. Backend’s label changes to Complete.',
        explanation: 'Backend has finished its portion and returned a result. Frontend is still working, and the coordinator has yet to review.'},
    ],
    question: 'Frontend returned a result. Is the whole mission necessarily finished?', correctAnswer: 0,
    answers: [
      {text: 'No. Other work and the coordinator’s review may remain.', explanation: 'Exactly. One specialist finishing is different from the whole mission completing.'},
      {text: 'Yes. The first result always completes the mission.', explanation: 'A result only completes that specialist’s portion. Look for the final Complete event for the mission.'},
      {text: 'No. It means Frontend has only just received its task.', explanation: 'Receiving a task is Assigned. A returned result means that specialist has finished its contribution.'},
    ],
  },
  {
    id: 'integration', part: 2, title: 'Close the loop', topic: 'Mission completion',
    summary: 'See how individual contributions lead to a completed mission.',
    mission: 'task-filters',
    takeaway: 'Specialist results are contributions. The coordinator closes the mission after the team’s work comes back.',
    steps: [
      {kind: 'watch', title: 'Receive a contribution', eventId: 'task-filters-result-qa', watchLabel: 'Watch the first return',
        instruction: 'Follow QA Tester’s result back to the coordinator.',
        explanation: 'The coordinator receives one contribution. QA Tester is complete, but Backend and Frontend are still working.'},
      {kind: 'watch', title: 'Gather the team’s work', eventId: 'task-filters-review', watchLabel: 'Show all results returned',
        instruction: 'Look at the three specialists. Each has now returned its portion.',
        explanation: 'All specialist contributions are back, so the coordinator asks its model to review them and write one answer.'},
      {kind: 'watch', title: 'Complete the mission', eventId: 'task-filters-complete', watchLabel: 'Show mission completion',
        instruction: 'Watch the trace reach Mission complete, after the review.',
        explanation: 'The final event closes the whole mission with the coordinator’s integrated answer. Open the card to read it.'},
    ],
    question: 'Which signal tells you the whole mission has finished?', correctAnswer: 2,
    answers: [
      {text: 'A specialist receives an assignment.', explanation: 'An assignment starts a specialist’s contribution. It does not close the mission.'},
      {text: 'The first specialist returns a result.', explanation: 'That is one contribution. Other specialists and the coordinator may still be working.'},
      {text: 'The final Mission complete event.', explanation: 'Exactly. It closes the mission after the specialist contributions have returned.'},
    ],
  },
]

/** Every lesson Learn lists, in order: unit 1's lessons, which own the workspace, then the office lessons. */
export type LessonEntry = {id: string; part: number; title: string; topic: string; summary: string; length: string; office: boolean}
export const catalogue: LessonEntry[] = [
  ...unitOutline.map(lesson => ({id: lesson.id, part: 1, title: lesson.title, topic: lesson.topic, summary: lesson.summary, length: `Predict · compare · build · ~${lesson.minutes} min`, office: false})),
  ...lessons.map(lesson => ({id: lesson.id, part: lesson.part, title: lesson.title, topic: lesson.topic, summary: lesson.summary, length: lessonLength(lesson), office: true})),
]
export const isUnitLesson = (id: string | null) => unitOutline.some(lesson => lesson.id === id)

/** The trace a lesson plays in the office. */
export const lessonTrace = (lesson: Lesson) => compileScenario(findScenario(lesson.mission), initialAgents)

/** A rough length for the lesson list: reading an idea takes longer than watching a moment. */
export function lessonLength(lesson: Lesson) {
  const minutes = Math.max(2, Math.round(lesson.steps.reduce((total, step) => total + (step.kind === 'concept' ? 1.2 : 0.6), 0.5)))
  return `${lesson.steps.length} steps · 1 question · ~${minutes} min`
}

export type LessonProgress = {
  phase: 'intro' | 'observe' | 'check' | 'complete'
  step: number
  /** The step's event has been shown (watch and predict steps). */
  observed: boolean
  /** The option chosen on a predict step, before watching. */
  prediction: number | null
  answer: number | null
}
export const initialLessonProgress: LessonProgress = {phase: 'intro', step: 0, observed: false, prediction: null, answer: null}
export type LessonAction = {type: 'begin' | 'observe' | 'next' | 'back'} | {type: 'answer' | 'predict'; answer: number}

/** Whether a step is done enough to move on: an idea once read, an event once shown. */
const ready = (step: LessonStep, state: LessonProgress) => step.kind === 'concept' || state.observed

export function advanceLesson(state: LessonProgress, action: LessonAction, lesson: Lesson): LessonProgress {
  const step = lesson.steps[state.step]
  const fresh = {observed: false, prediction: null, answer: null}
  if (action.type === 'begin' && state.phase === 'intro') return {...initialLessonProgress, phase: 'observe'}
  if (action.type === 'predict' && state.phase === 'observe' && step.kind === 'predict' && !state.observed && step.options[action.answer]) return {...state, prediction: action.answer}
  if (action.type === 'observe' && state.phase === 'observe' && step.kind !== 'concept' && (step.kind !== 'predict' || state.prediction !== null)) return {...state, observed: true}
  if (action.type === 'next' && state.phase === 'observe' && ready(step, state)) {
    return state.step === lesson.steps.length - 1
      ? {...state, ...fresh, phase: 'check'}
      : {...state, ...fresh, step: state.step + 1}
  }
  if (action.type === 'back' && (state.phase === 'observe' || state.phase === 'check')) {
    return {...state, ...fresh, phase: 'observe', step: state.phase === 'check' ? lesson.steps.length - 1 : Math.max(0, state.step - 1)}
  }
  if (action.type === 'answer' && state.phase === 'check' && lesson.answers[action.answer]) {
    return {...state, answer: action.answer, phase: action.answer === lesson.correctAnswer ? 'complete' : 'check'}
  }
  return state
}
