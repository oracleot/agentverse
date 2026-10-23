import { createApp, type SessionKey } from './app.ts'
import { createCatalogue } from './catalogue.ts'
import { createResponses } from './responses.ts'
import { readProviderConfig, readSecret } from './config.ts'
import { createSealer } from './seal.ts'
import { createStore } from './store.ts'
import { starterModel } from '../shared/models.ts'
import { createRedactor, RunManager } from './runs.ts'

/** Builds the runtime from environment variables: the local server and the Vercel function share it. */
export function createRuntime(environment: Record<string, string | undefined>, origins: Set<string>, hosted = false) {
  const config = readProviderConfig(environment)
  const { provider, apiKey, model, maxOutputTokens } = config
  const manager = new RunManager(createResponses({ apiKey, model, provider, maxOutputTokens }), createRedactor(apiKey))
  const catalogues = { openai: createCatalogue({ provider: 'openai' }), openrouter: createCatalogue({ provider: 'openrouter' }) }
  // A key entered in the app uses the configured model when it is for the same provider, otherwise the starter model.
  const connect = (key: SessionKey) => createResponses({ apiKey: key.apiKey, model: key.provider === provider && model ? model : starterModel, provider: key.provider, maxOutputTokens, keyHint: 'Check the key you entered in AgentVerse.' })
  const app = createApp({ manager, model, configured: config.configured, provider, origins, access: hosted || environment.AGENTVERSE_REQUIRE_ACCESS === '1', store: createStore(environment), sealer: createSealer(readSecret(environment, hosted)), catalogue: catalogues[provider], catalogues, connect })
  return { app, manager, config }
}
