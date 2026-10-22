export type LessonStep = {
  title: string
  instruction: string
  eventId: string
  explanation: string
  watchLabel: string
}

export type Lesson = {
  id: string
  title: string
  topic: string
  summary: string
  task: string
  takeaway: string
  steps: LessonStep[]
  question: string
  answers: {text: string; explanation: string}[]
  correctAnswer: number
}

export const lessons: Lesson[] = [
  {
    id: 'handoffs', title: 'Follow a handoff', topic: 'Delegation',
    summary: 'Learn how one request becomes an assignment for a specialist.',
    task: 'Build a simple task list with an interface, an API and a quality review.',
    takeaway: 'The coordinator plans the work. Delegation gives a specialist a focused assignment.',
    steps: [
      {title: 'First, make a plan', eventId: 'plan', watchLabel: 'Show the plan',
        instruction: 'See where the coordinator splits the request into smaller assignments.',
        explanation: 'The plan is the coordinator’s outline of who should do what. It comes before any specialist starts working.'},
      {title: 'Hand off an assignment', eventId: 'delegate-frontend', watchLabel: 'Watch the handoff',
        instruction: 'Watch the path from the coordinator to Frontend. Its status changes to Assigned.',
        explanation: 'This is delegation: Frontend receives its own instructions. Assigned means it has a task, but has not started work yet.'},
      {title: 'Work begins', eventId: 'tool-frontend', watchLabel: 'Watch Frontend work',
        instruction: 'Look at Frontend’s workstation as its status changes from Assigned to Working.',
        explanation: 'Working is a separate stage from being assigned. Here, the gestures illustrate work in a scripted simulation; no files or tools are actually used.'},
    ],
    question: 'What does a delegation event tell you?', correctAnswer: 1,
    answers: [
      {text: 'The whole mission is finished.', explanation: 'A mission finishes at the Complete event. Delegation happens earlier.'},
      {text: 'A specialist has received an assignment.', explanation: 'Exactly. Delegation hands a focused assignment from the coordinator to a specialist.'},
      {text: 'A specialist has returned its result.', explanation: 'A Result event shows work coming back. Delegation sends an assignment out.'},
    ],
  },
  {
    id: 'specialists', title: 'Specialists at work', topic: 'Agent states',
    summary: 'Tell the difference between receiving work, doing it and returning a result.',
    task: 'Prepare an interface, API design and quality review for a community noticeboard.',
    takeaway: 'Assigned, Working and Complete describe different moments in a specialist’s contribution.',
    steps: [
      {title: 'An assignment arrives', eventId: 'delegate-frontend', watchLabel: 'Watch the assignment',
        instruction: 'Look for the amber Assigned label on Frontend’s station.',
        explanation: 'Frontend now has a focused task. An assignment is a handoff, not evidence that the work is already finished.'},
      {title: 'The specialist gets to work', eventId: 'tool-frontend', watchLabel: 'Watch the specialist',
        instruction: 'Watch Frontend’s gestures and the green Working label.',
        explanation: 'The specialist is shown working on its assignment. In this simulation, the Tool card is illustrative: no real tool is executed.'},
      {title: 'A result comes back', eventId: 'result-frontend', watchLabel: 'Watch the result return',
        instruction: 'Follow the return path to the coordinator. Frontend’s label changes to Complete.',
        explanation: 'Frontend has finished its portion and returned a result. The other specialists and the coordinator may still have work to do.'},
    ],
    question: 'Frontend returned a result. Is the whole mission necessarily finished?', correctAnswer: 0,
    answers: [
      {text: 'No. Other work and the coordinator’s review may remain.', explanation: 'Exactly. One specialist finishing is different from the whole mission completing.'},
      {text: 'Yes. The first result always completes the mission.', explanation: 'A result only completes that specialist’s portion. Look for the final Complete event for the mission.'},
      {text: 'No. It means Frontend has only just received its task.', explanation: 'Receiving a task is Assigned. A returned result means that specialist has finished its contribution.'},
    ],
  },
  {
    id: 'integration', title: 'Close the loop', topic: 'Mission completion',
    summary: 'See how individual contributions lead to a completed mission.',
    task: 'Plan an interface, API and quality checks for a shared weekend planner.',
    takeaway: 'Specialist results are contributions. The coordinator closes the mission after the team’s work comes back.',
    steps: [
      {title: 'Receive a contribution', eventId: 'result-frontend', watchLabel: 'Watch the first return',
        instruction: 'Follow Frontend’s result back to the coordinator.',
        explanation: 'The coordinator receives one contribution. Frontend is complete, but the mission still includes Backend and QA Tester.'},
      {title: 'Gather the team’s work', eventId: 'result-qa', watchLabel: 'Show all results returned',
        instruction: 'Look at the three specialists. Each has now returned its portion.',
        explanation: 'All specialist contributions are back. The coordinator can now bring the work together. This trace illustrates the sequence; it does not generate actual deliverables.'},
      {title: 'Complete the mission', eventId: 'complete', watchLabel: 'Show mission completion',
        instruction: 'Watch the trace reach Mission complete, after the specialist results.',
        explanation: 'The final event closes the whole mission. In live mode, the coordinator returns an integrated response; this lesson shows a deterministic example of that workflow.'},
    ],
    question: 'Which signal tells you the whole mission has finished?', correctAnswer: 2,
    answers: [
      {text: 'A specialist receives an assignment.', explanation: 'An assignment starts a specialist’s contribution. It does not close the mission.'},
      {text: 'The first specialist returns a result.', explanation: 'That is one contribution. Other specialists and the coordinator may still be working.'},
      {text: 'The final Mission complete event.', explanation: 'Exactly. It closes the mission after the specialist contributions have returned.'},
    ],
  },
]

export type LessonProgress = {
  phase: 'intro' | 'observe' | 'check' | 'complete'
  step: number
  observed: boolean
  answer: number | null
}
export const initialLessonProgress: LessonProgress = {phase: 'intro', step: 0, observed: false, answer: null}
export type LessonAction = {type: 'begin' | 'observe' | 'next' | 'back'} | {type: 'answer'; answer: number}

export function advanceLesson(state: LessonProgress, action: LessonAction, lesson: Lesson): LessonProgress {
  if (action.type === 'begin' && state.phase === 'intro') return {...initialLessonProgress, phase: 'observe'}
  if (action.type === 'observe' && state.phase === 'observe') return {...state, observed: true}
  if (action.type === 'next' && state.phase === 'observe' && state.observed) {
    return state.step === lesson.steps.length - 1
      ? {...state, phase: 'check', answer: null}
      : {...state, step: state.step + 1, observed: false}
  }
  if (action.type === 'back' && (state.phase === 'observe' || state.phase === 'check')) {
    return {...state, phase: 'observe', step: state.phase === 'check' ? lesson.steps.length - 1 : Math.max(0, state.step - 1), observed: false, answer: null}
  }
  if (action.type === 'answer' && state.phase === 'check' && lesson.answers[action.answer]) {
    return {...state, answer: action.answer, phase: action.answer === lesson.correctAnswer ? 'complete' : 'check'}
  }
  return state
}
