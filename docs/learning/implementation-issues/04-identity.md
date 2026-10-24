# Link invitations to stable learner identities and fence learning actions

Local ID: LU-04. Depends on: LU-03. Proposed initial label: needs-triage.

## Result and scope

Use existing individual invitations as revocable credentials for a stable opaque
learner ID. Code hash/label, browser session and provider key must not own learning
records. Retain the approved administrator-managed recovery policy; no new
email/password or learner recovery-secret system.

## Acceptance

- [ ] Atomically/idempotently bind existing usable invitations once. Check legacy
  code-ID collisions; use the code record/hash as migration reference. Matching
  labels remain distinct unless the administrator explicitly confirms a mapping.
  Never auto-merge established profiles or create a new learner on every login.
- [ ] Add administrative replacement against an exact learner ID and existing
  private invitation relationship. Atomically activate the new hashed grant and
  revoke the old one. Plaintext displays once, stays out of storage/logs and is
  not sent by this implementation task. Stable operation IDs prevent duplicate
  active replacements; lost plaintext requires another replacement.
- [ ] Resolve current usable code → active profile server-side for every learning
  read/write/replay/export/delete. Client/file owner IDs confer no authority.
  Cross-owner reads use non-disclosing not-found; protect writes with origin/CSRF
  checks and use no-store responses. Code expiry/revocation retains records.
- [ ] Check grant generation/profile fence at every conditional commit and before
  each new paid call/tool action. Cancel active work where possible; already-sent
  provider calls cannot be recalled or promised free. Late results cannot attach
  to another learner or revive a deleted profile. LU-10 consumes this boundary.
- [ ] Switching learner/disconnecting clears prior view, pending identity actions,
  key and workspace attachment; rotate session/CSRF and reject old responses.
  Removing a key alone is not disconnect. Do not silently transfer a local draft.
- [ ] Same current invitation can restore the profile on multiple devices; keys
  remain device/session setup. Do not widen general Live mission ownership.
  Stable learner identity owns learning-run idempotency/concurrency/daily limits
  so replacement codes cannot bypass them. Choose finite settings in implementation.
- [ ] Explain the invitation is a private bearer credential. Return authoritative
  profile state before offering guest transfer; LU-14 owns immediate preview/
  choice presentation, LU-03 conditional transfer persistence.

## Validation and completion evidence

Test code migration/recovery retries, duplicate labels/IDs, old-cookie denial,
cross-profile reads/mutations, switching identity, CSRF and revocation between
authorization and action/commit. Verify late callback/upload cannot publish after
revocation/deletion. Exercise multiple server instances and devices in LU-16.
Do not generate or deliver real learner invitations during routine tests.

Sources: docs/learning/profile-progress-design.md (identity and 23 scenarios);
server/access.ts, server/app.ts, scripts/access.mjs, workflows/mission.ts and
server/hosting.test.ts. Existing workflow key lookup is not an action fence.
