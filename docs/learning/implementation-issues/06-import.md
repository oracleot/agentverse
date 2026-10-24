# Publish safe owner-scoped imports and learning evidence APIs

Local ID: LU-06. Depends on: LU-03, LU-04, LU-05.
Proposed initial label: needs-triage.

## Result and scope

Add authenticated report preview/publication, attempt/evidence/history/answer and
bookmark APIs using the durable repository. Reject unsafe structure without
publication; retain valid incomplete evidence with targeted feedback/replay.
LU-14 supplies the file-picker/destination UI; LU-11 supplies deletion/export.

## Acceptance

- [ ] Bound bytes before parsing and independently validate server-side with
  LU-02, even after client preview. Accept only allowed educational fields and
  released registries. Reject unsafe/version-invalid bodies without saving raw
  rejected content or logging it. Use safe bounded errors; no code execution,
  tool invocation, archive unpacking, automatic URL fetch or provider call.
- [ ] Resolve owner and target attempt from the authenticated current profile,
  never imported IDs. Reconfirm destination after identity change. Imported
  app-live cannot enter trusted app capture or establish C rows.
- [ ] Use the staged private-Blob/conditional-Redis publication protocol and safe
  server fingerprint. Only committed evidence can attach/assess. Show publication
  acknowledgement separately from behavioural/understanding/completion state.
- [ ] Same operation/owner/attempt/content returns the original result, including
  after lost acknowledgement. Same content/new operation reuses owner evidence
  with an explicit association. Changed operation binding or same report/run ID
  with changed content conflicts; corrected evidence needs new identities.
- [ ] Preserve immutable content and exact evidence/bundle/answer versions.
  New envelope/association does not create another accomplishment. Equal content
  for another owner is a separate private record, not shared access.
- [ ] Expose paginated owner-checked attempts, assessments and selected redacted
  events through private no-store delivery. Missing/deleted records cannot return
  cached payloads or stale event locators. Keep provider keys/private continuation
  out of all API records and exports.
- [ ] Answer/prediction/bookmark/hint/reveal writes use stable operations and base
  revisions. Return both conflicting versions for choice; independent work
  merges. A write retry cannot start a paid run. Bind every response to its
  identity/generation so old arrivals cannot repopulate another learner's UI.
- [ ] Enforce capacity honestly and preserve adequate earlier evidence after a
  failed import/practice. Missing durable configuration returns unavailable,
  never apparent saved state in an ephemeral replacement profile.

## Validation and completion evidence

Test duplicate/reordered JSON imports, altered report/run identity, another owner,
deleted attempt/evidence retries, unsafe input, invalid versus incomplete reports,
Blob commit failure and lost acknowledgement. Exercise inert hostile text in the
real browser under LU-16; data-only prototype scenario 59 did not test a renderer.
Run cross-device simultaneous imports and conflicting answer writes against the
actual repository before release.

Sources: docs/learning/report-replay-contract.md (whole import/identity boundary);
docs/learning/profile-progress-design.md; docs/learning/report-prototype-results.md;
docs/learning/editor-app-journey.md.
