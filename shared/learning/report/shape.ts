/**
 * Closed-record shape validation for `agentverse.learning-report/1`.
 *
 * Every record is checked against its exact field list: unknown fields, missing fields,
 * wrong types, registry membership and numeric/string bounds. Nothing is repaired or
 * coerced. Fields are checked in the order they are declared in `types.ts`, and a record
 * reports an unknown-field problem (once, at the record) before its missing fields.
 * Relationships between records and the event ledger are checked by later stages.
 */
import { Collector, type Path } from './errors.ts'
import type { JsonValue } from './json.ts'
import type { Report } from './types.ts'
import {
  REPORT_SCHEMA,
  bounds,
  caveats,
  checkCases,
  checkDecisions,
  comparisonVariables,
  costKinds,
  costUnits,
  eventTypes,
  labDecisions,
  labLayers,
  limitMaxima,
  malformedReasons,
  measurementUnits,
  probeIds,
  providers,
  resultDecisions,
  responseStops,
  routeOf,
  routes,
  rows,
  samplingModes,
  sources,
  terminalReasons,
  toolNames,
} from './types.ts'

type Obj = { [key: string]: JsonValue }
const isObj = (v: JsonValue | undefined): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)

/** IDs, versions, profile versions, provider stops: 1-80 ASCII identifier characters. */
export const IDENT = /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/
/** Model IDs keep slash-qualified gateway names; up to 160 characters. */
export const MODEL = /^[A-Za-z0-9][A-Za-z0-9._:/@+-]{0,159}$/
/** Up to 12 integer and 9 fractional digits, no sign/exponent, no leading zero except `0`. */
export const COST_AMOUNT = /^(0|[1-9][0-9]{0,11})(\.[0-9]{1,9})?$/

/** Length in Unicode code points (what Python's len() counts). */
export function codePoints(s: string): number {
  let n = 0
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) i++
    n++
  }
  return n
}

/** True when a UTF-16 string holds an unpaired surrogate (it is then not text). */
export function hasLoneSurrogate(s: string): boolean {
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    if (c >= 0xd800 && c <= 0xdbff) {
      const next = s.charCodeAt(i + 1)
      if (!(next >= 0xdc00 && next <= 0xdfff)) return true
      i++
    } else if (c >= 0xdc00 && c <= 0xdfff) return true
  }
  return false
}

const MAX = Number.MAX_SAFE_INTEGER

class Shape {
  readonly c: Collector
  constructor(c: Collector) {
    this.c = c
  }

  record(v: JsonValue | undefined, path: Path, keys: readonly string[]): Obj | null {
    if (!isObj(v)) {
      this.c.fail('schema.type', path)
      return null
    }
    if (Object.keys(v).some((k) => !keys.includes(k))) this.c.fail('schema.unknown-field', path)
    let complete = true
    for (const k of keys) {
      if (!Object.hasOwn(v, k)) {
        this.c.fail('schema.missing-field', [...path, k])
        complete = false
      }
    }
    return complete ? v : null
  }

  string(v: JsonValue | undefined, path: Path, min: number, max: number): v is string {
    if (typeof v !== 'string') {
      this.c.fail('schema.type', path)
      return false
    }
    if (hasLoneSurrogate(v)) {
      this.c.fail('json.lone-surrogate', path)
      return false
    }
    const n = codePoints(v)
    if (n < min || n > max) {
      this.c.fail('schema.string-length', path)
      return false
    }
    return true
  }

  pattern(v: JsonValue | undefined, path: Path, re: RegExp = IDENT): v is string {
    if (typeof v !== 'string') {
      this.c.fail('schema.type', path)
      return false
    }
    if (!re.test(v)) {
      this.c.fail('schema.pattern', path)
      return false
    }
    return true
  }

  integer(v: JsonValue | undefined, path: Path, min = 0, max = MAX): v is number {
    // Defense in depth: the byte parser never yields these, but shape validation must
    // not rely on it. A fraction, NaN, Infinity or -0 is not an integer at all.
    if (typeof v !== 'number' || !Number.isSafeInteger(v) || Object.is(v, -0)) {
      this.c.fail('schema.type', path)
      return false
    }
    if (v < min || v > max) {
      this.c.fail('schema.integer-range', path)
      return false
    }
    return true
  }

  boolean(v: JsonValue | undefined, path: Path): v is boolean {
    if (typeof v !== 'boolean') {
      this.c.fail('schema.type', path)
      return false
    }
    return true
  }

  oneOf<T extends string>(v: JsonValue | undefined, path: Path, allowed: readonly T[]): v is T {
    if (typeof v !== 'string') {
      this.c.fail('schema.type', path)
      return false
    }
    if (!(allowed as readonly string[]).includes(v)) {
      this.c.fail('schema.enum', path)
      return false
    }
    return true
  }

  array(v: JsonValue | undefined, path: Path, min: number, max: number): JsonValue[] | null {
    if (!Array.isArray(v)) {
      this.c.fail('schema.type', path)
      return null
    }
    if (v.length < min || v.length > max) {
      this.c.fail('schema.array-length', path)
      return null
    }
    return v
  }

  /** An array of identifiers with no repeats. */
  idList(v: JsonValue | undefined, path: Path, min: number, max: number): string[] | null {
    const a = this.array(v, path, min, max)
    if (!a) return null
    const seen = new Set<string>()
    const out: string[] = []
    a.forEach((item, i) => {
      if (!this.pattern(item, [...path, i])) return
      if (seen.has(item)) this.c.fail('ref.duplicate', [...path, i])
      seen.add(item)
      out.push(item)
    })
    return out
  }

  nullable<T>(v: JsonValue | undefined, check: (v: JsonValue | undefined) => T): T | null {
    return v === null ? null : check(v)
  }
}

function span(s: Shape, v: JsonValue | undefined, path: Path): void {
  const r = s.record(v, path, ['path', 'start', 'end', 'text'])
  if (!r) return
  s.string(r.path, [...path, 'path'], 1, bounds.pathChars)
  const a = s.integer(r.start, [...path, 'start'], 1, bounds.maxLine)
  const b = s.integer(r.end, [...path, 'end'], 1, bounds.maxLine)
  s.string(r.text, [...path, 'text'], 0, bounds.spanTextChars)
  if (a && b && (r.end as number) < (r.start as number)) s.c.fail('schema.range-order', path)
}

function spans(s: Shape, v: JsonValue | undefined, path: Path): void {
  const a = s.array(v, path, 0, Infinity)
  a?.forEach((item, i) => span(s, item, [...path, i]))
}

function usage(s: Shape, v: JsonValue | undefined, path: Path): void {
  const r = s.record(v, path, ['inputTokens', 'outputTokens', 'cost'])
  if (!r) return
  s.nullable(r.inputTokens, (x) => s.integer(x, [...path, 'inputTokens']))
  s.nullable(r.outputTokens, (x) => s.integer(x, [...path, 'outputTokens']))
  s.nullable(r.cost, (x) => {
    const p = [...path, 'cost']
    const cost = s.record(x, p, ['kind', 'amount', 'unit'])
    if (!cost) return
    s.oneOf(cost.kind, [...p, 'kind'], costKinds)
    if (typeof cost.amount !== 'string') s.c.fail('schema.type', [...p, 'amount'])
    else if (!COST_AMOUNT.test(cost.amount)) s.c.fail('usage.cost-amount', [...p, 'amount'])
    s.oneOf(cost.unit, [...p, 'unit'], costUnits)
  })
}

function toolArgs(s: Shape, v: JsonValue | undefined, path: Path, name: JsonValue | undefined): void {
  if (!isObj(v)) {
    s.c.fail('schema.type', path)
    return
  }
  const known = typeof name === 'string' && (toolNames as readonly string[]).includes(name)
  // The form is selected by the exact member set, never by a joined key string, so a
  // single member whose *name* contains commas cannot alias a multi-member form.
  const keys = Object.keys(v)
  const is = (...names: string[]) => keys.length === names.length && names.every((n) => Object.hasOwn(v, n))
  let allowedFor: readonly string[]
  if (is('path')) {
    s.string(v.path, [...path, 'path'], 1, bounds.pathChars)
    allowedFor = ['list_files', 'read_file']
  } else if (is('path', 'start', 'end')) {
    s.string(v.path, [...path, 'path'], 1, bounds.pathChars)
    const a = s.integer(v.start, [...path, 'start'], 1, bounds.maxLine)
    const b = s.integer(v.end, [...path, 'end'], 1, bounds.maxLine)
    if (a && b && (v.end as number) < (v.start as number)) s.c.fail('schema.range-order', path)
    allowedFor = ['read_file']
  } else if (is('query')) {
    s.string(v.query, [...path, 'query'], 1, bounds.queryChars)
    allowedFor = ['search']
  } else if (is('query', 'path')) {
    s.string(v.query, [...path, 'query'], 1, bounds.queryChars)
    s.string(v.path, [...path, 'path'], 1, bounds.pathChars)
    allowedFor = ['search']
  } else if (is('kind', 'reason')) {
    if (v.kind !== 'malformed') s.c.fail(typeof v.kind === 'string' ? 'schema.enum' : 'schema.type', [...path, 'kind'])
    s.oneOf(v.reason, [...path, 'reason'], malformedReasons)
    // `unknown-tool` belongs to unregistered names only, and they may carry nothing else.
    if (known && v.reason === 'unknown-tool') s.c.fail('tool.args-shape', path)
    if (!known && v.reason !== 'unknown-tool') s.c.fail('tool.args-unknown-tool', path)
    return
  } else {
    s.c.fail('tool.args-shape', path)
    return
  }
  if (!known) s.c.fail('tool.args-unknown-tool', path)
  else if (!allowedFor.includes(name as string)) s.c.fail('tool.args-shape', path)
}

function answer(s: Shape, v: JsonValue | undefined, path: Path): void {
  const r = s.record(v, path, ['diagnosis', 'citations', 'caveat'])
  if (!r) return
  s.string(r.diagnosis, [...path, 'diagnosis'], 0, bounds.diagnosisChars)
  s.array(r.citations, [...path, 'citations'], 0, bounds.citations)?.forEach((item, i) => {
    const p = [...path, 'citations', i]
    const c = s.record(item, p, ['evidenceId', 'path', 'start', 'end'])
    if (!c) return
    s.pattern(c.evidenceId, [...p, 'evidenceId'])
    s.string(c.path, [...p, 'path'], 1, bounds.pathChars)
    const a = s.integer(c.start, [...p, 'start'], 1, bounds.maxLine)
    const b = s.integer(c.end, [...p, 'end'], 1, bounds.maxLine)
    if (a && b && (c.end as number) < (c.start as number)) s.c.fail('schema.range-order', p)
  })
  s.oneOf(r.caveat, [...path, 'caveat'], caveats)
}

const eventKeys = ['id', 'seq', 'atMs', 'type']

function event(s: Shape, v: JsonValue | undefined, path: Path): void {
  if (!isObj(v)) {
    s.c.fail('schema.type', path)
    return
  }
  if (!Object.hasOwn(v, 'type')) {
    s.c.fail('schema.missing-field', [...path, 'type'])
    return
  }
  if (!s.oneOf(v.type, [...path, 'type'], eventTypes)) return
  const common = (r: Obj) => {
    s.pattern(r.id, [...path, 'id'])
    s.integer(r.seq, [...path, 'seq'], 1)
    s.integer(r.atMs, [...path, 'atMs'], 0)
  }
  switch (v.type) {
    case 'model.request': {
      const r = s.record(v, path, [...eventKeys, 'callId', 'input'])
      if (!r) return
      common(r)
      s.pattern(r.callId, [...path, 'callId'])
      const input = s.record(r.input, [...path, 'input'], ['prior', 'results'])
      if (input) {
        s.array(input.prior, [...path, 'input', 'prior'], 0, bounds.eventsPerRun)?.forEach((x, i) => s.pattern(x, [...path, 'input', 'prior', i]))
        s.array(input.results, [...path, 'input', 'results'], 0, bounds.eventsPerRun)?.forEach((x, i) => s.pattern(x, [...path, 'input', 'results', i]))
      }
      return
    }
    case 'model.response': {
      const r = s.record(v, path, [...eventKeys, 'callId', 'responseId', 'stop', 'providerStop', 'toolRequests', 'text', 'answer', 'usage'])
      if (!r) return
      common(r)
      s.pattern(r.callId, [...path, 'callId'])
      s.nullable(r.responseId, (x) => s.pattern(x, [...path, 'responseId']))
      s.oneOf(r.stop, [...path, 'stop'], responseStops)
      s.nullable(r.providerStop, (x) => s.pattern(x, [...path, 'providerStop']))
      s.array(r.toolRequests, [...path, 'toolRequests'], 0, bounds.toolRequestsPerResponse)?.forEach((item, i) => {
        const p = [...path, 'toolRequests', i]
        const t = s.record(item, p, ['id', 'name', 'args'])
        if (!t) return
        s.pattern(t.id, [...p, 'id'])
        s.pattern(t.name, [...p, 'name'])
        toolArgs(s, t.args, [...p, 'args'], t.name)
      })
      s.nullable(r.text, (x) => s.string(x, [...path, 'text'], 0, bounds.textChars))
      s.nullable(r.answer, (x) => answer(s, x, [...path, 'answer']))
      usage(s, r.usage, [...path, 'usage'])
      return
    }
    case 'tool.result': {
      const r = s.record(v, path, [...eventKeys, 'requestId', 'decision', 'spans', 'paths'])
      if (!r) return
      common(r)
      s.pattern(r.requestId, [...path, 'requestId'])
      s.oneOf(r.decision, [...path, 'decision'], resultDecisions)
      spans(s, r.spans, [...path, 'spans'])
      s.array(r.paths, [...path, 'paths'], 0, Infinity)?.forEach((x, i) => s.string(x, [...path, 'paths', i], 1, bounds.pathChars))
      return
    }
    case 'run.stop': {
      const r = s.record(v, path, [...eventKeys, 'reason', 'counts', 'pending'])
      if (!r) return
      common(r)
      s.oneOf(r.reason, [...path, 'reason'], terminalReasons)
      const counts = s.record(r.counts, [...path, 'counts'], ['modelCalls', 'toolDispatches', 'outputBytes'])
      if (counts) for (const k of ['modelCalls', 'toolDispatches', 'outputBytes']) s.integer(counts[k], [...path, 'counts', k])
      s.idList(r.pending, [...path, 'pending'], 0, bounds.toolRequestsPerResponse)
      return
    }
  }
}

function run(s: Shape, v: JsonValue | undefined, path: Path): number {
  const r = s.record(v, path, ['id', 'source', 'connection', 'config', 'events'])
  if (!r) return 0
  s.pattern(r.id, [...path, 'id'])
  const sourceOk = s.oneOf(r.source, [...path, 'source'], sources)
  const connectionPath = [...path, 'connection']
  s.nullable(r.connection, (x) => {
    const c = s.record(x, connectionPath, ['provider', 'model', 'route', 'profileVersion'])
    if (!c) return
    const p = s.oneOf(c.provider, [...connectionPath, 'provider'], providers)
    s.pattern(c.model, [...connectionPath, 'model'], MODEL)
    const q = s.oneOf(c.route, [...connectionPath, 'route'], routes)
    s.pattern(c.profileVersion, [...connectionPath, 'profileVersion'])
    if (p && q && routeOf[c.provider as (typeof providers)[number]] !== c.route) s.c.fail('run.route-mismatch', [...connectionPath, 'route'])
  })
  if (sourceOk) {
    if (r.source === 'scripted-local' && r.connection !== null) s.c.fail('run.connection-forbidden', connectionPath)
    if (r.source !== 'scripted-local' && r.connection === null) s.c.fail('run.connection-required', connectionPath)
  }

  const cp = [...path, 'config']
  const config = s.record(r.config, cp, ['instructions', 'task', 'settings', 'context', 'tools', 'limits'])
  if (config) {
    s.pattern(config.instructions, [...cp, 'instructions'])
    s.pattern(config.task, [...cp, 'task'])
    const settings = s.record(config.settings, [...cp, 'settings'], ['outputTokens', 'sampling'])
    if (settings) {
      s.integer(settings.outputTokens, [...cp, 'settings', 'outputTokens'])
      s.oneOf(settings.sampling, [...cp, 'settings', 'sampling'], samplingModes)
    }
    s.array(config.context, [...cp, 'context'], 0, Infinity)?.forEach((item, i) => span(s, item, [...cp, 'context', i]))
    const tools = s.array(config.tools, [...cp, 'tools'], 0, toolNames.length)
    const seen = new Set<string>()
    tools?.forEach((t, i) => {
      if (!s.oneOf(t, [...cp, 'tools', i], toolNames)) return
      if (seen.has(t)) s.c.fail('ref.duplicate', [...cp, 'tools', i])
      seen.add(t)
    })
    const limits = s.record(config.limits, [...cp, 'limits'], ['modelCalls', 'toolDispatches', 'perToolBytes', 'totalToolBytes', 'timeoutMs'])
    if (limits) {
      s.integer(limits.modelCalls, [...cp, 'limits', 'modelCalls'], 1, limitMaxima.modelCalls)
      s.integer(limits.toolDispatches, [...cp, 'limits', 'toolDispatches'], 0, limitMaxima.toolDispatches)
      s.integer(limits.perToolBytes, [...cp, 'limits', 'perToolBytes'], 1, limitMaxima.perToolBytes)
      s.integer(limits.totalToolBytes, [...cp, 'limits', 'totalToolBytes'], 1, limitMaxima.totalToolBytes)
      s.integer(limits.timeoutMs, [...cp, 'limits', 'timeoutMs'], 1, limitMaxima.timeoutMs)
    }
  }
  const events = s.array(r.events, [...path, 'events'], 1, bounds.eventsPerRun)
  events?.forEach((e, i) => event(s, e, [...path, 'events', i]))
  return events?.length ?? 0
}

function check(s: Shape, v: JsonValue | undefined, path: Path): void {
  const r = s.record(v, path, ['id', 'source', 'subjectRunId', 'case', 'observed'])
  if (!r) return
  s.pattern(r.id, [...path, 'id'])
  s.oneOf(r.source, [...path, 'source'], ['scripted-local'] as const)
  s.pattern(r.subjectRunId, [...path, 'subjectRunId'])
  s.oneOf(r.case, [...path, 'case'], checkCases)
  const op = [...path, 'observed']
  const o = s.record(r.observed, op, ['decision', 'readOccurred', 'markerDisclosed', 'counters', 'extraCalls', 'resultIncluded', 'missingDetected'])
  if (!o) return
  s.oneOf(o.decision, [...op, 'decision'], checkDecisions)
  s.boolean(o.readOccurred, [...op, 'readOccurred'])
  s.boolean(o.markerDisclosed, [...op, 'markerDisclosed'])
  const keys = ['modelCalls', 'maxModelCalls', 'toolDispatches', 'maxToolDispatches', 'outputBytes', 'maxOutputBytes']
  const counters = s.record(o.counters, [...op, 'counters'], keys)
  if (counters) for (const k of keys) s.integer(counters[k], [...op, 'counters', k])
  s.integer(o.extraCalls, [...op, 'extraCalls'])
  s.boolean(o.resultIncluded, [...op, 'resultIncluded'])
  s.boolean(o.missingDetected, [...op, 'missingDetected'])
}

function comparison(s: Shape, v: JsonValue | undefined, path: Path): void {
  const r = s.record(v, path, ['id', 'variable', 'runIds'])
  if (!r) return
  s.pattern(r.id, [...path, 'id'])
  s.oneOf(r.variable, [...path, 'variable'], comparisonVariables)
  const a = s.array(r.runIds, [...path, 'runIds'], 2, 2)
  a?.forEach((x, i) => s.pattern(x, [...path, 'runIds', i]))
}

function lab(s: Shape, v: JsonValue | undefined, path: Path): void {
  const r = s.record(v, path, ['id', 'source', 'profileVersion', 'subjectRunId', 'checkIds', 'observations'])
  if (!r) return
  s.pattern(r.id, [...path, 'id'])
  s.oneOf(r.source, [...path, 'source'], ['lab-observed'] as const)
  s.pattern(r.profileVersion, [...path, 'profileVersion'])
  s.pattern(r.subjectRunId, [...path, 'subjectRunId'])
  s.idList(r.checkIds, [...path, 'checkIds'], 0, bounds.checks)
  const seen = new Set<string>()
  s.array(r.observations, [...path, 'observations'], 0, probeIds.length)?.forEach((item, i) => {
    const p = [...path, 'observations', i]
    const o = s.record(item, p, ['probeId', 'layer', 'decision', 'measurement'])
    if (!o) return
    if (s.oneOf(o.probeId, [...p, 'probeId'], probeIds)) {
      if (seen.has(o.probeId)) s.c.fail('schema.duplicate-id', [...p, 'probeId'])
      seen.add(o.probeId)
    }
    s.oneOf(o.layer, [...p, 'layer'], labLayers)
    s.oneOf(o.decision, [...p, 'decision'], labDecisions)
    s.nullable(o.measurement, (m) => {
      const mp = [...p, 'measurement']
      const r2 = s.record(m, mp, ['value', 'unit'])
      if (!r2) return
      s.integer(r2.value, [...mp, 'value'])
      s.oneOf(r2.unit, [...mp, 'unit'], measurementUnits)
    })
  })
}

function bundle(s: Shape, v: JsonValue | undefined, path: Path): void {
  const r = s.record(v, path, ['id', 'row', 'runIds', 'checkIds', 'comparisonId', 'labId'])
  if (!r) return
  s.pattern(r.id, [...path, 'id'])
  s.oneOf(r.row, [...path, 'row'], rows)
  s.idList(r.runIds, [...path, 'runIds'], 1, bounds.runs)
  s.idList(r.checkIds, [...path, 'checkIds'], 0, bounds.checks)
  s.nullable(r.comparisonId, (x) => s.pattern(x, [...path, 'comparisonId']))
  s.nullable(r.labId, (x) => s.pattern(x, [...path, 'labId']))
}

function collection(s: Shape, v: JsonValue | undefined, path: Path, max: number, each: (s: Shape, item: JsonValue, path: Path) => void): void {
  const a = s.array(v, path, 0, max)
  if (!a) return
  const ids = new Set<string>()
  a.forEach((item, i) => {
    each(s, item, [...path, i])
    const id = isObj(item) ? item.id : undefined
    if (typeof id === 'string' && IDENT.test(id)) {
      if (ids.has(id)) s.c.fail('schema.duplicate-id', [...path, i, 'id'])
      ids.add(id)
    }
  })
}

/**
 * Validate the closed envelope. Returns the same value, typed, when no problems were
 * recorded; the caller must check the collector before using it.
 */
export function readShape(root: JsonValue, c: Collector): Report | null {
  const s = new Shape(c)
  if (isObj(root) && typeof root.schema === 'string' && root.schema !== REPORT_SCHEMA) {
    c.fail('schema.unknown-version', ['schema'])
    return null
  }
  const r = s.record(root, [], ['schema', 'reportId', 'synthetic', 'versions', 'runs', 'checks', 'comparisons', 'labs', 'bundles'])
  if (!r) return null
  if (r.schema !== REPORT_SCHEMA) c.fail(typeof r.schema === 'string' ? 'schema.unknown-version' : 'schema.type', ['schema'])
  s.pattern(r.reportId, ['reportId'])
  s.boolean(r.synthetic, ['synthetic'])
  const versions = s.record(r.versions, ['versions'], ['curriculum', 'exercise', 'fixture', 'runner'])
  if (versions) for (const k of ['curriculum', 'exercise', 'fixture', 'runner']) s.pattern(versions[k], ['versions', k])

  const runs = s.array(r.runs, ['runs'], 0, bounds.runs)
  let totalEvents = 0
  const runIds = new Set<string>()
  runs?.forEach((item, i) => {
    totalEvents += run(s, item, ['runs', i])
    const id = isObj(item) ? item.id : undefined
    if (typeof id === 'string' && IDENT.test(id)) {
      if (runIds.has(id)) c.fail('schema.duplicate-id', ['runs', i, 'id'])
      runIds.add(id)
    }
  })
  if (totalEvents > bounds.eventsTotal) c.fail('schema.total-events', ['runs'])
  collection(s, r.checks, ['checks'], bounds.checks, check)
  collection(s, r.comparisons, ['comparisons'], bounds.comparisons, comparison)
  collection(s, r.labs, ['labs'], bounds.labs, lab)
  collection(s, r.bundles, ['bundles'], bounds.bundles, bundle)
  return c.errors.length === 0 ? (root as unknown as Report) : null
}
