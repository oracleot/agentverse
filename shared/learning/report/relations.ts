/**
 * Cross-record relationships: runs, checks, comparisons, labs and bundles.
 *
 * Structural only. Whether a comparison is a *good* comparison (frozen settings match,
 * required checks exist, evidence covers a row) is learning adequacy and belongs to the
 * assessor; a mismatched pair is a valid report with missing evidence, not a rejected one.
 *
 * S1 association: an S1 bundle names its lab explicitly with `labId`. Nothing is ever
 * resolved by guessing from subject runs. The lab record carries only declared
 * observations; a structurally valid lab never implies the lab profile is verified.
 */
import { Collector } from './errors.ts'
import type { Report } from './types.ts'

export function checkRelations(c: Collector, report: Report): void {
  const runIndex = new Map(report.runs.map((r, i) => [r.id, i]))
  const checks = new Map(report.checks.map((x) => [x.id, x]))
  const comparisons = new Map(report.comparisons.map((x) => [x.id, x]))
  const labs = new Map(report.labs.map((x) => [x.id, x]))

  report.checks.forEach((x, i) => {
    if (!runIndex.has(x.subjectRunId)) c.fail('ref.unknown-run', ['checks', i, 'subjectRunId'])
  })

  report.comparisons.forEach((x, i) => {
    x.runIds.forEach((id, j) => {
      if (!runIndex.has(id)) c.fail('ref.unknown-run', ['comparisons', i, 'runIds', j])
    })
    if (x.runIds[0] === x.runIds[1]) c.fail('comparison.runs', ['comparisons', i, 'runIds'])
  })

  report.labs.forEach((x, i) => {
    const p = ['labs', i]
    if (!runIndex.has(x.subjectRunId)) c.fail('ref.unknown-run', [...p, 'subjectRunId'])
    x.checkIds.forEach((id, j) => {
      const check = checks.get(id)
      if (!check) c.fail('ref.unknown-check', [...p, 'checkIds', j])
      else if (check.subjectRunId !== x.subjectRunId) c.fail('lab.check-subject', [...p, 'checkIds', j])
    })
  })

  report.bundles.forEach((b, i) => {
    const p = ['bundles', i]
    b.runIds.forEach((id, j) => {
      if (!runIndex.has(id)) c.fail('ref.unknown-run', [...p, 'runIds', j])
    })
    b.checkIds.forEach((id, j) => {
      const check = checks.get(id)
      if (!check) c.fail('ref.unknown-check', [...p, 'checkIds', j])
      else if (!b.runIds.includes(check.subjectRunId)) c.fail('bundle.check-subject', [...p, 'checkIds', j])
    })

    if (b.comparisonId !== null) {
      const cmp = comparisons.get(b.comparisonId)
      if (!cmp) c.fail('ref.unknown-comparison', [...p, 'comparisonId'])
      else if (!cmp.runIds.every((id) => b.runIds.includes(id))) c.fail('bundle.comparison-runs', [...p, 'comparisonId'])
    }

    if (b.row === 'P1') {
      const cmp = b.comparisonId === null ? undefined : comparisons.get(b.comparisonId)
      if (b.comparisonId === null || (cmp && cmp.variable !== 'context')) c.fail('bundle.p1-comparison', [...p, 'comparisonId'])
      for (const id of b.runIds) {
        const ri = runIndex.get(id)
        if (ri === undefined) continue
        const cfg = report.runs[ri].config
        if (cfg.limits.modelCalls !== 1 || cfg.tools.length > 0) c.fail('bundle.p1-branch', ['runs', ri, 'config'])
      }
    }

    // Explicit S1 bundle-to-lab association; never inferred.
    if (b.row !== 'S1') {
      if (b.labId !== null) c.fail('bundle.lab-forbidden', [...p, 'labId'])
    } else if (b.labId === null) {
      c.fail('bundle.lab-required', [...p, 'labId'])
    } else {
      const lab = labs.get(b.labId)
      if (!lab) c.fail('ref.unknown-lab', [...p, 'labId'])
      else {
        if (!b.runIds.includes(lab.subjectRunId)) c.fail('bundle.lab-subject', [...p, 'labId'])
        if (!lab.checkIds.every((id) => b.checkIds.includes(id))) c.fail('bundle.lab-checks', [...p, 'labId'])
      }
    }
  })
}
