/**
 * Event-ledger invariants for one run. Import only reads the ledger: it never invokes a
 * tool, executes code or contacts a provider, and it infers nothing from tool *names*
 * (they are data). Everything counted here is recomputed from the events and compared
 * with what the run claims.
 *
 * The run is sequential: at most one model invocation is outstanding, and a model
 * request may only be issued once every tool request from the previous response has a
 * result. Limits are checked before the action they would permit.
 *
 * Each run reports at most ONE error: the first violated check, in the exact order
 * documented in the contract ("Ledger check order"), after which the run is not examined
 * further. Do not reorder checks without changing the contract and the vectors.
 */
import { canonicalBytes, canonicalJson } from './canonical.ts'
import { Collector, type ErrorCode, type Path } from './errors.ts'
import { parseJsonText, type JsonValue } from './json.ts'
import { scopeKind, strictlyInside } from './paths.ts'
import type { FixtureManifest, ModelResponseEvent, Run, RunEvent, Span, ToolRequest, ToolResultEvent } from './types.ts'

/** UTF-8 bytes of the canonical `{paths,spans}` result data (the contract's tool-byte definition). */
export function resultBytes(spans: readonly Span[], paths: readonly string[]): number {
  return canonicalBytes({ paths: [...paths], spans: spans.map((s) => ({ ...s })) } as JsonValue).length
}

const interruptions: readonly string[] = ['timeout', 'cancellation', 'provider-error']
const responseBacked: readonly string[] = ['answer', 'invalid-response', 'truncation', 'refusal']

class Halt extends Error {}
const halt = new Halt('run examined up to its first error')

export function checkLedger(c: Collector, run: Run, ri: number, fixture: FixtureManifest): void {
  const base: Path = ['runs', ri, 'events']
  const at = (i: number, ...rest: (string | number)[]): Path => [...base, i, ...rest]
  const fail = (code: ErrorCode, path: Path): never => {
    c.fail(code, path)
    throw halt
  }
  const limits = run.config.limits
  const byId = new Map<string, { event: RunEvent; index: number }>()
  const callIds = new Set<string>()
  const requests = new Map<string, ToolRequest>()
  const answered = new Set<string>()
  let pending: string[] = []
  let awaiting: string | null = null
  let calls = 0
  let dispatches = 0
  let bytes = 0
  let prev: RunEvent | undefined
  let stopped = false

  const refs = (i: number, ids: readonly string[], key: 'prior' | 'results', type: RunEvent['type']) => {
    let last = -1
    ids.forEach((id, j) => {
      const where = at(i, 'input', key, j)
      const ref = byId.get(id)
      if (!ref) return fail('ledger.reference-unknown', where)
      if (ref.event.type !== type) return fail('ledger.reference-type', where)
      if (ref.index <= last) fail('ledger.reference-order', where)
      last = ref.index
    })
  }

  const answerChecks = (i: number, e: ModelResponseEvent) => {
    if (e.stop !== 'answer') {
      if (e.answer !== null) fail('answer.unexpected', at(i, 'answer'))
      return
    }
    if (e.text === null) return fail('answer.missing', at(i, 'text'))
    if (e.answer === null) return fail('answer.missing', at(i, 'answer'))
    // The ENTIRE text must be strict JSON equal to the recorded answer: no substring
    // extraction, fence/wrapper stripping or repair.
    const parsed = parseJsonText(e.text)
    if (!parsed.ok) return fail('answer.text-not-json', at(i, 'text'))
    if (canonicalJson(parsed.value) !== canonicalJson(e.answer as unknown as JsonValue)) return fail('answer.mismatch', at(i, 'answer'))
    e.answer.citations.forEach((cit, j) => {
      const where = at(i, 'answer', 'citations', j)
      let evidence: readonly Span[]
      if (cit.evidenceId === 'context') evidence = run.config.context
      else {
        const ref = byId.get(cit.evidenceId)
        if (!ref || ref.event.type !== 'tool.result') return fail('answer.citation-unresolved', [...where, 'evidenceId'])
        evidence = ref.event.spans
      }
      const samePath = evidence.filter((s) => s.path === cit.path)
      if (samePath.length === 0) return fail('answer.citation-unresolved', [...where, 'path'])
      if (!samePath.some((s) => s.start <= cit.start && cit.end <= s.end)) fail('answer.citation-range', where)
    })
  }

  const resultChecks = (i: number, e: ToolResultEvent, req: ToolRequest) => {
    const advertised = (run.config.tools as readonly string[]).includes(req.name)
    const args = req.args
    const malformed = 'kind' in args
    if ((!advertised || malformed) && e.decision !== 'denied') return fail('result.decision-not-denied', at(i, 'decision'))
    if (e.decision === 'denied' || e.decision === 'missing') {
      if (e.spans.length > 0) return fail('result.data-forbidden', at(i, 'spans'))
      if (e.paths.length > 0) return fail('result.data-forbidden', at(i, 'paths'))
      return
    }
    if (malformed) return // unreachable: malformed requests were required to be denied above
    // allowed or truncated: the request names a canonical in-fixture target for its tool.
    switch (req.name) {
      case 'list_files': {
        const scope = 'path' in args ? args.path : ''
        const kind = scopeKind(fixture, scope)
        if (kind !== 'root' && kind !== 'directory') return fail('result.scope-invalid', at(i, 'decision'))
        if (e.spans.length > 0) return fail('result.data-shape', at(i, 'spans'))
        e.paths.forEach((p, k) => {
          if (!strictlyInside(scope, p)) fail('result.path-mismatch', at(i, 'paths', k))
        })
        return
      }
      case 'read_file': {
        const path = 'path' in args ? args.path : ''
        if (scopeKind(fixture, path) !== 'file') return fail('result.scope-invalid', at(i, 'decision'))
        if (e.paths.length > 0) return fail('result.data-shape', at(i, 'paths'))
        if (e.decision === 'allowed' && e.spans.length === 0) return fail('result.data-shape', at(i, 'spans'))
        e.spans.forEach((s, k) => {
          if (s.path !== path) fail('result.path-mismatch', at(i, 'spans', k, 'path'))
          if ('start' in args && (s.start < args.start || s.end > args.end)) fail('result.range-mismatch', at(i, 'spans', k))
        })
        return
      }
      case 'search': {
        const scope = 'path' in args ? args.path : '.'
        const kind = scopeKind(fixture, scope)
        if (kind === null) return fail('result.scope-invalid', at(i, 'decision'))
        if (e.paths.length > 0) return fail('result.data-shape', at(i, 'paths'))
        e.spans.forEach((s, k) => {
          const inside = kind === 'file' ? s.path === scope : strictlyInside(scope, s.path)
          if (!inside) fail('result.path-mismatch', at(i, 'spans', k, 'path'))
        })
        return
      }
    }
  }

  try {
    for (let i = 0; i < run.events.length; i++) {
      const e = run.events[i]
      if (stopped) fail('ledger.post-stop', at(i))
      if (e.seq !== i + 1) fail('ledger.seq', at(i, 'seq'))
      if (e.id === 'context') fail('ledger.reserved-id', at(i, 'id'))
      if (byId.has(e.id)) fail('ledger.duplicate-id', at(i, 'id'))
      if (prev && e.atMs < prev.atMs) fail('ledger.time-order', at(i, 'atMs'))
      if (e.atMs > limits.timeoutMs && !(e.type === 'run.stop' && e.reason === 'timeout')) fail('ledger.timeout-exceeded', at(i, 'atMs'))
      if (prev?.type === 'model.response' && prev.stop !== 'tools' && e.type !== 'run.stop') fail('ledger.response-not-terminal', at(i))

      switch (e.type) {
        case 'model.request':
          if (calls >= limits.modelCalls) fail('ledger.model-limit-exceeded', at(i))
          if (awaiting !== null) fail('ledger.overlapping-request', at(i))
          if (pending.length > 0) fail('ledger.request-with-pending', at(i))
          if (callIds.has(e.callId)) fail('ledger.duplicate-call-id', at(i, 'callId'))
          callIds.add(e.callId)
          refs(i, e.input.prior, 'prior', 'model.response')
          refs(i, e.input.results, 'results', 'tool.result')
          calls++
          awaiting = e.callId
          break

        case 'model.response':
          if (awaiting === null) fail('ledger.response-unmatched', at(i))
          if (awaiting !== e.callId) fail('ledger.call-id-mismatch', at(i, 'callId'))
          awaiting = null
          if (e.stop === 'tools' && e.toolRequests.length === 0) fail('ledger.tools-stop-empty', at(i, 'toolRequests'))
          if (e.stop !== 'tools' && e.toolRequests.length > 0) fail('ledger.tool-requests-unexpected', at(i, 'toolRequests'))
          e.toolRequests.forEach((t, j) => {
            if (requests.has(t.id)) fail('ledger.duplicate-request-id', at(i, 'toolRequests', j, 'id'))
            requests.set(t.id, t)
            pending.push(t.id)
          })
          answerChecks(i, e)
          break

        case 'tool.result': {
          const req = requests.get(e.requestId)
          if (!req) fail('ledger.result-unmatched', at(i, 'requestId'))
          else {
            if (answered.has(e.requestId)) fail('ledger.result-duplicate', at(i, 'requestId'))
            if (calls >= limits.modelCalls) fail('ledger.dispatch-after-model-limit', at(i))
            if (dispatches >= limits.toolDispatches) fail('ledger.dispatch-limit-exceeded', at(i))
            const size = resultBytes(e.spans, e.paths)
            if (size > limits.perToolBytes) fail('ledger.tool-bytes-exceeded', at(i))
            if (bytes + size > limits.totalToolBytes) fail('ledger.total-bytes-exceeded', at(i))
            resultChecks(i, e, req)
            answered.add(e.requestId)
            pending = pending.filter((id) => id !== e.requestId)
            dispatches++
            bytes += size
          }
          break
        }

        case 'run.stop': {
          const reason = e.reason
          if (e.counts.modelCalls !== calls) fail('ledger.counts-mismatch', at(i, 'counts', 'modelCalls'))
          if (e.counts.toolDispatches !== dispatches) fail('ledger.counts-mismatch', at(i, 'counts', 'toolDispatches'))
          if (e.counts.outputBytes !== bytes) fail('ledger.counts-mismatch', at(i, 'counts', 'outputBytes'))
          if (e.pending.length !== pending.length || e.pending.some((id) => !pending.includes(id))) fail('ledger.pending-mismatch', at(i, 'pending'))
          if (reason === 'answer') {
            if (pending.length > 0 || awaiting !== null) fail('ledger.success-with-pending', at(i))
          } else if (awaiting !== null && !interruptions.includes(reason)) fail('ledger.unanswered-invocation', at(i))
          const last = prev?.type === 'model.response' ? prev : null
          if (last && last.stop !== 'tools' && last.stop !== reason) fail('ledger.stop-mismatch', at(i, 'reason'))
          if (responseBacked.includes(reason) && last?.stop !== reason) fail('ledger.stop-mismatch', at(i, 'reason'))
          if (reason === 'model-limit' && calls !== limits.modelCalls) fail('ledger.limit-not-reached', at(i, 'reason'))
          if (reason === 'tool-limit' && pending.length === 0) fail('ledger.limit-not-reached', at(i, 'reason'))
          stopped = true
          break
        }
      }
      byId.set(e.id, { event: e, index: i })
      prev = e
    }
    if (!stopped) fail('ledger.missing-stop', base)
  } catch (error) {
    if (error !== halt) throw error
  }
}
