/**
 * Fixture-relative path vocabulary shared by the content and ledger stages.
 *
 * A canonical path is `segment(/segment)*` with no empty, `.` or `..` segment, no
 * leading or trailing `/`. The root scope is spelled exactly `.`. A fixture directory
 * is any proper prefix, at a `/` boundary, of a pinned fixture file. Nothing is ever
 * normalized: `./x`, `tests/`, `../x` and absolute paths are simply not canonical.
 */
import type { FixtureManifest } from './types.ts'

export function isCanonicalPath(p: string): boolean {
  if (p === '' || p.startsWith('/')) return false
  return p.split('/').every((seg) => seg !== '' && seg !== '.' && seg !== '..')
}

const dirCache = new WeakMap<object, ReadonlySet<string>>()

export function fixtureDirectories(fixture: FixtureManifest): ReadonlySet<string> {
  let dirs = dirCache.get(fixture)
  if (!dirs) {
    const found = new Set<string>()
    for (const file of Object.keys(fixture.files)) {
      let at = file.indexOf('/')
      while (at > 0) {
        found.add(file.slice(0, at))
        at = file.indexOf('/', at + 1)
      }
    }
    dirs = found
    dirCache.set(fixture, dirs)
  }
  return dirs
}

export type ScopeKind = 'root' | 'directory' | 'file'

/** What `p` names inside the fixture, or null when it names nothing canonical. */
export function scopeKind(fixture: FixtureManifest, p: string): ScopeKind | null {
  if (p === '.') return 'root'
  if (!isCanonicalPath(p)) return null
  if (Object.hasOwn(fixture.files, p)) return 'file'
  if (fixtureDirectories(fixture).has(p)) return 'directory'
  return null
}

/** Is `p` (a fixture file or directory path) strictly inside a root or directory scope? */
export function strictlyInside(scope: string, p: string): boolean {
  return scope === '.' ? p !== '.' : p.startsWith(scope + '/')
}
