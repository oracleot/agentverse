import { randomUUID } from 'node:crypto'
import { orchestrate, type TraceEntry } from './orchestrate.ts'
import type { Generator } from './responses.ts'
import { terminalKinds, type LiveEvent, type RunInput, type RunState } from '../shared/trace.ts'

export function createRedactor(secret: string) {
  return (text: string) => {
    const scrubbed = secret ? text.split(secret).join('[REDACTED]') : text
    return scrubbed.replace(/\bsk-[a-zA-Z0-9_-]{8,}/g, '[REDACTED]').replace(/Bearer\s+[a-zA-Z0-9._-]+/gi, 'Bearer [REDACTED]')
  }
}

export type Run = {
  id: string
  owner: string
  state: RunState
  events: LiveEvent[]
  controller: AbortController
  listeners: Set<(event: LiveEvent) => void>
  done: Promise<void>
}

export class RunManager {
  runs = new Map<string, Run>()
  generate: Generator
  redact: (text: string) => string

  constructor(generate: Generator, redact = (text: string) => text) {
    this.generate = generate
    this.redact = redact
  }

  start(input: RunInput, owner: string, id: string = randomUUID()): Run {
    const existing = this.runs.get(id)
    if (existing) {
      if (existing.owner === owner) return existing
      throw new Error('Mission ID is unavailable. Start a new mission.')
    }
    if ([...this.runs.values()].some(run => run.state === 'running')) throw new Error('Another mission is running. Wait for it to finish or cancel it first.')
    while (this.runs.size >= 20) this.runs.delete(this.runs.keys().next().value!)
    const run: Run = { id, owner, state: 'running', events: [], controller: new AbortController(), listeners: new Set(), done: Promise.resolve() }
    const started = Date.now()
    this.runs.set(run.id, run)
    const emit = (entry: TraceEntry) => {
      if (run.state !== 'running') return
      const sequence = run.events.length + 1
      const event: LiveEvent = { ...entry, title: this.redact(entry.title).slice(0, 200), detail: this.redact(entry.detail).slice(0, 32_000), id: `${run.id}:${sequence}`, runId: run.id, sequence, source: 'live', timestamp: new Date().toISOString(), seconds: Math.round((Date.now() - started) / 100) / 10 }
      run.events.push(event)
      if (terminalKinds.has(event.kind)) run.state = event.kind as RunState
      for (const listener of run.listeners) listener(event)
    }
    const deadline = setTimeout(() => run.controller.abort(new Error('Mission exceeded the ten minute limit.')), 600_000)
    run.controller.signal.addEventListener('abort', () => {
      const reason = run.controller.signal.reason
      emit({ kind: 'cancelled', title: 'Mission cancelled', detail: reason instanceof Error ? reason.message : 'The mission was cancelled. Completed results remain available.', from: 'orchestrator' })
    }, { once: true })
    run.done = Promise.resolve().then(() => orchestrate({ input, generate: this.generate, emit, signal: run.controller.signal }))
      .catch(error => {
        emit({ kind: 'error', title: 'Mission failed', detail: error instanceof Error ? error.message : 'The runtime could not complete the mission.', from: 'orchestrator' })
      }).finally(() => clearTimeout(deadline))
    return run
  }

  get(id: string, owner: string) {
    const run = this.runs.get(id)
    return run?.owner === owner ? run : undefined
  }
}
