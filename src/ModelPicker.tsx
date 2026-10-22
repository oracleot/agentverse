import { useEffect, useState } from 'react'
import { formatPrice, modelsFor, suggestedModels, type ModelOption } from '../shared/models'
import type { RuntimeSession } from './runtime'

const tierLabel = { budget: 'Budget', balanced: 'Balanced', premium: 'Premium', frontier: 'Frontier' } as const

/**
 * Models offered in the inspector: the runtime's live list when it is connected,
 * otherwise the curated list, so the picker still works offline and in Simulate.
 */
export function useModels(session: RuntimeSession | null) {
  const [live, setLive] = useState<{ models: ModelOption[]; defaultModel: string } | null>(null)
  useEffect(() => {
    if (!session) return
    const controller = new AbortController()
    fetch('/api/models', { credentials: 'same-origin', signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then(data => { if (data && Array.isArray(data.models)) setLive({ models: data.models, defaultModel: typeof data.defaultModel === 'string' ? data.defaultModel : '' }) })
      .catch(() => {})
    return () => controller.abort()
  }, [session])
  return { models: live?.models ?? modelsFor(session?.provider ?? 'openrouter'), defaultModel: live?.defaultModel ?? session?.model ?? '' }
}

type PickerProps = { id: string; agentId: string; value: string; models: ModelOption[]; defaultModel: string; disabled: boolean; onChange: (model: string) => void }

export function ModelPicker({ id, agentId, value, models, defaultModel, disabled, onChange }: PickerProps) {
  const chosen = models.find(model => model.id === value)
  const suggested = models.find(model => model.id === suggestedModels[agentId])
  const recommended = models.filter(model => model.recommended)
  const others = (vendor: ModelOption['vendor']) => models.filter(model => !model.recommended && model.vendor === vendor)
  const option = (model: ModelOption) => <option key={model.id} value={model.id}>{model.label} · {tierLabel[model.tier]} · ${model.input}/${model.output}</option>
  return <>
    <select id={id} className="field model-select" value={value} disabled={disabled} onChange={event => onChange(event.target.value)}>
      <option value="">Default{defaultModel ? ` · ${defaultModel}` : ' (server model)'}</option>
      {value && !chosen && <option value={value}>{value} (not in the current list)</option>}
      <optgroup label="Recommended">{recommended.map(option)}</optgroup>
      {(['OpenAI', 'Anthropic'] as const).map(vendor => others(vendor).length > 0 && <optgroup key={vendor} label={`All ${vendor === 'Anthropic' ? 'Claude' : vendor}`}>{others(vendor).map(option)}</optgroup>)}
    </select>
    <div className="field-foot model-hint">
      {chosen ? <>{chosen.bestFor ? `${chosen.bestFor}. ` : ''}{formatPrice(chosen)}.</> : value ? 'This model is not offered by the runtime; Live will reject it.' : 'Uses the model set in the server .env file.'}
      {suggested && suggested.id !== value && !disabled && <> <button type="button" className="link-button" onClick={() => onChange(suggested.id)}>Use suggested: {suggested.label}</button></>}
    </div>
  </>
}
