# Validate real providers, durable storage and the integrated learning journey

Local ID: LU-16. Depends on: LU-07, LU-08, LU-09, LU-10, LU-11, LU-12,
LU-13, LU-14, LU-15. Proposed initial label: needs-triage.

## Result and scope

Execute the engineering release gates against the implemented unit; record actual
results, failures and limitations rather than treating prototype observations as
production tests. This is implementation acceptance work, not investigation #7.
Needs a disposable deployed learning environment, access to target lab tuples,
authorized provider credentials and a declared finite paid-run budget. Without
those inputs retain affected gates as pending; do not read keys or bill calls
merely to close the planning backlog.

## Acceptance

- [ ] Run the relevant maintained Python/TS tests and project build. Record app
  revision, pinned dependencies, fixture/curriculum/checker/question/profile
  versions and actual dates. Report executed assertion tests separately from
  prototype observation counts. Fix failures and rerun affected checks.
- [ ] For each released configuration, test both app transport and Python SDK:
  plain text, real allowed tool request, matching result/full continuation and
  multi-step list/read investigation. Cover one configuration per direct provider
  and both OpenAI and Claude models through OpenRouter. Public catalogue success
  or a passing app call alone cannot establish SDK/learning compatibility.
- [ ] Run actual C1–C3 comparisons and P1–P3 Python evidence with all required
  local checks, then import the real exports. Record observed variability, exact
  model/route/settings, usage units/unknowns and safe provenance. Gate stale or
  removed configurations; keep unsupported ones explicitly unavailable rather
  than dropping the five-provider scope or claiming completion.
- [ ] Verify strict pre-call/pre-dispatch caps, no automatic generation retry,
  no hidden repair/budget doubling/final call and safe timeout/cancel/error paths
  with fault injection. Inspect private continuation without persisting its raw
  contents in evidence. Confirm marker absence in model-bound/export/replay sinks.
- [ ] Exercise all 23 profile lifecycle scenarios against actual isolated storage
  and independent sessions/server instances: recovery, ownership/CSRF/fences,
  conflicting/independent writes, duplicate imports, expired sessions, mission
  cleanup independence, partial Blob/Redis failures, capacity and lost ack.
- [ ] Verify durable no-TTL writes, disabled eviction, namespace separation,
  restart/read behavior, orphan cleanup and deletion retry. Record actual backup/
  restore limits and deletion replay. Test revocation between authorization and
  action, whole-profile deletion racing with late uploads/capture and immediate
  denial of cached delivery. Never use real learner records for destructive tests.
- [ ] Validate the released lab profile's exact supported tuple and all six real
  probes/controls, launcher fault cleanup and integrated coherent S1 assessment.
  Unverified tuples remain unavailable; proposed flags or synthetic receipts are
  not actual enforcement. Full unit validation requires a verified usable S1 path.
- [ ] Browser-test real Classic/Next at desktop, 390 px and 320 px: both entry
  paths, full three-variable comparisons, actual report file parsing/preview,
  invalid/partial/duplicate reports, retries/hints/reveal, real 3D single assistant
  and equivalent text, reload/editor return and another-device resume.
- [ ] Reproduce each of the six previous UI findings and verify its correction:
  visible handoff save/error/retry; immediate transfer from Import; restored focus/
  announcement; independent branch copy/events; gap route preserving experience;
  deleted evidence omitting stale links and clearing scoped presentation.
- [ ] Check keyboard/focus/status semantics, reduced motion, contrast/readability
  and office absence outside relevant activities. Hostile imported text remains
  inert without automatic navigation/fetch. Capture console/network evidence and
  verify import/replay/save/question retry causes no new paid execution.

## Completion evidence

Publish a versioned validation report with an explicit per-configuration/runtime/
scenario matrix, actual observations and links to safe artifacts. Mark fail,
pending and pass honestly. Do not close with unresolved required gates or claim
that agent UI testing constitutes learner validation. LU-17 observes real learners;
course expansion remains blocked until that ticket passes.

Sources: all six canonical docs under docs/learning/; in particular
provider-compatibility.md (verification table), profile-progress-design.md (23
scenarios), isolation-lab.md (release gates) and editor-app-journey-results.md.
