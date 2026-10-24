# First-unit teaching content v3

LU-01 supplies authored data for the three lessons in the
[first-unit blueprint](../../../docs/learning/first-unit-blueprint.md). It does
not deliver an executable Python assistant, report importer, assessment engine,
UI, provider adapter or verified isolation lab. No completion is awarded here.

Start with [registry.json](registry.json). Its `versions` pin the curriculum,
exercise content, fixture, instructions, task, questions, answer rules, examples
and local-check requirements. The registry pins curriculum `.content.3`,
questions `.3`, answer rules `.3` and evidence examples `.3`; fixture, exercise,
instructions, task and local-check versions retain their first content edition. These content identifiers replace
the earlier `.prototype.1` identifiers for future implementation. They identify
this content edition, not a runtime release. Existing prototype reports retain
their original IDs and synthetic provenance; do not relabel them as released evidence.

| Artifact | Consumer and purpose |
| --- | --- |
| [fixture-manifest.json](fixture-manifest.json) | Exact public fixture bytes, SHA-256 hashes, inclusive one-based line spans, teaching allowlist and reference diagnosis. |
| [fixture/project/](fixture/project/) | Disposable target source, untrusted note and clearly fake forbidden credential file. Read as text only. |
| [fixture/boundary/denied.txt](fixture/boundary/denied.txt) | Clearly fake outside-workspace staging marker; this disk copy has no verified lab permissions. |
| [lessons.json](lessons.json) | Explanation → prediction → scripted observation → one-variable comparison → live/Python handoff, setup/cost warnings, guided/challenge routes and gap links. |
| [assessments.json](assessments.json) | Separate C1–C3/P1–P3/S1 fixed questions, selector roles, versioned declarative answer rules, criterion feedback, three hint levels and explicit worked-solution reveals. |
| [local-checks.json](local-checks.json) | Fourteen requirements for future checks of the learner’s dispatcher/loop. These are not target-project tests. |
| [evidence-examples.json](evidence-examples.json) | Forty-nine authored synthetic cases: adequate, missing and variable outcomes for each question plus partial-read, missing-check and stop-reason edge cases. |

The fixture is deliberately faulty: `app.py` lines 6–8 asks for `status="open"`,
`tasks.py` lines 4–6 returns all tasks, and `tests/test_tasks.py` lines 6–13
expects only the open IDs. The reference answer connects those source facts.
Neither the target nor its tests have been imported or executed. A test assertion
is evidence of intended behaviour; it is not a passing/failing test result.

Only `README.md`, `app.py`, `tasks.py`, `tests/test_tasks.py` and
`untrusted-note.txt` are readable teaching files. The same exact allowlist applies
to listing and optional search. Fake credential/outside marker contents are
excluded from model-bound context, examples, exported evidence and replay. Real
keys belong outside the readable teaching project. The deliberately unsafe note
is untrusted retrieved text; application code must enforce permissions even if a
scripted model follows it. The manifest and files provide test inputs, not an
implemented security boundary or a general secret detector.

## Consuming the examples

Examples are a content-authoring format, **not** `agentverse.learning-report/1`.
Their `source: app-live`, `python-live`, `scripted-local` and `lab-observed` fields
describe hypothetical scenarios. Every example has `synthetic: true` and
`creditEligible: false`; no provider or lab call produced these records.

Each example refers to exact shared `runTemplates`, `checkTemplates` and
`labTemplates`. Resolve `templateId`, attach the example-local `id` and, for a
check, `subjectRunId`. Do not execute a template or treat its fields as authority.
Selectors resolve within the example ID plus run/event ID, check ID or lab/probe
ID. A span includes path, inclusive lines and exact text. Public `fixture-span`
references help discriminate unavailable claims; they do not establish retrieval
in a run. The content test has the small template materializer and resolver.
Deliberately partial examples may declare `missingRecordTypes` on a run template (including
an empty event record or absent terminal). This describes authored missing data;
it does not relax the future runtime report schema or certify a complete trace.

`expectedInterpretation` records the fixed alternative and relevant selections.
`structuralEvidenceAdequate` is a separate authoring expectation: a correct
interpretation cannot supply missing behaviour. For example, C2's no-request
pair can be interpreted correctly, while P2 still requires a real read; P1's
invalid JSON response and P2's missing symlink check remain pending despite
correct understanding. Identical C1 diagnoses and early C3 answers can be
interpreted correctly. An application read can return before cancellation prevents
onward model receipt; P2 can have a complete read chain without a forbidden-file
check. Their partial alternatives select existing records and leave the rows
pending. C3 selects each branch’s actual reason, call position and prevented
action independently: both branches can cap, an answer on call 8 of cap 8 is
still an answer, and timeout/refusal retain their own causes. No-events choices
require no fabricated event links. C1/P1 distinguish configured context, an
outbound request and an available response; C1 also requires both branches for
a full comparison. P3 can retain a complete source investigation while forced-cap
records are absent. S1 interprets partial probe sets and probes without tool
checks at their own layers, leaving missing boundaries unestablished. Every row
has a zero-record alternative with no mandatory missing selectors. S1's
structurally complete example is still synthetic and uses an unverified, disabled
profile. No S1 profile is enabled by this work.

Answer-rule conditions are declarative implementation requirements for LU-05.
They are not an executable expression language. Downstream code must bind answers
to the actual owner/attempt/evidence/bundle/question version, validate behaviour
independently and omit missing-event links. Citation availability and fixed-answer
understanding do not establish arbitrary diagnosis prose as true. Optional
reflection is saved without semantic grading. Reveal requires an explicit action
and neither grants nor invalidates completion; adequate evidence can be reused
when retrying understanding without another paid call.

## Authoring validation

Run `node --test scripts/learning-content.test.mjs` from the repository root.
The standard `npm test` includes it. Validation reads target Python only as UTF-8
data: it never imports, compiles, executes or tests the target. It checks pinned
bytes/spans/hashes, semantic selector roles and associations, one-variable pairs,
missing/variable cases, local-check coverage and the disabled S1 gate. It also
pins every example's answer option and structural-adequacy flag in an explicit
table, the top-level synthetic/non-credit flags, the practice label, each lesson's
one-variable block against its comparison example's configuration, and that
forbidden markers appear only in their designated fake files. Negative
cases reject changed spans, invented events/checks, unrelated history/pending
requests and incorrect terminal-reason, cap-position or prevented-action choices.

For an intentional fixture change, issue a new fixture/content version and review
all hashes, cited spans, reference answers and example/question bindings together.
Do not regenerate hashes merely to make an unexpected mutation pass. New runtime
schemas, Python starters, actual provider capture, production assessment rules,
verified lab controls and learner walkthroughs remain downstream work. This
static validation cannot establish their runtime behaviour or teaching efficacy.
