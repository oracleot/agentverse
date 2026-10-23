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

/**
 * Origins a hosted runtime accepts: this deployment's own URLs, which Vercel provides (the deployment,
 * its branch alias and the production domain), plus any in AGENTVERSE_ALLOWED_ORIGINS (comma-separated,
 * for custom domains). Each preview therefore accepts only itself.
 */
export function hostedOrigins(environment: Record<string, string | undefined>) {
  const vercel = [environment.VERCEL_URL, environment.VERCEL_BRANCH_URL, environment.VERCEL_PROJECT_PRODUCTION_URL].filter(Boolean).map(host => `https://${host}`)
  const extra = (environment.AGENTVERSE_ALLOWED_ORIGINS || '').split(',').map(origin => origin.trim()).filter(Boolean)
  const origins = new Set<string>()
  for (const origin of [...vercel, ...extra]) {
    let url: URL
    try { url = new URL(origin) } catch { throw new Error(`AGENTVERSE_ALLOWED_ORIGINS has an invalid origin: ${origin}`) }
    if (url.protocol !== 'https:' || url.origin !== origin.replace(/\/$/, '')) throw new Error(`AGENTVERSE_ALLOWED_ORIGINS must list https origins only, such as https://agentverse.example.com: ${origin}`)
    origins.add(url.origin)
  }
  return origins
}

/** The secret that seals API keys saved with sessions. Hosted runtimes must set it, so keys survive across instances. */
export function readSecret(environment: Record<string, string | undefined>, hosted: boolean) {
  const secret = environment.AGENTVERSE_SECRET?.trim()
  if (secret && secret.length < 32) throw new Error('AGENTVERSE_SECRET must be at least 32 characters.')
  if (!secret && hosted) throw new Error('Set AGENTVERSE_SECRET (at least 32 random characters) in the Vercel project.')
  return secret || undefined
}
