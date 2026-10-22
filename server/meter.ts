import type { ModelOption } from '../shared/models.ts'
import type { Usage } from '../shared/trace.ts'
import type { Tokens } from './responses.ts'

export type Price = Pick<ModelOption, 'input' | 'output'>
export type Meter = { readonly spent: number; check: () => void; charge: (model: string | undefined, tokens?: Tokens) => Usage | undefined }

export class BudgetError extends Error {
  constructor(spent: number, budget: number) {
    super(`Estimated spend ${formatUsd(spent)} reached the ${formatUsd(budget)} budget, so no further model calls were made. Completed results remain in the trace.`)
    this.name = 'BudgetError'
  }
}

export const formatUsd = (value: number) => `$${value < 0.01 && value > 0 ? value.toFixed(4) : value.toFixed(2)}`

/** Catalogue prices by model ID. OpenAI's own API names models without the `openai/` prefix. */
export function priceList(models: ModelOption[]) {
  const prices = new Map<string, Price>(models.map(model => [model.id, { input: model.input, output: model.output }]))
  return (model: string) => prices.get(model) ?? prices.get(`openai/${model}`)
}

/**
 * Adds up what a mission spends. Each call's cost is the provider's figure when it
 * reports one, otherwise its tokens at catalogue prices (USD per million tokens).
 * `check` runs before every call: once spend reaches the budget no new call starts,
 * while calls already in flight finish and are charged.
 */
export function createMeter({ price, defaultModel, budget }: { price: (model: string) => Price | undefined; defaultModel: string; budget?: number }): Meter {
  let spent = 0
  return {
    get spent() { return spent },
    check() { if (budget !== undefined && spent >= budget) throw new BudgetError(spent, budget) },
    charge(model, tokens) {
      if (!tokens) return undefined
      const rate = price(model || defaultModel)
      const cost = tokens.cost ?? (rate ? (tokens.inputTokens * rate.input + tokens.outputTokens * rate.output) / 1e6 : 0)
      spent += cost
      return { inputTokens: tokens.inputTokens, outputTokens: tokens.outputTokens, cost: Math.round(cost * 1e6) / 1e6 }
    },
  }
}
