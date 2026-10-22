import { modelsFor, recommendedModels, type ModelOption, type ModelTier } from '../shared/models.ts'
import type { Provider } from '../shared/providers.ts'

const openRouterModels = 'https://openrouter.ai/api/v1/models'
type Listing = { id: string; name?: string; created?: number; pricing?: { prompt?: string; completion?: string }; supported_parameters?: string[]; architecture?: { output_modalities?: string[] } }

const tierFor = (output: number): ModelTier => output <= 1.5 ? 'budget' : output <= 12 ? 'balanced' : output <= 25 ? 'premium' : 'frontier'
const perMillion = (value?: string) => Math.round(Number(value || 0) * 1e6 * 1000) / 1000

/**
 * The models a mission may use. For OpenRouter this is the curated list plus every
 * current OpenAI and Claude text model that supports Structured Outputs (the
 * orchestrator's plan needs them), refreshed hourly from OpenRouter's public list.
 * OpenAI's own API offers the curated OpenAI models. Falls back to the curated list
 * when OpenRouter cannot be reached.
 */
export function createCatalogue({ provider, request = fetch, ttl = 3_600_000 }: { provider: Provider; request?: typeof fetch; ttl?: number }) {
  let cached: { at: number; models: ModelOption[] } | undefined
  const load = async (): Promise<ModelOption[]> => {
    if (provider !== 'openrouter') return modelsFor(provider)
    const response = await request(openRouterModels, { headers: { Accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(10_000) })
    if (!response.ok) throw new Error(`OpenRouter model list failed (HTTP ${response.status}).`)
    const { data } = await response.json() as { data?: Listing[] }
    const live = (data || []).filter(model => /^(openai|anthropic)\/[\w.-]+$/.test(model.id)
      && model.supported_parameters?.includes('structured_outputs')
      && (model.architecture?.output_modalities ?? ['text']).every(kind => kind === 'text'))
    const byId = new Map(live.map(model => [model.id, model]))
    const priced = (option: ModelOption) => {
      const listing = byId.get(option.id)
      return listing ? { ...option, input: perMillion(listing.pricing?.prompt), output: perMillion(listing.pricing?.completion) } : option
    }
    const curated = new Set(recommendedModels.map(model => model.id))
    const rest = live.filter(model => !curated.has(model.id)).sort((a, b) => (b.created || 0) - (a.created || 0)).map((model): ModelOption => {
      const output = perMillion(model.pricing?.completion)
      return { id: model.id, label: model.name?.replace(/^(OpenAI|Anthropic):\s*/, '') || model.id, vendor: model.id.startsWith('openai/') ? 'OpenAI' : 'Anthropic', input: perMillion(model.pricing?.prompt), output, tier: tierFor(output) }
    })
    return [...recommendedModels.map(priced), ...rest]
  }
  return {
    async list(): Promise<ModelOption[]> {
      if (cached && Date.now() - cached.at < ttl) return cached.models
      try {
        cached = { at: Date.now(), models: await load() }
      } catch {
        // Keep serving the last good list, or the curated one, and try again next time.
        return cached?.models ?? modelsFor(provider)
      }
      return cached.models
    },
  }
}
export type Catalogue = ReturnType<typeof createCatalogue>
