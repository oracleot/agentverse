# Run reports, assessment bundles and single-assistant replay

Status: ticket #4 resolved by a bounded logic prototype, 2026-10-24. This is a
**proposed v1 contract**, not an application API or a completed importer. The
[observed results](report-prototype-results.md) distinguish executed synthetic
scenarios from release work. In that prototype no Python exercise, provider call or lab
was run; this says nothing about the maintained implementations described below.

LU-02 turns the structural half into a maintained TypeScript parser/validator and
canonicalizer in `shared/learning/report/` and a Python one in
`python/agentverse_learning/report`, held together by language-neutral conformance
vectors in `shared/learning/report/conformance/`.
Where this document and those vectors disagree, fix them together. LU-02 owns
structural validity and canonical bytes only: learning adequacy (LU-05), import
publication and deduplication (LU-06/LU-03), export (LU-08) and replay UI (LU-13)
remain separate. Structural validity never means a tool, provider or lab ran.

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
[p1.json](report-examples/p1.json); [limited.json](report-examples/limited.json),
[app.json](report-examples/app.json) and the compact S1 shape in
[s1.json](report-examples/s1.json) are further synthetic regression inputs. The
pinned, entirely synthetic teaching inputs are in
[fixture-manifest.json](report-examples/fixture-manifest.json).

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
| Comparison | `id`, one changed `variable` (`context`, `tools`, `modelCalls`), ordered two-element `runIds`. Frozen connection/settings and other config should match; structurally only the two distinct runs must exist, and a mismatched pair is a valid report with inadequate evidence (LU-05), not an import error. First run is baseline, second changed. |
| Bundle | `id`, outcome `row`, `runIds`, `checkIds`, nullable `comparisonId`, nullable `labId`. These are proposed associations for checking, never imported completion. One report can contain distinct P1/P2/P3 bundles. A bundle is immutable with its report. `labId` is the explicit S1 bundle-to-lab selector below. |
| Lab observation | `id`, `source: lab-observed`, `profileVersion`, `subjectRunId`, `checkIds`, `observations`. Each observation has `probeId`, `layer`, `decision` and `measurement`: `null` or `{value, unit}` (a nonnegative integer with an explicit unit). The linked Python run/checks must exist. `profileVersion` is an opaque declared label; the record carries none of the profile-registry fields (digests, verification lists, enable flags). |

Lab probes can represent allowed reads, outside-boundary denial, blocked execution,
blocked network, resource stop and approval decline. Probe IDs are `allowed-read`,
`outside-blocked`, `execution-blocked`, `network-blocked`, `resource-stop` and
`approval-declined`, at most one observation per probe; layers are `tool`,
`approval` or `isolation`; decisions `allowed`, `denied` or `stopped`; measurements
use `ms`, `bytes` or `operations`. The wire does not pin which layer/unit a probe
uses; the released profile and checker own that. Ticket #5's
[lab proposal](isolation-lab.md) now specifies concrete probes, layers, measurements
and release registration gates. Its descriptor is proposed/unverified, with S1
disabled; no actual lab ran. An unknown/unverified lab profile **cannot satisfy
S1**, even with all six claimed observations. Production S1 also needs validated
questions and checker as described there.

**S1 bundle-to-lab association (decided in LU-02).** A bundle carries a nullable
`labId`. Row-specific rules, all structural:

- Row `S1`: `labId` must be non-null and name a lab in this report (`bundle.lab-required`,
  `ref.unknown-lab`). Row anything else: `labId` must be `null` (`bundle.lab-forbidden`).
- The named lab's `subjectRunId` must be one of the bundle's `runIds`
  (`bundle.lab-subject`) and every lab `checkIds` entry must be in the bundle's
  `checkIds` (`bundle.lab-checks`).
- For every lab, each linked check must exist and have the lab's `subjectRunId` as
  its own `subjectRunId` (`lab.check-subject`).
- Nothing is ever resolved by guessing. A single lab that would fit does not
  substitute for a missing `labId`; with two labs, only the explicit `labId` counts.
  An unreferenced lab is allowed and simply establishes nothing.

The `labId` member is required in every bundle (use `null`); the prototype examples
gained `"labId": null`, which changes their fingerprints (below). A structurally valid
lab, even with all six probes, even naming a proposed profile ID, remains
learner-supplied and unverified: registry verification, the question and the checker
stay LU-15/LU-05 work.

For the pilot, tools are `list_files`, `read_file` and optional `search`. Model-
originated tool requests carry a stable local request ID, a `name` and safe `args`.
Tool names are data: a bounded identifier, never a function to look up or invoke on
import. `args` is a closed record whose member set selects exactly one form (this is
the versioned `agentverse.learning-report/1` tool-argument representation):

| Form (member set) | Allowed for | Bounds |
| --- | --- | --- |
| `{path}` | `list_files`, `read_file` | `path` 1-120 characters |
| `{path, start, end}` | `read_file` | one-based inclusive lines, 1 to 100,000, `end >= start` |
| `{query}` / `{query, path}` | `search` | `query` 1-120 characters, optional `path` scope |
| `{kind: "malformed", reason}` | any tool name | `reason` is one of `not-json`, `not-object`, `missing-field`, `unknown-field`, `wrong-type`, `out-of-range`, `too-large`, `unknown-tool` |

The form is chosen by the exact member set, so one member whose *name* contains commas
(`"path,query"`) is never an alias for a multi-member form. Any other member set is
rejected (`tool.args-shape`); arbitrary argument objects are never forwarded. The
malformed record never carries the raw argument. A name outside the three registered
tools (a hallucinated tool) is recorded as data but its `args` must be
`{kind: "malformed", reason: "unknown-tool"}` (`tool.args-unknown-tool`); conversely
`reason: "unknown-tool"` is accepted only on an unregistered name (`tool.args-shape`).
Tool names, `responseId` and `providerStop` all use the identifier grammar of the field
table below (`[A-Za-z0-9][A-Za-z0-9._-]{0,79}`). An exporter must never alter, truncate
or escape a value to fit: a model-originated tool name that is not such an identifier
is recorded as the fixed placeholder `unregistered` (an unregistered name, so
`reason: "unknown-tool"`), and a provider `responseId` or `providerStop` that does not fit is recorded as
`null`. The placeholder is a reserved exporter convention, not a registry entry or a
tool: the validator treats `unregistered` as an ordinary unregistered identifier, so a
model-emitted tool literally named `unregistered` cannot be told apart from it.

**Paths and scopes.** All paths in requests, spans, citations and listings are
fixture-relative *canonical* paths: non-empty, `segment(/segment)*`, no leading or
trailing `/`, no empty, `.` or `..` segment. The root scope is spelled exactly `.`.
A *fixture directory* is any proper prefix (at a `/` boundary) of a pinned fixture file
path. Nothing is normalized, so `./x`, `tests/`, `../x`, `/etc/passwd` and a symlink-
escape attempt are all representable as the *requested* path. Import cannot test what
a dispatcher did; it can verify only that no non-fixture data was returned and that a
request with a non-canonical or outside scope has no `allowed` or `truncated` result
(`result.scope-invalid`) and a denied or missing result carries no data
(`result.data-forbidden`). For results that do carry data, per tool:

- `read_file {path}`: `path` must be a fixture file. The result carries only spans
  (never `paths`); an `allowed` result has at least one; each span's `path` equals the
  requested path, and with `{path,start,end}` lies within `start..end`
  (`result.path-mismatch`, `result.range-mismatch`).
- `list_files {path}`: `path` must be `.` or a fixture directory. The result carries
  only `paths` (no spans). Each entry is a fixture-relative file or directory path
  strictly inside the scope (`result.path-mismatch` otherwise; an entry naming nothing
  in the fixture is `span.unknown-path`). Recursive and non-recursive listings are both
  valid, so an `os.listdir`-style `["app.py", "tasks.py", "tests"]` for `.` is accepted;
  directory entries have no trailing slash and are never relative to the scope.
- `search {query, path?}`: an absent `path` means `.`. The scope may be `.`, a fixture
  directory or a fixture file. The result carries only spans, each inside the scope (a
  file scope allows that file only; a directory scope allows paths below it at a `/`
  boundary).

A malformed request, an unregistered name or a tool the run did not advertise must have
a `denied` result (`result.decision-not-denied`).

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

The validator implements these as an explicit sequential state machine, in event
order (event ID `context` is reserved for citations):

- `model.request`: refuse when the call cap is already reached (`ledger.model-limit-
  exceeded`), an invocation is still outstanding, or any earlier tool request lacks a
  result (exact order: "Ledger check order" below). `prior` lists unique preceding `model.response` IDs and
  `results` unique preceding `tool.result` IDs, each in event order. Omitting them is
  representable (adequacy is judged later); naming a missing, later, self or wrong-type
  event is not.
- `model.response`: must answer the single outstanding request with the same `callId`.
  `tools` is the only stop followed by more work; every other response stop must be
  followed directly by the `run.stop` (a retry starts a new run). Only a `tools` stop
  has tool requests (at least one). Request IDs are never reused across the run.
- `tool.result`: answers exactly one unanswered request exactly once, in any order.
  Before it is accepted, check the model-call cap (`ledger.dispatch-after-model-limit`),
  dispatch cap, per-result bytes and cumulative bytes; every result, including a
  denial, counts as one dispatch and its canonical `{spans,paths}` bytes.
- `run.stop`: counts, then pending set (as a set, no repeats). `answer` needs the
  immediately preceding response to be an answer and no pending or unanswered work.
  `invalid-response`, `truncation` and `refusal` need that same response stop;
  `timeout`, `cancellation` and `provider-error` may also end after a `tools` response,
  a result or an unanswered request. `model-limit` needs the call cap reached;
  `tool-limit` needs pending requests. Any other unanswered invocation is invalid.
  A `timeout` terminal may be recorded after the deadline; no other event may be.
  `tool-limit` is accepted whenever requests are pending and no further model call is
  outstanding, whether or not a dispatch or byte cap was demonstrably reached: the
  ledger holds no result for the next, unexecuted request, so it cannot recompute that
  the cap would have been hit.

**Ledger check order.** The ledger stage examines runs in report order and reports at
most one error per run: the first failing check below, after which that run is not
examined further. A *previous event* means the event just before this one. A run with no
events is a shape error. For event `i` (0-based), apply in order:

1. A `run.stop` already occurred: `ledger.post-stop`.
2. `seq != i + 1`: `ledger.seq`.
3. `id == "context"`: `ledger.reserved-id`; else `id` seen earlier in this run: `ledger.duplicate-id`.
4. `atMs` less than the previous event's: `ledger.time-order`.
5. `atMs > limits.timeoutMs`, unless this is a `run.stop` with reason `timeout`: `ledger.timeout-exceeded`.
6. The previous event is a `model.response` whose stop is not `tools` and this event is not a `run.stop`: `ledger.response-not-terminal`.
7. By type:
   - `model.request`: (a) model requests so far `>= limits.modelCalls`: `ledger.model-limit-exceeded`; (b) an invocation is outstanding: `ledger.overlapping-request`; (c) any tool request is unanswered: `ledger.request-with-pending`; (d) `callId` seen: `ledger.duplicate-call-id`; (e) each `input.prior` entry in order, then each `input.results` entry: not a preceding event `ledger.reference-unknown`, preceding event of the wrong type (response for `prior`, tool result for `results`) `ledger.reference-type`, not strictly later in the ledger than the previous entry `ledger.reference-order`. Then the call is counted and outstanding.
   - `model.response`: (a) none outstanding: `ledger.response-unmatched`; else `callId` differs: `ledger.call-id-mismatch`; (b) stop `tools` with no tool requests: `ledger.tools-stop-empty`; (c) other stop with tool requests: `ledger.tool-requests-unexpected`; (d) each tool request in order whose `id` was used by any earlier request of this run, including earlier in this response: `ledger.duplicate-request-id`; (e) a non-answer stop with a non-null `answer`: `answer.unexpected`; an `answer` stop with null `text`: `answer.missing` at `text`, else null `answer`: `answer.missing` at `answer`; `text` not strict JSON: `answer.text-not-json`; parsed text differs from `answer` (compared by canonical form): `answer.mismatch`; then each citation in order: evidence `context` is the run's `config.context`, otherwise it must be the ID of a preceding `tool.result` or `answer.citation-unresolved` at `evidenceId`; no span of that evidence has the citation's `path`: `answer.citation-unresolved` at `path`; none of those spans covers `start..end`: `answer.citation-range`.
   - `tool.result`: (a) `requestId` was never requested: `ledger.result-unmatched`; (b) already answered: `ledger.result-duplicate`; (c) model requests so far `>= limits.modelCalls`: `ledger.dispatch-after-model-limit`; (d) dispatches so far `>= limits.toolDispatches`: `ledger.dispatch-limit-exceeded`; (e) bytes of this result `> limits.perToolBytes`: `ledger.tool-bytes-exceeded`; (f) bytes so far plus this result `> limits.totalToolBytes`: `ledger.total-bytes-exceeded`; (g) result data, below; then the request is answered, one dispatch and the bytes are counted.
   - `run.stop`: (a) claimed `counts.modelCalls`, then `toolDispatches`, then `outputBytes` differ from the recount: `ledger.counts-mismatch` at that member; (b) `pending` differs as a set from the unanswered requests (length or membership): `ledger.pending-mismatch`; (c) reason `answer` with anything pending or an outstanding invocation: `ledger.success-with-pending`; any other reason other than `timeout`, `cancellation` or `provider-error` with an outstanding invocation: `ledger.unanswered-invocation`; (d) the previous event is a response whose stop is not `tools` and differs from `reason`: `ledger.stop-mismatch`; (e) `reason` is `answer`, `invalid-response`, `truncation` or `refusal` and the previous event is not a response with that stop: `ledger.stop-mismatch`; (f) `model-limit` with model requests `!= limits.modelCalls`, or `tool-limit` with nothing pending: `ledger.limit-not-reached`. Then the run is stopped.
8. After the last event, no `run.stop` was seen: `ledger.missing-stop` at the `events` array.

Result data checks (7, `tool.result` step g), in order: a request that is malformed,
unregistered or unadvertised and whose decision is not `denied`:
`result.decision-not-denied`. A `denied` or `missing` result with spans, else with
paths: `result.data-forbidden` (then done). For `allowed` and `truncated`, by tool
(scope rules above): invalid scope `result.scope-invalid`; then for `list_files`
non-empty `spans` `result.data-shape`, each entry outside the scope
`result.path-mismatch`; for `read_file` non-empty `paths`, or an `allowed` result with
no spans, `result.data-shape`, then per span a path other than the requested one
`result.path-mismatch`, else a line range outside the requested one
`result.range-mismatch`; for `search` non-empty `paths` `result.data-shape`, then each
span outside the scope `result.path-mismatch`.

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
doubling stay disabled. In this schema version a retry after a failure or lost
response is a fresh run with a new run identity and configuration; an exporter must
not record an in-run retry, and a model request after any non-`tools` response is
rejected (`ledger.response-not-terminal`).

Final answers contain `diagnosis`, bounded citations to a `context` span or
tool-result event, and a caveat recording whether the target was executed. The exact
shape is `{diagnosis, citations: [{evidenceId, path, start, end}], caveat}` with
`caveat` either `target-not-executed` or `target-executed` (both representable; what
the claim means for adequacy is LU-05's). `evidenceId` is `context` or the ID of a
preceding `tool.result` in the same run, and the cited lines must lie inside one
span of that evidence. An answer stop requires the **entire** safe output text to
parse (with the same strict parser) as JSON equal to the stored parsed object; JSON
whitespace and member order may differ, but a fence, prefix, suffix, second document
or double encoding is not an answer. No substring extraction, paid repair or wrapper
stripping. Invalid outputs can be recorded with `stop: invalid-response`, safe
text and null parsed answer, for feedback without successful investigation credit.

## Bounds and capture safety

These are proposed teaching defaults/maxima exercised by the prototype, not
provider-billing guarantees or validated optimal limits:

| Boundary | Proposed limit |
| --- | --- |
| Import | 262,144 bytes (256 KiB) of UTF-8 JSON, checked on the raw bytes before decoding or parsing (exactly 262,144 is accepted, 262,145 rejected); maximum nesting depth 20 (twenty nested containers pass, twenty-one fail); reject a UTF-8 byte order mark (it is not stripped), invalid UTF-8, duplicate JSON members (compared after unescaping), trailing data, unpaired surrogates (raw or `\u` escapes) and negative zero. No archive, code execution or remote URL fetch. |
| Envelope | 8 runs, 512 total events, 256 events per run; 32 local checks, 4 comparisons, 2 lab records, 16 bundles. |
| Run defaults and maxima | 8 outbound model calls; 16 tool dispatches; 4,096 bytes per tool result; 32,768 total tool-result bytes; 120,000 ms timeout. Lower finite limits are permitted (at least 1, except dispatches may be 0); higher or non-integer limits are rejected, and there is no "unlimited" null. A P1 bundle's runs must have a model-call limit of exactly 1 and no tools. That rule is structural because it is a bound on each single run record (its own limits and tool list, decidable without comparing runs), and the ticket lists it with the run bounds; whether the two runs form a *controlled* pair (frozen connection and settings, fresh histories) compares runs and judges evidence quality, so it stays with LU-05. |
| Fields | IDs 80 ASCII identifier characters (`[A-Za-z0-9][A-Za-z0-9._-]*`); model IDs 160 characters including `/` (`[A-Za-z0-9][A-Za-z0-9._:/@+-]*`); paths 120 characters; final diagnosis 2,000 characters; text/spans 8,192 characters; at most 8 citations/response tool requests. Lengths count Unicode code points (Python `len`), not UTF-16 units. Total byte limit still applies. |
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
and unchanged string content**. Ignore JSON formatting and key order; do not normalize
Unicode text, arrays, decimal-cost strings or diagnostic prose into “equivalence.”
Reject duplicate object members first. There is no integer spelling to normalize:
the only accepted integer form is plain decimal digits, so `1.0`, `1e2`, `-0` and
`+1` are rejected by the parser rather than canonicalized. Save the canonicalization version. Fingerprints
are content identities, not authentication.

The maintained canonicalization is versioned as **`agentverse.canonical-json/1`**, and
the fingerprint is the SHA-256 (lowercase hex) of its UTF-8 bytes, always stored and
reported together with that version. All numeric fields are bounded nonnegative safe
integers; reject negative zero. Monetary amounts use decimal strings so Python
and JS do not independently round floats. Canonical integers use decimal without
exponents, and object keys sort by **UTF-16 code unit** (the RFC 8785 ordering; for
the fixed ASCII wire keys it equals code-point and byte order). Arrays keep their order and no whitespace is written.
Strings keep their original code points with minimal JSON escapes: only `"`, `\`
and U+0000-U+001F are escaped, as `\" \\ \b \f \n \r \t` or lowercase `\u00xx`;
`/`, U+007F and every non-ASCII code point are written raw, with no Unicode
normalization. For validated reports (every key is fixed ASCII) this equals Python
`json.dumps(value, sort_keys=True, ensure_ascii=False, separators=(',', ':'))`
encoded as UTF-8. For arbitrary JSON, `sort_keys=True` orders by code point and
differs from the rule above exactly when keys mix astral characters with
U+E000-U+FFFF (a conformance vector pins this); sort keys by their UTF-16BE bytes
instead. Reject unpaired surrogates. A Python/Node comparison over the four example reports produced equal
fingerprints; the maintained conformance vectors extend that to hundreds of
positive and negative cases. Any change to the canonical bytes requires a new
canonicalization version. Adding the required `labId` member to bundles changed the
example fingerprints; the prototype values remain valid for the pre-`labId` bytes:

| Example | Prototype fingerprint (without `labId`) | Current fingerprint (`labId: null`) |
| --- | --- | --- |
| challenge.json | `dc36ec82d3e0d6d8b04c69cdea82cb1e39f6069c9fd61dbb049719c3ef67da2d` | `a46cf0616f589421a526e31574dbec20956ce0a9ae67d3c86096056a8c3d3798` |
| p1.json | `0b202024d917b2f6075fc5865113e1a7a821e7b8462ef516634627ed59951459` | `1351bbb05e9a7cac47988bdce9624ae273e6322c2eb2127b76aa8a5e3d994f5a` |
| limited.json | `15da1f8f13c3160dc700b2bed3315a5404ca70ab3a7fa4b86f0cd65ff36f68dd` | `c41e8160ad2062e45e7747ab0264b5ffdafa574b31aac30bb6cac4f35b93c6d0` |
| app.json | `4f1e2f538455a6a14c8fc1a7ddcf821889b3dd48af7c5d6a92d7a03c5032eaaa` | `dc20288cdf8d74e897ef11ce9215a5a83de2cd135ed1b223756bc28235d95bcb` |
| s1.json (new, synthetic) | none | `e2ca9ebc52d3ffbe0f7a22d7eff0a689432cae9175dc532858f5fb7a195548dc` |

The current values were computed by the TypeScript canonicalizer and independently
with Python `json.dumps(..., sort_keys=True, ensure_ascii=False, separators=(',', ':'))`;
the prototype values are reproduced from the unmodified bytes.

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

## Validation stages, feedback and conformance vectors

Maintained implementations: `shared/learning/report/` (TypeScript, no dependencies,
importable from server and browser code) and `python/agentverse_learning/report`
(Python 3.10+, standard library only, public `validate_report(bytes, registry)`). Both
run the shared vectors; `scripts/learning-report-python.test.mjs` runs the Python suite
from `npm test` and skips when `python3` is missing or older than 3.10. The rest of this
section describes the shared behaviour, using the TypeScript names. `validateReport(bytes, registry)` is the only
public entry point: a value from `JSON.parse` would skip the size, BOM, UTF-8,
duplicate-member, number-spelling, `-0` and surrogate guarantees, so no value-level
function is exported. (An internal one remains for tests; it also defends in depth: shape
validation rejects a non-integer, non-safe or `-0` number as `schema.type` and a string
with an unpaired surrogate as `json.lone-surrogate`, which the byte parser makes
unreachable.) No input throws: every failure is a bounded error list. The stages run in
order and stop at the first stage that finds a problem, so one fault cannot cascade
into misleading errors. Within a stage problems come in the order given here:

1. **input**: size, then byte order mark, then UTF-8 validity, on the raw bytes.
2. **json**: strict grammar with the depth, duplicate-member, surrogate and integer
   rules above. Only plain nonnegative decimal safe integers exist. A fraction or
   exponent spelling is rejected (`json.number-not-integer`) even when the value is
   integral, so there is no lexical spelling to normalize; precedence for a number
   that breaks several rules is not-integer, then `-0` (`json.negative-zero`), then
   negative, then larger than 9,007,199,254,740,991. A BOM is rejected, never stripped.
3. **shape**: closed records (unknown fields, missing fields, wrong types, registry
   membership, bounds, nullable members, source/connection/route consistency, unique
   IDs per collection, cost-string grammar, tool-argument forms). Order: a root object
   whose `schema` is a string other than `agentverse.learning-report/1` yields only
   `schema.unknown-version`. Otherwise each record reports a non-object as
   `schema.type`, then one `schema.unknown-field` at the record if any member is not
   declared, then `schema.missing-field` for each missing member in declared order (any
   missing member ends that record's examination), then its declared members in the
   order of the Record table and `types.ts`, depth first. A run checks `id`, `source`,
   `connection` (provider, model, route, profileVersion, then route mismatch), then
   source/connection consistency, then `config`, then `events`. An event reads `type`
   first (missing: `schema.missing-field`; unknown: `schema.enum`; both end the event).
   Arrays check their length before any element. Collections check each item then its
   `id` uniqueness; `schema.total-events` comes after all runs.
4. **content**: versions (`curriculum`, `exercise`, `runner`, then `fixture`, then the
   synthetic flag); per run, in order: profile version, instructions, task, each context
   span, then each event in order (a tool result's spans, then its paths; a span
   reports `span.unknown-path`, `span.out-of-range` or `span.mismatch`); finally the
   optional forbidden-marker tripwire (a few known fake markers; not general secret
   detection) over every string, depth first in submitted member order.
5. **ledger**: the per-run check order above, runs in order, one error per run.
6. **relations**: in order, each check's subject run; each comparison's runs then
   distinctness; each lab's subject run, then each of its checks (unknown, then wrong
   subject); each bundle's runs, then its checks (unknown, then outside the bundle's
   runs), then its comparison (unknown, then runs missing from the bundle), then the
   P1 rules (comparison, then each run's branch limits), then the S1 `labId` rules.

The caller supplies a `ContentRegistry` (curriculum/exercise/runner version IDs,
provider profile versions, fixture manifests keyed by `versions.fixture`, forbidden
markers). Nothing is hard-coded; the conformance suite uses a demonstration registry
([registry.json](../../shared/learning/report/conformance/registry.json), which embeds
the documented fixture manifest) whose IDs remain demonstration IDs. A fixture marked
`synthetic` requires the report to say `synthetic: true` (`content.synthetic-mismatch`).

Feedback is a list of at most 20 `{code, path, message}` records (a flag says more were
dropped). `code` is a stable identifier from the registry (`errorMessages` in
`errors.ts`, mirrored in the vectors' `errorCodes`); `message` is a static string
fixed by the code, at most 160 characters; `path` is a JSON pointer built only from
schema member names and array indexes, so it can never echo a submitted key or value
(an unknown field is reported at its parent record). Parse-stage faults have path `""`
and a diagnostic offset that is not part of the contract. A valid result returns the
typed report and its canonical bytes; fingerprint them with a `Sha256` function
(default Web Crypto, injectable) and keep `agentverse.canonical-json/1` next to the hash.

Conformance vectors (`shared/learning/report/conformance/vectors.json`, generated by
`generate.ts`, consumed by `conformance.test.ts`) are one JSON object:
`format` (`agentverse.learning-report-conformance/1`), `schema`, `canonicalization`,
`registry` (file beside it), `errorCodes` (the full registry) and `vectors`, an array of
`{id, stage, description, input, expect}`:

- `input` is exactly one of `{utf8: string}` (the UTF-8 bytes of the string),
  `{base64: string}` (arbitrary bytes, used for invalid UTF-8 and BOMs),
  `{json: value}` (serialize `value` to JSON in any form; used for ordinary reports,
  where only the parsed content matters) or `{segments: [...]}` (concatenate segments;
  `{utf8}` or `{repeat: {item, count, separator}}`, meaning
  `separator.join([item] * count)` as UTF-8; used for exact-size and many-event inputs).
- `stage: "json"` runs input, byte-order, UTF-8 and JSON parsing only. `stage: "report"`
  runs every stage with the vectors' registry.
- `expect` is `{ok: true, canonical}` (json stage: the canonical text of the parsed
  value), `{ok: true, sha256, canonicalBytes}` (report stage: lowercase SHA-256 and
  length of the canonical UTF-8 bytes) or `{ok: false, code, path}`. For a rejection,
  the implementation's first reported error must have this exact `code` and `path`.
  Every negative vector currently yields exactly one error in the TypeScript
  implementation (the header's `multiErrorVectors` lists any that do not); the stage and
  check orders above decide which error is first.
- Every positive vector can be checked with no validator at all: serialize
  `json.loads(bytes)` with `agentverse.canonical-json/1` (UTF-16BE key order; plain
  `json.dumps(sort_keys=True, ensure_ascii=False, separators=(',', ':'))` is equivalent
  for report-stage vectors, whose keys are ASCII) and the SHA-256 equals `sha256`; for
  json-stage vectors the text equals `canonical`. Each run's final
  `counts.outputBytes` equals the sum of `len(canonical({paths, spans}))` over its
  `tool.result` events. `conformance.test.ts` runs this independent Python check when
  `python3` exists.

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
release work: a maintained TypeScript and Python implementation now exists with shared
conformance vectors (LU-02); what remains is learning adequacy (LU-05), import
publication (LU-06), export (LU-08), replay (LU-13), authored
fixtures/prompts/questions, safe capture/redaction, real five-provider exports and
continuation, secure app provenance, durable/fault/concurrent deletion checks and
single-assistant rendering. #5 owns lab enforcement/profile registration; #6 owns
the complete journey. This session stops before either ticket or product work.
