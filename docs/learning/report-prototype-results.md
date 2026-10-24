# Report/replay prototype: observed results

Ticket #4, 2026-10-24. Question: can a bounded report distinguish adequate,
incomplete and untrusted evidence, retain correct attempt associations and replay
only the single assistant's recorded events?

**Observed answer: yes within the proposed teaching contract**, with explicit
source/trust and grading limits. The durable decision is the
[proposed contract](report-replay-contract.md). No real completion was awarded.
All reports, timestamps, provider IDs, tool operations, local-check observations
and lab records in this experiment were synthetic. No target Python code was
executed. No provider, deployed account, database or browser was contacted.

## What was run

A disposable Node ESM pure-logic module was created beside the server modules,
with a small in-memory terminal driver under `scripts/`. It used the existing
Node/npm runtime, with no added dependency. The temporary `npm run prototype:report`
command showed current reports, operation/deletion state, each row's behavioural
and understanding result, latest answer and completion state after every action.
No application route or server was started.

Executed on Node `v24.17.0`:

- A scripted scenario driver called the same import, assessment, answer, replay
  and deletion logic and saved full results in
  [report-prototype-observed.json](report-prototype-observed.json): **70 scenarios,
  30 rejected operations, 40 returned observations**. These are observed records,
  not 70 production tests or a claim that every requirement passed.
- An interactive PTY session used `a → w → c → r → d → q`: import challenge,
  wrong P2 answer, correct P2/P3 answers, inspect replay, delete evidence, quit.
  Behaviour was adequate before answers; wrong understanding stayed pending;
  correct answers produced conditional P2/P3 satisfaction; replay had 11 events;
  deletion removed the evidence and answers. Every frame kept all seven actual
  completion rows pending because the input was synthetic.
- The final four accepted example reports were parsed and hashed independently
  with Python `json.dumps(sort_keys=True, ensure_ascii=False, separators=(',',':'))`
  and the Node canonicalizer. All four fingerprints matched (table below). These
hashes are a frozen record of the pre-`labId` prototype bytes; PR #6 / LU-02 adds
`"labId": null` to the examples, which changes their hashes.

The script printed observations and rejection messages; it did not contain a test
framework or expected-result assertion suite. Results were reviewed against the
blueprint and #3's scenarios. Prototype refinements made before the final saved
run included exact answer-event selection, complete JSON/parsed-answer agreement,
stable run-ID conflict checks, numeric local counters, stale attempt-operation
fences and exact decimal-string usage costs. The PTY session preceded the final
counter/decimal refinements; those refinements were exercised by the final driver.

After capture, the prototype and temporary npm command were removed from the
repository, following the prototype skill's disposal rule. A temporary copy of
the runnable module/driver is identified in the fresh handoff for optional review;
it is not a maintained deliverable or part of the app. The durable assets below
are sufficient to carry the decisions forward. No production code was absorbed.

Final artifact checks: all 80 local links/anchors in 13 planning/guidance documents
resolved; six ticket states/readiness and five synthetic example assets were
consistent; document whitespace/final newlines and `git diff --check` passed.
Review of saved output found 43 `awardable` flags and 27 `unitComplete` flags,
all false. Re-running the disposable source from its temporary location produced
byte-identical observed JSON. No application test/build was needed or run.

## Observations by scenario

Scenario numbers refer to the saved JSON's ordered `scenarios` entries. An entry's
`rejected` field records the actual exception message. A returned assessment can
still be pending; successful parsing never means successful learning.

| Scenarios | Observed result and consequence |
| --- | --- |
| 1–4 | Challenge's P2/P3 behaviour was adequate, with P1 absent. Wrong P2 understanding remained false; correct linked P2/P3 answers made conditional satisfaction true without another invocation. Adding the distinct no-tool context pair supplied P1. All `awardable` results remained false. |
| 5–7 | Same operation returned its result. Key-order/whitespace variation under another operation reused the owner's evidence. Changed content under the same external report ID was rejected: `external report ID conflict`. |
| 8–14 | Identical reports under another owner remained independent; cross-owner answering failed. Explicitly sharing evidence across two attempts retained it when one attempt was deleted. Report deletion removed all A associations; B survived. Old upload operation failed after deletion; a fresh explicit operation created fresh evidence with no resurrected answers. |
| 15–16 | Omitting final request result/history references left P2/P3 pending, including feedback locating the missing request/result boundary. This checks the recorded claim of continuity, not private provider-state validity. |
| 17–20 | Unmatched tool result was rejected. Out-of-range citations, a target-execution claim and omitted symlink check left the corresponding coding evidence pending. |
| 21–22 | Changing the declared live run into a scripted run prevented Python real-run adequacy. Forced-limit example replayed exactly request → model tool request → limit stop, with the request pending and no fabricated tool result/answer. P3 stayed pending. |
| 23–26 | Post-terminal event, extra outbound call, incorrect claimed counts and sequence gap were rejected. No sorting/repair or uncounted final synthesis was performed. |
| 27–28 | A context pair changing model or output-token setting could not establish P1. Comparison inadequacy retained the report for feedback instead of silently treating settings as controlled. |
| 29–30 | Imported `app-live` labels could not establish C1. Trusted *synthetic* capture context could establish its comparison structure. This was an in-memory trusted argument, not implemented HTTP authentication or a server-captured prediction. |
| 31–38 | Malformed final-answer shape, schema mismatch, unexpected private-state field, two known fake-sensitive markers, >256 KiB input, duplicate JSON key and >20 levels of nesting were rejected. No raw unsafe report was saved by the driver. |
| 39–40 | All five normalized provider/route profiles carried the same synthetic assessment with unknown usage/cost preserved as null. The agent example produced exactly 11 replay records in source order, all actor `assistant`, with no `from`/`to`, delegate or orchestrator events. This did not exercise any SDK or 3D office. |
| 41–44 | Unknown fixture version was rejected. Combining incomplete unrelated runs could not satisfy a coherent investigation. Later provider-error practice retained earlier conditional adequacy. Deleting P2/P3 evidence removed those assessments while retaining independent conditional P1. |
| 45–46 | Invalid JSON output could be retained under an explicit invalid-response stop with null parsed answer, for error replay. A partial-usage record retained `inputTokens: 100`, unknown output and `reported` cost `"0.01"` in `credits`. No conversion/zero fill occurred. |
| 47–51 | Dispatch at call-cap exhaustion, repeated tool request ID, per-tool output overflow, unknown normalized provider stop and an invented delegate event were rejected. |
| 52–54 | Wrong event selection and mismatched question version prevented understanding credit. A later wrong retry did not erase an earlier adequate conditional assessment. |
| 55–56 | Trusted synthetic C2 with no requested tool supported “not demonstrated.” A synthetic C3 pair retained different legitimate terminal reasons: model limit and answer. Correct event-linked interpretations were conditionally adequate, never awardable. |
| 57–60 | S1 stayed pending. An unanswered outbound request still counted one call before timeout. Inert HTML-like diagnosis text stayed data. A limit trace relabelled successful was rejected. |
| 61–66 | Reusing an operation for another attempt conflicted; route mismatch failed; slash-qualified gateway model IDs worked. JSON wrapped in a prefix was rejected. Changing a stable run under a fresh report ID conflicted. An old attachment operation was fenced after its attempt was deleted even while another attempt retained the report. |
| 67–68 | All six claimed lab observations could be represented but an unverified lab profile still did not establish S1. An unknown teaching prompt ID was rejected. |
| 69–70 | Numeric local output overflow made P2/P3 pending. A scripted forced stop before the configured cap left P3 pending, while P2's independent requirements remained adequate. |

## Saved synthetic examples

| Asset | Purpose | Node/Python SHA-256 of canonical report |
| --- | --- | --- |
| [challenge.json](report-examples/challenge.json) | One listing/three-read investigation, 14 associated local-check observations, P2/P3 bundles and no P1 comparison. | `dc36ec82d3e0d6d8b04c69cdea82cb1e39f6069c9fd61dbb049719c3ef67da2d` |
| [p1.json](report-examples/p1.json) | Fresh no-tool Python context comparison, parsed outputs and excerpt citation. | `0b202024d917b2f6075fc5865113e1a7a821e7b8462ef516634627ed59951459` |
| [limited.json](report-examples/limited.json) | Scripted one-call cap, one pending read, zero dispatches and no successful investigation. | `15da1f8f13c3160dc700b2bed3315a5404ca70ab3a7fa4b86f0cd65ff36f68dd` |
| [app.json](report-examples/app.json) | Imported app-source claim with no authority to establish app observation. | `4f1e2f538455a6a14c8fc1a7ddcf821889b3dd48af7c5d6a92d7a03c5032eaaa` |
| [fixture-manifest.json](report-examples/fixture-manifest.json) | Public synthetic task-list source lines and exact instruction/task text; none was executed. | Not a report. |

All four report files explicitly contain `synthetic: true`. Their model is named
synthetically; provider metadata does not claim an account or supported model.
The saved transcript also includes normalized five-provider variants, synthetic
C2/C3 and lab observations constructed in memory. They are not live exports.

## What the prototype cannot establish

- No Python exporter/importer, supplied local checks or task-list fixture was run.
  The local-check observations are manufactured report data. They do not prove
  a dispatcher, symlink check, network boundary, approval or resource limit works.
- No provider adapter, capability profile, SDK retry policy, true continuation,
  usage accounting or actual model behaviour was verified. These remain #2's
  release gates. Invocation accounting here checks consistency of supplied events.
- No authorization, grant revocation, Redis/Blob transaction, concurrent device,
  disaster recovery, export or physical deletion was exercised. Ownership,
  duplicate operations and deletion were isolated in-memory transitions from #3.
- No arbitrary-secret detector or hostile-parser hardening was established.
  Known markers and unknown private-state fields were rejected, but free text
  needs capture controls and independent production security validation.
- No prose-semantic grader was built. Scenario 59 deliberately illustrates that
  structurally supported citations do not make arbitrary diagnosis text correct.
  Fixed-answer checks are narrow; teaching questions still need discriminating
  options and span/layer checks authored and validated against actual activities.
- No UI, accessibility, browser, office animation, performance or learner usability
  result was measured. Prototype terminal use by the agent is not learner testing.

The single-assistant projection is viable, but the existing office cannot render
it honestly unchanged because it always includes an orchestrator. Keep this as an
implementation requirement and exercise it in #6, not a claim of completed UI work.

The contract resolves #4's bounded question. #5 is next; #6 remains blocked only
on #5, retaining its recorded resolved prerequisite edges. No new investigation,
material policy choice, glossary term, ADR, issue publication or product change
was needed. Stop after the map/tracker updates and fresh handoff.
