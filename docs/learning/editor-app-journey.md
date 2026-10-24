# Editor-to-app learning journey

Ticket #6 resolved as a flow proposal, 2026-10-24. Three disposable React layouts
were exercised in the browser with explicit sample state. Recommend A’s lesson
notebook on desktop and B’s compact trail on mobile. The [observed results and
implementation corrections](editor-app-journey-results.md) include 59 observation
records and twelve screenshots. This resolves UI composition, not real provider,
storage, Python, lab or learner validation.

Inputs: [unit blueprint](first-unit-blueprint.md),
[provider proposal](provider-compatibility.md),
[profile policy](profile-progress-design.md),
[report contract](report-replay-contract.md), [lab proposal](isolation-lab.md),
[brief](../learning-rework.md), [decision map](../learning-decision-map.md).

## Shell integration

Source inspection confirms that `src/main.tsx` owns `useStudio`, lesson state,
quiz-derived/browser-local completion and mode transitions. `ClassicApp` and
`src/next/NextApp.tsx` render that shared state. Both currently mount the office
and timeline in Learn, with the lesson guide beside it. `backToLessons` clears
the active lesson/step; the existing lesson-to-Simulate/Live actions call it.
These are unsuitable defaults for the new journey's saved activity and attempt.
`src/next/useShell.ts` changes the shell without unmounting `useStudio`.

Propose one shared learning controller/repository boundary and a shared Learn
content surface, mounted in each shell's main workspace. Shell chrome can retain
its visual treatment and mode selector. It must not own another profile, attempt,
completion calculation or learning save. The right panel and full office stage
used by missions yield to the lesson content while Learn is active. A shell
switch retains the current activity/evidence/answer and stops visual playback.
Keep mission state and its team editor outside the learning controller.

In particular, do not call today's `backToLessons` to enter a learning experiment.
Controlled simulations and live comparisons stay inside Learn. General Simulate
and Live are optional exploration; leaving and returning preserves the lesson
bookmark, attempt and evidence but does not turn mission activity into checkpoint
credit. If a paid activity is running, offer its explicit cancel/status boundary
before leaving; never equate hiding playback with cancelling execution.

The prototype's Next/Classic toggle is **a shell-chrome sketch**, not the actual
two applications running this integration. It deliberately bypasses `useStudio`
so that rendering it cannot initialize the existing live client. No current
shell behaviour was validated in a browser.

## Three layout hypotheses

All variants offer the same thirteen activity destinations and in-memory sample
actions; `?variant=A|B|C` plus bottom previous/next controls switches layouts.
Switching preserves sample state; refresh resets everything. Arrow keys cycle
variants outside inputs, selects, textareas, editable content and buttons. The
initial root query gate was development-only; the browser exercise used the
standalone bundle. Sample transitions were observed as recorded in the results.

| Variant | Structure and primary affordance | Hypothesis / tradeoff |
| --- | --- | --- |
| A — Lesson notebook | Left unit/activity navigation, central lesson, right project/checkpoint reference. Main content owns the workspace. | Recommended starting point for implementation review: retains lesson position and gaps while coding/replay change the central activity. The sample uses a horizontal activity strip on narrow screens; the recommended composition borrows B’s smaller trail/jump menu and places checkpoint detail after the lesson. |
| B — Focused trail | One reading column, collapsible jump menu and previous/next footer; no permanent side reference. | Calm for first-time reading, but the gap map and return destination require more navigation. Useful compact treatment to borrow where A becomes dense. |
| C — Evidence desk | Checkpoint ledger leads, with current-attempt tools beside the central activity. Dark workbench treatment. | Makes partial challenge evidence prominent, but introduces assessment vocabulary before beginners have a mental model. Better as an attempt/history view than the shared first entry. |

These are structurally different arrangements, not a learner-approved visual
selection. A with B’s mobile trail is the recommendation after source inspection and the
bounded browser exercise. It is **not a learner-tested or user-approved final
visual design**.
The prototype uses plain CSS and existing React dependencies, no new package,
external font, image service or remote fetch. Its 2D office schematic is a
presentation hypothesis; it does not implement or test the real 3D office.

## Proposed journey

| Stage | Learner sees / does | Continuity and completion boundary |
| --- | --- | --- |
| Entry | Choose “New to agents” or “Already building agents”; see the three shared lessons and the real-access requirement. | Guided explanation versus cumulative challenge entry; no experience-based credit. Reading/simulation need no key. Experience can change later without resetting evidence. |
| Read | Concise concept, investigation objective, public source excerpt and optional explanation depth. | No office, background canvas or sticky preview. Lesson/activity IDs identify the bookmark. |
| Predict | Record the expected difference before the pair. Prediction can be wrong. | Production commits prediction and frozen configuration before a paid pair; sample state is not trusted capture. |
| Observe | Scripted baseline, one assistant, ordered event text and the relevant learning question. | Office is inside this activity only. “Scripted; no provider calls” remains visible. |
| Change and compare | Change exactly context, tool availability or model-call cap; rerun and explain the observed difference. | Practice cannot satisfy a C row. Start each branch fresh; retain provider/model/settings. The prototype exercises only the context interaction. Tools/cap composition remains release work. |
| Live setup | Profile connection separate from API access; choose one of five providers, then a verified model/route profile. | An unverified capability blocks paid start. Real app comparison remains in Learn, with its own bounded run handle. No inherited team, hidden retry or provider fallback. |
| Python handoff | Objective, versioned starter action, allowed readable files, required live activity and separate local checks; explicit export/return destination. | Save before leaving. Show saving/acknowledged/unsaved states. Leaving must not depend on unload delivery. No embedded Python execution. |
| Return/import | Same attempt and unmet requirements; choose a JSON report, preview safe fields locally, confirm profile/attempt destination, then publish only after validation. | Import validity, behavioural adequacy and understanding are separate. Imported code is never executed. |
| Feedback | Outcome rows show adequate/missing evidence and the next specific activity. | Challenge P2/P3 cannot replace P1's no-tools context pair or C1–C3/S1. All actual prototype rows stay pending. |
| Replay | The relevant event selected by evidence/run/event ID, ordered text and optional one-assistant office. | Paused on entry/resume; no new calls or private-history continuation. Back returns to feedback with the same evidence. |
| Understanding | One fixed event-linked question per row, optional reflection, targeted feedback and answer retry. | No office while answering. Adequate evidence can support a corrected answer without another paid run. Production P2/P3 questions remain separate; the prototype uses one combined sample question to inspect the transition. |
| Lab | Explain application rules versus supplied offline probes; preflight, actual observations, combined export/import and layer attribution. | S1 pending while no released verified profile/checker exists. Unsupported setup preserves other work. A displayed sample success is not enforcement evidence. |
| Resume/profile | Last acknowledged activity, evidence/answers, explicit guest-transfer/conflict/deletion choices. | Profile records separate from provider keys and one-day missions; another device sets up its own API access. Never restart a paid run on resume. |

Lesson 1 changes context; lesson 2 changes tool availability; lesson 3 changes
model-call cap. The full outcome requirements stay in the blueprint, rather than
being copied into a second curriculum. The UI should derive lesson completion
from C1+P1, C2+P2 and C3+P3+S1, and unit completion from all seven surviving
assessments. An aggregate “import successful” notification never grants a lesson.

## Editor boundary and partial work

Provide a stable return destination next to the future starter's real run/export
commands: unit, lesson/activity version, attempt and intended outcome IDs. Commands
must be authored and verified with the starter; the prototype shows an ordered
action list and explicitly calls it proposed. It does not invent a downloadable
starter, runnable Python command, image digest or lab launcher.

Tell the learner to run the assistant and its supplied checks in their terminal;
read the task-list project's code/tests without executing or editing them. Keep
provider credentials outside readable teaching files. Preview safe report content
before upload. The offline supplied lab runs only its fixed probes, without host
mounts, model-generated code or provider credentials; it is separate from the
host-side assistant and local dispatcher/loop checks.

For the sample cumulative challenge, P2/P3 behaviour is conditionally adequate,
P1's comparison is absent and understanding remains pending. Feedback links to
the result/history event and the relevant lesson gap. Independent prior success
survives later failed practice. A wrong answer prompts a question retry; missing
behaviour prompts a corrected relevant run/check. No forced whole-unit restart.

An editor handoff save failure must leave a visible unsaved state with retry
next to the handoff. The A prototype hid this state; that observed defect is
an explicit implementation correction, not accepted behaviour. Another
device restores only the last acknowledged bookmark; it cannot recover a report
file left on the original computer or that device's unsent draft. A genuine reload
and two-browser resume against durable storage remain implementation validation;
the prototype's device button only changes in-memory sample fields.

## Failure and recovery presentation

| Condition | Proposed feedback / next action |
| --- | --- |
| Provider authentication, rate limit or timeout | Evidence unavailable, not wrong understanding; show safe reason and deliberate retry/setup/provider-switch options. Keep adequate earlier evidence. |
| Model returns no requested tool or same answer on both branches | Interpret actual observation, including “not demonstrated.” Never invent tool activity. Coding P rows still require actual relevant behaviour. |
| Learner code / local boundary check fails | Point to the criterion and safe check/run event; correct that code/check and export fresh evidence. Avoid billing a retry that needs only a local check. |
| Unsupported/unsafe/malformed report | No publication; show bounded criterion and re-export guidance. Do not echo raw unsafe content. Confirm destination again after identity changes. |
| Valid incomplete report | Keep replayable evidence and explicit pending rows. Import acceptance is not assessment completion. |
| Exact duplicate versus changed duplicate identity | Reuse existing owner-scoped evidence; changed content under the same report/run ID is a conflict. Do not overwrite accepted evidence. |
| Save failure / unknown acknowledgement | Keep a safe draft and an unsaved indicator; retry/query the same operation. Saving is separate from paid execution. |
| Unsupported lab runtime / missing verified profile | Explain the unsupported condition and keep S1 pending. Continue other activities; do not offer an unrestricted fallback. |

Hints progress from concept → request/result/history boundary → focused pseudocode.
A separate explicit “Reveal worked solution” action records the reveal; no
automatic reveal on failure and no completion granted or denied solely by reveal.
The UI prototype contains three progressive hints and one explicit sample reveal;
these are sample copy, not the final row-specific hint registry.

## Profile interactions retained from #3

- Load authoritative profile state first, then explicitly preview transferring
  guest reading bookmarks/experience. No legacy quiz credit or guest report
  auto-upload. Decline preserves the existing profile. If both have values, use
  the agreed conflict choice before changing the shared value.
- Independent attempts/evidence can combine automatically. Conflicting answer,
  experience or shared resume values display both choices; keep local versus use
  remote. Commit against the displayed revision and ask again if it changed.
  An incoming bookmark does not navigate an actively reading device.
- A new device restores acknowledged learning state with animation stopped and
  model setup separate. An interrupted run offers a deliberate fresh run; replay
  never resumes the private provider conversation.
- Preview report-deletion impact across every owned attempt before destructive
  confirmation. Recompute P2/P3 if their sole report is removed; keep independently
  supported C/P1 rows. Whole-profile deletion needs the fresh invitation check,
  explicit confirmation, access fencing and honest pending/complete lifecycle.
- Export contains redacted learning records, no access code or key. Recovery is
  administrator-managed replacement tied to the same learner. Retain records
  until deletion or announced pilot closure with an export opportunity.
- Disconnect/switch identity clears the prior key/workspace view and fences
  pending identity-scoped actions; local drafts are not silently transferred.

The sample controls illustrate choices, not conditional storage commits, cross-
device authorization, deletion, recovery or export implementation. All sample
deletion concerns only disposable in-memory state.

## Observed outcome and implementation corrections

The user-assisted ordinary HTTP preview made the standalone sample accessible.
The [browser results](editor-app-journey-results.md) record observed transitions,
PASS/FAIL findings, environment, screenshots and limits. Earlier localhost bind,
Node REPL and file-URL attempts failed; those historical access failures were
resolved by the user-started HTTP server. TypeScript checking and standalone
bundling had already passed. No production test suite or app build was required.

The browser exercised the thirteen destinations, all three layouts, beginner and
experienced entry, context comparison, provider fixtures, editor return, import
feedback, hints/reveal, replay/questions, unsupported lab, guest/conflict choices,
simulated device resume/deletion and workspace/shell sketches. Console inspection
returned no warnings/errors; network traffic was not instrumented. All actual
completion fields stayed false. No service, credential, imported code, Python
exercise, Docker lab or durable storage was used.

The resulting composition must incorporate these observed corrections:

- Visible Saving/Saved/Unsaved and retry beside the handoff in every layout.
- Immediate guest-transfer/decline and relevant conflict choices after profile
  loading when connection starts from Import, followed by return to its attempt.
- Stable focus restoration and status announcement after a conflict choice.
- Separate baseline/changed comparison records so copy and events always agree.
- Gap navigation that preserves declared experience unless explicitly edited.
- Empty-state feedback that omits unavailable event links and scopes answers,
  hints and reveals to the actual attempt/evidence and connected identity.

Do not ship the floating prototype variant switcher. Bring the heading into view
on deliberate activity navigation; restore a compatible anchor on resume with
animation paused. B’s compact trail is preferred to A/C’s larger navigation before
mobile reading. These are implementation acceptance criteria, not new policy.

The original product root was restored byte for byte; no prototype logic was
absorbed. Disposable source and bundle remain in OS temporary storage for review.
The isolated root Vite config was restored to serve that bundle and is temporarily
retained while the user-started preview is running, to avoid repeating premature
cleanup. Remove that launcher after preview use ends; it is not a product build
input. Fresh handoff notes identify its exact path and lifecycle.

## Scope of resolution and release validation

#6 is resolved as a bounded UI proposal with its observed friction explicitly
specified. The decision map now has six resolved investigations. Do not infer
that the complete production editor-to-app journey passed from fixture buttons.
The shell preview is not real Classic/Next integration, the office is a 2D
schematic, file import is a fixture action, conflicts are sample confirmation
choices and another-device resume is a single page’s in-memory transition.

Implement and validate actual reload, independent-device ownership/conflicts,
storage failures and deletion, five-provider captures/exports, hostile import
rendering, full C2/C3 variable activities and authored per-row questions, real 3D
single-assistant projection and released lab enforcement. S1 is still disabled
until its immutable released profile and production checker are verified. Validate
the implemented unit with beginner and experienced learners before extending it.

No additional decision ticket, domain term, ADR or policy choice emerged. Stop
this investigation and prepare a sequenced GitHub implementation backlog in the
next authorized work session, with the observed corrections in its acceptance
criteria. Keep the rest of the course outside that first delivery.
