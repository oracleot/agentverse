# Implement learning-data export, deletion and checkpoint recomputation

Local ID: LU-11. Depends on: LU-06, LU-10. Proposed initial label: needs-triage.

## Result and scope

Apply the approved retention/deletion policy to actual durable learning records,
pending app capture and imported evidence. LU-03 owns conditional storage;
this ticket owns lifecycle orchestration, impact preview and retryable purge.
LU-14 renders explicit choices and truthful pending/complete status.

## Acceptance

- [ ] Retain records until learner deletion or announced pilot closure with advance
  export opportunity. Code/session expiry, provider-key removal/rotation and
  one-day mission/workspace cleanup do not delete learning data. No inactivity TTL.
- [ ] Owner-checked export includes profile/positions, attempts, safe evidence,
  answers and assessment/checker/provenance versions. Exclude invitation/key/auth
  and private provider state. Export is learning data, not a login or automatic
  arbitrary-JSON profile restore mechanism.
- [ ] Report deletion previews every dependent attempt/row and surviving support.
  Remove the report across the whole profile, dependent evidence-bound answers/
  assessments and cached locators, then recompute from surviving coherent bundles.
  Independent C/P1 support survives deletion of the sole P2/P3 report.
- [ ] Attempt deletion removes its answers/assessments; retain evidence referenced
  by another attempt. Unreferenced evidence is purged. Never confuse removing an
  attachment with deleting the report everywhere.
- [ ] Fence evidence/attempt revisions and pending operations before mutation.
  Concurrent attach/upload/answer retries cannot resurrect removed work. Explicit
  fresh reimport requires current identity, attempt and a new operation and does
  not restore old answers automatically. LU-05 returns missing-evidence feedback.
- [ ] Whole-profile deletion requires a fresh usable invitation check and explicit
  destructive confirmation. Fence profile/revoke grants, deny delivery immediately,
  cancel active work where possible and enumerate all owned metadata, indexes,
  pending objects/capture and known session credentials/attachments for purge.
- [ ] A durable bounded idempotent job retries Blob/Redis cleanup and reports
  pending versus complete honestly. Include late objects and app-managed exports/
  backups. Completion requires all owned application records/objects removed;
  an opaque expiring cleanup marker retains no learning history.
- [ ] Old sessions, stale queues and delayed callbacks cannot recreate a deleted
  profile. New administrative reinvitation creates a new identity. Downloads and
  provider-held data remain outside app deletion reach. Document actual backup
  retention/deletion replay before serving restores; promise no unverified purge.

## Validation and completion evidence

Exercise shared-evidence deletion, surviving independent assessments, deleted
selectors, simultaneous import/answer/attach/app callbacks, orphan cleanup and
partial physical purge. Verify authorization blocks cached delivery immediately.
LU-16 must run actual storage faults/restarts and all lifecycle scenario cases,
including pilot closure through the same deletion path without choosing a closure
date or sending notices as a side effect of implementation.

Sources: docs/learning/profile-progress-design.md (retention/deletion/export);
docs/learning/report-replay-contract.md (identity/deletion);
docs/learning/editor-app-journey-results.md (finding 6).
