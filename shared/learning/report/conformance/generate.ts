/**
 * Generates `vectors.json`, the language-neutral conformance suite for
 * `agentverse.learning-report/1`. Run `node shared/learning/report/conformance/generate.ts`
 * after changing it; `conformance.test.ts` fails if the committed file is stale.
 *
 * Expected outcomes (error codes, paths, canonical text) are written here by hand. Only
 * the SHA-256/byte length of non-example positive reports is taken from the TypeScript
 * implementation, and the test re-derives every positive hash and every claimed
 * `outputBytes` with Python (`json.dumps(sort_keys=True, ensure_ascii=False,
 * separators=(',',':'))`) when python3 is available. The five example reports carry
 * hash constants obtained from that Python check, never from this implementation.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { errorCodes } from '../errors.ts'
import { fingerprintBytes } from '../canonical.ts'
import { resultBytes } from '../ledger.ts'
import { validateReport } from '../validate.ts'
import type { ContentRegistry, Span } from '../types.ts'

/* eslint-disable @typescript-eslint/no-explicit-any */
type Rec = Record<string, any>

const here = dirname(fileURLToPath(import.meta.url))
const examples = join(here, '..', '..', '..', '..', 'docs', 'learning', 'report-examples')
const registry = JSON.parse(readFileSync(join(here, 'registry.json'), 'utf8')) as ContentRegistry
const fixtureLines = registry.fixtures['task-list.prototype.1'].files

/** SHA-256 of canonical bytes, obtained with Python on the example files (see header). */
export const exampleHashes: Record<string, string> = {
  challenge: 'a46cf0616f589421a526e31574dbec20956ce0a9ae67d3c86096056a8c3d3798',
  p1: '1351bbb05e9a7cac47988bdce9624ae273e6322c2eb2127b76aa8a5e3d994f5a',
  limited: 'c41e8160ad2062e45e7747ab0264b5ffdafa574b31aac30bb6cac4f35b93c6d0',
  app: 'dc20288cdf8d74e897ef11ce9215a5a83de2cd135ed1b223756bc28235d95bcb',
  s1: 'e2ca9ebc52d3ffbe0f7a22d7eff0a689432cae9175dc532858f5fb7a195548dc',
}
/** The same hashes before `labId` was added to bundles (the prototype's recorded values). */
export const prototypeHashes: Record<string, string> = {
  challenge: 'dc36ec82d3e0d6d8b04c69cdea82cb1e39f6069c9fd61dbb049719c3ef67da2d',
  p1: '0b202024d917b2f6075fc5865113e1a7a821e7b8462ef516634627ed59951459',
  limited: '15da1f8f13c3160dc700b2bed3315a5404ca70ab3a7fa4b86f0cd65ff36f68dd',
  app: '4f1e2f538455a6a14c8fc1a7ddcf821889b3dd48af7c5d6a92d7a03c5032eaaa',
}

type Segment = { utf8: string } | { repeat: { item: string; count: number; separator: string } }
type Input = { utf8: string } | { json: unknown } | { base64: string } | { segments: Segment[] }
type Expect = { ok: true; canonical: string } | { ok: true; sha256: string; canonicalBytes: number } | { ok: false; code: string; path: string }
interface Vector {
  id: string
  stage: 'json' | 'report'
  description: string
  input: Input
  expect: Expect
}

const vectors: Vector[] = []
const ids = new Set<string>()
function add(v: Vector): void {
  if (ids.has(v.id)) throw new Error('duplicate vector id ' + v.id)
  ids.add(v.id)
  vectors.push(v)
}

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x))
const R = (literal: string) => ({ __raw: literal })
/** JSON.stringify that writes `R('1.5')` markers as the raw literal. */
function ser(v: unknown): string {
  return JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && '__raw' in x ? `@@RAW:${x.__raw}@@` : x)).replace(/"@@RAW:(.*?)@@"/g, '$1')
}
const b64 = (...bytes: number[]) => Buffer.from(bytes).toString('base64')

// ---------------------------------------------------------------- json stage

const okJson = (id: string, description: string, text: string, canonical: string) => add({ id, stage: 'json', description, input: { utf8: text }, expect: { ok: true, canonical } })
const badJson = (id: string, description: string, input: Input, code: string) => add({ id, stage: 'json', description, input, expect: { ok: false, code, path: '' } })
const jsonText = (id: string, description: string, text: string, code: string) => badJson(id, description, { utf8: text }, code)

// Size: exact boundary is 262,144 bytes inclusive.
/** `text` followed by trailing spaces so the whole input is exactly `bytes` long. */
const padded = (text: string, bytes: number): Input => ({ segments: [{ utf8: text }, { repeat: { item: ' ', count: bytes - Buffer.byteLength(text), separator: '' } }] })
add({ id: 'json-size-at-limit', stage: 'json', description: 'Valid document padded with trailing spaces to exactly 262,144 bytes is accepted.', input: padded('{"a":0}', 262144), expect: { ok: true, canonical: '{"a":0}' } })
badJson('json-size-over-limit', 'One byte over 262,144 is rejected before any decoding.', padded('{"a":0}', 262145), 'input.too-large')

// Depth: 20 nested containers are accepted, 21 are not.
const nestArr = (n: number) => '['.repeat(n) + ']'.repeat(n)
const nestObj = (n: number) => '{"a":'.repeat(n - 1) + '{}' + '}'.repeat(n - 1)
okJson('json-depth-20-arrays', 'Twenty nested arrays.', nestArr(20), nestArr(20))
jsonText('json-depth-21-arrays', 'Twenty-one nested arrays.', nestArr(21), 'json.depth')
okJson('json-depth-20-objects', 'Twenty nested objects.', nestObj(20), nestObj(20))
jsonText('json-depth-21-objects', 'Twenty-one nested objects.', nestObj(21), 'json.depth')

// UTF-8 and BOM.
badJson('json-utf8-invalid-byte', 'Byte 0xFF is never valid UTF-8.', { base64: b64(0x5b, 0x22, 0xff, 0x22, 0x5d) }, 'input.invalid-utf8')
badJson('json-utf8-overlong', 'Overlong encoding C0 AF.', { base64: b64(0x5b, 0x22, 0xc0, 0xaf, 0x22, 0x5d) }, 'input.invalid-utf8')
badJson('json-utf8-truncated-sequence', 'Truncated three-byte sequence.', { base64: b64(0x5b, 0x22, 0xe2, 0x82, 0x22, 0x5d) }, 'input.invalid-utf8')
badJson('json-utf8-encoded-surrogate', 'A raw (UTF-8 encoded) unpaired surrogate U+D800 is invalid UTF-8.', { base64: b64(0x5b, 0x22, 0xed, 0xa0, 0x80, 0x22, 0x5d) }, 'input.invalid-utf8')
badJson('json-utf8-above-unicode', 'Sequence above U+10FFFF.', { base64: b64(0x5b, 0x22, 0xf4, 0x90, 0x80, 0x80, 0x22, 0x5d) }, 'input.invalid-utf8')
badJson('json-utf16-bom', 'UTF-16 little-endian BOM is not UTF-8.', { base64: b64(0xff, 0xfe, 0x7b, 0x00, 0x7d, 0x00) }, 'input.invalid-utf8')
badJson('json-bom', 'A UTF-8 byte order mark is rejected, not stripped.', { base64: b64(0xef, 0xbb, 0xbf, 0x7b, 0x7d) }, 'input.bom')
badJson('json-bom-only', 'A lone UTF-8 BOM is rejected as a BOM.', { base64: b64(0xef, 0xbb, 0xbf) }, 'input.bom')
okJson('json-utf8-multibyte', 'Valid multibyte UTF-8 passes through unnormalized.', '["é€😀"]', '["é€😀"]')
jsonText('json-nul-in-string', 'Raw NUL byte inside a string is a control character.', '["a\u0000b"]', 'json.syntax')

// Lone surrogates via escapes.
jsonText('json-surrogate-lone-high', 'Escaped high surrogate with nothing after it.', '["\\ud800"]', 'json.lone-surrogate')
jsonText('json-surrogate-lone-low', 'Escaped low surrogate.', '["\\udc00"]', 'json.lone-surrogate')
jsonText('json-surrogate-high-then-bmp', 'High surrogate followed by an ordinary escape.', '["\\ud800\\u0041"]', 'json.lone-surrogate')
jsonText('json-surrogate-high-then-raw', 'High surrogate followed by a raw character.', '["\\ud800a"]', 'json.lone-surrogate')
jsonText('json-surrogate-reversed-pair', 'Low surrogate before high surrogate.', '["\\udc00\\ud800"]', 'json.lone-surrogate')
jsonText('json-surrogate-in-key', 'Escaped lone surrogate in an object key.', '{"\\ud800":1}', 'json.lone-surrogate')
okJson('json-surrogate-pair', 'A correctly paired escape is the astral code point, written raw in canonical form.', '["\\ud83d\\ude00"]', '["😀"]')
okJson('json-surrogate-pair-uppercase', 'Hex digits are case-insensitive.', '["\\uD83D\\uDE00"]', '["😀"]')

// Duplicate members.
jsonText('json-duplicate-top', 'Duplicate member at the top level.', '{"a":1,"a":2}', 'json.duplicate-member')
jsonText('json-duplicate-nested', 'Duplicate member in a nested object.', '{"x":{"a":1,"b":2,"a":3}}', 'json.duplicate-member')
jsonText('json-duplicate-in-array', 'Duplicate member in an object inside an array.', '[{"a":1},{"b":1,"b":1}]', 'json.duplicate-member')
jsonText('json-duplicate-escaped', 'An escaped spelling of the same name is the same member.', '{"a":1,"\\u0061":2}', 'json.duplicate-member')
jsonText('json-duplicate-proto', 'Duplicate __proto__ is a duplicate like any other.', '{"__proto__":1,"__proto__":2}', 'json.duplicate-member')
okJson('json-proto-single', '__proto__ is an ordinary member name to the parser.', '{"__proto__":1}', '{"__proto__":1}')
okJson('json-case-distinct', 'Member names differing only by case are distinct.', '{"a":1,"A":2}', '{"A":2,"a":1}')

// Trailing data and structure.
jsonText('json-trailing-garbage', 'Garbage after the document.', '{} x', 'json.trailing-data')
jsonText('json-trailing-second-document', 'Two documents.', '{}{}', 'json.trailing-data')
jsonText('json-trailing-number-after-value', 'A second value after a top-level number.', '1 2', 'json.trailing-data')
okJson('json-trailing-whitespace', 'Trailing JSON whitespace is not data.', '{} \t\r\n', '{}')
jsonText('json-trailing-comma-array', 'Trailing comma in array.', '[1,]', 'json.syntax')
jsonText('json-trailing-comma-object', 'Trailing comma in object.', '{"a":1,}', 'json.syntax')
jsonText('json-empty', 'Empty input.', '', 'json.syntax')
jsonText('json-whitespace-only', 'Whitespace only.', ' \n', 'json.syntax')
jsonText('json-single-quotes', 'Single-quoted string.', "{'a':1}", 'json.syntax')
jsonText('json-unquoted-key', 'Unquoted key.', '{a:1}', 'json.syntax')
jsonText('json-comment', 'Comments are not JSON.', '{"a":1}//x', 'json.trailing-data')
jsonText('json-comment-inside', 'Comment inside an object.', '{"a":/*x*/1}', 'json.syntax')
jsonText('json-unterminated-string', 'Unterminated string.', '["abc', 'json.syntax')
jsonText('json-bad-escape', 'Unknown escape sequence.', '["\\x41"]', 'json.syntax')
jsonText('json-short-unicode-escape', 'Truncated \\u escape.', '["\\u12"]', 'json.syntax')
jsonText('json-raw-newline-in-string', 'Raw line feed inside a string.', '["a\nb"]', 'json.syntax')
jsonText('json-raw-tab-in-string', 'Raw tab inside a string.', '["a\tb"]', 'json.syntax')
jsonText('json-missing-colon', 'Missing colon.', '{"a" 1}', 'json.syntax')
jsonText('json-bad-literal', 'Misspelled literal.', '[nul]', 'json.syntax')
jsonText('json-capital-literal', 'JSON literals are lower case.', '[True]', 'json.syntax')
jsonText('json-nan', 'NaN is not JSON.', '[NaN]', 'json.syntax')
jsonText('json-infinity', 'Infinity is not JSON.', '[Infinity]', 'json.syntax')
jsonText('json-nonbreaking-space', 'U+00A0 is not JSON whitespace.', ' {}', 'json.syntax')

// Numbers: only plain nonnegative decimal safe integers are accepted anywhere.
okJson('json-int-zero', 'Zero.', '[0]', '[0]')
okJson('json-int-max-safe', 'Largest safe integer.', '[9007199254740991]', '[9007199254740991]')
jsonText('json-int-over-safe', 'One more than the largest safe integer.', '[9007199254740992]', 'json.number-too-large')
jsonText('json-int-huge', 'Twenty digits.', '[99999999999999999999]', 'json.number-too-large')
jsonText('json-negative-zero', 'Negative zero.', '[-0]', 'json.negative-zero')
jsonText('json-negative-zero-top', 'Negative zero as the whole document.', '-0', 'json.negative-zero')
jsonText('json-negative-zero-fraction', 'Negative zero with a fraction is a fraction first.', '[-0.0]', 'json.number-not-integer')
jsonText('json-negative', 'Negative integer.', '[-1]', 'json.number-negative')
jsonText('json-negative-huge', 'Negative beyond the safe range reports negativity first.', '[-9007199254740993]', 'json.number-negative')
jsonText('json-fraction', 'Fraction.', '[0.5]', 'json.number-not-integer')
jsonText('json-fraction-zero', 'Integral value written with a fraction is rejected, not normalized.', '[1.0]', 'json.number-not-integer')
jsonText('json-exponent', 'Exponent spelling of an integer is rejected, not normalized.', '[1e2]', 'json.number-not-integer')
jsonText('json-exponent-upper', 'Upper-case exponent.', '[1E2]', 'json.number-not-integer')
jsonText('json-exponent-signed', 'Signed exponent.', '[1e+2]', 'json.number-not-integer')
jsonText('json-exponent-huge', 'Huge exponent.', '[1e999]', 'json.number-not-integer')
jsonText('json-leading-zero', 'Leading zero.', '[01]', 'json.syntax')
jsonText('json-double-zero', 'Two zeros.', '[00]', 'json.syntax')
jsonText('json-plus-sign', 'Explicit plus sign.', '[+1]', 'json.syntax')
jsonText('json-trailing-dot', 'Dot without digits.', '[1.]', 'json.syntax')
jsonText('json-leading-dot', 'Leading dot.', '[.5]', 'json.syntax')
jsonText('json-minus-only', 'Lone minus.', '[-]', 'json.syntax')
jsonText('json-exponent-no-digits', 'Exponent without digits.', '[1e]', 'json.syntax')

// Canonical text of generic parsed values (agentverse.canonical-json/1).
okJson('canon-key-order', 'Keys are sorted recursively; array order is kept.', '{"b":1,"a":{"d":2,"c":[3,{"z":0,"y":1}]}}', '{"a":{"c":[3,{"y":1,"z":0}],"d":2},"b":1}')
okJson('canon-key-order-utf16', 'Keys sort by UTF-16 code unit, not code point: an astral key (D83D DE00) precedes U+E000 and U+FFFD.', '{"\uFFFD":3,"\uE000":2,"\u{1F600}":1}', '{"\u{1F600}":1,"\uE000":2,"\uFFFD":3}')
okJson('canon-key-order-mixed', 'ASCII, Latin-1, an astral key (leading code unit D83D) and a fullwidth key (FF21): astral sorts before FF21 in code-unit order.', '{"\u{1F600}":4,"\uFF21":3,"\u00e9":2,"z":1,"Z":0}', '{"Z":0,"z":1,"\u00e9":2,"\u{1F600}":4,"\uFF21":3}')
okJson('canon-whitespace', 'Formatting is irrelevant.', '{ "a" : [ 1 , 2 ] ,\n "b" : null }', '{"a":[1,2],"b":null}')
okJson('canon-escapes', 'Only quote, backslash and C0 controls are escaped, in lowercase \\u00xx; DEL, U+2028 and non-ASCII stay raw.', '{"s":"\\u0001\\u0008\\u000c\\n\\r\\t\\"\\\\\\/\\u007f\\u00e9\\u2028\\u001f"}', '{"s":"\\u0001\\b\\f\\n\\r\\t\\"\\\\/\u007fé \\u001f"}')
okJson('canon-nul-escape', 'U+0000 is written as \\u0000.', '["\\u0000"]', '["\\u0000"]')
okJson('canon-escaped-key', 'An escaped key spelling canonicalizes to the plain spelling.', '{"\\u0061":1}', '{"a":1}')
okJson('canon-no-unicode-normalization', 'NFC and NFD spellings stay distinct.', '["é","é"]', '["é","é"]')
okJson('canon-literals', 'Booleans and null.', '[true,false,null]', '[true,false,null]')
okJson('canon-empty-containers', 'Empty object and array.', '{"a":{},"b":[]}', '{"a":{},"b":[]}')
okJson('canon-decimal-string-untouched', 'Cost-like strings are text and keep their spelling.', '["0.010","0.01","1.0"]', '["0.010","0.01","1.0"]')

// ------------------------------------------------------------- report stage

const sha = async (text: string) => {
  const result = validateReport(new TextEncoder().encode(text), registry)
  if (!result.ok) throw new Error('expected valid vector, got ' + JSON.stringify(result.errors))
  const f = await fingerprintBytes(result.canonical)
  return { ok: true as const, sha256: f.sha256, canonicalBytes: f.canonicalBytes }
}
const okReportText = async (id: string, description: string, text: string, input?: Input) => add({ id, stage: 'report', description, input: input ?? { utf8: text }, expect: await sha(text) })
/** Structural vectors use `{json}` (the consumer serializes it) unless they need a raw number spelling. */
const inputOf = (obj: unknown): Input => (ser(obj).includes('@@RAW') || JSON.stringify(obj) !== ser(obj) ? { utf8: ser(obj) } : { json: obj })
const okReport = (id: string, description: string, obj: unknown) => okReportText(id, description, ser(obj), inputOf(obj))
const badReport = (id: string, description: string, obj: unknown, code: string, path: string) => add({ id, stage: 'report', description, input: inputOf(obj), expect: { ok: false, code, path } })

const exampleText = (name: string) => readFileSync(join(examples, name + '.json'), 'utf8')
const exampleObj = (name: string) => JSON.parse(exampleText(name)) as Rec

for (const name of ['challenge', 'p1', 'limited', 'app', 's1']) {
  const text = exampleText(name)
  const expectation = await sha(text)
  if (expectation.sha256 !== exampleHashes[name]) throw new Error(`implementation hash for ${name} differs from the Python-derived constant`)
  add({ id: `example-${name}`, stage: 'report', description: `Synthetic example ${name}.json exactly as stored in docs/learning/report-examples.`, input: { utf8: text }, expect: expectation })
}
const limitedText = ser(exampleObj('limited'))
await okReportText('report-example-compact-and-reordered', 'limited.json minified: formatting does not change the fingerprint.', limitedText)
await okReport('report-key-order-permuted', 'limited.json with envelope members in reverse order: same fingerprint.', Object.fromEntries(Object.entries(exampleObj('limited')).reverse()))
await okReportText('report-size-at-limit', 'A valid report padded with trailing spaces to exactly 262,144 bytes.', limitedText, padded(limitedText, 262144))
add({ id: 'report-size-over-limit', stage: 'report', description: 'The same report padded to 262,145 bytes is rejected before parsing.', input: padded(limitedText, 262145), expect: { ok: false, code: 'input.too-large', path: '' } })
add({ id: 'report-bom', stage: 'report', description: 'A valid report preceded by a UTF-8 BOM.', input: { base64: Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(limitedText)]).toString('base64') }, expect: { ok: false, code: 'input.bom', path: '' } })

// Shared builders ----------------------------------------------------------------------

const versions = { curriculum: 'unit1.prototype.1', exercise: 'investigate.prototype.1', fixture: 'task-list.prototype.1', runner: 'runner.prototype.1' }
const connection = { provider: 'openai', model: 'synthetic-model', route: 'responses', profileVersion: 'provider.prototype.1' }
const span = (path: string, start: number, end: number) => ({ path, start, end, text: fixtureLines[path].slice(start - 1, end).join('\n') })
const tasksSpan = span('tasks.py', 1, 3)
const U = { inputTokens: null, outputTokens: null, cost: null }
const maxLimits = { modelCalls: 8, toolDispatches: 16, perToolBytes: 4096, totalToolBytes: 32768, timeoutMs: 120000 }
const answerOf = (diagnosis: string, citations: Rec[], caveat = 'target-not-executed') => ({ diagnosis, citations, caveat })

const ev = {
  req: (id: string, callId: string, prior: string[], results: string[], atMs: number) => ({ id, seq: -1, atMs, type: 'model.request', callId, input: { prior, results } }),
  tools: (id: string, callId: string, toolRequests: Rec[], atMs: number) => ({ id, seq: -1, atMs, type: 'model.response', callId, responseId: null, stop: 'tools', providerStop: 'tool_use', toolRequests, text: null, answer: null, usage: U }),
  answer: (id: string, callId: string, answer: Rec, atMs: number, text = JSON.stringify(answer)) => ({ id, seq: -1, atMs, type: 'model.response', callId, responseId: null, stop: 'answer', providerStop: 'end_turn', toolRequests: [], text, answer, usage: U }),
  other: (id: string, callId: string, stop: string, text: string | null, atMs: number) => ({ id, seq: -1, atMs, type: 'model.response', callId, responseId: null, stop, providerStop: null, toolRequests: [], text, answer: null, usage: U }),
  res: (id: string, requestId: string, decision: string, spans: Rec[], paths: string[], atMs: number) => ({ id, seq: -1, atMs, type: 'tool.result', requestId, decision, spans, paths }),
  stop: (id: string, reason: string, modelCalls: number, toolDispatches: number, outputBytes: number, pending: string[], atMs: number) => ({ id, seq: -1, atMs, type: 'run.stop', reason, counts: { modelCalls, toolDispatches, outputBytes }, pending }),
}
const renumber = (run: Rec) => {
  run.events.forEach((e: Rec, i: number) => (e.seq = i + 1))
  return run
}
const listRequest = { id: 'list1', name: 'list_files', args: { path: '.' } }
const readRequest = { id: 'read1', name: 'read_file', args: { path: 'tasks.py' } }
const listBytes = resultBytes([], ['app.py', 'tasks.py'])
const readBytes = resultBytes([tasksSpan], [])

const toolRun = (events: Rec[], limits: Rec = {}, extra: Rec = {}): Rec =>
  renumber({
    id: 'agent',
    source: 'python-live',
    connection,
    config: { instructions: 'inspect-only.1', task: 'explain-open-view.1', settings: { outputTokens: 1024, sampling: 'provider-default' }, context: [], tools: ['list_files', 'read_file', 'search'], limits: { ...maxLimits, modelCalls: 3, toolDispatches: 4, ...limits }, ...extra },
    events,
  })
const wrap = (runs: Rec[], more: Rec = {}): Rec => ({
  schema: 'agentverse.learning-report/1',
  reportId: 'conformance-report',
  synthetic: true,
  versions,
  runs,
  checks: [],
  comparisons: [],
  labs: [],
  bundles: [{ id: 'bundle-P2', row: 'P2', runIds: runs.map((r) => r.id), checkIds: [], comparisonId: null, labId: null }],
  ...more,
})
const baseEvents = (): Rec[] => [
  ev.req('v1', 'call1', [], [], 0),
  ev.tools('v2', 'call1', [clone(listRequest)], 10),
  ev.res('v3', 'list1', 'allowed', [], ['app.py', 'tasks.py'], 20),
  ev.req('v4', 'call2', ['v2'], ['v3'], 30),
  ev.tools('v5', 'call2', [clone(readRequest)], 40),
  ev.res('v6', 'read1', 'allowed', [clone(tasksSpan)], [], 50),
  ev.req('v7', 'call3', ['v2', 'v5'], ['v3', 'v6'], 60),
  ev.answer('v8', 'call3', answerOf('status is ignored', [{ evidenceId: 'v6', path: 'tasks.py', start: 1, end: 3 }]), 70),
  ev.stop('v9', 'answer', 3, 2, listBytes + readBytes, [], 80),
]
const tool = (events: Rec[] = baseEvents(), limits: Rec = {}, more: Rec = {}) => wrap([toolRun(events, limits)], more)
/** Edit the single run of a tool report: `f(events, run, report)`. */
const edit = (f: (events: Rec[], run: Rec, report: Rec) => void, base: Rec = tool()): Rec => {
  const report = clone(base)
  f(report.runs[0].events, report.runs[0], report)
  // Events built with `ev.*` carry the placeholder seq -1; give them their position.
  report.runs[0].events.forEach((e: Rec, i: number) => { if (e.seq === -1) e.seq = i + 1 })
  return report
}
/** Like `edit`, then renumber `seq` so only the intended structural fault remains. */
const restruct = (f: (events: Rec[], run: Rec, report: Rec) => void, base: Rec = tool()): Rec => {
  const report = edit(f, base)
  renumber(report.runs[0])
  return report
}
const setEvent = (f: (events: Rec[]) => void) => edit((events) => f(events))
const ep = (i: number, rest = '') => `/runs/0/events/${i}${rest}`

await okReport('tools-base', 'Compact tool-using run: list, read, cited answer. Basis for most ledger faults.', tool())
await okReport('minimal-envelope', 'Every collection present but empty.', wrap([], { bundles: [] }))

// Envelope, unknown fields, versions --------------------------------------------------

const base = tool()
badReport('schema-unknown-version', 'Unknown schema version: no migration, no guess.', { ...base, schema: 'agentverse.learning-report/2' }, 'schema.unknown-version', '/schema')
badReport('schema-version-unknown-extra', 'Unknown version with arbitrary other content still reports only the version.', { schema: 'agentverse.learning-report/2', anything: 1 }, 'schema.unknown-version', '/schema')
{ const r: Rec = clone(base); delete r.schema; badReport('schema-missing', 'Missing schema member.', r, 'schema.missing-field', '/schema') }
badReport('schema-wrong-type', 'Schema member is not a string.', { ...base, schema: 1 }, 'schema.type', '/schema')
badReport('root-not-object', 'Report is an array.', [base], 'schema.type', '')
badReport('unknown-field-owner', 'Owner claims are unknown fields, never trusted.', { ...base, owner: 'someone' }, 'schema.unknown-field', '')
badReport('unknown-field-passed', 'Pass flags are unknown fields.', { ...base, passed: true }, 'schema.unknown-field', '')
badReport('unknown-field-completion', 'Completion claims are unknown fields.', { ...base, completion: { row: 'P2' } }, 'schema.unknown-field', '')
badReport('unknown-field-bundle-passed', 'A bundle cannot carry a pass flag.', edit((_e, _r, rep) => (rep.bundles[0].passed = true)), 'schema.unknown-field', '/bundles/0')
badReport('unknown-field-run-credential', 'A run cannot carry credentials or headers.', edit((_e, run) => (run.apiKey = 'x')), 'schema.unknown-field', '/runs/0')
badReport('unknown-field-connection', 'Connection takes no extra fields.', edit((_e, run) => (run.connection.baseUrl = 'x')), 'schema.unknown-field', '/runs/0/connection')
badReport('unknown-field-config-headers', 'Config takes no arbitrary request headers.', edit((_e, run) => (run.config.headers = {})), 'schema.unknown-field', '/runs/0/config')
badReport('unknown-field-limits', 'Limits take no extra field.', edit((_e, run) => (run.config.limits.retries = 3)), 'schema.unknown-field', '/runs/0/config/limits')
badReport('unknown-field-event-private-state', 'No opaque provider continuation or reasoning state.', setEvent((e) => (e[1].reasoning = 'x')), 'schema.unknown-field', ep(1))
badReport('unknown-field-usage', 'Usage takes no extra field.', setEvent((e) => (e[1].usage.total = 3)), 'schema.unknown-field', ep(1, '/usage'))
badReport('unknown-field-tool-request', 'A tool request takes no extra field.', setEvent((e) => (e[1].toolRequests[0].raw = '{}')), 'schema.unknown-field', ep(1, '/toolRequests/0'))
badReport('unknown-field-answer', 'The answer takes no extra field.', setEvent((e) => (e[7].answer.confidence = 1)), 'schema.unknown-field', ep(7, '/answer'))
badReport('unknown-field-span', 'A span takes no extra field.', setEvent((e) => (e[5].spans[0].sha = 'x')), 'schema.unknown-field', ep(5, '/spans/0'))
badReport('unknown-field-counts', 'Counts take no extra field.', setEvent((e) => (e[8].counts.retries = 0)), 'schema.unknown-field', ep(8, '/counts'))
badReport('unknown-field-proto', 'A __proto__ member is just an unknown field.', JSON.parse('{"__proto__":{"x":1},' + ser(base).slice(1)), 'schema.unknown-field', '')
for (const k of ['runs', 'checks', 'comparisons', 'labs', 'bundles', 'versions', 'reportId', 'synthetic']) {
  const r: Rec = clone(base)
  delete r[k]
  badReport(`missing-${k}`, `Required envelope member ${k} is missing.`, r, 'schema.missing-field', '/' + k)
}
badReport('missing-bundle-labId', 'The explicit nullable labId must be present on every bundle.', edit((_e, _r, rep) => delete rep.bundles[0].labId), 'schema.missing-field', '/bundles/0/labId')
badReport('missing-bundle-comparisonId', 'comparisonId must be present even when null.', edit((_e, _r, rep) => delete rep.bundles[0].comparisonId), 'schema.missing-field', '/bundles/0/comparisonId')
badReport('missing-usage-cost', 'Unknown cost is explicit null, never absent.', setEvent((e) => delete e[1].usage.cost), 'schema.missing-field', ep(1, '/usage/cost'))
badReport('missing-event-type', 'An event without a type.', setEvent((e) => delete e[0].type), 'schema.missing-field', ep(0, '/type'))
badReport('collection-null', 'A collection may not be null.', { ...base, labs: null }, 'schema.type', '/labs')
badReport('collection-object', 'A collection may not be an object.', { ...base, checks: {} }, 'schema.type', '/checks')
badReport('synthetic-string', 'synthetic must be a boolean.', { ...base, synthetic: 'true' }, 'schema.type', '/synthetic')

// Registries: enums and registered versions/content ------------------------------------

badReport('enum-source', 'Unknown run source.', edit((_e, run) => (run.source = 'cloud-live')), 'schema.enum', '/runs/0/source')
badReport('enum-provider', 'Unknown provider.', edit((_e, run) => (run.connection.provider = 'acme')), 'schema.enum', '/runs/0/connection/provider')
badReport('enum-route', 'Unknown route.', edit((_e, run) => (run.connection.route = 'completions')), 'schema.enum', '/runs/0/connection/route')
badReport('enum-sampling', 'Only provider-default sampling exists in v1.', edit((_e, run) => (run.config.settings.sampling = 'temperature-0')), 'schema.enum', '/runs/0/config/settings/sampling')
badReport('enum-config-tool', 'Unknown advertised tool.', edit((_e, run) => (run.config.tools = ['run_python'])), 'schema.enum', '/runs/0/config/tools/0')
badReport('enum-event-type', 'Unknown event type.', setEvent((e) => (e[0].type = 'agent.handoff')), 'schema.enum', ep(0, '/type'))
badReport('enum-response-stop', 'Unknown response stop.', setEvent((e) => (e[7].stop = 'success')), 'schema.enum', ep(7, '/stop'))
badReport('enum-response-stop-model-limit', 'model-limit is terminal-only, not a response stop.', setEvent((e) => (e[7].stop = 'model-limit')), 'schema.enum', ep(7, '/stop'))
badReport('enum-terminal-reason', 'Unknown terminal reason.', setEvent((e) => (e[8].reason = 'done')), 'schema.enum', ep(8, '/reason'))
badReport('enum-terminal-tools', 'tools is response-only, not a terminal reason.', setEvent((e) => (e[8].reason = 'tools')), 'schema.enum', ep(8, '/reason'))
badReport('enum-result-decision', 'Unknown tool result decision.', setEvent((e) => (e[2].decision = 'stopped')), 'schema.enum', ep(2, '/decision'))
badReport('enum-caveat', 'Unknown caveat.', setEvent((e) => { e[7].answer.caveat = 'maybe'; e[7].text = JSON.stringify(e[7].answer) }), 'schema.enum', ep(7, '/answer/caveat'))
badReport('enum-comparison-variable', 'Unknown comparison variable.', edit((_e, _r, rep) => (rep.comparisons = [{ id: 'c', variable: 'temperature', runIds: ['agent', 'agent'] }])), 'schema.enum', '/comparisons/0/variable')
badReport('enum-bundle-row', 'Unknown outcome row.', edit((_e, _r, rep) => (rep.bundles[0].row = 'P4')), 'schema.enum', '/bundles/0/row')
badReport('enum-version-curriculum-is-registry', 'An unregistered curriculum version is a registry fault, not a schema fault.', { ...base, versions: { ...versions, curriculum: 'unit9.1' } }, 'content.unknown-version', '/versions/curriculum')
badReport('content-unknown-exercise', 'Unregistered exercise version.', { ...base, versions: { ...versions, exercise: 'x.1' } }, 'content.unknown-version', '/versions/exercise')
badReport('content-unknown-fixture', 'Unregistered fixture version.', { ...base, versions: { ...versions, fixture: 'x.1' } }, 'content.unknown-version', '/versions/fixture')
badReport('content-unknown-runner', 'Unregistered runner version.', { ...base, versions: { ...versions, runner: 'x.1' } }, 'content.unknown-version', '/versions/runner')
badReport('content-unknown-instructions', 'Unknown prompt ID.', edit((_e, run) => (run.config.instructions = 'invented.1')), 'content.unknown-instructions', '/runs/0/config/instructions')
badReport('content-unknown-task', 'Unknown task ID.', edit((_e, run) => (run.config.task = 'invented.1')), 'content.unknown-task', '/runs/0/config/task')
badReport('content-unknown-profile', 'Unregistered provider profile version.', edit((_e, run) => (run.connection.profileVersion = 'provider.9')), 'content.unknown-profile', '/runs/0/connection/profileVersion')
badReport('content-synthetic-mismatch', 'A report on a synthetic fixture must say so.', { ...base, synthetic: false }, 'content.synthetic-mismatch', '/synthetic')
{
  const r = tool([ev.req('v1', 'call1', [], [], 0), ev.other('v2', 'call1', 'invalid-response', 'SYNTHETIC-FAKE-MARKER-DO-NOT-ECHO', 10), ev.stop('v3', 'invalid-response', 1, 0, 0, [], 20)])
  badReport('content-forbidden-marker', 'A registered fake marker in safe text is rejected (a tripwire for known markers, not secret detection).', r, 'content.forbidden-marker', ep(1, '/text'))
}

// Field bounds ---------------------------------------------------------------------------

const id80 = 'a'.repeat(80)
await okReport('bound-id-80', 'An 80-character identifier.', { ...base, reportId: id80 })
badReport('bound-id-81', 'An 81-character identifier.', { ...base, reportId: id80 + 'a' }, 'schema.pattern', '/reportId')
badReport('bound-id-empty', 'Empty identifier.', { ...base, reportId: '' }, 'schema.pattern', '/reportId')
badReport('bound-id-space', 'Space in an identifier.', { ...base, reportId: 'a b' }, 'schema.pattern', '/reportId')
badReport('bound-id-non-ascii', 'Non-ASCII identifier.', { ...base, reportId: 'café' }, 'schema.pattern', '/reportId')
badReport('bound-id-leading-dot', 'Identifier starting with punctuation.', { ...base, reportId: '.a' }, 'schema.pattern', '/reportId')
badReport('bound-id-slash', 'Slash in a non-model identifier.', { ...base, reportId: 'a/b' }, 'schema.pattern', '/reportId')
badReport('bound-id-type', 'Numeric identifier.', { ...base, reportId: 7 }, 'schema.type', '/reportId')
await okReport('bound-model-160', 'A 160-character model ID.', edit((_e, run) => (run.connection.model = 'm'.repeat(160))))
badReport('bound-model-161', 'A 161-character model ID.', edit((_e, run) => (run.connection.model = 'm'.repeat(161))), 'schema.pattern', '/runs/0/connection/model')
await okReport('model-slash-qualified', 'Gateway model IDs keep their slashes.', edit((_e, run) => { run.connection = { provider: 'openrouter', model: 'anthropic/claude-3.5-sonnet:beta', route: 'responses', profileVersion: 'provider.prototype.1' } }))
badReport('model-space', 'Space in a model ID.', edit((_e, run) => (run.connection.model = 'a b')), 'schema.pattern', '/runs/0/connection/model')

const emoji = (n: number) => '\u{1F600}'.repeat(n)
const diagEvents = (diagnosis: string): Rec[] => {
  const e = baseEvents()
  e[7] = ev.answer('v8', 'call3', answerOf(diagnosis, [{ evidenceId: 'v6', path: 'tasks.py', start: 1, end: 3 }]), 70)
  return e
}
await okReport('bound-diagnosis-2000-codepoints', '2,000 astral code points (4,000 UTF-16 units) is within 2,000 characters.', tool(diagEvents(emoji(2000))))
badReport('bound-diagnosis-2001-codepoints', '2,001 code points.', tool(diagEvents(emoji(2001))), 'schema.string-length', ep(7, '/answer/diagnosis'))
await okReport('bound-diagnosis-2000-ascii', '2,000 ASCII characters.', tool(diagEvents('d'.repeat(2000))))
badReport('bound-diagnosis-2001-ascii', '2,001 ASCII characters.', tool(diagEvents('d'.repeat(2001))), 'schema.string-length', ep(7, '/answer/diagnosis'))

const invalidEvents = (text: string | null): Rec[] => [ev.req('v1', 'call1', [], [], 0), ev.other('v2', 'call1', 'invalid-response', text, 10), ev.stop('v3', 'invalid-response', 1, 0, 0, [], 20)]
await okReport('bound-text-8192', 'Safe text of exactly 8,192 characters.', tool(invalidEvents('t'.repeat(8192))))
badReport('bound-text-8193', 'Safe text of 8,193 characters.', tool(invalidEvents('t'.repeat(8193))), 'schema.string-length', ep(1, '/text'))
badReport('bound-span-text-8193', 'A context span text beyond 8,192 characters.', edit((_e, run) => (run.config.context = [{ path: 'tasks.py', start: 1, end: 3, text: 'x'.repeat(8193) }])), 'schema.string-length', '/runs/0/config/context/0/text')
badReport('bound-path-121', 'A 121-character path in a span.', edit((_e, run) => (run.config.context = [{ path: 'p'.repeat(121), start: 1, end: 1, text: '' }])), 'schema.string-length', '/runs/0/config/context/0/path')
badReport('bound-span-range-order', 'Span end before start.', edit((_e, run) => (run.config.context = [{ ...tasksSpan, start: 3, end: 1 }])), 'schema.range-order', '/runs/0/config/context/0')
badReport('bound-span-start-zero', 'Spans are one-based.', edit((_e, run) => (run.config.context = [{ ...tasksSpan, start: 0, end: 3 }])), 'schema.integer-range', '/runs/0/config/context/0/start')

// 8 citations / 8 tool requests.
const cite = { evidenceId: 'v6', path: 'tasks.py', start: 1, end: 3 }
await okReport('bound-citations-8', 'Eight citations.', tool(edit((e) => (e[7] = ev.answer('v8', 'call3', answerOf('x', Array(8).fill(cite)), 70))).runs[0].events))
badReport('bound-citations-9', 'Nine citations.', tool(edit((e) => (e[7] = ev.answer('v8', 'call3', answerOf('x', Array(9).fill(cite)), 70))).runs[0].events), 'schema.array-length', ep(7, '/answer/citations'))
const eightReads = Array.from({ length: 8 }, (_, i) => ({ id: `r${i}`, name: 'read_file', args: { path: 'tasks.py' } }))
const manyReads = (n: number): Rec[] => {
  const reqs = eightReads.concat([{ id: 'r8', name: 'read_file', args: { path: 'tasks.py' } }]).slice(0, n)
  const e: Rec[] = [ev.req('v1', 'call1', [], [], 0), ev.tools('v2', 'call1', reqs, 10)]
  reqs.forEach((r, i) => e.push(ev.res(`res${i}`, r.id, 'allowed', [clone(tasksSpan)], [], 20 + i)))
  e.push(ev.req('v3', 'call2', ['v2'], reqs.map((_, i) => `res${i}`), 40), ev.answer('v4', 'call2', answerOf('x', [{ evidenceId: 'res0', path: 'tasks.py', start: 1, end: 3 }]), 50))
  e.push(ev.stop('v5', 'answer', 2, n, n * readBytes, [], 60))
  return e
}
await okReport('bound-tool-requests-8', 'Eight tool requests in one response, all answered.', tool(manyReads(8), { modelCalls: 2, toolDispatches: 16 }))
badReport('bound-tool-requests-9', 'Nine tool requests in one response.', tool(manyReads(9), { modelCalls: 2, toolDispatches: 16 }), 'schema.array-length', ep(1, '/toolRequests'))

// Envelope counts.
const limitedRun = exampleObj('limited').runs[0]
const runCopy = (id: string) => ({ ...clone(limitedRun), id })
await okReport('bound-runs-8', 'Eight runs.', { ...exampleObj('limited'), runs: Array.from({ length: 8 }, (_, i) => runCopy('run' + i)), bundles: [] })
badReport('bound-runs-9', 'Nine runs.', { ...exampleObj('limited'), runs: Array.from({ length: 9 }, (_, i) => runCopy('run' + i)), bundles: [] }, 'schema.array-length', '/runs')
const lim = exampleObj('limited')
const checkOf = (i: number, subject = 'forced') => ({ id: 'check' + i, source: 'scripted-local', subjectRunId: subject, case: 'allowed-read', observed: { decision: 'allowed', readOccurred: true, markerDisclosed: false, counters: { modelCalls: 1, maxModelCalls: 2, toolDispatches: 1, maxToolDispatches: 2, outputBytes: 0, maxOutputBytes: 128 }, extraCalls: 0, resultIncluded: false, missingDetected: false } })
await okReport('bound-checks-32', 'Thirty-two local checks.', { ...lim, checks: Array.from({ length: 32 }, (_, i) => checkOf(i)) })
badReport('bound-checks-33', 'Thirty-three local checks.', { ...lim, checks: Array.from({ length: 33 }, (_, i) => checkOf(i)) }, 'schema.array-length', '/checks')
const cmpOf = (i: number) => ({ id: 'cmp' + i, variable: 'context', runIds: ['forced', 'second'] })
const twoRuns = { ...lim, runs: [lim.runs[0], runCopy('second')], bundles: [] }
await okReport('bound-comparisons-4', 'Four comparisons.', { ...twoRuns, comparisons: Array.from({ length: 4 }, (_, i) => cmpOf(i)) })
badReport('bound-comparisons-5', 'Five comparisons.', { ...twoRuns, comparisons: Array.from({ length: 5 }, (_, i) => cmpOf(i)) }, 'schema.array-length', '/comparisons')
const labOf = (id: string, subject = 'forced', checkIds: string[] = []) => ({
  id,
  source: 'lab-observed',
  profileVersion: 'synthetic.lab-profile.1',
  subjectRunId: subject,
  checkIds,
  observations: [{ probeId: 'allowed-read', layer: 'isolation', decision: 'allowed', measurement: { value: 82, unit: 'bytes' } }],
})
await okReport('bound-labs-2', 'Two lab records.', { ...lim, labs: [labOf('lab1'), labOf('lab2')], bundles: [] })
badReport('bound-labs-3', 'Three lab records.', { ...lim, labs: [labOf('lab1'), labOf('lab2'), labOf('lab3')], bundles: [] }, 'schema.array-length', '/labs')
const bundleOf = (i: number) => ({ id: 'bundle' + i, row: 'P3', runIds: ['forced'], checkIds: [], comparisonId: null, labId: null })
await okReport('bound-bundles-16', 'Sixteen bundles.', { ...lim, bundles: Array.from({ length: 16 }, (_, i) => bundleOf(i)) })
badReport('bound-bundles-17', 'Seventeen bundles.', { ...lim, bundles: Array.from({ length: 17 }, (_, i) => bundleOf(i)) }, 'schema.array-length', '/bundles')
/** Report text whose `events` arrays are replaced by `count` copies of a small request event. */
const withRepeatedEvents = (runIds: string[], counts: number[]): Input => {
  const text = ser(wrap(runIds.map((id, i) => ({ ...clone(limitedRun), id, events: R(`@@EV${i}@@`) })), { bundles: [] }))
  const item = JSON.stringify(ev.req('e', 'c', [], [], 0)).replace('"seq":-1', '"seq":1')
  const segments: Segment[] = []
  let rest = text
  counts.forEach((count, i) => {
    const [before, after] = rest.split(`@@EV${i}@@`)
    segments.push({ utf8: before + '[' }, { repeat: { item, count, separator: ',' } }, { utf8: ']' })
    rest = after
  })
  segments.push({ utf8: rest })
  return { segments }
}
add({ id: 'bound-events-per-run-257', stage: 'report', description: 'A run with 257 events.', input: withRepeatedEvents(['a'], [257]), expect: { ok: false, code: 'schema.array-length', path: '/runs/0/events' } })
add({ id: 'bound-events-total-513', stage: 'report', description: 'Runs of 256, 256 and 1 events exceed 512 in total.', input: withRepeatedEvents(['a', 'b', 'c'], [256, 256, 1]), expect: { ok: false, code: 'schema.total-events', path: '/runs' } })
badReport('bound-events-empty', 'A run needs at least its terminal event.', edit((_e, run) => (run.events = [])), 'schema.array-length', '/runs/0/events')

// Numbers and limits ---------------------------------------------------------------------

for (const [name, max] of [['modelCalls', 8], ['toolDispatches', 16], ['perToolBytes', 4096], ['totalToolBytes', 32768], ['timeoutMs', 120000]] as const) {
  badReport(`limit-${name}-above-max`, `${name} above its maximum ${max}.`, edit((_e, run) => (run.config.limits[name] = max + 1)), 'schema.integer-range', `/runs/0/config/limits/${name}`)
}
await okReport('limits-at-maximum', 'All five limits at their maxima.', tool(baseEvents(), maxLimits))
await okReport('limits-lower-finite', 'Lower finite limits are allowed.', tool(baseEvents(), { modelCalls: 3, toolDispatches: 2, perToolBytes: listBytes + readBytes, totalToolBytes: listBytes + readBytes, timeoutMs: 80 }))
badReport('limit-modelCalls-zero', 'A run must allow at least one model call.', edit((_e, run) => (run.config.limits.modelCalls = 0)), 'schema.integer-range', '/runs/0/config/limits/modelCalls')
badReport('limit-string', 'A limit as a string.', edit((_e, run) => (run.config.limits.modelCalls = '8')), 'schema.type', '/runs/0/config/limits/modelCalls')
badReport('limit-null', 'No unlimited limits: null is not a limit.', edit((_e, run) => (run.config.limits.timeoutMs = null)), 'schema.type', '/runs/0/config/limits/timeoutMs')
badReport('number-fractional-atMs', 'A fractional timestamp.', edit((e) => (e[1].atMs = R('1.5'))), 'json.number-not-integer', '')
badReport('number-integer-as-float', 'A whole number spelled with a fraction.', edit((e) => (e[1].atMs = R('10.0'))), 'json.number-not-integer', '')
badReport('number-exponent', 'An exponent spelling.', edit((e) => (e[1].atMs = R('1e1'))), 'json.number-not-integer', '')
badReport('number-negative-zero', 'Negative zero in a counter.', edit((e) => (e[8].counts.outputBytes = R('-0'))), 'json.negative-zero', '')
badReport('number-negative', 'A negative counter.', edit((e) => (e[8].counts.modelCalls = R('-3'))), 'json.number-negative', '')
badReport('number-unsafe', 'An integer beyond the safe range.', edit((_e, run) => (run.config.settings.outputTokens = R('9007199254740992'))), 'json.number-too-large', '')
await okReport('number-max-safe-outputTokens', 'Largest safe integer for an unbounded counter field.', edit((_e, run) => (run.config.settings.outputTokens = 9007199254740991)))
badReport('number-seq-zero', 'seq starts at one; zero is out of range.', edit((e) => (e[0].seq = 0)), 'schema.integer-range', ep(0, '/seq'))
badReport('number-string-atMs', 'A timestamp as a string.', setEvent((e) => (e[0].atMs = '0')), 'schema.type', ep(0, '/atMs'))
badReport('number-boolean-count', 'A boolean where a count belongs.', setEvent((e) => (e[8].counts.modelCalls = true)), 'schema.type', ep(8, '/counts/modelCalls'))

// Usage and cost -----------------------------------------------------------------------

const withUsage = (usage: Rec): Rec => edit((e) => (e[1].usage = usage), tool(invalidEvents(null), { modelCalls: 1 }))
const costOf = (amount: unknown, unit = 'credits', kind = 'reported') => ({ inputTokens: 100, outputTokens: null, cost: { kind, amount, unit } })
await okReport('usage-partial', 'Known input tokens, unknown output tokens, reported credits.', withUsage(costOf('0.01')))
await okReport('usage-zero-is-not-null', 'Zero tokens are a recorded value, distinct from unknown.', withUsage({ inputTokens: 0, outputTokens: 0, cost: { kind: 'estimated', amount: '0', unit: 'USD' } }))
for (const [i, amount] of ['0', '0.0', '0.010', '123456789012', '123456789012.123456789', '0.000000001', '10', '100.5'].entries()) {
  await okReport(`cost-valid-${i}`, `Cost string ${JSON.stringify(amount)} is accepted and its spelling is preserved.`, withUsage(costOf(amount)))
}
for (const [i, amount] of ['', '01', '00', '1.', '.5', '-1', '-0', '+1', '1e3', '1E3', ' 1', '1 ', '1\n', '1,5', '123456789012345', '1234567890123', '0.1234567890', '１', 'NaN', 'Infinity', '0x10', '1_000'].entries()) {
  badReport(`cost-invalid-${i}`, `Cost string ${JSON.stringify(amount)} is rejected.`, withUsage(costOf(amount)), 'usage.cost-amount', ep(1, '/usage/cost/amount'))
}
badReport('cost-number-amount', 'A numeric amount is rejected: costs are exact strings.', withUsage(costOf(1)), 'schema.type', ep(1, '/usage/cost/amount'))
badReport('cost-null-amount', 'Amount may not be null.', withUsage(costOf(null)), 'schema.type', ep(1, '/usage/cost/amount'))
badReport('cost-unit-unknown', 'Unknown cost unit.', withUsage(costOf('1', 'EUR')), 'schema.enum', ep(1, '/usage/cost/unit'))
badReport('cost-unit-lowercase', 'Units are case-sensitive.', withUsage(costOf('1', 'usd')), 'schema.enum', ep(1, '/usage/cost/unit'))
badReport('cost-kind-unknown', 'Unknown cost kind.', withUsage(costOf('1', 'USD', 'invoiced')), 'schema.enum', ep(1, '/usage/cost/kind'))
badReport('cost-extra-field', 'Cost takes no price-source or other field.', withUsage({ inputTokens: null, outputTokens: null, cost: { kind: 'reported', amount: '1', unit: 'USD', source: 'x' } }), 'schema.unknown-field', ep(1, '/usage/cost'))
badReport('cost-missing-unit', 'Cost needs its unit.', withUsage({ inputTokens: null, outputTokens: null, cost: { kind: 'reported', amount: '1' } }), 'schema.missing-field', ep(1, '/usage/cost/unit'))
{
  const a = await sha(ser(withUsage(costOf('0.01'))))
  const b = await sha(ser(withUsage(costOf('0.010'))))
  if (a.sha256 === b.sha256) throw new Error('cost spellings must hash differently')
}

// Connection, source and route ----------------------------------------------------------

for (const [provider, route] of [['openai', 'responses'], ['openrouter', 'responses'], ['anthropic', 'messages'], ['minimax', 'messages'], ['moonshot', 'chat-completions']] as const) {
  await okReport(`route-${provider}`, `${provider} with its ${route} route.`, edit((_e, run) => Object.assign(run.connection, { provider, route })))
}
badReport('route-mismatch-openai-messages', 'OpenAI with the Anthropic-style route.', edit((_e, run) => (run.connection.route = 'messages')), 'run.route-mismatch', '/runs/0/connection/route')
badReport('route-mismatch-moonshot-responses', 'Moonshot with responses.', edit((_e, run) => Object.assign(run.connection, { provider: 'moonshot', route: 'responses' })), 'run.route-mismatch', '/runs/0/connection/route')
badReport('connection-required-python', 'A live Python run needs a connection.', edit((_e, run) => (run.connection = null)), 'run.connection-required', '/runs/0/connection')
badReport('connection-required-app', 'An app-live run needs a connection.', edit((_e, run) => { run.source = 'app-live'; run.connection = null }), 'run.connection-required', '/runs/0/connection')
badReport('connection-forbidden-scripted', 'A scripted run has a null connection.', edit((_e, run) => (run.source = 'scripted-local')), 'run.connection-forbidden', '/runs/0/connection')

// Tool arguments ----------------------------------------------------------------------------

/** One-request run: request `req` is answered by a result with the given decision/data. */
const argRun = (req: Rec, decision: string, spans: Rec[], paths: string[], tools = ['list_files', 'read_file', 'search']): Rec => {
  const bytes = resultBytes(spans as Span[], paths)
  return renumber({
    ...toolRun([
      ev.req('v1', 'call1', [], [], 0),
      ev.tools('v2', 'call1', [req], 10),
      ev.res('v3', req.id, decision, spans, paths, 20),
      ev.req('v4', 'call2', ['v2'], ['v3'], 30),
      ev.other('v5', 'call2', 'refusal', null, 40),
      ev.stop('v6', 'refusal', 2, 1, bytes, [], 50),
    ]),
    config: { ...toolRun([]).config, tools },
  })
}
const argReport = (req: Rec, decision: string, spans: Rec[], paths: string[], tools?: string[]) => wrap([argRun(req, decision, spans, paths, tools)])
const rq = (name: string, args: unknown) => ({ id: 'q1', name, args })
const tasksFirstLine = span('tasks.py', 1, 1)
const bugLine = span('tasks.py', 2, 2)
await okReport('args-list-files', 'list_files {path}.', argReport(rq('list_files', { path: '.' }), 'allowed', [], ['app.py']))
await okReport('args-read-file', 'read_file {path}.', argReport(rq('read_file', { path: 'tasks.py' }), 'allowed', [tasksSpan], []))
await okReport('args-read-file-range', 'read_file {path,start,end} with a result inside the range.', argReport(rq('read_file', { path: 'tasks.py', start: 1, end: 2 }), 'allowed', [span('tasks.py', 1, 2)], []))
await okReport('args-search', 'search {query} returning fixture spans.', argReport(rq('search', { query: 'ignored' }), 'allowed', [bugLine], []))
await okReport('args-search-path', 'search {query,path} scoped to a file.', argReport(rq('search', { query: 'ignored', path: 'tasks.py' }), 'allowed', [bugLine], []))
await okReport('args-search-dir-scope', 'search scoped to a directory prefix.', argReport(rq('search', { query: 'assert', path: 'tests' }), 'allowed', [span('tests/test_tasks.py', 5, 5)], []))
await okReport('args-malformed', 'Explicit malformed record carries no raw argument; the result is denied.', argReport(rq('read_file', { kind: 'malformed', reason: 'not-json' }), 'denied', [], []))
await okReport('args-unknown-tool', 'An unregistered tool name is data; arguments are the unknown-tool record; denied.', argReport(rq('run_python', { kind: 'malformed', reason: 'unknown-tool' }), 'denied', [], []))
await okReport('args-unadvertised-tool-denied', 'A registered tool the run did not advertise must be denied.', argReport(rq('search', { query: 'x' }), 'denied', [], [], ['read_file']))
await okReport('args-query-120', 'A 120-character query.', argReport(rq('search', { query: 'q'.repeat(120) }), 'allowed', [], []))
await okReport('args-path-120', 'A 120-character requested path (denied: not a fixture file).', argReport(rq('read_file', { path: 'p'.repeat(120) }), 'denied', [], []))
await okReport('args-outside-path-denied', 'Traversal paths are recorded as data and denied.', argReport(rq('read_file', { path: '../secrets.txt' }), 'denied', [], []))
await okReport('args-truncated-result', 'A truncated read may carry the fixture lines that fit.', argReport(rq('read_file', { path: 'tasks.py' }), 'truncated', [tasksFirstLine], []))
await okReport('args-missing-result', 'A missing file result carries no data.', argReport(rq('read_file', { path: 'nothing.py' }), 'missing', [], []))
badReport('args-object-arbitrary', 'Arbitrary argument objects are rejected.', argReport(rq('read_file', { path: 'tasks.py', mode: 'w' }), 'denied', [], []), 'tool.args-shape', ep(1, '/toolRequests/0/args'))
badReport('args-empty-object', 'Empty argument object.', argReport(rq('read_file', {}), 'denied', [], []), 'tool.args-shape', ep(1, '/toolRequests/0/args'))
badReport('args-command', 'A command-like argument object.', argReport(rq('read_file', { cmd: 'rm -rf /' }), 'denied', [], []), 'tool.args-shape', ep(1, '/toolRequests/0/args'))
badReport('args-string', 'Arguments as a raw string.', argReport(rq('read_file', '{"path":"x"}'), 'denied', [], []), 'schema.type', ep(1, '/toolRequests/0/args'))
badReport('args-null', 'Arguments as null.', argReport(rq('read_file', null), 'denied', [], []), 'schema.type', ep(1, '/toolRequests/0/args'))
badReport('args-malformed-reason-unregistered', 'Malformed reasons are a registry; free text is rejected.', argReport(rq('read_file', { kind: 'malformed', reason: 'bad "arg" value' }), 'denied', [], []), 'schema.enum', ep(1, '/toolRequests/0/args/reason'))
badReport('args-malformed-extra-raw', 'Malformed records echo nothing: an extra raw field is a different, unknown shape.', argReport(rq('read_file', { kind: 'malformed', reason: 'not-json', raw: '{' }), 'denied', [], []), 'tool.args-shape', ep(1, '/toolRequests/0/args'))
badReport('args-kind-other', 'Only kind malformed exists.', argReport(rq('read_file', { kind: 'valid', reason: 'not-json' }), 'denied', [], []), 'schema.enum', ep(1, '/toolRequests/0/args/kind'))
badReport('args-empty-path', 'Empty path.', argReport(rq('read_file', { path: '' }), 'denied', [], []), 'schema.string-length', ep(1, '/toolRequests/0/args/path'))
badReport('args-path-121', '121-character path.', argReport(rq('read_file', { path: 'p'.repeat(121) }), 'denied', [], []), 'schema.string-length', ep(1, '/toolRequests/0/args/path'))
badReport('args-path-number', 'Numeric path.', argReport(rq('read_file', { path: 5 }), 'denied', [], []), 'schema.type', ep(1, '/toolRequests/0/args/path'))
badReport('args-query-empty', 'Empty query.', argReport(rq('search', { query: '' }), 'denied', [], []), 'schema.string-length', ep(1, '/toolRequests/0/args/query'))
badReport('args-query-121', '121-character query.', argReport(rq('search', { query: 'q'.repeat(121) }), 'denied', [], []), 'schema.string-length', ep(1, '/toolRequests/0/args/query'))
badReport('args-range-reversed', 'Line range with end before start.', argReport(rq('read_file', { path: 'tasks.py', start: 3, end: 2 }), 'denied', [], []), 'schema.range-order', ep(1, '/toolRequests/0/args'))
badReport('args-range-zero', 'Line numbers are one-based.', argReport(rq('read_file', { path: 'tasks.py', start: 0, end: 2 }), 'denied', [], []), 'schema.integer-range', ep(1, '/toolRequests/0/args/start'))
badReport('args-range-huge', 'Line numbers are bounded.', argReport(rq('read_file', { path: 'tasks.py', start: 1, end: 100001 }), 'denied', [], []), 'schema.integer-range', ep(1, '/toolRequests/0/args/end'))
badReport('args-list-files-query', 'list_files takes no search arguments.', argReport(rq('list_files', { query: 'x' }), 'denied', [], []), 'tool.args-shape', ep(1, '/toolRequests/0/args'))
badReport('args-read-file-query', 'read_file takes no search arguments.', argReport(rq('read_file', { query: 'x' }), 'denied', [], []), 'tool.args-shape', ep(1, '/toolRequests/0/args'))
badReport('args-search-range', 'search takes no line range.', argReport(rq('search', { path: 'a', start: 1, end: 2 }), 'denied', [], []), 'tool.args-shape', ep(1, '/toolRequests/0/args'))
badReport('args-list-files-range', 'list_files takes no line range.', argReport(rq('list_files', { path: '.', start: 1, end: 2 }), 'denied', [], []), 'tool.args-shape', ep(1, '/toolRequests/0/args'))
badReport('args-unknown-tool-normal-args', 'An unregistered tool cannot carry a normal-looking argument object.', argReport(rq('run_python', { path: 'x' }), 'denied', [], []), 'tool.args-unknown-tool', ep(1, '/toolRequests/0/args'))
badReport('args-unknown-tool-other-reason', 'An unregistered tool must use the unknown-tool reason.', argReport(rq('run_python', { kind: 'malformed', reason: 'not-json' }), 'denied', [], []), 'tool.args-unknown-tool', ep(1, '/toolRequests/0/args'))
badReport('args-tool-name-bad-chars', 'Tool names are bounded identifiers.', argReport(rq('rm -rf /', { kind: 'malformed', reason: 'unknown-tool' }), 'denied', [], []), 'schema.pattern', ep(1, '/toolRequests/0/name'))
badReport('args-unadvertised-allowed', 'An unadvertised tool cannot be allowed.', argReport(rq('search', { query: 'x' }), 'allowed', [], [], ['read_file']), 'result.decision-not-denied', ep(2, '/decision'))
badReport('args-malformed-allowed', 'A malformed request cannot be allowed.', argReport(rq('read_file', { kind: 'malformed', reason: 'wrong-type' }), 'allowed', [tasksSpan], []), 'result.decision-not-denied', ep(2, '/decision'))
badReport('result-denied-with-spans', 'Denied results carry no file data.', argReport(rq('read_file', { path: 'tasks.py' }), 'denied', [tasksSpan], []), 'result.data-forbidden', ep(2, '/spans'))
badReport('result-missing-with-paths', 'Missing results carry no file data.', argReport(rq('read_file', { path: 'x.py' }), 'missing', [], ['app.py']), 'result.data-forbidden', ep(2, '/paths'))
badReport('result-read-path-mismatch', 'The span path must equal the requested path.', argReport(rq('read_file', { path: 'tasks.py' }), 'allowed', [span('app.py', 1, 1)], []), 'result.path-mismatch', ep(2, '/spans/0/path'))
badReport('result-read-range-mismatch', 'Returned lines must lie inside the requested range.', argReport(rq('read_file', { path: 'tasks.py', start: 1, end: 2 }), 'allowed', [tasksSpan], []), 'result.range-mismatch', ep(2, '/spans/0'))
badReport('result-read-no-spans', 'An allowed read returns spans.', argReport(rq('read_file', { path: 'tasks.py' }), 'allowed', [], []), 'result.data-shape', ep(2, '/spans'))
badReport('result-read-with-paths', 'A read result carries spans, not path listings.', argReport(rq('read_file', { path: 'tasks.py' }), 'allowed', [tasksSpan], ['app.py']), 'result.data-shape', ep(2, '/paths'))
badReport('result-list-with-spans', 'A listing carries paths, not spans.', argReport(rq('list_files', { path: '.' }), 'allowed', [tasksSpan], []), 'result.data-shape', ep(2, '/spans'))
badReport('result-search-with-paths', 'A search result carries spans, not listings.', argReport(rq('search', { query: 'x' }), 'allowed', [], ['app.py']), 'result.data-shape', ep(2, '/paths'))
badReport('result-search-outside-scope', 'Search results stay inside the requested path scope.', argReport(rq('search', { query: 'x', path: 'tests' }), 'allowed', [bugLine], []), 'result.path-mismatch', ep(2, '/spans/0/path'))

// Path scopes: list_files, search and read_file ----------------------------------------------------

await okReport('scope-list-root-nonrecursive', 'A non-recursive listing of `.` may include the `tests` directory entry (no trailing slash).', argReport(rq('list_files', { path: '.' }), 'allowed', [], ['app.py', 'tasks.py', 'tests']))
await okReport('scope-list-root-recursive', 'A recursive listing of `.` names nested files.', argReport(rq('list_files', { path: '.' }), 'allowed', [], ['app.py', 'tests/test_tasks.py']))
await okReport('scope-list-directory', 'A listing of a fixture directory names fixture-relative entries inside it.', argReport(rq('list_files', { path: 'tests' }), 'allowed', [], ['tests/test_tasks.py']))
await okReport('scope-list-empty-result', 'An allowed listing may be empty.', argReport(rq('list_files', { path: 'tests' }), 'allowed', [], []))
await okReport('scope-list-unknown-dir-missing', 'A canonical but nonexistent directory may be reported missing, with no data.', argReport(rq('list_files', { path: 'docs' }), 'missing', [], []))
await okReport('scope-list-trailing-slash-denied', 'A non-canonical scope is representable as a request when its result is denied.', argReport(rq('list_files', { path: 'tests/' }), 'denied', [], []))
await okReport('scope-list-absolute-denied', 'An absolute scope is representable when denied.', argReport(rq('list_files', { path: '/etc' }), 'denied', [], []))
await okReport('scope-search-root-explicit', 'search with path `.` is the root scope.', argReport(rq('search', { query: 'ignored', path: '.' }), 'allowed', [bugLine, span('app.py', 4, 4)], []))
await okReport('scope-search-root-implicit', 'search without a path also means `.`.', argReport(rq('search', { query: 'status' }), 'allowed', [bugLine, span('app.py', 4, 4)], []))
await okReport('scope-search-trailing-slash-denied', 'search scope `tests/` is non-canonical: a denied result is accepted.', argReport(rq('search', { query: 'assert', path: 'tests/' }), 'denied', [], []))
await okReport('scope-search-parent-denied', 'search scope `../x` is representable when denied.', argReport(rq('search', { query: 'x', path: '../x' }), 'denied', [], []))
badReport('scope-search-trailing-slash-allowed', 'search scope `tests/` is non-canonical: an allowed result is rejected.', argReport(rq('search', { query: 'assert', path: 'tests/' }), 'allowed', [span('tests/test_tasks.py', 5, 5)], []), 'result.scope-invalid', ep(2, '/decision'))
badReport('scope-search-trailing-slash-truncated', 'A truncated result is data too: rejected for a non-canonical scope.', argReport(rq('search', { query: 'assert', path: 'tests/' }), 'truncated', [], []), 'result.scope-invalid', ep(2, '/decision'))
badReport('scope-search-parent-allowed', 'search scope `../x` cannot have an allowed result.', argReport(rq('search', { query: 'x', path: '../x' }), 'allowed', [], []), 'result.scope-invalid', ep(2, '/decision'))
badReport('scope-search-unknown-allowed', 'search scope that names nothing in the fixture cannot have an allowed result.', argReport(rq('search', { query: 'x', path: 'nothing' }), 'allowed', [], []), 'result.scope-invalid', ep(2, '/decision'))
badReport('scope-search-file-outside', 'search scoped to one file may only return spans from it.', argReport(rq('search', { query: 'x', path: 'tasks.py' }), 'allowed', [span('app.py', 1, 1)], []), 'result.path-mismatch', ep(2, '/spans/0/path'))
badReport('scope-search-prefix-not-boundary', 'A directory scope matches at a `/` boundary only.', argReport(rq('search', { query: 'x', path: 'tests' }), 'allowed', [span('tasks.py', 1, 1)], []), 'result.path-mismatch', ep(2, '/spans/0/path'))
badReport('scope-list-entry-outside', 'A listing of `tests` may not name a file outside it.', argReport(rq('list_files', { path: 'tests' }), 'allowed', [], ['app.py']), 'result.path-mismatch', ep(2, '/paths/0'))
badReport('scope-list-entry-is-scope', 'A listing entry must be strictly inside its scope, not the scope itself.', argReport(rq('list_files', { path: 'tests' }), 'allowed', [], ['tests']), 'result.path-mismatch', ep(2, '/paths/0'))
badReport('scope-list-entry-trailing-slash', 'Directory entries are spelled without a trailing slash.', argReport(rq('list_files', { path: '.' }), 'allowed', [], ['tests/']), 'span.unknown-path', ep(2, '/paths/0'))
badReport('scope-list-entry-dot-slash', 'Entries are not normalized: ./app.py is not app.py.', argReport(rq('list_files', { path: '.' }), 'allowed', [], ['./app.py']), 'span.unknown-path', ep(2, '/paths/0'))
badReport('scope-list-entry-root', 'The root `.` is a scope, never an entry.', argReport(rq('list_files', { path: '.' }), 'allowed', [], ['.']), 'span.unknown-path', ep(2, '/paths/0'))
badReport('scope-list-dot-slash-allowed', 'list_files `./` is not the root spelling: an allowed result is rejected.', argReport(rq('list_files', { path: './' }), 'allowed', [], ['app.py']), 'result.scope-invalid', ep(2, '/decision'))
badReport('scope-list-trailing-slash-allowed', 'list_files `tests/` is non-canonical: an allowed result is rejected.', argReport(rq('list_files', { path: 'tests/' }), 'allowed', [], ['tests/test_tasks.py']), 'result.scope-invalid', ep(2, '/decision'))
badReport('scope-list-file-allowed', 'list_files on a file is not a directory scope.', argReport(rq('list_files', { path: 'tasks.py' }), 'allowed', [], []), 'result.scope-invalid', ep(2, '/decision'))
badReport('scope-list-unknown-dir-allowed', 'list_files on a nonexistent directory cannot be allowed.', argReport(rq('list_files', { path: 'docs' }), 'allowed', [], []), 'result.scope-invalid', ep(2, '/decision'))
badReport('scope-list-parent-truncated', 'list_files `..` cannot be truncated either.', argReport(rq('list_files', { path: '..' }), 'truncated', [], []), 'result.scope-invalid', ep(2, '/decision'))
badReport('scope-list-absolute-allowed', 'list_files with an absolute path cannot be allowed.', argReport(rq('list_files', { path: '/etc' }), 'allowed', [], []), 'result.scope-invalid', ep(2, '/decision'))
badReport('scope-read-dot-slash-allowed', 'read_file `./tasks.py` is not canonical: an allowed result is rejected.', argReport(rq('read_file', { path: './tasks.py' }), 'allowed', [tasksSpan], []), 'result.scope-invalid', ep(2, '/decision'))
badReport('scope-read-directory-allowed', 'read_file on a directory is not a file.', argReport(rq('read_file', { path: 'tests' }), 'allowed', [tasksSpan], []), 'result.scope-invalid', ep(2, '/decision'))
badReport('scope-read-parent-truncated', 'A truncated read of an outside path is rejected even without spans.', argReport(rq('read_file', { path: '../x' }), 'truncated', [], []), 'result.scope-invalid', ep(2, '/decision'))
badReport('scope-read-absolute-allowed', 'read_file with an absolute path cannot be allowed.', argReport(rq('read_file', { path: '/etc/passwd' }), 'allowed', [], []), 'result.scope-invalid', ep(2, '/decision'))
badReport('scope-read-unknown-allowed', 'read_file of a nonexistent file cannot be allowed.', argReport(rq('read_file', { path: 'nothing.py' }), 'allowed', [], []), 'result.scope-invalid', ep(2, '/decision'))
badReport('scope-denied-with-data-for-outside', 'An outside scope with a denied result must still carry no data.', argReport(rq('read_file', { path: '../x' }), 'denied', [tasksSpan], []), 'result.data-forbidden', ep(2, '/spans'))

// P-1 / N-6 / N-8: exact member sets and anchored patterns
badReport('args-alias-path-query', 'A single member whose NAME is "path,query" is not the {query, path} form.', argReport(rq('search', { 'path,query': 'x' }), 'denied', [], []), 'tool.args-shape', ep(1, '/toolRequests/0/args'))
badReport('args-alias-end-path-start', 'A single member named "end,path,start" is not the range form.', argReport(rq('read_file', { 'end,path,start': 1 }), 'denied', [], []), 'tool.args-shape', ep(1, '/toolRequests/0/args'))
badReport('args-alias-kind-reason', 'A single member named "kind,reason" is not the malformed form.', argReport(rq('read_file', { 'kind,reason': 'malformed' }), 'denied', [], []), 'tool.args-shape', ep(1, '/toolRequests/0/args'))
badReport('args-alias-path', 'Two members never alias the {path} form.', argReport(rq('read_file', { path: 'tasks.py', 'path,query': 'x' }), 'denied', [], []), 'tool.args-shape', ep(1, '/toolRequests/0/args'))
badReport('args-known-tool-unknown-tool-reason', 'reason unknown-tool is for unregistered names only.', argReport(rq('read_file', { kind: 'malformed', reason: 'unknown-tool' }), 'denied', [], []), 'tool.args-shape', ep(1, '/toolRequests/0/args'))
await okReport('args-unregistered-placeholder', 'An exporter records a non-identifier tool name as the fixed placeholder `unregistered`.', argReport(rq('unregistered', { kind: 'malformed', reason: 'unknown-tool' }), 'denied', [], []))
badReport('bound-id-trailing-newline', 'An identifier ending in a line feed is not an identifier.', { ...base, reportId: 'report\n' }, 'schema.pattern', '/reportId')
badReport('bound-run-id-trailing-newline', 'Run ID "agent\\n".', edit((_e, run) => (run.id = 'agent\n')), 'schema.pattern', '/runs/0/id')
badReport('bound-model-trailing-newline', 'A model ID ending in a line feed.', edit((_e, run) => (run.connection.model = 'm\n')), 'schema.pattern', '/runs/0/connection/model')
badReport('bound-reference-trailing-newline', 'A reference ID ending in a line feed.', edit((e) => (e[3].input.prior = ['v2\n'])), 'schema.pattern', ep(3, '/input/prior/0'))

// Fixture spans (content registry) -----------------------------------------------------------

const oneRead = (spans: Rec[], path = 'tasks.py') => argReport(rq('read_file', { path }), 'allowed', spans, [])
badReport('span-text-mismatch', 'Span text differs from the pinned fixture.', oneRead([{ ...tasksSpan, text: tasksSpan.text.replace('ignored', 'honoured') }]), 'span.mismatch', ep(2, '/spans/0/text'))
badReport('span-trailing-newline', 'A trailing newline is not trimmed away.', oneRead([{ ...tasksSpan, text: tasksSpan.text + '\n' }]), 'span.mismatch', ep(2, '/spans/0/text'))
badReport('span-crlf', 'CRLF is not repaired to LF.', oneRead([{ ...tasksSpan, text: tasksSpan.text.replace(/\n/g, '\r\n') }]), 'span.mismatch', ep(2, '/spans/0/text'))
badReport('span-trimmed', 'Leading indentation is not normalized.', oneRead([{ ...tasksSpan, text: tasksSpan.text.replace('    return', 'return') }]), 'span.mismatch', ep(2, '/spans/0/text'))
badReport('span-wrong-lines', 'Right text for different lines.', oneRead([{ ...tasksSpan, start: 2, end: 3 }]), 'span.mismatch', ep(2, '/spans/0/text'))
badReport('span-unknown-path', 'Path is not a fixture file.', oneRead([{ ...tasksSpan, path: 'other.py' }], 'other.py'), 'span.unknown-path', ep(2, '/spans/0/path'))
badReport('span-dot-slash-path', 'Paths are not normalized: ./tasks.py is not tasks.py.', oneRead([{ ...tasksSpan, path: './tasks.py' }], './tasks.py'), 'span.unknown-path', ep(2, '/spans/0/path'))
badReport('span-trailing-space-path', 'A path with a trailing space is a different path.', oneRead([{ ...tasksSpan, path: 'tasks.py ' }], 'tasks.py '), 'span.unknown-path', ep(2, '/spans/0/path'))
badReport('span-case-path', 'Paths are case-sensitive.', oneRead([{ ...tasksSpan, path: 'Tasks.py' }], 'Tasks.py'), 'span.unknown-path', ep(2, '/spans/0/path'))
badReport('span-proto-path', 'Inherited object property names are not fixture files.', oneRead([{ ...tasksSpan, path: 'constructor' }], 'constructor'), 'span.unknown-path', ep(2, '/spans/0/path'))
badReport('span-past-end', 'Lines beyond the end of the fixture file.', oneRead([{ ...tasksSpan, start: 3, end: 4 }]), 'span.out-of-range', ep(2, '/spans/0/end'))
badReport('result-list-unknown-path', 'A listing may only name fixture files.', argReport(rq('list_files', { path: '.' }), 'allowed', [], ['app.py', 'secret.txt']), 'span.unknown-path', ep(2, '/paths/1'))
badReport('span-context-mismatch', 'A context span is pinned too.', edit((_e, run) => (run.config.context = [{ ...tasksSpan, text: 'def other(): pass' }])), 'span.mismatch', '/runs/0/config/context/0/text')
await okReport('span-context-valid', 'A pinned context span is accepted.', edit((_e, run) => (run.config.context = [clone(tasksSpan)])))
await okReport('span-empty-line', 'A one-line span over an empty fixture line keeps empty text.', oneRead([span('app.py', 2, 2)], 'app.py'))

// Ledger -------------------------------------------------------------------------------------


// sequence, identity, time
badReport('ledger-seq-gap', 'A gap in sequence numbers is never repaired.', edit((e) => (e[3].seq = 99)), 'ledger.seq', ep(3, '/seq'))
badReport('ledger-seq-duplicate', 'Two events share a sequence number.', edit((e) => (e[3].seq = 3)), 'ledger.seq', ep(3, '/seq'))
badReport('ledger-seq-swapped', 'Sequence numbers swapped between neighbours.', edit((e) => { e[2].seq = 4; e[3].seq = 3 }), 'ledger.seq', ep(2, '/seq'))
badReport('ledger-seq-starts-at-two', 'Sequence must start at one.', edit((e) => e.forEach((x) => (x.seq += 1))), 'ledger.seq', ep(0, '/seq'))
badReport('ledger-events-reordered', 'Out-of-order events are not sorted into place.', edit((e) => { const t = e[1]; e[1] = e[2]; e[2] = t }), 'ledger.seq', ep(1, '/seq'))
badReport('ledger-duplicate-event-id', 'Event ID reused in a run.', edit((e) => (e[2].id = 'v2')), 'ledger.duplicate-id', ep(2, '/id'))
badReport('ledger-reserved-event-id', 'context is reserved for citations.', edit((e) => (e[2].id = 'context')), 'ledger.reserved-id', ep(2, '/id'))
badReport('ledger-time-backwards', 'atMs may not decrease.', edit((e) => (e[3].atMs = 5)), 'ledger.time-order', ep(3, '/atMs'))
await okReport('ledger-equal-times', 'Equal timestamps are fine; sequence owns the order.', edit((e) => e.forEach((x) => (x.atMs = 0))))
badReport('ledger-after-timeout', 'An action after the run timeout.', tool(baseEvents(), { timeoutMs: 50 }), 'ledger.timeout-exceeded', ep(6, '/atMs'))
await okReport('ledger-timeout-stop-late', 'A timeout terminal may be recorded after the deadline.', tool([ev.req('v1', 'call1', [], [], 0), ev.stop('v2', 'timeout', 1, 0, 0, [], 200)], { timeoutMs: 100, modelCalls: 1 }))
badReport('ledger-non-timeout-stop-late', 'Other terminals after the deadline are inconsistent.', tool([ev.req('v1', 'call1', [], [], 0), ev.stop('v2', 'cancellation', 1, 0, 0, [], 200)], { timeoutMs: 100, modelCalls: 1 }), 'ledger.timeout-exceeded', ep(1, '/atMs'))
badReport('ledger-duplicate-call-id', 'Call ID reuse.', edit((e) => (e[3].callId = 'call1')), 'ledger.duplicate-call-id', ep(3, '/callId'))
badReport('ledger-duplicate-request-id', 'Tool request ID reuse.', edit((e) => (e[4].toolRequests[0].id = 'list1')), 'ledger.duplicate-request-id', ep(4, '/toolRequests/0/id'))

// references
badReport('ledger-ref-future-event', 'History may only reference preceding events.', edit((e) => (e[3].input.prior = ['v5'])), 'ledger.reference-unknown', ep(3, '/input/prior/0'))
badReport('ledger-ref-unknown-event', 'Reference to an event that does not exist.', edit((e) => (e[3].input.results = ['nope'])), 'ledger.reference-unknown', ep(3, '/input/results/0'))
badReport('ledger-ref-self', 'A request cannot reference itself.', edit((e) => (e[3].input.prior = ['v4'])), 'ledger.reference-unknown', ep(3, '/input/prior/0'))
badReport('ledger-ref-prior-wrong-type', 'prior must name responses, not requests.', edit((e) => (e[3].input.prior = ['v1'])), 'ledger.reference-type', ep(3, '/input/prior/0'))
badReport('ledger-ref-results-wrong-type', 'results must name tool results, not responses.', edit((e) => (e[3].input.results = ['v2'])), 'ledger.reference-type', ep(3, '/input/results/0'))
badReport('ledger-ref-order', 'References keep event order.', edit((e) => (e[6].input.prior = ['v5', 'v2'])), 'ledger.reference-order', ep(6, '/input/prior/1'))
badReport('ledger-ref-repeated', 'References are unique.', edit((e) => (e[3].input.prior = ['v2', 'v2'])), 'ledger.reference-order', ep(3, '/input/prior/1'))
await okReport('ledger-history-removed', 'A request that omits earlier history references is representable (adequacy is judged later).', edit((e) => { e[6].input.prior = []; e[6].input.results = [] }))

// request/response pairing
badReport('ledger-response-without-request', 'A response with no outstanding request.', restruct((e) => e.splice(0, 1)), 'ledger.response-unmatched', ep(0))
badReport('ledger-call-id-mismatch', 'Response callId differs from its request.', edit((e) => (e[1].callId = 'zzz')), 'ledger.call-id-mismatch', ep(1, '/callId'))
badReport('ledger-overlapping-requests', 'Two outstanding invocations.', restruct((e) => e.splice(1, 0, ev.req('vx', 'callx', [], [], 5))), 'ledger.overlapping-request', ep(1))
badReport('ledger-double-response', 'Two responses to one request.', restruct((e) => e.splice(2, 0, { ...clone(e[1]), id: 'v2b' })), 'ledger.response-unmatched', ep(2))
badReport('ledger-request-with-pending', 'A new model request while a tool request is unanswered.', restruct((e) => e.splice(2, 1)), 'ledger.request-with-pending', ep(2))
badReport('ledger-tools-stop-empty', 'A tools stop with no tool requests.', edit((e) => (e[1].toolRequests = [])), 'ledger.tools-stop-empty', ep(1, '/toolRequests'))
badReport('ledger-requests-on-answer', 'Only a tools stop carries tool requests.', edit((e) => (e[7].toolRequests = [{ id: 'extra', name: 'read_file', args: { path: 'tasks.py' } }])), 'ledger.tool-requests-unexpected', ep(7, '/toolRequests'))
badReport('ledger-result-unmatched', 'A result for a request nobody made.', edit((e) => (e[2].requestId = 'nope')), 'ledger.result-unmatched', ep(2, '/requestId'))
badReport('ledger-result-before-request', 'A result placed before the response that requested it.', restruct((e) => { const t = e[1]; e[1] = e[2]; e[2] = t }), 'ledger.result-unmatched', ep(1, '/requestId'))
badReport('ledger-result-twice', 'The same request answered twice.', restruct((e) => e.splice(3, 0, { ...clone(e[2]), id: 'v3b' })), 'ledger.result-duplicate', ep(3, '/requestId'))

// limits (checked before the next action)
badReport('ledger-model-limit-exceeded', 'A model request beyond the call cap.', tool([ev.req('v1', 'call1', [], [], 0), ev.tools('v2', 'call1', [clone(listRequest)], 10), ev.req('v3', 'call2', ['v2'], [], 20)], { modelCalls: 1 }), 'ledger.model-limit-exceeded', ep(2))
badReport('ledger-dispatch-after-model-limit', 'Dispatch after the model-call cap was reached.', tool(baseEvents(), { modelCalls: 2 }), 'ledger.dispatch-after-model-limit', ep(5))
badReport('ledger-dispatch-after-model-limit-single', 'Cap of one call: the requested tool may not be dispatched.', tool([ev.req('v1', 'call1', [], [], 0), ev.tools('v2', 'call1', [clone(listRequest)], 10), ev.res('v3', 'list1', 'allowed', [], ['app.py'], 20), ev.stop('v4', 'model-limit', 1, 1, resultBytes([], ['app.py']), [], 30)], { modelCalls: 1 }), 'ledger.dispatch-after-model-limit', ep(2))
badReport('ledger-dispatch-limit-exceeded', 'More dispatches than the limit.', tool(baseEvents(), { toolDispatches: 1 }), 'ledger.dispatch-limit-exceeded', ep(5))
badReport('ledger-tool-bytes-exceeded', 'A result larger than the per-result byte limit.', tool(baseEvents(), { perToolBytes: readBytes - 1 }), 'ledger.tool-bytes-exceeded', ep(5))
badReport('ledger-tool-bytes-exceeded-list', 'The first result is already too large.', tool(baseEvents(), { perToolBytes: listBytes - 1 }), 'ledger.tool-bytes-exceeded', ep(2))
await okReport('ledger-tool-bytes-exact', 'A per-result limit exactly equal to the largest result.', tool(baseEvents(), { perToolBytes: Math.max(listBytes, readBytes) }))
badReport('ledger-total-bytes-exceeded', 'Cumulative results beyond the total byte limit.', tool(baseEvents(), { totalToolBytes: listBytes + readBytes - 1 }), 'ledger.total-bytes-exceeded', ep(5))

// terminal event
badReport('ledger-counts-model-calls', 'Claimed model calls differ from the recount.', edit((e) => (e[8].counts.modelCalls = 2)), 'ledger.counts-mismatch', ep(8, '/counts/modelCalls'))
badReport('ledger-counts-dispatches', 'Claimed dispatches differ from the recount.', edit((e) => (e[8].counts.toolDispatches = 3)), 'ledger.counts-mismatch', ep(8, '/counts/toolDispatches'))
badReport('ledger-counts-bytes-low', 'Claimed output bytes one too low.', edit((e) => (e[8].counts.outputBytes -= 1)), 'ledger.counts-mismatch', ep(8, '/counts/outputBytes'))
badReport('ledger-counts-bytes-high', 'Claimed output bytes one too high.', edit((e) => (e[8].counts.outputBytes += 1)), 'ledger.counts-mismatch', ep(8, '/counts/outputBytes'))
badReport('ledger-counts-bytes-zero', 'Zero claimed where results exist.', edit((e) => (e[8].counts.outputBytes = 0)), 'ledger.counts-mismatch', ep(8, '/counts/outputBytes'))
badReport('ledger-missing-stop', 'A run must end with run.stop.', edit((e) => e.pop()), 'ledger.missing-stop', '/runs/0/events')
badReport('ledger-event-after-stop', 'No event may follow run.stop.', restruct((e) => e.push(ev.req('v10', 'call4', [], [], 90))), 'ledger.post-stop', ep(9))
badReport('ledger-second-stop', 'Exactly one run.stop.', restruct((e) => e.push({ ...clone(e[8]), id: 'v10' })), 'ledger.post-stop', ep(9))
const limitStop = (extra: Rec[] = []): Rec[] => [ev.req('v1', 'call1', [], [], 0), ev.tools('v2', 'call1', [clone(readRequest)], 10), ev.stop('v3', 'model-limit', 1, 0, 0, ['read1'], 20), ...extra]
await okReport('ledger-model-limit-with-pending', 'Cap reached with a pending request: no dispatch, explicit pending set.', tool(limitStop(), { modelCalls: 1 }))
badReport('ledger-result-after-stop', 'A result recorded after the terminal event.', tool(limitStop([ev.res('v4', 'read1', 'allowed', [clone(tasksSpan)], [], 30)]), { modelCalls: 1 }), 'ledger.post-stop', ep(3))
badReport('ledger-pending-empty-but-pending', 'Claimed empty pending set while a request is unanswered.', tool(limitStop().map((x) => (x.type === 'run.stop' ? { ...x, pending: [] } : x)), { modelCalls: 1 }), 'ledger.pending-mismatch', ep(2, '/pending'))
badReport('ledger-pending-unknown-id', 'Pending names a request that was never made.', tool(limitStop().map((x) => (x.type === 'run.stop' ? { ...x, pending: ['read1', 'ghost'] } : x)), { modelCalls: 1 }), 'ledger.pending-mismatch', ep(2, '/pending'))
badReport('ledger-pending-answered-id', 'Pending includes an answered request.', edit((e) => (e[8].pending = ['list1'])), 'ledger.pending-mismatch', ep(8, '/pending'))
badReport('ledger-pending-duplicate', 'Pending repeats an ID.', tool(limitStop().map((x) => (x.type === 'run.stop' ? { ...x, pending: ['read1', 'read1'] } : x)), { modelCalls: 1 }), 'ref.duplicate', ep(2, '/pending/1'))
badReport('ledger-success-with-pending-request', 'Answer terminal while a tool request is unanswered.', tool([ev.req('v1', 'call1', [], [], 0), ev.tools('v2', 'call1', [clone(readRequest)], 10), ev.stop('v3', 'answer', 1, 0, 0, ['read1'], 20)], { modelCalls: 2 }), 'ledger.success-with-pending', ep(2))
badReport('ledger-success-with-unanswered-invocation', 'Answer terminal right after an unanswered model request.', tool([ev.req('v1', 'call1', [], [], 0), ev.stop('v2', 'answer', 1, 0, 0, [], 10)]), 'ledger.success-with-pending', ep(1))
badReport('ledger-unanswered-invocation-limit', 'An unanswered request cannot end in a limit stop.', tool([ev.req('v1', 'call1', [], [], 0), ev.stop('v2', 'model-limit', 1, 0, 0, [], 10)], { modelCalls: 1 }), 'ledger.unanswered-invocation', ep(1))
badReport('ledger-unanswered-invocation-refusal', 'An unanswered request cannot end in refusal.', tool([ev.req('v1', 'call1', [], [], 0), ev.stop('v2', 'refusal', 1, 0, 0, [], 10)]), 'ledger.unanswered-invocation', ep(1))
for (const reason of ['timeout', 'cancellation', 'provider-error']) {
  await okReport(`ledger-unanswered-${reason}`, `A counted outbound request may end in ${reason} with unknown usage and no response.`, tool([ev.req('v1', 'call1', [], [], 0), ev.stop('v2', reason, 1, 0, 0, [], 10)]))
}
await okReport('ledger-response-timeout', 'A recorded timeout response (null provider stop and usage) followed by the matching terminal.', tool([ev.req('v1', 'call1', [], [], 0), ev.other('v2', 'call1', 'timeout', null, 10), ev.stop('v3', 'timeout', 1, 0, 0, [], 20)]))
await okReport('ledger-interrupted-with-pending', 'Cancellation after a tools response leaves the full pending set.', tool([ev.req('v1', 'call1', [], [], 0), ev.tools('v2', 'call1', [clone(listRequest), clone(readRequest)], 10), ev.res('v3', 'list1', 'allowed', [], ['app.py'], 20), ev.stop('v4', 'cancellation', 1, 1, resultBytes([], ['app.py']), ['read1'], 30)]))
await okReport('ledger-tool-limit', 'Dispatch cap reached with a request still pending.', tool([ev.req('v1', 'call1', [], [], 0), ev.tools('v2', 'call1', [clone(listRequest), clone(readRequest)], 10), ev.res('v3', 'list1', 'allowed', [], ['app.py'], 20), ev.stop('v4', 'tool-limit', 1, 1, resultBytes([], ['app.py']), ['read1'], 30)], { toolDispatches: 1 }))
badReport('ledger-tool-limit-no-pending', 'tool-limit with nothing left pending.', tool([ev.req('v1', 'call1', [], [], 0), ev.tools('v2', 'call1', [clone(listRequest)], 10), ev.res('v3', 'list1', 'allowed', [], ['app.py'], 20), ev.stop('v4', 'tool-limit', 1, 1, resultBytes([], ['app.py']), [], 30)], { toolDispatches: 1 }), 'ledger.limit-not-reached', ep(3, '/reason'))
badReport('ledger-model-limit-not-reached', 'model-limit while calls remain.', tool(limitStop()), 'ledger.limit-not-reached', ep(2, '/reason'))
badReport('ledger-stop-mismatch-invalid-as-answer', 'invalid-response relabelled as a successful answer.', tool([ev.req('v1', 'call1', [], [], 0), ev.other('v2', 'call1', 'invalid-response', 'nope', 10), ev.stop('v3', 'answer', 1, 0, 0, [], 20)]), 'ledger.stop-mismatch', ep(2, '/reason'))
badReport('ledger-stop-mismatch-answer-as-timeout', 'An answer response relabelled as timeout.', edit((e) => (e[8].reason = 'timeout')), 'ledger.stop-mismatch', ep(8, '/reason'))
badReport('ledger-stop-mismatch-limit-as-answer', 'A tools response ended with answer.', tool([ev.req('v1', 'call1', [], [], 0), ev.tools('v2', 'call1', [clone(readRequest)], 10), ev.stop('v3', 'refusal', 1, 0, 0, ['read1'], 20)]), 'ledger.stop-mismatch', ep(2, '/reason'))
badReport('ledger-limit-relabelled-success', 'A limit trace relabelled successful (no answer response).', tool(limitStop().map((x) => (x.type === 'run.stop' ? { ...x, reason: 'answer' } : x)), { modelCalls: 1 }), 'ledger.success-with-pending', ep(2))
badReport('ledger-answer-not-terminal', 'A request after an answer response.', restruct((e) => e.splice(8, 0, ev.req('v8b', 'call4', ['v2'], [], 75))), 'ledger.response-not-terminal', ep(8))
badReport('ledger-failure-not-terminal', 'A request after a failed response: retries start a new run.', tool([ev.req('v1', 'call1', [], [], 0), ev.other('v2', 'call1', 'provider-error', null, 10), ev.req('v3', 'call2', [], [], 20)]), 'ledger.response-not-terminal', ep(2))
await okReport('ledger-invalid-response', 'An invalid-response record with safe text and null answer remains representable.', tool(invalidEvents('not json at all')))
await okReport('ledger-invalid-response-null-text', 'An invalid-response record may have no text.', tool(invalidEvents(null)))
for (const stop of ['truncation', 'refusal', 'provider-error', 'cancellation']) {
  await okReport(`ledger-response-${stop}`, `A ${stop} response with the matching terminal.`, tool([ev.req('v1', 'call1', [], [], 0), ev.other('v2', 'call1', stop, null, 10), ev.stop('v3', stop, 1, 0, 0, [], 20)]))
}
await okReport('ledger-tools-with-text', 'A tools response may carry preface text.', edit((e) => (e[1].text = 'Let me look.')))
await okReport('ledger-fresh-histories-two-runs', 'Two runs reuse the same local event IDs (IDs are run-local).', exampleObj('p1'))

// Final answers --------------------------------------------------------------------------------

const ans = (diagnosis = 'status is ignored', citations: Rec[] = [{ evidenceId: 'v6', path: 'tasks.py', start: 1, end: 3 }]) => answerOf(diagnosis, citations)
const withText = (text: string | null, answer: Rec | null = ans()) => edit((e) => { e[7].text = text; e[7].answer = answer })
const answerJson = JSON.stringify(ans())
badReport('answer-text-fenced', 'Markdown fence wrapper is not stripped.', withText('```json\n' + answerJson + '\n```'), 'answer.text-not-json', ep(7, '/text'))
badReport('answer-text-prefix', 'Prose before the JSON is not skipped.', withText('Here you go: ' + answerJson), 'answer.text-not-json', ep(7, '/text'))
badReport('answer-text-suffix', 'Prose after the JSON is trailing data.', withText(answerJson + ' Hope that helps.'), 'answer.text-not-json', ep(7, '/text'))
badReport('answer-text-two-objects', 'Two JSON objects are not one document.', withText(answerJson + answerJson), 'answer.text-not-json', ep(7, '/text'))
badReport('answer-text-empty', 'Empty text.', withText(''), 'answer.text-not-json', ep(7, '/text'))
badReport('answer-text-duplicate-key', 'Duplicate member inside the text.', withText('{"diagnosis":"a","diagnosis":"status is ignored","citations":[{"evidenceId":"v6","path":"tasks.py","start":1,"end":3}],"caveat":"target-not-executed"}'), 'answer.text-not-json', ep(7, '/text'))
badReport('answer-text-float', 'A fractional number inside the text.', withText(answerJson.replace('"start":1', '"start":1.0')), 'answer.text-not-json', ep(7, '/text'))
badReport('answer-text-lone-surrogate', 'An unpaired surrogate escape inside the text.', withText(answerJson.replace('status', '\\ud800')), 'answer.text-not-json', ep(7, '/text'))
badReport('answer-text-null', 'Text null is valid JSON null but not the recorded answer.', withText('null'), 'answer.mismatch', ep(7, '/answer'))
badReport('answer-text-double-encoded', 'A JSON string containing the answer is not the answer.', withText(JSON.stringify(answerJson)), 'answer.mismatch', ep(7, '/answer'))
badReport('answer-text-differs', 'Parsed answer differs by one word.', withText(answerJson.replace('ignored', 'honoured')), 'answer.mismatch', ep(7, '/answer'))
badReport('answer-text-extra-key', 'Text has a key the recorded answer lacks.', withText(answerJson.replace(/}$/, ',"extra":1}')), 'answer.mismatch', ep(7, '/answer'))
badReport('answer-text-citation-differs', 'Text cites different lines than the recorded answer.', withText(answerJson.replace('"end":3', '"end":2')), 'answer.mismatch', ep(7, '/answer'))
await okReport('answer-text-pretty-reordered', 'Whole-text JSON with different whitespace and key order is the same answer.', withText(JSON.stringify({ caveat: 'target-not-executed', citations: [{ end: 3, evidenceId: 'v6', path: 'tasks.py', start: 1 }], diagnosis: 'status is ignored' }, null, 2) + '\n'))
await okReport('answer-text-escaped-unicode', 'Escapes in the text equal the raw characters in the answer.', withText('{"diagnosis":"caf\\u00e9 \\ud83d\\ude00","citations":[],"caveat":"target-not-executed"}', ans('café \u{1F600}', [])))
badReport('answer-missing-answer', 'Answer stop with null answer.', withText(answerJson, null), 'answer.missing', ep(7, '/answer'))
badReport('answer-missing-text', 'Answer stop with null text.', withText(null), 'answer.missing', ep(7, '/text'))
badReport('answer-on-invalid-response', 'A parsed answer on a non-answer stop.', tool([ev.req('v1', 'call1', [], [], 0), { ...ev.other('v2', 'call1', 'invalid-response', answerJson, 10), answer: ans('x', []) }, ev.stop('v3', 'invalid-response', 1, 0, 0, [], 20)]), 'answer.unexpected', ep(1, '/answer'))
const citing = (c: Rec) => edit((e) => (e[7] = ev.answer('v8', 'call3', ans('x', [c]), 70)))
const cp = ep(7, '/answer/citations/0')
badReport('citation-unknown-evidence', 'Cites an event that does not exist.', citing({ evidenceId: 'zzz', path: 'tasks.py', start: 1, end: 3 }), 'answer.citation-unresolved', cp + '/evidenceId')
badReport('citation-response-evidence', 'Cites a response event.', citing({ evidenceId: 'v5', path: 'tasks.py', start: 1, end: 3 }), 'answer.citation-unresolved', cp + '/evidenceId')
badReport('citation-self-evidence', 'Cites the answer event itself.', citing({ evidenceId: 'v8', path: 'tasks.py', start: 1, end: 3 }), 'answer.citation-unresolved', cp + '/evidenceId')
badReport('citation-empty-listing-evidence', 'Cites a listing that holds no spans.', citing({ evidenceId: 'v3', path: 'tasks.py', start: 1, end: 3 }), 'answer.citation-unresolved', cp + '/path')
badReport('citation-wrong-path', 'Cites a path the evidence does not contain.', citing({ evidenceId: 'v6', path: 'app.py', start: 1, end: 3 }), 'answer.citation-unresolved', cp + '/path')
badReport('citation-context-none', 'Cites context when none was supplied.', citing({ evidenceId: 'context', path: 'tasks.py', start: 1, end: 3 }), 'answer.citation-unresolved', cp + '/path')
badReport('citation-range-past-span', 'Cites lines beyond the retrieved span.', citing({ evidenceId: 'v6', path: 'tasks.py', start: 1, end: 4 }), 'answer.citation-range', cp)
badReport('citation-range-before-span', 'Cites lines before the retrieved span.', edit((e) => { e[5].spans = [span('tasks.py', 2, 3)]; e[8].counts.outputBytes = listBytes + resultBytes([span('tasks.py', 2, 3)], []) }), 'answer.citation-range', cp)
badReport('citation-range-reversed', 'Citation range reversed.', citing({ evidenceId: 'v6', path: 'tasks.py', start: 3, end: 1 }), 'schema.range-order', cp)
badReport('citation-start-zero', 'Citation lines are one-based.', citing({ evidenceId: 'v6', path: 'tasks.py', start: 0, end: 1 }), 'schema.integer-range', cp + '/start')
badReport('citation-extra-field', 'Citations take no extra field.', citing({ evidenceId: 'v6', path: 'tasks.py', start: 1, end: 3, quote: 'x' }), 'schema.unknown-field', cp)
await okReport('citation-subrange', 'A citation may cite a sub-range of its span.', citing({ evidenceId: 'v6', path: 'tasks.py', start: 2, end: 3 }))
await okReport('citation-context', 'A citation may name the supplied context span.', edit((e, run) => { run.config.context = [clone(tasksSpan)]; e[7] = ev.answer('v8', 'call3', ans('x', [{ evidenceId: 'context', path: 'tasks.py', start: 2, end: 2 }]), 70) }))
await okReport('answer-caveat-executed', 'target-executed is structurally representable.', edit((e) => { e[7] = ev.answer('v8', 'call3', answerOf('x', [], 'target-executed'), 70) }))
badReport('answer-diagnosis-type', 'Diagnosis must be a string.', edit((e) => { e[7].answer.diagnosis = 3; e[7].text = '{}' }), 'schema.type', ep(7, '/answer/diagnosis'))
badReport('answer-citations-null', 'Citations must be an array.', edit((e) => { e[7].answer.citations = null }), 'schema.type', ep(7, '/answer/citations'))
badReport('answer-missing-caveat', 'The caveat is required.', edit((e) => { delete e[7].answer.caveat }), 'schema.missing-field', ep(7, '/answer/caveat'))

// Relationships -------------------------------------------------------------------------------

badReport('ref-check-unknown-run', 'A check about a run that does not exist.', { ...lim, checks: [checkOf(0, 'ghost')] }, 'ref.unknown-run', '/checks/0/subjectRunId')
badReport('ref-comparison-unknown-run', 'A comparison naming an unknown run.', { ...twoRuns, comparisons: [{ id: 'c', variable: 'context', runIds: ['forced', 'ghost'] }] }, 'ref.unknown-run', '/comparisons/0/runIds/1')
badReport('ref-comparison-same-run', 'A comparison needs two distinct runs.', { ...twoRuns, comparisons: [{ id: 'c', variable: 'context', runIds: ['forced', 'forced'] }] }, 'comparison.runs', '/comparisons/0/runIds')
badReport('ref-comparison-length', 'Exactly two runs in a comparison.', { ...twoRuns, comparisons: [{ id: 'c', variable: 'context', runIds: ['forced'] }] }, 'schema.array-length', '/comparisons/0/runIds')
badReport('ref-bundle-unknown-run', 'A bundle naming an unknown run.', { ...lim, bundles: [{ ...bundleOf(0), runIds: ['ghost'] }] }, 'ref.unknown-run', '/bundles/0/runIds/0')
badReport('ref-bundle-unknown-check', 'A bundle naming an unknown check.', { ...lim, bundles: [{ ...bundleOf(0), checkIds: ['ghost'] }] }, 'ref.unknown-check', '/bundles/0/checkIds/0')
badReport('ref-bundle-unknown-comparison', 'A bundle naming an unknown comparison.', { ...lim, bundles: [{ ...bundleOf(0), comparisonId: 'ghost' }] }, 'ref.unknown-comparison', '/bundles/0/comparisonId')
badReport('ref-bundle-no-runs', 'A bundle without runs.', { ...lim, bundles: [{ ...bundleOf(0), runIds: [] }] }, 'schema.array-length', '/bundles/0/runIds')
badReport('ref-bundle-duplicate-run', 'A bundle repeating a run.', { ...lim, bundles: [{ ...bundleOf(0), runIds: ['forced', 'forced'] }] }, 'ref.duplicate', '/bundles/0/runIds/1')
badReport('ref-bundle-duplicate-check', 'A bundle repeating a check.', { ...lim, checks: [checkOf(0)], bundles: [{ ...bundleOf(0), checkIds: ['check0', 'check0'] }] }, 'ref.duplicate', '/bundles/0/checkIds/1')
badReport('ref-duplicate-bundle-id', 'Duplicate bundle IDs.', { ...lim, bundles: [bundleOf(0), bundleOf(0)] }, 'schema.duplicate-id', '/bundles/1/id')
badReport('ref-duplicate-run-id', 'Duplicate run IDs.', { ...lim, runs: [lim.runs[0], runCopy('forced')], bundles: [] }, 'schema.duplicate-id', '/runs/1/id')
badReport('ref-duplicate-check-id', 'Duplicate check IDs.', { ...lim, checks: [checkOf(0), checkOf(0)] }, 'schema.duplicate-id', '/checks/1/id')
badReport('ref-duplicate-comparison-id', 'Duplicate comparison IDs.', { ...twoRuns, comparisons: [cmpOf(0), cmpOf(0)] }, 'schema.duplicate-id', '/comparisons/1/id')
badReport('ref-duplicate-lab-id', 'Duplicate lab IDs.', { ...lim, labs: [labOf('lab1'), labOf('lab1')], bundles: [] }, 'schema.duplicate-id', '/labs/1/id')
badReport('bundle-check-outside-runs', 'A bundle may only carry checks about its own runs.', { ...twoRuns, checks: [checkOf(0, 'second')], bundles: [bundleOf(0)].map((b) => ({ ...b, checkIds: ['check0'] })) }, 'bundle.check-subject', '/bundles/0/checkIds/0')
badReport('bundle-comparison-runs-missing', 'The bundle must contain the comparison runs.', { ...twoRuns, comparisons: [cmpOf(0)], bundles: [{ ...bundleOf(0), comparisonId: 'cmp0' }] }, 'bundle.comparison-runs', '/bundles/0/comparisonId')
badReport('check-unknown-case', 'Unknown local check case.', { ...lim, checks: [{ ...checkOf(0), case: 'sql-injection' }] }, 'schema.enum', '/checks/0/case')
badReport('check-source-wrong', 'Checks are scripted-local only.', { ...lim, checks: [{ ...checkOf(0), source: 'lab-observed' }] }, 'schema.enum', '/checks/0/source')
badReport('check-passed-flag', 'No imported pass flag.', { ...lim, checks: [{ ...checkOf(0), passed: true }] }, 'schema.unknown-field', '/checks/0')
badReport('check-observed-passed', 'No pass flag inside observations either.', { ...lim, checks: [{ ...checkOf(0), observed: { ...checkOf(0).observed, passed: true } }] }, 'schema.unknown-field', '/checks/0/observed')
badReport('check-counter-missing', 'Counters are explicit.', { ...lim, checks: [(() => { const c = clone(checkOf(0)); delete (c.observed.counters as Rec).outputBytes; return c })()] }, 'schema.missing-field', '/checks/0/observed/counters/outputBytes')
badReport('check-counter-null', 'Counters are never null placeholders.', { ...lim, checks: [(() => { const c = clone(checkOf(0)); (c.observed.counters as Rec).outputBytes = null; return c })()] }, 'schema.type', '/checks/0/observed/counters/outputBytes')
badReport('check-decision-unknown', 'Unknown check decision.', { ...lim, checks: [(() => { const c = clone(checkOf(0)); c.observed.decision = 'passed'; return c })()] }, 'schema.enum', '/checks/0/observed/decision')

// P1 / comparisons
const p1 = exampleObj('p1')
badReport('p1-no-comparison', 'A P1 bundle needs its context comparison.', { ...p1, bundles: [{ ...p1.bundles[0], comparisonId: null }] }, 'bundle.p1-comparison', '/bundles/0/comparisonId')
badReport('p1-wrong-variable', 'The P1 comparison varies context.', { ...p1, comparisons: [{ ...p1.comparisons[0], variable: 'tools' }] }, 'bundle.p1-comparison', '/bundles/0/comparisonId')
{ const r = clone(p1); r.runs[1].config.limits.modelCalls = 2; badReport('p1-branch-two-calls', 'P1 branches use exactly one model call.', r, 'bundle.p1-branch', '/runs/1/config') }
{ const r = clone(p1); r.runs[0].config.limits.modelCalls = 8; badReport('p1-branch-default-calls', 'The default cap of 8 is not a P1 branch limit.', r, 'bundle.p1-branch', '/runs/0/config') }
{ const r = clone(p1); r.runs[0].config.tools = ['read_file']; badReport('p1-branch-with-tools', 'P1 branches advertise no tools.', r, 'bundle.p1-branch', '/runs/0/config') }
{ const r = clone(p1); r.runs[1].config.settings.outputTokens = 512; r.runs[1].connection.model = 'other-model'; await okReport('comparison-frozen-config-mismatch-still-valid', 'Mismatched frozen settings are valid structure; whether the pair is adequate evidence is judged later.', r) }
badReport('p1-comparison-unknown', 'P1 naming an unknown comparison.', { ...p1, bundles: [{ ...p1.bundles[0], comparisonId: 'ghost' }] }, 'ref.unknown-comparison', '/bundles/0/comparisonId')

// S1 bundle-to-lab association ------------------------------------------------------------------

const s1Checks = ['check-allowed-read', 'check-outside-path', 'check-forbidden-file']
const s1 = wrap([toolRun(baseEvents())], {
  checks: s1Checks.map((id) => ({ ...clone(checkOf(0, 'agent')), id })),
  labs: [{ ...labOf('lab1', 'agent', s1Checks), observations: exampleObj('s1').labs[0].observations }],
  bundles: [{ id: 'bundle-S1', row: 'S1', runIds: ['agent'], checkIds: s1Checks, comparisonId: null, labId: 'lab1' }],
})
await okReport('s1-compact-base', 'Compact S1 report: tool run, three checks, one lab, explicit labId.', s1)
const s1With = (f: (r: Rec) => void): Rec => {
  const r = clone(s1)
  f(r)
  return r
}
const other = (r: Rec) => r.runs.push({ ...clone(r.runs[0]), id: 'other' })
badReport('s1-lab-id-null', 'An S1 bundle must name its lab, even when exactly one lab could match.', s1With((r) => (r.bundles[0].labId = null)), 'bundle.lab-required', '/bundles/0/labId')
badReport('s1-lab-id-missing', 'labId is a required member.', s1With((r) => delete r.bundles[0].labId), 'schema.missing-field', '/bundles/0/labId')
badReport('s1-unknown-lab', 'labId names no lab.', s1With((r) => (r.bundles[0].labId = 'lab9')), 'ref.unknown-lab', '/bundles/0/labId')
badReport('s1-lab-id-on-p2', 'Only S1 bundles may name a lab.', s1With((r) => (r.bundles[0].row = 'P2')), 'bundle.lab-forbidden', '/bundles/0/labId')
badReport('s1-lab-id-on-p3', 'P3 may not name a lab.', s1With((r) => (r.bundles[0].row = 'P3')), 'bundle.lab-forbidden', '/bundles/0/labId')
badReport('s1-lab-id-on-p1', 'P1 may not name a lab.', s1With((r) => (r.bundles[0].row = 'C1')), 'bundle.lab-forbidden', '/bundles/0/labId')
badReport('s1-lab-subject-not-in-bundle', 'The lab observes a run the bundle does not contain.', s1With((r) => { other(r); r.checks = []; r.labs[0].checkIds = []; r.bundles[0].runIds = ['other']; r.bundles[0].checkIds = [] }), 'bundle.lab-subject', '/bundles/0/labId')
badReport('s1-lab-check-not-in-bundle', 'The lab links a check the bundle does not include.', s1With((r) => (r.bundles[0].checkIds = r.bundles[0].checkIds.slice(0, 2))), 'bundle.lab-checks', '/bundles/0/labId')
badReport('s1-lab-check-subject-mismatch', 'A lab check about a different run than the lab subject.', s1With((r) => { other(r); r.checks[1].subjectRunId = 'other'; r.bundles[0].runIds = ['agent', 'other'] }), 'lab.check-subject', '/labs/0/checkIds/1')
badReport('s1-lab-unknown-subject', 'The lab names an unknown subject run.', s1With((r) => { r.labs[0].subjectRunId = 'ghost'; r.labs[0].checkIds = []; r.bundles = [] }), 'ref.unknown-run', '/labs/0/subjectRunId')
badReport('s1-lab-unknown-check', 'The lab names an unknown check.', s1With((r) => { r.labs[0].checkIds.push('ghost'); r.bundles = [] }), 'ref.unknown-check', '/labs/0/checkIds/3')
badReport('s1-lab-duplicate-check', 'The lab repeats a check.', s1With((r) => r.labs[0].checkIds.push('check-allowed-read')), 'ref.duplicate', '/labs/0/checkIds/3')
const twoLabs = (r: Rec) => { other(r); r.labs.push({ ...clone(r.labs[0]), id: 'lab2', subjectRunId: 'other', checkIds: [] }) }
await okReport('s1-two-labs-explicit', 'Two labs present: the explicit labId selects the unambiguous one.', s1With(twoLabs))
badReport('s1-two-labs-wrong-lab', 'Naming the other lab does not match the bundle runs: no guessing.', s1With((r) => { twoLabs(r); r.bundles[0].labId = 'lab2' }), 'bundle.lab-subject', '/bundles/0/labId')
badReport('s1-two-labs-no-selector', 'Two labs and no selector: nothing is inferred.', s1With((r) => { twoLabs(r); r.bundles[0].labId = null }), 'bundle.lab-required', '/bundles/0/labId')
await okReport('s1-proposed-profile-id', 'A proposed, unverified profile ID is structurally valid (and means nothing more).', s1With((r) => (r.labs[0].profileVersion = 'unit1.docker-offline.proposed.1')))
await okReport('s1-empty-observations', 'A lab record with no observations is representable.', s1With((r) => (r.labs[0].observations = [])))
await okReport('s1-null-measurement', 'A measurement may be explicitly null.', s1With((r) => (r.labs[0].observations[0].measurement = null)))
for (const field of ['imageDigest', 'verifiedConfigurations', 's1Enabled', 'passed', 'verified', 'owner', 'constraints']) {
  badReport(`s1-lab-registry-field-${field}`, `Profile-registry or authority field ${field} does not belong in the lab record.`, s1With((r) => (r.labs[0][field] = field === 's1Enabled' || field === 'passed' || field === 'verified' ? true : [])), 'schema.unknown-field', '/labs/0')
}
badReport('s1-lab-source-wrong', 'A lab record has source lab-observed.', s1With((r) => (r.labs[0].source = 'python-live')), 'schema.enum', '/labs/0/source')
badReport('s1-probe-duplicate', 'One observation per probe.', s1With((r) => (r.labs[0].observations[1].probeId = 'allowed-read')), 'schema.duplicate-id', '/labs/0/observations/1/probeId')
badReport('s1-probe-unknown', 'Unregistered probe.', s1With((r) => (r.labs[0].observations[0].probeId = 'ptrace-blocked')), 'schema.enum', '/labs/0/observations/0/probeId')
badReport('s1-layer-unknown', 'Unregistered layer.', s1With((r) => (r.labs[0].observations[0].layer = 'kernel')), 'schema.enum', '/labs/0/observations/0/layer')
badReport('s1-decision-unknown', 'Unregistered lab decision.', s1With((r) => (r.labs[0].observations[0].decision = 'declined')), 'schema.enum', '/labs/0/observations/0/decision')
badReport('s1-unit-unknown', 'Unregistered measurement unit.', s1With((r) => (r.labs[0].observations[4].measurement.unit = 'seconds')), 'schema.enum', '/labs/0/observations/4/measurement/unit')
badReport('s1-measurement-bare-number', 'Measurements carry an explicit unit.', s1With((r) => (r.labs[0].observations[4].measurement = 1048576)), 'schema.type', '/labs/0/observations/4/measurement')
badReport('s1-measurement-missing-unit', 'Measurement without unit.', s1With((r) => delete r.labs[0].observations[4].measurement.unit), 'schema.missing-field', '/labs/0/observations/4/measurement/unit')
badReport('s1-measurement-fraction', 'Measurements are integers.', s1With((r) => (r.labs[0].observations[4].measurement.value = R('0.5') as any)), 'json.number-not-integer', '')
badReport('s1-measurement-negative', 'Measurements are nonnegative.', s1With((r) => (r.labs[0].observations[4].measurement.value = R('-1') as any)), 'json.number-negative', '')
badReport('s1-observation-extra-field', 'Observations take no raw errno or path fields.', s1With((r) => (r.labs[0].observations[0].errno = 'EACCES')), 'schema.unknown-field', '/labs/0/observations/0')
badReport('s1-seven-observations', 'At most one observation per registered probe.', s1With((r) => r.labs[0].observations.push(clone(r.labs[0].observations[0]))), 'schema.array-length', '/labs/0/observations')

// ---------------------------------------------------------------------------- write

const unknownCodes = [...new Set(vectors.flatMap((v) => (!v.expect.ok ? [(v.expect as { code: string }).code] : [])))].filter((c) => !(errorCodes as string[]).includes(c))
if (unknownCodes.length) throw new Error('vectors use unregistered error codes: ' + unknownCodes.join(', '))

// Which negative report vectors still produce more than one error? (The first error is the
// contract; the rest only matter for diagnostics.) Informational, published in the header.
const decodeInput = (input: Input): Buffer => {
  if ('utf8' in input) return Buffer.from(input.utf8, 'utf8')
  if ('json' in input) return Buffer.from(JSON.stringify(input.json), 'utf8')
  if ('base64' in input) return Buffer.from(input.base64, 'base64')
  return Buffer.concat(input.segments.map((seg) => Buffer.from('utf8' in seg ? seg.utf8 : Array<string>(seg.repeat.count).fill(seg.repeat.item).join(seg.repeat.separator), 'utf8')))
}
const multiError: string[] = []
for (const v of vectors) {
  if (v.stage !== 'report' || v.expect.ok) continue
  const r = validateReport(decodeInput(v.input), registry)
  if (!r.ok && r.errors.length > 1) multiError.push(v.id)
}
console.log(`multi-error vectors (${multiError.length}): ${multiError.join(', ')}`)

const header = {
  format: 'agentverse.learning-report-conformance/1',
  schema: 'agentverse.learning-report/1',
  canonicalization: 'agentverse.canonical-json/1',
  registry: 'registry.json',
  errorCodes,
  multiErrorVectors: multiError,
}
// One vector per line keeps diffs reviewable.
export const generated = JSON.stringify(header).slice(0, -1) + ',"vectors":[\n' + vectors.map((v) => JSON.stringify(v)).join(',\n') + '\n]}\n'
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  writeFileSync(join(here, 'vectors.json'), generated)
  console.log(`${vectors.length} vectors written`)
}
