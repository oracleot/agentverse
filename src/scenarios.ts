import type { Agent, RunEvent } from '../shared/trace.ts'

/**
 * Predefined Simulate missions. Each is a hand-written script with realistic
 * mission-time seconds, dependencies, specialist-to-specialist handoffs and,
 * for most, a QA → fix → re-test loop. Scripts refer to the three core roles;
 * names come from the current team, so renamed specialists read correctly.
 * Specialists a scenario does not use (including any you recruit) stay idle.
 */
export type Role = 'frontend' | 'backend' | 'qa'
type Party = Role | 'orchestrator'
type Step = { at: number; kind: RunEvent['kind']; from?: Party; to?: Party; title: string; detail: string }
export type Scenario = { id: string; title: string; briefing: string; summary: string; roles: Role[]; plan: string; steps: Step[]; outcome: string }

const O = 'orchestrator' as const

export const scenarios: Scenario[] = [
  {
    id: 'task-manager',
    title: 'Build a task manager with filters',
    briefing: 'Build a task manager with filters and a clean UI.',
    summary: 'Full-stack build. Backend and Frontend work in parallel, then QA finds two bugs.',
    roles: ['backend', 'frontend', 'qa'],
    plan: '{backend} owns the tasks API. {frontend} builds the list and filter bar, starting on mock data until {backend} shares the API contract. {qa} tests the filters end to end once both land.',
    steps: [
      { at: 5, kind: 'delegate', from: O, to: 'backend', title: 'Assigned to {backend}', detail: 'Create a tasks API: list, create and update, with status and due-date filters.' },
      { at: 6, kind: 'delegate', from: O, to: 'frontend', title: 'Assigned to {frontend}', detail: 'Build the task list, filter bar and empty states. Use mock data until the API contract arrives.' },
      { at: 9, kind: 'tool', to: 'backend', title: '{backend} reads the data model', detail: 'read_file db/schema.sql → the tasks table has status, due_at and created_at.' },
      { at: 11, kind: 'tool', to: 'frontend', title: '{frontend} scaffolds the UI', detail: 'write_file src/TaskList.tsx, src/FilterBar.tsx (mock data for now).' },
      { at: 24, kind: 'working', from: 'backend', to: 'frontend', title: '{backend} → {frontend}: API contract', detail: 'GET /api/tasks?status=open&due=week returns { items, nextCursor }. Shared so the UI can drop its mock data.' },
      { at: 31, kind: 'tool', to: 'backend', title: '{backend} writes the endpoints', detail: 'write_file api/tasks.ts · adds an index on (status, due_at).' },
      { at: 38, kind: 'tool', to: 'frontend', title: '{frontend} wires filters to the API', detail: 'write_file src/useTasks.ts · filters sync to the URL query string.' },
      { at: 52, kind: 'result', from: 'backend', to: O, title: '{backend} returned · 47s', detail: 'Three endpoints, cursor pagination and filter validation. Assumption: due dates are stored in UTC.' },
      { at: 63, kind: 'result', from: 'frontend', to: O, title: '{frontend} returned · 57s', detail: 'List, filter bar, loading and empty states. Fully keyboard accessible.' },
      { at: 66, kind: 'delegate', from: O, to: 'qa', title: 'Assigned to {qa}', detail: 'Test the filters end to end, including a page reload and empty results.' },
      { at: 71, kind: 'tool', to: 'qa', title: '{qa} runs the test suite', detail: 'run_tests e2e/filters.spec.ts → 7 passed, 2 failing: the filter resets after reload; "This week" misses tasks due on Sunday.' },
      { at: 84, kind: 'result', from: 'qa', to: O, title: '{qa}: changes requested · 18s', detail: 'Two bugs. 1) Filter state is read before the URL is parsed. 2) The week range ends Saturday 23:59 UTC instead of in the user\'s time zone.' },
      { at: 87, kind: 'delegate', from: O, to: 'frontend', title: 'Fix sent back to {frontend}', detail: 'Read filters from the URL on first render, and compute the week range in the user\'s time zone.' },
      { at: 92, kind: 'tool', to: 'frontend', title: '{frontend} applies the fix', detail: 'write_file src/useTasks.ts, src/dateRange.ts.' },
      { at: 105, kind: 'result', from: 'frontend', to: O, title: '{frontend} returned the fix · 18s', detail: 'Filters restore after reload; the week range now uses the local time zone.' },
      { at: 107, kind: 'delegate', from: O, to: 'qa', title: 'Re-test sent to {qa}', detail: 'Re-run the two failing cases and the full filter suite.' },
      { at: 111, kind: 'tool', to: 'qa', title: '{qa} re-runs the tests', detail: 'run_tests e2e/filters.spec.ts → 9 passed.' },
      { at: 116, kind: 'result', from: 'qa', to: O, title: '{qa} approved · 9s', detail: 'All filter cases pass, including reload and Sunday due dates.' },
    ],
    outcome: 'A tasks API with filters and pagination, a filterable list UI that syncs to the URL, and an end-to-end test suite. QA caught two bugs, which took one fix round.',
  },
  {
    id: 'login-bug',
    title: 'Fix: users logged out early',
    briefing: 'Users are being logged out after a few minutes. Find the cause and fix it.',
    summary: 'Bug hunt. QA reproduces first and hands the failing test to Backend. Frontend isn\'t needed.',
    roles: ['qa', 'backend'],
    plan: 'This is a server-side bug. {qa} reproduces it first, so {backend} has a failing test to work against. {frontend} isn\'t needed.',
    steps: [
      { at: 5, kind: 'delegate', from: O, to: 'qa', title: 'Assigned to {qa}', detail: 'Reproduce the early logout and capture it in a failing test.' },
      { at: 9, kind: 'tool', to: 'qa', title: '{qa} reproduces the bug', detail: 'run_tests auth/session.spec.ts → 1 failing: the refresh token is rejected for sessions that cross midnight.' },
      { at: 21, kind: 'delegate', from: O, to: 'backend', title: 'Assigned to {backend}', detail: 'Find why refresh tokens expire early, using QA\'s failing test.' },
      { at: 23, kind: 'working', from: 'qa', to: 'backend', title: '{qa} → {backend}: failing test', detail: 'Repro: a token issued at 23:58 local time is rejected after midnight. Test: auth/session.spec.ts line 41.' },
      { at: 26, kind: 'result', from: 'qa', to: O, title: '{qa} returned · 21s', detail: 'Reproduced reliably. The failing test is shared with Backend.' },
      { at: 30, kind: 'tool', to: 'backend', title: '{backend} traces the token check', detail: 'read_file auth/refresh.ts → expiry is compared against server local time, but the token stores UTC.' },
      { at: 46, kind: 'tool', to: 'backend', title: '{backend} fixes the comparison', detail: 'write_file auth/refresh.ts · compare in UTC and allow 30 seconds of clock skew.' },
      { at: 55, kind: 'result', from: 'backend', to: O, title: '{backend} returned · 34s', detail: 'Root cause: mixed time zones in the expiry check. Includes the fix and a regression test.' },
      { at: 58, kind: 'delegate', from: O, to: 'qa', title: 'Verification sent to {qa}', detail: 'Confirm the fix and check for side effects on long sessions.' },
      { at: 62, kind: 'tool', to: 'qa', title: '{qa} verifies the fix', detail: 'run_tests auth → 24 passed, including the new regression test. Soak test: 20 sessions held across midnight.' },
      { at: 94, kind: 'result', from: 'qa', to: O, title: '{qa} approved · 36s', detail: 'No early logouts in the soak test. No regressions in the auth suite.' },
    ],
    outcome: 'The cause (a time-zone mismatch in the token expiry check), a fix with clock-skew tolerance, and a regression test. Frontend stayed idle because the bug was server-side.',
  },
  {
    id: 'landing-hero',
    title: 'Redesign the landing page hero',
    briefing: 'Redesign the landing page hero so it works well on mobile and is accessible.',
    summary: 'Visual work. Frontend designs, QA flags contrast and mobile issues. Backend isn\'t needed.',
    roles: ['frontend', 'qa'],
    plan: 'This is front-end work. {frontend} redesigns the hero; {qa} reviews accessibility and mobile layout. No API changes, so {backend} isn\'t needed.',
    steps: [
      { at: 4, kind: 'delegate', from: O, to: 'frontend', title: 'Assigned to {frontend}', detail: 'Redesign the hero: clearer headline, one primary call to action, responsive image.' },
      { at: 8, kind: 'tool', to: 'frontend', title: '{frontend} reviews the current hero', detail: 'read_file src/Hero.tsx, src/hero.css → fixed-width layout, two competing buttons.' },
      { at: 26, kind: 'tool', to: 'frontend', title: '{frontend} builds the new hero', detail: 'write_file src/Hero.tsx, src/hero.css · single CTA, fluid type, responsive image.' },
      { at: 40, kind: 'result', from: 'frontend', to: O, title: '{frontend} returned · 36s', detail: 'New hero with one call to action and a fluid layout.' },
      { at: 43, kind: 'delegate', from: O, to: 'qa', title: 'Assigned to {qa}', detail: 'Check accessibility and the layout at 375px.' },
      { at: 48, kind: 'tool', to: 'qa', title: '{qa} runs accessibility checks', detail: 'run_tests a11y/hero.spec.ts → CTA contrast is 3.1:1 (needs 4.5:1); at 375px the headline wraps to 4 lines.' },
      { at: 58, kind: 'result', from: 'qa', to: O, title: '{qa}: changes requested · 15s', detail: 'Two issues: low contrast on the button, and the headline is too large on phones.' },
      { at: 60, kind: 'delegate', from: O, to: 'frontend', title: 'Fix sent back to {frontend}', detail: 'Darken the CTA and clamp the headline size on small screens.' },
      { at: 64, kind: 'tool', to: 'frontend', title: '{frontend} applies the fix', detail: 'write_file src/hero.css · CTA #1f5f52 (6.2:1), headline clamp(28px, 7vw, 56px).' },
      { at: 76, kind: 'result', from: 'frontend', to: O, title: '{frontend} returned the fix · 16s', detail: 'Contrast and mobile headline fixed.' },
      { at: 78, kind: 'delegate', from: O, to: 'qa', title: 'Re-test sent to {qa}', detail: 'Re-run the accessibility checks.' },
      { at: 82, kind: 'tool', to: 'qa', title: '{qa} re-runs the checks', detail: 'run_tests a11y/hero.spec.ts → all passed. Headline wraps to 2 lines at 375px.' },
      { at: 88, kind: 'result', from: 'qa', to: O, title: '{qa} approved · 10s', detail: 'Accessible and readable on phones.' },
    ],
    outcome: 'A responsive hero with one clear call to action, passing contrast checks and readable on phones. Backend stayed idle because no data changed.',
  },
  {
    id: 'csv-export',
    title: 'Add CSV export to reports',
    briefing: 'Let users export any report as a CSV file.',
    summary: 'A dependency chain. Frontend waits for Backend\'s endpoint, then QA finds a timeout on big reports.',
    roles: ['backend', 'frontend', 'qa'],
    plan: '{backend} builds the export endpoint first. {frontend} adds the button once the endpoint exists. {qa} tests with a large report.',
    steps: [
      { at: 4, kind: 'delegate', from: O, to: 'backend', title: 'Assigned to {backend}', detail: 'Add an endpoint that returns a report as CSV.' },
      { at: 8, kind: 'tool', to: 'backend', title: '{backend} reads the reports module', detail: 'read_file api/reports.ts → reports are built as in-memory row arrays.' },
      { at: 22, kind: 'tool', to: 'backend', title: '{backend} writes the endpoint', detail: 'write_file api/export.ts · GET /api/reports/:id/export.csv' },
      { at: 31, kind: 'working', from: 'backend', to: 'frontend', title: '{backend} → {frontend}: endpoint ready', detail: 'GET /api/reports/:id/export.csv returns text/csv with a Content-Disposition filename.' },
      { at: 30, kind: 'delegate', from: O, to: 'frontend', title: 'Assigned to {frontend}', detail: 'Add an Export CSV button to the report toolbar, with a progress state.' },
      { at: 34, kind: 'result', from: 'backend', to: O, title: '{backend} returned · 30s', detail: 'Export endpoint added. It builds the file in memory before sending.' },
      { at: 37, kind: 'tool', to: 'frontend', title: '{frontend} adds the button', detail: 'write_file src/ExportButton.tsx · shows "Preparing…" while the download starts.' },
      { at: 48, kind: 'result', from: 'frontend', to: O, title: '{frontend} returned · 17s', detail: 'Export button with a progress state, in every report toolbar.' },
      { at: 50, kind: 'delegate', from: O, to: 'qa', title: 'Assigned to {qa}', detail: 'Test exports, including a very large report.' },
      { at: 55, kind: 'tool', to: 'qa', title: '{qa} tests a large export', detail: 'run_tests e2e/export.spec.ts → a 50,000-row report times out after 30s.' },
      { at: 64, kind: 'result', from: 'qa', to: O, title: '{qa}: changes requested · 14s', detail: 'Small reports work. Large ones time out because the whole file is built before sending.' },
      { at: 66, kind: 'delegate', from: O, to: 'backend', title: 'Fix sent back to {backend}', detail: 'Stream rows to the response instead of building the file in memory.' },
      { at: 70, kind: 'tool', to: 'backend', title: '{backend} switches to streaming', detail: 'write_file api/export.ts · streams rows in batches of 1,000.' },
      { at: 88, kind: 'result', from: 'backend', to: O, title: '{backend} returned the fix · 22s', detail: 'Rows now stream; memory use stays flat.' },
      { at: 90, kind: 'delegate', from: O, to: 'qa', title: 'Re-test sent to {qa}', detail: 'Re-run the large export.' },
      { at: 94, kind: 'tool', to: 'qa', title: '{qa} re-runs the export tests', detail: 'run_tests e2e/export.spec.ts → passed. 50,000 rows download in 6s.' },
      { at: 101, kind: 'result', from: 'qa', to: O, title: '{qa} approved · 11s', detail: 'Small and large exports both work.' },
    ],
    outcome: 'A streaming CSV export endpoint and an Export button on every report. QA\'s large-report test caught a timeout, which took one fix round.',
  },
  {
    id: 'slow-dashboard',
    title: 'Investigate a slow dashboard',
    briefing: 'The dashboard takes almost 5 seconds to load. Find out why and recommend fixes.',
    summary: 'Parallel investigation. All three dig in at once, one test is retried, and the orchestrator ranks the findings.',
    roles: ['qa', 'backend', 'frontend'],
    plan: 'All three investigate in parallel: {qa} measures a baseline, {backend} profiles the API and {frontend} profiles rendering. The orchestrator then ranks the findings. No code changes in this mission.',
    steps: [
      { at: 4, kind: 'delegate', from: O, to: 'qa', title: 'Assigned to {qa}', detail: 'Measure a reliable load-time baseline.' },
      { at: 5, kind: 'delegate', from: O, to: 'backend', title: 'Assigned to {backend}', detail: 'Profile the dashboard API calls.' },
      { at: 6, kind: 'delegate', from: O, to: 'frontend', title: 'Assigned to {frontend}', detail: 'Profile bundle size and rendering.' },
      { at: 9, kind: 'tool', to: 'qa', title: '{qa} measures load time', detail: 'run_tests perf/dashboard.spec.ts → run failed: timeout on a cold cache. Retrying with a warm-up.' },
      { at: 12, kind: 'tool', to: 'backend', title: '{backend} profiles the API', detail: 'read_file api/dashboard.ts → each of 38 widgets runs its own query.' },
      { at: 14, kind: 'tool', to: 'frontend', title: '{frontend} inspects the bundle', detail: 'read_file src/Dashboard.tsx → the charting library (410 KB) loads before anything renders.' },
      { at: 21, kind: 'tool', to: 'qa', title: '{qa} retries the measurement', detail: 'run_tests perf/dashboard.spec.ts → baseline 4.8s to interactive (median of 5 runs).' },
      { at: 26, kind: 'result', from: 'qa', to: O, title: '{qa} returned · 22s', detail: 'Baseline: 4.8s to interactive. One cold-cache run discarded.' },
      { at: 41, kind: 'result', from: 'backend', to: O, title: '{backend} returned · 36s', detail: 'N+1 queries: 38 round trips. Batching them into one query should save about 2.1s.' },
      { at: 47, kind: 'result', from: 'frontend', to: O, title: '{frontend} returned · 41s', detail: 'Lazy-loading charts below the fold should save about 1.2s.' },
    ],
    outcome: 'A ranked plan: 1) batch the widget queries (about −2.1s), 2) lazy-load charts below the fold (about −1.2s). Expected load time drops from 4.8s to roughly 1.5s. Nothing was changed yet: this was an investigation.',
  },
]

export const defaultScenarioId = scenarios[0].id
export const findScenario = (id: string) => scenarios.find(scenario => scenario.id === id) || scenarios[0]

/** Total mission time of a scenario in seconds. */
export const scenarioLength = (scenario: Scenario) => (scenario.steps.at(-1)?.at || 0) + 4

/** Compiles a scenario into timeline events for the given team. */
export function compileScenario(scenario: Scenario, agents: Agent[]): RunEvent[] {
  const byRole = (role: Role) => agents.find(agent => agent.id === role)
  const name = (role: Role) => byRole(role)?.name || role
  const fill = (text: string) => text.replace(/\{(frontend|backend|qa)\}/g, (_, role: Role) => name(role))
  const idle = agents.filter(agent => !scenario.roles.includes(agent.id as Role)).map(agent => agent.name)
  const end = scenarioLength(scenario)
  const events: RunEvent[] = [
    { id: `${scenario.id}-request`, kind: 'request', title: 'Mission received', detail: `The orchestrator receives: “${scenario.briefing}”`, seconds: 0 },
    { id: `${scenario.id}-plan`, kind: 'plan', title: 'Plan created', detail: fill(scenario.plan) + (idle.length ? ` Not needed for this mission: ${idle.join(', ')}.` : ''), seconds: 2 },
  ]
  ;[...scenario.steps].sort((a, b) => a.at - b.at).forEach((step, index) => {
    const instructions = step.kind === 'delegate' && step.to && step.to !== O ? byRole(step.to)?.instructions : undefined
    events.push({
      id: `${scenario.id}-${index + 1}`,
      kind: step.kind,
      title: fill(step.title),
      detail: fill(step.detail) + (instructions ? `\n\nStanding instructions: ${instructions}` : ''),
      from: step.from,
      to: step.to,
      seconds: step.at,
    })
  })
  events.push({ id: `${scenario.id}-complete`, kind: 'complete', title: 'Mission complete', detail: `${fill(scenario.outcome)}\n\nThis was a scripted simulation; no code was generated or run.`, seconds: end })
  return events
}

/** Formats mission seconds as 42s or 1:05. */
export const formatSeconds = (seconds: number) => seconds < 60 ? `${Math.round(seconds)}s` : `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, '0')}`
