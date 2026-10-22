import type { LiveEvent, RunEvent, Usage } from '../shared/trace.ts'

const empty = (): Usage => ({ inputTokens: 0, outputTokens: 0, cost: 0 })

/** Who made the model call an event reports: the specialist for its tool calls and result, otherwise the orchestrator. */
export const usageOwner = (event: RunEvent) => event.kind === 'tool' ? event.to || 'orchestrator' : event.kind === 'result' ? event.from || 'orchestrator' : 'orchestrator'

/** Tokens and estimated cost for the whole mission and per agent, up to and including `until` (default: all events). */
export function missionUsage(events: LiveEvent[], until = events.length - 1) {
  const total = empty()
  const byAgent: Record<string, Usage> = {}
  for (const event of events.slice(0, until + 1)) {
    if (!event.usage) continue
    const owner = (byAgent[usageOwner(event)] ??= empty())
    for (const sum of [total, owner]) {
      sum.inputTokens += event.usage.inputTokens
      sum.outputTokens += event.usage.outputTokens
      sum.cost += event.usage.cost
    }
  }
  return { total, byAgent }
}

/** Approval requests that no tool event has answered yet. */
export function pendingApprovals(events: LiveEvent[]) {
  const answered = new Set(events.filter(event => event.kind === 'tool' && event.callId).map(event => event.callId))
  const finished = events.some(event => event.kind === 'complete' || event.kind === 'error' || event.kind === 'cancelled')
  return finished ? [] : events.filter(event => event.kind === 'approval' && event.callId && !answered.has(event.callId))
}

export const formatCost = (usd: number) => usd > 0 && usd < 0.01 ? `$${usd.toFixed(4)}` : `$${usd.toFixed(2)}`
export const formatTokens = (count: number) => count >= 1e6 ? `${(count / 1e6).toFixed(1)}M` : count >= 1e3 ? `${(count / 1e3).toFixed(1)}k` : String(count)

/** Files the user approved writing during the mission, latest content per path. Writes the user declined, or that failed, are left out. */
export function changedFiles(events: LiveEvent[]) {
  const files = new Map<string, string>()
  for (const event of events) {
    if (event.kind !== 'tool' || !event.callId || !/^(Wrote|Created) /.test(event.detail)) continue
    const request = events.find(item => item.kind === 'approval' && item.callId === event.callId)
    for (const file of request?.files ?? []) files.set(file.path, file.content)
  }
  return [...files].map(([path, content]) => ({ path, content })).sort((a, b) => a.path.localeCompare(b.path))
}
