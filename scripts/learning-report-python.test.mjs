import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

// Runs the stdlib-only Python implementation of the learning-report contract
// (python/agentverse_learning/report) against the shared conformance vectors in
// shared/learning/report/conformance. Isolated mode (-I) ignores PYTHON* variables
// and the working directory; -B keeps __pycache__ out of the tree.
const root = fileURLToPath(new URL('../', import.meta.url))
// Conformance, parser, shape, ledger and registry suites together run well above this.
const minimumTests = 40

function python() {
  const probe = spawnSync('python3', ['-I', '-c', 'import sys; print(sys.version_info.major, sys.version_info.minor)'], { encoding: 'utf8' })
  if (probe.error || probe.status !== 0) return { reason: 'python3 is not available' }
  const [major, minor] = probe.stdout.trim().split(' ').map(Number)
  if (major < 3 || (major === 3 && minor < 10)) return { reason: `python3 ${major}.${minor} is older than the supported 3.10` }
  return {}
}

test('Python learning-report implementation passes its unit tests and every conformance vector', (t) => {
  const { reason } = python()
  if (reason) return t.skip(reason)
  const run = spawnSync('python3', ['-I', '-B', '-m', 'unittest', 'discover', '-s', 'python/tests', '-t', 'python'], { cwd: root, encoding: 'utf8', timeout: 120_000 })
  assert.equal(run.error, undefined, String(run.error))
  assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`)
  // "Ran 0 tests" (a broken discovery path) is a failure, not a pass.
  const ran = Number(/\nRan (\d+) tests? in /.exec(run.stderr)?.[1])
  assert.ok(ran >= minimumTests, `expected at least ${minimumTests} Python tests, ran ${ran}\n${run.stderr}`)
  assert.match(run.stderr, /\nOK\s*$/)
})
