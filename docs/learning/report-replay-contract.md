# Run reports, assessment bundles and single-assistant replay

Status: ticket #4 resolved by a bounded logic prototype, 2026-10-24. This is a
**proposed v1 contract**, not an application API or a completed importer. The
[observed results](report-prototype-results.md) distinguish executed synthetic
scenarios from release work. No Python exercise, provider call or lab was run.

Inputs: [first-unit blueprint](first-unit-blueprint.md),
[provider boundary](provider-compatibility.md),
[profile/progress policy](profile-progress-design.md),
[decision map](../learning-decision-map.md), [vocabulary](../../CONTEXT.md).

## Decision and evidence standard

A report can carry enough structured evidence for bounded learning checks and
faithful replay. Accept imported Python, local-check and lab evidence as
**learner-supplied declarations**. A report claiming `python-live` declares actual
provider execution; it does not establish it independently. Response IDs, hashes,
exporter versions, counters and check observations are equally unauthenticated.
This preserves the blueprint's learning-completion standard, not certification
that an arbitrary uploaded program really ran. Never execute uploaded code or
contact a provider to authenticate an import.

App observation is a separate, trusted capture channel: the server allocates the
learning-run handle, captures safe events and commits the pre-run prediction.
An import cannot enter that channel by setting `source: app-live`. No owner,
attempt, completion, understanding answer or trusted provenance in a file grants
authority. Bind those records using the authenticated profile and server state.

Keep synthetic material visibly marked at every stage. The prototype has
`behaviour`, `understood`, `conditionalSatisfied` and `awardable` as separate
derived results. The first three expose what a fixture demonstrates structurally;
`synthetic: true` always makes `awardable` false. No synthetic report used here
completed any checkpoint. A user can falsify an imported synthetic flag just as
they can falsify a live flag; this is not an anti-fraud mechanism.

## Versioned envelope and records

Use UTF-8 JSON, schema `agentverse.learning-report/1`. Reject unknown versions,
unknown fields and missing fields; do not guess a migration or discard evidence
silently. All collections are present, including empty ones. Nullable fields use
JSON `null`, never invented zeroes. The full illustrative wire shapes are in
[challenge.json](report-examples/challenge.json) and
[p1.json](report-examples/p1.json). The pinned, entirely synthetic teaching inputs
are in [fixture-manifest.json](report-examples/fixture-manifest.json).

| Record | Required fields and meaning |
| --- | --- |
| Envelope | `schema`, `reportId`, `synthetic`, `versions`, `runs`, `checks`, `comparisons`, `labs`, `bundles`. No credentials, owner, answer/pass flags or raw provider payloads. |
| Versions | `curriculum`, `exercise`, `fixture`, `runner`. The prototype accepts `unit1.prototype.1`, `investigate.prototype.1` and `task-list.prototype.1`; these are demonstration IDs, not a released curriculum. Record checker, question and canonicalization versions in server assessment/import metadata. |
| Run | Stable external `id`, declared `source`, `connection`, frozen `config`, ordered `events`. Sources are `python-live`, `app-live`, `scripted-local`; scripted runs have a null connection. Each comparison branch is its own run with fresh history. |
| Connection | `provider`, exact `model`, `route`, `profileVersion`. Normalized profiles: OpenAI/OpenRouter `responses`, Anthropic/MiniMax `messages`, Moonshot `chat-completions`. These names describe the proposal from #2, not runtime verification. Preserve slash-qualified gateway model IDs. |
| Config | Immutable `instructions` and `task` registry IDs, `settings`, supplied `context` spans, advertised `tools`, finite `limits`. Resolve prompt/task IDs against versioned teaching content; the example manifest includes their exact text. No learner environment dump or arbitrary request headers. |
| Settings | `outputTokens` and `sampling: provider-default` in this prototype. A released provider profile must enumerate any additional accepted settings and defaults; an unrecorded setting cannot be treated as controlled. |
| Span | `path`, one-based inclusive `start`/`end`, exact `text`. Only pinned public fixture spans are accepted here; reported bytes must equal the manifest. Do not normalize path escapes or trim/repair content into an accepted span. |
| Local check | `id`, `source: scripted-local`, `subjectRunId`, known `case`, `observed`. Observations record decision, whether reading/disclosure occurred, numeric counts/limits, extra outbound calls and history inclusion/missing-result detection. No imported `passed: true` is authoritative. |
| Comparison | `id`, one changed `variable` (`context`, `tools`, `modelCalls`), ordered two-element `runIds`. Frozen connection/settings and other config must match. First run is baseline, second changed. |
| Bundle | `id`, outcome `row`, `runIds`, `checkIds`, nullable `comparisonId`. These are proposed associations for checking, never imported completion. One report can contain distinct P1/P2/P3 bundles. A bundle is immutable with its report. |
| Lab observation | `id`, `source: lab-observed`, `profileVersion`, `subjectRunId`, `checkIds`, `observations`. Each probe has `probeId`, `layer`, `decision`, nullable numeric `measurement` with explicit unit. The linked Python run/checks must exist. |

Lab probes can represent allowed reads, outside-boundary denial, blocked execution,
blocked network, resource stop and approval decline. Layers are `tool`, `approval`
or `isolation`; measurements use `ms`, `bytes` or `operations`. Ticket #5's
[lab proposal](isolation-lab.md) now specifies concrete probes, layers, measurements
and release registration gates. Its descriptor is proposed/unverified, with S1
disabled; no actual lab ran. An unknown/unverified lab profile **cannot satisfy
S1**, even with all six claimed observations. Production S1 also needs an explicit
bundle-to-lab association and validated questions/checker as described there.

For the pilot, tools are `list_files`, `read_file` and optional `search`.
Model-originated tool requests carry a stable local request ID, name and safe
arguments; the prototype only normalizes `{path}`. A released exporter needs a
versioned, bounded representation of search/line-range arguments and safe
argument-parse failures before offering them. Do not forward arbitrary tool
argument objects. Tool names are data, never functions to invoke on import.

## Events and ledger invariants

Each event has a unique run-local `id`, contiguous `seq` starting at one,
nondecreasing finite `atMs` from run start, and one of four types. Sequence owns
ordering; clocks never fix an out-of-order trace. Event IDs need not be provider
call IDs. Stable selectors use `(evidence ID, run ID, event ID)`, not an array
position or animation timestamp.

| Event | Payload and checks |
| --- | --- |
| `model.request` | Unique `callId`; safe `input.prior` references preceding assistant responses; `input.results` references preceding tool-result events. Count the outbound invocation before sending. Initial context comes from frozen config. No opaque continuation blocks are exported. |
| `model.response` | Matching `callId`, nullable `responseId`, normalized `stop`, original safe `providerStop`, ordered `toolRequests`, nullable safe `text`, nullable parsed `answer`, `usage`. There is no overlapping invocation in this sequential prototype. A tools stop requires actual recorded requests. |
| `tool.result` | Matching `requestId`, `decision` (`allowed`, `denied`, `missing`, `truncated`), returned `spans`/`paths`. Request IDs cannot be reused. Allowed reads must match the requested path and advertised tool. Denial/missing results contain no file data. Results count against dispatch and byte limits. |
| `run.stop` | One last event: `reason`, `counts`, complete `pending` request IDs. Recompute model calls, dispatches and output bytes and compare to claimed counts. Missing terminal records are rejected; exporters must record interruption explicitly. No later event is accepted. |

Normalized response/terminal outcomes distinguish answer, tools (response only),
model/tool limit (terminal only), provider error, invalid response, truncation,
refusal, timeout and cancellation. Unknown values are rejected. A successful
terminal requires a final parsed answer and no unanswered invocation or pending
tool request. Limits are checked **before** the next action; reaching the model
cap with pending requests permits no further dispatch or synthesis call.
A lost response may leave a counted outbound request followed by timeout/cancel/
provider-error termination. No known usage is inferred from it.

`usage.inputTokens` and `outputTokens` are independently nullable. `cost` is null
or `{kind: reported|estimated, amount, unit: USD|credits}`. Amount is an exact
nonnegative decimal **string**, up to 12 integer and 9 fractional digits, with no
exponent or leading zeroes except `0`; preserve its spelling. Never turn unknowns into
zero or credits into dollars. A released cost estimate needs its dated price
source in trusted metadata. SDK generation retries and hidden output-budget
doubling stay disabled; any actual outbound retry is a new counted invocation.
A deliberate retry after failure starts fresh run identity/configuration.

Final answers contain `diagnosis`, bounded citations to a `context` span or
tool-result event, and a caveat recording whether the target was executed.
An answer stop requires the **entire** safe output text to parse as JSON and
match the stored parsed object. No substring extraction, paid repair or wrapper
stripping. Invalid outputs can be recorded with `stop: invalid-response`, safe
text and null parsed answer, for feedback without successful investigation credit.

## Bounds and capture safety

These are proposed teaching defaults/maxima exercised by the prototype, not
provider-billing guarantees or validated optimal limits:

| Boundary | Proposed limit |
| --- | --- |
| Import | 256 KiB of UTF-8 JSON before parse; maximum nesting depth 20; reject duplicate JSON members and trailing data. No archive, code execution or remote URL fetch. |
| Envelope | 8 runs, 512 total events, 256 events per run; 32 local checks, 4 comparisons, 2 lab records, 16 bundles. |
| Run defaults and maxima | 8 outbound model calls; 16 tool dispatches; 4,096 bytes per tool result; 32,768 total tool-result bytes; 120,000 ms timeout. P1 branches use one call and no tools. Lower finite limits are permitted. |
| Fields | IDs 80 ASCII identifier characters; model IDs 160 characters including `/`; paths 120 characters; final diagnosis 2,000 characters; text/spans 8,192 characters; at most 8 citations/response tool requests. Total byte limit still applies. |
| Tool bytes | UTF-8 bytes of canonical `{spans,paths}` result data in this prototype. Released exporters and server checker must use the same definition, including explicit truncation metadata when supported. |

Reject an oversized submission; never truncate it into an apparent pass. Explicit
truncated evidence may be replayed but cannot support omitted spans. Separate
transport byte accounting from usage and provider context/output limits.

Capture from an allowlist **before** export: authored prompt IDs, public fixture
spans, safe tool denials, normalized final output and metadata. Keep credentials,
headers, forbidden contents, raw environment values and signed/encrypted/private
provider reasoning/continuation state out of this representation. Full private
continuation still belongs in the execution transport per #2. Recorded history
references show the exporter's claim about inclusion; they do not prove the
provider accepted correct private state. Verify adapters against real SDKs later.

Preview locally before upload and validate independently on the server. Unsafe
content must be removed at its source and freshly exported; do not retain the
raw rejected body or log it. The prototype's few fake-secret patterns and exact
fixture checks demonstrate rejection paths, **not general secret detection**.
Arbitrary free-text diagnosis/provider strings can still hide unknown secrets;
release needs real capture controls, bounded scanners and safe previews. Display
all imported text as inert text, with no HTML/Markdown execution or automatic
links/fetches. Scenario 59 only exercised data handling, not a browser renderer.

## Assessment and feedback

Assessment has three stages: import validity, per-bundle behavioural adequacy,
then an understanding response bound to that exact bundle/question version.
Structurally invalid or unsafe data is rejected without publication. A valid
report with missing learning evidence is retained for replay and targeted pending
feedback. A provider failure is unavailable evidence, not a wrong learner answer.

| Row | Coherent evidence requirement |
| --- | --- |
| P1 | One Python no-tool, no-context/excerpt comparison. Match all frozen config except context; fresh initial histories; no dispatched tools. The excerpt branch has a complete parsed answer with available citation spans. A good agent investigation alone cannot establish P1. |
| P2 | One Python live run with a model-originated allowed `tasks.py` read, matching result and original assistant request carried into the later real request, supported final citations, and all required dispatcher checks tied to this run. |
| P3 | One Python live investigation discovers the file set before reading caller/implementation/test; its final request carries those results and assistant outputs; final answer cites all three with valid retrieved spans and the unexecuted-target caveat. Same boundary checks plus forced-limit and retained/removed-history checks. A limit stop alone is insufficient. |
| C1–C3 | Server-observed app comparison plus server-recorded pre-run prediction and event-linked interpretation. Respect context/tools/cap differences. Identical answers or a legitimate early answer can be interpreted correctly. A C2 pair with no requested tool supports “not demonstrated,” never invented tool activity. Imports cannot establish app capture. |
| S1 | A Python run plus relevant boundary checks, actual supplied-lab observations under a registered verified profile and a layer-attribution understanding question. Pending until the lab release and production checker are validated; #5's resolved proposal and dispatcher checks are insufficient. |

The local case set covers allowed read, unknown tool, malformed arguments, outside
path, absolute path, symlink escape, forbidden dummy file, oversized output,
missing file, repeated dispatch and an untrusted note. P3 adds forced call-limit,
history-preserved and history-removed observations. Compare numeric counters with
the declared limits; a stop before the cap cannot establish forced-limit behaviour.
Associate check results with the actual runner/exercise version; imported claims
still cannot prove that version of the learner's code generated the observations.

Understanding answers live outside the report. Record owner, attempt, immutable
evidence ID, bundle ID, question version, selected alternative and event/span/check
selectors. The prototype's P1 alternative identifies context entering the request;
P2 identifies the dispatcher/result pair and forbidden-file denial; P3 identifies
the ignored status/source chain and the next action blocked by the forced cap.
Selections must identify the actual relevant records, not any tool event.
Record predictions before an app run through its trusted learning handle; a
learner-submitted `predictionBefore` boolean cannot establish chronology.

This prototype uses a tiny fixed question registry, not finished teaching content.
It exercised C2's no-request interpretation and C3's answer/limit interpretation;
full C1 span discrimination, C2's executed-pair question and S1 layer questions
still need authoring/validation with the supplied activities. No arbitrary prose
grader exists. Citation availability plus a correct fixed answer does not prove
the model's diagnosis prose is true; the prototype intentionally accepts inert
arbitrary diagnosis text when structure/evidence remains adequate.

Feedback names the unmet row, missing check or relevant run/event. The observations
include `agent.v9: missing carried result v7` and missing symlink/forced-limit
checks. A released feedback record should carry a stable criterion code,
evidence/event locator and hint key, with the blueprint's progressive hints and
explicit solution reveal. The prototype does not implement hint UI or solutions.
Retry an understanding question on unchanged evidence without new calls. Preserve
earlier adequate assessments after a wrong retry or failed later practice.

## Import identity, associations and deletion

Use #3's conditional durable commit for production; the prototype only copies
in-memory records. Resolve owner/attempt from trusted context and validate the
submission before publication. Deduplicate within that owner using a server hash
over **validated JSON with recursively sorted object keys, original array order
and unchanged string content**. Ignore JSON formatting/key order and integer
lexical spelling; do not normalize Unicode text, arrays, decimal-cost strings or
diagnostic prose into “equivalence.” Reject
duplicate object members first. Save the canonicalization version. Fingerprints
are content identities, not authentication.

The prototype computes SHA-256. All numeric fields are bounded nonnegative safe
integers; reject negative zero. Monetary amounts use decimal strings so Python
and JS do not independently round floats. Canonical integers use decimal without
exponents, strings use minimal JSON escapes and UTF-8 without Unicode normalization,
and object keys sort lexically (wire keys are fixed ASCII). Reject unpaired
surrogates. A Python/Node comparison over the four example reports produced equal
fingerprints; this is a small observed interoperability check, not a production
canonicalization/parser conformance suite. Changes require explicit versioning.

An operation ID binds owner, attempt and payload hash. Exact retries return the
committed result. Same content under a new operation reuses evidence and can add
an explicit attempt association. Reusing an operation for another payload/attempt
conflicts. Same external report ID with changed accepted content conflicts;
same owner/run ID with changed run content also conflicts, even in a new envelope.
Corrected runs receive new run/report IDs and leave earlier evidence intact.
Run IDs are stable external identities; event/check/bundle IDs are report/run-local.
For readability examples use short synthetic IDs; exporters must generate
collision-resistant identities. Equal content owned by someone else remains a
separate private record. A fresh envelope for an unchanged run grants no extra
accomplishment; checkpoint state is derived per outcome.

One report may support several outcomes and attempts, but never union unrelated
investigations into a missing source chain. Record each successful assessment's
exact bundle and answer revision. Deleting a report removes it from every owned
attempt and removes dependent answers/assessments, then recomputes against surviving
bundles. Independent P1 evidence survives removal of P2/P3 evidence. Deleting an
attempt removes its answers; keep evidence used by other attempts. Fence stale
operation retries after either deletion. Explicit reimport uses a fresh operation
and current attempt, with no resurrection of old answers. Whole-profile fencing,
Blob cleanup and export remain #3 implementation work.

## Replay projection and existing code

Project exactly one presentation record per recorded event. Keep source event ID,
sequence, elapsed time, provenance and synthetic label. One actor is `assistant`;
there is no invented delegation, orchestrator, specialist, approval or handoff.
Model requests/responses-with-tools show work; tool results show their decision;
the parsed final response shows a result; only an answer terminal completes the
**run**. A run-complete label never means a checkpoint is complete. Limit/error/
timeout/refusal/interruption keep their exact terminal reason and pending requests.
No report import or replay triggers a model call or resumes private history.

Source inspection at `efbba12` found:

- [shared/trace.ts](../../shared/trace.ts) defines team-oriented `RunEvent` /
  `LiveEvent`; `Usage` requires numeric cost/tokens and `source: live` is a runtime
  stream convention. Neither is the report contract or an authentication proof.
- [src/model.ts](../../src/model.ts) always creates orchestrator status and derives
  specialist assignment cards. Its completion projection cannot be reused unchanged.
- [src/Office.tsx](../../src/Office.tsx) always renders an orchestrator station;
  handoffs/visits use `from`/`to`. Add a single-assistant presentation mode rather
  than rename a fake team or synthesize delegates. No office change was built here.
- [src/lessons.ts](../../src/lessons.ts) and
  [src/main.tsx](../../src/main.tsx) use prepared mission events and quiz/browser
  completion. The alternate shell shares that state. Reuse event selection and
  elapsed playback concepts, not old completion rules or a new paid run.

Replay has an equivalent ordered text view. Missing event gaps are errors, never
filled with animations. Duration comes from recorded `atMs`; playback pacing is
presentation only. Stop animation on resume; show office only inside relevant
activities. Visual rendering, reduced motion, mobile layouts and both shells
remain #6/implementation validation. No browser or 3D replay was exercised here.

## Resolution boundary

The contract, synthetic examples and observed transitions answer #4 without a
new policy choice, ADR or investigation ticket. Remaining concerns are explicit
release work: production schema/parser and canonical bytes in Python/TS, authored
fixtures/prompts/questions, safe capture/redaction, real five-provider exports and
continuation, secure app provenance, durable/fault/concurrent deletion checks and
single-assistant rendering. #5 owns lab enforcement/profile registration; #6 owns
the complete journey. This session stops before either ticket or product work.
