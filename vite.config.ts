import { readFileSync } from 'node:fs'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

/**
 * The app links to /docs/user-guide.md. The dev server serves it from the repository; a build copies it,
 * and the guides it links to, into dist so the hosted app has them too.
 */
const userGuide = (): Plugin => ({
  name: 'agentverse-user-guide',
  apply: 'build',
  generateBundle() {
    const guide = readFileSync('docs/user-guide.md', 'utf8')
    const linked = [...guide.matchAll(/\]\(([\w-]+\.md)\)/g)].map(match => match[1])
    for (const name of new Set(['user-guide.md', ...linked])) this.emitFile({ type: 'asset', fileName: `docs/${name}`, source: readFileSync(`docs/${name}`, 'utf8') })
  },
})
export default defineConfig(({ mode }) => {
  const environment = loadEnv(mode, process.cwd(), 'AGENTVERSE_')
  const port = process.env.AGENTVERSE_PORT || environment.AGENTVERSE_PORT || '8787'
  const apiProxy = { target: `http://127.0.0.1:${port}`, changeOrigin: false }
  // Three.js and the React Three libraries load with the lazy 3D office; keeping them in their own chunks
  // lets the browser cache them across releases. React gets its own chunk, or Rollup would pull it into
  // `react-three` and the first screen would wait for Three.js after all.
  // Three.js alone is ~700 kB and cannot usefully be split, hence the warning limit; it loads after the interface.
  // Vite's preload helper goes with React too: otherwise it lands in `react-three`, which the entry then imports.
  const manualChunks = (id: string) => /node_modules\/(react|react-dom|scheduler)\/|vite\/preload-helper/.test(id) ? 'react' : id.includes('node_modules/three/') ? 'three' : /node_modules\/(@react-three|three-stdlib|troika|camera-controls|maath|meshline)/.test(id) ? 'react-three' : undefined
  return { plugins: [react(), userGuide()], build: { chunkSizeWarningLimit: 750, rollupOptions: { output: { manualChunks } } }, server: { proxy: { '/api': apiProxy } }, preview: { proxy: { '/api': apiProxy } } }
})
