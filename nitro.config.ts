import { defineConfig } from 'nitro'

/**
 * Builds the Vercel deployment: Vite's `dist` as static files and the runtime (server/vercel.ts) as the
 * function behind /api. Local development does not use Nitro; `npm run dev` runs server/index.ts.
 */
export default defineConfig({
  serverDir: false,
  compatibilityDate: '2026-10-01',
  vercel: { entryFormat: 'node' },
  publicAssets: [{ dir: 'dist', baseURL: '/' }],
  routes: { '/api/**': { handler: './server/vercel.ts', format: 'node' } },
  routeRules: {
    '/docs/**': { headers: { 'Content-Type': 'text/plain; charset=utf-8' } },
    '/assets/**': { headers: { 'Cache-Control': 'public, max-age=31536000, immutable' } },
  },
})
