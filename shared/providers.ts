export type Provider = 'openai' | 'openrouter'

export const providerInfo = {
  openai: { label: 'OpenAI', keyVariable: 'OPENAI_API_KEY', modelVariable: 'OPENAI_MODEL' },
  openrouter: { label: 'OpenRouter', keyVariable: 'OPENROUTER_API_KEY', modelVariable: 'OPENROUTER_MODEL' },
} satisfies Record<Provider, { label: string; keyVariable: string; modelVariable: string }>
