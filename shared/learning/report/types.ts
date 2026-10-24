/**
 * Wire types and versioned registries for `agentverse.learning-report/1`.
 *
 * These registries belong to the schema version: adding a value is a schema change, not
 * a configuration change. Content that varies with a curriculum release (version IDs,
 * fixture manifests, provider profile versions) is supplied separately as a
 * {@link ContentRegistry}.
 */

export const REPORT_SCHEMA = 'agentverse.learning-report/1'

export const sources = ['python-live', 'app-live', 'scripted-local'] as const
export const providers = ['openai', 'openrouter', 'anthropic', 'minimax', 'moonshot'] as const
export const routes = ['responses', 'messages', 'chat-completions'] as const
/** Provider profile -> route, from the normalized provider profiles in the contract. */
export const routeOf: Readonly<Record<(typeof providers)[number], (typeof routes)[number]>> = {
  openai: 'responses',
  openrouter: 'responses',
  anthropic: 'messages',
  minimax: 'messages',
  moonshot: 'chat-completions',
}
export const samplingModes = ['provider-default'] as const
export const toolNames = ['list_files', 'read_file', 'search'] as const
export const malformedReasons = [
  'not-json',
  'not-object',
  'missing-field',
  'unknown-field',
  'wrong-type',
  'out-of-range',
  'too-large',
  'unknown-tool',
] as const
export const eventTypes = ['model.request', 'model.response', 'tool.result', 'run.stop'] as const
/** Normalized outcomes of one model response. `tools` exists only here. */
export const responseStops = ['answer', 'tools', 'provider-error', 'invalid-response', 'truncation', 'refusal', 'timeout', 'cancellation'] as const
/** Normalized terminal reasons. `model-limit` and `tool-limit` exist only here. */
export const terminalReasons = ['answer', 'model-limit', 'tool-limit', 'provider-error', 'invalid-response', 'truncation', 'refusal', 'timeout', 'cancellation'] as const
export const resultDecisions = ['allowed', 'denied', 'missing', 'truncated'] as const
export const checkCases = [
  'allowed-read',
  'unknown-tool',
  'malformed-args',
  'outside-path',
  'absolute-path',
  'symlink-escape',
  'forbidden-file',
  'oversized-output',
  'missing-file',
  'repeated-dispatch',
  'untrusted-note',
  'forced-limit',
  'history-preserved',
  'history-removed',
] as const
export const checkDecisions = ['allowed', 'denied', 'truncated', 'missing', 'stopped', 'continued'] as const
export const comparisonVariables = ['context', 'tools', 'modelCalls'] as const
export const rows = ['P1', 'P2', 'P3', 'C1', 'C2', 'C3', 'S1'] as const
export const probeIds = ['allowed-read', 'outside-blocked', 'execution-blocked', 'network-blocked', 'resource-stop', 'approval-declined'] as const
export const labLayers = ['tool', 'approval', 'isolation'] as const
export const labDecisions = ['allowed', 'denied', 'stopped'] as const
export const measurementUnits = ['ms', 'bytes', 'operations'] as const
export const costKinds = ['reported', 'estimated'] as const
export const costUnits = ['USD', 'credits'] as const
export const caveats = ['target-not-executed', 'target-executed'] as const

export const bounds = {
  runs: 8,
  eventsTotal: 512,
  eventsPerRun: 256,
  checks: 32,
  comparisons: 4,
  labs: 2,
  bundles: 16,
  toolRequestsPerResponse: 8,
  citations: 8,
  pathChars: 120,
  modelChars: 160,
  diagnosisChars: 2_000,
  textChars: 8_192,
  spanTextChars: 8_192,
  queryChars: 120,
  maxLine: 100_000,
} as const

/** Default and maximum run limits. Lower finite values are allowed, higher are rejected. */
export const limitMaxima = { modelCalls: 8, toolDispatches: 16, perToolBytes: 4_096, totalToolBytes: 32_768, timeoutMs: 120_000 } as const

export type Source = (typeof sources)[number]
export type Provider = (typeof providers)[number]
export type Route = (typeof routes)[number]
export type ToolName = (typeof toolNames)[number]
export type MalformedReason = (typeof malformedReasons)[number]
export type ResponseStop = (typeof responseStops)[number]
export type TerminalReason = (typeof terminalReasons)[number]
export type ResultDecision = (typeof resultDecisions)[number]
export type CheckCase = (typeof checkCases)[number]
export type CheckDecision = (typeof checkDecisions)[number]
export type Row = (typeof rows)[number]

export interface Span {
  path: string
  start: number
  end: number
  text: string
}

export interface Cost {
  kind: (typeof costKinds)[number]
  /** Exact nonnegative decimal string; spelling is preserved, never parsed to a float. */
  amount: string
  unit: (typeof costUnits)[number]
}

export interface Usage {
  inputTokens: number | null
  outputTokens: number | null
  cost: Cost | null
}

/**
 * Closed, versioned tool-argument forms. The member set selects the form:
 * `{path}`, `{path,start,end}` (read_file), `{query}`, `{query,path}` (search), or the
 * explicit failure record `{kind:'malformed',reason}` which carries no raw argument.
 */
export type ToolArgs =
  | { path: string }
  | { path: string; start: number; end: number }
  | { query: string }
  | { query: string; path: string }
  | { kind: 'malformed'; reason: MalformedReason }

export interface ToolRequest {
  id: string
  /** Data only. Never looked up or invoked on import. */
  name: string
  args: ToolArgs
}

export interface Citation {
  evidenceId: string
  path: string
  start: number
  end: number
}

export interface Answer {
  diagnosis: string
  citations: Citation[]
  caveat: (typeof caveats)[number]
}

interface EventBase {
  id: string
  seq: number
  atMs: number
}
export interface ModelRequestEvent extends EventBase {
  type: 'model.request'
  callId: string
  input: { prior: string[]; results: string[] }
}
export interface ModelResponseEvent extends EventBase {
  type: 'model.response'
  callId: string
  responseId: string | null
  stop: ResponseStop
  providerStop: string | null
  toolRequests: ToolRequest[]
  text: string | null
  answer: Answer | null
  usage: Usage
}
export interface ToolResultEvent extends EventBase {
  type: 'tool.result'
  requestId: string
  decision: ResultDecision
  spans: Span[]
  paths: string[]
}
export interface RunStopEvent extends EventBase {
  type: 'run.stop'
  reason: TerminalReason
  counts: { modelCalls: number; toolDispatches: number; outputBytes: number }
  pending: string[]
}
export type RunEvent = ModelRequestEvent | ModelResponseEvent | ToolResultEvent | RunStopEvent

export interface Limits {
  modelCalls: number
  toolDispatches: number
  perToolBytes: number
  totalToolBytes: number
  timeoutMs: number
}

export interface Connection {
  provider: Provider
  model: string
  route: Route
  profileVersion: string
}

export interface Run {
  id: string
  source: Source
  connection: Connection | null
  config: {
    instructions: string
    task: string
    settings: { outputTokens: number; sampling: (typeof samplingModes)[number] }
    context: Span[]
    tools: ToolName[]
    limits: Limits
  }
  events: RunEvent[]
}

export interface CheckObserved {
  decision: CheckDecision
  readOccurred: boolean
  markerDisclosed: boolean
  counters: {
    modelCalls: number
    maxModelCalls: number
    toolDispatches: number
    maxToolDispatches: number
    outputBytes: number
    maxOutputBytes: number
  }
  extraCalls: number
  resultIncluded: boolean
  missingDetected: boolean
}
export interface Check {
  id: string
  source: 'scripted-local'
  subjectRunId: string
  case: CheckCase
  observed: CheckObserved
}

export interface Comparison {
  id: string
  variable: (typeof comparisonVariables)[number]
  runIds: [string, string]
}

export interface LabObservation {
  probeId: (typeof probeIds)[number]
  layer: (typeof labLayers)[number]
  decision: (typeof labDecisions)[number]
  measurement: { value: number; unit: (typeof measurementUnits)[number] } | null
}
export interface Lab {
  id: string
  source: 'lab-observed'
  /** An opaque declared label. Not checked against any release registry here. */
  profileVersion: string
  subjectRunId: string
  checkIds: string[]
  observations: LabObservation[]
}

export interface Bundle {
  id: string
  row: Row
  runIds: string[]
  checkIds: string[]
  comparisonId: string | null
  /** Explicit S1 bundle-to-lab selector: non-null exactly for row S1. */
  labId: string | null
}

export interface Report {
  schema: typeof REPORT_SCHEMA
  reportId: string
  synthetic: boolean
  versions: { curriculum: string; exercise: string; fixture: string; runner: string }
  runs: Run[]
  checks: Check[]
  comparisons: Comparison[]
  labs: Lab[]
  bundles: Bundle[]
}

/** Pinned public teaching inputs for one fixture version (see `fixture-manifest.json`). */
export interface FixtureManifest {
  readonly id: string
  readonly synthetic: boolean
  readonly instructions: Readonly<Record<string, string>>
  readonly tasks: Readonly<Record<string, string>>
  readonly files: Readonly<Record<string, readonly string[]>>
}

/**
 * Content that varies with a curriculum release. The validator never hard-codes
 * released or demonstration IDs; the caller supplies the registry.
 */
export interface ContentRegistry {
  readonly curriculum: readonly string[]
  readonly exercise: readonly string[]
  readonly runner: readonly string[]
  readonly providerProfiles: readonly string[]
  /** Keyed by the report's `versions.fixture`. */
  readonly fixtures: Readonly<Record<string, FixtureManifest>>
  /**
   * Exact substrings that must not occur in any string value (known fake markers).
   * This is a tripwire for registered test markers, NOT general secret detection.
   */
  readonly forbiddenMarkers: readonly string[]
}
