import type { Provider } from './providers.ts'

/**
 * Curated OpenAI and Claude models for Live missions, with OpenRouter prices
 * (USD per million tokens) checked on 2026-10-22. See docs/model-guide.md for
 * the research behind the picks. The server adds the rest of OpenRouter's
 * catalogue at runtime; this list keeps the picker useful when it is offline.
 */
export type ModelTier = 'budget' | 'balanced' | 'premium' | 'frontier'
export type ModelOption = { id: string; label: string; vendor: 'OpenAI' | 'Anthropic'; input: number; output: number; tier: ModelTier; bestFor?: string; recommended?: boolean }

export const recommendedModels: ModelOption[] = [
  { id: 'openai/gpt-6.1-sol', label: 'GPT-6.1 Sol', vendor: 'OpenAI', input: 2, output: 10, tier: 'balanced', bestFor: 'Orchestrator: planning and integration at a low cost per task', recommended: true },
  { id: 'anthropic/claude-sonnet-5.5', label: 'Claude Sonnet 5.5', vendor: 'Anthropic', input: 2, output: 10, tier: 'balanced', bestFor: 'Frontend and backend code drafts; strong orchestrator', recommended: true },
  { id: 'anthropic/claude-haiku-5.5', label: 'Claude Haiku 5.5', vendor: 'Anthropic', input: 0.1, output: 0.5, tier: 'budget', bestFor: 'QA, review and other high-volume subagents', recommended: true },
  { id: 'openai/gpt-6-luna', label: 'GPT-6 Luna', vendor: 'OpenAI', input: 0.1, output: 0.5, tier: 'budget', bestFor: 'Research, summaries and quick drafts', recommended: true },
  { id: 'anthropic/claude-opus-5.5', label: 'Claude Opus 5.5', vendor: 'Anthropic', input: 4, output: 20, tier: 'premium', bestFor: 'Hard multi-step coding and long missions', recommended: true },
  { id: 'openai/gpt-6-astra', label: 'GPT-6 Astra', vendor: 'OpenAI', input: 10, output: 50, tier: 'frontier', bestFor: 'Deep analysis and science; rarely worth it here' },
  { id: 'anthropic/claude-fable-5.1', label: 'Claude Fable 5.1', vendor: 'Anthropic', input: 10, output: 50, tier: 'frontier', bestFor: 'Largest refactors and long agentic work; rarely worth it here' },
]

/** Suggested models for the starter team, by agent ID. */
export const suggestedModels: Record<string, string> = {
  orchestrator: 'openai/gpt-6.1-sol',
  frontend: 'anthropic/claude-sonnet-5.5',
  backend: 'anthropic/claude-sonnet-5.5',
  qa: 'anthropic/claude-haiku-5.5',
}

/** Default model for a key entered in the app when `.env` names none for that provider: the cheapest recommended pick. */
export const starterModel = 'openai/gpt-6-luna'

export const defaultOrchestrator = { name: 'Orchestrator', model: '' }
export type Orchestrator = typeof defaultOrchestrator

/** Model IDs are vendor/model for OpenRouter, or a bare OpenAI model name. */
export const isModelId = (value: string) => value.length <= 100 && /^[a-z0-9][\w.-]*(\/[\w.:-]+)?$/i.test(value)

/** The ID to send to the configured provider: OpenAI's own API takes the bare model name. */
export function providerModelId(id: string, provider: Provider) {
  return provider === 'openai' ? id.replace(/^openai\//, '') : id
}

/** Models a provider can serve: OpenAI's API only serves OpenAI models. */
export function modelsFor(provider: Provider, catalogue: ModelOption[] = recommendedModels) {
  return provider === 'openai' ? catalogue.filter(model => model.vendor === 'OpenAI') : catalogue
}

export const formatPrice = (model: ModelOption) => `$${model.input} / $${model.output} per M tokens`
