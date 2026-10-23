# AgentVerse Studio

A premium, **3D isometric, interactive teaching prototype** for learning how an orchestrator delegates work to AI subagents.

What changed in each version is in the [changelog](CHANGELOG.md). The roadmap, implementation checklist and outstanding release checks live in [docs/tracker.md](docs/tracker.md).
For end-user instructions, see the [AgentVerse user guide](docs/user-guide.md), or open **Guide** in the app.

## Start

Requires Node.js 22.18+ (Node.js 24 recommended) and npm with internet access for the first dependency installation.
The repository's `.nvmrc` selects Node.js 24 when using nvm.

```bash
npm ci
npm run dev
```

Open [http://127.0.0.1:5173](http://127.0.0.1:5173). This starts the UI and local backend; Simulation works without an API key.

To enable OpenAI live, copy `.env.example` to `.env`, set `OPENAI_API_KEY` and `OPENAI_MODEL` to a Responses/Structured Outputs compatible model available to your API account, and restart `npm run dev`. OpenAI remains the default provider.

For OpenRouter, set these values in `.env`:

```dotenv
AGENTVERSE_PROVIDER=openrouter
OPENROUTER_API_KEY=your-openrouter-key
OPENROUTER_MODEL=provider/model-id
```

Replace `provider/model-id` with an OpenRouter model ID that supports Responses and Structured Outputs, then restart `npm run dev`. The live mode and runtime status will show **OpenRouter**. Only the selected provider's credentials are used; they are never automatically substituted between services. Never use a `VITE_` variable for an API key. Live missions send your briefing and team instructions to the selected provider and incur API usage.

Production build:

```bash
npm run build
npm run dev:server
```

In a second terminal:

```bash
npm run preview
```

These commands preview the build locally.

## Hosted on Vercel

AgentVerse can also be hosted on Vercel for a small, invite-only group. Each person has an
access code and enters their own API key in the app. Missions run as Vercel Workflows,
sessions live in Upstash Redis, and uploaded folders in a private Blob store. See
[Deploying AgentVerse on Vercel](docs/deployment.md).

## Working interactions

- Rotate/zoom the isometric office and select a 3D agent to inspect its role.
- Edit agent roles, instructions, models and allowed tool lists in the right inspector; name the orchestrator and choose its model.
- Switch to the **Code** tab and apply validated JSON configuration edits.
- Recruit up to six specialists and see new workstations appear.
- Pick a prepared mission and simulate what Live would do with your team, then run the same mission live.
- Run a live mission and inspect observed specialist outputs and the integrated answer.
- Watch animated delegation and result messages between desks.
- Pause, step forward/backward, seek to a timeline event, reset and replay.
- Responsive navigation and inspector; accessibility labels and reduced-motion CSS.

## Current limits (intentional)

**Simulation mode** makes no AI requests: it replays a prepared mission's scripted model choices through the same steps as Live, with real tool output from a sample project (`server/simulate.test.ts` checks they match). **Live mode** uses Responses API calls through the local backend with OpenAI or OpenRouter. Choose a project folder in the app, or start from an empty one, and specialists can read it (`list_files`, `read_file`, `search`), change files (`write_file`) and create new ones in batches (`create_files`). You approve every write, then download the changes from Results, one by one or as a zip; your own files are never changed. You can enter your own OpenAI or OpenRouter key in the app (kept only in the local runtime's memory, or encrypted with your session when hosted), see tokens and estimated cost per agent, and cap a mission with a budget. See [the Live runtime guide](docs/live-runtime.md).

**Code view edits JSON definitions**, not executable SDK TypeScript. Shell and test-running tools, additional provider adapters, persistent live traces and accounts remain future work. Live traces retain a frozen team configuration; switch to Simulation to edit the team for the next run.

The local backend binds to loopback and supports one active mission with up to six specialists. It retains the latest 20 traces in memory until restart. The hosted runtime allows one running mission per access code and keeps finished missions for a day. Each mission uses up to team size + 2 API calls. Robots and studio furnishings are procedural Three.js geometry; no model or 3D label font downloads are needed. The surrounding UI uses Google Fonts with local fallbacks.

## Architecture

- `src/model.ts`: Typed domain models, the starter team, and projection of events into agent statuses and the mission board.
- `src/Office.tsx`: WebGL/R3F office scene, selectable stations, animated robots and active handoff paths.
- `src/Robot.tsx`: Articulated robot model, state poses, idle strolling, handoff walks and smooth animation transitions.
- `src/routes.ts`: Floor layout, amenity spots and walking routes that avoid desks and furniture.
- `shared/models.ts`, `server/catalogue.ts`, `src/ModelPicker.tsx`: Curated model list, the runtime's OpenRouter catalogue and the inspector's model picker.
- `src/Amenities.tsx`: Mission board (canvas-drawn), bookshelf, coffee bar and lounge pod.
- `src/OfficeEnvironment.tsx`: Procedural studio furnishings and lighting palette definitions.
- `src/useReducedMotion.ts`: Reactive system motion preference.
- `src/main.tsx`: UI shell, Learn/Simulate/Live mode state, banner, timeline controls, mission setup, editing and agent recruitment.
- `src/lessons.ts`: Lesson parts, content, scripted lesson traces, real code excerpts and validated walkthrough/prediction/question transitions.
- `src/LessonGuide.tsx`: Lesson introduction, observation, explanations, questions and completion.
- `src/scenarios.ts`: Prepared missions shared by Simulate and Live, and their compiler into the trace Live would produce.
- `src/sampleProjects.ts`, `src/simulatedTools.ts`: Sample projects for missions, and browser copies of the workspace tools that run on them.
- `src/LessonPicker.tsx`: Inline lesson list shown in Learn before a lesson starts.
- `src/useUiTheme.ts`: Browser-persisted light/dark interface preference.
- `src/style.css`: Responsive dark visual system.
- `shared/trace.ts`: Shared runtime event contract and input validation.
- `server/responses.ts`: OpenAI/OpenRouter Responses API adapter using native fetch.
- `server/config.ts`, `shared/providers.ts`: Explicit provider selection and provider metadata.
- `server/orchestrate.ts`: Planning, parallel specialist dispatch with dependencies, the tool loop and approvals, review with up to two fix rounds, and final integration.
- `server/sandbox.ts`: The `run_tests` sandbox (QuickJS in WebAssembly, no shell or child process).
- `src/zip.ts`: Store-only zip writer for downloading approved changes.
- `server/toolspecs.ts`: The workspace tools' names, descriptions, parameters and limits, with no Node imports so the hosted workflow can use them.
- `server/tools.ts`, `shared/workspace.ts`, `src/workspaceFolder.ts`: The chosen folder (read in the browser, stored per session, copied per mission) and the file-system implementation of the workspace tools.
- `server/meter.ts`: Token cost estimates and the mission budget.
- `server/runs.ts`: Bounded in-memory runs, cancellation, pending approvals and redacted events.
- `server/app.ts`: Session authentication, access codes, session keys and HTTP/SSE routes, shared by the local and hosted runtimes.
- `server/index.ts`, `server/setup.ts`: The local runtime, and the runtime setup both share.
- `server/vercel.ts`, `nitro.config.ts`, `vercel.json`: The hosted runtime as a Vercel function, built with Nitro.
- `workflows/mission.ts`, `server/missions.ts`: Hosted missions as Vercel Workflows (model calls, tool calls and approvals as steps and hooks), and their Redis records and event streams.
- `server/store.ts`, `server/access.ts`, `server/seal.ts`, `server/blobs.ts`, `scripts/access.mjs`: Redis (or memory) storage, access codes and their command, key encryption, and the Blob store for hosted workspaces.
- `server/limits.ts`: Mission deadlines and the approval timeout.
- `src/runtime.ts`, `src/useLiveRun.ts`, `src/LiveMission.tsx`, `src/liveUsage.ts`: Connection, trace consumption, Live status, recovery, approvals, the key dialog and cost summary.

### Local runtime

See [live-runtime.md](docs/live-runtime.md) for the execution boundary, setup, API contract, recovery behavior and manual verification steps. Raw provider payloads and credentials are not stored in browser traces.

## Verification note

The automated suite passes 140 tests. They cover the hosted runtime's routes, access codes, request limits and workspace storage, and include a Simulate–Live check that runs the real orchestrator and tools on every prepared mission, including the v0.8 tool loop, workspace sandbox, approvals, budget, parallel dispatch and session keys, including the Simulate missions, walking routes, the mission board, per-agent models and the model catalogue, plus backend/startup checks, selective specialist delegation, and lesson checks covering all seven lessons: real event targets, progression and prediction guards, question retries, revisiting steps, and code excerpts that must match the source files they quote. `npm run build` passes frontend/backend TypeScript checking and produces the production bundle. The current browser checks for the guided walkthrough, question feedback, theme persistence, configuration preservation, scroll behavior, keyboard controls and mobile access are recorded in [the browser report](docs/browser-testing-v04.md) and [the tracker](docs/tracker.md). An actual OpenRouter browser smoke test completed planning, three specialist responses and final review in 8.8 seconds; see [verification evidence](docs/evidence/openrouter-success.png). Vite reports a large bundle warning for the Three.js application. Remaining browser release checks are listed in the tracker.
