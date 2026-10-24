# Build guided Python exercises, the challenge and actual-code boundary checks

Local ID: LU-09. Depends on: LU-08. Proposed initial label: needs-triage.

## Result and scope

Supply incremental client/dispatcher/loop starters plus explicit worked solutions
for the same public task-list investigation. Learners execute their assistant,
not the target project/tests. Tests must invoke the learner's dispatcher/loop;
a supplied reference implementation's success cannot substitute for their code.

## Acceptance

- [ ] P1 makes a fresh no-tools no-context/excerpt pair using one provider/model
  and matching settings, with safe inputs/outputs, parsed diagnosis/citations/
  uncertainty and usage availability. Merely mentioning a path reads no file.
- [ ] P2 implements named-tool/argument validation and bounded line-numbered
  read_file over the public allowlist. A real model-originated allowed read and
  its matching result reach a later real request; no eval or dynamic model code.
- [ ] P3 exposes the finite pre-call/pre-dispatch loop with list_files/read_file
  and optional bounded search. Discover and cite caller, faulty function and test;
  retain history/results, record limits/counts/stops and the unexecuted-target
  caveat. At call-cap exhaustion, execute no further tools or final paid call.
- [ ] Restrict listing/search as well as reads. Reject absolute/outside paths,
  NUL, backslash/drive/UNC paths, dot-dot components and non-allowlisted names.
  Use pinned root descriptors/directory-relative safe opens, refuse symlinks in
  every component, verify regular bounded files and public manifest bytes before
  disclosure. Do not rely on substring/lexical checks or check-then-open races.
- [ ] Verify supported-host descriptor behavior for inside/outside symlinks,
  symlinked parents, case aliases and swapped paths. Materialize fresh manifest
  data without hardlinks/user-directory copies. Unsupported safe-open semantics
  remain explicitly unsupported until an equivalent alternative is tested.
- [ ] Provide all deterministic cases: allowed read; unknown tool; malformed args;
  outside/absolute/symlink escape; forbidden dummy credentials; output overflow;
  missing file; repeated dispatch; untrusted note. P3 adds forced-call cap and
  retained/removed-history comparison. Check finite bytes/counts and marker absence
  from model input, export and replay; no broad host walk or secret reads.
- [ ] Label scripted responses/local checks as such and tie them to exact runner/
  exercise/fixture/subject run. They cannot satisfy P rows alone. A live model need
  not be induced to request an unsafe action; permissions still enforce denial
  when a harmless scripted continuation follows the untrusted note.
- [ ] Challenge can export distinct P1 and coherent P2/P3 bundles, keeping missing
  rows explicit. Guidance targets unmet code/checks and never requires another
  paid call for an adequate-evidence question retry. No shell/write/execute tool.

## Validation and completion evidence

Run actual exercises/check harness on each released host with positive and
deliberately broken learner implementations: unsafe path, lost result, off-by-one
cap and output overflow must be detected. Do not execute/import the target tests.
LU-16 records real P1–P3 exports per provider and unsupported-host behavior;
LU-17 checks whether beginners can build the code from instructions.

Sources: docs/learning/first-unit-blueprint.md (all local checks);
docs/learning/isolation-lab.md (application boundary checks);
docs/learning/report-replay-contract.md; docs/learning/provider-compatibility.md.
