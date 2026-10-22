# Live runtime — OpenAI and OpenRouter

## Setup

1. Use Node.js 22.18 or later. Node.js 24 is recommended.
2. Install dependencies with `npm install`.
3. Copy `.env.example` to `.env` if you do not already have a configuration.
4. Choose a provider in `.env`. The default is `AGENTVERSE_PROVIDER=openai`, which uses `OPENAI_API_KEY` and `OPENAI_MODEL`. For OpenRouter use the configuration below. Choose a model available to your API account that supports Responses and Structured Outputs. There is deliberately no automatic model selection.
5. Run `npm run dev` and open http://127.0.0.1:5173.
6. Choose **OpenAI live** or **OpenRouter live** in the mission briefing. When the runtime shows your model, enter a mission and choose its **Run with…** button.

### OpenRouter configuration

```dotenv
AGENTVERSE_PROVIDER=openrouter
OPENROUTER_API_KEY=your-openrouter-key
OPENROUTER_MODEL=provider/model-id
```

`provider/model-id` is a placeholder for the model's full OpenRouter ID. Choose a model
and endpoint that support Structured Outputs; the delegation plan requires a JSON
schema. Compatibility depends on the selected model and its serving endpoint, as
documented in [OpenRouter's Structured Outputs guide](https://openrouter.ai/docs/guides/features/structured-outputs).

Requests use OpenRouter's [Responses endpoint](https://openrouter.ai/docs/api_reference/responses/overview)
at `https://openrouter.ai/api/v1/responses` with your OpenRouter key. They remain
stateless with `store: false`. No OpenAI key is needed when OpenRouter is selected.
An unsupported model or insufficient balance produces a provider-specific error;
the app does not silently switch providers or downgrade the plan to unstructured text.

Changing providers requires restarting `npm run dev`. Unknown provider settings are
rejected at startup. OpenAI keys are used only with OpenAI, and OpenRouter keys only
with OpenRouter. HTTP redirects are rejected by the adapter.

Both UI proxies preserve the browser's Host header so same-origin POST and DELETE
requests pass the backend's Origin validation. Keep `changeOrigin: false` in these
proxy options; Vite's string shorthand enables Host rewriting.

### Backend port already in use

If startup reports `listen EADDRINUSE` for the backend port, another process already
owns it. Set `AGENTVERSE_PORT` in `.env` to an unused port, such as `8788`, then stop
the current development command with Ctrl+C and run `npm run dev` again. The UI proxy
reads the same setting. Leave unrelated processes on the old port running.

The development command stops both processes if either fails. Backend source and
`.env` changes require restarting the command; Vite still updates frontend changes.

`.env` is ignored by Git. The API key is read only by the local backend, and is never
sent to the browser. Do not use a `VITE_` variable for credentials. Changes to `.env`
require restarting the development command.

Simulation remains available without an API key. To run only its frontend, use
`npm run dev:ui`. Live controls will report the backend as offline.

The backend binds to `127.0.0.1:8787`; set `AGENTVERSE_PORT` to change that port.
The UI uses port 5173 and proxies `/api` to the backend. Both `localhost` and
`127.0.0.1` are accepted locally. Custom UI origins and remote access are not supported.

For a production-build preview, run `npm run build`, start `npm run dev:server` in
one terminal and `npm run preview` in another. This remains a local development
runtime; no public deployment or multiuser account system is included.

## What executes

The orchestrator requests a structured plan selecting the smallest sufficient subset
of relevant specialists, with one assignment per selected specialist. Unselected
specialists stay idle. The backend validates that assignments are nonempty, unique,
and refer to actual team members, calls selected specialists one at a time with their
own instructions, and requests a final synthesis. For example, a purely client-side
React versus Nuxt comparison should involve the frontend specialist without inventing
backend or QA work. Simulation and guided lessons retain their scripted teaching events.
Each successful stage records its provider response ID. The office is driven by these
observed events, including explicit errors and cancellation.

Live execution generates text and code drafts. It has no filesystem, shell, browser
or repository tools. Tool names in an agent definition are not executable permissions
for this runtime. A `working` event means a model request was initiated, and does not
claim a workspace tool was used. Drafts and provider text are displayed as plain text.

A successful mission makes `selected specialists + 2` API calls. Each call may use up to
`AGENTVERSE_MAX_OUTPUT_TOKENS` output tokens (default 16,000; allowed 1,024–128,000). Reasoning
models count their thinking against this budget. If a response stops because it reached the
limit, the runtime retries that call once with double the budget (up to 128,000); if it still
runs out, the mission fails with a message naming the setting. Restart `npm run dev` after
changing `.env`. Other failed requests are not automatically retried. Each API call has a two-minute
timeout; the mission has a ten-minute deadline. One mission may run at a time.
Live usage is billed to the selected provider's API account.

The adapter uses [Responses](https://developers.openai.com/api/reference/resources/responses/methods/create)
and requests a strict JSON schema for the plan as described in the official
[Structured Outputs guide](https://developers.openai.com/api/docs/guides/structured-outputs).
Requests set `store: false`; the application itself keeps normalized, redacted events
in memory and does not save raw provider payloads.

## Trace controls and recovery

- **Following live** advances the selected event as new events arrive.
- **Pause live view**, selecting an event, or stepping the timeline stops following. Provider requests continue.
- **Cancel mission** aborts the active provider request and stops further dispatch. Completed specialist results remain in the trace.
- **Reconnect** resumes an interrupted stream after the last accepted sequence number. It does not start a new mission.
- Run creation uses a client-generated ID. Repeating a start with that ID in the same session returns the existing run rather than creating more API calls. A lost start response leaves a recoverable run ID in the UI.
- After completion, replaying or rewinding a trace makes no API calls. **Run with OpenAI** or **Run with OpenRouter** starts a new paid mission.

The latest 20 traces are retained in backend memory, scoped to their originating
session. A runtime restart discards them. A page reload loses its current view and
team snapshot; any active backend mission continues until it completes, is cancelled
through its session/API, or reaches its deadline. Restarting the runtime aborts it.
Refreshing the browser does not automatically start an API request.

Session cookies are HttpOnly and SameSite=Strict. State-changing requests also need
the session's CSRF token. The backend validates Host, Origin and Fetch Metadata and
sets no cross-origin access policy. The configured key and common `sk-` / bearer-token
patterns are redacted from trace text. This is not general-purpose detection of all
sensitive data: avoid putting unrelated secrets in mission briefings.

## HTTP contract

| Route | Purpose |
| --- | --- |
| `GET /api/session` | Establish/reuse a local cookie session; return selected provider, readiness, model and CSRF token. |
| `GET /api/models` | List the models a mission may use and the server's default model. For OpenRouter: the curated picks plus current OpenAI and Claude text models with Structured Outputs, refreshed hourly from OpenRouter's public list (falls back to the curated list offline). For OpenAI: the curated OpenAI models. |
| `POST /api/runs` | Start a validated mission using `{ task, agents, orchestrator? }`; require CSRF header. Each agent may set `model`; `orchestrator` is `{ name, model }`. An empty or missing model uses the `.env` default; a model outside `GET /api/models` is rejected with 400. Optional `X-Run-ID` is a UUID v4 idempotency key. |
| `GET /api/runs/:id` | Retrieve a run snapshot, scoped to the current session. |
| `GET /api/runs/:id/events?after=N` | Stream events after sequence N as SSE; terminal runs close after replay. |
| `DELETE /api/runs/:id` | Cancel a run in the same session; require CSRF header. |

Each SSE data frame is a `LiveEvent`: run ID, strictly increasing sequence number,
timestamp, elapsed seconds, event kind, title, detail, optional actor IDs and optional
provider response ID. Unknown kinds, missing sequences and foreign run IDs are rejected
by the client. Heartbeats keep an idle stream open. A slow subscriber is disconnected
and can resume using its cursor.

## Verification

`npm test` runs provider-injected orchestration, transport and development-startup checks
without opening ports or spending API credits. `npm run build` checks both frontend
and backend types.

On a host that permits local ports, complete these release checks:

1. Run a small live mission and confirm a real plan, specialist results and final answer appear. Verify provider response IDs in `GET /api/runs/:id`.
2. Select older timeline events while a mission is running. Confirm the view pauses and the mission continues. Resume following.
3. Cancel during a specialist response. Confirm a cancelled terminal event appears and no subsequent specialist or final response is requested.
4. Interrupt the connection and reconnect. Confirm the event sequence resumes without duplicates or a new mission.
5. Exercise invalid credentials or unavailable models and confirm an error appears, with no scripted fallback or key disclosure.
6. Return to Simulation and confirm its replay remains local. Complete the v0.2 desktop/mobile, six-specialist and motion checks.

On 2026-10-21 an actual browser run using OpenRouter and `openai/gpt-6-luna` completed
planning, all three specialist responses and final integration in 8.8 seconds, producing
14 observed events. See [the successful run](evidence/openrouter-success.png). The initial
connection failure was caused by another service occupying port 8787, followed by a
proxy Host/Origin mismatch on mutations. This checkout uses port 8788 and both proxies
preserve Host. Broader cancellation, interruption and responsive release checks remain
pending in the tracker. Automated fixtures alone do not replace those manual checks.
