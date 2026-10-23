import { getWritable, sleep } from 'workflow'
import { orchestrate, type TraceEntry } from '../server/orchestrate.ts'
import { createMeter, priceList } from '../server/meter.ts'
import { createRedactor } from '../server/redact.ts'
import type { GenerateInput, Generated } from '../server/responses.ts'
import { terminalKinds, type LiveDraft, type LiveEvent, type RunInput, type RunState } from '../shared/trace.ts'
import type { ModelOption } from '../shared/models.ts'
import type { Provider } from '../shared/providers.ts'

/**
 * A Live mission as a durable workflow, for the hosted runtime (server/missions.ts starts it).
 * The orchestration itself is `orchestrate`, as locally; each model call is a step, so no single function
 * invocation outlives Vercel's limit, and the mission survives redeploys and crashes. Trace events go to the
 * run's default stream, one chunk per event, so chunk index + 1 is the event's sequence; drafts go to the
 * `drafts` stream. Steps write both: workflow code cannot, so events wait in `pending` until the next step.
 * The user's API key never enters the workflow (its inputs are stored): each model step loads it from the session.
 */
export type MissionJob = {
  runId: string; owner: string; input: RunInput
  /** The session's provider and default model, and the chosen models' prices for the budget. */
  provider: Provider; model: string; models: ModelOption[]
  /** Milliseconds the mission may take. */
  deadline: number
}

/** A model call's result, or why it failed: errors come back as values, so a step is never retried (and billed) twice. */
type CallResult = { ok: true; value: Generated } | { ok: false; message: string; budget?: false }

export async function mission(job: MissionJob) {
  'use workflow'
  const started = Date.now()
  const redact = createRedactor()
  let pending: LiveEvent[] = []
  let sequence = 0
  let state: RunState = 'running'
  const emit = (entry: TraceEntry) => {
    if (state !== 'running') return
    sequence++
    const event: LiveEvent = { ...entry, title: redact(entry.title).slice(0, 200), detail: redact(entry.detail).slice(0, 32_000), ...(entry.files ? { files: entry.files.map(file => ({ path: file.path, content: redact(file.content) })) } : {}), id: `${job.runId}:${sequence}`, runId: job.runId, sequence, source: 'live', timestamp: new Date().toISOString(), seconds: Math.round((Date.now() - started) / 100) / 10 }
    pending.push(event)
    if (terminalKinds.has(event.kind)) state = event.kind as RunState
  }
  /** Hands the waiting events to one step to write, in order. */
  const take = () => { const events = pending; pending = []; return events }
  const generate = async (request: GenerateInput & { writer?: string }): Promise<Generated> => {
    const { signal: _signal, onText: _onText, writer, ...plain } = request
    const result = await callModel(job.owner, job.provider, job.model, plain, writer, take())
    if (!result.ok) throw new Error(result.message)
    return result.value
  }
  const meter = createMeter({ price: priceList(job.models), defaultModel: job.model, budget: job.input.budget })
  let timedOut = false
  try {
    await Promise.race([
      orchestrate({ input: job.input, generate, emit, signal: new AbortController().signal, meter }),
      sleep(job.deadline).then(() => { timedOut = true }),
    ])
    if (timedOut) emit({ kind: 'cancelled', title: 'Mission cancelled', detail: `Mission exceeded the ${job.deadline / 60_000} minute limit.`, from: 'orchestrator' })
  } catch (error) {
    const budget = error instanceof Error && error.name === 'BudgetError'
    emit({ kind: 'error', title: budget ? 'Budget reached' : 'Mission failed', detail: error instanceof Error ? error.message : 'The runtime could not complete the mission.', from: 'orchestrator' })
  }
  await finish(job.runId, job.owner, take(), state === 'running' ? 'error' : state)
  return state
}

/** Writes events to the run's stream. */
async function writeEvents(events: LiveEvent[]) {
  if (!events.length) return
  const writer = getWritable<LiveEvent>().getWriter()
  try { for (const event of events) await writer.write(event) } finally { writer.releaseLock() }
}

/** How often streamed text is written, and the most of one draft kept. */
const draftInterval = 300
const draftLimit = 200_000

/**
 * One model call. Writes the events waiting before it, loads the session's key, streams the agent's draft
 * (`writer`) and returns the result with the key redacted.
 */
async function callModel(owner: string, provider: Provider, model: string, request: Omit<GenerateInput, 'signal' | 'onText'>, writer: string | undefined, events: LiveEvent[]): Promise<CallResult> {
  'use step'
  const { createStore } = await import('../server/store.ts')
  const { createSealer } = await import('../server/seal.ts')
  const { readProviderConfig, readSecret } = await import('../server/config.ts')
  const { createResponses } = await import('../server/responses.ts')
  await writeEvents(events)
  const config = readProviderConfig(process.env)
  const session = await createStore(process.env).get<{ key?: { provider: Provider; sealed: string } }>(`session:${owner}`)
  const own = session?.key?.provider === provider ? createSealer(readSecret(process.env, Boolean(process.env.VERCEL))).open(session.key.sealed) : undefined
  const apiKey = own || (config.provider === provider ? config.apiKey : '')
  const redact = createRedactor(apiKey)
  if (!apiKey) return { ok: false, message: 'Your API key is no longer available. Enter it again, then start a new mission.' }
  const generate = createResponses({ apiKey, model, provider, maxOutputTokens: config.maxOutputTokens, keyHint: own ? 'Check the key you entered in AgentVerse.' : undefined })
  // Drafts: text is sent only up to the last whitespace, so a key arriving in pieces is never sent before it can be redacted.
  const drafts = writer ? getWritable<LiveDraft>({ namespace: 'drafts' }).getWriter() : undefined
  let raw = '', sent = '', timer: ReturnType<typeof setTimeout> | undefined
  const flush = async () => {
    timer = undefined
    const redacted = redact(raw)
    const now = redacted.slice(0, redacted.search(/\S*$/))
    if (now === sent || !drafts || !writer) return
    const draft: LiveDraft = now.startsWith(sent) ? { agentId: writer, text: now.slice(sent.length), append: true } : { agentId: writer, text: now, append: false }
    sent = now
    await drafts.write(draft)
  }
  const onText = drafts ? (text: string, restart?: boolean) => {
    raw = ((restart ? '' : raw) + text).slice(-draftLimit)
    timer ??= setTimeout(() => void flush(), draftInterval)
  } : undefined
  try {
    const value = await generate({ ...request, signal: AbortSignal.timeout(280_000), ...(onText ? { onText } : {}) })
    return { ok: true, value: { ...value, text: redact(value.text) } }
  } catch (error) {
    return { ok: false, message: redact(error instanceof Error ? error.message : 'The model call failed.') }
  } finally {
    if (timer) clearTimeout(timer)
    if (drafts && writer) { await flush(); await drafts.write({ agentId: writer, text: '', append: false, done: true }); drafts.releaseLock() }
  }
}

/** Writes the last events, closes both streams and records how the mission ended. */
async function finish(runId: string, owner: string, events: LiveEvent[], state: RunState) {
  'use step'
  const { settleMission } = await import('../server/missions.ts')
  await writeEvents(events)
  await getWritable<LiveEvent>().close()
  await getWritable<LiveDraft>({ namespace: 'drafts' }).close()
  await settleMission(runId, owner, state)
}
