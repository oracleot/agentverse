/**
 * Entry point: validate one learning-report submission and produce its canonical bytes.
 *
 * Stages run in this fixed order and validation stops after the first stage that finds
 * a problem (so one fault cannot cascade into misleading later errors):
 *   1 input   size, BOM, UTF-8                  (before any parsing)
 *   2 json    strict grammar, depth, members, surrogates, integers
 *   3 shape   closed records, registries, bounds, source/connection/route consistency
 *   4 content registered versions/IDs, exact fixture spans, forbidden markers
 *   5 ledger  per run, in run order, then events in order
 *   6 relations  checks, comparisons, labs, bundles (incl. explicit S1 lab selector)
 * Within a stage, errors come in the order documented in the contract, up to
 * {@link MAX_ERRORS}; the ledger stage reports at most one error per run.
 *
 * Valid means *structurally well-formed learner-supplied declarations*. It never means
 * a tool ran, a provider answered, a lab profile is verified, or a checkpoint is met.
 */
import { canonicalBytes } from './canonical.ts'
import { checkContent } from './content.ts'
import { Collector, errorMessages, type ReportError } from './errors.ts'
import { checkLedger } from './ledger.ts'
import { parseJsonBytes, type JsonValue } from './json.ts'
import { checkRelations } from './relations.ts'
import { readShape } from './shape.ts'
import type { ContentRegistry, Report } from './types.ts'

export type ValidationResult =
  | { readonly ok: true; readonly report: Report; readonly canonical: Uint8Array }
  | { readonly ok: false; readonly errors: readonly ReportError[]; readonly truncated: boolean }

/**
 * Stages 3-6 on an already-parsed value. INTERNAL: deliberately not exported from
 * `index.ts`. A value that did not come from {@link parseJsonBytes} has skipped the
 * size, BOM, UTF-8, duplicate-member, number-spelling and surrogate guarantees, so
 * callers must go through {@link validateReport}. It is exported from this module only
 * for tests and the vector generator; it still returns bounded errors rather than
 * throwing for any JSON-shaped value (fractions, -0, lone surrogates included).
 */
export function validateReportValue(value: JsonValue, registry: ContentRegistry): ValidationResult {
  const c = new Collector()
  const failure = (): ValidationResult => ({ ok: false, errors: c.errors, truncated: c.truncated })
  const report = readShape(value, c)
  if (!report || c.errors.length > 0) return failure()

  checkContent(c, report, registry)
  if (c.errors.length > 0) return failure()

  const fixture = registry.fixtures[report.versions.fixture] // present: the content stage passed
  report.runs.forEach((run, ri) => checkLedger(c, run, ri, fixture))
  if (c.errors.length > 0) return failure()

  checkRelations(c, report)
  if (c.errors.length > 0) return failure()

  return { ok: true, report, canonical: canonicalBytes(value) }
}

/** Validate raw submitted bytes (all stages). */
export function validateReport(bytes: Uint8Array, registry: ContentRegistry): ValidationResult {
  const parsed = parseJsonBytes(bytes)
  if (!parsed.ok) {
    const { code, offset } = parsed.fault
    return { ok: false, errors: [{ code, path: '', message: errorMessages[code], offset }], truncated: false }
  }
  return validateReportValue(parsed.value, registry)
}
