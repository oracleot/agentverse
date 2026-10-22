import { existsSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { stripTypeScriptTypes } from 'node:module'
import { newQuickJSWASMModuleFromVariant, shouldInterruptAfterDeadline, type QuickJSContext, type QuickJSHandle, type QuickJSRuntime, type QuickJSWASMModule } from 'quickjs-emscripten-core'
import variant from '@jitl/quickjs-wasmfile-release-sync'

/**
 * Runs a workspace's test files without a shell or child process. Each file runs in its
 * own QuickJS engine compiled to WebAssembly, inside the server process: the guest has
 * no filesystem, network, timers or packages, only the JavaScript language, a small
 * test library and the workspace files it imports, which this module reads from the
 * mission's copy. Memory, stack and time are capped, so a runaway test is stopped.
 * TypeScript is stripped of its types first; JSX is not supported. Output is
 * deterministic (no durations), so Simulate can show what Live prints.
 */
export const sandboxLimits = { files: 20, msPerFile: 2000, memory: 64 * 1024 * 1024, stack: 1024 * 1024, moduleBytes: 200_000 }
export const testFilePattern = /\.(test|spec)\.(ts|mts|js|mjs)$/

let engine: Promise<QuickJSWASMModule> | undefined
// The variant's types are read as CommonJS under NodeNext; at runtime the ESM default is the variant itself.
const quickjs = () => engine ??= newQuickJSWASMModuleFromVariant(variant as unknown as Parameters<typeof newQuickJSWASMModuleFromVariant>[0])

/** The test library, defined in the guest before a test file runs. Modules such as `vitest` and `node:test` re-export it. */
const harness = String.raw`
(() => {
  const tests = [], prefix = []
  const show = (value, depth = 0) => {
    if (typeof value === 'string') return JSON.stringify(value)
    if (value === undefined || typeof value === 'number' || typeof value === 'boolean' || value === null) return String(value)
    if (typeof value === 'bigint') return value + 'n'
    if (typeof value === 'function') return '[Function' + (value.name ? ' ' + value.name : '') + ']'
    if (value instanceof Date) return isNaN(value) ? 'Invalid Date' : value.toISOString()
    if (value instanceof Error) return value.name + ': ' + value.message
    if (depth > 3) return Array.isArray(value) ? '[…]' : '{…}'
    if (Array.isArray(value)) return '[' + value.map(item => show(item, depth + 1)).join(', ') + ']'
    if (value instanceof Set) return 'Set {' + [...value].map(item => show(item, depth + 1)).join(', ') + '}'
    if (value instanceof Map) return 'Map {' + [...value].map(([k, v]) => show(k, depth + 1) + ' => ' + show(v, depth + 1)).join(', ') + '}'
    return '{' + Object.keys(value).map(key => key + ': ' + show(value[key], depth + 1)).join(', ') + '}'
  }
  const clip = text => text.length > 300 ? text.slice(0, 300) + '…' : text
  const equal = (a, b) => {
    if (Object.is(a, b)) return true
    if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime()
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false
    if (a instanceof Set || a instanceof Map) return b instanceof a.constructor && a.size === b.size && equal([...a], [...b])
    const keys = Object.keys(a).filter(key => a[key] !== undefined), other = Object.keys(b).filter(key => b[key] !== undefined)
    return keys.length === other.length && keys.every(key => equal(a[key], b[key]))
  }
  class AssertionError extends Error {}
  const fail = message => { throw new AssertionError(message) }
  const throwsLike = (fn, expected) => {
    try { fn() } catch (error) {
      const message = error && error.message !== undefined ? String(error.message) : String(error)
      return expected === undefined || (expected instanceof RegExp ? expected.test(message) : typeof expected === 'function' ? error instanceof expected : message.includes(String(expected)))
    }
    return false
  }
  const expect = actual => {
    const matchers = not => {
      const check = (pass, expected, label) => { if (pass === not) fail(clip('Expected: ' + (not ? 'not ' : '') + (label ?? show(expected))) + '\n' + clip('Received: ' + show(actual))) }
      return {
        toBe: expected => check(Object.is(actual, expected), expected),
        toEqual: expected => check(equal(actual, expected), expected),
        toStrictEqual: expected => check(equal(actual, expected), expected),
        toBeTruthy: () => check(!!actual, undefined, 'a truthy value'),
        toBeFalsy: () => check(!actual, undefined, 'a falsy value'),
        toBeNull: () => check(actual === null, null),
        toBeUndefined: () => check(actual === undefined, undefined),
        toBeDefined: () => check(actual !== undefined, undefined, 'a defined value'),
        toContain: item => check(typeof actual === 'string' ? actual.includes(item) : !!actual && [...actual].some(value => Object.is(value, item)), item, 'to contain ' + show(item)),
        toHaveLength: length => check(actual != null && actual.length === length, length, 'length ' + length),
        toBeGreaterThan: n => check(actual > n, n, 'greater than ' + show(n)),
        toBeLessThan: n => check(actual < n, n, 'less than ' + show(n)),
        toMatch: pattern => check(typeof actual === 'string' && (pattern instanceof RegExp ? pattern.test(actual) : actual.includes(pattern)), pattern, 'to match ' + String(pattern)),
        toThrow: expected => check(typeof actual === 'function' && throwsLike(actual, expected), expected, 'to throw' + (expected === undefined ? '' : ' ' + String(expected))),
      }
    }
    return { ...matchers(false), not: matchers(true) }
  }
  const test = (name, fn) => { tests.push({ name: [...prefix, String(name)].join(' › '), fn }) }
  const describe = (name, fn) => { prefix.push(String(name)); try { fn() } finally { prefix.pop() } }
  const assert = (value, message) => { if (!value) fail(message || 'Expected a truthy value\nReceived: ' + show(value)) }
  const compare = (pass, actual, expected, message) => { if (!pass) fail(message || clip('Expected: ' + show(expected)) + '\n' + clip('Received: ' + show(actual))) }
  Object.assign(assert, {
    ok: assert,
    equal: (a, b, m) => compare(Object.is(a, b), a, b, m), strictEqual: (a, b, m) => compare(Object.is(a, b), a, b, m),
    notEqual: (a, b, m) => compare(!Object.is(a, b), a, 'not ' + show(b), m), notStrictEqual: (a, b, m) => compare(!Object.is(a, b), a, 'not ' + show(b), m),
    deepEqual: (a, b, m) => compare(equal(a, b), a, b, m), deepStrictEqual: (a, b, m) => compare(equal(a, b), a, b, m),
    notDeepStrictEqual: (a, b, m) => compare(!equal(a, b), a, 'not ' + show(b), m),
    match: (a, re, m) => compare(re.test(a), a, String(re), m),
    throws: (fn, expected, m) => { if (!throwsLike(fn, expected)) fail(m || 'Expected the function to throw') },
  })
  globalThis.__testing = { test, it: test, describe, expect, assert }
  Object.assign(globalThis, { test, it: test, describe, expect })
  globalThis.__run = async () => {
    const results = []
    for (const item of tests) {
      try { await item.fn(); results.push({ name: item.name, ok: true }) }
      catch (error) { results.push({ name: item.name, ok: false, error: error instanceof AssertionError ? error.message : clip((error && error.name || 'Error') + ': ' + (error && error.message !== undefined ? error.message : String(error))) }) }
    }
    return JSON.stringify(results)
  }
})()
`
const library = 'const { test, it, describe, expect, assert } = globalThis.__testing'
const builtins: Record<string, string> = {
  vitest: `${library}\nexport { test, it, describe, expect }`,
  '@jest/globals': `${library}\nexport { test, it, describe, expect }`,
  'node:test': `${library}\nexport { test, it, describe }\nexport default test`,
  'node:assert': `${library}\nexport default assert\nexport const { ok, equal, strictEqual, notEqual, notStrictEqual, deepEqual, deepStrictEqual, notDeepStrictEqual, match, throws } = assert`,
}
builtins['node:assert/strict'] = builtins.assert = builtins['assert/strict'] = builtins['node:assert']

type Outcome = { name: string; ok: boolean; error?: string }
class LoadError extends Error {}

/** A workspace module path from an import, resolved like a bundler would: extensions, index files and `.js` for `.ts`. */
function resolveImport(root: string, importer: string, request: string) {
  if (Object.hasOwn(builtins, request)) return request
  if (!request.startsWith('./') && !request.startsWith('../')) return `package:${request}`
  const parts = importer.split('/').slice(0, -1)
  for (const part of request.split('/')) {
    if (part === '..') { if (!parts.length) return `outside:${request}`; parts.pop() } else if (part && part !== '.') parts.push(part)
  }
  const base = parts.join('/')
  const isFile = (path: string) => { try { return statSync(join(root, path)).isFile() } catch { return false } }
  const candidates = [base, ...['.ts', '.tsx', '.mts', '.js', '.mjs', '/index.ts', '/index.js'].map(ext => base + ext), ...(base.endsWith('.js') ? [base.slice(0, -3) + '.ts'] : [])]
  return candidates.find(isFile) ?? `missing:${request}`
}

/** A module's source for the guest: workspace TypeScript stripped of types, a built-in library, or an error the test output shows. */
function loadModule(root: string, name: string) {
  if (Object.hasOwn(builtins, name)) return builtins[name]
  const [kind, request] = name.includes(':') ? [name.slice(0, name.indexOf(':')), name.slice(name.indexOf(':') + 1)] : ['file', name]
  if (kind === 'package') throw new LoadError(`Cannot import "${request}": the test sandbox has no packages. Only workspace files and the built-in vitest, node:test and node:assert are available.`)
  if (kind === 'outside') throw new LoadError(`Cannot import "${request}": it is outside the workspace.`)
  if (kind === 'missing') throw new LoadError(`Cannot find "${request}" in the workspace.`)
  if (/\.(tsx|jsx)$/.test(name)) throw new LoadError(`Cannot import ${name}: the test sandbox does not support JSX. Test the logic in a .ts file.`)
  const path = join(root, name)
  if (!existsSync(path) || statSync(path).size > sandboxLimits.moduleBytes) throw new LoadError(`Cannot load ${name}: missing or over ${sandboxLimits.moduleBytes} bytes.`)
  const source = readFileSync(path, 'utf8')
  if (!/\.m?ts$/.test(name)) return source
  try { return stripTypeScriptTypes(source, { mode: 'transform' }) } catch (error) { throw new LoadError(`Cannot read ${name}: ${error instanceof Error ? error.message.split('\n')[0] : 'invalid TypeScript'}.`) }
}

const describeError = (value: unknown) => {
  const error = value as { name?: string; message?: string } | undefined
  if (error?.message === 'interrupted') return `stopped after ${sandboxLimits.msPerFile / 1000}s (an endless loop or very slow code)`
  if (error?.message === 'out of memory') return `stopped: used more than ${sandboxLimits.memory / 1024 / 1024} MB of memory`
  return error?.message !== undefined ? `${error.name ?? 'Error'}: ${error.message}` : String(value)
}

/**
 * Waits for a guest promise by running its pending jobs, and disposes it. Returns its
 * value, or the reason it failed; a promise still pending once no jobs are left never settles.
 */
function settle(runtime: QuickJSRuntime, context: QuickJSContext, promise: QuickJSHandle): { value: unknown } | { error: string } {
  try {
    for (;;) {
      const state = context.getPromiseState(promise)
      if (state.type === 'fulfilled') { const value = context.dump(state.value); if (!state.notAPromise) state.value.dispose(); return { value } }
      if (state.type === 'rejected') { const reason = context.dump(state.error); state.error.dispose(); return { error: describeError(reason) } }
      if (!runtime.hasPendingJob()) return { error: 'a test never finished: it waited for something that never happens (the sandbox has no timers or network)' }
      const ran = runtime.executePendingJobs()
      if (ran.error) { const reason = context.dump(ran.error); ran.error.dispose(); return { error: describeError(reason) } }
    }
  } finally { promise.dispose() }
}

/** Runs one test file in a fresh engine and returns its outcomes, or the reason it could not run. */
async function runFile(root: string, file: string): Promise<Outcome[] | string> {
  const runtime = (await quickjs()).newRuntime()
  runtime.setMemoryLimit(sandboxLimits.memory)
  runtime.setMaxStackSize(sandboxLimits.stack)
  runtime.setInterruptHandler(shouldInterruptAfterDeadline(Date.now() + sandboxLimits.msPerFile))
  runtime.setModuleLoader(name => { try { return loadModule(root, name) } catch (error) { return { error: error instanceof Error ? error : new Error('Cannot load that module.') } } }, (importer, request) => resolveImport(root, importer, request))
  const context = runtime.newContext()
  /** Evaluates code and waits for it to finish. */
  const evaluate = (code: string, name: string, type: 'global' | 'module') => {
    const result = context.evalCode(code, name, { type })
    if (result.error) { const reason = context.dump(result.error); result.error.dispose(); return { error: describeError(reason) } }
    return settle(runtime, context, result.value)
  }
  try {
    for (const [code, name, type] of [[harness, 'harness.js', 'global'], [loadModule(root, file), file, 'module']] as const) {
      const done = evaluate(code, name, type)
      if ('error' in done) return done.error
    }
    const run = evaluate('__run()', 'run.js', 'global')
    return 'error' in run ? run.error : JSON.parse(run.value as string) as Outcome[]
  } catch (error) {
    return error instanceof LoadError ? error.message : describeError(error)
  } finally {
    context.dispose()
    runtime.dispose()
  }
}

/** Runs test files (workspace paths) one after another and reports the results as plain text. */
export async function runTests(root: string, files: string[]) {
  const sections: string[] = []
  let passed = 0, failed = 0
  for (const file of files) {
    const outcome = await runFile(root, file)
    if (typeof outcome === 'string') { failed++; sections.push(`${file}\n  ✗ could not run: ${outcome}`); continue }
    passed += outcome.filter(item => item.ok).length
    failed += outcome.filter(item => !item.ok).length
    sections.push([file, ...(outcome.length ? outcome.map(item => item.ok ? `  ✓ ${item.name}` : `  ✗ ${item.name}\n${item.error!.split('\n').map(line => `      ${line}`).join('\n')}`) : ['  (no tests)'])].join('\n'))
  }
  return `${sections.join('\n\n')}\n\n${passed} passed, ${failed} failed.`
}
