import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import * as publicApi from './index.ts'
import { validateReportValue } from './validate.ts'
import {
  CANONICALIZATION_VERSION,
  MAX_ERRORS,
  canonicalBytes,
  canonicalJson,
  errorMessages,
  fingerprint,
  fingerprintBytes,
  parseJsonBytes,
  resultBytes,
  validateReport,
  type ContentRegistry,
  type JsonValue,
  type Sha256,
} from './index.ts'

const here = dirname(fileURLToPath(import.meta.url))
const examples = join(here, '..', '..', '..', 'docs', 'learning', 'report-examples')
const registry = JSON.parse(readFileSync(join(here, 'conformance', 'registry.json'), 'utf8')) as ContentRegistry
const read = (name: string) => readFileSync(join(examples, name + '.json'))
const nodeSha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex')

// SHA-256 of canonical bytes recorded by the prototype (before bundles gained `labId`).
const prototype: Record<string, string> = {
  challenge: 'dc36ec82d3e0d6d8b04c69cdea82cb1e39f6069c9fd61dbb049719c3ef67da2d',
  p1: '0b202024d917b2f6075fc5865113e1a7a821e7b8462ef516634627ed59951459',
  limited: '15da1f8f13c3160dc700b2bed3315a5404ca70ab3a7fa4b86f0cd65ff36f68dd',
  app: '4f1e2f538455a6a14c8fc1a7ddcf821889b3dd48af7c5d6a92d7a03c5032eaaa',
}

test('the demonstration registry carries the documented fixture manifest unchanged', () => {
  const manifest = JSON.parse(read('fixture-manifest').toString('utf8'))
  assert.deepEqual(registry.fixtures[manifest.id], manifest)
})

test('canonicalizer reproduces the prototype fingerprints once labId is removed', () => {
  for (const [name, sha] of Object.entries(prototype)) {
    const parsed = parseJsonBytes(read(name))
    assert.ok(parsed.ok)
    const report = parsed.value as { bundles: Record<string, JsonValue>[] }
    for (const b of report.bundles) {
      assert.equal(b.labId, null, `${name} bundles carry an explicit null labId`)
      delete b.labId
    }
    assert.equal(nodeSha(canonicalBytes(report)), sha, name)
  }
})

test('the examples validate and fingerprint with the canonicalization version', async () => {
  for (const name of ['challenge', 'p1', 'limited', 'app', 's1']) {
    const r = validateReport(read(name), registry)
    assert.ok(r.ok, name)
    const f = await fingerprintBytes(r.canonical)
    assert.equal(f.canonicalization, CANONICALIZATION_VERSION)
    assert.equal(f.canonicalization, 'agentverse.canonical-json/1')
    assert.equal(f.sha256, nodeSha(r.canonical))
    assert.equal(f.canonicalBytes, r.canonical.length)
  }
})

test('hashing goes through the injected Sha256 interface', async () => {
  const seen: number[] = []
  const fake: Sha256 = async (b) => {
    seen.push(b.length)
    return new Uint8Array([0xde, 0xad, 0xbe, 0xef])
  }
  const f = await fingerprint({ b: 1, a: [0] }, fake)
  assert.deepEqual(seen, ['{"a":[0],"b":1}'.length])
  assert.equal(f.sha256, 'deadbeef')
})

test('canonical text matches the documented rules', () => {
  const v: JsonValue = { z: 'a/b', a: ['\u0000\u001f\u007f ', '"\\', '😀'], m: { y: 1, x: null }, t: true }
  assert.equal(canonicalJson(v), '{"a":["\\u0000\\u001f\u007f ","\\"\\\\","😀"],"m":{"x":null,"y":1},"t":true,"z":"a/b"}')
  assert.throws(() => canonicalJson(-1))
  assert.throws(() => canonicalJson(1.5))
  assert.throws(() => canonicalJson(-0))
  assert.throws(() => canonicalJson('\ud800'))
})

test('tool-result bytes are the UTF-8 length of canonical {paths,spans}', () => {
  const r = validateReport(read('challenge'), registry)
  assert.ok(r.ok)
  assert.equal(resultBytes([], ['a']), Buffer.byteLength('{"paths":["a"],"spans":[]}'))
  assert.equal(resultBytes([{ path: 'é', start: 1, end: 1, text: '€' }], []), Buffer.byteLength('{"paths":[],"spans":[{"end":1,"path":"é","start":1,"text":"€"}]}'))
  const stop = r.report.runs[0].events.at(-1)
  assert.ok(stop?.type === 'run.stop' && stop.counts.outputBytes === 679)
})

test('feedback is bounded and never echoes submitted values', () => {
  const secret = 'SECRET-VALUE-ABC123'
  const report = JSON.parse(read('limited').toString('utf8'))
  report[`SECRET-KEY-${secret}`] = secret
  report.reportId = secret + ' with spaces'
  report.runs[0].config.instructions = secret
  const r = validateReport(Buffer.from(JSON.stringify(report)), registry)
  assert.ok(!r.ok)
  const text = JSON.stringify(r.errors)
  assert.ok(!text.includes('SECRET'))
  assert.deepEqual(r.errors.map((e) => e.code), ['schema.unknown-field', 'schema.pattern'])
  for (const e of r.errors) {
    assert.ok(e.message.length <= 160)
    assert.equal(e.message, errorMessages[e.code])
  }
  const dup = validateReport(Buffer.from(`{"${secret}":1,"${secret}":2}`), registry)
  assert.ok(!dup.ok && !JSON.stringify(dup.errors).includes('SECRET'))
})

test('error count is capped and flagged', () => {
  const report = JSON.parse(read('limited').toString('utf8'))
  report.bundles = Array.from({ length: 16 }, (_, i) => ({ id: 'b' + i, row: 'nope', runIds: [], checkIds: [], comparisonId: null, labId: null }))
  const r = validateReport(Buffer.from(JSON.stringify(report)), registry)
  assert.ok(!r.ok)
  assert.equal(r.errors.length, MAX_ERRORS)
  assert.equal(r.truncated, true)
})

test('validation never mutates the registry and is repeatable', () => {
  const before = JSON.stringify(registry)
  const a = validateReport(read('p1'), registry)
  const b = validateReport(read('p1'), registry)
  assert.ok(a.ok && b.ok)
  assert.deepEqual(a.canonical, b.canonical)
  assert.equal(JSON.stringify(registry), before)
})

test('the registry is the only source of content: an empty registry rejects the examples', () => {
  const empty: ContentRegistry = { curriculum: [], exercise: [], runner: [], providerProfiles: [], fixtures: {}, forbiddenMarkers: [] }
  const r = validateReport(read('limited'), empty)
  assert.ok(!r.ok)
  assert.equal(r.errors[0].code, 'content.unknown-version')
})

test('a non-synthetic registry fixture does not force the synthetic flag', () => {
  const real: ContentRegistry = { ...registry, fixtures: { 'task-list.prototype.1': { ...registry.fixtures['task-list.prototype.1'], synthetic: false } } }
  const doc = JSON.parse(read('limited').toString('utf8'))
  doc.synthetic = false
  assert.ok(validateReport(Buffer.from(JSON.stringify(doc)), real).ok)
  assert.ok(!validateReport(Buffer.from(JSON.stringify(doc)), registry).ok)
})

test('parsed objects keep __proto__ as data and never pollute prototypes', () => {
  const parsed = parseJsonBytes(Buffer.from('{"__proto__":{"polluted":true}}'))
  assert.ok(parsed.ok)
  assert.equal(({} as Record<string, unknown>).polluted, undefined)
  assert.equal(Object.keys(parsed.value as object).join(), '__proto__')
})

test('every error message is a short static string', () => {
  for (const [code, message] of Object.entries(errorMessages)) {
    assert.ok(message.length <= 160, code)
    assert.match(code, /^[a-z0-9]+\.[a-z0-9-]+$/)
  }
})

test('mutated and corrupted submissions never throw and only report registered codes', () => {
  let seed = 0x2545f491
  const rand = (n: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed % n
  }
  const scalars: unknown[] = [null, true, false, 0, 1, 7, 'x', '', 'a'.repeat(200), [], {}, [1], { a: 1 }, 'tasks.py', 'answer', 'tools']
  const names = ['limited', 'p1', 'challenge', 's1', 'app']
  let accepted = 0
  let rejected = 0
  for (let i = 0; i < 3000; i++) {
    const doc = JSON.parse(read(names[i % names.length]).toString('utf8'))
    // Walk to a random node and replace, delete or duplicate it.
    let node: any = doc
    let parent: any = null
    let key: string | number = ''
    for (let depth = rand(9); depth > 0 && node && typeof node === 'object'; depth--) {
      const keys = Object.keys(node)
      if (keys.length === 0) break
      parent = node
      key = Array.isArray(node) ? rand(node.length) : keys[rand(keys.length)]
      node = node[key]
    }
    if (parent) {
      const action = rand(3)
      if (action === 0) parent[key] = scalars[rand(scalars.length)]
      else if (action === 1) Array.isArray(parent) ? parent.splice(Number(key), 1) : delete parent[key]
      else if (Array.isArray(parent)) parent.splice(Number(key), 0, structuredClone(parent[Number(key)]))
      else parent['extra' + rand(3)] = scalars[rand(scalars.length)]
    }
    let bytes: Uint8Array = Buffer.from(JSON.stringify(doc))
    if (i % 5 === 0 && bytes.length > 0) {
      const copy = Uint8Array.from(bytes)
      copy[rand(copy.length)] = rand(256)
      bytes = copy
    }
    const r = validateReport(bytes, registry)
    if (r.ok) accepted++
    else {
      rejected++
      assert.ok(r.errors.length >= 1 && r.errors.length <= MAX_ERRORS)
      for (const e of r.errors) assert.ok(e.code in errorMessages && e.message === errorMessages[e.code] && typeof e.path === 'string')
    }
  }
  assert.ok(rejected > 1000 && accepted + rejected === 3000)
})

test('bytes are the only public import entry point', () => {
  assert.equal('validateReportValue' in publicApi, false)
  assert.equal(typeof publicApi.validateReport, 'function')
})

test('the internal value-level entry returns bounded errors for hostile values and never throws', () => {
  const hostile: unknown[] = [1.5, -0, NaN, Infinity, -1, 2 ** 53, '\ud800', 'a\udc00b', undefined, 10n, () => 1, Symbol('x')]
  const names = ['limited', 'p1', 'challenge', 's1']
  let rejected = 0
  for (let i = 0; i < 1500; i++) {
    const doc = JSON.parse(read(names[i % names.length]).toString('utf8'))
    const nodes: { parent: any; key: string | number }[] = []
    const walk = (n: any) => {
      if (n && typeof n === 'object') {
        for (const k of Object.keys(n)) {
          nodes.push({ parent: n, key: k })
          walk(n[k])
        }
      }
    }
    walk(doc)
    const target = nodes[(i * 7919) % nodes.length]
    target.parent[target.key] = hostile[i % hostile.length]
    const r = validateReportValue(doc, registry)
    if (!r.ok) {
      rejected++
      assert.ok(r.errors.length >= 1 && r.errors.length <= MAX_ERRORS)
      for (const e of r.errors) assert.ok(e.code in errorMessages)
    }
  }
  assert.ok(rejected > 1400)
})

test('a lone surrogate in a string fails shape validation instead of reaching canonicalization', () => {
  const doc = JSON.parse(read('p1').toString('utf8'))
  doc.runs[0].events[1].text = null
  doc.runs[0].events[1].answer.diagnosis = 'x\ud800y'
  const r = validateReportValue(doc, registry)
  assert.ok(!r.ok)
  assert.equal(r.errors[0].code, 'json.lone-surrogate')
})

test('the ledger reports at most one error per run', () => {
  const doc = JSON.parse(read('challenge').toString('utf8'))
  const events = doc.runs[0].events
  events[3].seq = 99
  events[4].id = 'v1'
  events[8].atMs = 0
  const r = validateReport(Buffer.from(JSON.stringify(doc)), registry)
  assert.ok(!r.ok)
  assert.deepEqual(r.errors.map((e) => e.code), ['ledger.seq'])
})
