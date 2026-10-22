import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

test('development command exits and stops the UI when the runtime fails to start', { timeout: 6000 }, async () => {
  const fixture = await mkdtemp(join(tmpdir(), 'agentverse-startup-'))
  let driver
  try {
    await mkdir(join(fixture, 'server'))
    await mkdir(join(fixture, 'node_modules/vite/bin'), { recursive: true })
    await writeFile(join(fixture, 'server/index.ts'), 'throw new Error("fixture runtime startup failure")')
    await writeFile(join(fixture, 'node_modules/vite/bin/vite.js'), 'setInterval(() => {}, 1000)')
    driver = spawn(process.execPath, [fileURLToPath(new URL('./dev.mjs', import.meta.url))], { cwd: fixture, env: { PATH: process.env.PATH }, stdio: ['pipe', 'pipe', 'pipe'] })
    let stderr = ''
    driver.stderr.on('data', chunk => { stderr += chunk })
    let timedOut = false
    const timeout = setTimeout(() => { timedOut = true; driver.kill('SIGTERM') }, 2500)
    const exitCode = await new Promise(resolve => driver.once('close', resolve))
    clearTimeout(timeout)
    assert.match(stderr, /fixture runtime startup failure/)
    assert.equal(timedOut, false, 'The development command must not keep serving a UI after its runtime failed.')
    assert.equal(exitCode, 1)
  } finally {
    driver?.kill('SIGTERM')
    await rm(fixture, { recursive: true, force: true })
  }
})
