import type { ServerResponse } from 'node:http'
import { getHookByToken, getRun, resumeHook, start } from 'workflow/api'
import { approvalToken, mission, type MissionJob } from '../workflows/mission.ts'
import { deleteRun } from './blobs.ts'
import { createStore, type Store } from './store.ts'
import { terminalKinds, type LiveDraft, type LiveEvent, type RunInput, type RunState } from '../shared/trace.ts'

/**
 * Live missions on the hosted runtime: each runs as a workflow (workflows/mission.ts), and Redis keeps a record
 * of it so any instance can find, stream or cancel it. The local runtime uses RunManager instead.
 * `ended` is a terminal event the workflow itself could not write, because it was cancelled or failed; a stream
 * numbers it after the last event it sent.
 */
export type MissionRecord = { id: string; owner: string; input: RunInput; state: RunState; workflow: string; started: number; access?: string; ended?: LiveEvent; workspace?: boolean }

/**
 * How long a finished mission can still be reopened: as long as Vercel keeps a finished run's streams readable on
 * Hobby (1 day). The record is saved again when the mission ends, so this counts from then, as Vercel's does.
 */
const keepSeconds = 86_400
/** A stream ends after this long and the browser reconnects at once, well inside Vercel's 300-second limit. */
export const streamSeconds = 240

const recordKey = (id: string) => `run:${id}`
const runningKey = (owner: string) => `run:running:${owner}`

export async function settleMission(id: string, owner: string, state: RunState, store: Store = createStore(process.env), ended?: LiveEvent) {
  const record = await store.get<MissionRecord>(recordKey(id))
  if (record && record.state === 'running') await store.set(recordKey(id), { ...record, state, ...(ended ? { ended } : {}) }, keepSeconds)
  if (await store.get<string>(runningKey(owner)) === id) await store.delete(runningKey(owner))
  if (record?.access && await store.get<string>(`access:running:${record.access}`) === id) await store.delete(`access:running:${record.access}`)
}

export function createMissions(store: Store) {
  const find = async (id: string, owner: string) => {
    const record = await store.get<MissionRecord>(recordKey(id))
    return record?.owner === owner ? record : undefined
  }
  const running = async (owner: string) => Boolean(await store.get(runningKey(owner)))

  /** Starts a mission, or returns the same one when the browser retries its start. `access` is the access code's hash, if any. */
  const begin = async (job: Omit<MissionJob, 'runId'> & { id: string; access?: string }) => {
    const existing = await store.get<MissionRecord>(recordKey(job.id))
    if (existing) {
      if (existing.owner === job.owner) return existing
      throw new Error('Mission ID is unavailable. Start a new mission.')
    }
    if (await running(job.owner)) throw new Error('Another mission is running. Wait for it to finish or cancel it first.')
    const { id, access, ...rest } = job
    const run = await start(mission, [{ ...rest, runId: id }])
    const record: MissionRecord = { id, owner: job.owner, input: job.input, state: 'running', workflow: run.runId, started: Date.now(), ...(access ? { access } : {}), ...(job.workspace ? { workspace: true } : {}) }
    await store.set(recordKey(id), record, keepSeconds)
    await store.set(runningKey(job.owner), id, job.deadline / 1000 + 60)
    return record
  }

  /** The terminal event for a mission the workflow could not finish itself. Its sequence is set when it is sent. */
  const terminal = (record: MissionRecord, kind: 'cancelled' | 'error', detail: string): LiveEvent =>
    ({ kind, title: kind === 'cancelled' ? 'Mission cancelled' : 'Mission failed', detail, from: 'orchestrator', id: `${record.id}:0`, runId: record.id, sequence: 0, source: 'live', timestamp: new Date().toISOString(), seconds: Math.round((Date.now() - record.started) / 100) / 10 })

  const cancel = async (record: MissionRecord) => {
    if (record.state !== 'running') return record.state
    const run = getRun(record.workflow)
    if (await run.status === 'running' || await run.status === 'pending') await run.cancel({ cancelReason: 'Cancelled in AgentVerse' }).catch(() => {})
    await settleMission(record.id, record.owner, 'cancelled', store, terminal(record, 'cancelled', 'The mission was cancelled. Completed results remain available.'))
    // A cancelled workflow never reaches its last step, which would have deleted the run's files.
    if (record.workspace) await deleteRun(record.id).catch(() => {})
    return 'cancelled' as const
  }

  /** Answers a waiting approval by resuming its hook. False when the mission is no longer waiting for it. */
  const approve = async (record: MissionRecord, callId: string, approved: boolean) => {
    try {
      const hook = await getHookByToken(approvalToken(record.id, callId))
      if (hook.runId !== record.workflow) return false
      await resumeHook(hook, { approved })
      return true
    } catch {
      return false
    }
  }

  /**
   * Streams the mission's events after `after`, and its drafts, as server-sent events. Model steps run in parallel
   * and may write their events out of order, so events wait here until the ones before them arrive. A cancelled or
   * failed mission ends with its recorded terminal event, once nothing more has arrived for a moment. After
   * `streamSeconds` the stream ends with `event: retry`, and the browser reconnects from where it was.
   */
  const stream = async (initial: MissionRecord, after: number, response: ServerResponse) => {
    response.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' })
    const run = getRun(initial.workflow)
    const events = run.getReadable<LiveEvent>({ startIndex: after }).getReader()
    const draftsReadable = initial.state === 'running' ? run.getReadable<LiveDraft>({ namespace: 'drafts' }) : undefined
    const drafts = draftsReadable?.getReader()
    let last = after
    let heard = Date.now()
    const waiting = new Map<number, LiveEvent>()
    let open = true
    const timers: ReturnType<typeof setTimeout>[] = []
    const close = (frame?: string) => {
      if (!open) return
      open = false
      for (const timer of timers) clearInterval(timer)
      void events.cancel().catch(() => {})
      void drafts?.cancel().catch(() => {})
      if (frame) response.write(frame)
      response.end()
    }
    response.on('close', () => close())
    const write = (event: LiveEvent) => {
      last = event.sequence
      response.write(`id: ${event.sequence}\ndata: ${JSON.stringify(event)}\n\n`)
      if (terminalKinds.has(event.kind)) close()
    }
    const receive = (event: LiveEvent) => {
      heard = Date.now()
      if (event.sequence > last) waiting.set(event.sequence, event)
      while (open && waiting.has(last + 1)) { const next = waiting.get(last + 1)!; waiting.delete(last + 1); write(next) }
    }
    const sendDraft = (draft: LiveDraft) => { if (open && response.writableLength <= 1_000_000) response.write(`event: draft\ndata: ${JSON.stringify(draft)}\n\n`) }
    // A cancelled or failed mission: once everything it wrote has been sent, send the recorded terminal event.
    const check = async () => {
      let record = await store.get<MissionRecord>(recordKey(initial.id))
      if (record?.state === 'running' && await run.status === 'failed') {
        await settleMission(record.id, record.owner, 'error', store, terminal(record, 'error', 'The mission stopped unexpectedly. Completed results remain available.'))
        record = await store.get<MissionRecord>(recordKey(initial.id))
      }
      if (open && record?.ended && Date.now() - heard > 2_000) write({ ...record.ended, sequence: last + 1, id: `${record.id}:${last + 1}` })
    }
    timers.push(setInterval(() => { if (open) response.write(': heartbeat\n\n') }, 15_000))
    timers.push(setInterval(() => void check().catch(() => {}), 3_000))
    timers.push(setTimeout(() => close('event: retry\ndata: {}\n\n'), streamSeconds * 1000))
    void check().catch(() => {})
    // Drafts: fold everything written so far into each agent's current text, send that, then pass updates on.
    if (drafts && draftsReadable) void (async () => {
      const tail = await draftsReadable.getTailIndex()
      const current = new Map<string, string>()
      let index = 0
      const fold = (draft: LiveDraft) => { if (draft.done) current.delete(draft.agentId); else current.set(draft.agentId, (draft.append ? current.get(draft.agentId) ?? '' : '') + draft.text) }
      if (tail < 0) index = 1
      while (open) {
        const { done, value } = await drafts.read()
        if (done) break
        if (index <= tail) { fold(value); if (index++ === tail) for (const [agentId, text] of current) sendDraft({ agentId, text, append: false }) }
        else sendDraft(value)
      }
    })().catch(() => {})
    try {
      while (open) {
        const { done, value } = await events.read()
        if (done) break
        receive(value)
      }
    } catch { /* The run's stream failed; `check` ends the response if the mission failed. */ }
    // The workflow closes its stream when it finishes, after its terminal event, which `send` has passed on.
    // A cancelled or failed run's stream never closes: `check` ends the response instead, which also ends this loop.
    close()
  }

  return { find, running, begin, cancel, approve, stream }
}

export type Missions = ReturnType<typeof createMissions>
