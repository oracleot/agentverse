import { randomUUID } from 'node:crypto'
import { orchestrate, type Draft, type TraceEntry } from './orchestrate.ts'
import type { Generator } from './responses.ts'
import type { Meter } from './meter.ts'
import type { Workspace } from './tools.ts'
import { terminalKinds, type LiveDraft, type LiveEvent, type RunInput, type RunState } from '../shared/trace.ts'

export function createRedactor(...secrets: string[]) {
  return (text: string) => {
    const scrubbed = secrets.reduce((value, secret) => secret ? value.split(secret).join('[REDACTED]') : value, text)
    return scrubbed.replace(/\bsk-[a-zA-Z0-9_-]{8,}/g, '[REDACTED]').replace(/Bearer\s+[a-zA-Z0-9._-]+/gi, 'Bearer [REDACTED]')
  }
}

export type Run = {
  id: string
  owner: string
  /** The mission as submitted, so a reloaded page can show the team that ran it. */
  input: RunInput
  state: RunState
  events: LiveEvent[]
  controller: AbortController
  listeners: Set<(event: LiveEvent) => void>
  /** What each agent is writing now, as last sent (redacted), and who receives draft updates. */
  drafts: Map<string, string>
  draftListeners: Set<(draft: LiveDraft) => void>
  /** Risky tool calls waiting for the user, by call ID. */
  approvals: Map<string, (approved: boolean) => void>
  done: Promise<void>
}

/** Per-mission overrides: a session's own key (`generate` plus `secret` to redact), cost metering, a workspace for tools and a longer `deadline` (ms). */
export type RunOptions = { generate?: Generator; secret?: string; meter?: Meter; openWorkspace?: () => Promise<Workspace>; deadline?: number }

/** How often streamed text is sent to the browser, and the most of one draft kept. */
export const draftInterval = 100
export const draftLimit = 200_000

/** Time a mission may take. Missions that build files get `buildDeadline`, since approvals wait on the user. */
export const missionDeadline = 600_000
export const buildDeadline = 1_800_000

/** An unanswered approval is declined after this long, so a forgotten prompt cannot hold a mission open. */
export const approvalTimeout = 300_000

export class RunManager {
  runs = new Map<string, Run>()
  generate: Generator
  redact: (text: string) => string

  constructor(generate: Generator, redact = (text: string) => text) {
    this.generate = generate
    this.redact = redact
  }

  start(input: RunInput, owner: string, id: string = randomUUID(), options: RunOptions = {}): Run {
    const existing = this.runs.get(id)
    if (existing) {
      if (existing.owner === owner) return existing
      throw new Error('Mission ID is unavailable. Start a new mission.')
    }
    if ([...this.runs.values()].some(run => run.state === 'running')) throw new Error('Another mission is running. Wait for it to finish or cancel it first.')
    while (this.runs.size >= 20) this.runs.delete(this.runs.keys().next().value!)
    const run: Run = { id, owner, input, state: 'running', events: [], controller: new AbortController(), listeners: new Set(), drafts: new Map(), draftListeners: new Set(), approvals: new Map(), done: Promise.resolve() }
    const started = Date.now()
    const own = options.secret ? createRedactor(options.secret) : (text: string) => text
    const redact = (text: string) => this.redact(own(text))
    this.runs.set(run.id, run)
    const emit = (entry: TraceEntry) => {
      if (run.state !== 'running') return
      const sequence = run.events.length + 1
      const event: LiveEvent = { ...entry, title: redact(entry.title).slice(0, 200), detail: redact(entry.detail).slice(0, 32_000), ...(entry.files ? { files: entry.files.map(file => ({ path: file.path, content: redact(file.content) })) } : {}), id: `${run.id}:${sequence}`, runId: run.id, sequence, source: 'live', timestamp: new Date().toISOString(), seconds: Math.round((Date.now() - started) / 100) / 10 }
      run.events.push(event)
      if (terminalKinds.has(event.kind)) { run.state = event.kind as RunState; clearTimeout(flushTimer); raw.clear(); run.drafts.clear() }
      for (const listener of run.listeners) listener(event)
    }
    // Streamed text is collected per agent and sent in batches. Only what changed is sent, after redaction;
    // if redaction rewrote text already sent, the whole draft is sent again. A key has no spaces, so text is
    // sent only up to the last whitespace: a key arriving in pieces is never sent before it can be redacted.
    const raw = new Map<string, string>()
    let flushTimer: ReturnType<typeof setTimeout> | undefined
    const send = (draft: LiveDraft) => { for (const listener of run.draftListeners) listener(draft) }
    const flush = () => {
      flushTimer = undefined
      for (const [agentId, text] of raw) {
        const sent = run.drafts.get(agentId) ?? ''
        const redacted = redact(text)
        const now = redacted.slice(0, redacted.search(/\S*$/))
        if (now === sent) continue
        run.drafts.set(agentId, now)
        send(now.startsWith(sent) ? { agentId, text: now.slice(sent.length), append: true } : { agentId, text: now, append: false })
      }
    }
    const draft: Draft = (agentId, text, mode = 'append') => {
      if (run.state !== 'running') return
      if (mode === 'done') {
        flush()
        raw.delete(agentId)
        if (run.drafts.delete(agentId)) send({ agentId, text: '', append: false, done: true })
        return
      }
      raw.set(agentId, ((mode === 'restart' ? '' : raw.get(agentId) ?? '') + text).slice(-draftLimit))
      flushTimer ??= setTimeout(flush, draftInterval)
    }
    const approve = (callId: string, signal: AbortSignal) => new Promise<boolean>((resolve, reject) => {
      const settle = (approved: boolean) => { clearTimeout(timer); signal.removeEventListener('abort', stop); run.approvals.delete(callId); resolve(approved) }
      const stop = () => { clearTimeout(timer); run.approvals.delete(callId); reject(signal.reason) }
      const timer = setTimeout(() => settle(false), approvalTimeout)
      run.approvals.set(callId, settle)
      signal.addEventListener('abort', stop, { once: true })
    })
    const limit = options.deadline ?? missionDeadline
    const deadline = setTimeout(() => run.controller.abort(new Error(`Mission exceeded the ${limit / 60_000} minute limit.`)), limit)
    run.controller.signal.addEventListener('abort', () => {
      const reason = run.controller.signal.reason
      // A plain abort() leaves the generic "This operation was aborted"; only a real reason, such as the deadline, is worth showing.
      emit({ kind: 'cancelled', title: 'Mission cancelled', detail: reason instanceof Error && reason.name !== 'AbortError' ? reason.message : 'The mission was cancelled. Completed results remain available.', from: 'orchestrator' })
    }, { once: true })
    run.done = Promise.resolve().then(() => orchestrate({ input, generate: options.generate ?? this.generate, emit, signal: run.controller.signal, meter: options.meter, openWorkspace: options.openWorkspace, approve, draft }))
      .catch(error => {
        const budget = error instanceof Error && error.name === 'BudgetError'
        emit({ kind: 'error', title: budget ? 'Budget reached' : 'Mission failed', detail: error instanceof Error ? error.message : 'The runtime could not complete the mission.', from: 'orchestrator' })
      }).finally(() => clearTimeout(deadline))
    return run
  }

  get(id: string, owner: string) {
    const run = this.runs.get(id)
    return run?.owner === owner ? run : undefined
  }
}
