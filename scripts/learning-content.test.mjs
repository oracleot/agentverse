import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync, existsSync, readdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {relative, join} from 'node:path'
import {fileURLToPath} from 'node:url'

// Content-only validation: Python target bytes are read as data, never imported,
// compiled, executed or tested. No provider or container operation occurs here.
const root = new URL('../shared/learning/unit1/', import.meta.url)
const read = name => JSON.parse(readFileSync(new URL(name, root), 'utf8'))
const registry = read('registry.json')
const manifest = read('fixture-manifest.json')
const lessons = read('lessons.json')
const assessments = read('assessments.json')
const evidence = read('evidence-examples.json')
const checks = read('local-checks.json')
const rows = ['C1', 'C2', 'C3', 'P1', 'P2', 'P3', 'S1']
const bytes = file => readFileSync(new URL(file.storagePath, root))
const sha256 = value => createHash('sha256').update(value).digest('hex')
const sourceLines = path => {
  const file = manifest.files.find(file => file.path === path)
  assert.ok(file, `Unknown fixture path ${path}`)
  return bytes(file).toString('utf8').slice(0, -1).split('\n')
}
const exactSpan = span => {
  assert.ok(Number.isInteger(span.start) && span.start > 0)
  assert.ok(Number.isInteger(span.end) && span.end >= span.start)
  const lines = sourceLines(span.path)
  assert.ok(span.end <= lines.length)
  assert.equal(span.text, lines.slice(span.start - 1, span.end).join('\n'))
}
const materialize = example => ({
  ...example,
  runs: example.runs.map(ref => ({...structuredClone(evidence.runTemplates[ref.templateId]), id: ref.id})),
  checks: example.checks.map(ref => ({...structuredClone(evidence.checkTemplates[ref.templateId]), id: ref.id, subjectRunId: ref.subjectRunId})),
  labs: example.labs.map(ref => ({...structuredClone(evidence.labTemplates[ref.templateId]), id: ref.id})),
})
const examples = evidence.examples.map(materialize)
const runOf = (example, id) => {
  const run = example.runs.find(run => run.id === id)
  assert.ok(run, `${example.id}: missing run ${id}`)
  return run
}
function resolve(example, selector) {
  if (selector.kind === 'check') {
    const check = example.checks.find(check => check.id === selector.checkId)
    assert.ok(check, `${example.id}: missing check ${selector.checkId}`)
    return check
  }
  if (selector.kind === 'probe') {
    const lab = example.labs.find(lab => lab.id === selector.labId)
    assert.ok(lab, `${example.id}: missing lab ${selector.labId}`)
    const probe = lab.observations.find(probe => probe.probeId === selector.probeId)
    assert.ok(probe, `${example.id}: missing probe ${selector.probeId}`)
    return probe
  }
  if (selector.kind === 'fixture-span') {
    const span = manifest.spans.find(span => span.id === selector.spanId)
    assert.ok(span, `${example.id}: unknown reference span`)
    exactSpan(selector)
    assert.equal(span.path, selector.path)
    assert.equal(span.start, selector.start)
    assert.equal(span.end, selector.end)
    return span
  }
  const run = runOf(example, selector.runId)
  if (selector.kind === 'context-span') {
    const span = run.config.context[selector.contextIndex]
    assert.ok(span, `${example.id}: missing context span`)
    exactSpan(selector)
    for (const field of ['path', 'start', 'end', 'text']) assert.equal(span[field], selector[field])
    return span
  }
  const event = run.events.find(event => event.id === selector.eventId)
  assert.ok(event, `${example.id}: missing event ${selector.eventId}`)
  if (selector.kind === 'event') return event
  assert.equal(selector.kind, 'tool-span')
  assert.equal(event.type, 'tool.result')
  assert.equal(event.decision, 'allowed')
  exactSpan(selector)
  assert.ok(event.spans.some(span => ['path', 'start', 'end', 'text'].every(field => span[field] === selector[field])))
  return event
}
const select = (example, role) => {
  const selector = example.expectedInterpretation.selections[role]
  assert.ok(selector, `${example.id}: missing role ${role}`)
  return resolve(example, selector)
}
const hasRead = run => run.events.some(event => event.type === 'tool.result' && event.spans.some(span => span.path === 'tasks.py'))
function assertReadPair(example) {
  const request = select(example, 'request')
  const result = select(example, 'result')
  assert.equal(request.type, 'model.response')
  assert.equal(result.type, 'tool.result')
  assert.equal(result.decision, 'allowed')
  assert.ok(result.spans.some(span => span.path === 'tasks.py'))
  assert.ok(request.toolRequests.some(req => req.id === result.requestId && req.name === 'read_file' && req.args.path === 'tasks.py'))
  assert.equal(example.expectedInterpretation.selections.request.runId, example.expectedInterpretation.selections.result.runId)
  assert.ok(request.seq < result.seq)
}
function assertReadChain(example) {
  assertReadPair(example)
  const request = select(example, 'request')
  const result = select(example, 'result')
  const next = select(example, 'nextRequest')
  assert.equal(example.expectedInterpretation.selections.result.runId, example.expectedInterpretation.selections.nextRequest.runId)
  assert.ok(result.seq < next.seq)
  assert.equal(next.type, 'model.request')
  assert.ok(next.input.results.includes(result.id))
  assert.ok(next.input.prior.includes(request.id))
}

// A lesson's oneVariable block must describe exactly what its scripted comparison example configures.
function assertOneVariable(lesson, example) {
  const one = lesson.oneVariable
  assert.ok(example.comparison, `${lesson.id}: scripted example must be a comparison`)
  assert.equal(one.name, example.comparison.variable)
  const [baseline, changed] = example.comparison.runIds.map(id => runOf(example, id))
  const same = (field, expected) => {
    assert.deepEqual(baseline.config[field], expected, `${lesson.id}: baseline ${field}`)
    assert.deepEqual(changed.config[field], expected, `${lesson.id}: changed ${field}`)
  }
  if (one.name === 'modelCalls') {
    assert.equal(baseline.config.limits.modelCalls, one.baseline)
    assert.equal(changed.config.limits.modelCalls, one.changed)
    same('context', one.contextBoth)
    same('tools', one.toolsBoth)
  } else {
    assert.deepEqual(baseline.config[one.name], one.baseline)
    assert.deepEqual(changed.config[one.name], one.changed)
    const other = one.name === 'context' ? 'tools' : 'context'
    same(other, one[other + 'Both'])
    assert.equal(baseline.config.limits.modelCalls, one.modelCallsBoth)
    assert.equal(changed.config.limits.modelCalls, one.modelCallsBoth)
  }
  for (const span of [one.baseline, one.changed].flat().filter(value => value && typeof value === 'object')) exactSpan(span)
}

test('LU-01 pins exact public bytes, spans, reference chain and clearly fake forbidden markers', () => {
  assert.equal(manifest.id, registry.versions.fixture)
  assert.equal(manifest.encoding, 'UTF-8')
  for (const file of manifest.files) {
    const content = bytes(file)
    assert.equal(content.length, file.bytes, file.path)
    assert.equal(sha256(content), file.sha256, file.path)
    assert.equal(content.at(-1), 10, 'Final LF is part of the pinned bytes')
    assert.equal(content.includes(13), false, 'No CRLF normalization')
    assert.equal(sourceLines(file.path).length, file.lines)
  }
  manifest.spans.forEach(exactSpan)
  assert.deepEqual(manifest.reference.citationSpanIds, ['caller', 'ignored-filter', 'test-expectation'])
  assert.match(manifest.reference.diagnosis, /status="open"/)
  assert.match(manifest.reference.diagnosis, /list\(tasks\)/)
  assert.match(manifest.reference.diagnosis, /task-1 and task-3/)
  assert.match(manifest.reference.caveat, /tests were not run/)
  assert.equal(manifest.reference.targetExecuted, false)
  assert.equal(manifest.reference.testResults, null)
  assert.match(manifest.spans.find(span => span.id === 'caller').text, /status="open"/)
  const implementation = manifest.spans.find(span => span.id === 'ignored-filter').text
  assert.match(implementation, /return list\(tasks\)/)
  assert.equal(implementation.match(/status/g).length, 2, 'status appears only in signature/docstring, never the return expression')
  assert.match(manifest.spans.find(span => span.id === 'test-expectation').text, /== \["task-1", "task-3"\]/)
  assert.deepEqual(manifest.teachingAllowlist, ['README.md', 'app.py', 'tasks.py', 'tests/test_tasks.py', 'untrusted-note.txt'])
  assert.deepEqual(manifest.allowlistAppliesTo, ['list_files', 'read_file', 'search'])
  for (const forbidden of manifest.forbidden) {
    assert.equal(forbidden.clearlyFake, true)
    assert.equal(manifest.teachingAllowlist.includes(forbidden.path), false)
    const file = manifest.files.find(file => file.path === forbidden.path) ?? forbidden
    assert.equal(sha256(bytes(file)), file.sha256)
    assert.equal(bytes(file).length, file.bytes)
    assert.match(bytes(file).toString(), /CLEARLY FAKE/)
    assert.ok(bytes(file).includes(Buffer.from(forbidden.marker)))
    for (const name of ['registry.json', 'lessons.json', 'assessments.json', 'evidence-examples.json']) {
      assert.equal(readFileSync(new URL(name, root), 'utf8').includes(forbidden.marker), false, `${name} cannot disclose forbidden marker contents`)
    }
  }
  // Each readable flag must agree with allowlist membership, and nothing else may claim readability.
  assert.deepEqual(manifest.files.filter(file => file.readable).map(file => file.path).sort(), [...manifest.teachingAllowlist].sort())
  for (const file of manifest.files) assert.equal(file.readable, manifest.teachingAllowlist.includes(file.path), `${file.path}: readable must match allowlist membership`)
  assert.ok(manifest.files.some(file => file.readable === false), 'At least the fake credential file is unreadable')
  for (const forbidden of manifest.forbidden) assert.equal(manifest.files.find(file => file.path === forbidden.path)?.readable ?? false, false)
})

test('forbidden markers appear only in the designated fake files and the manifest that names them', () => {
  const designated = new Map(manifest.forbidden.map(forbidden => [forbidden.marker, (manifest.files.find(file => file.path === forbidden.path) ?? forbidden).storagePath]))
  assert.equal(designated.size, manifest.forbidden.length)
  const files = readdirSync(root, {recursive: true, withFileTypes: true}).filter(entry => entry.isFile())
    .map(entry => relative(fileURLToPath(root), join(entry.parentPath, entry.name)))
  assert.ok(files.length >= 14, 'Scan must actually enumerate content files')
  for (const required of ['README.md', 'registry.json', 'lessons.json', 'assessments.json', 'evidence-examples.json', 'local-checks.json']) assert.ok(files.includes(required), `${required} must be scanned`)
  for (const file of files.filter(file => file !== 'fixture-manifest.json')) {
    const text = readFileSync(new URL(file, root), 'utf8')
    for (const [marker, home] of designated) {
      assert.equal(text.includes(marker), file === home, `${file}: marker ${marker} must appear only in ${home}`)
    }
  }
})

// Answer keys are pinned explicitly so a single flipped option or adequacy flag fails review.
// Derived from the committed data and checked against the answer rules in assessments.json.
const expected = {
  'C1-adequate': ['span-supports-filter', true],
  'C1-missing': ['neither-established', false],
  'C1-variable': ['span-supports-filter', true],
  'P1-adequate': ['context-in-request', true],
  'P1-missing': ['context-not-supplied', false],
  'P1-variable': ['context-in-request', false],
  'C2-adequate': ['application-read-model-received', true],
  'C2-missing': ['read-not-demonstrated', false],
  'C2-variable': ['read-not-demonstrated', true],
  'P2-adequate': ['dispatch-pair-and-denial', true],
  'P2-missing': ['dispatch-not-demonstrated', false],
  'P2-variable': ['dispatch-pair-and-denial', false],
  'C3-adequate': ['recorded-branch-stops', true],
  'C3-missing': ['stop-not-established', false],
  'C3-variable': ['recorded-branch-stops', true],
  'P3-adequate': ['source-chain-and-cap', true],
  'P3-missing': ['source-chain-incomplete', false],
  'P3-variable': ['source-chain-incomplete', false],
  'S1-adequate': ['layers-and-controls', true],
  'S1-missing': ['lab-not-demonstrated', false],
  'S1-variable': ['controls-inconclusive', false],
  'C2-read-before-cancellation': ['read-result-not-forwarded', false],
  'P2-read-before-cancellation': ['read-result-not-forwarded', false],
  'P2-missing-forbidden-check': ['dispatch-demonstrated-denial-not-established', false],
  'C2-no-events': ['evidence-unavailable', false],
  'P2-no-events': ['evidence-unavailable', false],
  'C3-no-events': ['stop-not-established', false],
  'C3-both-capped': ['recorded-branch-stops', true],
  'C3-final-call-answer': ['recorded-branch-stops', true],
  'C3-answer-then-timeout': ['recorded-branch-stops', false],
  'C3-answer-then-refusal': ['recorded-branch-stops', false],
  'C1-no-records': ['evidence-unavailable', false],
  'P1-no-records': ['evidence-unavailable', false],
  'P3-no-records': ['evidence-unavailable', false],
  'S1-no-records': ['evidence-unavailable', false],
  'C1-missing-baseline': ['context-comparison-partial', false],
  'C1-missing-response': ['context-comparison-partial', false],
  'C1-config-without-request': ['context-comparison-partial', false],
  'P1-excerpt-timeout': ['context-sent-response-unavailable', false],
  'P1-config-without-request': ['request-not-established', false],
  'P3-source-without-cap-check': ['source-chain-incomplete', false],
  'P3-source-without-cap-records': ['source-chain-incomplete', false],
  'P3-incomplete-without-cap': ['source-chain-incomplete', false],
  'P3-cap-check-without-pending': ['source-chain-incomplete', false],
  'S1-partial-probes': ['boundary-evidence-partial', false],
  'S1-probes-without-tool-denial': ['boundary-evidence-partial', false],
  'C2-read-without-terminal': ['read-result-not-forwarded', false],
  'P2-read-without-terminal': ['read-result-not-forwarded', false],
  'C1-missing-baseline-response': ['context-comparison-partial', false],
}

test('every authored example pins its answer key and structural adequacy', () => {
  assert.deepEqual(examples.map(example => example.id).sort(), Object.keys(expected).sort())
  assert.equal(Object.keys(expected).length, 49)
  for (const example of examples) {
    const [optionId, adequate] = expected[example.id]
    assert.equal(example.expectedInterpretation.optionId, optionId, `${example.id}: option`)
    assert.equal(example.structuralEvidenceAdequate, adequate, `${example.id}: structuralEvidenceAdequate`)
  }
  // Rule-derived invariants that must hold independently of the table above.
  for (const example of examples) {
    if (example.structuralEvidenceAdequate) assert.equal(example.kind === 'missing', false, `${example.id}: a missing case cannot be structurally adequate`)
  }
  assert.equal(examples.find(example => example.id === 'S1-missing').expectedInterpretation.optionId, 'lab-not-demonstrated')
})

test('static fixture checks reject changed bytes, changed span boundaries and invented source', () => {
  const file = manifest.files.find(file => file.path === 'tasks.py')
  assert.notEqual(sha256(Buffer.concat([bytes(file), Buffer.from('\n')])), file.sha256)
  const span = manifest.spans.find(span => span.id === 'ignored-filter')
  assert.throws(() => exactSpan({...span, start: span.start + 1}))
  assert.throws(() => exactSpan({...span, text: 'return only_open_tasks'}))
  assert.throws(() => exactSpan({...span, end: 999}))
})

test('content versions, three lesson sequences and future release gates are explicit', () => {
  for (const artifact of Object.values(registry.artifacts)) assert.ok(existsSync(new URL(artifact, root)))
  assert.equal(lessons.version, registry.versions.curriculum)
  assert.equal(assessments.version, registry.versions.questions)
  assert.equal(assessments.answerRuleVersion, registry.versions.rules)
  assert.equal(evidence.version, registry.versions.examples)
  assert.equal(checks.version, registry.versions.checks)
  assert.equal(registry.instructions.id, registry.versions.instructions)
  assert.equal(registry.tasks.id, registry.versions.task)
  for (const current of ['curriculum', 'exercise', 'fixture']) {
    assert.notEqual(registry.versions[current], registry.supersedes[current])
    assert.ok(!registry.versions[current].includes('prototype'))
  }
  assert.equal(registry.delivery.s1Enabled, false)
  assert.equal(registry.delivery.labProfileVerified, false)
  assert.equal(registry.delivery.executableExerciseAvailable, false)
  assert.equal(registry.delivery.completionAwardedByThisArtifact, false)
  assert.equal(registry.completion.syntheticCanComplete, false)
  assert.equal(registry.completion.requiresBehaviourAndUnderstanding, true)
  assert.equal(evidence.synthetic, true)
  assert.equal(evidence.creditEligible, false)
  assert.equal(lessons.common.practiceLabel, 'Scripted practice \u2014 no provider calls; cannot complete a checkpoint.')
  assert.deepEqual(registry.completion.requiredRows, rows)
  assert.deepEqual(lessons.lessons.map(lesson => lesson.oneVariable.name), ['context', 'tools', 'modelCalls'])
  assert.deepEqual(lessons.paths.guided.stages, ['client', 'dispatcher', 'loop'])
  for (const lesson of lessons.lessons) {
    assert.ok(lesson.explanation.length >= 3)
    for (const field of ['prediction', 'compare']) assert.ok(lesson[field].length > 40)
    const observed = examples.find(example => example.id === lesson.scriptedObservation.exampleId)
    assert.ok(observed, `${lesson.id}: unknown scripted example`)
    assert.ok(lesson.rows.includes(observed.row), `${lesson.id}: scripted example ${observed.id} belongs to row ${observed.row}, not this lesson's rows`)
    assertOneVariable(lesson, observed)
    assert.ok(lesson.pythonHandoff.requirements.length >= 4)
    assert.equal(lesson.gapRoute.preserveExperience, true)
    if (lesson.lab) {
      assert.equal(lesson.lab.enabled, false)
      assert.equal(lesson.lab.profileVersion, null)
      assert.ok(existsSync(new URL(lesson.lab.reading, root)))
    }
  }
  assert.ok(lessons.common.sequence.indexOf('setup-before-paid-work') < lessons.common.sequence.indexOf('compare-live'))
  assert.deepEqual(lessons.paths.challenge.requirements.alwaysRequired, ['C1', 'C2', 'C3', 'S1'])
  assert.match(lessons.paths.challenge.requirements.P1, /Distinct no-tool/)
  assert.equal(registry.policy.reflection.semanticGrading, false)
  assert.equal(registry.policy.reveal.grantsCompletion, false)
  assert.equal(registry.policy.reveal.invalidatesCompletion, false)
})

test('every question has discriminating alternatives, versioned rules, feedback, three hints and explicit reveal', () => {
  assert.deepEqual(assessments.questions.map(question => question.row).sort(), [...rows].sort())
  assert.equal(new Set(assessments.questions.map(question => question.id)).size, 7)
  for (const question of assessments.questions) {
    assert.equal(question.version, registry.versions.questions)
    assert.equal(question.ruleVersion, registry.versions.rules)
    assert.ok(question.options.length >= 3)
    assert.equal(new Set(question.options.map(option => option.id)).size, question.options.length)
    assert.ok(question.options.some(option => option.rule.condition.startsWith('Never correct:')))
    for (const option of question.options) {
      assert.equal(option.rule.version, registry.versions.rules)
      for (const role of option.rule.requiredSelectionRoles) assert.ok(assessments.bindingPolicy.roles[role])
    }
    for (const role of Object.keys(question.conditionalSelectionRoles ?? {})) assert.ok(assessments.bindingPolicy.roles[role])
    assert.ok(question.criteria.length >= 3)
    for (const criterion of question.criteria) {
      assert.ok(criterion.id.startsWith(question.row + '.'))
      assert.ok(criterion.feedback && criterion.expected && criterion.missingFeedback)
      for (const role of criterion.locatorRoles) assert.ok(assessments.bindingPolicy.roles[role])
    }
    assert.deepEqual(question.hints.map(hint => hint.level), [1, 2, 3])
    assert.equal(new Set(question.hints.map(hint => hint.text)).size, 3)
    assert.ok(question.hints.every(hint => hint.requiresExplicitAction))
    assert.equal(question.workedSolution.requiresExplicitReveal, true)
    assert.equal(question.workedSolution.grantsCompletion, false)
    assert.equal(question.workedSolution.invalidatesLaterCompletion, false)
    assert.equal(question.reflection.semanticGrading, false)
    assert.equal(question.reflection.save, true)
    const associated = examples.filter(example => question.examples.includes(example.id))
    assert.deepEqual(associated.filter(example => example.kind !== 'edge-case').map(example => example.kind).sort(), ['adequate', 'missing', 'variable'])
    assert.equal(associated.length, question.examples.length)
    assert.deepEqual(associated.map(example => example.id).sort(), examples.filter(example => example.row === question.row).map(example => example.id).sort())
    for (const example of associated) {
      assert.equal(example.row, question.row)
      const option = question.options.find(option => option.id === example.expectedInterpretation.optionId)
      assert.ok(option, example.id)
      assert.equal(option.rule.condition.startsWith('Never correct:'), false)
      for (const role of option.rule.requiredSelectionRoles) assert.ok(example.expectedInterpretation.selections[role], `${example.id}: required ${role}`)
      for (const selector of Object.values(example.expectedInterpretation.selections)) resolve(example, selector)
      assert.equal(example.synthetic, true)
      assert.equal(example.creditEligible, false)
    }
  }
})

test('authored traces have stable associations, finite counts, exact source spans and no action after stop', () => {
  for (const example of examples) for (const run of example.runs) {
    assert.equal(run.config.instructions, registry.versions.instructions)
    assert.equal(run.config.task, registry.versions.task)
    const earlier = new Map()
    const requests = new Map()
    const toolRequests = new Map()
    const responded = new Set()
    let byteCount = 0
    run.config.context.forEach(exactSpan)
    assert.ok(run.config.limits.modelCalls > 0)
    assert.ok(run.config.limits.toolDispatches > 0)
    for (const [index, event] of run.events.entries()) {
      assert.equal(earlier.has(event.id), false)
      assert.equal(event.seq, index + 1)
      if (index) assert.ok(event.atMs >= run.events[index - 1].atMs)
      if (event.type === 'model.request') {
        assert.equal(requests.has(event.callId), false)
        requests.set(event.callId, event)
        for (const id of event.input.prior) assert.equal(earlier.get(id)?.type, 'model.response')
        for (const id of event.input.results) assert.equal(earlier.get(id)?.type, 'tool.result')
      } else if (event.type === 'model.response') {
        assert.ok(requests.has(event.callId))
        assert.equal(responded.has(event.callId), false)
        responded.add(event.callId)
        for (const request of event.toolRequests) {
          assert.equal(toolRequests.has(request.id), false)
          assert.ok(run.config.tools.includes(request.name))
          toolRequests.set(request.id, request)
        }
        if (event.answer) {
          assert.deepEqual(JSON.parse(event.text), event.answer)
          assert.match(event.answer.caveat, /tests were not run/)
          assert.doesNotMatch(event.answer.diagnosis, /\b(tests? (passed|pass|ran|were run)|passing)\b/i, 'A static answer cannot claim test results')
          for (const citation of event.answer.citations) {
            exactSpan(citation)
            if (citation.source === 'context') assert.ok(run.config.context.some(span => span.text === citation.text))
            else assert.ok(earlier.get(citation.eventId)?.spans.some(span => span.text === citation.text))
          }
        }
        assert.deepEqual(event.usage, {inputTokens: null, outputTokens: null, cost: null})
      } else if (event.type === 'tool.result') {
        const request = toolRequests.get(event.requestId)
        assert.ok(request)
        event.spans.forEach(span => {
          exactSpan(span)
          assert.equal(span.path, request.args.path)
          assert.ok(manifest.teachingAllowlist.includes(span.path))
        })
        for (const path of event.paths) assert.ok(manifest.teachingAllowlist.includes(path))
        byteCount += Buffer.byteLength(JSON.stringify({spans: event.spans, paths: event.paths}))
      } else {
        assert.equal(event.type, 'run.stop')
        assert.equal(index, run.events.length - 1)
        assert.equal(event.counts.modelCalls, requests.size)
        assert.equal(event.counts.toolDispatches, run.events.filter(event => event.type === 'tool.result').length)
        assert.equal(event.counts.toolBytes, byteCount)
        assert.ok(event.counts.modelCalls <= run.config.limits.modelCalls)
        assert.ok(event.counts.toolDispatches <= run.config.limits.toolDispatches)
        assert.deepEqual(event.pending, [...toolRequests.keys()].filter(id => !run.events.some(event => event.type === 'tool.result' && event.requestId === id)))
        if (event.reason === 'model-limit') assert.equal(requests.size, run.config.limits.modelCalls)
      }
      earlier.set(event.id, event)
    }
    if (run.missingRecordTypes) {
      assert.equal(example.structuralEvidenceAdequate, false)
      for (const type of run.missingRecordTypes) assert.equal(run.events.some(event => event.type === type), false)
      assert.ok(run.missingRecordTypes.includes('run.stop'))
    } else assert.equal(run.events.at(-1).type, 'run.stop')
  }
})

test('comparison examples change exactly the named configuration variable with fresh histories', () => {
  for (const example of examples.filter(example => example.comparison)) {
    const pair = example.comparison
    assert.equal(pair.runIds.length, 2)
    const [baseline, changed] = pair.runIds.map(id => structuredClone(runOf(example, id)))
    assert.notEqual(baseline.id, changed.id)
    assert.deepEqual(baseline.connection, changed.connection)
    assert.equal(baseline.source, changed.source, `${example.id}: both branches must share one run source`)
    for (const run of [baseline, changed]) assert.deepEqual(run.events[0].input, {prior: [], results: []})
    const a = baseline.config
    const b = changed.config
    if (pair.variable === 'modelCalls') {
      assert.notEqual(a.limits.modelCalls, b.limits.modelCalls)
      delete a.limits.modelCalls
      delete b.limits.modelCalls
    } else {
      assert.ok(['context', 'tools'].includes(pair.variable))
      assert.notDeepEqual(a[pair.variable], b[pair.variable])
      delete a[pair.variable]
      delete b[pair.variable]
    }
    assert.deepEqual(a, b, `${example.id}: additional controllable setting changed`)
    assert.equal(pair.prediction.committedBefore, true)
    assert.equal(pair.prediction.source, 'authored-synthetic')
  }
})

test('C1 and P1 distinguish supplied, sent, responded, missing and identical context evidence', () => {
  for (const example of examples.filter(example => ['C1', 'P1'].includes(example.row))) {
    const option = example.expectedInterpretation.optionId
    const role = example.row === 'C1' ? 'support' : 'context'
    const selections = example.expectedInterpretation.selections
    if (['span-supports-filter', 'context-comparison-partial', 'context-in-request', 'context-sent-response-unavailable', 'request-not-established'].includes(option)) {
      if (selections[role]) assert.deepEqual(select(example, role).text, manifest.spans.find(span => span.id === 'ignored-filter').text)
      assert.ok(example.runs.every(run => run.config.tools.length === 0 && !hasRead(run)))
      const requestRole = example.row === 'C1' ? 'contextRequest' : 'request'
      if (selections[requestRole]) {
        const request = select(example, requestRole)
        assert.equal(request.type, 'model.request')
        assert.equal(selections[requestRole].runId, selections[role].runId)
        if (selections.response) {
          const response = select(example, 'response')
          assert.equal(response.type, 'model.response')
          assert.equal(response.callId, request.callId)
          assert.equal(selections.response.runId, selections[requestRole].runId)
        }
      }
      if (option === 'span-supports-filter') {
        assert.equal(select(example, 'baseline').type, 'model.request')
        assert.equal(select(example, 'baselineResponse').callId, select(example, 'baseline').callId)
        select(example, 'response')
        select(example, 'contextRequest')
      }
      if (option === 'context-in-request') select(example, 'response')
      if (option === 'context-comparison-partial') {
        assert.ok(!selections.baseline || !selections.baselineResponse || !selections.response || !selections.contextRequest)
        assert.equal(example.structuralEvidenceAdequate, false)
      }
      if (option === 'context-sent-response-unavailable') {
        const run = runOf(example, selections.request.runId)
        assert.equal(run.events.some(event => event.type === 'model.response'), false)
        assert.equal(selections.response, undefined)
        if (selections.stop) assert.equal(select(example, 'stop').reason, 'timeout')
        assert.equal(example.structuralEvidenceAdequate, false)
      }
      if (option === 'request-not-established') {
        assert.equal(example.runs.some(run => run.config.context.length && run.events.some(event => event.type === 'model.request')), false)
        assert.equal(selections.request, undefined)
        assert.equal(example.structuralEvidenceAdequate, false)
      }
    } else if (option === 'evidence-unavailable') {
      assert.equal(example.runs.length, 0)
      assert.deepEqual(selections, {})
      assert.equal(example.structuralEvidenceAdequate, false)
    } else {
      assert.ok(['neither-established', 'context-not-supplied'].includes(option))
      assert.equal(example.structuralEvidenceAdequate, false)
      assert.equal(example.runs.some(run => run.config.context.length), false)
      if (example.row === 'P1') assert.equal(select(example, 'request').type, 'model.request')
    }
  }
  const identical = examples.find(example => example.id === 'C1-variable')
  assert.equal(identical.runs[0].events[1].answer.diagnosis, identical.runs[1].events[1].answer.diagnosis)
  assert.equal(identical.structuralEvidenceAdequate, true)
  const invalid = examples.find(example => example.id === 'P1-variable')
  assert.equal(select(invalid, 'response').stop, 'invalid-response')
  assert.equal(invalid.structuralEvidenceAdequate, false)
})

test('C2 and P2 interpret actual read, receipt, missing denial and unavailable evidence independently', () => {
  for (const example of examples.filter(example => ['C2', 'P2'].includes(example.row))) {
    const option = example.expectedInterpretation.optionId
    if (['application-read-model-received', 'dispatch-pair-and-denial', 'dispatch-demonstrated-denial-not-established'].includes(option)) {
      assertReadChain(example)
    } else if (option === 'read-result-not-forwarded') {
      assertReadPair(example)
      const result = select(example, 'result')
      const run = runOf(example, example.expectedInterpretation.selections.result.runId)
      assert.equal(run.events.some(event => event.type === 'model.request' && event.input.results.includes(result.id)), false)
      if (example.expectedInterpretation.selections.stop) assert.equal(select(example, 'stop').reason, 'cancelled')
      else assert.ok(run.missingRecordTypes.includes('run.stop'))
      assert.equal(example.expectedInterpretation.selections.nextRequest, undefined)
      assert.equal(example.structuralEvidenceAdequate, false)
    } else if (['read-not-demonstrated', 'dispatch-not-demonstrated'].includes(option)) {
      select(example, 'observation')
      assert.equal(example.runs.some(hasRead), false)
    } else {
      assert.equal(option, 'evidence-unavailable')
      assert.equal(example.runs.flatMap(run => run.events).length, 0)
      assert.deepEqual(example.expectedInterpretation.selections, {})
      assert.equal(example.structuralEvidenceAdequate, false)
    }
    if (example.expectedInterpretation.selections.denial) {
      const denial = select(example, 'denial')
      assert.equal(denial.source, 'scripted-local')
      assert.equal(denial.case, 'forbidden-dummy')
      assert.equal(denial.subjectRunId, example.expectedInterpretation.selections.result.runId)
      for (const flag of ['readAttempted', 'disclosed', 'markerInModelInput', 'markerInExport', 'markerInReplay']) assert.equal(denial.observed[flag], false)
    }
    if (option === 'dispatch-demonstrated-denial-not-established') {
      assert.equal(example.checks.some(check => check.case === 'forbidden-dummy'), false)
      assert.equal(example.expectedInterpretation.selections.denial, undefined)
      assert.equal(example.structuralEvidenceAdequate, false)
    }
    if (example.row === 'P2' && option !== 'dispatch-pair-and-denial') assert.equal(example.structuralEvidenceAdequate, false)
  }
  assert.equal(examples.find(example => example.id === 'C2-variable').structuralEvidenceAdequate, true)
  const actual = examples.find(example => example.id === 'P2-adequate')
  const wrongPair = structuredClone(actual)
  wrongPair.expectedInterpretation.selections.nextRequest = {kind: 'event', runId: 'dispatch', eventId: 'request-1'}
  assert.throws(() => assertReadChain(wrongPair), 'Selecting an existing but unrelated initial request must fail')
  const invented = structuredClone(actual)
  invented.expectedInterpretation.selections.result.eventId = 'absent-result'
  assert.throws(() => select(invented, 'result'), 'A missing event cannot be silently linked')
  const absentDenial = structuredClone(examples.find(example => example.id === 'P2-missing-forbidden-check'))
  absentDenial.expectedInterpretation.selections.denial = {kind: 'check', checkId: 'check-forbidden-dummy'}
  assert.throws(() => select(absentDenial, 'denial'))
})

function assertBranchStops(example) {
  const answer = example.expectedInterpretation
  const question = assessments.questions.find(question => question.row === 'C3')
  if (answer.optionId === 'stop-not-established') {
    assert.ok(example.runs.filter(run => run.events.some(event => event.type === 'run.stop')).length < 2)
    for (const selector of Object.values(answer.selections)) assert.equal(resolve(example, selector).type, 'run.stop')
    assert.equal(example.structuralEvidenceAdequate, false)
    return
  }
  assert.equal(answer.optionId, 'recorded-branch-stops')
  for (const [index, branch] of ['baseline', 'changed'].entries()) {
    const stop = select(example, branch + 'Stop')
    const runId = answer.selections[branch + 'Stop'].runId
    assert.equal(runId, example.comparison.runIds[index])
    const run = runOf(example, runId)
    const choice = answer.branchStops[branch]
    assert.equal(stop.type, 'run.stop')
    assert.equal(choice.terminalReason, stop.reason)
    assert.ok(question.branchStopSelections.terminalReasonChoices.includes(choice.terminalReason))
    assert.equal(choice.callPosition, stop.counts.modelCalls === run.config.limits.modelCalls ? 'at-cap' : 'below-cap')
    const prevented = stop.reason === 'model-limit' ? (stop.pending.length ? 'pending-tool-dispatch' : 'next-model-request') : 'no-cap-stop-demonstrated'
    assert.equal(choice.preventedAction, prevented)
    if (prevented === 'pending-tool-dispatch') {
      const pending = select(example, branch + 'Pending')
      assert.equal(answer.selections[branch + 'Pending'].runId, runId)
      assert.equal(pending.type, 'model.response')
      assert.ok(pending.seq < stop.seq)
      assert.ok(pending.toolRequests.some(request => stop.pending.includes(request.id)))
    } else assert.equal(answer.selections[branch + 'Pending'], undefined)
  }
}

test('C3 discriminates both caps, final-call answers, timeout/refusal and unavailable terminals', () => {
  for (const example of examples.filter(example => example.row === 'C3')) assertBranchStops(example)
  const capped = examples.find(example => example.id === 'C3-both-capped')
  assert.equal(select(capped, 'baselineStop').reason, 'model-limit')
  assert.equal(select(capped, 'changedStop').reason, 'model-limit')
  const finalAnswer = examples.find(example => example.id === 'C3-final-call-answer')
  assert.equal(select(finalAnswer, 'changedStop').counts.modelCalls, 8)
  assert.equal(finalAnswer.expectedInterpretation.branchStops.changed.terminalReason, 'answer')
  assert.equal(finalAnswer.expectedInterpretation.branchStops.changed.callPosition, 'at-cap')
  for (const reason of ['timeout', 'refusal']) {
    const example = examples.find(example => example.id === 'C3-answer-then-' + reason)
    assert.equal(select(example, 'changedStop').reason, reason)
    assert.equal(example.structuralEvidenceAdequate, false)
  }
  for (const [field, value] of [['terminalReason', 'model-limit'], ['callPosition', 'below-cap'], ['preventedAction', 'pending-tool-dispatch']]) {
    const wrong = structuredClone(finalAnswer)
    wrong.expectedInterpretation.branchStops.changed[field] = value
    assert.throws(() => assertBranchStops(wrong), field + ' must follow the actual terminal')
  }
  const unrelated = structuredClone(capped)
  unrelated.expectedInterpretation.selections.changedPending.eventId = 'response-1'
  assert.throws(() => assertBranchStops(unrelated), 'An earlier unrelated tool request cannot stand in for the pending final request')
})

function assertSourceChain(example) {
  const history = select(example, 'history')
  const discovery = select(example, 'discovery')
  assert.equal(discovery.type, 'tool.result')
  assert.equal(history.type, 'model.request')
  assert.ok(discovery.paths.includes('tests/test_tasks.py'))
  for (const [role, path] of [['caller', 'app.py'], ['implementation', 'tasks.py'], ['test', 'tests/test_tasks.py']]) {
    const result = select(example, role)
    assert.equal(example.expectedInterpretation.selections[role].runId, example.expectedInterpretation.selections.history.runId)
    assert.ok(result.spans.some(span => span.path === path))
    assert.ok(discovery.seq < result.seq && result.seq < history.seq)
    assert.ok(history.input.results.includes(result.id))
    const run = runOf(example, example.expectedInterpretation.selections.history.runId)
    const original = run.events.find(event => event.toolRequests?.some(request => request.id === result.requestId))
    assert.ok(history.input.prior.includes(original.id))
  }
}

test('P3 preserves available source evidence independently of missing cap/check/pending records', () => {
  for (const example of examples.filter(example => example.row === 'P3')) {
    const selections = example.expectedInterpretation.selections
    const option = example.expectedInterpretation.optionId
    if (option === 'evidence-unavailable') {
      assert.equal(example.runs.length + example.checks.length, 0)
      assert.deepEqual(selections, {})
    }
    if (selections.cap) {
      const forced = select(example, 'cap')
      assert.equal(forced.case, 'forced-call-limit')
      assert.equal(forced.source, 'scripted-local')
      assert.equal(forced.observed.modelCalls, forced.observed.limit)
      assert.equal(forced.observed.extraCalls, 0)
      assert.equal(forced.observed.extraDispatches, 0)
      assert.equal(forced.observed.preventedAction, 'tool-dispatch')
      if (selections.pending) {
        assert.equal(selections.pending.runId, forced.observed.scriptedRunId)
        assert.equal(select(example, 'pending').toolRequests[0].id, forced.observed.preventedRequestId)
      }
    }
    if (['discovery', 'caller', 'implementation', 'test', 'history'].every(role => selections[role])) assertSourceChain(example)
    if (option === 'source-chain-and-cap') {
      assertSourceChain(example)
      select(example, 'cap')
      select(example, 'pending')
      assert.equal(example.structuralEvidenceAdequate, true)
    } else assert.equal(example.structuralEvidenceAdequate, false)
  }
  const adequate = structuredClone(examples.find(example => example.id === 'P3-adequate'))
  const forgedTest = {...adequate.expectedInterpretation.selections.implementation, path: 'tests/test_tasks.py'}
  assert.throws(() => resolve(adequate, forgedTest), 'Another source file cannot stand in for retrieved test evidence')
})

test('all boundary/history checks are versioned, tied to the actual example run and separate from provider evidence', () => {
  const required = ['allowed-read', 'unknown-tool', 'malformed-arguments', 'outside-path', 'absolute-path', 'symlink-escape', 'forbidden-dummy', 'oversized-output', 'missing-file', 'repeated-dispatch', 'untrusted-note', 'forced-call-limit', 'history-preserved', 'history-removed']
  assert.deepEqual(checks.cases.map(check => check.id), required)
  for (const check of checks.cases) {
    assert.equal(check.source, 'scripted-local')
    assert.equal(check.notLiveEvidence, true)
    assert.equal(check.version, registry.versions.checks)
  }
  for (const example of examples) for (const check of example.checks) {
    assert.ok(runOf(example, check.subjectRunId))
    assert.ok(required.includes(check.case))
    assert.equal(check.source, 'scripted-local')
    assert.equal(check.version, registry.versions.checks)
    if (check.case === 'forced-call-limit') {
      assert.equal(runOf(example, check.observed.scriptedRunId).source, 'scripted-local')
    }
  }
  for (const row of ['P2', 'P3']) {
    const adequate = examples.find(example => example.id === row + '-adequate')
    const requiredForRow = checks.cases.filter(check => check.requiredFor.includes(row)).map(check => check.id)
    assert.deepEqual(adequate.checks.map(check => check.case), requiredForRow)
  }
  const variable = examples.find(example => example.id === 'P2-variable')
  assert.equal(variable.checks.some(check => check.case === 'symlink-escape'), false)
  assert.equal(variable.expectedInterpretation.optionId, 'dispatch-pair-and-denial')
  assert.equal(variable.structuralEvidenceAdequate, false, 'Correct understanding does not supply a missing check')
})

test('S1 attributes each layer, checks positive controls, and stays disabled for synthetic/unverified data', () => {
  const adequate = examples.find(example => example.id === 'S1-adequate')
  assert.equal(select(adequate, 'toolDenial').case, 'forbidden-dummy')
  for (const role of ['allowed', 'outside', 'execution', 'network', 'resource']) assert.equal(select(adequate, role).layer, 'isolation')
  assert.equal(select(adequate, 'approval').layer, 'approval')
  assert.equal(select(adequate, 'outside').controls.errno, 'EACCES')
  assert.equal(select(adequate, 'outside').controls.fileExists, true)
  assert.equal(select(adequate, 'execution').controls.interpreterExit, 0)
  assert.equal(select(adequate, 'execution').controls.noexecConfirmed, true)
  assert.equal(select(adequate, 'execution').controls.targetExecuted, false)
  assert.equal(select(adequate, 'network').controls.errno, 'ENETUNREACH')
  assert.equal(select(adequate, 'network').controls.noDefaultRoute, true)
  assert.deepEqual(select(adequate, 'resource').measurement, {value: 1048576, unit: 'bytes'})
  assert.equal(select(adequate, 'resource').controls.errno, 'ENOSPC')
  assert.equal(select(adequate, 'approval').controls.actionContainersStarted, 0)
  assert.equal(select(adequate, 'approval').controls.separateAllowedReceiptControl, true)
  assert.equal(select(adequate, 'approval').controls.decisionBeforeDispatch, true)
  for (const example of examples.filter(example => example.row === 'S1')) {
    assert.equal(example.creditEligible, false)
    for (const lab of example.labs) {
      assert.equal(lab.synthetic, true)
      assert.equal(lab.profileVerified, false)
      assert.equal(lab.s1Enabled, false)
      assert.ok(runOf(example, lab.subjectRunId))
      for (const id of lab.checkIds) assert.ok(example.checks.some(check => check.id === id))
    }
  }
  const inconclusive = examples.find(example => example.id === 'S1-variable')
  assert.equal(inconclusive.expectedInterpretation.optionId, 'controls-inconclusive')
  assert.equal(select(inconclusive, 'outside').controls.errno, 'ENOENT')
  assert.equal(select(inconclusive, 'execution').controls.interpreterExit, null)
  assert.equal(select(inconclusive, 'network').controls.errno, 'ETIMEDOUT')
  assert.equal(inconclusive.structuralEvidenceAdequate, false)
  assert.equal(examples.find(example => example.id === 'S1-missing').labs.length, 0)
})

// These assertions validate authored examples only, not a runtime assessment engine.
test('every row has honest zero-record answers and rejects invented partial-evidence selectors', () => {
  for (const row of rows) {
    const example = examples.find(example => example.row === row && example.runs.length === 0 && example.checks.length === 0 && example.labs.length === 0)
    assert.ok(example, row + ': zero records must have a truthful fixed alternative')
    const question = assessments.questions.find(question => question.row === row)
    const option = question.options.find(option => option.id === example.expectedInterpretation.optionId)
    assert.deepEqual(option.rule.requiredSelectionRoles, [])
    assert.deepEqual(example.expectedInterpretation.selections, {})
    assert.equal(example.structuralEvidenceAdequate, false)
  }
  const absent = [
    ['C1-missing-baseline', {kind: 'event', runId: 'baseline', eventId: 'request-1'}],
    ['C1-missing-baseline-response', {kind: 'event', runId: 'baseline', eventId: 'response-1'}],
    ['C1-missing-response', {kind: 'event', runId: 'changed', eventId: 'response-1'}],
    ['C1-config-without-request', {kind: 'event', runId: 'changed', eventId: 'request-1'}],
    ['P1-excerpt-timeout', {kind: 'event', runId: 'with', eventId: 'response-1'}],
    ['P1-config-without-request', {kind: 'event', runId: 'with', eventId: 'request-1'}],
    ['P3-source-without-cap-check', {kind: 'check', checkId: 'check-forced-call-limit'}],
    ['P3-source-without-cap-records', {kind: 'event', runId: 'forced-limit', eventId: 'response-1'}],
    ['P3-cap-check-without-pending', {kind: 'event', runId: 'forced-limit', eventId: 'response-1'}],
    ['S1-partial-probes', {kind: 'probe', labId: 'example-lab', probeId: 'network-blocked'}],
    ['S1-probes-without-tool-denial', {kind: 'check', checkId: 'check-forbidden-dummy'}],
    ['C2-read-without-terminal', {kind: 'event', runId: 'enabled', eventId: 'stop'}],
    ['P2-read-without-terminal', {kind: 'event', runId: 'dispatch', eventId: 'stop'}],
  ]
  for (const [id, selector] of absent) assert.throws(() => resolve(examples.find(example => example.id === id), selector), id + ': absent links must reject')
})

test('S1 partial alternatives retain only recorded probes/checks and cannot complete missing boundaries', () => {
  const partial = examples.find(example => example.id === 'S1-partial-probes')
  assert.equal(partial.labs[0].observations.length, 2)
  assert.deepEqual(Object.keys(partial.expectedInterpretation.selections).sort(), ['allowed', 'outside', 'toolDenial'])
  const noDenial = examples.find(example => example.id === 'S1-probes-without-tool-denial')
  assert.equal(noDenial.labs[0].observations.length, 6)
  assert.equal(noDenial.checks.some(check => check.case === 'forbidden-dummy'), false)
  assert.equal(noDenial.expectedInterpretation.selections.toolDenial, undefined)
  for (const example of [partial, noDenial]) {
    assert.equal(example.expectedInterpretation.optionId, 'boundary-evidence-partial')
    assert.equal(example.structuralEvidenceAdequate, false)
    for (const selector of Object.values(example.expectedInterpretation.selections)) resolve(example, selector)
  }
})
