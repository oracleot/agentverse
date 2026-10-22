import assert from 'node:assert/strict'
import { test } from 'node:test'
import { copyWorkspace, runTool, storeWorkspace, tools } from './tools.ts'
import { sandboxLimits } from './sandbox.ts'

/** Runs run_tests on a workspace made of `files`. */
async function runTests(files: Record<string, string>, args: Record<string, unknown> = {}) {
  const folder = await storeWorkspace('app', Object.entries(files).map(([path, content]) => ({ path, content })))
  const copy = await copyWorkspace(folder)
  try { return (await runTool(tools.run_tests, args, copy.root)).output } finally { await copy.dispose(); await folder.dispose() }
}

test('run_tests runs TypeScript tests with workspace imports and reports each result without timings', async () => {
  const output = await runTests({
    'src/math.ts': 'export enum Sign { Plus = 1 }\nexport const double = (n: number): number => n * 2 * Sign.Plus\n',
    'tests/math.test.ts': "import { double } from '../src/math.js'\ndescribe('double', () => {\n  test('doubles', () => expect(double(2)).toBe(4))\n  it('is wrong on purpose', () => expect({ a: [1] }).toEqual({ a: [2] }))\n  test('async works', async () => expect(await Promise.resolve(double(1))).not.toBe(3))\n})\n",
    'tests/assert.spec.js': "import assert from 'node:assert/strict'\nimport { test } from 'node:test'\ntest('assert', () => assert.deepEqual([1, 2], [1, 2]))\ntest('throws', () => assert.throws(() => { throw new Error('bad input') }, /bad/))\n",
    'tests/vitest.test.ts': "import { expect, test } from 'vitest'\ntest('vitest names', () => expect('abc').toMatch(/b/))\n",
    'tests/empty.test.ts': '// nothing yet\n',
  })
  assert.equal(output, [
    'tests/assert.spec.js', '  ✓ assert', '  ✓ throws', '',
    'tests/empty.test.ts', '  (no tests)', '',
    'tests/math.test.ts', '  ✓ double › doubles', '  ✗ double › is wrong on purpose', '      Expected: {a: [2]}', '      Received: {a: [1]}', '  ✓ double › async works', '',
    'tests/vitest.test.ts', '  ✓ vitest names', '',
    '5 passed, 1 failed.',
  ].join('\n'))
})

test('the sandbox has no packages, files outside the workspace, JSX, timers or host access', async () => {
  const output = await runTests({
    'src/View.tsx': 'export const View = () => <p />\n',
    'tests/a.test.ts': "import fs from 'node:fs'\ntest('x', () => {})\n",
    'tests/b.test.ts': "import '../../secret'\ntest('x', () => {})\n",
    'tests/c.test.ts': "import { View } from '../src/View'\ntest('x', () => {})\n",
    'tests/d.test.ts': "test('globals', () => expect([typeof process, typeof require, typeof fetch, typeof setTimeout]).toEqual(['undefined', 'undefined', 'undefined', 'undefined']))\ntest('waits forever', () => new Promise(() => {}))\n",
  })
  assert.match(output, /tests\/a\.test\.ts\n {2}✗ could not run: .*Cannot import "node:fs": the test sandbox has no packages/)
  assert.match(output, /tests\/b\.test\.ts\n {2}✗ could not run: .*outside the workspace/)
  assert.match(output, /tests\/c\.test\.ts\n {2}✗ could not run: .*does not support JSX/)
  assert.match(output, /tests\/d\.test\.ts\n {2}✗ could not run: a test never finished/)
  assert.doesNotMatch(output, /\/(private|var|tmp)\//, 'output never reveals the copy location')
})

test('runaway tests are stopped by the time and memory limits', async () => {
  const started = Date.now()
  const output = await runTests({ 'loop.test.ts': "test('spins', () => { for (;;) {} })\n", 'memory.test.ts': "test('grows', () => { const all = []; for (;;) all.push(new Array(100000).fill(1)) })\n" })
  assert.match(output, /loop\.test\.ts\n {2}✗ could not run: stopped after 2s/)
  assert.match(output, /memory\.test\.ts\n {2}✗ grows\n {6}InternalError: out of memory/, 'running out of memory fails that test; the others still run')
  assert.ok(Date.now() - started < sandboxLimits.msPerFile * 2 + 2000)
})

test('run_tests finds test files under a path and stays inside the workspace', async () => {
  assert.equal(await runTests({ 'src/a.ts': 'export {}\n' }), 'No test files found. Test files end in .test.ts, .spec.ts, .test.js or .spec.js.')
  assert.equal(await runTests({ 'a.test.ts': "test('a', () => {})\n" }, { path: '../x' }), 'Error: That path is outside the workspace.')
  assert.match(await runTests({ 'one/a.test.ts': "test('a', () => {})\n", 'two/b.test.ts': "test('b', () => {})\n" }, { path: 'two' }), /^two\/b\.test\.ts\n {2}✓ b\n\n1 passed, 0 failed\.$/)
  const many = Object.fromEntries(Array.from({ length: sandboxLimits.files + 1 }, (_, index) => [`t${index}.test.ts`, '']))
  assert.match(await runTests(many), /^Error: Found 21 test files/)
})
