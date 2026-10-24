# Editor-to-app journey: browser observations

Ticket #6, 2026-10-24. The bounded UI investigation is resolved as a flow proposal.
Recommend the lesson notebook (A) for desktop, with the focused trail's (B)
compact breadcrumb/jump menu on mobile. Keep the evidence desk (C) for reviewing
attempts rather than first entry. This is an agent recommendation supported by
the sample exercise, not a learner study or approval of final visual design.

The [journey proposal](editor-app-journey.md) records the resulting implementation
requirements. [Raw observations](journey-evidence/observed.json) contain **59
observation records**, including accessibility snapshots and DOM measurements;
these are not 59 automated tests. Twelve JPEG screenshots capture the rendered
sample. All model/provider, import, persistence, conflict, device and lab outcomes
are deliberately synthetic. No actual learning credit was awarded.

## Environment and execution

The user started the repaired Vite preview on ordinary loopback HTTP after this
agent's server startup attempts were denied. The in-app browser loaded
`http://127.0.0.1:5174/?prototype=journey&variant=A`. Only the bundled standalone
React sample was served. The earlier missing-config error was caused by removing
the config while the user-assistance request was still pending; that was corrected
before this exercise. No file-policy bypass or alternate browser was used.

Observed at the normal 1019 × 853 viewport, a 1280 × 900 desktop override,
390 × 844 mobile override and 320 × 780 narrow override. The temporary override
was reset afterwards. Desktop/keyboard interactions and narrow layout inspection
ran through CUA. The inspected console returned zero warnings/errors. Network
traffic was not instrumented; this is not a network-security or backend test.

The shell toggle changes sample chrome only. Neither actual Classic/Next shell,
the real 3D office, a report parser/upload, Python, model API, durable store nor
Docker lab was exercised. The simplified six-event replay is a UI fixture,
not a run of #4's importer or independently authenticated evidence.

## Scenario outcomes

PASS below means the specified sample UI transition was observed. FAIL identifies
a prototype presentation/state gap now converted into an implementation requirement.

| Scenario group | Outcome and evidence |
| --- | --- |
| Beginner entry, reading, prediction and observation | PASS for the guided route. Empty prediction disabled the observe action; entering text enabled it. Reading/prediction had no office. Observe displayed one assistant plus ordered text and the scripted/no-calls label. [Office screenshot](journey-evidence/desktop-observe.jpg). |
| Context comparison and A/B/C layouts | PASS for changing context and inspecting both sample answers; C1 remained pending. Layout switches updated the URL and preserved activity, prediction and comparison state. The filled explanation also survived the observed A→B switch. [A](journey-evidence/desktop-comparison-a.jpg), [B](journey-evidence/desktop-comparison-b.jpg), [C](journey-evidence/desktop-comparison-c.jpg). FAIL for baseline copy on revisit; see finding 4. |
| Five-provider selection and sample failure/retry | PASS for all five selector options. Unverified capability blocked the sample result action; authentication failure said evidence unavailable and preserved progress. Sample-ready enabled the action; explicit retry did not grant actual credit. No provider was contacted. |
| Python handoff, save failure and return | PASS for proposed starter/return instructions and bookmark destination; return opened Import. FAIL for visible save status in A: changing to unsaved produced no primary UI feedback. The debug panel confirmed the sample state changed. [Hidden-status screenshot](journey-evidence/desktop-unsaved-status-hidden.jpg). |
| Profile-gated import, local preview, invalid and duplicate samples | PASS for disabled unauthenticated import actions, unsupported-version feedback, explicit synthetic preview/destination, accepted partial evidence and distinct exact/altered duplicate messages. These buttons select fixtures; no arbitrary file or parser was tested. FAIL for delayed guest transfer from Import; see finding 2. |
| Partial challenge, retry, replay, hints and reveal | PASS: P2/P3 sample behaviour needed understanding, while P1/C/S rows stayed pending. Wrong answer gave a targeted same-evidence retry; replay selected request-1's result, paused, with one assistant and no new execution. All three hints required actions; solution appeared only after explicit reveal. Correct interpretation changed only sample P2/P3 labels; actual completion remained zero. [Feedback](journey-evidence/desktop-partial-feedback.jpg), [replay](journey-evidence/desktop-replay.jpg). |
| Unsupported lab and proposed export | PASS for clear unsupported/unverified feedback, separate host/lab activity, proposed future digest/preflight/probes/export sequence and six synthetic observations. S1 stayed pending. No lab/profile/enforcement verification occurred. |
| Guest transfer and conflicting values | PASS for explicit transfer or decline, both-version prompts for practice/resume/answer/experience and both local/remote choices. Current view stayed put. These are confirmation sketches, not actual merge/revision algorithms. FAIL for focus restoration after removing conflict/transfer controls; see finding 3. |
| Sample other-device resume and deletion | PASS for restoring the acknowledged Import bookmark with separate provider setup and no paid restart. Impact preview named P2/P3 and their dependent answers; disposable deletion returned both to pending. Profile deletion and recovery/export were explanation previews only. No independent surviving C/P1 record existed in this sample to test preservation. |
| Experience, gap routing, workspace excursion and shell preview | PASS for experienced entry going directly to the challenge and general Simulate/Live returning to the previous activity. Sample shell-chrome switch retained state. FAIL for P1 gap navigation changing the experience preference and for feedback pointing at absent evidence after deletion; see findings 5–6. |
| Mobile and keyboard | PASS for readable content without an office on reading/editor/check. DOM measurements found page scroll width equal to viewport width for A/B/C at inspected widths (A editor 390; B/C 390; A/C 320; A desktop 1280). Horizontal activity-strip scrolling is intentional. Arrow keys switched variants from a heading and stayed inside a textarea; Tab reached the action, Enter activated it and the next heading received focus. This is a focused keyboard check, not a complete accessibility audit. The floating prototype switcher obscured bottom content on mobile. [A mobile](journey-evidence/mobile-reading-a.jpg), [B mobile](journey-evidence/mobile-reading-b.jpg), [C mobile](journey-evidence/mobile-reading-c.jpg), [editor](journey-evidence/mobile-editor-a.jpg). |

## Findings carried into the flow proposal

1. **Save visibility — required before implementation acceptance.** In A, open
   Editor and click “Simulate unsaved handoff.” The primary page does not change;
   only an expanded debug state reveals the unsaved value. Put Saving/Saved/Unsaved
   and retry adjacent to the editor handoff in every layout, and keep it visible
   before leaving. Never rely on debug state or a separate Profile page.
2. **Immediate guest transfer — required before implementation acceptance.**
   Connecting from Import enables import while the transfer prompt is only on
   Profile. Load authoritative profile state first, then present transfer/decline
   at that connection boundary, resolve any shared-value conflict and return to
   the intended attempt. Do not require discovering Profile later.
3. **Conflict focus — required keyboard correction.** Selecting local/remote or
   declining transfer removes the focused control and leaves focus on the web
   area. Return focus to the initiating control or a stable result heading and
   announce the result; preserve the current learning view.
4. **Comparison branch state — required correctness correction.** Enable context,
   navigate back through Predict→Observe: events say the excerpt was supplied
   while the explanation still says no source was supplied. Store baseline and
   changed-branch configuration/results separately under the comparison. Bind
   narrative, selected event and question to the displayed branch; keep its
   prediction immutable for that pair rather than reuse a mutable checkbox.
5. **Gap route versus experience — required preference correction.** “Go to P1
   gap” opens the guided exercise but also changes the declared experience to
   “New to agents.” Open the relevant guided content without changing the
   learner's preference; only an explicit experience edit may do that.
6. **Missing-evidence feedback — required empty-state correction.** After deleting
   the sample report, Feedback still names `tool.result / request-1` although replay
   is disabled. Show the missing-evidence next action and omit unavailable event
   links. Scope hint/reveal/answer selections to the actual attempt/evidence and
   clear identity-dependent presentation when disconnecting.

The long floating variant switcher is disposable evaluation chrome and must not
ship. It can overlap mobile text/actions. Retain normal content padding and use
the compact trail/jump menu in the product. On explicit activity navigation bring
the destination heading into view; on a genuine resume restore a compatible
saved anchor without starting animation. A variant switch retaining an old scroll
position is not proof of correct bookmark restoration.

These findings specify bounded implementation corrections; none changes an
approved identity, retention, evidence, provider or lab policy. No additional
investigation ticket is needed. No production implementation was attempted and
the disposable UI was not repaired to conceal its findings.

## Recommendation and remaining validation

Use A's central lesson and surrounding unit context on desktop. Use B's compact
trail on mobile, with checkpoint details below the lesson or explicitly opened
from it. C's ledger is useful for evidence review, but placing all seven rows
before reading consumes the narrow viewport and exposes assessment vocabulary
before the concept. [Recommended desktop composition](journey-evidence/desktop-reading-a.jpg).

Implement one learning controller/surface shared by the two real shells; keep
the office solely inside relevant observation/replay activities and provide
equivalent text. Keep real app comparisons in Learn. Respect all seven blueprint
rows and show each pending gap rather than aggregate import success.

Next work is a sequenced implementation backlog, not another research ticket or
course-wide rewrite. Carry findings 1–6 into acceptance criteria and validate
actual shell integration, full C2/C3 activities/questions, real report parsing,
capture/redaction/provenance, reload/independent devices and storage faults,
five-provider routes/exports and the released lab before claiming the unit works.
S1 remains disabled until its actual mechanism and checker are verified. Run the
implemented journey with beginner and experienced learners before expanding it.
