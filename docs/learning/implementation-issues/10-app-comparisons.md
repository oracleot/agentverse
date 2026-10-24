# Capture trusted bounded in-app comparisons for C1, C2 and C3

Local ID: LU-10. Depends on: LU-01, LU-03, LU-04, LU-05, LU-07.
Proposed initial label: needs-triage.

## Result and scope

Implement learning runs separate from the team-oriented general Live orchestrator.
Server-owned handles bind safe capture to learner/attempt/originating session.
All three controlled live comparisons stay inside Learn; LU-14 renders them.

## Acceptance

- [ ] Commit prediction, attempt and frozen activity/configuration before paid
  execution. Allocate the learning handle server-side; arbitrary mission IDs,
  imported app-live labels and client chronology flags cannot attach trusted C
  evidence. Stable learner identity owns start idempotency and finite run limits.
- [ ] Implement full C1 no-context/excerpt, C2 tool-disabled/enabled and C3 low/
  normal model-call-cap pairs. Each branch starts fresh private history and has
  its own immutable configuration, response/events and interpretation references.
  Provider/model/prompt/fixture/other accepted settings stay fixed across a pair.
- [ ] Preserve branch selection/config/event/copy agreement on revisit; do not
  reuse a mutable checkbox or old prediction for an altered comparison. Fix
  finding 4 from the UI prototype. A new pair has a new recorded prediction.
- [ ] Use safe supplied tools over pinned teaching bytes, not learner uploads or
  model-executed code. Model requests are validated/associated before dispatch.
  Call and tool/output caps, timeout and cancellation apply before each action;
  record outbound attempts before sending and pending requests at exhaustion.
- [ ] Use LU-04 action/grant fences before new calls/tools and publication. Keys
  remain in the originating session; another authorized device can inspect saved
  evidence without inheriting keys/private history. Late capture respects deletion.
- [ ] Persist safe redacted evidence server-side while execution proceeds, not
  solely in a browser stream consumer or one-day mission record. Distinguish
  partial capture, unavailable observation, finalized evidence and saved assessment.
  Browser loss must not fabricate a complete pair or trigger another paid start.
- [ ] Model variability is visible: no C2 tool request means not demonstrated;
  identical C1 answers or C3 early answers can be interpreted accurately. Never
  invent events. Provider errors are unavailable evidence, not wrong understanding.
- [ ] Deliberate retry/switch starts a fresh run/history and preserves previous
  adequate evidence. No SDK retry, output-budget doubling, paid JSON repair,
  final synthesis after cap or silent provider/model/route fallback.
- [ ] Expose explicit status/cancel when leaving an active activity. Hiding an
  animation is not cancellation. Resume offers status or a deliberate fresh run
  if private state was lost; replay never resumes a provider conversation.

## Validation and completion evidence

Assert pre-run ordering and exactly counted calls/dispatches with injected
continuations, auth revocation, storage failure, lost acknowledgement, reconnect
and browser disconnect. Verify server capture survives stream loss and cannot
publish across owners. Exercise all three variable activities, not only the
prototype's context control. Actual live C1–C3 pairs are required in LU-16.

Sources: docs/learning/first-unit-blueprint.md; docs/learning/profile-progress-design.md
(app run ownership); docs/learning/provider-compatibility.md;
docs/learning/editor-app-journey-results.md (finding 4).
