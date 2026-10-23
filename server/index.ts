import { createServer } from 'node:http'
import { providerInfo } from '../shared/providers.ts'
import { createRuntime } from './setup.ts'

const port = Number(process.env.AGENTVERSE_PORT || 8787)
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('AGENTVERSE_PORT must be between 1024 and 65535.')
const origins = new Set([`http://127.0.0.1:${port}`, `http://localhost:${port}`, 'http://localhost:5173', 'http://127.0.0.1:5173'])
const { app, manager, config: { provider, configured, maxOutputTokens } } = createRuntime(process.env, origins)
const info = providerInfo[provider]
const server = createServer((request, response) => { void app(request, response).catch(() => { if (!response.headersSent) response.writeHead(500); response.end() }) })
server.requestTimeout = 30_000
server.on('error', error => { console.error(`Runtime could not start: ${error.message}`); process.exitCode = 1 })
server.listen(port, '127.0.0.1', () => console.log(`AgentVerse runtime: http://127.0.0.1:${port} (${configured ? `${info.label} configured, up to ${maxOutputTokens} output tokens per response` : `set ${info.keyVariable} and ${info.modelVariable} in .env, or enter a key in the app, to enable Live missions`})`))
const shutdown = () => {
  // Uploaded folders hold the user's code: never leave them behind in the temp folder.
  void app.dispose()
  for (const run of manager.runs.values()) if (run.state === 'running') run.controller.abort()
  server.closeAllConnections()
  server.close()
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
