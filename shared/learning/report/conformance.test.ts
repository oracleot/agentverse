import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { canonicalJson, fingerprintBytes } from './canonical.ts'
import { errorCodes } from './errors.ts'
import { parseJsonBytes } from './json.ts'
import { validateReport } from './validate.ts'
import type { ContentRegistry } from './types.ts'
import { generated } from './conformance/generate.ts'

/**
 * Runs the language-neutral conformance vectors against the TypeScript implementation.
 * A Python implementation consumes the same file; see the contract's
 * "Conformance vectors" section for the format.
 */
const dir = join(dirname(fileURLToPath(import.meta.url)), 'conformance')
const file = readFileSync(join(dir, 'vectors.json'), 'utf8')
const suite = JSON.parse(file) as {
  format: string
  errorCodes: string[]
  vectors: Vector[]
}
const registry = JSON.parse(readFileSync(join(dir, 'registry.json'), 'utf8')) as ContentRegistry

type Segment = { utf8: string } | { repeat: { item: string; count: number; separator: string } }
type Input = { utf8: string } | { json: unknown } | { base64: string } | { segments: Segment[] }
interface Vector {
  id: string
  stage: 'json' | 'report'
  description: string
  input: Input
  expect: { ok: true; canonical?: string; sha256?: string; canonicalBytes?: number } | { ok: false; code: string; path: string }
}

function decode(input: Input): Uint8Array {
  if ('utf8' in input) return Buffer.from(input.utf8, 'utf8')
  if ('json' in input) return Buffer.from(JSON.stringify(input.json), 'utf8')
  if ('base64' in input) return Buffer.from(input.base64, 'base64')
  return Buffer.concat(
    input.segments.map((s) => (Buffer.from('utf8' in s ? s.utf8 : Array<string>(s.repeat.count).fill(s.repeat.item).join(s.repeat.separator), 'utf8'))),
  )
}

test('committed vectors.json is what generate.ts produces', () => {
  assert.equal(file, generated, 'run: node shared/learning/report/conformance/generate.ts')
})

test('vector file is well formed', () => {
  assert.equal(suite.format, 'agentverse.learning-report-conformance/1')
  assert.deepEqual(suite.errorCodes, errorCodes)
  assert.ok(suite.vectors.length > 300)
  const ids = new Set(suite.vectors.map((v) => v.id))
  assert.equal(ids.size, suite.vectors.length, 'vector ids are unique')
})

test('every vector gives its expected outcome', async () => {
  const failures: string[] = []
  for (const v of suite.vectors) {
    const bytes = decode(v.input)
    if (v.stage === 'json') {
      const r = parseJsonBytes(bytes)
      if (v.expect.ok) {
        if (!r.ok || canonicalJson(r.value) !== v.expect.canonical) failures.push(`${v.id}: expected canonical ${v.expect.canonical}`)
      } else if (r.ok || r.fault.code !== v.expect.code) failures.push(`${v.id}: expected ${v.expect.code}, got ${r.ok ? 'ok' : r.fault.code}`)
    } else {
      const r = validateReport(bytes, registry)
      if (v.expect.ok) {
        if (!r.ok) failures.push(`${v.id}: expected ok, got ${r.errors[0].code} at ${r.errors[0].path}`)
        else {
          const f = await fingerprintBytes(r.canonical)
          if (f.sha256 !== v.expect.sha256 || f.canonicalBytes !== v.expect.canonicalBytes) failures.push(`${v.id}: fingerprint ${f.sha256}`)
        }
      } else if (r.ok) failures.push(`${v.id}: expected ${v.expect.code}, got ok`)
      else if (r.errors[0].code !== v.expect.code || r.errors[0].path !== v.expect.path) failures.push(`${v.id}: expected ${v.expect.code} at ${v.expect.path}, got ${r.errors[0].code} at ${r.errors[0].path}`)
    }
  }
  assert.deepEqual(failures, [])
})

test('vectors exercise every error code', () => {
  const used = new Set(suite.vectors.flatMap((v) => (v.expect.ok ? [] : [v.expect.code])))
  const unused = errorCodes.filter((c) => !used.has(c))
  assert.deepEqual(unused, [])
})

test('the four prototype reports plus the S1 example keep their recorded hashes', () => {
  const byId = new Map(suite.vectors.map((v) => [v.id, v]))
  const expected: Record<string, string> = {
    challenge: 'a46cf0616f589421a526e31574dbec20956ce0a9ae67d3c86096056a8c3d3798',
    p1: '1351bbb05e9a7cac47988bdce9624ae273e6322c2eb2127b76aa8a5e3d994f5a',
    limited: 'c41e8160ad2062e45e7747ab0264b5ffdafa574b31aac30bb6cac4f35b93c6d0',
    app: 'dc20288cdf8d74e897ef11ce9215a5a83de2cd135ed1b223756bc28235d95bcb',
    s1: 'e2ca9ebc52d3ffbe0f7a22d7eff0a689432cae9175dc532858f5fb7a195548dc',
  }
  for (const [name, sha] of Object.entries(expected)) {
    const v = byId.get(`example-${name}`)
    assert.ok(v && v.expect.ok && v.expect.sha256 === sha, name)
  }
})

// Independent check (UTF-16 key order, so valid for non-ASCII keys too): Python recomputes every positive vector's canonical SHA-256 and every
// claimed output-byte count from the vector inputs alone (no TypeScript involved).
const pythonCheck = String.raw`
import hashlib, json, sys
suite = json.load(open(sys.argv[1], encoding='utf-8'))
def decode(i):
    if 'utf8' in i: return i['utf8'].encode('utf-8')
    if 'json' in i: return json.dumps(i['json'], ensure_ascii=False).encode('utf-8')
    if 'base64' in i:
        import base64; return base64.b64decode(i['base64'])
    out = b''
    for s in i['segments']:
        out += s['utf8'].encode('utf-8') if 'utf8' in s else s['repeat']['separator'].join([s['repeat']['item']] * s['repeat']['count']).encode('utf-8')
    return out
# canonical-json/1 sorts keys by UTF-16 code unit (RFC 8785). json.dumps(sort_keys=True) sorts by
# code point, which differs only for keys mixing astral and U+E000-U+FFFF characters, so sort explicitly.
def text(o):
    if isinstance(o, dict):
        keys = sorted(o, key=lambda k: k.encode('utf-16-be'))
        return '{' + ','.join(json.dumps(k, ensure_ascii=False) + ':' + text(o[k]) for k in keys) + '}'
    if isinstance(o, list): return '[' + ','.join(text(x) for x in o) + ']'
    return json.dumps(o, ensure_ascii=False, separators=(',', ':'))
def canon(o): return text(o).encode('utf-8')
checked = 0
for v in suite['vectors']:
    if not v['expect']['ok']: continue
    obj = json.loads(decode(v['input']).decode('utf-8'))
    if v['stage'] == 'json':
        assert canon(obj).decode('utf-8') == v['expect']['canonical'], v['id']
    else:
        b = canon(obj)
        assert hashlib.sha256(b).hexdigest() == v['expect']['sha256'], v['id']
        assert len(b) == v['expect']['canonicalBytes'], v['id']
        for run in obj['runs']:
            total = sum(len(canon({'paths': e['paths'], 'spans': e['spans']})) for e in run['events'] if e['type'] == 'tool.result')
            stop = run['events'][-1]
            assert stop['counts']['outputBytes'] == total, v['id']
            assert stop['counts']['toolDispatches'] == sum(1 for e in run['events'] if e['type'] == 'tool.result'), v['id']
            assert stop['counts']['modelCalls'] == sum(1 for e in run['events'] if e['type'] == 'model.request'), v['id']
    checked += 1
print(checked)
`
test('Python independently reproduces every positive hash, canonical text and byte count', (t) => {
  const probe = spawnSync('python3', ['--version'])
  if (probe.error) return t.skip('python3 is not available')
  const r = spawnSync('python3', ['-I', '-c', pythonCheck, join(dir, 'vectors.json')], { encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)
  assert.ok(Number(r.stdout.trim()) > 100)
})
