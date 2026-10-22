import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig(({ mode }) => {
  const environment = loadEnv(mode, process.cwd(), 'AGENTVERSE_')
  const port = process.env.AGENTVERSE_PORT || environment.AGENTVERSE_PORT || '8787'
  const apiProxy = { target: `http://127.0.0.1:${port}`, changeOrigin: false }
  return { plugins: [react()], server: { proxy: { '/api': apiProxy } }, preview: { proxy: { '/api': apiProxy } } }
})
