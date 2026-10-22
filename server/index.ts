import { createServer } from 'node:http'
import { createApp } from './app.ts'
import { createCatalogue } from './catalogue.ts'
import { createResponses } from './responses.ts'
import { readProviderConfig } from './config.ts'
import { providerInfo } from '../shared/providers.ts'
import { createRedactor, RunManager } from './runs.ts'

const { provider, apiKey, model, maxOutputTokens, configured } = readProviderConfig(process.env)
const info = providerInfo[provider]
const port = Number(process.env.AGENTVERSE_PORT || 8787)
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('AGENTVERSE_PORT must be between 1024 and 65535.')
const hosts = new Set([`127.0.0.1:${port}`, `localhost:${port}`, 'localhost:5173', '127.0.0.1:5173'])
const manager = new RunManager(createResponses({ apiKey, model, provider, maxOutputTokens }), createRedactor(apiKey))
const app = createApp({ manager, model, configured, provider, hosts, catalogue: createCatalogue({ provider }) })
const server = createServer((request, response) => { void app(request, response).catch(() => { if (!response.headersSent) response.writeHead(500); response.end() }) })
server.requestTimeout = 30_000
server.on('error', error => { console.error(`Runtime could not start: ${error.message}`); process.exitCode = 1 })
server.listen(port, '127.0.0.1', () => console.log(`AgentVerse runtime: http://127.0.0.1:${port} (${configured ? `${info.label} configured, up to ${maxOutputTokens} output tokens per response` : `set ${info.keyVariable} and ${info.modelVariable} in .env to enable ${info.label} missions`})`))
const shutdown = () => {
  for (const run of manager.runs.values()) if (run.state === 'running') run.controller.abort()
  server.closeAllConnections()
  server.close()
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
