# First-unit implementation backlog

Prepared 2026-10-24 from the six resolved investigations. **Drafted locally;
not published.** GitHub Issues in oracleot/agentverse remains the issue tracker.
This directory stages issue bodies for publication; it is not a second tracker
or another decision map. LU-01 content is merged to main in [PR #7](https://github.com/oracleot/agentverse/pull/7)
with
[static authoring validation](../../shared/learning/unit1/README.md#authoring-validation)
and its stated limits. LU-02 is merged to main in
[PR #6](https://github.com/oracleot/agentverse/pull/6). Complete-unit delivery
and runtime validation remain outstanding.

## Phases (agreed 2026-10-25)

The [lean first release](lean-first-release.md) reorders this backlog. Phase 1
ships the unit 1 lessons through three new tickets, LN-1 to LN-3, with learners
marking lessons done themselves. The LU tickets below stay as the specifications
for phases 2 to 4; parts of LU-05, LU-08, LU-09, LU-14, LU-16 and LU-17 are pulled
forward into phase 1 as described in that plan.

| Phase | Tickets |
| --- | --- |
| 1. Ship the lessons | LN-1 lessons in Learn, LN-2 Python starter, LN-3 walkthroughs |
| 2. Verified completion | LU-05, LU-06 (import and feedback), LU-08 (export), LU-10, challenge path |
| 3. Progress across devices | LU-03, LU-04, LU-11, rest of LU-06 and LU-14 |
| 4. Breadth and S1 | LU-07, rest of LU-08 and LU-09, LU-12, LU-13, LU-15, LU-16, LU-17 |

Start a phase only once the one before it shows learners use the lessons.
Publish an LU issue when its phase starts, not before. The dependency table below
still holds within and across phases.

The [decision map](../learning-decision-map.md) is complete. Keep its six assets
as the specification; the tickets below divide implementation and validation
without duplicating the curriculum or reopening approved policies.

## Publication state

On 2026-10-25 GitHub was reachable: the repository had no issues, and of the
five canonical labels only `wontfix` existed. Nothing has been published yet.

Earlier, both ordinary and network-enabled executions of the following read
operations failed on 2026-10-24 with “error connecting to api.github.com”:

- gh issue list --repo oracleot/agentverse --state all --limit 200 --json number,title,state,body,labels,url,comments
- gh label list --repo oracleot/agentverse --limit 100 --json name,description

This does not establish an authentication failure, an empty issue tracker or
missing labels. No issue/label was created or changed. Duplicate inspection and
remote label verification are pending. Do not publish blindly or request another
login based on this connection failure.

Publication uses [manifest.json](implementation-issues/manifest.json), whose
dependency identifiers are local LU identifiers, **not GitHub issue numbers**.
The six investigation numbers are also local and must not be used as issue IDs.

When GitHub is reachable:

1. Repeat the all-state issue list and label list above. Increase the limit or
   paginate if 200 issues are returned. Read potentially overlapping issues and
   comments with gh issue view before deciding to reuse, extend or create work.
   External PRs are outside request triage. Record reused issue URLs in the
   manifest; do not duplicate closed work without checking its actual scope.
2. Verify all five canonical labels from
   [triage guidance](../agents/triage-labels.md); create only missing canonical
   labels as authorized by that guidance and preserve unrelated labels. Remove
   its pending-verification note only after a successful remote check.
3. Make the supporting design assets durably available with the implementation
   handoff. They currently include untracked working-tree documents; do not claim
   an origin/main URL exists for them. Issue bodies cite repository paths. When
   those sources are published, add verified commit permalinks to each issue.
   If sources cannot accompany the backlog, attach the relevant full specification
   to the issue rather than giving a remote implementer an inaccessible path.
4. Reuse a matching parent or create the [parent draft](implementation-issues/00-first-unit.md)
   with gh issue create --repo oracleot/agentverse --title <title> --body-file
   <absolute-body-path> --label needs-triage. Write down its returned number/URL.
   Use the manifest's exact titles and body files for children, in the order below.
   After an ambiguous create response, search before retrying the mutation.
5. Replace each child's local LU dependency references with the verified GitHub
   issue URLs, add its parent URL and publish the child (or update its matching
   issue). Use temporary body files and --body-file for real multiline Markdown.
   After all children exist, update the parent's checklist with their URLs.
6. Read back published issue bodies/labels/dependencies with gh issue view.
   Record number/URL and publication status per entry in the manifest. Keep the
   prepared/published distinction in the map/tracker accurate. Do not start
   implementation as a side effect of publication.

Initial proposed label: needs-triage for parent and children. After deduplication
and maintainer triage, LU-01 and LU-02 can become ready-for-agent. Other engineering
tickets qualify when their listed dependencies are implemented and their inputs
are available. A dependency alone does not mean needs-info or ready-for-human.
Use needs-info for a concrete missing answer, ready-for-human for work requiring
human implementation, and wontfix only for work deliberately declined. Privileged
release validation needs available credentials/runtime access and a declared paid
run budget; it must not be marked passed from offline fixtures.

## Sequence and dependencies

Order is a topological publication order. Separate branches can proceed when
their own prerequisites are satisfied; this is not authorization to delegate or
to start product work in this session.

| ID | Draft / deliverable | Depends on |
| --- | --- | --- |
| Parent | [Deliver and validate the first complete learning unit](implementation-issues/00-first-unit.md) | All children |
| LU-01 | [Author versioned content, fixture and questions](implementation-issues/01-content.md) — [merged to main in PR #7](https://github.com/oracleot/agentverse/pull/7); [static validation](../../shared/learning/unit1/README.md#authoring-validation) only; runtime validation remains downstream | None |
| LU-02 | [Implement report schema, parser and canonical identity](implementation-issues/02-report-contract.md) — implemented in [PR #6](https://github.com/oracleot/agentverse/pull/6) | None |
| LU-03 | [Build the durable learning repository](implementation-issues/03-repository.md) | LU-02 |
| LU-04 | [Link invitations to stable learner identities](implementation-issues/04-identity.md) | LU-03 |
| LU-05 | [Assess coherent bundles and understanding](implementation-issues/05-assessment.md) | LU-01, LU-02 |
| LU-06 | [Publish safe owner-scoped imports and evidence APIs](implementation-issues/06-import.md) | LU-03, LU-04, LU-05 |
| LU-07 | [Add five app provider transports and capability profiles](implementation-issues/07-providers.md) | LU-02 |
| LU-08 | [Supply Python transports and safe report export](implementation-issues/08-python-transport.md) | LU-01, LU-02, LU-07 |
| LU-09 | [Build guided Python exercises and challenge checks](implementation-issues/09-python-exercises.md) | LU-08 |
| LU-10 | [Capture trusted in-app comparisons](implementation-issues/10-app-comparisons.md) | LU-01, LU-03, LU-04, LU-05, LU-07 |
| LU-11 | [Implement learning export and deletion lifecycle](implementation-issues/11-lifecycle.md) | LU-06, LU-10 |
| LU-12 | [Deliver and verify the supplied isolation lab](implementation-issues/12-lab.md) | LU-01, LU-02, LU-09 |
| LU-13 | [Render faithful single-assistant replay](implementation-issues/13-replay.md) | LU-02 |
| LU-14 | [Integrate the shared Learn journey in both shells](implementation-issues/14-learn-ui.md) | LU-01, LU-04, LU-06, LU-10, LU-11, LU-13 |
| LU-15 | [Connect released lab evidence to S1](implementation-issues/15-s1.md) | LU-05, LU-06, LU-09, LU-12, LU-14 |
| LU-16 | [Validate real providers, storage and browser journeys](implementation-issues/16-release-validation.md) | LU-07–LU-15 |
| LU-17 | [Validate beginner and experienced learner completion](implementation-issues/17-learner-pilot.md) | LU-16 |

LU-02 can begin against the proposed structural contract; it must finalize the
S1-to-lab association explicitly and version it coherently with LU-15. It cannot
release against demonstration curriculum IDs. LU-07 owns the capability-profile
definition used by LU-08; it does not own the learner's Python dispatcher/loop.
LU-03 owns conditional storage mechanics; LU-04 owns identity authorization;
LU-05 owns pure assessment; LU-06 owns publication APIs; LU-11 owns export/deletion.
LU-12 verifies the mechanism; LU-15 alone connects its released registry/checker to
S1. Keep these boundaries explicit to avoid duplicate implementations.

## Coverage and release gates

| Specification / known gap | Implementation owner | Actual acceptance gate |
| --- | --- | --- |
| C1–C3, P1–P3, S1 and full question/hint content | LU-01, LU-05, LU-09, LU-10, LU-15 | LU-16 real evidence; LU-17 learners |
| Report limits, canonical bytes, safe capture and import provenance | LU-02, LU-06, LU-08, LU-10 | Cross-language conformance, hostile inputs and actual exports in LU-16 |
| Five providers, complete private continuation and exact call caps | LU-07, LU-08, LU-09, LU-10 | App and Python checks for every released configuration in LU-16 |
| Stable identity, recovery, concurrent commits and durable evidence | LU-03, LU-04, LU-06, LU-11 | All 23 profile scenarios against actual storage in LU-16 |
| Visible handoff Saving/Saved/Unsaved and retry (finding 1) | LU-14 | Injected save failure, reload and other-device check in LU-16 |
| Immediate transfer after authoritative profile load (finding 2) | LU-14, using LU-04/LU-03 | Connect from Import, accept/decline/conflict, retain attempt in LU-16 |
| Stable conflict-result focus and announcement (finding 3) | LU-14 | Keyboard and assistive-technology check in LU-16 |
| Independent baseline/changed state (finding 4) | LU-10 and LU-14 | Revisit each comparison branch with matching config/events/copy in LU-16 |
| Gap navigation preserves experience (finding 5) | LU-14 | Experienced challenge → P1 gap → return in LU-16 |
| Missing-evidence feedback and attempt/identity scoping (finding 6) | LU-05, LU-11, LU-14 | Delete report, switch attempt/identity, verify no stale selector in LU-16 |
| Actual single-assistant 3D projection and equivalent text | LU-13, LU-14 | Real Classic/Next integration and reduced-motion checks in LU-16 |
| Released offline mechanism, actual probes, supported tuples | LU-12, LU-15 | Immutable profile/checker and real coherent S1 evidence in LU-16 |
| One complete unit usable by both learner types | LU-14–LU-17 | Observed independent beginner/experienced walkthroughs in LU-17 |

Existing evidence is bounded: report prototype = 70 synthetic scenario records,
not production tests; UI prototype = 59 observations and 12 JPEGs, not actual
service/shell validation. No provider, storage or lab support is verified by this
backlog. S1 remains disabled until LU-12/LU-15 validation; all seven rows remain
required for unit completion. Learner evidence declarations remain unauthenticated.

No course expansion, AI tutor, new account system, hosted Python execution,
mixed-provider run, framework course or seventh investigation is included.
Preserve the disposable preview launcher while review is pending; remove only
that launcher after preview use ends, following the existing handoff.

## Preparation validation

Checked 2026-10-24: 35 planning/guidance Markdown files and 153 local links/anchors;
all eighteen body titles match the manifest; seventeen child dependencies are
acyclic, topologically ordered and present in their bodies; all publication IDs
are null and labels remain proposed. All seven outcomes and six observed UI
corrections have acceptance coverage. Document whitespace/final newlines and
git diff --check passed. These are artifact checks, not application tests. No
product build/test suite, provider call, storage/lab run, remote mutation, commit
or preview cleanup was performed during backlog preparation.
