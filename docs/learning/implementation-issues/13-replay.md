# Render faithful single-assistant replay in 3D and ordered text

Local ID: LU-13. Depends on: LU-02. Proposed initial label: needs-triage.

## Result and scope

Add a presentation mode that projects one recorded assistant without inventing
an orchestrator/team. Current model/Office rendering always includes an
orchestrator; the prototype only displayed a 2D six-event schematic. Neither
establishes production single-assistant replay. LU-14 controls contextual placement.

## Acceptance

- [ ] Project exactly one presentation record per accepted source event, preserving
  evidence/run/event identity, sequence, elapsed time, source/trust and synthetic
  labels. No synthesized delegation, handoff, approval, specialist or gap events.
  Missing events are errors rather than animation opportunities.
- [ ] Add an explicit single-assistant path through model/Office rendering, keeping
  general mission team behavior valid. Show actual model work, requested tools,
  allowed/denied/missing/truncated results and parsed answer using recorded data.
- [ ] Terminal presentation distinguishes answer, cap, refusal, truncation,
  provider/transport error, timeout/cancel and interruption with pending requests.
  Run completion is separate from checkpoint completion. Unknown usage/cost stays
  unknown; imported live labels remain learner-supplied, never app-observed.
- [ ] Provide equivalent selectable ordered text without animation/3D; selected
  event follows the stable locator rather than timestamp/array index. Render all
  untrusted text inertly, without HTML/Markdown execution or automatic links/fetches.
- [ ] Playback pacing is presentation only; duration follows recorded atMs.
  Respect reduced motion and pause on entry/resume/shell switch. Event selection
  from feedback pauses at the actual existing event. Deleted/missing evidence
  shows a useful empty state without a stale link or invented trace.
- [ ] Import/replay/seek/resume makes no provider request or tool execution and
  never restores private provider conversation state. Only relevant observation/
  replay activities mount the office; reading/coding/assessment remain office-free.

## Validation and completion evidence

Assert one-to-one ordering/identity, limited trace with pending request, all
terminal reasons and hostile text. Inspect actual 3D for a lone assistant and no
phantom orchestrator, with equivalent text at mobile widths/reduced motion.
LU-16 exercises integration in the real Classic and Next shells and verifies
no paid/network action from replay. Existing prototype projections are fixtures,
not proof of rendering behavior.

Sources: docs/learning/report-replay-contract.md (replay projection);
docs/learning/report-prototype-results.md; docs/learning/editor-app-journey.md;
src/model.ts, src/Office.tsx, shared/trace.ts and src/useReducedMotion.ts.
