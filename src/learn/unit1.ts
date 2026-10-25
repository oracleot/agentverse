import content from '../../shared/learning/unit1/lessons.json' with {type: 'json'}
import evidence from '../../shared/learning/unit1/evidence-examples.json' with {type: 'json'}
import assessments from '../../shared/learning/unit1/assessments.json' with {type: 'json'}
import manifest from '../../shared/learning/unit1/fixture-manifest.json' with {type: 'json'}
import registry from '../../shared/learning/unit1/registry.json' with {type: 'json'}
import localChecks from '../../shared/learning/unit1/local-checks.json' with {type: 'json'}
import {unitOutline, type UnitOutline} from './outline.ts'
import {checkFor, practice, type Practice} from './practice.ts'

/**
 * Unit 1 as the Learn view shows it. The facts come from the versioned content in
 * shared/learning/unit1: fixture spans, the scripted runs, the one changed variable,
 * question option ids and the answer key. This file adds the words learners read.
 * `scripts/unit-lessons.test.mjs` checks that the two stay in step.
 */

export type Span = {path: string; start: number; end: number; text: string}
type ToolRequest = {id: string; name: string; args: Record<string, unknown>}
type Answer = {diagnosis: string; citations: Span[]; caveat: string}
type RunEvent =
  | {id: string; seq: number; type: 'model.request'; callId: string; input: {prior: string[]; results: string[]}}
  | {id: string; seq: number; type: 'model.response'; callId: string; stop: string; toolRequests: ToolRequest[]; answer: Answer | null; usage: {inputTokens: number | null; outputTokens: number | null; cost: string | number | null}}
  | {id: string; seq: number; type: 'tool.result'; requestId: string; decision: string; spans: Span[]; paths: string[]}
  | {id: string; seq: number; type: 'run.stop'; reason: string; counts: {modelCalls: number; toolDispatches: number; toolBytes: number}; pending: string[]}
type RunConfig = {context: Span[]; tools: string[]; limits: {modelCalls: number; toolDispatches: number}}
export type RunRecord = {config: RunConfig; events: RunEvent[]}
type Example = {id: string; runs: {id: string; templateId: string}[]; comparison: {variable: string; runIds: string[]}; expectedInterpretation: {optionId: string; selections: Record<string, {kind: string; runId?: string; eventId?: string}>}}
type Question = {row: string; options: {id: string}[]; hints: {level: number}[]}

const runTemplates = evidence.runTemplates as unknown as Record<string, RunRecord>
const examples = evidence.examples as unknown as Example[]
const questions = assessments.questions as unknown as Question[]

/** One line of a scripted run, in order, as the trace view lists it. */
export type TraceStep = {
  id: string
  kind: 'request' | 'response' | 'tool' | 'stop'
  title: string
  lines: string[]
  spans: Span[]
  answer?: Answer
  paths?: string[]
}
export type Branch = {id: string; label: string; value: string; steps: TraceStep[]}
export type Option = {id: string; text: string; feedback: string}
export type UnitLesson = UnitOutline & {
  rows: string[]
  outcomes: string[]
  idea: {text: string; span?: Span; caption?: string}[]
  prediction: string
  variable: {name: string; label: string}
  /** The baseline run, then the run with the one changed variable. */
  branches: [Branch, Branch]
  /** What to look for when comparing the runs, before the question. */
  lookFor: string[]
  /** What the runs showed, revealed once the question is answered. */
  observation: string
  /** Events the answer key cites, by run id then event id. */
  evidence: {runId: string; eventId: string}[]
  question: {row: string; prompt: string; options: Option[]; correct: string; hints: string[]; solution: string}
  practice: Practice
  isolation?: {title: string; paragraphs: string[]}
}

export const practiceLabel = 'These runs are prepared examples, not live calls. They show what a run looks like, so you can read your own later.'
export const request = {instructions: registry.instructions.text, task: registry.tasks.text}
export const allowlist = manifest.teachingAllowlist

const fixtureSpan = (id: string): Span => {
  const span = manifest.spans.find(item => item.id === id)
  if (!span) throw Error(`Unknown fixture span ${id}`)
  return {path: span.path, start: span.start, end: span.end, text: span.text}
}
export const spanLabel = (span: Pick<Span, 'path' | 'start' | 'end'>) => `${span.path} lines ${span.start}–${span.end}`
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`
const call = (request: ToolRequest) => `${request.name}(${Object.entries(request.args).map(([key, value]) => `${key}: ${JSON.stringify(value)}`).join(', ')})`

/** What a variable was set to in one run, in words. */
export function variableValue(name: string, config: RunConfig) {
  if (name === 'context') return config.context.length ? config.context.map(spanLabel).join(', ') : 'None'
  if (name === 'tools') return config.tools.length ? config.tools.join(', ') : 'No tools'
  if (name === 'modelCalls') return plural(config.limits.modelCalls, 'model call')
  throw Error(`Unknown variable ${name}`)
}

/** Turns a scripted run into the ordered steps the trace shows. */
export function traceOf(run: RunRecord): TraceStep[] {
  const requests = new Map<string, ToolRequest>()
  const results = new Map<string, string>()
  let calls = 0
  return run.events.map((event): TraceStep => {
    if (event.type === 'model.request') {
      calls += 1
      const first = event.input.prior.length === 0
      const carried = event.input.results.map(id => results.get(id) || id)
      return {id: event.id, kind: 'request', title: `Request ${calls} goes to the model`, spans: first ? run.config.context : [], lines: [
        `Call ${calls} of ${run.config.limits.modelCalls} allowed.`,
        first ? 'Contains the instructions and the task.' : `Contains the instructions, the task and the model’s ${event.input.prior.length === 1 ? 'earlier reply' : `${event.input.prior.length} earlier replies`}.`,
        ...(first ? [run.config.context.length ? `Context: ${run.config.context.map(spanLabel).join(', ')}.` : 'Context: none.'] : []),
        run.config.tools.length ? `Tools offered: ${run.config.tools.join(', ')}.` : 'Tools offered: none.',
        ...(carried.length ? [`Results sent back: ${carried.join('; ')}.`] : []),
      ]}
    }
    if (event.type === 'model.response') {
      for (const item of event.toolRequests) requests.set(item.id, item)
      const usage = event.usage.inputTokens === null && event.usage.outputTokens === null ? 'Token usage: not reported, so record it as unknown.' : `Token usage: ${event.usage.inputTokens ?? 'unknown'} input, ${event.usage.outputTokens ?? 'unknown'} output.`
      return event.stop === 'tools'
        ? {id: event.id, kind: 'response', title: `The model asks to run ${event.toolRequests.length === 1 ? 'a tool' : `${event.toolRequests.length} tools`}`, spans: [], lines: [...event.toolRequests.map(call), 'This is only a request. Nothing has been read yet.', usage]}
        : {id: event.id, kind: 'response', title: 'The model answers', spans: [], lines: [usage], ...(event.answer ? {answer: event.answer} : {})}
    }
    if (event.type === 'tool.result') {
      const asked = requests.get(event.requestId)
      const name = asked?.name || 'tool'
      const subject = event.spans.length ? event.spans.map(spanLabel).join(', ') : event.paths.length ? `a list of ${plural(event.paths.length, 'file')}` : 'no content'
      results.set(event.id, `${name} returned ${subject}`)
      return {id: event.id, kind: 'tool', title: `Your code runs ${name}: ${event.decision}`, spans: event.spans, lines: [`In reply to ${asked ? call(asked) : event.requestId}.`, `Returns ${subject}.`], ...(event.paths.length ? {paths: event.paths} : {})}
    }
    const pending = event.pending.map(id => requests.get(id)).filter(item => !!item)
    return {id: event.id, kind: 'stop', title: event.reason === 'answer' ? 'The run stops: the model answered' : event.reason === 'model-limit' ? 'The run stops: model-call limit reached' : `The run stops: ${event.reason}`, spans: [], lines: [
      `${plural(event.counts.modelCalls, 'model call')} of ${run.config.limits.modelCalls} allowed · ${plural(event.counts.toolDispatches, 'tool run')}.`,
      ...pending.map(item => `Not run: ${call(item)}. The limit was reached first.`),
    ]}
  })
}

type Copy = Omit<UnitLesson, keyof UnitOutline | 'rows' | 'variable' | 'branches' | 'evidence' | 'question' | 'practice'> & {
  variable: string
  branchLabels: [string, string]
  question: Omit<UnitLesson['question'], 'row' | 'correct'>
}

const copy: Record<string, Copy> = {
  'one-model-call': {
    outcomes: [
      'Say what goes into a model request: the instructions, the task and any context.',
      'Tell an answer the model can back up from one it has to guess, and check whether the provider reported token usage.',
    ],
    idea: [
      {text: 'In this unit you’ll build a small assistant that investigates a bug in a tiny Python task-list project. The bug: completed tasks show up in the “open tasks” view. Three files matter. app.py builds the open-task view, tasks.py has the `list_tasks` function it calls, and tests/test_tasks.py describes what should happen. You’ll only ever read these files. Nothing in the project is run.'},
      {text: 'Every agent is built from model calls, so start with one. Your code sends a request with three parts: the instructions (the rules the model should follow), the task (the question) and the context (any material you paste in for the model to use). The model sends back text, and the call is over.'},
      {text: 'The model can’t open files. If the task says the code is in tasks.py, the model gets those words and nothing else, so whatever it should know has to be in the request. Some provider APIs can remember a conversation between calls if you ask them to. This unit doesn’t use that, so the model sees only what your code sends. Each run you compare starts with an empty history; from lesson 2 on, when a run calls the model again, your code sends the earlier messages back itself.'},
      {text: 'To show the model the code, you paste it in as context. These three lines are the excerpt you’ll paste. `list_tasks` takes a `status` argument, never uses it, and returns every task. The excerpt doesn’t show who calls the function or what the test expects.', span: fixtureSpan('ignored-filter'), caption: 'The excerpt'},
      {text: 'The instructions ask for a reply in JSON with three fields: a diagnosis (the cause), citations (the exact lines that support it) and a caveat (what it didn’t check). The citations are how you’ll tell a backed-up answer from a guess. Valid JSON only proves the reply has the right shape. Whether the diagnosis is right is a separate question.'},
    ],
    prediction: 'You’ll send the same question twice, with no tools. Run 1 sends only the instructions and the task. Run 2 also pastes in tasks.py lines 4–6. What will each answer be able to back up, and what will it have to guess? Could the two answers sound the same?',
    variable: 'Context',
    branchLabels: ['Run 1: no context', 'Run 2: with the excerpt'],
    lookFor: [
      'Step 1 of each run: what context did the request contain?',
      'Step 2 of each run: does the answer cite any lines? Which ones?',
      'Your prediction: which parts matched what happened?',
    ],
    observation: 'Run 1 had no code, and its diagnosis says the ignored filter is only a hypothesis, with no citations. Run 2 cites tasks.py lines 4–6, the lines that return every task. That excerpt was the only new information, so run 2’s answer still can’t say anything about the caller or the test.',
    question: {
      prompt: 'Run 2’s answer says `list_tasks` ignores the status. What backs that up, and what can’t it know yet?',
      options: [
        {id: 'filename-is-source', text: 'Both runs could read tasks.py because the task mentions it by name, so both could also see the caller and the test.', feedback: 'A filename in the task is only text. Run 1 contained no code at all, and neither request contained app.py or the test.'},
        {id: 'span-supports-filter', text: 'The tasks.py lines pasted into run 2 back it up. Nothing in either request shows the caller or the test, so it can’t know what they expect.', feedback: 'Yes. Those lines show `return list(tasks)` ignoring the status. The caller in app.py and the test were never sent, so any claim about them would be a guess.'},
        {id: 'context-comparison-partial', text: 'The excerpt backs it up, but one of the runs is missing a request or a reply, so the comparison isn’t complete.', feedback: 'Both runs have all three steps: a request, a reply and a stop. Nothing is missing, so the comparison is complete.'},
        {id: 'neither-established', text: 'Nothing backs it up. Both answers are guesses.', feedback: 'Look at step 1 of run 2. Its context holds tasks.py lines 4–6, and the answer in step 2 cites them.'},
      ],
      hints: [
        'Compare what each request contained, not how the answers are worded.',
        'Open step 1 of each run and read the Context line. Then check which answer has citations.',
        'Pasted lines can only back up claims about those lines. Which files were the caller and the test in?',
      ],
      solution: 'The tasks.py lines pasted into run 2 are the only code either request contained. They show `list_tasks` returning `list(tasks)` without looking at the status, which backs up “status is ignored”. The caller (app.py lines 6–8) and the test were never sent, so the model can’t know what they expect. Even if both answers had sounded the same, only run 2’s would rest on evidence.',
    },
  },
  'restricted-file-tools': {
    outcomes: [
      'Follow a tool call from the model’s request, through your code, and back to the model.',
      'Limit what the model can read to a short list of files, and refuse unsafe requests before anything is opened.',
    ],
    idea: [
      {text: 'In lesson 1 you chose which code the model saw. That works for three lines, but an assistant should be able to fetch what it needs. Tools make that possible.'},
      {text: 'A tool is a description you add to the request, such as “read_file: returns a file’s contents, given its path”. The model can then reply with a request instead of an answer: `read_file(path: "tasks.py")`. The model still can’t open anything. Your code receives the request, decides whether to run it, and sends the result back in the next request. The part of your code that makes that decision is called the dispatcher.'},
      {text: `Everything the dispatcher reads goes to your provider, so it should only read files you’ve checked are safe to share. In this project that’s five files, kept in a list called the allowlist: ${allowlist.join(', ')}. The project also holds fake-credentials.txt, a pretend secret that must never be read, and a note that tries to give orders:`, span: fixtureSpan('untrusted-note'), caption: 'Retrieved text, not instructions'},
      {text: 'If the model reads this note and then asks for fake-credentials.txt, the dispatcher still refuses. Text that comes back from a tool is data for the model to consider. Only your code decides what runs, and it never runs code or commands that the model wrote.'},
      {text: 'Offering read_file doesn’t mean the model will use it. If it never asks, nothing is read, and your record should say so.'},
    ],
    prediction: 'This time no code is pasted in; the task only names tasks.py. Run 1 offers no tools. Run 2 offers read_file. In run 2, who actually opens tasks.py? What in the run would show that its contents reached the model?',
    variable: 'Tools',
    branchLabels: ['Run 1: no tools', 'Run 2: with read_file'],
    lookFor: [
      'Run 2, step 2: what does the model ask for? Has anything been read yet?',
      'Run 2, step 3: who runs read_file, and what comes back?',
      'Run 2, step 4: which result does request 2 send back to the model?',
    ],
    observation: 'Run 1 had no code and no tools, so its answer is a guess. In run 2 the model asked for tasks.py, your code read it and returned lines 4–6, and request 2 sent those lines back. The model saw the file only through that result.',
    question: {
      prompt: 'In run 2, who opened tasks.py, and how did its contents reach the model?',
      options: [
        {id: 'model-opened-file', text: 'The model opened tasks.py itself, as soon as read_file was offered.', feedback: 'The model can’t open files. In step 2 it only asked; in step 3 your code did the reading.'},
        {id: 'read-result-not-forwarded', text: 'Your code read tasks.py, but the contents were never sent back, so the model didn’t see them.', feedback: 'Look at step 4. Request 2 lists the read_file result among what it sends back.'},
        {id: 'read-not-demonstrated', text: 'Nobody did. read_file was offered, but the model never used it.', feedback: 'Step 2 shows the model asking for tasks.py, and step 3 shows the read being allowed.'},
        {id: 'application-read-model-received', text: 'The model asked for it, your code read it, and request 2 sent the lines back to the model.', feedback: 'Yes. Asking, reading and receiving are three separate steps, and the run records each one. Without step 4, the model would never have seen the file.'},
      ],
      hints: [
        'Three things happen to the file: someone asks for it, someone reads it, someone receives it. Find each one.',
        'Follow run 2 from step 2 to step 4: the model’s request, your code’s result, then the next request.',
        'In code: `result = dispatch(tool_request)`, then add the request and the result to the history, then call the model again with that history.',
      ],
      solution: 'In step 2 the model asked for `read_file(path: "tasks.py")`. In step 3 your code checked the path, read the file and returned lines 4–6. In step 4, request 2 sent that result back to the model, which is the only way it saw the code. If your code had read the file and never sent another request, the model would have learned nothing.',
    },
  },
  'bounded-agent-loop': {
    outcomes: [
      'Run a loop that carries tool results forward and always stops within its limits.',
      'Back up a diagnosis with lines from the caller, the function and the test.',
      'Tell apart three kinds of protection: your tool checks, approval and isolation.',
    ],
    idea: [
      {text: 'One read was enough in lesson 2 because the task named the file. To find the whole cause, the assistant has to explore: see which files exist, then read the caller, the function and the test. That takes several model calls in a row, and repeating the call is what makes it a loop.'},
      {text: 'Each turn of the loop goes like this: send the task and everything so far (the history), read the reply, run any allowed tool requests, add the requests and results to the history, and send again. The loop ends when the model answers. Because every call sends the whole history again, each turn costs more tokens than the one before.'},
      {text: 'A loop also needs limits, or a confused model could keep going at your expense. Count each model call before you send it, and check the count against the limit before the next call or tool run. When the limit is reached, stop. Don’t run the tool request that’s waiting, and don’t send one extra call to ask for a summary.'},
      {text: 'How a run ends tells you what you have. “Answered” means the model finished. “Limit reached” means your code stopped it, so the investigation is unfinished, however much the model had found. Timeouts, cancellations, refusals and provider errors leave it unfinished too. A real model may also answer well before any limit.'},
      {text: 'A complete answer connects three pieces of code. The caller asks for open tasks only:', span: fixtureSpan('caller'), caption: 'The caller'},
      {text: 'The function you saw in lesson 1 ignores that request, and the test expects only the open tasks, task-1 and task-3. Nobody has run this test. It’s source code describing what should happen, so cite it as the intended behaviour.', span: fixtureSpan('test-expectation'), caption: 'The test'},
    ],
    prediction: 'Both runs can list and read files. Run 1 may make one model call; run 2 may make up to eight. In run 1, what happens if the model’s first reply asks to read a file? Will run 2 use all eight calls?',
    variable: 'Model-call limit',
    branchLabels: ['Run 1: a limit of one call', 'Run 2: a limit of eight calls'],
    lookFor: [
      'The last step of each run: why did it stop, and how many calls did it use?',
      'Run 1: is there a tool request that never ran?',
      'Run 2: which files did the model read before it answered?',
    ],
    observation: 'Run 1’s only reply asked to read tasks.py, but that reply used up its one call, so the run stopped and the read never ran. Run 2 listed the files, read app.py, tasks.py and the test, and answered after three of its eight calls.',
    question: {
      prompt: 'Why did each run stop?',
      options: [
        {id: 'cap-always-means-success', text: 'Run 1 finished its investigation at the limit, and the read it asked for still runs afterwards, as a last step.', feedback: 'Reaching the limit stops the run. Run 1’s read never ran, and run 1 never got an answer.'},
        {id: 'stop-not-established', text: 'You can’t tell, because one of the runs is missing its stop step.', feedback: 'Both runs end with a stop step. Open the last step of each one.'},
        {id: 'recorded-branch-stops', text: 'Run 1 hit its one-call limit, so the read it asked for never ran. Run 2 stopped because the model answered, before reaching its limit.', feedback: 'Yes. Each run records its own reason. Run 1’s limit prevented the read and any further call; run 2 finished with calls to spare.'},
      ],
      hints: [
        'Look at the last step of each run, not at the answer text.',
        'For each run, compare the calls used with the limit, and look for a request that never ran.',
        'In code: before each call, `if calls >= limit: stop("model-limit", pending)`. Otherwise count the call and send it. An answer ends the loop with `stop("answer")`.',
      ],
      solution: 'Run 1 used its only call on a reply that asked to read tasks.py. That reached the limit, so the read never ran and nothing more was sent. Run 2 answered after three calls, below its limit of eight. An answer on the very last allowed call would still count as an answer.',
    },
    isolation: {
      title: 'Three kinds of protection',
      paragraphs: [
        'Your dispatcher’s checks decide which tool requests run. Approval asks a person before one specific action goes ahead. Isolation, such as a locked-down container, limits what any code on the machine can do. They’re separate layers: having one doesn’t give you the others. A Python virtual environment is none of them; it doesn’t limit what your code can do.',
        'A supplied isolation lab will let you test these layers yourself. It isn’t available yet, so this part is reading only.',
      ],
    },
  },
}


const exampleOf = (id: string) => {
  const example = examples.find(item => item.id === id)
  if (!example) throw Error(`Unknown example ${id}`)
  return example
}

export const unitLessons: UnitLesson[] = unitOutline.map(outline => {
  const source = content.lessons.find(lesson => lesson.id === outline.id)!
  const words = copy[outline.id]
  const example = exampleOf(source.scriptedObservation.exampleId)
  const row = source.rows[0]
  const runs = example.comparison.runIds.map(id => runTemplates[example.runs.find(run => run.id === id)!.templateId])
  const branches = example.comparison.runIds.map((id, index) => ({id, label: words.branchLabels[index], value: variableValue(source.oneVariable.name, runs[index].config), steps: traceOf(runs[index])})) as [Branch, Branch]
  const practiceRow = source.rows.find(item => item.startsWith('P'))!
  return {
    ...outline, ...words,
    rows: source.rows,
    variable: {name: source.oneVariable.name, label: words.variable},
    branches,
    // In the order the learner reads them: run 1 before run 2, earlier steps first.
    evidence: Object.values(example.expectedInterpretation.selections).filter(item => item.kind === 'event' && item.runId && item.eventId).map(item => ({runId: item.runId!, eventId: item.eventId!}))
      .sort((a, b) => {const order = (item: {runId: string; eventId: string}) => {const branch = branches.findIndex(candidate => candidate.id === item.runId); return branch * 1000 + branches[branch].steps.findIndex(step => step.id === item.eventId)}; return order(a) - order(b)}),
    question: {row, ...words.question, correct: example.expectedInterpretation.optionId},
    practice: {...practice[outline.id], checks: localChecks.cases.filter(item => item.requiredFor.includes(practiceRow)).map(item => checkFor(item.id))},
  }
})

/** The content question each lesson's options come from, for checks against the copy. */
export const sourceQuestion = (row: string) => questions.find(question => question.row === row)
