# Learner profiles and learning progress

Status: ticket #3 resolved design, 2026-10-24. Identity, retention, deletion,
concurrency and guest policy were agreed with the user during this investigation.
The storage and save protocol below are implementation proposals, supported by
local source inspection and official documentation. They have not been built or
tested against storage, browsers or real learning runs.

Inputs: [approved brief](../learning-rework.md),
[first-unit blueprint](first-unit-blueprint.md),
[provider compatibility](provider-compatibility.md),
[decision map](../learning-decision-map.md), [glossary](../../CONTEXT.md).

## Agreed policy

| Decision | Approved behaviour |
| --- | --- |
| Identity and recovery | An administrator links a replacement invitation to the existing learner ID and revokes the old code. No new email/password system or learner recovery secret for the pilot. |
| Record lifetime | Keep profiles, attempts and redacted reports until learner deletion or announced pilot closure. Give advance notice and an export opportunity before closure. Code expiry or revocation blocks access without deleting learning records. |
| Evidence deletion | Recompute affected checkpoints from remaining evidence. Keep unrelated completions. Whole-profile deletion erases all learning records and revokes its codes. |
| Concurrent devices | Automatically combine independent work. Ask the learner to resolve conflicting edits to the same answer, experience level or shared resume position; do not silently prefer the latest arrival. |
| Guest transition | Save reading/simulation position locally. After invitation entry, explicitly offer to transfer that practice state. No automatic transfer of old quiz completions, no guest completion credit. Import Python reports after connecting the profile. |

These are the actual user answers, not inferred approvals of an implementation.
Learning completion still follows the blueprint's seven required rows, including
real runs and understanding checks; no identity mechanism authenticates Python
reports as independently verified provider execution.

## Existing behaviour and gaps

Inspected at `main`, HEAD `efbba12`; these are source findings, not runtime results.

| Source | Finding and consequence |
| --- | --- |
| [access.ts](../../server/access.ts) | Each code has its own random ID, label, hash, optional expiry and revocation flag. There is no learner ID or replacement operation. Labels need not be unique; they cannot safely identify a person. Code records/index are stored for ten years, independently of the optional usable-code expiry. Neither is a profile-retention policy. |
| [app.ts](../../server/app.ts) | The session stores the code hash, sealed provider key and workspace reference. GET `/api/session` refreshes the one-day session lifetime; general API activity alone does not perform that refresh. The code is checked on each request. Session description exposes a label, not a durable learner identity. |
| [app.ts](../../server/app.ts), [missions.ts](../../server/missions.ts) | Run ownership is the browser session ID. Re-entering the same code on another browser grants access but does not transfer mission ownership. Finished hosted mission records last one day; learning continuity cannot depend on reopening them. |
| [store.ts](../../server/store.ts), [setup.ts](../../server/setup.ts) | Every `Store.set` requires a TTL. Missing Redis configuration selects process memory. There is no conditional revision update, persistent-write method or durable learning repository. A read followed by `set` can overwrite another writer. |
| [blobs.ts](../../server/blobs.ts) | Private Blob storage holds uploads, session workspaces and per-run file copies. Cleanup follows their short lifetimes. These directories and workspace indexes must not own durable reports. |
| [main.tsx](../../src/main.tsx) | `agentverse.v04.lessons` contains browser-local completed lesson IDs. Active lesson and step progress are React state; reload loses the exact position. A complete quiz phase grants the old lesson badge without real-run evidence. |
| [useLiveRun.ts](../../src/useLiveRun.ts) | A tab remembers only a mission ID in session storage and asks the runtime to restore that session's run. This is neither a cross-device learning record nor a durable trace. |
| [NextApp.tsx](../../src/next/NextApp.tsx) | The alternate shell consumes the state from `useStudio` in `main.tsx`. Both shells need one learning persistence boundary; changing a shell must not create another profile or store. |
| [access.mjs](../../scripts/access.mjs) | Administration can create/list/revoke codes. Recovery, explicit profile mapping, export and deletion are missing operations, not existing CLI features. |
| [mission.ts](../../workflows/mission.ts) | A model step loads the session's key but does not recheck its access code. Blocking the next HTTP request does not establish that an already running workflow stops. Learning-run revocation needs an action boundary check. |

Existing [hosting tests](../../server/hosting.test.ts) cover memory expiry,
cross-instance sessions, sealed keys and code revocation with test doubles. They
are useful starting points, not proof of this design; they were inspected, not run.

## Identity, ownership and recovery

Use an opaque, server-created, collision-checked learner ID as the stable owner of
learning records. A code is a revocable bearer credential pointing to that ID;
a browser session is a temporary authenticated connection. Neither code hash,
label, provider account, API key nor session ID is the learner ID.

For the pilot, one current code per learner can connect several browser sessions.
Every profile request resolves the session's current usable code to the profile
and checks that the profile is active. All record, report, replay, export and
deletion operations apply this ownership check server-side. A client-supplied ID
or an owner field inside an import never grants access. Return a non-disclosing
not-found response for another learner's record. Retain origin/CSRF checks for
writes and use no-store responses for profile data and evidence delivery.

Rollout must assign each existing usable invitation to a learner once, atomically
and idempotently. Use the existing code record/hash as the migration reference;
check code-ID uniqueness rather than assuming the short legacy IDs are unique.
Duplicate labels stay separate unless the administrator explicitly confirms the
same person. Do not deduce identity from a matching label or automatically merge
two established profiles. An unbound legacy code requires migration/linking, not
creation of a new profile on every connection.

Recovery is an administrator operation against an exact learner ID, confirmed
through the existing private invitation relationship. A label or guessed ID is
insufficient evidence to the administrator. Prepare a new hashed code, then
atomically activate its link and revoke the old grant; display the new plaintext
only once. Retry by an operation ID without creating multiple active codes.
If delivery fails or the plaintext is lost, issue another replacement. No code is
sent to anyone during this investigation.

Old sessions must fail authorization after rotation or revocation, even if their
cookies have not expired. Use a grant generation/fence checked at each commit and
before each new paid call or tool action in learning runs. Cancel active work
where possible; a request already sent to a provider cannot be recalled or
promised free. A late result cannot bypass a deleted profile or attach to another
learner. Revocation retains learning data for later authorized recovery.
General Live ownership is not automatically widened to all profile sessions.

Entering a code for another learner requires a clean session boundary: clear the
previous profile view, pending writes, provider key and workspace attachment;
rotate session/CSRF state and reject late responses from the prior identity.
Provide an explicit disconnect action for shared devices. API-key removal alone
does not disconnect a learner. Recovery or a fresh device restores learning
records but requires that device's provider setup separately.

Explain on invitation entry that anyone holding the code can access that learner's
saved learning records; treat it as a private credential, not a public class code.
Keep labels out of authorization decisions and never persist the plaintext code
in browser storage, report data or logs.

## Records and associations

This is a logical ownership model, not the Python report wire schema for #4.
All IDs below are local server IDs except explicitly recorded external metadata.

| Record | Durable content and relationship |
| --- | --- |
| Profile | Learner ID, schema version, lifecycle status and timestamps; experience level and learning path preference. No credential material. |
| Position | Curriculum/unit/lesson/activity versions and stable step ID, phase, selected evidence/event and active attempt. Keep a per-activity bookmark plus the shared resume pointer. Do not use only an array index, scroll pixels or a playback timer. |
| Attempt | Owner, unit/exercise versions, guided/challenge origin, intended outcome IDs, associated evidence and answer revisions, feedback, hints/reveal history and open/partial/satisfied/interrupted state. A new effort has a new ID; answering again against adequate evidence can remain in the same attempt. |
| Evidence | Owner, immutable accepted report or app evidence, source/trust classification, safe provider/model/run metadata, fixture version, validation version/result and safe event/span references. One attempt can use several runs/reports; one challenge can contribute to several outcomes. |
| Understanding response | Attempt, outcome ID, exact evidence bundle and question version, selected alternative/event, result and optional reflection. Preserve prior responses; a changed current selection is a new revision, not evidence that another model run happened. |
| Checkpoint assessment | For each outcome, references to the evidence bundle, behavioural checks and understanding response that establish satisfaction under a recorded curriculum/checker version. Its display state is derived from surviving supporting records. |

Checkpoint assessments can cite the same report for P2 and P3, but must establish
each row separately. C1–C3, P1–P3 and S1 keep distinct requirements. Lesson 1 is
C1+P1, lesson 2 C2+P2, lesson 3 C3+P3+S1; all seven establish unit completion.
Never union unrelated fragments into a pass when the blueprint requires them in
one coherent comparison or investigation. #4 must test the evidence-bundle rules.

A successful row survives later failed practice or a wrong retry; retain the
earlier adequate assessment. A provider error records unavailable evidence and
leaves prior progress intact. Changing experience level changes guidance and
entry point without resetting attempts or granting completion. Curriculum updates
retain completion against the old version; map compatible positions explicitly
and show new unmet requirements instead of silently discarding or inventing credit.

Report content is immutable after acceptance. A corrected export is new evidence,
with an optional supersedes link; it does not overwrite the old report. Deduplicate
within a learner using an operation ID and server-computed content fingerprint.
The exact normalization and report identity rules belong to #4. Identical imports
reuse evidence and do not create accomplishments. A reused external report/run ID
with different content is a conflict for review, not permission to overwrite.
Provider response IDs and fingerprints are not proof of real execution.

App evidence must be captured and committed independently of mission history
while it is available, with explicit observed-by-app provenance. Imported Python,
local checks and lab observations retain their learner-supplied provenance.
Persist only allowed, redacted educational data. Credentials, auth headers, raw
environment values, forbidden file contents and private provider continuation or
reasoning state do not enter profiles, reports, replay or exports. Do not replay
private history to resume a stopped model run; start a deliberate fresh run.

For in-app comparisons, commit the attempt, prediction and frozen activity/run
configuration before starting the paid action. Allocate a server-owned learning
run handle linked to learner ID, attempt and originating credential session. The
server captures safe evidence as execution proceeds and finalizes it before
claiming a saved outcome; a browser stream consumer is not the only recorder.
Partial capture stays explicit and cannot satisfy missing criteria. An arbitrary
client-supplied mission ID cannot attach another session's trace to an attempt.
Keep action authorization and key access tied to the originating session while
profile ownership permits authorized cross-device inspection of saved evidence.
Learning-run start idempotency and applicable concurrency/daily limits must use
the stable learner identity, so replacement codes cannot bypass them. The current
general Live limits remain code-based until implementation explicitly changes
that path; no numerical limit is selected by this investigation.

## Proposed storage and commit boundary

Reuse the deployed infrastructure through a **new learning repository**:
non-expiring Upstash Redis records for profile/state/ownership/indexes, and private
Vercel Blob objects under an environment-specific `learning/` prefix for accepted
redacted evidence. Keep a complete owner index for paginated history, export and
deletion; reports cannot be identified only by scanning live mission records.
Version data and migrations. Do not reuse `uploads/`, `workspaces/` or `runs/` as
the durable report directory or extend the whole session's TTL to preserve work.

The official [Upstash durability documentation](https://upstash.com/docs/redis/features/durability)
describes writes persisted to disk and recovery after a server crash. This makes
reuse plausible; it does not establish the configuration, availability or restore
behaviour of this project's database. Its [SET API](https://upstash.com/docs/redis/sdks/ts/commands/string/set)
allows writes without expiration. Configure learning records that way, rather
than replacing one-day expiry with another arbitrary long TTL.

[Upstash eviction](https://upstash.com/docs/redis/features/eviction) can remove even
keys without TTL when enabled. Require eviction disabled, explicit capacity
monitoring and honest write failures. No silent age-based pruning or successful
save indication when quota/storage is exhausted. Set bounded report and profile
capacity limits during implementation, with a visible capacity error and export/
deletion options; #4 selects report bounds. Persistent Redis is not a backup.
Document the deployment's actual backup/restore configuration before promising
recovery from operator deletion or store loss. This design promises continuity
across sessions, not zero data loss under every infrastructure failure.

Require configured durable storage for hosted profile operations. Missing
configuration or a storage outage must fail visibly; no automatic memory fallback
or replacement empty profile. An explicitly labelled local development/test
adapter may be ephemeral. Production, previews and local development use separate
Redis namespaces and Blob prefixes; none may read another environment's records.

Use a conditional commit that checks profile status, grant generation, relevant
record revisions and operation identity before changing state. Commit associations,
indexes and checkpoint projections atomically within Redis. A simple GET/SET,
process mutex or non-atomic pipeline is insufficient across instances.
[Upstash transactions](https://upstash.com/docs/redis/sdks/ts/commands/transaction)
are atomic; a transaction alone does not condition an earlier client-side read.
Prototype/test a server-side revision check and write using the documented
[EVAL interface](https://upstash.com/docs/redis/sdks/ts/commands/scripts/eval)
before release, including error paths with no partial committed state. This is
a proposed mechanism, not an executed compare-and-set implementation.

Blob and Redis do not form one transaction. Use this publication sequence:

1. Authenticate and validate a bounded submission. For imports, preview/redact
   locally and send only allowed learning fields; server-side validation is also
   required. Reject unsafe/unsupported data without saving its raw body or logging
   it. Allocate an upload/operation record tied to owner and lifecycle generation.
2. Write the accepted redacted payload to a fresh private immutable pathname.
   Check that the object is readable and matches the expected content fingerprint.
3. Conditionally commit its metadata, owner index, attempt association and checked
   projection. Only this transition publishes evidence or checkpoint credit.
4. A lost acknowledgement is retried/queryable by the same operation ID. Return
   the existing result, not a second report, attempt or paid run. Orphan uploads
   from failed commits are removed by a bounded, idempotent cleanup job, which
   cannot race a published reference. Deletion also fences pending uploads.

[Vercel private storage](https://vercel.com/docs/vercel-blob/private-storage)
requires authenticated access and application-side authorization for delivery.
Serve reports through an owner-checked route with `Cache-Control: private,
no-store`; never expose a storage token. Use fresh paths and uncached authoritative
reads where needed, following [consistent private reads](https://vercel.com/changelog/vercel-blob-now-supports-consistent-reads-on-private-storage).
The [Blob SDK deletion documentation](https://vercel.com/docs/vercel-blob/using-blob-sdk)
notes cached removal can lag by up to a minute. Redis authorization and deletion
state must block delivery immediately, independently of object-cache propagation.
Official storage documentation was consulted on 2026-10-24; account settings and
installed SDK behaviour remain implementation checks.

## Saving, conflicts and resumption

Autosave profile changes and stable activity transitions; save answers, predictions,
attempt/evidence links, hints and explicit solution reveals as learning actions.
Debounce ordinary navigation, but flush at activity exit and before leaving for
the editor. Browser unload is best effort, never the only save mechanism. Show
`Saving`, `Saved` or an actionable unsaved/error state. A new device restores the
last acknowledged state, not work that never reached the server.

Use per-record revisions and stable operation IDs, not client-clock ordering.
Each write identifies the base revision and the profile lifecycle generation.
Independent attempts, new evidence and unrelated bookmarks can merge by retrying
against fresh state. A whole-profile revision may help serialize commits, but
must not turn every unrelated change into a user conflict.

Conflicting answer selections, experience/path preferences and the shared resume
pointer return both versions. Preserve the unsaved local choice, show where the
remote version points and let the learner choose. Choosing to keep local creates
a new conditional update against the displayed remote revision. If it changed
again, ask again; never silently force-write. Only one pending conflict prompt
is needed at a time. Keep a per-device current view so an incoming bookmark update
does not navigate a learner who is actively reading.

For example, device A saves lesson 2 while device B still has lesson 1 open. B
must not overwrite the shared lesson-2 resume pointer just because it sends a late
autosave. It can retain its lesson-1 bookmark, then explicitly keep its position
as the shared resume point or accept A's. Identical values are idempotent, not a
conflict. A stale completion boolean cannot undo a valid independent assessment.

Revalidate after reconnect, focus and identity change. Keep failed writes scoped
to the original learner and generation, with a bounded local retry queue and a
visible unsaved state; never queue credentials or raw report content. After code
revocation, reset or deletion, require reauthentication and an explicit choice
before reusing any local draft. A write retry never starts a model call.

On resumption restore experience/path, exact compatible activity/phase, active
attempt, selected evidence and unmet row feedback. Stop animation by default;
resume learning, not an automatic paid execution. If content IDs changed without
a compatible mapping, explain the change and offer the nearest valid lesson entry
while preserving historical attempts. If a live run is still active, show its
status through an authorized learning-run handle; a new device cannot inherit the
old device's key. If its private state is gone, mark the attempt interrupted and
offer a deliberate new run while retaining captured evidence.

## Guest and legacy transition

Guests can read and simulate without a code/key. Locally store experience and
versioned practice bookmarks with a clear device-only indication. Do not collect
durable guest checkpoints or promise cross-device guest recovery. On connecting
a profile, first load its authoritative saved state, then offer the local practice
transfer preview. Accepting can add compatible bookmarks/preferences; if both
already have values, use the agreed conflict policy. Declining leaves profile
state unchanged. Mark a transfer idempotently to avoid repeated offers.

Treat `agentverse.v04.lessons` as historical local practice only. No automatic
mapping to C1–C3/P1–P3/S1, pass flags or imported reports. Avoid uploading a shared
browser's historical completions to whoever enters the next code. A guest report
file stays with the learner until an authenticated import chooses the destination
profile. It carries no authoritative owner and is never executed.

## Retention, deletion and export

Code expiry, cookie loss, provider-key deletion, seal-secret rotation and mission
cleanup do not erase learning records. There is no inactivity deletion clock in
the approved pilot policy. Export includes profile/positions, attempts, answers,
safe evidence and assessment versions/provenance, without access codes, key
material or private provider state. It is a learning-data export, not an automatic
profile credential or a promise of full profile restore from arbitrary JSON.

Before deleting a report, show which attempts/checkpoints depend on it and which
remain supported by other adequate bundles. Delete its references, associated
evidence-dependent answer data and cached assessments, recompute from surviving
evidence, then purge the payload. Keep unrelated completions. Deleting an attempt
removes its responses and assessments; remove evidence no longer referenced by
another attempt, and retain shared evidence needed elsewhere. "Delete report"
removes that report everywhere in the profile, not just a visible attachment.
Fence deleted evidence/attempt revisions so a concurrent attachment or stale
operation retry cannot restore them. Report reimport after deletion must be a
fresh explicit learner action against the current profile, not automatic replay
of an old upload queue.

For whole-profile deletion, require an explicit destructive confirmation and a
fresh usable invitation check, then fence the profile, revoke all grants, deny
further delivery and cancel active work. A durable deletion job enumerates all
owned metadata, indexes, pending uploads, evidence and known session credentials/
attachments; it retries failures and reports pending versus complete truthfully.
Do not mark deletion complete until owned application records and Blob objects
are purged. An expiring cleanup marker may contain opaque IDs/job status only,
not a retained learning history. Never resurrect a deleted profile through a
late upload, old cookie, stale device queue or delayed workflow callback.

Downloaded reports and provider-held data are outside the app's deletion reach.
No backup purge deadline has been verified. Any backup introduced for learning
records needs a documented bounded retention period and deletion replay before a
restore is served; disclose actual provider retention rather than promising
instant erasure of every physical copy. Deletion jobs must also remove any
application-managed export or backup copies of the learner's data. At pilot
closure, announce the closure/export deadline in advance and then run the same
deletion path; the actual closure date and notice schedule are operational choices
to make when closure is planned.

## Lifecycle scenarios

These are expected design outcomes and future test cases. None was executed in
this investigation.

| Scenario | Expected result |
| --- | --- |
| 1. New invited learner reads without a key | The code resolves once to a stable profile; reading position saves. A missing provider key blocks paid activity, not access to saved learning data. |
| 2. Return after cookie expiry or on device B | Re-enter the current code, load the same profile and last acknowledged activity/attempt. B supplies its own provider key only when needed. |
| 3. Administrator replaces a lost code | New code points to the same learner ID; old grants fail on all devices. Progress survives and no matching-label search silently changes ownership. |
| 4. Code expires or is revoked during a run | Profile data remains. New learning actions/calls are refused; in-flight calls may still finish/cost money. Late callbacks respect the grant/profile fence. Recovery enables later authorized access, not silent execution restart. |
| 5. Same label on two invitations | Distinct learners until explicit administrator mapping; neither sees the other's records. Duplicate legacy code IDs are resolved before migration. |
| 6. Switch learner on a shared browser | Prior view, key/workspace attachment and pending requests are cleared/fenced. No local report/draft migrates automatically to the next person. |
| 7. Guest reads, then joins an existing profile | Load server state first; offer a previewed bookmark/preference transfer. Conflicts ask; declining changes nothing. |
| 8. Old browser says all quizzes complete | Treat as historical practice; all new checkpoints still require their actual evidence and checks. |
| 9. Partial cumulative challenge | P2/P3 may pass from an adequate bundle while P1 stays pending for its missing comparison. C1–C3 and S1 remain separately required. Resume points to the relevant gap. |
| 10. Wrong answer with adequate real evidence | Save the answer and targeted feedback; retry the question on the same evidence without a paid rerun. Earlier satisfied independent rows remain. |
| 11. Later failed practice or provider switch | Preserve previous adequate assessments. Store a fresh run/configuration on explicit retry; no replacement of old evidence or hidden provider fallback. |
| 12. Same report imported twice on different devices | One owner-scoped evidence record; idempotent result/association. No duplicate accomplishment. Altered bytes under the same external ID produce a conflict. |
| 13. Two devices submit different attempts | Both survive, with independent evidence/answers. Recompute completion from valid bundles; no stale whole-profile replacement. |
| 14. Two devices edit one answer or resume pointer | Return a conflict with both revisions; preserve local work and require a choice. A stale tab cannot silently move the shared pointer backward. |
| 15. Blob succeeds, Redis commit fails | No published evidence or completion; retry by operation ID or clean up the orphan. A lost success response returns the original committed result. |
| 16. Storage unavailable, full or not configured | Show unsaved/unavailable status and retain safe local draft where possible. Do not fall back to a new memory profile or claim cross-device persistence. |
| 17. One-day mission/workspace cleanup runs | Durable learning evidence and assessments remain readable through their own records; source mission links may expire without losing replay. |
| 18. Delete the only report supporting P2/P3 | Explain impact; remove dependent assessments and return P2/P3 to pending. C/P rows with independent adequate evidence remain satisfied. |
| 19. Delete an attempt that shares evidence | Remove its responses/assessments; keep evidence used by another surviving attempt. Delete-report action would instead remove the report from both. |
| 20. Whole-profile deletion races with an upload/device write | Fenced profile denies publication and delivery; cleanup includes late objects. Old code/session cannot recreate it. Administrative reinvitation creates a fresh identity without restoring deleted learning data. |
| 21. Curriculum or content IDs change | Preserve historical versioned completion and evidence; map compatible bookmarks or explain a fallback. New requirements do not inherit unearned credit. |
| 22. Seal secret rotates or learner removes the key | Provider setup may need repeating; identity, positions and attempts remain. No secret appears in exported progress. |
| 23. Pilot closes | Give the promised advance notice/export opportunity; revoke grants and delete records through the same retryable lifecycle. Do not claim exported downloads have been erased. |

## Validation required before release

- Repository tests: code-to-profile migration/recovery idempotency, duplicate labels/
  IDs, multi-instance ownership and CSRF, cross-profile access denial, grant fences,
  profile switching and safe deletion. Exercise revocation between authorization
  and commit/action, not only on the next session GET.
- Storage integration: durable writes without TTL, disabled eviction, restart and
  cross-instance reads, revision conflicts, duplicate operations, capacity errors,
  Blob/Redis failure points, orphan cleanup and resumable deletion. Confirm all
  relevant indexes, pending operations and any backups obey deletion.
- Assessment/import tests under #4: coherent evidence bundles, partial challenge,
  exact-content duplicates, altered duplicate IDs, wrong answers against adequate
  evidence, version changes, deletion/recomputation and source/trust preservation.
- Browser work under #6 and implementation: both shells, reload/another device,
  guest transfer, editor return, lost saves, conflict choice, disconnect/identity
  change, incomplete run, mobile and keyboard-accessible feedback. Sample prototype
  state does not prove server persistence.

This session completed source/document research and scenario review only. No
credentials or deployed account settings were read; no store, session, access
code, profile or report was created remotely. No app tests/build, browser flow,
Python exercise, provider call, storage experiment or prototype was run.

## Resolution and downstream boundary

The approved policies and repository-backed proposal answer ticket #3. No domain
term needed changing and no ADR is required for this reversible pilot proposal.
No new investigation dependency was discovered. Exact report schemas, evidence
canonicalization and report limits remain in #4; lab enforcement in #5; flow and
conflict presentation in #6. Operational storage/SDK/fault checks above are release
validation, not evidence this design is already implemented.

#4 and #5 remain ready. #6 now waits only on #4/#5, retaining #1/#3 as resolved
prerequisites. Recommended next investigation: #4's report/replay logic prototype,
including owner-scoped import identities, evidence-bundle references and deletion
effects. Stop here before implementation or another investigation.
