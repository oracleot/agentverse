# Add five app provider transports and reviewed capability profiles

Local ID: LU-07. Depends on: LU-02. Proposed initial label: needs-triage.

## Result and scope

Implement five explicit provider profiles over three single-invocation protocol
families: OpenAI/OpenRouter Responses, Anthropic/MiniMax Messages and Moonshot
Chat Completions. Supply the reviewed profile format shared with Python. This
ticket owns app transport/setup/catalogue, not automatic tool execution or a new
general Live orchestrator; LU-10 owns the learning runner and trusted capture.

## Acceptance

- [ ] Expand provider/model/setup boundaries with provider-owned fixed HTTPS
  destinations and provider-specific credentials; no arbitrary endpoint or key
  reuse after switching. Keep OpenRouter vendor breadth, including OpenAI/Claude.
  Recheck current official model/route docs at implementation time; dated research
  candidates are not account eligibility or release-support promises.
- [ ] Each transport sends one outbound invocation only and returns normalized
  visible output/tool requests, exact safe stop/usage metadata and separate full
  private continuation state. Append matching tool results without executing
  tools. Preserve complete Responses items, Messages content/signatures and
  Moonshot assistant/reasoning extension fields, including opaque state.
- [ ] Disable SDK generation retries and hidden output-budget doubling. Count
  every outbound attempt before send; expose cancellation, timeout, unknown stop,
  refusal, truncation, malformed output and missing/partial usage honestly.
  No final synthesis call, repair call or provider/model/route fallback is hidden.
- [ ] Export only normalized educational data. Signed/encrypted/raw reasoning and
  auth material never enter trace/profile/report/replay. If sensitive transport
  content cannot be continued safely, stop rather than editing signed content.
- [ ] Gate by provider + exact model + route + profile version, with source/check
  date and separate documented/runtime status. Stale/unverified combinations are
  unavailable for completion. Catalogue membership alone proves no tool-loop
  support; missing tools/prices/capability values remain unknown.
- [ ] Support text, local function tools, complete continuity and finite limits as
  required. Native schema/streaming/forced tool choice are optional, not universal
  filters. Disable tools by omitting definitions with fresh history. Validate
  entire prompted JSON locally; never strip wrappers or silently repair answers.
- [ ] Freeze accepted settings; unsupported/ignored sampling knobs are explicit.
  OpenRouter auto routers/cross-model fallback are outside comparisons; record
  upstream route limitations. Do not assume Chat routing flags work on Responses.
- [ ] Preserve nullable usage/cost and cache/reasoning semantics without double
  counting. Reported credits are not USD; estimates need dated price metadata.
  A cap cannot promise a hard billing ceiling. Deliberate retries start new runs.

## Validation and completion evidence

Maintain protocol-specific fixtures for text, multiple/no-text calls, complete
next-request continuation, safe errors, unknown stops, malformed JSON, timeout,
cancel and partial accounting. Explicitly inspect outgoing histories and SDK retry
configuration. Account-free metadata checks must not be labelled live checks.
LU-16 verifies both app and Python for at least one configuration per direct
provider and OpenAI/Claude coverage through OpenRouter, with declared budget.

Sources: docs/learning/provider-compatibility.md (whole matrix/verification plan);
shared/providers.ts, shared/models.ts, server/config.ts, server/catalogue.ts and
server/responses.ts. Their existing defaults are not the learning boundary.
