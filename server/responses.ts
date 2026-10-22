import { providerInfo, type Provider } from '../shared/providers.ts'
import { defaultMaxOutputTokens, maxOutputTokensCeiling } from './config.ts'
import { providerModelId } from '../shared/models.ts'

/** A function the model may call; `parameters` is a JSON schema. */
export type ToolSpec = { name: string; description: string; parameters: Record<string, unknown> }
export type ToolCall = { callId: string; name: string; arguments: string }
/** A Responses input item, such as a `function_call` and its `function_call_output`. */
export type InputItem = Record<string, unknown>
/** `model` overrides the configured default for this one request. */
export type GenerateInput = { instructions: string; input: string | InputItem[]; schema?: Record<string, unknown>; signal: AbortSignal; model?: string; tools?: ToolSpec[]; toolChoice?: 'auto' | 'none' }
/** Tokens billed for a call (retries included), and the provider's own cost in USD when it reports one. */
export type Tokens = { inputTokens: number; outputTokens: number; cost?: number }
/** `calls` lists requested tool calls; `text` may then be empty. `items` replays the calls in the next request's input. */
export type Generated = { text: string; responseId: string; usage?: Tokens; calls?: ToolCall[]; items?: InputItem[] }
export type Generator = (input: GenerateInput) => Promise<Generated>

const endpoints: Record<Provider, string> = {
  openai: 'https://api.openai.com/v1/responses',
  openrouter: 'https://openrouter.ai/api/v1/responses',
}

/** `keyHint` tells the user where the key came from when the provider rejects it. */
export function createResponses({ apiKey, model, provider = 'openai', request = fetch, maxOutputTokens = defaultMaxOutputTokens, keyHint }: { apiKey: string; model: string; provider?: Provider; request?: typeof fetch; maxOutputTokens?: number; keyHint?: string }): Generator {
  const info = providerInfo[provider]
  type Output = { type: string; content?: { type: string; text?: string }[]; call_id?: string; name?: string; arguments?: string }
  type Result = { id?: string; status?: string; incomplete_details?: { reason?: string }; output?: Output[]; usage?: { input_tokens?: number; output_tokens?: number; cost?: number } }
  const send = async ({ instructions, input, schema, signal, model: chosen, tools, toolChoice }: GenerateInput, limit: number): Promise<Result> => {
    const selected = providerModelId(chosen || model, provider)
    const response = await request(endpoints[provider], {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      redirect: 'error',
      signal: AbortSignal.any([signal, AbortSignal.timeout(120_000)]),
      body: JSON.stringify({ model: selected, instructions, input, store: false, max_output_tokens: limit,
        ...(schema ? { text: { format: { type: 'json_schema', name: 'mission_plan', strict: true, schema } } } : {}),
        ...(tools?.length ? { tools: tools.map(({ name, description, parameters }) => ({ type: 'function', name, description, parameters, strict: false })), tool_choice: toolChoice ?? 'auto' } : {}),
      }),
    })
    if (!response.ok) {
      await response.body?.cancel()
      if (response.status === 401) throw new Error(`${info.label} rejected the API key. ${keyHint ?? `Check ${info.keyVariable}.`}`)
      if (response.status === 402) throw new Error(`${info.label} account has insufficient credits. Check your API balance before retrying.`)
      if (response.status === 429) throw new Error(`${info.label} rate limit or quota reached. Check your API account before retrying.`)
      throw new Error(`${info.label} request failed for ${selected} (HTTP ${response.status}). Check the model, its Structured Outputs support and your API account.`)
    }
    return await response.json() as Result
  }
  const count = (n?: number) => Number.isFinite(n) && n! > 0 ? n! : 0
  const add = (total: Tokens, { usage }: Result): Tokens => ({ inputTokens: total.inputTokens + count(usage?.input_tokens), outputTokens: total.outputTokens + count(usage?.output_tokens), ...(typeof usage?.cost === 'number' || total.cost !== undefined ? { cost: (total.cost ?? 0) + count(usage?.cost) } : {}) })
  return async (request) => {
    let limit = maxOutputTokens
    let result = await send(request, limit)
    let usage = add({ inputTokens: 0, outputTokens: 0 }, result)
    // Reasoning can use up the budget before the answer is written: retry once with double the room.
    if (result.status === 'incomplete' && result.incomplete_details?.reason === 'max_output_tokens' && limit < maxOutputTokensCeiling) {
      limit = Math.min(limit * 2, maxOutputTokensCeiling)
      result = await send(request, limit)
      usage = add(usage, result)
    }
    if (result.status === 'incomplete' && result.incomplete_details?.reason === 'max_output_tokens') throw new Error(`${info.label} ran out of output tokens (limit ${limit}). Raise AGENTVERSE_MAX_OUTPUT_TOKENS in .env, or choose a model that reasons less, then restart npm run dev.`)
    if (result.status !== 'completed') throw new Error(`${info.label} did not complete its response${result.incomplete_details?.reason ? ` (${result.incomplete_details.reason})` : ''}. Try again or adjust the mission.`)
    const content = (result.output || []).filter(item => item.type === 'message').flatMap(item => item.content || [])
    if (content.some(item => item.type === 'refusal')) throw new Error(`${info.label} declined this mission. Revise the mission and try again.`)
    const text = content.filter(item => item.type === 'output_text').map(item => item.text || '').join('\n').trim()
    const calls = (result.output || []).filter(item => item.type === 'function_call' && item.call_id && item.name).map(item => ({ callId: item.call_id!, name: item.name!, arguments: item.arguments || '{}' }))
    if ((!text && !calls.length) || !result.id) throw new Error(`${info.label} returned no usable response.`)
    const items = calls.map(call => ({ type: 'function_call', call_id: call.callId, name: call.name, arguments: call.arguments }))
    return { text, responseId: result.id, usage, ...(calls.length ? { calls, items } : {}) }
  }
}
