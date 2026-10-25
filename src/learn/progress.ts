/**
 * Where a learner is in a unit 1 lesson. The sections follow the content's sequence:
 * the idea, a prediction, the baseline run, the one changed variable, the comparison,
 * a question about it and the Python exercise. Navigation is open, except that the
 * scripted runs stay hidden until the learner has written a prediction.
 */
export const sections = ['idea', 'predict', 'baseline', 'change', 'compare', 'check', 'practice'] as const
export type Section = typeof sections[number]

export const sectionLabels: Record<Section, string> = {
  idea: 'The idea', predict: 'Predict', baseline: 'Run 1', change: 'Run 2', compare: 'Compare', check: 'Check', practice: 'Build it in Python',
}

export type UnitProgress = {
  section: Section
  /** The learner's own words, written before either run is shown. */
  prediction: string
  predicted: boolean
  /** The chosen option's id from the lesson's question. */
  answer: string | null
  /** How many of the three hint levels the learner has opened. */
  hints: number
  solution: boolean
}
export const initialUnitProgress: UnitProgress = {section: 'idea', prediction: '', predicted: false, answer: null, hints: 0, solution: false}

export type UnitAction =
  | {type: 'go'; section: Section}
  | {type: 'draft'; text: string}
  | {type: 'predict'}
  | {type: 'answer'; option: string}
  | {type: 'hint'}
  | {type: 'solution'}
  | {type: 'restart'}

export const maxPrediction = 600
export const hintLevels = 3

/** The runs and everything after them wait for a prediction, so the learner commits before seeing results. */
export const needsPrediction = (section: Section) => sections.indexOf(section) > sections.indexOf('predict')
export const canOpen = (state: UnitProgress, section: Section) => state.predicted || !needsPrediction(section)

export function advanceUnit(state: UnitProgress, action: UnitAction): UnitProgress {
  switch (action.type) {
    case 'go': return canOpen(state, action.section) ? {...state, section: action.section} : state
    case 'draft': return state.predicted ? state : {...state, prediction: action.text.slice(0, maxPrediction)}
    case 'predict': return state.predicted || !state.prediction.trim() ? state : {...state, predicted: true, prediction: state.prediction.trim(), section: 'baseline'}
    case 'answer': return {...state, answer: action.option}
    case 'hint': return {...state, hints: Math.min(hintLevels, state.hints + 1)}
    case 'solution': return {...state, solution: true}
    case 'restart': return initialUnitProgress
  }
}

/** Saved progress from this browser, keeping only well-formed entries for the given lessons. */
export function readUnitProgress(value: unknown, lessonIds: string[]): Record<string, UnitProgress> {
  const result: Record<string, UnitProgress> = {}
  if (!value || typeof value !== 'object') return result
  for (const id of lessonIds) {
    const item = (value as Record<string, Partial<UnitProgress>>)[id]
    if (!item || typeof item !== 'object') continue
    const predicted = item.predicted === true && typeof item.prediction === 'string' && !!item.prediction.trim()
    const section = sections.includes(item.section as Section) ? item.section as Section : 'idea'
    result[id] = {
      section: predicted || !needsPrediction(section) ? section : 'predict',
      prediction: typeof item.prediction === 'string' ? item.prediction.slice(0, maxPrediction) : '',
      predicted,
      answer: typeof item.answer === 'string' ? item.answer : null,
      hints: Number.isInteger(item.hints) ? Math.max(0, Math.min(hintLevels, item.hints as number)) : 0,
      solution: item.solution === true,
    }
  }
  return result
}
