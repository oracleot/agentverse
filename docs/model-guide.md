# Choosing models for your team

AgentVerse v0.7 lets each specialist and the orchestrator use its own model.
This guide records the research behind the recommended picks in
`shared/models.ts`. Prices are OpenRouter list prices in USD per million
tokens, checked on 2026-10-22 from OpenRouter's public model list. The runtime
refreshes prices hourly, so the picker may show newer numbers.

## Short version

| Role | Recommended | Why | Budget alternative |
| --- | --- | --- | --- |
| Orchestrator (plan + integrate) | **GPT-6.1 Sol** ($2 / $10) | Strong planning with Structured Outputs at a much lower cost per task than Claude at the same list price | Claude Haiku 5.5 |
| Frontend / Backend (code drafts) | **Claude Sonnet 5.5** ($2 / $10) | Leads its tier on coding and agentic benchmarks | Claude Haiku 5.5 |
| QA / review | **Claude Haiku 5.5** ($0.10 / $0.50) | Built for high-volume subagent work; strong agentic coding for its price | GPT-6 Luna |
| Research / summaries / writing | **GPT-6 Luna** ($0.10 / $0.50) | Fast and cheap for text-heavy work | Claude Haiku 5.5 |
| Hard, long missions | **Claude Opus 5.5** ($4 / $20) | Frontier-level coding at well under half the price of the top tier | Claude Sonnet 5.5 |

Leave a model on **Default** to use the model in the server's `.env`
(`OPENROUTER_MODEL` or `OPENAI_MODEL`). The inspector shows a **Use suggested**
link for the starter roles.

## The tiers

All current OpenAI and Claude models listed here support Structured Outputs
and tool calling on OpenRouter. The orchestrator needs Structured Outputs
for its plan, and v0.8 tool calls will need tool calling.

| Tier | OpenAI | Claude | Price (in / out) |
| --- | --- | --- | --- |
| Budget | GPT-6 Luna | Claude Haiku 5.5 | $0.10 / $0.50 |
| Balanced | GPT-6.1 Sol | Claude Sonnet 5.5 | $2 / $10 |
| Premium | — | Claude Opus 5.5 | $4 / $20 |
| Frontier | GPT-6 Astra | Claude Fable 5.1 | $10 / $50 |

"Pro" variants (for example GPT-6.1 Sol Pro) have the same list price but
reason far longer, so they cost much more per task. AgentVerse lists them
under "All OpenAI" but does not recommend them.

## What the evidence says

- **Balanced tier.** Third-party tests put Claude Sonnet 5.5 ahead of GPT-6.1
  Sol on Terminal-Bench 4.0 (64% vs 56%) and on coding indexes. Sol is
  reported ahead on some agentic suites and is far cheaper per task (about
  $0.72 vs $7.67 at maximum effort in one comparison), because it uses fewer
  tokens. Conclusion: Sonnet for code quality, Sol where cost per call matters
  most, such as the orchestrator, which runs twice per mission.
- **Premium vs frontier.** Claude Opus 5.5 is reported ahead of GPT-6 Astra
  and Claude Fable 5.1 on Terminal-Bench 4.0 (66.4% vs 57.9% and 55.8%) and on
  knowledge work, at less than half their per-token price. Astra leads on
  some science and maths suites. The frontier tier is rarely worth it for
  drafting work in AgentVerse.
- **Budget tier.** Claude Haiku 5.5 is positioned for subagents and
  high-volume work, and one source reports it level with Sonnet 5.5 on a
  LiveBench agentic coding subset. No coding benchmark was found for GPT-6
  Luna, so it is recommended only for text-heavy roles.

Benchmark figures come from vendor tables and secondary sites that sometimes
disagree. Treat them as directional and re-check before relying on them.

## Cost of a mission

A mission makes at least selected specialists + 2 calls: one plan and one review
by the orchestrator, plus one call per selected specialist and one per tool round.
Each fix round adds a call for every specialist sent back, their tool rounds and
another review. With the recommended
team (Sol orchestrator, two Sonnet specialists, one Haiku), the token
prices are the same as an all-balanced team except for QA, which costs about
5% as much. Reasoning models count thinking against
`AGENTVERSE_MAX_OUTPUT_TOKENS`, so the actual bill depends mostly on output
length.

## Sources

- [OpenRouter model list API](https://openrouter.ai/api/v1/models) — prices, context and supported parameters
- [DataCamp: GPT-6.1 Sol vs Claude Sonnet 5.5](https://www.datacamp.com/blog/gpt-6-1-sol-vs-claude-sonnet-5-5)
- [BenchLM: Claude Sonnet 5.5 vs GPT-6.1 Sol](https://benchlm.ai/compare/claude-sonnet-5-5-vs-gpt-6-1-sol)
- [AI Agent Store: Sonnet 5.5 vs GPT-6.1 Sol](https://aiagentstore.ai/ai-models/compare/claude-sonnet-5-5-vs-gpt-6-1-sol)
- [Morph: Best AI coding agents (October 2026)](https://www.morphllm.com/best-ai-coding-agents-2026)
- [Anthropic: Introducing Claude Opus 5.5](https://www.anthropic.com/claude-opus-5-5)
- [Vellum: Claude Opus 5.5 benchmarks explained](https://www.vellum.ai/blog/claude-opus-5-5-benchmarks-explained)
- [ChaseAI: Claude Opus 5.5 vs Fable and Astra](https://www.chaseai.io/blog/claude-opus-5-5-vs-fable-astra)
- [CodingFleet: Claude Opus 5.5 vs GPT-6 Astra](https://codingfleet.com/blog/claude-opus-5-5-vs-gpt-6-astra/)
- [DataCamp: GPT-6 Astra vs Claude Fable 5.1](https://www.datacamp.com/blog/gpt-6-astra-vs-claude-fable-5-1)
