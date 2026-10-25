import content from '../../shared/learning/unit1/lessons.json' with {type: 'json'}

/** What the lesson lists need about unit 1, without loading its runs and questions. */
export type UnitOutline = {id: string; number: number; title: string; topic: string; summary: string; minutes: number}

const copy: Record<string, Pick<UnitOutline, 'topic' | 'summary' | 'minutes'>> = {
  'one-model-call': {topic: 'Model calls', summary: 'See what a model can and can’t back up from a single request.', minutes: 12},
  'restricted-file-tools': {topic: 'Tool calling', summary: 'Let the model ask for a file, while your code decides what it may read.', minutes: 15},
  'bounded-agent-loop': {topic: 'The loop', summary: 'Repeat the call until the model answers or a limit stops it.', minutes: 18},
}

export const unitVersion = content.version
export const unitOutline: UnitOutline[] = content.lessons.map(lesson => ({id: lesson.id, number: lesson.number, title: lesson.title, ...copy[lesson.id]}))
