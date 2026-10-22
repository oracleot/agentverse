import { defaultOrchestrator, isModelId, type Orchestrator } from './models.ts'
import type { WorkspaceFile } from './workspace.ts'
export type Status = 'idle' | 'assigned' | 'working' | 'complete' | 'error' | 'cancelled'
/** `model` is empty or absent to use the server's default model. */
export type Agent = { id: string; name: string; role: string; instructions: string; tools: string[]; color: string; emoji: string; model?: string }
export const eventKinds = ['request', 'plan', 'delegate', 'working', 'tool', 'approval', 'result', 'complete', 'error', 'cancelled'] as const
/** Tokens a model call used, and its cost in USD: the provider's figure when it reports one, otherwise estimated from catalogue prices. */
export type Usage = { inputTokens: number; outputTokens: number; cost: number }
export type RunEvent = {
  id: string
  kind: typeof eventKinds[number]
  title: string
  detail: string
  from?: string
  to?: string
  seconds: number
}
export type LiveEvent = RunEvent & {
  source: 'live'
  runId: string
  sequence: number
  timestamp: string
  responseId?: string
  /** Model calls that finished with this event. */
  usage?: Usage
  /** Links an `approval` request to the `tool` event that resolves it. */
  callId?: string
  /** The files an approval would write, with their complete content. */
  files?: WorkspaceFile[]
}
/** `budget` caps a mission's estimated spend in USD; absent means no cap. */
export type RunInput = { task: string; agents: Agent[]; orchestrator: Orchestrator; budget?: number }
export const maxBudget = 100
export type RunState = 'running' | 'complete' | 'error' | 'cancelled'
export const terminalKinds = new Set<string>(['complete', 'error', 'cancelled'])

function parseModel(value: unknown, owner: string) {
  if (value === undefined || value === '') return ''
  if (typeof value !== 'string' || !isModelId(value)) throw new Error(`Invalid ${owner} model.`)
  return value
}

export function parseRunInput(value: unknown): RunInput {
  if (!value || typeof value !== 'object') throw new Error('Expected a mission and team.')
  const input = value as Record<string, unknown>
  if (typeof input.task !== 'string' || !input.task.trim() || input.task.length > 8000) throw new Error('Mission must contain 1–8,000 characters.')
  if (!Array.isArray(input.agents) || input.agents.length < 1 || input.agents.length > 6) throw new Error('A team needs 1–6 specialists.')
  const ids = new Set<string>(['orchestrator', '__proto__', 'constructor', 'prototype'])
  const agents = input.agents.map((value: unknown) => {
    if (!value || typeof value !== 'object') throw new Error('Invalid specialist definition.')
    const agent = value as Record<string, unknown>
    const limits = { id: 64, name: 32, role: 200, instructions: 4000, color: 7, emoji: 16 }
    for (const [field, limit] of Object.entries(limits)) {
      if (typeof agent[field] !== 'string' || !(agent[field] as string).trim() || (agent[field] as string).length > limit) throw new Error(`Invalid specialist ${field}.`)
    }
    if (!/^[a-zA-Z0-9_-]+$/.test(agent.id as string) || ids.has(agent.id as string)) throw new Error('Specialist IDs must be unique and cannot be orchestrator.')
    if (!/^#[\da-fA-F]{6}$/.test(agent.color as string)) throw new Error('Invalid specialist color.')
    if (!Array.isArray(agent.tools) || agent.tools.length > 20 || !agent.tools.every(tool => typeof tool === 'string' && tool.length <= 80)) throw new Error('Invalid tool list.')
    ids.add(agent.id as string)
    const model = parseModel(agent.model, 'specialist')
    return { ...Object.fromEntries([...Object.keys(limits), 'tools'].map(field => [field, agent[field]])), ...(model ? { model } : {}) } as Agent
  })
  const lead = (input.orchestrator ?? {}) as Record<string, unknown>
  if (typeof lead !== 'object' || (lead.name !== undefined && (typeof lead.name !== 'string' || !lead.name.trim() || lead.name.length > 32))) throw new Error('Orchestrator name must contain 1–32 characters.')
  const orchestrator = { name: typeof lead.name === 'string' ? lead.name.trim() : defaultOrchestrator.name, model: parseModel(lead.model, 'orchestrator') }
  if (input.budget !== undefined && input.budget !== null && (typeof input.budget !== 'number' || !Number.isFinite(input.budget) || input.budget < 0.01 || input.budget > maxBudget)) throw new Error(`Budget must be from $0.01 to $${maxBudget}.`)
  return { task: input.task.trim(), agents, orchestrator, ...(typeof input.budget === 'number' ? { budget: input.budget } : {}) }
}

export function parseLiveEvent(value: unknown): LiveEvent {
  if (!value || typeof value !== 'object') throw new Error('Invalid runtime event.')
  const event = value as Record<string, unknown>
  if (event.source !== 'live' || typeof event.runId !== 'string' || typeof event.id !== 'string' || typeof event.title !== 'string' || typeof event.detail !== 'string'
    || !eventKinds.includes(event.kind as RunEvent['kind']) || !Number.isInteger(event.sequence) || Number(event.sequence) < 1
    || typeof event.seconds !== 'number' || !Number.isFinite(event.seconds) || event.seconds < 0
    || typeof event.timestamp !== 'string' || !Number.isFinite(Date.parse(event.timestamp))
    || (event.from !== undefined && typeof event.from !== 'string') || (event.to !== undefined && typeof event.to !== 'string')
    || (event.callId !== undefined && typeof event.callId !== 'string') || (event.files !== undefined && (!Array.isArray(event.files) || !event.files.every(file => file && typeof file.path === 'string' && typeof file.content === 'string'))) || (event.usage !== undefined && !isUsage(event.usage))) throw new Error('Invalid runtime event.')
  return event as LiveEvent
}

const isUsage = (value: unknown) => !!value && typeof value === 'object' && (['inputTokens', 'outputTokens', 'cost'] as const).every(field => { const n = (value as Record<string, unknown>)[field]; return typeof n === 'number' && Number.isFinite(n) && n >= 0 })

/**
 * Text a model is writing right now, streamed beside the trace and never stored in it.
 * `append` adds `text` to the agent's draft; otherwise `text` replaces it. `done` ends the draft:
 * the finished text arrives as a trace event.
 */
export type LiveDraft = { agentId: string; text: string; append: boolean; done?: boolean }

export function parseLiveDraft(value: unknown): LiveDraft {
  const draft = value as Record<string, unknown> | null
  if (!draft || typeof draft !== 'object' || typeof draft.agentId !== 'string' || typeof draft.text !== 'string' || typeof draft.append !== 'boolean' || (draft.done !== undefined && typeof draft.done !== 'boolean')) throw new Error('Invalid runtime draft.')
  return draft as LiveDraft
}
