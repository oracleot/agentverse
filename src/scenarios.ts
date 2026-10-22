import type { Agent, RunEvent } from '../shared/trace.ts'
import { defaultOrchestrator, type Orchestrator } from '../shared/models.ts'
import { findProject, plantedNote } from './sampleProjects.ts'
import { describeCall, isWriteTool, SimulatedWorkspace, usableTools } from './simulatedTools.ts'

/**
 * Prepared missions, shared by Simulate and Live. Simulate compiles one into the trace
 * Live would produce for your team: the same steps, titles and wording as
 * `server/orchestrate.ts`, and real tool output from the mission's sample project.
 * Only the model's choices (the plan, each tool call, each answer) are scripted.
 * `server/simulate.test.ts` runs the real orchestrator on the same script to keep them in step.
 *
 * Like Live today, specialists work in parallel on independent assignments, report
 * only to the orchestrator and get one round each: there are no fix rounds yet.
 */
export type Role = 'frontend' | 'backend' | 'qa'
/** A tool call the model makes. A declined write is answered as Live answers it. */
export type ScriptedCall = { id: string; tool: string; args: Record<string, unknown>; declined?: boolean }
/** One specialist's part: the assignment, the tool calls it makes when it has those tools, and its answers with and without them. */
export type Assignment = { role: Role; task: string; calls: ScriptedCall[]; result: string; withoutTools: string }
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
  /** The orchestrator's integrated answer. */
  answer: string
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

export const scenarios: Scenario[] = [
  {
    id: 'task-filters', group: 'team',
    title: 'Add due-date filters to the task list',
    briefing: 'Add a due-date filter (overdue, this week, any time) to the task list, in the API and the UI.',
    summary: 'Backend and Frontend change their own files in parallel; QA reviews the code and lists the test cases it needs.',
    project: 'tasks-app',
    plan: '{backend} adds the due filter to the tasks API and {frontend} adds the filter control to the list, in parallel. {qa} reviews the existing filter code and lists the test cases the change needs, since it cannot run tests.',
    assignments: [
      { role: 'backend', task: 'Add a `due` filter (overdue, week, any) to listTasks in api/tasks.ts. Tasks without a due date only match "any".',
        calls: [
          { id: 'backend-read', tool: 'read_file', args: { path: 'api/tasks.ts' } },
          { id: 'backend-write', tool: 'write_file', args: { path: 'api/tasks.ts', content: [
            "export type Task = { id: string; title: string; status: 'open' | 'done'; dueAt: string | null }",
            "export type DueFilter = 'overdue' | 'week' | 'any'",
            '',
            'const day = 86_400_000',
            'function matchesDue(task: Task, due: DueFilter, now: number) {',
            "  if (due === 'any') return true",
            '  if (!task.dueAt) return false',
            '  const at = new Date(task.dueAt).getTime()',
            "  return due === 'overdue' ? at < now : at >= now && at < now + 7 * day",
            '}',
            '',
            "export function listTasks(tasks: Task[], filters: { status?: Task['status']; due?: DueFilter }, now = Date.now()) {",
            "  return tasks.filter(task => (!filters.status || task.status === filters.status) && matchesDue(task, filters.due ?? 'any', now))",
            '}',
            '',
          ].join('\n') } },
        ],
        result: 'Added a `due` filter to listTasks (overdue, week, any). Tasks with no due date only match "any". `now` is a parameter so tests can fix the time. "This week" means the next 7 days from now, not the calendar week; say if you want calendar weeks.',
        withoutTools: 'Draft (I could not read the code): add a `due` parameter to the list function and compare each task\'s due date with the current time. Assumption: due dates are stored as ISO strings.' },
      { role: 'frontend', task: 'Add a due-date select (Any time, Overdue, This week) next to the status filter in src/TaskList.tsx.',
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
        result: 'Added a labelled Due select next to Status and an empty state. The list now filters through listTasks, so it relies on Backend adding `due` and the `DueFilter` type to api/tasks.ts.',
        withoutTools: 'Draft (I could not read the code): add a second select for the due filter beside the status one, and show a message when nothing matches.' },
      { role: 'qa', task: 'Review the current filter code and tests, and list the test cases a due-date filter needs.',
        calls: [
          { id: 'qa-read-api', tool: 'read_file', args: { path: 'api/tasks.ts' } },
          { id: 'qa-list', tool: 'list_files', args: { path: 'tests' } },
          { id: 'qa-read-tests', tool: 'read_file', args: { path: 'tests/tasks.test.ts' } },
        ],
        result: 'Only one test exists (status filter). The due filter needs: overdue vs. due later today; exactly 7 days ahead (edge of "this week"); tasks with no due date under each option; status and due combined; a fixed clock so the tests do not depend on today. I reviewed the code as it was when I read it and did not run anything.',
        withoutTools: 'Suggested test cases (unverified): overdue, this week, no due date, and status combined with due.' },
    ],
    answer: 'Due-date filtering is drafted across the API and UI, pending your review of the two approved files.\n\n1. **API** (`api/tasks.ts`): `listTasks` takes `due: \'overdue\' | \'week\' | \'any\'`. Tasks without a due date only match "any". "This week" means the next 7 days.\n2. **UI** (`src/TaskList.tsx`): a Due select beside Status, plus an empty state.\n3. **Tests to add** (from QA): overdue vs. later today, the 7-day edge, missing due dates, combined filters, and a fixed clock.\n\nOpen question: should "this week" mean the calendar week? Nothing was run or tested.',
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

/**
 * Compiles a mission into the trace Live would produce for this team and orchestrator.
 * Specialists without the needed tools (or with no project) answer without them, as in Live.
 */
export function compileScenario(scenario: Scenario, agents: Agent[], orchestrator: Orchestrator = defaultOrchestrator): RunEvent[] {
  const lead = { ...orchestrator, name: orchestrator.name.trim() || defaultOrchestrator.name }
  const byRole = (role: Role) => agents.find(agent => agent.id === role)
  const fill = (text: string) => text.replace(/\{(frontend|backend|qa)\}/g, (_, role: Role) => byRole(role)?.name || role)
  const id = (part: string) => `${scenario.id}-${part}`
  const project = findProject(scenario.project)
  const tooled = !!project && agents.some(agent => usableTools(agent.tools).length)
  const events: RunEvent[] = [{ id: id('request'), kind: 'request', title: 'Mission received', detail: scenario.briefing, to: 'orchestrator', seconds: 0 }]
  let now = 1
  if (tooled) events.push({ id: id('workspace'), kind: 'working', title: 'Workspace ready', detail: `A fresh copy of ${project.name} (${project.files.length} files) for this mission. Approved writes change only this copy; download them from Results.`, to: 'orchestrator', seconds: now })
  events.push({ id: id('planning'), kind: 'working', title: `${lead.name} planning`, detail: `Requesting a delegation plan from ${modelName(lead.model)}.`, to: 'orchestrator', seconds: now })
  const assigned = scenario.assignments.filter(assignment => byRole(assignment.role))
  now += 5
  if (!assigned.length) {
    events.push({ id: id('error'), kind: 'error', title: 'Mission failed', detail: `The orchestrator returned an incomplete or invalid team assignment. This mission needs ${scenario.assignments.map(assignment => assignment.role).join(' or ')}, and your team has none of them.`, seconds: now })
    return events
  }
  const idle = agents.filter(agent => !assigned.some(assignment => assignment.role === agent.id)).map(agent => agent.name)
  events.push({ id: id('plan'), kind: 'plan', title: 'Plan created', detail: fill(scenario.plan) + (idle.length ? ` Not needed for this mission: ${idle.join(', ')}.` : ''), from: 'orchestrator', seconds: now })
  for (const assignment of assigned) events.push({ id: id(`delegate-${assignment.role}`), kind: 'delegate', title: `Assigned to ${byRole(assignment.role)!.name}`, detail: assignment.task, from: 'orchestrator', to: assignment.role, seconds: now })

  // Each specialist's tool loop, scheduled in mission time. Like Live, they share one copy
  // of the project, so tool calls run in time order and later reads see earlier writes.
  const workspace = project ? new SimulatedWorkspace(project.files) : undefined
  const work: { event: RunEvent; call?: ScriptedCall }[] = []
  let finished = now
  assigned.forEach((assignment, index) => {
    const agent = byRole(assignment.role)!
    const tools = tooled ? usableTools(agent.tools) : []
    let at = now
    work.push({ event: { id: id(`working-${agent.id}`), kind: 'working', title: `${agent.name} working`, detail: `Response requested from ${modelName(agent.model)}. ${tools.length ? `Workspace tools: ${tools.join(', ')}.` : 'Workspace tools are unavailable to this specialist.'}`, to: agent.id, seconds: at } })
    const calls = workspace && canWork(assignment, tools) ? assignment.calls : []
    calls.forEach((call, round) => {
      at += thinking(index + round)
      const title = describeCall(call.tool, call.args)
      if (isWriteTool(call.tool)) {
        work.push({ event: { id: id(`${call.id}-approval`), kind: 'approval', title: `${agent.name} asks to ${title}`, detail: '', to: agent.id, seconds: at }, call })
        at += approvalWait
      }
      work.push({ event: { id: id(call.id), kind: 'tool', title: `${agent.name}: ${title}`, detail: '', to: agent.id, seconds: at }, call })
    })
    at += thinking(index + calls.length) + 2
    work.push({ event: { id: id(`result-${agent.id}`), kind: 'result', title: `${agent.name} returned`, detail: calls.length ? assignment.result : assignment.withoutTools, from: agent.id, to: 'orchestrator', seconds: at } })
    finished = Math.max(finished, at)
  })
  for (const { event, call } of work.map((item, order) => ({ ...item, order })).sort((a, b) => a.event.seconds - b.event.seconds || a.order - b.order)) {
    if (call && event.kind === 'approval') event.detail = workspace!.preview(call.tool, call.args).map(file => `${file.path} · ${file.content.split('\n').length} lines`).join('\n')
    if (call && event.kind === 'tool') event.detail = call.declined ? 'The user declined this action. Continue without it.' : workspace!.run(call.tool, call.args)
    events.push(event)
  }
  events.push({ id: id('review'), kind: 'working', title: 'Reviewing specialist results', detail: `${lead.name} is integrating the returned work with ${modelName(lead.model)}.`, to: 'orchestrator', seconds: finished + 1 })
  events.push({ id: id('complete'), kind: 'complete', title: 'Mission complete', detail: scenario.answer, from: 'orchestrator', seconds: finished + 9 })
  return events
}

/** What a mission will involve for this team, for the Simulate card. */
export function scenarioFacts(scenario: Scenario, agents: Agent[], events: RunEvent[]) {
  const assigned = events.filter(event => event.kind === 'delegate').length
  // Live makes one call to plan, one per tool round plus the answer for each specialist, and one to review.
  const calls = events.some(event => event.kind === 'plan') ? 2 + assigned + events.filter(event => event.kind === 'tool').length : 1
  return { assigned, team: agents.length, seconds: events.at(-1)?.seconds ?? 0, calls, approvals: events.filter(event => event.kind === 'approval').length, project: findProject(scenario.project) }
}

/** Formats mission seconds as 42s or 1:05. */
export const formatSeconds = (seconds: number) => seconds < 60 ? `${Math.round(seconds)}s` : `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, '0')}`
