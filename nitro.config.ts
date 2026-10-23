import { defineConfig } from 'nitro'

/**
 * Builds the Vercel deployment: Vite's `dist` as static files, the runtime (server/vercel.ts) as the function
 * behind /api, and the mission workflow (workflows/mission.ts) through the Workflow SDK's module.
 * Local development does not use Nitro; `npm run dev` runs server/index.ts, which runs missions in memory.
 * To try the hosted path locally, run `npx nitro dev` with the hosted environment variables.
 */
export default defineConfig({
  serverDir: false,
  modules: ['workflow/nitro'],
  compatibilityDate: '2026-10-01',
  vercel: { entryFormat: 'node' },
  publicAssets: [{ dir: 'dist', baseURL: '/' }],
  // The sandbox's QuickJS engine loads its .wasm file from beside its own module, so the package stays a
  // traced dependency (copied whole into the function) instead of being bundled without the file.
  traceDeps: ['@jitl/quickjs-wasmfile-release-sync*'],
  routes: { '/api/**': { handler: './server/vercel.ts', format: 'node' } },
  routeRules: {
    '/docs/**': { headers: { 'Content-Type': 'text/plain; charset=utf-8' } },
    '/assets/**': { headers: { 'Cache-Control': 'public, max-age=31536000, immutable' } },
  },
})
