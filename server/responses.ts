import { providerInfo, type Provider } from '../shared/providers.ts'
import { defaultMaxOutputTokens, maxOutputTokensCeiling } from './config.ts'
import { providerModelId } from '../shared/models.ts'

/** `model` overrides the configured default for this one request. */
type GenerateInput = { instructions: string; input: string; schema?: Record<string, unknown>; signal: AbortSignal; model?: string }
export type Generated = { text: string; responseId: string }
export type Generator = (input: GenerateInput) => Promise<Generated>

const endpoints: Record<Provider, string> = {
  openai: 'https://api.openai.com/v1/responses',
  openrouter: 'https://openrouter.ai/api/v1/responses',
}

export function createResponses({ apiKey, model, provider = 'openai', request = fetch, maxOutputTokens = defaultMaxOutputTokens }: { apiKey: string; model: string; provider?: Provider; request?: typeof fetch; maxOutputTokens?: number }): Generator {
  const info = providerInfo[provider]
  type Result = { id?: string; status?: string; incomplete_details?: { reason?: string }; output?: { type: string; content?: { type: string; text?: string }[] }[] }
  const send = async ({ instructions, input, schema, signal, model: chosen }: GenerateInput, limit: number): Promise<Result> => {
    const selected = providerModelId(chosen || model, provider)
    const response = await request(endpoints[provider], {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      redirect: 'error',
      signal: AbortSignal.any([signal, AbortSignal.timeout(120_000)]),
      body: JSON.stringify({ model: selected, instructions, input, store: false, max_output_tokens: limit,
        ...(schema ? { text: { format: { type: 'json_schema', name: 'mission_plan', strict: true, schema } } } : {}),
      }),
    })
    if (!response.ok) {
      await response.body?.cancel()
      if (response.status === 401) throw new Error(`${info.label} rejected the server API key. Check ${info.keyVariable}.`)
      if (response.status === 402) throw new Error(`${info.label} account has insufficient credits. Check your API balance before retrying.`)
      if (response.status === 429) throw new Error(`${info.label} rate limit or quota reached. Check your API account before retrying.`)
      throw new Error(`${info.label} request failed for ${selected} (HTTP ${response.status}). Check the model, its Structured Outputs support and your API account.`)
    }
    return await response.json() as Result
  }
  return async (request) => {
    let limit = maxOutputTokens
    let result = await send(request, limit)
    // Reasoning can use up the budget before the answer is written: retry once with double the room.
    if (result.status === 'incomplete' && result.incomplete_details?.reason === 'max_output_tokens' && limit < maxOutputTokensCeiling) {
      limit = Math.min(limit * 2, maxOutputTokensCeiling)
      result = await send(request, limit)
    }
    if (result.status === 'incomplete' && result.incomplete_details?.reason === 'max_output_tokens') throw new Error(`${info.label} ran out of output tokens (limit ${limit}). Raise AGENTVERSE_MAX_OUTPUT_TOKENS in .env, or choose a model that reasons less, then restart npm run dev.`)
    if (result.status !== 'completed') throw new Error(`${info.label} did not complete its response${result.incomplete_details?.reason ? ` (${result.incomplete_details.reason})` : ''}. Try again or adjust the mission.`)
    const content = (result.output || []).filter(item => item.type === 'message').flatMap(item => item.content || [])
    if (content.some(item => item.type === 'refusal')) throw new Error(`${info.label} declined this mission. Revise the mission and try again.`)
    const text = content.filter(item => item.type === 'output_text').map(item => item.text || '').join('\n').trim()
    if (!text || !result.id) throw new Error(`${info.label} returned no usable response.`)
    return { text, responseId: result.id }
  }
}
