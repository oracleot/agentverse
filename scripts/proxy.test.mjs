import assert from 'node:assert/strict'
import { test } from 'node:test'
import configure from '../vite.config.ts'

test('development and preview preserve the browser Host for backend Origin validation', () => {
  const config = configure({ command: 'serve', mode: 'test' })
  for (const proxy of [config.server.proxy['/api'], config.preview.proxy['/api']]) {
    assert.equal(typeof proxy, 'object', 'Vite string proxies rewrite Host and break same-origin mutations.')
    assert.equal(proxy.changeOrigin, false)
    assert.match(proxy.target, /^http:\/\/127\.0\.0\.1:\d+$/)
  }
})
