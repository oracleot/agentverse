# Build a durable conditional learning repository

Local ID: LU-03. Depends on: LU-02. Proposed initial label: needs-triage.

## Result and scope

Introduce a separate durable learning repository for profiles, positions,
attempts, immutable evidence, answers and derived assessments. Existing Store.set
requires a TTL and can fall back to process memory; mission/workspace records
expire. Neither boundary provides learning continuity. LU-04 adds authentication,
LU-06 publication endpoints and LU-11 deletion orchestration.

## Acceptance

- [ ] Non-expiring Redis metadata/indexes and private immutable Blob evidence use
  environment-specific learning namespaces. Require durable configuration in
  hosted operation; missing/full/unavailable storage fails visibly without an
  empty replacement profile or implicit memory fallback. Ephemeral development
  storage is explicitly labelled. Keep existing mission/session lifetimes separate.
- [ ] Version records/migrations and preserve a complete paginated owner index.
  Separate code/grant, learner, session, attempt, evidence and external run IDs.
  Store evidence source/trust, exact bundles, question/answer/checker versions and
  per-record positions/revisions. No key, raw environment or private continuation.
- [ ] Implement an atomic server-side revision/status/grant-generation/operation
  check with writes to associations, indexes and projections. Exercise the actual
  Redis conditional mechanism. GET/SET, process locks and an unconditional batch
  following a client read are insufficient across instances.
- [ ] Stable operations bind owner, attempt and payload identity. Exact retries
  return the committed result; changed bindings conflict. Independent attempts,
  evidence and bookmarks can merge; answer/experience/shared-resume conflicts
  retain both choices/revisions. Same-value writes are idempotent.
- [ ] Blob publication stages a fresh private pathname, verifies readable bytes/
  fingerprint, then conditionally publishes metadata. No evidence/credit before
  commit. Query/retry lost acknowledgement without another upload/accomplishment.
  Orphan cleanup is bounded/idempotent and cannot remove a published reference.
- [ ] Fence pending uploads, attachments and operations by profile/evidence/
  attempt lifecycle. Expose the primitives LU-11 needs to prevent resurrection.
  Immediately deny delivery after fencing, independently of Blob cache deletion.
- [ ] Preserve old curriculum assessments and compatible stable activity mappings.
  New requirements cannot gain old quiz credit. Positions use versioned IDs,
  phase, attempt and evidence/event selectors, not only array indices/pixels.
- [ ] Set/document bounded capacity with honest errors and export/deletion options.
  Verify no learning TTL, disabled eviction, environment separation and actual
  backup/restore limits before promising deployed recovery. Capacity and quotas
  are implementation settings, not a reopened retention policy.

## Validation and completion evidence

Use meaningful multi-instance tests for conditional races and no partial writes;
inject each Blob/Redis failure, lost acknowledgement, duplicate operation, full
store and cleanup race. Deployed TTL/eviction/restart/restore checks belong in
LU-16 and remain release gates even if local repository tests pass. Retain records
until deletion or announced pilot closure, independently of one-day cleanup.

Sources: docs/learning/profile-progress-design.md (records, storage, concurrency);
docs/learning/report-replay-contract.md (identity); server/store.ts, server/blobs.ts,
server/setup.ts and server/hosting.test.ts as reuse points.
