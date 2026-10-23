# Live runtime — OpenAI and OpenRouter

The Live runtime runs missions against a real provider. It runs either on your own
computer (`npm run dev`, set up below) or hosted on Vercel for an invited group
(see [Hosted runtime](#hosted-runtime) and [Deploying AgentVerse on
Vercel](deployment.md)). Both use the same orchestration, tools and HTTP routes.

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
one terminal and `npm run preview` in another. This is still the local runtime;
the hosted one is described below.

## Hosted runtime

When AgentVerse is hosted on Vercel, Live behaves as described in the rest of this
guide, with these differences:

- **Access code.** Live asks for the code you were given before anything else.
  Learn and Simulate never need one. A code allows one running mission at a time
  and a number of missions a day (20 by default, resetting at midnight UTC).
- **Your own key only.** The server has no provider key. Enter yours with **Use
  your key**. It is stored encrypted with your session, for up to a day after
  your last visit, and only decrypted for each model call.
- **Folders go to private storage.** A chosen folder is uploaded straight from
  the browser to the deployment's private Blob store, then checked with the same
  rules as locally. It is kept for your session and deleted when you remove or
  replace it, or when the session expires. Each mission works on its own copy,
  deleted when the mission ends.
- **Missions are durable.** Each mission runs as a Vercel Workflow, one step per
  model call or tool call. It keeps running if you close the tab, and a reloaded
  page finds it again. A finished mission can be reopened for a day. The live
  stream ends every four minutes and the browser reconnects at once, without a
  visible break.
- **Approvals wait for you** in the same way, and are declined after five minutes.
  An answer after that is refused, because the mission is no longer waiting.
- **Cancel** stops the mission. A model call that has already started still
  finishes and is billed.
- **Limits.** Each address may make 120 requests a minute.


## What executes

The orchestrator requests a structured plan selecting the smallest sufficient subset
of relevant specialists, with one assignment per selected specialist. Unselected
specialists stay idle. The backend validates that assignments are nonempty, unique,
and refer to actual team members, calls the selected specialists with their
own instructions, and requests a final synthesis. Selected specialists work in parallel; if one
fails, the others finish their current call before the mission stops. For example, a purely client-side
React versus Nuxt comparison should involve the frontend specialist without inventing
backend or QA work. Simulation and guided lessons retain their scripted teaching events.
Each successful stage records its provider response ID. The office is driven by these
observed events, including explicit errors and cancellation.

### Dependencies, messages and fix rounds

An assignment can list in `needs` the specialists whose result it must see first, such as
a frontend that needs the backend's API contract, or QA that tests the backend's change.
It may only name specialists listed before it, so a plan can't deadlock. A specialist with
needs starts once they return, and each result it receives is a `working` event from one
specialist to the other (the office draws it as a violet handoff). Its input carries them as
`messages`.

After the results return, the orchestrator reviews them with a `send_back` tool. If a
result shows a real problem, such as a failing test or a missed requirement, it can call
`send_back` with a note and fixes instead of answering. The note becomes a `plan` event
*Fix round N*, each fix a `delegate` event *Sent back to …*, and the fixes run like a plan.
In a fix round, `needs` naming someone listed earlier in the round waits for their new
result, while naming anyone else hands over their latest result. So a fix round is
typically *Backend (needs QA), then QA (needs Backend)*: Backend hears QA's findings, and
QA re-checks Backend's fix. A specialist sent back also sees its own earlier result. Each
review sees every result so far, the rounds left and, with a budget, the spend so far. After
`maxFixRounds` (2) rounds the review is offered no tool and must answer. The budget meter
still checks before every call, so a fix round never overspends.

Live execution generates text and code drafts. Without a workspace it has no filesystem,
shell, browser or repository tools, and tool names in an agent definition are illustrative.
A `working` event means a model request was initiated. Drafts and provider text are
displayed as plain text.

### Workspace tools (v0.8)

Choose **Choose folder** in the Live mission card and pick a project folder with the
browser's folder picker. No configuration file is involved. The browser reads the folder
and keeps only text files: it leaves out dependencies and build output (`node_modules`,
`dist`, `.git`, …), secrets (`.env*` except `.env.example`, `*.env`, keys, certificates,
`.npmrc`, credentials), binaries such as images and archives, files over 1 MB, and
anything past 2,000 files or 20 MB. Only the kept files are uploaded to the runtime,
which checks the same rules again (`shared/workspace.ts`) and keeps them in a temporary
folder for that browser session. To build something new, choose an empty folder or
**New project**: the workspace starts empty. **Change** replaces the folder; **Remove** deletes it.
It is also deleted when the session expires and when the runtime shuts down. The folder
cannot change while a mission runs.

Each mission that includes a specialist with a workspace tool works on its own fresh
copy, deleted when the mission ends, so approved writes never carry over to the next mission.

| Tool | Risk | What it does |
| --- | --- | --- |
| `list_files` | read | Lists files and folders, recursively, up to 400 entries. |
| `read_file` | read | Reads a text file, optionally a line range, up to 20,000 characters. |
| `search` | read | Case-insensitive text search, up to 100 matching lines. |
| `run_tests` | read | Runs the copy's test files in a sandbox (below) and reports each test's pass or failure. |
| `write_file` | write | Creates or replaces one file **in the copy only**. Asks first, every time. |
| `create_files` | write | Creates up to 20 **new** files (100,000 characters) in one call, with one approval for the batch; each file can be opened in the approval card. Refuses paths that already exist. Granted with `write_file`. |

Only the names above run; others stay illustrative. Paths must stay
inside the copy, and filesystem errors never reveal its location. Each specialist may spend
up to eight model calls on tools, or 30 when it can write files, then must answer. Missions
that can write files get a 30-minute deadline instead of ten, because approvals wait on you. Every call becomes a `tool` event
addressed to the specialist, and its robot walks to the server racks. A write call is
checked first (an invalid path or an existing file for `create_files` fails without asking),
then emits an `approval` event carrying the exact files; the mission waits until you choose **Approve** or
**Decline** in the mission card (declined after five minutes without an answer, and
cancelled with the mission). Approved files are listed under **Approved changes** in the
Results tab, each with a **Download** button, plus **Download all (.zip)**, which keeps the
folder paths so the result can be unpacked as a project. There is no shell or network tool, and your
own folder is never changed. Files the agents read go to the provider as part of the
conversation, so only choose code you are willing to send.

### The test sandbox

`run_tests` (`server/sandbox.ts`) runs test files without a shell or child process. It
finds `*.test.ts`, `*.spec.ts`, `*.test.js` and `*.spec.js` under the given path (up to 20)
and runs each in its own QuickJS engine compiled to WebAssembly, inside the server
process. The guest has the JavaScript language and nothing else: no filesystem, network,
timers, `process` or packages. Its only way out is `import`, which the runtime resolves to
files inside the mission's copy, strips TypeScript types from (Node's
`stripTypeScriptTypes`) and hands over as source. Importing a package or a file outside the
copy fails that test file. Each file gets 2 seconds, 64 MB of memory and a 1 MB stack; an
endless loop stops the file, and running out of memory fails the test that did it.

Tests use `test`, `it`, `describe` and `expect` (`toBe`, `toEqual`, `toContain`, `toThrow`,
`.not` and a few more) as globals, or import them from `vitest`, `@jest/globals` or
`node:test`; `node:assert` provides the common assertions. JSX is not supported, so test
logic in `.ts` files. Output lists each file and test with ✓ or ✗, the expected and
received values, and a total. It has no timings, so the same code always prints the same
text. Because the guest can't touch anything, `run_tests` needs no approval.

### Your own key (v0.8)

Choose **Use your key** in the Live banner to enter an OpenAI or OpenRouter key. Locally, it is sent
once to the local runtime and kept in that session's memory until the session expires (24
hours) or the runtime restarts. It is never returned to the browser, stored in browser
storage, logged or written to traces: each mission redacts it from event text. Missions in
that session use the key and its provider's model list; agents on **Default** use the `.env`
model when it is for the same provider, otherwise `openai/gpt-6-luna`. **Remove key** goes
back to the `.env` configuration. Keys cannot be changed while a mission runs. On the hosted
runtime the key is kept encrypted in the session record instead (see [Hosted runtime](#hosted-runtime)).

### Cost and budget (v0.8)

Each model call's token usage is attached to the event that finishes it (plan, tool, result
or completion). Cost is the provider's reported figure when it gives one, otherwise an
estimate from catalogue prices. The Results tab shows the total and a per-agent breakdown;
the banner shows spend so far. The optional **Budget** (US$0.01–100, default $1.00) stops
new model calls once the estimate reaches it: calls already in flight finish and are kept,
then the mission ends with **Budget reached**. A budget is refused when a chosen model has
no known price.

A successful mission without tools makes `selected specialists + 2` API calls; each tool round adds one. Each call may use up to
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
- **Reconnect** resumes an interrupted stream after the last accepted sequence number. It does not start a new mission. A stream that sends nothing, not even the 15-second heartbeat, for 45 seconds is treated as interrupted.
- **Writing now** (Results tab) shows each specialist's text, and the orchestrator's final review, as the model streams it. Text appears a word at a time, after the same redaction as the trace. Drafts are not part of the trace: when a call finishes, its text arrives as the result event and the draft disappears. The plan is not streamed, because it is structured JSON.
- Run creation uses a client-generated ID. Repeating a start with that ID in the same session returns the existing run rather than creating more API calls. A lost start response leaves a recoverable run ID in the UI.
- After completion, replaying or rewinding a trace makes no API calls. **Run with OpenAI** or **Run with OpenRouter** starts a new paid mission.

The local runtime keeps the latest 20 traces in memory, scoped to their originating
session, and a restart discards them. A page reload finds the tab's mission again,
running or finished, with the team, orchestrator and budget it ran with; only its ID
is kept in the tab's session storage. Missions continue while no page is watching,
until they complete, are cancelled or reach their deadline. Restarting the local
runtime aborts them; hosted missions are unaffected by redeploys. Refreshing the
browser never starts an API request.

Session cookies are HttpOnly and SameSite=Strict. State-changing requests also need
the session's CSRF token. The backend validates Host, Origin and Fetch Metadata and
sets no cross-origin access policy. The configured key and common `sk-` / bearer-token
patterns are redacted from trace text. This is not general-purpose detection of all
sensitive data: avoid putting unrelated secrets in mission briefings.

## HTTP contract

| Route | Purpose |
| --- | --- |
| `GET /api/session` | Establish/reuse a cookie session; return the effective provider, readiness, default model, CSRF token, whether a session key is in use (`byok`), whether keys can be entered (`keyEntry`) and the workspace `{ name, files }` or null. Hosted, also `access` (`required` or `granted`) and `upload: 'blob'`. |
| `POST /api/access` | Hosted (or with `AGENTVERSE_REQUIRE_ACCESS=1`): enter `{ code }` for this session; require CSRF header. Until a usable code is entered, every route but `GET /api/session` answers 401. 429 after 10 wrong codes from one address in 15 minutes. |
| `PUT /api/workspace` | Use `{ name, files: [{ path, content }] }` as this session's workspace (an empty list starts a new project); require CSRF header. Paths are relative with forward slashes; invalid or repeated paths are refused; files the rules leave out are skipped. Returns the session description. `DELETE /api/workspace` removes it. 409 while a mission runs. Hosted, the body is `{ name, upload }` instead, naming a finished upload (below). |
| `POST /api/workspace/upload` | Hosted only: answers `@vercel/blob/client`'s request for a presigned URL, allowing one PUT of JSON (`{ files }`) to `uploads/<UUID>.json` within 10 minutes; require CSRF header. |
| `PUT /api/key` | Use `{ provider, apiKey }` for this session's missions; require CSRF header. Returns the session description, never the key. `DELETE /api/key` removes it. 409 while a mission runs. |
| `GET /api/models` | List the models a mission may use and the server's default model. For OpenRouter: the curated picks plus current OpenAI and Claude text models with Structured Outputs, refreshed hourly from OpenRouter's public list (falls back to the curated list offline). For OpenAI: the curated OpenAI models. |
| `POST /api/runs` | Start a validated mission using `{ task, agents, orchestrator? }`; require CSRF header. Each agent may set `model`; `orchestrator` is `{ name, model }`. Optional `budget` is US dollars (0.01–100). An empty or missing model uses the `.env` default; a model outside `GET /api/models` is rejected with 400. Optional `X-Run-ID` is a UUID v4 idempotency key. |
| `GET /api/runs/:id` | Retrieve a run snapshot, scoped to the current session. |
| `GET /api/runs/:id/events?after=N` | Stream events after sequence N as SSE; terminal runs close after replay. |
| `DELETE /api/runs/:id` | Cancel a run in the same session; require CSRF header. |
| `POST /api/runs/:id/approvals/:callId` | Answer a pending approval with `{ approved: boolean }`; require CSRF header. 404 once answered or timed out, or for another session. |

The hosted runtime answers 429 with `Retry-After: 60` once an address has made 120
requests in a minute. Its event streams end after 240 seconds with an `event: retry`
frame, and the client reconnects from its cursor.

Each SSE data frame is a `LiveEvent`: run ID, strictly increasing sequence number,
timestamp, elapsed seconds, event kind, title, detail, optional actor IDs, optional
provider response ID, optional `usage` (`inputTokens`, `outputTokens`, `cost`) and, for
approvals and their tool events, a shared `callId`; approvals also carry the `files` they would write. Unknown kinds, missing sequences and foreign run IDs are rejected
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
