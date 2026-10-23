import { providerInfo, type Provider } from '../shared/providers.ts'
import { defaultMaxOutputTokens, maxOutputTokensCeiling } from './config.ts'
import { providerModelId } from '../shared/models.ts'

/** A function the model may call; `parameters` is a JSON schema. */
export type ToolSpec = { name: string; description: string; parameters: Record<string, unknown> }
export type ToolCall = { callId: string; name: string; arguments: string }
/** A Responses input item, such as a `function_call` and its `function_call_output`. */
export type InputItem = Record<string, unknown>
/**
 * `model` overrides the configured default for this one request. With `onText`, the response
 * streams and each piece of text is passed on as it arrives; `restart` means earlier text was
 * discarded, as when a response is retried.
 */
export type GenerateInput = { instructions: string; input: string | InputItem[]; schema?: Record<string, unknown>; signal: AbortSignal; model?: string; tools?: ToolSpec[]; toolChoice?: 'auto' | 'none'; onText?: (text: string, restart?: boolean) => void
  /** The agent whose draft this call writes, if any. Generators may ignore it; the hosted workflow streams drafts by it. */
  writer?: string }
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
  const send = async ({ instructions, input, schema, signal, model: chosen, tools, toolChoice, onText }: GenerateInput, limit: number): Promise<Result> => {
    const selected = providerModelId(chosen || model, provider)
    const response = await request(endpoints[provider], {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      redirect: 'error',
      signal: AbortSignal.any([signal, AbortSignal.timeout(120_000)]),
      body: JSON.stringify({ model: selected, instructions, input, store: false, max_output_tokens: limit, ...(onText ? { stream: true } : {}),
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
    // A provider may answer a streamed request with one JSON body; read it as usual.
    if (!onText || !response.headers.get('content-type')?.includes('text/event-stream')) return await response.json() as Result
    if (!response.body) throw new Error(`${info.label} returned an empty stream for ${selected}.`)
    return await readResponseStream(response.body, onText, info.label) as Result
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
      request.onText?.('', true)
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

/**
 * Reads a streamed Responses reply: passes on text deltas and returns the final response,
 * the same object a non-streamed call returns.
 */
export async function readResponseStream(body: ReadableStream<Uint8Array>, onText: (text: string) => void, label: string) {
  type Result = Record<string, unknown>
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let pending = ''
  try {
    while (true) {
      const chunk = await reader.read()
      pending = (pending + decoder.decode(chunk.value, { stream: !chunk.done })).replace(/\r\n/g, '\n')
      let boundary = pending.indexOf('\n\n')
      while (boundary >= 0) {
        const data = pending.slice(0, boundary).split('\n').filter(line => line.startsWith('data:')).map(line => line.slice(5).trimStart()).join('\n')
        pending = pending.slice(boundary + 2)
        boundary = pending.indexOf('\n\n')
        if (!data || data === '[DONE]') continue
        let event: { type?: string; delta?: unknown; response?: Result; message?: unknown }
        try { event = JSON.parse(data) } catch { throw new Error(`${label} sent an unreadable stream event.`) }
        if (event.type === 'response.output_text.delta' && typeof event.delta === 'string') onText(event.delta)
        else if ((event.type === 'response.completed' || event.type === 'response.incomplete' || event.type === 'response.failed') && event.response) return event.response
        else if (event.type === 'error') throw new Error(`${label} stopped the response${typeof event.message === 'string' ? `: ${event.message.slice(0, 200)}` : ''}.`)
      }
      if (pending.length > 2_000_000) throw new Error(`${label} sent a stream event that is too large.`)
      if (chunk.done) throw new Error(`${label} ended the stream before the response finished.`)
    }
  } finally {
    await reader.cancel().catch(() => {})
  }
}
