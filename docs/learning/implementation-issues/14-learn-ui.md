# Integrate the shared lesson-led Learn journey in Classic and Next

Local ID: LU-14. Depends on: LU-01, LU-04, LU-06, LU-10, LU-11, LU-13.
Proposed initial label: needs-triage.

## Result and scope

Mount one learning controller/repository boundary and shared Learn surface in
both real shells. Use the recommended desktop notebook, compact mobile trail and
attempt ledger where useful. This is an implementation composition recommendation,
not final visual approval or a learner usability result. Replace fixture actions
with the actual APIs/artifacts while retaining the approved behavior.

## Acceptance

- [ ] Experience selects guided/challenge entry and depth, not credit. Reading,
  coding and questions own the main space with no office/canvas/sticky preview.
  In-Learn simulations/live comparisons and replay mount the relevant office/text.
  Both shells share activity, attempt, evidence, answer and completion state.
- [ ] Cover enter/read/predict/observe/change/compare/live setup/Python handoff/
  import/feedback/replay/understanding/lab/profile destinations with all seven rows.
  Simulations work without keys, show scripted provenance and grant no completion.
  Five-provider setup is distinct from profile access and actual support gating.
- [ ] Render separate immutable comparison branches (finding 4), each with matching
  configuration/events/narrative/question/prediction. Implement full tools and cap
  activities as well as context; no combined P2/P3 question shortcut.
- [ ] Autosave stable transitions and safe answers/hints/reveals with bounded
  identity-scoped drafts. Flush before editor exit; show Saving/Saved/Unsaved and
  retry adjacent to the handoff in every layout (finding 1). Unload is best effort.
  Retry/query storage never re-executes a model. Link actual starter/export/return
  instructions and keep provider credentials outside readable files.
- [ ] Connecting from Import first loads authoritative profile state, then
  immediately shows guest transfer/decline and any shared-value conflicts, finally
  returning to the intended attempt (finding 2). No guest report auto-upload or
  legacy quiz credit. Decline leaves profile unchanged; transfers are idempotent.
- [ ] Conflicting answer/experience/shared-resume writes show both revisions and
  preserve local choice. Keep-local commits against the displayed revision and
  asks again if it changed. Restore focus to initiator/stable result heading and
  announce result after choice/decline (finding 3). Incoming bookmarks do not
  navigate an actively reading device; independent work combines automatically.
- [ ] Challenge gap routes open targeted guided content without changing declared
  experience (finding 5). Preserve independent success after later failure. Retry
  questions on adequate evidence without a new paid run; expose progressive hints
  and explicit reveal without automatically awarding/invalidating completion.
- [ ] Feedback names unmet criteria and only existing event links. Deletion or
  identity/attempt/evidence changes clear incompatible selectors, questions/hints/
  reveal state and unavailable links (finding 6). Preview report deletion's full
  impact; present profile deletion's fresh invitation/confirmation and truthful
  pending/complete status. Export/recovery use actual lifecycle APIs.
- [ ] Restore last acknowledged version-compatible activity/phase/attempt/evidence
  on reload/new device, with animation stopped and keys separate. Explain obsolete
  content mappings/interrupted runs; never restart paid work automatically. Safe
  drafts from another identity require explicit reauthentication/destination choice.
- [ ] General Simulate/Live excursions preserve the learning bookmark and attempt;
  shell switching preserves state and stops playback. Use explicit active-run
  status/cancel before leaving. Do not reuse backToLessons to clear progress.
- [ ] Implement semantic headings, focus on deliberate navigation, compatible
  anchor restore on resume, keyboard operation and readable narrow layouts at
  320/390 px. Remove prototype variant switcher/debug controls. Keep no permanent
  office/right team panel above reading content on mobile.

## Validation and completion evidence

Browser-test real Classic/Next, actual upload/preview/import, malicious inert text,
all six corrections, keyboard/status announcements, narrow layouts and reduced
motion. Inject unsaved/unknown acknowledgements and answer/resume conflicts with
two independent browser sessions. Fixtures may support development but cannot
establish durability, provider support or S1. LU-15 connects released lab data;
LU-16 records engineering evidence; LU-17 validates actual learners.

Sources: docs/learning/editor-app-journey.md and editor-app-journey-results.md
(whole flow and findings 1–6); docs/learning/profile-progress-design.md;
src/main.tsx (useStudio/ClassicApp), src/next/NextApp.tsx, src/next/useShell.ts.
