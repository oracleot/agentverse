export type Status = 'idle' | 'assigned' | 'working' | 'complete' | 'error' | 'cancelled'
export type Agent = { id: string; name: string; role: string; instructions: string; tools: string[]; color: string; emoji: string }
export const eventKinds = ['request', 'plan', 'delegate', 'working', 'tool', 'result', 'complete', 'error', 'cancelled'] as const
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
}
export type RunInput = { task: string; agents: Agent[] }
export type RunState = 'running' | 'complete' | 'error' | 'cancelled'
export const terminalKinds = new Set<string>(['complete', 'error', 'cancelled'])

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
    return Object.fromEntries([...Object.keys(limits), 'tools'].map(field => [field, agent[field]])) as Agent
  })
  return { task: input.task.trim(), agents }
}

export function parseLiveEvent(value: unknown): LiveEvent {
  if (!value || typeof value !== 'object') throw new Error('Invalid runtime event.')
  const event = value as Record<string, unknown>
  if (event.source !== 'live' || typeof event.runId !== 'string' || typeof event.id !== 'string' || typeof event.title !== 'string' || typeof event.detail !== 'string'
    || !eventKinds.includes(event.kind as RunEvent['kind']) || !Number.isInteger(event.sequence) || Number(event.sequence) < 1
    || typeof event.seconds !== 'number' || !Number.isFinite(event.seconds) || event.seconds < 0
    || typeof event.timestamp !== 'string' || !Number.isFinite(Date.parse(event.timestamp))
    || (event.from !== undefined && typeof event.from !== 'string') || (event.to !== undefined && typeof event.to !== 'string')) throw new Error('Invalid runtime event.')
  return event as LiveEvent
}
