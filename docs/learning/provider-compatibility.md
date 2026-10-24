# First-unit provider compatibility

Status: ticket #2 research resolved, 2026-10-24. This is a sourced capability
assessment and adapter proposal, not implemented or live-verified support.
All five providers have a documented route to the required learning outcomes.
Release support must be earned for each provider/model/API configuration through
the checks below; an API-format label or catalogue entry alone is insufficient.

Inputs: [approved brief](../learning-rework.md),
[first-unit blueprint](first-unit-blueprint.md),
[decision map](../learning-decision-map.md), [glossary](../../CONTEXT.md).
Official documentation was read on 2026-10-24. No credentials were read, no
account-specific catalogue was queried and no model calls were made. Model names
below are documented candidates for verification, not promises of account access,
quality, price or availability at a future implementation date.

## Required boundary

The app and Python exercises assess the same C1–C3/P1–P3 outcomes. S1 additionally
needs the supplied lab from #5; choosing a provider does not establish isolation.
The blueprint remains authoritative for pass criteria and learner feedback.

| Need | Requirement for the first unit |
| --- | --- |
| Text and instructions | Send explicit instructions, task and supplied context; receive inspectable answer text. C1/P1 need independent no-context/excerpt requests, with no tools. |
| Local function tools | Advertise named tools with simple object schemas; identify each model-requested call and return its matching result. C2 compares no tools with restricted `read_file`; P2 needs an actual allowed read and a subsequent real request using its result. |
| Continuity | Preserve provider-valid assistant output and associated results across calls. P3 needs a multi-file investigation; the learner owns dispatch and the loop. |
| Bounded execution | Count every outbound model invocation, cap tool dispatches and output, support timeout/cancellation, distinguish completion from exhaustion and failures. C3 changes only the call cap. |
| Structured answer | Prompt for the blueprint's small diagnosis/reference/uncertainty object, then parse and validate locally. Invalid JSON is visible evidence of an unmet criterion, never silently repaired into a pass. |
| Usage and provenance | Capture available model, request/response IDs, usage, relevant inputs/outputs and stop reasons. Missing usage/cost stays unknown; a response ID does not authenticate an import. |
| Optional features | Native JSON/schema enforcement, forced tool choice, streaming, parallel tool execution, provider-managed conversations and built-in tools are not learning requirements. |

Disable tools by **omitting their definitions**, starting each comparison branch
with fresh history. This works without requiring a provider's `tool_choice: none`.
Use automatic tool selection when enabled. A model that chooses no tool may still
supply an interpretable C2 comparison, but cannot establish P2/P3's required read.
Never replace a missing model-originated call with a fabricated one.

## Sourced capability matrix

“Documented” means the linked official material describes the capability. Every
route below remains untested in this investigation. The proposed routes apply to
both the app's HTTP adapter and the Python client's single-call transport.

| Provider / proposed route | Tools and continuation | Structured results (optional) | Streaming and usage |
| --- | --- | --- | --- |
| **OpenAI — Responses** | Function schemas → `function_call` → `function_call_output` matched by `call_id`. Replay complete output, including reasoning and assistant phase, with manual history. [Function calling](https://developers.openai.com/api/docs/guides/function-calling), [conversation state](https://developers.openai.com/api/docs/guides/conversation-state). | Native JSON Schema through Responses `text.format`; handle refusal/incomplete output independently of parsing. [Structured outputs](https://developers.openai.com/api/docs/guides/structured-outputs). | Streaming supported by the candidate model; `usage.input_tokens` / `output_tokens` and reasoning detail appear in responses. [Model](https://developers.openai.com/api/docs/models/gpt-6.1-sol), [response example](https://developers.openai.com/api/docs/guides/structured-outputs). |
| **OpenRouter — Responses** | Documented function-call/result flow. Stateless: full history required; `store: true` and non-null `previous_response_id` rejected. Eligibility depends on the selected model/endpoint. [Tools](https://openrouter.ai/docs/api_reference/responses/tool-calling), [state boundary](https://openrouter.ai/docs/api_reference/responses/overview). | Schema support is endpoint-specific. The Chat route documents `response_format`; do not copy that field into Responses. Baseline uses local parsing. [Structured outputs](https://openrouter.ai/docs/guides/features/structured-outputs). | Responses documents streaming. Accounting reports token counts, reasoning/cache details where available and cost in credits; streamed usage arrives at the end. Preserve units rather than relabelling credits as USD. [Responses](https://openrouter.ai/docs/api_reference/responses/overview), [accounting](https://openrouter.ai/docs/cookbook/administration/usage-accounting). |
| **Anthropic — Messages** | Assistant `tool_use` has `id`, `name`, object `input`; user `tool_result` echoes `tool_use_id`. Results immediately follow the assistant turn and precede any user text. [Handle calls](https://platform.claude.com/docs/en/agents-and-tools/tool-use/handle-tool-calls). | JSON Schema via `output_config.format`; strict tools are a separate feature. [Structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs). | SDK streaming supported; Messages responses expose input/output usage and stop reason. [API overview](https://platform.claude.com/docs/en/api/overview), [Messages](https://platform.claude.com/docs/en/build-with-claude/working-with-messages). |
| **MiniMax — Messages compatibility endpoint** | Own documentation demonstrates tools, tool results and full `response.content` replay, including thinking blocks. This is MiniMax's documented recommended SDK route. [Tool guide](https://platform.minimax.io/docs/guides/text-m3-function-call), [invocation](https://platform.minimax.io/docs/guides/text-generation). | Native schema enforcement is **unverified on this chosen route**: the fetched reference describes output effort, not a JSON Schema guarantee. Use prompted JSON and local validation. [Create Message](https://platform.minimax.io/docs/api-reference/text-chat-anthropic). | Streaming/non-streaming documented; usage includes input/output and cache fields. Only automatic tool selection is documented on this route. [Create Message](https://platform.minimax.io/docs/api-reference/text-chat-anthropic). |
| **Moonshot (Kimi) — Chat Completions** | Function tools produce assistant `tool_calls`; append full assistant message, then `role: tool` results carrying `tool_call_id`. Preserve `reasoning_content` where returned. [Chat reference](https://platform.kimi.ai/docs/api/chat), [thinking guide](https://platform.kimi.ai/docs/guide/use-thinking-models). | `response_format: {type: json_object}` JSON mode documented; this is not proof of arbitrary JSON Schema enforcement. [JSON mode](https://platform.kimi.ai/docs/guide/use-json-mode-feature-of-kimi-api). | SSE supported; use `stream_options.include_usage` for final usage. Non-streaming reports `prompt_tokens`/`completion_tokens`, with cache/reasoning details. [Chat reference](https://platform.kimi.ai/docs/api/chat). |

### Continuation details that the adapter must preserve

- **OpenAI:** use manual history with `store: false`; preserve replayable output
  items intact instead of reconstructing only function calls. Stateless reasoning
  output includes encrypted continuation data in the current documentation.
  Provider-managed state exists but is unnecessary for this teaching route.
  [Conversation state](https://developers.openai.com/api/docs/guides/conversation-state),
  [reasoning continuity](https://developers.openai.com/api/docs/guides/reasoning).
- **OpenRouter:** keep complete replayable Responses output. Its reasoning guide
  shows encrypted reasoning items and `include: ["reasoning.encrypted_content"]`
  for manual continuation on supported OpenAI models. Do not assume direct
  OpenAI's current defaults apply to the gateway. If a Chat adapter is added
  later, preserve ordered `reasoning_details` unchanged as well.
  [Reasoning preservation](https://openrouter.ai/docs/guides/best-practices/reasoning-tokens).
- **Anthropic:** retain complete returned content, including signed thinking and
  `redacted_thinking`, unchanged for tool continuation. These are transport state,
  not tool output or learner reasoning evidence. Do not rebuild the assistant
  turn from visible text plus tool names.
  [Thinking](https://platform.claude.com/docs/en/build-with-claude/thinking).
- **MiniMax:** retain complete content even when no thinking block is present.
  Its OpenAI Chat alternative separately requires preserving full assistant
  messages, including thinking-bearing fields. Shared SDK shapes do not justify
  inheriting Anthropic's complete capability set.
  [Tool guide](https://platform.minimax.io/docs/guides/text-m3-function-call),
  [OpenAI SDK notes](https://platform.minimax.io/docs/api-reference/text-openai-api).
- **Moonshot:** `kimi-k3.1-pro` always uses thinking/preserved thinking; do not
  send a disable-thinking parameter. Echo the complete assistant message,
  retaining optional extension fields rather than serializing only the SDK's
  familiar fields. [Thinking guide](https://platform.kimi.ai/docs/guide/use-thinking-models).

The private continuation payload and the redacted educational trace must be
separate representations. Do not export signed/encrypted reasoning payloads or
raw reasoning text to establish completion. If secret detection finds a sensitive
value in immutable transport content, stop safely; editing a signed block and
continuing is not a valid redaction strategy. Prevent disclosure through the
readable-file allowlist before building provider input.

### Models and connection setup

Proposed initial verification candidates, deliberately small in number:

| Provider | Candidate / discovery | Python transport and credential setup |
| --- | --- | --- |
| OpenAI | `gpt-6.1-sol`, documented with tools on Responses; Chat Completions supports this model without tools. [Model page](https://developers.openai.com/api/docs/models/gpt-6.1-sol). | `openai.OpenAI`, `responses.create`, `OPENAI_API_KEY`; base `https://api.openai.com/v1`. |
| OpenRouter | `openai/gpt-6.1-sol` is listed; also verify one current Claude slug from the catalogue to preserve gateway vendor breadth. Require tools for lessons 2–3. [Listed candidate](https://openrouter.ai/openai/gpt-6.1-sol), [model metadata](https://openrouter.ai/docs/guides/overview/models). | OpenAI Python client with base `https://openrouter.ai/api/v1`, `responses.create`, explicit `OPENROUTER_API_KEY`. SDK compatibility must pass the route checks below. |
| Anthropic | `claude-haiku-5-5` as the initial economical teaching candidate; current models document tool use. Do not turn the gateway's dotted slug into a direct model ID mechanically. [Model IDs/capabilities](https://platform.claude.com/docs/en/models/overview). | `anthropic.Anthropic`, `messages.create`, `ANTHROPIC_API_KEY`; `https://api.anthropic.com/v1/messages`. SDK supplies protocol headers; support required workspace selection for keys that need it. [API setup](https://platform.claude.com/docs/en/api/overview). |
| MiniMax | `MiniMax-M3.1-Flash`; recheck its current model list and account eligibility. [Invocation](https://platform.minimax.io/docs/guides/text-generation), [list models](https://platform.minimax.io/docs/api-reference/models/anthropic/list-models). | Anthropic Python client, explicit `MINIMAX_API_KEY`, base `https://api.minimax.io/anthropic`, `messages.create`; HTTP destination `/anthropic/v1/messages`. Keep its headers/options in its own profile. |
| Moonshot | `kimi-k3.1-pro`. Older `kimi-k2.5`, `kimi-k2-thinking` and `moonshot-v1` names are listed as discontinued; K2 access also has upcoming restrictions. Do not start new teaching examples on those IDs. [Model lifecycle](https://platform.kimi.ai/docs/models). | OpenAI Python client with explicit `MOONSHOT_API_KEY`, base `https://api.moonshot.ai/v1`, `chat.completions.create`. [Python setup](https://platform.kimi.ai/docs/get-your-api-key). |

The app uses fixed provider-owned HTTPS destinations and server-side credentials.
Python uses the same destinations and provider-specific environment variables
outside the readable teaching project. Set SDK credentials explicitly so changing
provider cannot accidentally reuse another provider's default key/base URL.
Do not capture environment values, auth headers or keys in reports. Subscription
access and key eligibility must be checked in the provider's setup flow; this
research did not establish a learner's entitlement.

**Other formats exist.** MiniMax now documents `/v1/responses`, including ignored
stateful-continuation parameters and only automatic tool selection. Moonshot also
documents `/v1/responses`. These are alternatives outside the initial verification
profiles, not unsupported provider capabilities. The proposed Messages/Chat routes
use explicit provider-owned tool-loop examples and make format differences clear.
Changing only the endpoint in today's Responses client is insufficient.
[MiniMax Responses](https://platform.minimax.io/docs/api-reference/responses-create),
[Moonshot Responses](https://platform.kimi.ai/docs/api/responses).

## Adapter proposal

This is a reversible implementation proposal for the first unit, not an ADR,
report schema, provider SDK implementation or redesign of general Live missions.

### A small transport seam with visible learner mechanics

Use five provider profiles over three protocol families: Responses for OpenAI and
OpenRouter, Messages for Anthropic and MiniMax, Chat Completions for Moonshot.
Each profile owns authentication, exact model IDs, instruction placement, schema
translation, stop/error interpretation, usage mapping and continuation handling.
Share parsers only where contract fixtures demonstrate the same behaviour.

The transport performs **one outbound invocation**. Conceptually it accepts
instructions, history, allowed tool specs, output limit and cancellation; returns
answer text, ordered tool requests, provider stop detail, usage/provenance and
private continuation state. A separate append-result operation associates each
validated result with its original provider call ID. Provider IDs need not be
identical to stable local event IDs. No final TypeScript/Python type or report
field naming is selected here; #4 prototypes the evidence contract.

In Python, setup/continuation helpers can hide protocol serialization in lesson 2,
while the learner implements validation and dispatch. Lesson 3 exposes the loop:
check limit → single model call → inspect result → validate/dispatch allowed tools
→ append results → next iteration. Do not use SDK tool runners, agent frameworks,
provider-hosted execution or an adapter that executes tools automatically.
The app uses the same mechanics with supplied tools and local teaching files.

Accept multiple calls in a single response; validate and dispatch sequentially
within the declared tool limit. Parallel execution is unnecessary. Never execute
an unknown tool or treat a textual imitation of a function call as a real call.
At exhaustion, dispatch no additional tools and send no final synthesis request.
Record pending requests and the actual stop. A denial can be returned as a safe
associated tool error when limits still allow continuation; cap exhaustion itself
must not trigger an extra paid request to explain the stop.

### Capability gate before a paid activity

Maintain a capability record keyed by **provider + exact model ID + API route +
profile version**, with source/check dates and separate documentation and runtime
verification status. Include text/tools/continuation, output-token limits,
accepted reasoning/sampling settings, optional schema/streaming and usage units.
Missing capability metadata is unknown rather than false or supported.

1. Resolve the selected connection/model without generating text: use documented
   model-list endpoints where available and a dated reviewed profile otherwise.
   OpenRouter's public catalogue exposes `supported_parameters`; select text
   models with `tools` for lessons 2–3. Anthropic exposes model capabilities;
   MiniMax exposes a model list. Listing alone does not prove tool-loop correctness.
   [OpenRouter catalogue](https://openrouter.ai/docs/guides/overview/models),
   [Anthropic models](https://platform.claude.com/docs/en/models/overview),
   [MiniMax catalogue](https://platform.minimax.io/docs/api-reference/models/anthropic/list-models).
2. Compare the exercise's required features with the reviewed and tested profile.
   Gate on the exercise, not a universal `structured_outputs` requirement. Mark
   stale/unverified combinations unavailable for completion until verified; offer
   a supported selection, reading or simulation without silently substituting.
3. Freeze provider, model, fixture, prompt version and accepted settings for the
   run. Fix comparable settings across both comparison branches; omit unsupported
   knobs and record provider defaults honestly. MiniMax documents ignored sampling
   values; Claude's current models reject non-default sampling settings. Do not
   promise reproducible wording from temperature or seed settings.
   [MiniMax parameters](https://platform.minimax.io/docs/api-reference/text-chat-anthropic),
   [Claude sampling](https://platform.claude.com/docs/en/build-with-claude/thinking).
4. Show what will be sent and the configured finite limits before starting.
   Metadata checks cannot guarantee balance, rate availability or success.
   A failed paid call is reported as unavailable evidence, not failed learning.

OpenRouter remains one selected AgentVerse provider even though it routes to
upstream hosts. Keep its exact model fixed; do not use auto routers or cross-model
fallbacks in a controlled comparison. Record upstream route metadata when supplied
and mark uncontrolled route changes as a comparison limitation. OpenRouter's
`provider.require_parameters` and endpoint pinning are documented for **Chat**;
those flags must not be assumed to work on the chosen Responses route. Baseline
Responses support uses reviewed model/route profiles; optional routing controls
need their own contract verification before use. [Routing boundary](https://openrouter.ai/docs/guides/routing/provider-selection).

Switching direct providers starts a new run and fresh private history. Keep
previous evidence associated with its original configuration. Never fall back to
a different provider, model or API route inside a run.

### Results, stops, usage and retry policy

Use prompted JSON plus local validation as the common baseline. Optional native
schema enforcement can be added per tested profile, but keep it fixed across the
comparison pair. Do not insert a “format_answer” tool into P1, which has no tools.
Do not silently strip reasoning tags, extract a convenient JSON substring or pay
for a repair request. Record the original safe answer and validation result.
Citation/content correctness still uses the blueprint's checks and questions.

Normalize terminal outcomes while retaining the provider's original reason:
normal answer, tool continuation, output truncation, refusal, invalid response,
transport/provider error, local limit, timeout and cancellation. A successful HTTP
status or text alongside pending tool calls is not automatically completion.
Unknown provider stop values fail safely rather than becoming success.

Map OpenAI/Responses input/output usage and Chat prompt/completion usage into
nullable counters; retain cache and reasoning breakdowns without double counting.
Anthropic/MiniMax cache accounting must follow each provider's own definitions;
verify cached responses before calculating totals. Missing or partial usage after
a disconnect stays unknown/partial, never zero. Distinguish reported cost/credits
from dated estimates; exclude tax/subscription assumptions and label unknown cost.
A call cap or estimated budget cannot promise a hard provider-billing ceiling.

Disable SDK automatic generation retries for learning runs. The existing automatic
output-budget doubling must not be reused here. Count and record each outbound
attempt before sending; a timed-out request may still incur upstream usage.
A learner deliberately retries after seeing the failure; preserve prior adequate
checkpoint evidence and do not rerun models just to retry an understanding answer.
Numerical exercise limits and the report representation remain #4/runtime work.

## Existing code and implementation implications

Source inspection only, against the existing checkout at `efbba12`:

| Reuse point | Observed boundary / needed change |
| --- | --- |
| `shared/providers.ts`, `server/config.ts` | Only `openai`/`openrouter` are accepted. Add three explicit profiles and setup paths; no arbitrary user-entered destination URL. |
| `shared/models.ts` | Vendor union is OpenAI/Anthropic; provider ID conversion only strips `openai/`. Use explicit provider-qualified catalogue entries and direct IDs, not slash/dot replacement rules for all providers. |
| `server/catalogue.ts` | OpenRouter live filter allows only OpenAI/Anthropic text models with `structured_outputs`; curated entries survive missing live entries and missing prices become zero. Separate lesson eligibility, stale metadata and unknown prices. Preserve gateway vendor access; widen only as profiles are verified. |
| `server/responses.ts` | Fixed two-provider Responses endpoints, Responses-specific input/output, strict-schema option and stream parser. Returned `items` reconstruct only function calls, losing other continuation items. Missing usage becomes zero; one hidden retry doubles output tokens. These defaults cannot satisfy the learning boundary unchanged. |
| `server/orchestrate.ts` | Creates a structured delegation plan and specialist team; builds `function_call_output` directly and allows a final call after tool rounds by disabling tools. Reuse safe concepts, but first-unit runs need a single-assistant path with strict pre-call caps and no uncounted final request. |
| `server/runtime.test.ts`, `server/tools.test.ts`, `server/simulate.test.ts` | Existing scripted transport/tool tests are useful scaffolding, but do not prove the new providers, full history, Python export or learning checks. |

No application files, model defaults or prices were changed by this research.

## Verification plan and unsupported combinations

All items below are **planned**, not results from this session. Release at least
one verified configuration per direct provider, plus OpenAI and Claude model
coverage through OpenRouter. Pin the Python dependency versions used for the
results; record app revision, route/profile version and model verification date.

| Stage | Checks / required observations |
| --- | --- |
| Offline adapter fixtures, app and Python | Valid text, tool call with no text, multiple calls, matching results, safe tool errors, malformed JSON/arguments, unknown tool/block/stop, refusal and truncation. Inspect the next outgoing request for complete continuation state, including optional reasoning fields and signed/opaque blocks. No real-provider claims from fixtures. |
| Limits and fault injection | Script repeated requests and verify exact pre-call/pre-dispatch caps, no SDK retry, no budget doubling/final call, bounded output, timeout, cancellation, lost connection and unknown usage. Detect duplicate/missing call-result associations. No imported code execution. |
| Credential-free catalogue checks | Validate reviewed profiles and current model IDs against public docs/catalogues; stale/removed entries, missing tools, unsupported settings and missing prices cannot be silently accepted. Account-scoped metadata checks wait for credentials. |
| Real-provider transport checks, later with credentials and a declared small budget | For every selected configuration run a plain text call, a real allowed `read_file` request and a real continuation that uses its result, then a multi-step list/read investigation. Observe exact model/route, usage, stop interpretation and history acceptance. Exercise both the app transport and Python SDK; success in one does not validate the other. |
| Real learning checks | Run C1–C3 in the app and P1–P3 in Python using the blueprint's controlled pairs, source/citation checks, understanding answers and required local checks. A low cap may legitimately finish; forced-limit proof stays scripted. Missing live tool use or evidence leaves the coding row pending. |
| Report/replay checks in #4 | Synthetic examples cover all five provider metadata shapes, unknown usage/cost, private-state exclusion, source labels, local versus live checks, partial evidence and failures. Later validate a real exported report per provider; provider response IDs do not authenticate imports. |
| Optional-feature checks | Only enable native schema or streaming after separate profile tests, including refusal, output truncation, complete streamed tool arguments, terminal usage and broken streams. Execute no partial streamed tool arguments. Non-streaming completion remains supported. |

Explicit exclusions or failures to expose:

- GPT-6.1 Sol/GPT-6 Astra tool use through direct OpenAI Chat Completions is
  unsupported by the current official guide; select Responses.
  [OpenAI function calling](https://developers.openai.com/api/docs/guides/function-calling).
- OpenRouter non-tool models/unknown tool routes cannot satisfy P2/P3. Its
  Responses stateful continuation settings are rejected. Schema support is
  conditional, and Chat routing controls are unverified on Responses.
- MiniMax forced/none tool selection is outside the chosen Messages contract;
  omit tool definitions for disabled branches. Native schema enforcement remains
  unverified, and full Anthropic feature parity is not claimed.
- Discontinued Moonshot models are excluded. Stripping required reasoning state
  from Kimi, MiniMax, Anthropic or Responses histories is an invalid adapter.
- MiniMax/Moonshot alternative Responses routes are unverified configurations,
  not a reason to drop those providers or infer endpoint-wide parity.
- Authentication, quota, unavailable model, context overflow, invalid history,
  refusal or incomplete evidence never become a passing checkpoint. A provider
  switch is an explicit fresh run, not a hidden recovery action.

## Resolution and downstream boundary

The research question is resolved without changing the curriculum or reducing the
five-provider scope. The route/profile proposal, common capability boundary and
verification gates are concrete enough for #4 to prototype provider-neutral
reports. Runtime certification remains implementation validation, not a claim
that this session exercised any provider.

No new investigation dependency or material user choice was discovered. #3
(identity/persistence), #4 (report/replay prototype) and #5 (lab research) are ready;
#6 still waits on #3/#4/#5. Continue sequentially with #3. Report schemas, identity
policies, lab technology, numerical runtime limits and UI composition stay in
their existing tickets. Stop after updating the map/tracker and writing a handoff.
