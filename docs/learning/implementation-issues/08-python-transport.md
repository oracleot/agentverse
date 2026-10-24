# Supply Python provider helpers and safe versioned report export

Local ID: LU-08. Depends on: LU-01, LU-02, LU-07.
Proposed initial label: needs-triage.

## Result and scope

Ship a pinned Python teaching package with five single-call transports,
continuation helpers and bounded export. LU-07 defines reviewed route profiles;
Python must implement and test its own SDK serialization. LU-09 leaves dispatch
and loop mechanics visible to the learner; helpers must not run those implicitly.

## Acceptance

- [ ] Pin Python/dependency versions and supply tested installation/setup commands
  for released host platforms. Use the provider clients/routes from the reviewed
  profiles, explicit provider keys and fixed destinations. Keep credentials outside
  the readable fixture and out of logs, exceptions, reports and commands shown
  as copied secrets. No environment dump or automatic model validation call.
- [ ] Return one invocation's output/tool requests/private continuation. Preserve
  full provider-valid history, opaque/signed blocks and request/result IDs as in
  LU-07; disable generation retries. No SDK tool runner, agent framework, hosted
  tool execution or hidden JSON repair. Lesson 2 can use append-result helpers;
  the learner owns actual validation/dispatch and lesson 3's loop.
- [ ] Capture from an educational allowlist before export: prompt/task IDs, pinned
  public spans, safe arguments/denials, normalized final output, usage and stops.
  Separate private transport state entirely. Prevent forbidden marker disclosure
  before model input; bounded scanning/preview is defense in depth, not a claim
  that fake-marker patterns detect arbitrary secrets.
- [ ] Export the released contract with collision-resistant report/run IDs, exact
  frozen config, ordered events, counted attempts, pending requests, local checks
  and coherent bundle relations. Preserve null usage and exact cost strings.
  Interruption/cancellation records an honest terminal; no fabricated success.
- [ ] Provide real CLI commands to run/export/preview and a stable unit/activity/
  intended-row return destination. Attempt/destination hints grant no app authority.
  Do not auto-upload, open executable report content or infer a learner owner.
- [ ] Require local safe preview before upload; oversized/unsafe evidence prompts
  source correction and a fresh export rather than truncation into a pass.
  Optional search/range/argument-error data must match LU-02's versioned schema.
- [ ] Support later combination of actual lab observations with the same Python
  subject/checks and LU-02's explicit S1 relation. No proposed profile is enabled
  by this exporter; only LU-12/LU-15 released data may satisfy S1.

## Validation and completion evidence

Run Python protocol fixtures for all five profiles, inspecting full subsequent
requests. Validate exported positive/negative vectors independently in TS and
compare canonical bytes/hashes, including Unicode/cost/limits. Test interruption,
unknown usage, safe exception handling and marker absence in all output sinks.
Live SDK calls/actual imports for every released configuration are LU-16 gates;
app transport success does not establish Python success.

Sources: docs/learning/provider-compatibility.md; docs/learning/report-replay-contract.md;
docs/learning/first-unit-blueprint.md; docs/learning/isolation-lab.md.
