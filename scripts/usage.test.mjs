import test from 'node:test'
import assert from 'node:assert/strict'
import {formatCost, missionUsage, pendingApprovals, usageOwner} from '../src/liveUsage.ts'

const usage = (cost) => ({inputTokens: 100, outputTokens: 50, cost})
const events = [
  {kind: 'plan', from: 'orchestrator', usage: usage(0.01)},
  {kind: 'tool', to: 'frontend', callId: 'call-1', usage: usage(0.002)},
  {kind: 'approval', to: 'frontend', callId: 'call-2'},
  {kind: 'result', from: 'frontend', to: 'orchestrator', usage: usage(0.003)},
  {kind: 'complete', from: 'orchestrator', usage: usage(0.02)},
]

test('usage is attributed to the agent whose call it was and totalled', () => {
  assert.deepEqual(events.map(usageOwner), ['orchestrator', 'frontend', 'orchestrator', 'frontend', 'orchestrator'])
  const {total, byAgent} = missionUsage(events)
  assert.equal(Math.round(total.cost * 1000) / 1000, 0.035)
  assert.equal(total.inputTokens, 400)
  assert.equal(Math.round(byAgent.frontend.cost * 1000) / 1000, 0.005)
  assert.equal(missionUsage(events, 0).total.cost, 0.01, 'only events up to the cursor count')
})

test('approvals are pending until a tool event answers them or the mission ends', () => {
  assert.deepEqual(pendingApprovals(events.slice(0, 4)).map(event => event.callId), ['call-2'])
  assert.deepEqual(pendingApprovals([...events.slice(0, 4), {kind: 'tool', to: 'frontend', callId: 'call-2'}]), [])
  assert.deepEqual(pendingApprovals(events), [])
})

test('costs show cents, or four decimals below a cent', () => {
  assert.equal(formatCost(1.234), '$1.23')
  assert.equal(formatCost(0.0042), '$0.0042')
  assert.equal(formatCost(0), '$0.00')
})

import {changedFiles} from '../src/liveUsage.ts'
import {readFolder} from '../src/workspaceFolder.ts'

test('only approved, successful writes are offered for download, latest content first', () => {
  const trace = [
    {kind: 'approval', callId: 'call-1', files: [{path: 'src/a.ts', content: 'v1'}]},
    {kind: 'tool', callId: 'call-1', detail: 'Wrote src/a.ts (1 lines) in the workspace copy.'},
    {kind: 'approval', callId: 'call-2', files: [{path: 'src/b.ts', content: 'nope'}]},
    {kind: 'tool', callId: 'call-2', detail: 'The user declined this action. Continue without it.'},
    {kind: 'approval', callId: 'call-3', files: [{path: 'src/a.ts', content: 'v2'}]},
    {kind: 'tool', callId: 'call-3', detail: 'Wrote src/a.ts (1 lines) in the workspace copy.'},
    {kind: 'approval', callId: 'call-4', files: [{path: 'package.json', content: '{}'}, {path: 'src/main.ts', content: 'go()'}]},
    {kind: 'tool', callId: 'call-4', detail: 'Created 2 files in the workspace copy: package.json (1 lines), src/main.ts (1 lines).'},
  ]
  assert.deepEqual(changedFiles(trace), [{path: 'package.json', content: '{}'}, {path: 'src/a.ts', content: 'v2'}, {path: 'src/main.ts', content: 'go()'}])
})

test('approved changes download as a zip that keeps folder paths', async t => {
  const {zip} = await import('../src/zip.ts')
  const {execFileSync} = await import('node:child_process')
  const {mkdtempSync, writeFileSync, rmSync} = await import('node:fs')
  const {tmpdir} = await import('node:os')
  const {join} = await import('node:path')
  try { execFileSync('unzip', ['-v'], {stdio: 'ignore'}) } catch { t.skip('unzip is not installed'); return }
  const folder = mkdtempSync(join(tmpdir(), 'agentverse-zip-'))
  try {
    const archive = join(folder, 'changes.zip')
    writeFileSync(archive, Buffer.from(await zip([{path: 'src/App.tsx', content: 'export {} // café'}, {path: 'package.json', content: '{}'}]).arrayBuffer()))
    assert.match(execFileSync('unzip', ['-t', archive], {encoding: 'utf8'}), /No errors detected/)
    assert.equal(execFileSync('unzip', ['-p', archive, 'src/App.tsx'], {encoding: 'utf8'}), 'export {} // café')
    assert.match(execFileSync('unzip', ['-l', archive], {encoding: 'utf8'}), /src\/App\.tsx[\s\S]*package\.json/)
  } finally { rmSync(folder, {recursive: true, force: true}) }
})

test('a picked folder keeps readable text files and leaves the rest in the browser', async () => {
  const file = (path, content, size = content.length) => ({name: path.split('/').pop(), size, webkitRelativePath: path, text: async () => content})
  const read = await readFolder([
    file('my-app/src/App.tsx', 'export {}'),
    file('my-app/.env', 'KEY=secret'),
    file('my-app/node_modules/x/index.js', 'x'),
    file('my-app/logo.png', 'png'),
    file('my-app/data.bin.txt', 'a\0b'),
    file('my-app/huge.json', '{}', 5_000_000),
  ])
  assert.equal(read.name, 'my-app')
  assert.deepEqual(read.files, [{path: 'src/App.tsx', content: 'export {}'}])
  assert.equal(read.skipped, 5)
})
