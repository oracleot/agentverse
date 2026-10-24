/**
 * Checks against the caller-supplied {@link ContentRegistry}: registered versions,
 * prompt/task IDs, provider profile versions, exact pinned fixture spans and the
 * registered forbidden-marker tripwire. Nothing here hard-codes released or
 * demonstration IDs.
 */
import { Collector, type Path } from './errors.ts'
import { scopeKind } from './paths.ts'
import type { JsonValue } from './json.ts'
import type { ContentRegistry, FixtureManifest, Report, Span } from './types.ts'

export function checkSpan(c: Collector, fixture: FixtureManifest, s: Span, path: Path): void {
  if (!Object.hasOwn(fixture.files, s.path)) {
    c.fail('span.unknown-path', [...path, 'path'])
    return
  }
  const lines = fixture.files[s.path]
  if (s.end > lines.length) {
    c.fail('span.out-of-range', [...path, 'end'])
    return
  }
  // Exact bytes: no trimming, path normalization or newline repair.
  if (lines.slice(s.start - 1, s.end).join('\n') !== s.text) c.fail('span.mismatch', [...path, 'text'])
}

function scanMarkers(c: Collector, markers: readonly string[], v: JsonValue, path: Path): void {
  if (typeof v === 'string') {
    if (markers.some((m) => m !== '' && v.includes(m))) c.fail('content.forbidden-marker', path)
  } else if (Array.isArray(v)) {
    v.forEach((item, i) => scanMarkers(c, markers, item, [...path, i]))
  } else if (typeof v === 'object' && v !== null) {
    // Keys are fixed schema names once shape validation has passed.
    for (const k of Object.keys(v)) scanMarkers(c, markers, v[k], [...path, k])
  }
}

export function checkContent(c: Collector, report: Report, registry: ContentRegistry): void {
  const v = report.versions
  for (const k of ['curriculum', 'exercise', 'runner'] as const) {
    if (!registry[k].includes(v[k])) c.fail('content.unknown-version', ['versions', k])
  }
  const fixture = Object.hasOwn(registry.fixtures, v.fixture) ? registry.fixtures[v.fixture] : undefined
  if (!fixture) c.fail('content.unknown-version', ['versions', 'fixture'])
  else if (fixture.synthetic && !report.synthetic) c.fail('content.synthetic-mismatch', ['synthetic'])

  report.runs.forEach((run, ri) => {
    const rp = ['runs', ri]
    if (run.connection && !registry.providerProfiles.includes(run.connection.profileVersion)) {
      c.fail('content.unknown-profile', [...rp, 'connection', 'profileVersion'])
    }
    if (!fixture) return
    if (!Object.hasOwn(fixture.instructions, run.config.instructions)) c.fail('content.unknown-instructions', [...rp, 'config', 'instructions'])
    if (!Object.hasOwn(fixture.tasks, run.config.task)) c.fail('content.unknown-task', [...rp, 'config', 'task'])
    run.config.context.forEach((s, i) => checkSpan(c, fixture, s, [...rp, 'config', 'context', i]))
    run.events.forEach((e, ei) => {
      if (e.type !== 'tool.result') return
      const ep = [...rp, 'events', ei]
      e.spans.forEach((s, i) => checkSpan(c, fixture, s, [...ep, 'spans', i]))
      e.paths.forEach((p, i) => {
        // Listing entries are fixture files or fixture directories, spelled canonically.
        const kind = scopeKind(fixture, p)
        if (kind !== 'file' && kind !== 'directory') c.fail('span.unknown-path', [...ep, 'paths', i])
      })
    })
  })

  if (registry.forbiddenMarkers.length > 0) scanMarkers(c, registry.forbiddenMarkers, report as unknown as JsonValue, [])
}
