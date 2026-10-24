# Learning rework decision map

Status: #1–#6 resolved as proposals, 2026-10-24. Decision map complete.
The [sequenced implementation backlog](learning/implementation-backlog.md) is
prepared locally (one parent, seventeen children). Next: inspect existing GitHub
issues/labels and publish or reuse matching issues when the API is reachable.
Publication is pending; product implementation has not started.

Read this whole map on resume. Product direction and pilot acceptance criteria:
[learning brief](learning-rework.md). Vocabulary: [domain glossary](../CONTEXT.md).
Implementation status: [tracker](tracker.md).

Settled: shared beginner/experienced curriculum; one evolving Python project;
mechanics before frameworks; office hidden outside relevant activities; controlled
experiments; real runs required for completion; imported Python reports; targeted
hints; five provider connections, one direct provider per run; security foundations
with deeper extensions; profiles with progress across devices; one complete unit
before expanding the curriculum. Reuse the prior grilling rather than reopening
these decisions.

The first unit goes from a model call to a bounded file-reading agent. Lesson
boundaries and evidence requirements are resolved in the
[first-unit blueprint](learning/first-unit-blueprint.md). Provider boundaries and
verification gates are resolved in [provider compatibility](learning/provider-compatibility.md);
runtime support is unverified. Identity and persistence policy are resolved in
[profile/progress design](learning/profile-progress-design.md); storage behaviour
is unimplemented. The proposed [report/replay contract](learning/report-replay-contract.md)
and [synthetic prototype results](learning/report-prototype-results.md) resolve
report logic; production import/replay remains unimplemented. The
[supplied isolation lab proposal](learning/isolation-lab.md) resolves setup,
boundaries and probes; no lab profile is verified and S1 remains pending.
The [editor-to-app journey](learning/editor-app-journey.md) and
[observed UI results](learning/editor-app-journey-results.md) resolve composition
with explicit sample-state limits and six implementation corrections. Actual
provider, storage, lab, shell integration and learner validation remain release work.

## How to use this map

- Next: publish the prepared implementation backlog after GitHub duplicate/label
  checks, which have not yet been done (issue publication has not occurred). An
  earlier attempt on 2026-10-24 failed with an API connection error; that is a
  historical note, not a current blocker. No investigation dependency
  remains; runtime and learner validation are first-unit implementation work.
- Dependency lists retain prerequisite links even after those tickets resolve.
- Each ticket is bounded to one investigation session and produces a linked asset.
- On resume, resolve one selected ticket, record its answer and add only newly
  necessary tickets. Do not treat an investigation as product implementation.
- These numbers identify local investigation sections, not GitHub issue numbers.
  Publish implementation work to GitHub Issues once it is specified well enough.
- Bootstrap creates this map only. Prototype code and provider research belong
  to later ticket sessions.

## #1: What exactly does the first unit teach and assess?

Blocked by: none
Type: Grilling
Status: resolved — 2026-10-24

### Question

What are the unit's lesson outcomes, exercises and checkpoint criteria for each
experience level? Use the proposed progression from model calls through restricted
file tools to a small agent loop as a starting point, not an already approved
lesson breakdown. Define the sample investigation, expected evidence, short
understanding checks, hints and experienced-learner challenge coverage.

### Answer

Resolved: [first-unit blueprint](learning/first-unit-blueprint.md). Approved
three shared lessons: one model call, restricted file tools, then a bounded agent
loop; security is woven throughout and the supplied isolation lab is in lesson 3.
The sample is a Python task-list bug: explain completed tasks appearing in the
open view using source and test evidence, without editing or executing the target
project. Approved one in-app live comparison and one Python checkpoint per lesson;
a cumulative challenge can satisfy all three coding checkpoints, while the live
comparisons and isolation lab remain required. Deterministic local boundary checks
are required alongside real Python runs, with dummy files and clearly labelled
scripted responses. The blueprint maps C1–C3, P1–P3 and S1 to evidence, short
understanding checks, targeted hints and retry behaviour. Model variability does
not require provoking an unsafe live request; local checks alone cannot complete
coding checkpoints. Report schema remains in #4. No implementation or live/lab
validation has occurred; no new investigation dependency was discovered.

## #2: How will all five providers support the same learning outcomes?

Blocked by: none
Type: Research
Status: resolved — 2026-10-24

### Question

What request and capability boundaries let OpenAI, OpenRouter, Anthropic, MiniMax
and Moonshot serve both in-app experiments and Python exercises? Check official
documentation for tools, conversation continuity, structured results, streaming,
usage and model availability; distinguish required capabilities from optional
ones. Preserve the one-direct-provider-per-run constraint.

### Answer

Resolved: [provider compatibility](learning/provider-compatibility.md), with an
officially sourced five-provider matrix, dated model candidates, adapter proposal
and app/Python verification plan. Propose Responses for OpenAI/OpenRouter,
Messages for Anthropic/MiniMax and Chat Completions for Moonshot; alternative
MiniMax/Moonshot Responses routes exist but remain outside initial verification
profiles. Require text, local function tools, matching results, complete private
continuation state and bounded calls; native schema enforcement and streaming
remain optional. Use per-provider/model/route capability gates, local answer
validation, unknown usage/cost and explicit retries. One provider/model is frozen
per run; switching starts fresh history. Current code drops continuation items,
assumes Responses, filters on structured outputs and hides an output-budget retry;
the learning path cannot reuse those defaults unchanged. All five have documented
routes to the outcomes, but no credentials or model calls were used and no runtime
compatibility was established. #4's provider prerequisite is resolved. No new
dependency or material user choice was discovered in #2; implementation did not start.

## #3: What identity and persistence model supports learning across devices?

Blocked by: none
Type: Research
Status: resolved — 2026-10-24

### Question

Can existing individual invitations link to stable learner identities across
browser sessions and replacement codes? Determine storage, ownership, save and
resume behaviour, concurrent updates, record lifetime, guest-to-profile handling
and treatment of existing browser-only completions.

### Answer

Resolved: [profile/progress design and lifecycle scenarios](learning/profile-progress-design.md).
User approved administrator-managed replacement codes linked to a stable learner
ID; retention until learner deletion or announced pilot closure with an export
opportunity; recomputation of checkpoints after supporting evidence deletion;
automatic merging of independent work with explicit choices for conflicting
answers/preferences/resume positions; and local guest practice with an explicit
transfer offer, no legacy quiz credit. Proposed non-expiring Redis metadata and
private Blob evidence through a separate durable repository, conditional commits,
idempotent imports, owner/grant fences and retryable deletion. Preserve per-outcome
evidence/answer associations independently of one-day sessions/missions and keys.
The current code has no stable profile/recovery operation or conditional durable
store; its workflow key lookup does not establish in-flight revocation. The asset
records 23 lifecycle scenarios and storage/authorization/browser validation needs.
Official storage docs were checked; no runtime, prototype or deployed-account
validation occurred. No material policy choice or new dependency remains. #6's
identity/persistence prerequisite is resolved. Implementation did not start.

## #4: Can a Python report drive completion checks and accurate office replay?

Blocked by: #1, #2
Type: Prototype
Status: resolved — 2026-10-24

### Question

What minimal versioned report carries the evidence from #1 across the providers
from #2, while supporting understandable feedback and replay? Explore run source,
outcome IDs, attempts, tool events, required model-call metadata, result checks,
ordering, redaction, size limits and incompatible or duplicate imports.

### Answer

Resolved: [proposed v1 report/replay contract](learning/report-replay-contract.md),
[observed results and synthetic examples](learning/report-prototype-results.md).
Executed a bounded in-memory logic prototype: 70 synthetic scenarios (30 rejected
operations), a terminal interaction and matching Python/Node canonical hashes for
four reports. Separate import validity, coherent row evidence and event-linked
understanding; preserve partial P2/P3 challenge coverage, require P1's own pair,
count every outbound attempt and retain pending requests at exhaustion. Proposed
bounded JSON, exact teaching spans, safe provider metadata/unknown usage,
owner-scoped operation/report/run identities, immutable bundle/answer links and
deletion/recomputation. Imported live/local/lab declarations remain learner-supplied;
only trusted app capture can establish C rows. Synthetic inputs never award real
credit. Replay projects only recorded single-assistant events; today's mandatory
orchestrator office needs a presentation change. No imported code, target Python,
provider, lab, storage or browser was executed. Production schema/capture, real
exports, questions and rendering remain implementation validation. #5's lab
proposal below specifies probes/profile gates; actual verification is still
required before S1 can pass. The throwaway runner was removed from the repo after
capture; no product code, new policy choice or investigation dependency was added.

## #5: What supplied isolation lab makes the foundations practical?

Blocked by: #1
Type: Research
Status: resolved — 2026-10-24

### Question

Which supplied environment lets learners test the unit's boundaries without
building isolation infrastructure themselves? Determine supported learner setup,
what runs locally versus in a supplied environment, filesystem/network/resource
restrictions, credential placement, and demonstrable allowed and blocked actions.

### Answer

Resolved: [supplied lab research proposal](learning/isolation-lab.md),
[proposed six-probe descriptor](learning/isolation-lab-profile.proposed.json) and
[actual environment inventory](learning/isolation-lab-environment-observed.json).
Propose a supplied digest-pinned offline Docker/CPython image with public data,
no host mounts or credentials, nonroot/read-only execution and finite resources.
Keep the real Python investigation and learner-code checks on the host distinct
from the fixed isolation probes. Candidate verification targets are Linux amd64
rootless Engine and macOS arm64 Docker Desktop; no runtime tuple is verified.
Specify an allowed read, OS-permission denial, narrow noexec denial with interpreter
control, no-route network denial, bounded 1 MiB storage stop and a separate receipt
approval decline. Do not claim arbitrary Python execution is forbidden or that
the host assistant is isolated. Preserve #4's probe IDs/layers/measurements and
require coherent live-run/check/lab association and understanding. S1 stays disabled
until an immutable released profile, actual probes and production checker are
validated. Official sources were checked; the discovered Docker CLI's configured
daemon socket denied access, including an elevated repeat. Zero isolation probes,
containers, downloads or provider calls occurred. No product code, new policy or
investigation dependency was added. #6 is ready; actual enforcement is release work.

## #6: Does the complete editor-to-app learning journey work?

Blocked by: #1, #3, #4, #5
Type: Prototype
Status: resolved — 2026-10-24

### Question

How should experience selection, lesson content, controlled experiments, provider
setup, leaving to code, importing a report, feedback and resumption fit together?
Explore desktop/mobile hierarchy and the boundary between an in-app experiment
and the general Simulate/Live workspaces, without reopening the agreed office
visibility rule.

### Answer

Resolved: [journey proposal](learning/editor-app-journey.md),
[browser results and corrections](learning/editor-app-journey-results.md),
[59 raw observation records](learning/journey-evidence/observed.json) and twelve
screenshots. Three disposable layouts were authored, typechecked, bundled and
exercised after the user started the ordinary HTTP preview. Recommend A’s lesson
notebook for desktop with B’s compact mobile trail; C’s ledger suits attempt
review. Both actual shells should mount one shared lesson surface/controller,
with the office hidden outside contextual observation/replay. Existing shell and
3D integration were inspected as source only; the browser used a standalone
sample with shell-chrome sketches and a 2D single-assistant schematic.

Observed beginner/experienced entry, prediction/context comparison, five-provider
fixture gates/errors, editor handoff/return, invalid/partial/duplicate imports,
replay/question retry/hints/explicit reveal, unsupported lab/S1 pending, transfer/
conflict choices, simulated device resume/deletion and workspace return. Desktop,
390/320 px layouts and focused keyboard actions were exercised; inspected console
had no warnings/errors. These are sample transitions, not actual services or
59 passed tests. All actual completion fields remained false; no provider,
Python, storage, report-parser or container behaviour was validated.

Six observed corrections are implementation acceptance criteria: visible save
status at the handoff; immediate guest-transfer choice after profile loading;
conflict-result focus restoration; separate baseline/changed comparison state;
gap routing without mutating experience preference; and no links to absent
report events. Remove the evaluation switcher before shipping. No new policy,
domain term, ADR or investigation dependency emerged. The flow is concrete enough
for the implementation backlog; production and beginner/experienced learner
validation remain mandatory before extending the course.

Disposable product-root/source hooks were removed and the bundle preserved in OS
temporary storage. A clearly named isolated Vite launcher remains temporarily
while the user-started review server is running; remove it when preview use ends.
No prototype logic was absorbed or remote backlog published in this investigation.

## Beyond the current frontier

The lesson blueprint, provider boundary, identity/persistence policy, report
contract, lab design and UI composition are resolved proposals, not production
features. No lab profile is verified or enabled for completion.
Stop mapping. The [prepared backlog](learning/implementation-backlog.md) carries
the linked assets, actual validation gaps and #6’s six corrections into sequenced
issue drafts. GitHub duplicate/label checks failed with a connection error, so
publication remains pending. Resume at its publication procedure, then implement
through the actual release and learner gates. Keep the rest of the course and
extensions outside the first complete unit; do not invent #7 for release checks.
