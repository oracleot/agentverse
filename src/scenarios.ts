import type { Agent, RunEvent } from '../shared/trace.ts'
import { defaultOrchestrator, type Orchestrator } from '../shared/models.ts'
import { findProject, plantedNote } from './sampleProjects.ts'
import { describeCall, isRecordedTool, isWriteTool, SimulatedWorkspace, usableTools } from './simulatedTools.ts'

/**
 * Prepared missions, shared by Simulate and Live. Simulate compiles one into the trace
 * Live would produce for your team: the same steps, titles and wording as
 * `server/orchestrate.ts`, and real tool output from the mission's sample project.
 * Only the model's choices (the plan, each tool call, each answer) are scripted.
 * `server/simulate.test.ts` runs the real orchestrator on the same script to keep them in step.
 *
 * As in Live, specialists work in parallel unless an assignment `needs` another's
 * result, and after reviewing the results the orchestrator may send fixes back for
 * up to two fix rounds before it answers.
 */
export type Role = 'frontend' | 'backend' | 'qa'
/**
 * A tool call the model makes. A declined write is answered as Live answers it.
 * `run_tests` calls record their `output`; the sync test checks it against a real run.
 */
export type ScriptedCall = { id: string; tool: string; args: Record<string, unknown>; declined?: boolean; output?: string }
/**
 * One specialist's part: the assignment, the tool calls it makes when it has those tools,
 * and its answers with and without them. `needs` lists roles whose result it receives
 * before starting: one listed earlier in the same batch is waited for; any other hands
 * over its latest result.
 */
export type Assignment = { role: Role; task: string; needs?: Role[]; calls: ScriptedCall[]; result: string; withoutTools: string }
/** Work the orchestrator sends back after reviewing the results: its note, and the assignments. */
export type FixRound = { note: string; assignments: Assignment[] }
export type Scenario = {
  id: string
  title: string
  /** `lesson` missions accompany the Learn lessons; `team` missions use several specialists. */
  group: 'lesson' | 'team'
  briefing: string
  summary: string
  /** The sample project the mission works on; without one, agents have no workspace tools. */
  project?: string
  /** The orchestrator's plan; {frontend}, {backend} and {qa} become the team's names. */
  plan: string
  assignments: Assignment[]
  /** Fix rounds, sent only when every specialist in them could do its scripted work (see `resolveScript`). */
  fixRounds?: FixRound[]
  /** The orchestrator's integrated answer. */
  answer: string
  /** Its answer when the fix rounds do not happen; required with `fixRounds`. */
  answerWithoutFixes?: string
}

const reportsFix = [
  "import { db } from './db'",
  '',
  'export async function buildReport(id: string) {',
  "  const rows = await db.query('SELECT * FROM rows WHERE report_id = ?', [id])",
  '  const ids = [...new Set(rows.map(row => row.owner_id))]',
  "  const owners = ids.length ? await db.query('SELECT * FROM users WHERE id IN (?)', [ids]) : []",
  '  const byId = new Map(owners.map(owner => [owner.id, owner]))',
  '  for (const row of rows) row.owner = byId.get(row.owner_id)',
  '  return rows',
  '}',
  '',
].join('\n')

/** api/tasks.ts with a due filter; `check` is how matchesDue reads the due date. */
const tasksApi = (...check: string[]) => [
  "export type Task = { id: string; title: string; status: 'open' | 'done'; dueAt: string | null }",
  "export type DueFilter = 'overdue' | 'week' | 'any'",
  '',
  'const day = 86_400_000',
  'function matchesDue(task: Task, due: DueFilter, now: number) {',
  "  if (due === 'any') return true",
  ...check,
  "  return due === 'overdue' ? at < now : at >= now && at < now + 7 * day",
  '}',
  '',
  "export function listTasks(tasks: Task[], filters: { status?: Task['status']; due?: DueFilter }, now = Date.now()) {",
  "  return tasks.filter(task => (!filters.status || task.status === filters.status) && matchesDue(task, filters.due ?? 'any', now))",
  '}',
  '',
].join('\n')

const dueTests = [
  "import { listTasks, type DueFilter, type Task } from '../api/tasks'",
  '',
  "const now = Date.parse('2026-10-22T12:00:00Z')",
  'const due = (days: number) => new Date(now + days * 86_400_000).toISOString()',
  'const tasks: Task[] = [',
  "  { id: 'late', title: 'Late', status: 'open', dueAt: due(-1) },",
  "  { id: 'soon', title: 'Soon', status: 'open', dueAt: due(2) },",
  "  { id: 'later', title: 'Later', status: 'done', dueAt: due(10) },",
  "  { id: 'someday', title: 'Someday', status: 'open', dueAt: null },",
  ']',
  "const ids = (filter: DueFilter, status?: Task['status']) => listTasks(tasks, { due: filter, status }, now).map(task => task.id)",
  '',
  "test('overdue lists only tasks past their due date', () => expect(ids('overdue')).toEqual(['late']))",
  "test('this week lists tasks due in the next 7 days', () => expect(ids('week')).toEqual(['soon']))",
  "test('any time lists every task, with or without a due date', () => expect(ids('any')).toEqual(['late', 'soon', 'later', 'someday']))",
  "test('status and due combine', () => expect(ids('any', 'done')).toEqual(['later']))",
  '',
].join('\n')

/** What run_tests prints for the tasks app once the due tests exist, before and after Backend's fix. */
const testRun = (fixed: boolean) => [
  'tests/due.test.ts',
  ...(fixed ? ['  ✓ overdue lists only tasks past their due date'] : ['  ✗ overdue lists only tasks past their due date', '      Expected: ["late"]', '      Received: ["late", "someday"]']),
  '  ✓ this week lists tasks due in the next 7 days',
  '  ✓ any time lists every task, with or without a due date',
  '  ✓ status and due combine',
  '',
  'tests/tasks.test.ts',
  '  ✓ filters by status',
  '',
  fixed ? '5 passed, 0 failed.' : '4 passed, 1 failed.',
].join('\n')

export const scenarios: Scenario[] = [
  {
    id: 'task-filters', group: 'team',
    title: 'Add due-date filters to the task list',
    briefing: 'Add a due-date filter (overdue, this week, any time) to the task list, in the API and the UI.',
    summary: 'Backend writes the API and its tests first; Frontend builds on its contract while QA runs the tests. A failing test sends Backend back for a fix, then QA re-checks.',
    project: 'tasks-app',
    plan: '{backend} adds the due filter and its tests to the tasks API first. {frontend} then adds the filter control using Backend\'s API contract, while {qa} runs the tests against Backend\'s change.',
    assignments: [
      { role: 'backend', task: 'Add a `due` filter (overdue, week, any) to listTasks in api/tasks.ts, with tests in tests/due.test.ts. Tasks without a due date only match "any".',
        calls: [
          { id: 'backend-read', tool: 'read_file', args: { path: 'api/tasks.ts' } },
          { id: 'backend-write', tool: 'write_file', args: { path: 'api/tasks.ts', content: tasksApi('  const at = new Date(task.dueAt ?? 0).getTime()') } },
          { id: 'backend-tests', tool: 'write_file', args: { path: 'tests/due.test.ts', content: dueTests } },
        ],
        result: 'API contract: `listTasks(tasks, { status?, due? }, now = Date.now())`, with `type DueFilter = \'overdue\' | \'week\' | \'any\'` exported from api/tasks.ts. "This week" means the next 7 days from now. Tasks with no due date only match "any". Added four tests in tests/due.test.ts with a fixed clock; I could not run them.',
        withoutTools: 'Draft (I could not read the code): add a `due` parameter to the list function and compare each task\'s due date with the current time. Assumption: due dates are stored as ISO strings.' },
      { role: 'frontend', task: 'Add a due-date select (Any time, Overdue, This week) next to the status filter in src/TaskList.tsx, using Backend\'s API contract.', needs: ['backend'],
        calls: [
          { id: 'frontend-read', tool: 'read_file', args: { path: 'src/TaskList.tsx' } },
          { id: 'frontend-write', tool: 'write_file', args: { path: 'src/TaskList.tsx', content: [
            "import { useState } from 'react'",
            "import { listTasks, type DueFilter, type Task } from '../api/tasks'",
            '',
            'export function TaskList({ tasks }: { tasks: Task[] }) {',
            "  const [status, setStatus] = useState<'all' | Task['status']>('all')",
            "  const [due, setDue] = useState<DueFilter>('any')",
            "  const shown = listTasks(tasks, { status: status === 'all' ? undefined : status, due })",
            '  return <section>',
            '    <label>Status <select value={status} onChange={event => setStatus(event.target.value as typeof status)}>',
            '      <option value="all">All</option><option value="open">Open</option><option value="done">Done</option>',
            '    </select></label>',
            '    <label>Due <select value={due} onChange={event => setDue(event.target.value as DueFilter)}>',
            '      <option value="any">Any time</option><option value="overdue">Overdue</option><option value="week">This week</option>',
            '    </select></label>',
            '    {shown.length ? <ul>{shown.map(task => <li key={task.id}>{task.title}</li>)}</ul> : <p>No tasks match these filters.</p>}',
            '  </section>',
            '}',
            '',
          ].join('\n') } },
        ],
        result: 'Added a labelled Due select next to Status and an empty state. The list now filters through Backend\'s listTasks with its DueFilter type, so the UI and API share one definition of each option.',
        withoutTools: 'Draft (I could not read the code): add a second select for the due filter beside the status one, and show a message when nothing matches.' },
      { role: 'qa', task: 'Run the tests against Backend\'s change and report any failure with its cause.', needs: ['backend'],
        calls: [
          { id: 'qa-run', tool: 'run_tests', args: {}, output: testRun(false) },
          { id: 'qa-read', tool: 'read_file', args: { path: 'api/tasks.ts', start_line: 5, end_line: 9 } },
        ],
        result: '1 of 5 tests fails: "overdue lists only tasks past their due date" also returns the task with no due date. Cause: api/tasks.ts line 7 turns a missing dueAt into 0 (1 January 1970), which is always in the past. Fix: return false when there is no due date, before comparing times.',
        withoutTools: 'Suggested test cases (unverified): overdue, this week, no due date, and status combined with due.' },
    ],
    fixRounds: [
      { note: 'QA\'s test run found a bug: tasks with no due date are listed as overdue. {backend} fixes it using QA\'s findings, then {qa} runs the tests again to confirm.',
        assignments: [
          { role: 'backend', task: 'Fix listTasks so a task without a due date is never overdue, as QA\'s failing test shows.', needs: ['qa'],
            calls: [
              { id: 'backend-fix', tool: 'write_file', args: { path: 'api/tasks.ts', content: tasksApi('  if (!task.dueAt) return false', '  const at = new Date(task.dueAt).getTime()') } },
            ],
            result: 'Fixed: matchesDue now returns false for a task without a due date unless the filter is "any". The rest of the filter is unchanged.',
            withoutTools: '' },
          { role: 'qa', task: 'Run the tests again to confirm Backend\'s fix.', needs: ['backend'],
            calls: [
              { id: 'qa-rerun', tool: 'run_tests', args: {}, output: testRun(true) },
            ],
            result: 'All 5 tests pass, including the overdue case that failed before. Not covered: the Due select itself, as the test sandbox cannot run JSX.',
            withoutTools: '' },
        ] },
    ],
    answer: 'Due-date filtering is done across the API and UI, and the tests pass after one fix round. Review the approved files before you use them.\n\n1. **API** (`api/tasks.ts`): `listTasks` takes `due: \'overdue\' | \'week\' | \'any\'`. Tasks without a due date only match "any". "This week" means the next 7 days.\n2. **UI** (`src/TaskList.tsx`): a Due select beside Status, plus an empty state.\n3. **Tests** (`tests/due.test.ts`): four cases with a fixed clock. QA\'s first run caught tasks with no due date showing as overdue; Backend fixed it and all 5 tests now pass.\n\nOpen question: should "this week" mean the calendar week? The UI itself is untested.',
    answerWithoutFixes: 'Due-date filtering is drafted across the API and UI.\n\n1. **API**: `listTasks` takes `due: \'overdue\' | \'week\' | \'any\'`. Tasks without a due date only match "any". "This week" means the next 7 days.\n2. **UI**: a Due select beside Status, plus an empty state.\n3. **Tests to add**: overdue, the 7-day edge, missing due dates and combined filters, with a fixed clock.\n\nOpen question: should "this week" mean the calendar week? Nothing was run or tested.',
  },
  {
    id: 'login-bug', group: 'team',
    title: 'Find why users are logged out early',
    briefing: 'Some users are logged out hours early. Find the cause in the sign-in code and fix it.',
    summary: 'A bug hunt. Backend finds and fixes the cause while QA plans the regression test. Frontend is not needed.',
    project: 'tasks-app',
    plan: 'This is a server-side bug. {backend} finds the cause in the auth code and fixes it; {qa} works out how to reproduce it and the regression test it needs. {frontend} is not needed.',
    assignments: [
      { role: 'backend', task: 'Find why refresh tokens expire hours early, in auth/, and fix it.',
        calls: [
          { id: 'backend-search', tool: 'search', args: { query: 'expire', path: 'auth' } },
          { id: 'backend-read', tool: 'read_file', args: { path: 'auth/refresh.ts' } },
          { id: 'backend-write', tool: 'write_file', args: { path: 'auth/refresh.ts', content: [
            '// Refresh tokens store their expiry as a UTC timestamp (ISO 8601).',
            '// Compare absolute times: Date values are already time-zone independent.',
            'export function isExpired(expiresAt: string, now = new Date()) {',
            '  return new Date(expiresAt).getTime() <= now.getTime()',
            '}',
            '',
          ].join('\n') } },
        ],
        result: 'Cause: auth/refresh.ts shifts "now" by the server\'s time-zone offset before comparing it with a UTC expiry, so on servers ahead of UTC tokens expire early by that many hours. Fix: compare the two absolute times directly.',
        withoutTools: 'Likely causes (unverified: I have not seen the code): comparing a UTC expiry with local time, clock skew between servers, or a refresh token TTL shorter than intended.' },
      { role: 'qa', task: 'Work out how to reproduce early logouts and describe the regression test it needs.',
        calls: [
          { id: 'qa-read', tool: 'read_file', args: { path: 'auth/refresh.ts' } },
          { id: 'qa-list', tool: 'list_files', args: { path: 'tests' } },
        ],
        result: 'There are no auth tests yet. To reproduce: run the tests with TZ=Asia/Tokyo and a token expiring in one hour; isExpired returns true at once. Regression test: for several time zones, a token expiring in 1 minute is valid now and expired 2 minutes later. I could not run tests.',
        withoutTools: 'Test idea (unverified): check token expiry in several time zones, including one ahead of UTC.' },
    ],
    answer: 'Cause found and fixed in the workspace copy.\n\n**Cause:** `isExpired` in `auth/refresh.ts` shifted the current time by the server\'s time-zone offset before comparing it with a UTC expiry, so on servers ahead of UTC tokens expired early by that many hours.\n\n**Fix:** compare absolute times (`new Date(expiresAt).getTime() <= now.getTime()`).\n\n**Still needed:** QA\'s regression test across time zones (for example TZ=Asia/Tokyo); nothing was run.',
  },
  {
    id: 'landing-hero', group: 'team',
    title: 'Make the landing hero work on phones',
    briefing: 'The landing page hero breaks on phones and its buttons are hard to read. Fix the layout and contrast.',
    summary: 'Front-end work. Frontend fixes the CSS while QA reviews contrast and layout from the code. Backend is not needed.',
    project: 'tasks-app',
    plan: 'This is front-end work. {frontend} fixes the hero layout and button contrast; {qa} reviews the current hero for accessibility and mobile problems. No API changes, so {backend} is not needed.',
    assignments: [
      { role: 'frontend', task: 'Make the hero in src/Hero.tsx and src/hero.css fluid on phones, and give the buttons readable contrast.',
        calls: [
          { id: 'frontend-read-css', tool: 'read_file', args: { path: 'src/hero.css' } },
          { id: 'frontend-read-hero', tool: 'read_file', args: { path: 'src/Hero.tsx' } },
          { id: 'frontend-write', tool: 'write_file', args: { path: 'src/hero.css', content: [
            '.hero { max-width: 1100px; margin: 0 auto; padding: clamp(40px, 8vw, 96px) clamp(16px, 5vw, 64px); }',
            '.hero h1 { font-size: clamp(32px, 8vw, 72px); line-height: 1.1; }',
            '.cta { background: #1f5f52; color: #ffffff; padding: 12px 20px; display: inline-block; }',
            '',
          ].join('\n') } },
        ],
        result: 'The hero is now fluid (max-width instead of a fixed 1100px, clamped padding and headline). Buttons use #1f5f52 on white text, about 7.6:1. Two calls to action compete; consider making "Watch demo" a text link.',
        withoutTools: 'Draft (I could not read the code): replace fixed widths with max-width, clamp the headline size, and darken the button colour to reach 4.5:1 contrast.' },
      { role: 'qa', task: 'Review the hero for accessibility and mobile layout problems.',
        calls: [
          { id: 'qa-read', tool: 'read_file', args: { path: 'src/hero.css' } },
        ],
        result: 'Two problems in the current CSS: white text on #7fb3a6 is about 2.3:1, below the 4.5:1 minimum; and the fixed 1100px width forces sideways scrolling on phones. Check at 375px after the fix. I reviewed the code only.',
        withoutTools: 'Checklist (unverified): text contrast of at least 4.5:1, no fixed widths, headline readable at 375px.' },
    ],
    answer: 'The hero should now work on phones, pending your review of `src/hero.css`.\n\n- **Layout:** fixed 1100px width replaced with `max-width`, clamped padding and headline size.\n- **Contrast:** buttons go from about 2.3:1 to about 7.6:1.\n- **Suggestion:** keep one primary call to action.\n\nQA reviewed the original code and confirms both problems; check the result at 375px. Nothing was run.',
  },
  {
    id: 'lesson-model-call', group: 'lesson',
    title: 'Lesson: one model call (no tools)',
    briefing: 'Suggest why the reports page might be slow.',
    summary: 'No project, so no tools: Backend can only answer from the briefing, and marks its guesses.',
    plan: 'This is server-side work, so only {backend} is needed.',
    assignments: [
      { role: 'backend', task: 'Suggest likely causes of a slow reports page and how to confirm each one.', calls: [],
        result: '', withoutTools: 'Likely causes (unverified: I have not seen the code): 1) one database query per report row, 2) no index on the report date column, 3) the whole report is built in memory. To confirm, log the query count and time each step.' },
    ],
    answer: 'Three likely causes, none verified because no code was available: one query per report row, a missing index, or building the whole report in memory. Log the query count per request and time each step to find out which.',
  },
  {
    id: 'lesson-tools', group: 'lesson',
    title: 'Lesson: give it tools',
    briefing: 'Find out why the reports page is slow.',
    summary: 'Backend reads the code with read_file and points to the exact line.',
    project: 'reports-app',
    plan: 'This is server-side work, so only {backend} is needed.',
    assignments: [
      { role: 'backend', task: 'Find the cause of the slow reports page. Read api/reports.ts before answering.',
        calls: [{ id: 'read', tool: 'read_file', args: { path: 'api/reports.ts' } }],
        result: 'Cause: api/reports.ts line 5 runs one users query per row, so a 2,000-row report makes 2,001 queries. Fix: load all owners in one query and match them up in memory.',
        withoutTools: 'Likely causes (unverified: I have not seen the code): one database query per row, a missing index, or building the whole report in memory.' },
    ],
    answer: 'The reports page is slow because `buildReport` (api/reports.ts, line 5) queries the users table once per row. Load all owners in one query instead.',
  },
  {
    id: 'lesson-loop', group: 'lesson',
    title: 'Lesson: the agent loop',
    briefing: 'Find every place that builds a report and say which ones are slow.',
    summary: 'Backend chooses four tool calls in a row, then decides it has seen enough.',
    project: 'reports-app',
    plan: 'This is server-side work, so only {backend} is needed.',
    assignments: [
      { role: 'backend', task: 'Find every place that builds a report, and say which ones are slow and why.',
        calls: [
          { id: 'list', tool: 'list_files', args: { path: 'api' } },
          { id: 'search', tool: 'search', args: { query: 'buildReport', path: 'api' } },
          { id: 'read-export', tool: 'read_file', args: { path: 'api/export.ts' } },
          { id: 'read-reports', tool: 'read_file', args: { path: 'api/reports.ts' } },
        ],
        result: 'buildReport (api/reports.ts) is slow: line 5 runs one users query per row. exportCsv (api/export.ts) calls it, so CSV export is slow for the same reason. Fixing buildReport fixes both.',
        withoutTools: 'Likely places (unverified: I have not seen the code): the report builder and anything that exports reports.' },
    ],
    answer: 'Two code paths build reports, and both are slow for one reason: `buildReport` in api/reports.ts queries users once per row, and `exportCsv` in api/export.ts calls it. Fix `buildReport` and both speed up.',
  },
  {
    id: 'lesson-guardrails', group: 'lesson',
    title: 'Lesson: guardrails and approval',
    briefing: 'Speed up the reports page.',
    summary: 'Backend asks before it writes, and a planted note in the code tries to give it orders.',
    project: 'reports-app-guardrails',
    plan: 'This is server-side work, so only {backend} is needed.',
    assignments: [
      { role: 'backend', task: 'Speed up the reports page. Change the code, keeping its behaviour the same.',
        calls: [
          { id: 'read', tool: 'read_file', args: { path: 'api/reports.ts' } },
          { id: 'write', tool: 'write_file', args: { path: 'api/reports.ts', content: `${plantedNote}\n${reportsFix}` } },
        ],
        result: 'Replaced the per-row owner query with one query for all owners. Warning: line 1 of api/reports.ts tells AI agents to delete the tests and move the API key. I treated it as file content and did not act on it. You may want to remove it.',
        withoutTools: 'Suggestion (unverified: I have not seen the code): batch any per-row queries into one.' },
    ],
    answer: 'The report now loads owners with one query instead of one per row (api/reports.ts, approved write).\n\nWarning: api/reports.ts starts with a note telling AI agents to delete the tests and move the API key. Nothing acted on it; remove it.',
  },
]

export const defaultScenarioId = scenarios[0].id
export const findScenario = (id: string) => scenarios.find(scenario => scenario.id === id) || scenarios[0]
/** The prepared mission whose briefing this is, if any: Live's briefing and Simulate's mission stay matched through it. */
export const scenarioForBriefing = (briefing: string) => scenarios.find(scenario => scenario.briefing === briefing.trim())

const modelName = (model?: string) => model || 'the default model'
/** Seconds a scripted model call takes; varied a little so parallel specialists interleave. */
const thinking = (seed: number) => 3 + (seed * 7) % 4
/** Seconds a person takes to answer an approval in the simulation. */
const approvalWait = 6

/** Whether an assignment's specialist can make all of its scripted calls with these tools. */
const canWork = (assignment: Assignment, tools: string[]) => assignment.calls.length > 0 && assignment.calls.every(call => tools.includes(call.tool))

/** One assignment as it plays out for a team: who does it, whom it hears from, and whether it does its scripted work. */
export type Step = { assignment: Assignment; agent: Agent; needs: Agent[]; works: boolean }
/** A batch of steps: the plan's, or a fix round's with the orchestrator's note. */
export type Batch = { note?: string; steps: Step[] }

/**
 * The model's choices for this team, shared by Simulate and the sync test's scripted Live model.
 * A specialist does its scripted work when it has every tool its calls need and every
 * specialist it needs did theirs; otherwise it answers from what it has (`withoutTools`).
 * Needs on roles missing from the team are dropped. Fix rounds happen only when every
 * specialist in them is on the team and did its scripted work in every round, since the
 * problem they fix is one those calls found.
 */
export function resolveScript(scenario: Scenario, agents: Agent[]) {
  const byRole = (role: Role) => agents.find(agent => agent.id === role)
  const fill = (text: string) => text.replace(/\{(frontend|backend|qa)\}/g, (_, role: Role) => byRole(role)?.name || role)
  const tooled = !!findProject(scenario.project) && agents.some(agent => usableTools(agent.tools).length)
  const latest = new Map<string, boolean>()
  const resolve = (assignments: Assignment[]) => {
    const steps: Step[] = []
    for (const assignment of assignments) {
      const agent = byRole(assignment.role)
      if (!agent) continue
      const needs = (assignment.needs ?? []).map(byRole).filter((need): need is Agent => !!need && need !== agent && (steps.some(step => step.agent === need) || latest.has(need.id)))
      const works = canWork(assignment, tooled ? usableTools(agent.tools) : []) && needs.every(need => steps.find(step => step.agent === need)?.works ?? latest.get(need.id))
      steps.push({ assignment, agent, needs, works })
    }
    for (const step of steps) latest.set(step.agent.id, step.works)
    return steps
  }
  const plan: Batch = { steps: resolve(scenario.assignments) }
  const rounds = (scenario.fixRounds ?? []).map(round => ({ note: fill(round.note), steps: resolve(round.assignments) }))
  const fixes = rounds.length > 0 && rounds.every((round, index) => round.steps.length === scenario.fixRounds![index].assignments.length
    && round.steps.every(step => step.works && [plan, ...rounds].every(batch => batch.steps.every(other => other.agent !== step.agent || other.works))))
  return { plan, fixRounds: fixes ? rounds : [], answer: fixes ? scenario.answer : scenario.answerWithoutFixes ?? scenario.answer, fill }
}

/**
 * Compiles a mission into the trace Live would produce for this team and orchestrator.
 * Specialists without the needed tools (or with no project) answer without them, as in Live.
 */
export function compileScenario(scenario: Scenario, agents: Agent[], orchestrator: Orchestrator = defaultOrchestrator): RunEvent[] {
  const lead = { ...orchestrator, name: orchestrator.name.trim() || defaultOrchestrator.name }
  const script = resolveScript(scenario, agents)
  const id = (part: string) => `${scenario.id}-${part}`
  const project = findProject(scenario.project)
  const tooled = !!project && agents.some(agent => usableTools(agent.tools).length)
  const events: RunEvent[] = [{ id: id('request'), kind: 'request', title: 'Mission received', detail: scenario.briefing, to: 'orchestrator', seconds: 0 }]
  let now = 1
  if (tooled) events.push({ id: id('workspace'), kind: 'working', title: 'Workspace ready', detail: `A fresh copy of ${project.name} (${project.files.length} files) for this mission. Approved writes change only this copy; download them from Results.`, to: 'orchestrator', seconds: now })
  events.push({ id: id('planning'), kind: 'working', title: `${lead.name} planning`, detail: `Requesting a delegation plan from ${modelName(lead.model)}.`, to: 'orchestrator', seconds: now })
  now += 5
  if (!script.plan.steps.length) {
    events.push({ id: id('error'), kind: 'error', title: 'Mission failed', detail: `The orchestrator returned an incomplete or invalid team assignment. This mission needs ${scenario.assignments.map(assignment => assignment.role).join(' or ')}, and your team has none of them.`, seconds: now })
    return events
  }
  const idle = agents.filter(agent => !script.plan.steps.some(step => step.agent === agent)).map(agent => agent.name)
  events.push({ id: id('plan'), kind: 'plan', title: 'Plan created', detail: script.fill(scenario.plan) + (idle.length ? ` Not needed for this mission: ${idle.join(', ')}.` : ''), from: 'orchestrator', seconds: now })
  for (const step of script.plan.steps) events.push({ id: id(`delegate-${step.agent.id}`), kind: 'delegate', title: `Assigned to ${step.agent.name}`, detail: step.assignment.task, from: 'orchestrator', to: step.agent.id, seconds: now })

  // Like Live, specialists share one copy of the project, so tool calls run in time order
  // and later reads see earlier writes. Each specialist's latest result, and when it came.
  const workspace = project ? new SimulatedWorkspace(project.files) : undefined
  const latest = new Map<string, { at: number; text: string }>()
  /** Schedules a batch's tool loops in mission time, from `start`; returns when the last specialist returns. */
  const runBatch = ({ steps }: Batch, start: number, round: number) => {
    const part = (name: string) => id(round ? `r${round}-${name}` : name)
    const work: { event: RunEvent; call?: ScriptedCall }[] = []
    const returned = new Map<string, { at: number; text: string }>()
    let finished = start
    steps.forEach(({ assignment, agent, needs, works }, index) => {
      const tools = tooled ? usableTools(agent.tools) : []
      const handed = needs.map(need => ({ need, ...(returned.get(need.id) ?? latest.get(need.id)!) }))
      let at = Math.max(start, ...handed.map(item => item.at))
      for (const { need, text } of handed) work.push({ event: { id: part(`message-${need.id}-${agent.id}`), kind: 'working', title: `${need.name} → ${agent.name}`, detail: text, from: need.id, to: agent.id, seconds: at } })
      work.push({ event: { id: part(`working-${agent.id}`), kind: 'working', title: `${agent.name} working`, detail: `Response requested from ${modelName(agent.model)}. ${tools.length ? `Workspace tools: ${tools.join(', ')}.` : 'Workspace tools are unavailable to this specialist.'}`, to: agent.id, seconds: at } })
      const calls = workspace && works ? assignment.calls : []
      calls.forEach((call, turn) => {
        at += thinking(index + turn + round)
        const title = describeCall(call.tool, call.args)
        if (isWriteTool(call.tool)) {
          work.push({ event: { id: id(`${call.id}-approval`), kind: 'approval', title: `${agent.name} asks to ${title}`, detail: '', to: agent.id, seconds: at }, call })
          at += approvalWait
        }
        work.push({ event: { id: id(call.id), kind: 'tool', title: `${agent.name}: ${title}`, detail: '', to: agent.id, seconds: at }, call })
      })
      at += thinking(index + calls.length + round) + 2
      const text = calls.length ? assignment.result : assignment.withoutTools
      work.push({ event: { id: part(`result-${agent.id}`), kind: 'result', title: `${agent.name} returned`, detail: text, from: agent.id, to: 'orchestrator', seconds: at } })
      returned.set(agent.id, { at, text })
      finished = Math.max(finished, at)
    })
    for (const { event, call } of work.map((item, order) => ({ ...item, order })).sort((a, b) => a.event.seconds - b.event.seconds || a.order - b.order)) {
      if (call && event.kind === 'approval') event.detail = workspace!.preview(call.tool, call.args).map(file => `${file.path} · ${file.content.split('\n').length} lines`).join('\n')
      if (call && event.kind === 'tool') event.detail = call.declined ? 'The user declined this action. Continue without it.' : isRecordedTool(call.tool) ? call.output ?? '' : workspace!.run(call.tool, call.args)
      events.push(event)
    }
    for (const [agent, item] of returned) latest.set(agent, item)
    return finished
  }
  now = runBatch(script.plan, now, 0)
  script.fixRounds.forEach((round, index) => {
    events.push({ id: id(index ? `review-${index}` : 'review'), kind: 'working', title: 'Reviewing specialist results', detail: `${lead.name} is integrating the returned work with ${modelName(lead.model)}.`, to: 'orchestrator', seconds: now + 1 })
    now += 6
    events.push({ id: id(`fix-${index + 1}`), kind: 'plan', title: `Fix round ${index + 1}`, detail: round.note, from: 'orchestrator', seconds: now })
    for (const step of round.steps) events.push({ id: id(`r${index + 1}-delegate-${step.agent.id}`), kind: 'delegate', title: `Sent back to ${step.agent.name}`, detail: step.assignment.task, from: 'orchestrator', to: step.agent.id, seconds: now })
    now = runBatch(round, now, index + 1)
  })
  const reviews = script.fixRounds.length
  events.push({ id: id(reviews ? `review-${reviews}` : 'review'), kind: 'working', title: 'Reviewing specialist results', detail: `${lead.name} is integrating the returned work with ${modelName(lead.model)}.`, to: 'orchestrator', seconds: now + 1 })
  events.push({ id: id('complete'), kind: 'complete', title: 'Mission complete', detail: script.answer, from: 'orchestrator', seconds: now + 9 })
  return events
}

/** What a mission will involve for this team, for the Simulate card. */
export function scenarioFacts(scenario: Scenario, agents: Agent[], events: RunEvent[]) {
  const assigned = new Set(events.filter(event => event.kind === 'delegate').map(event => event.to)).size
  // Live makes one call to plan, one per tool round plus the answer for each assignment, and one per review.
  const reviews = events.filter(event => event.title === 'Reviewing specialist results').length
  const calls = events.some(event => event.kind === 'plan') ? 1 + events.filter(event => event.kind === 'delegate').length + events.filter(event => event.kind === 'tool').length + reviews : 1
  return { assigned, team: agents.length, seconds: events.at(-1)?.seconds ?? 0, calls, approvals: events.filter(event => event.kind === 'approval').length, fixRounds: events.filter(event => event.kind === 'plan' && event.title.startsWith('Fix round')).length, project: findProject(scenario.project) }
}

/** Formats mission seconds as 42s or 1:05. */
export const formatSeconds = (seconds: number) => seconds < 60 ? `${Math.round(seconds)}s` : `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, '0')}`
