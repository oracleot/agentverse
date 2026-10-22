import { providerInfo, type Provider } from '../shared/providers.ts'

export function readProviderConfig(environment: Record<string, string | undefined>) {
  const selected = environment.AGENTVERSE_PROVIDER?.trim() || 'openai'
  if (selected !== 'openai' && selected !== 'openrouter') throw new Error('AGENTVERSE_PROVIDER must be openai or openrouter.')
  const provider: Provider = selected
  const info = providerInfo[provider]
  const apiKey = environment[info.keyVariable]?.trim() || ''
  const model = environment[info.modelVariable]?.trim() || ''
  const maxOutputTokens = readMaxOutputTokens(environment.AGENTVERSE_MAX_OUTPUT_TOKENS)
  return { provider, apiKey, model, maxOutputTokens, configured: Boolean(apiKey && model) }
}

/** Output-token budget per model response. Reasoning models count their thinking against it. */
export const defaultMaxOutputTokens = 16_000
export const maxOutputTokensCeiling = 128_000
export function readMaxOutputTokens(value: string | undefined) {
  if (!value?.trim()) return defaultMaxOutputTokens
  const tokens = Number(value.trim())
  if (!Number.isInteger(tokens) || tokens < 1024 || tokens > maxOutputTokensCeiling) throw new Error(`AGENTVERSE_MAX_OUTPUT_TOKENS must be a whole number from 1024 to ${maxOutputTokensCeiling}.`)
  return tokens
}
