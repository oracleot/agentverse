# AgentVerse Studio — v0.5 Learn · Simulate · Live

A premium, **3D isometric, interactive teaching prototype** for learning how an orchestrator delegates work to AI subagents.

The roadmap, implementation checklist and outstanding release checks live in [docs/tracker.md](docs/tracker.md).
For end-user instructions, see the [AgentVerse user guide](docs/user-guide.md), or open **Guide** in the app.

## New in v0.6 (in progress)

- Robots without a task stroll around their station and walk back when assigned.
- Specialists walk over to deliver results to the orchestrator and hand work to peers, routing around desks, then return to their own desk.
- A **mission board** beside the server racks breaks the mission into task cards. Planned tasks wait in To do from the moment the plan is made, then move to In Progress and Done as the trace plays; fix rounds join when they are sent.
- A coffee bar, a bookshelf and a lounge pod. Idle robots wander over to sip coffee, read, or sit with a laptop, and head straight back when given work.

## New in v0.5

- One **Learn · Simulate · Live** switcher in the top bar replaces the scattered Lessons button, sidebar links and the Simulation/Live toggle inside the mission card.
- Each mode has its own colour (amber, teal, coral) on the top strip, banner, office frame and main buttons, in light and dark themes.
- A banner under the top bar states the mode and its cost. In Live it shows the provider, model and readiness before you run.
- Each mode shows only its own controls. Learn lists lessons inline and makes the guide the only way to advance; Simulate and Live put the briefing and Run button above the office so they are always visible.
- Live has Agent/Results tabs, Follow/Cancel controls on the trace, and a **New mission** action that unlocks the team after a run.
- Simulate offers five scripted missions in a dropdown (a full-stack build, a bug hunt, a front-end redesign, a dependency chain and a parallel investigation). They include specialist-to-specialist handoffs, QA fix rounds and realistic mission timings. Playback follows mission time, with 0.5×/1×/2× speed.
- Full-screen office with a timeline dock; a collapsible side menu that keeps an expand rail.
- Live responses get up to 16,000 output tokens by default (`AGENTVERSE_MAX_OUTPUT_TOKENS`), with one automatic retry at double the budget when a reasoning model runs out.
- New missions can be added in `src/scenarios.ts`; see [Adding a Simulate mission](docs/adding-missions.md).
- Handoff arrows travel more slowly, finish their journey and can overlap, in both Simulate and Live.
- Lessons resume where you left off after switching modes. "Prepare mission" is gone; Simulate shows a reminder when the team or briefing changed since the last run.

## New in v0.4

- Three guided, deterministic lessons teach handoffs, specialist work, and mission integration.
- Follow a dedicated guide: watch a prepared moment, read what happened, choose Next, then answer one conceptual question.
- Explore timeline cards freely; only the guide controls advance a lesson.
- A complete screen explains the takeaway and offers the next lesson or a return to your own office.
- Completed lessons save in this browser and can be replayed.
- Keyboard-accessible dialogs support Escape and focus restoration; a Lessons button keeps learning accessible on small screens.
- A full-height desktop guide sits beside the office and its timeline. On phones, a compact office stays visible above the lesson as you scroll.
- Switch the whole interface between light and dark themes. The saved browser choice is separate from Midnight/Daybreak office lighting.

## New in v0.3

- Switch between the local scripted simulation and live OpenAI or OpenRouter orchestration.
- A local Node backend requests a structured plan, delegates to relevant specialists, and integrates their returned drafts. Unselected specialists stay idle.
- Actual runtime events stream into the office and timeline. Inspect complete results in the output panel.
- Cancel a mission or reconnect to its trace. Pausing the live view only pauses following the trace.
- Server-side API credentials, session authentication, CSRF/origin checks and redacted trace output.

Setup and API details: [docs/live-runtime.md](docs/live-runtime.md).

## New in v0.2

- Articulated porcelain robots with breathing, blinking, assignment attention, typing and completion waves. An error pose is available to the scene for future runtime failures; the scripted timeline does not emit errors yet.
- A furnished studio with skyline windows, plants, server racks, wood desks and illuminated screens.
- Midnight and Daybreak lighting presets, selectable above the scene.
- State labels, selection rings and directional delegation/result packets.
- Camera reset and responsive framing; keyboard-accessible station labels.
- A motion toggle that honors the system's reduced motion preference. Work gestures and packets pause with replay; ambient idle animation continues while motion is enabled. Turning motion off shows static poses and renders on demand.

The implementation builds successfully. Browser access to the user-started development server works; completed checks and remaining release checks are recorded in [the tracker](docs/tracker.md).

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

These commands preview the build locally. Public deployment requires additional
backend work; see [GitHub and deployment preparation](docs/deployment.md).

## Working interactions

- Rotate/zoom the isometric office and select a 3D agent to inspect its role.
- Edit agent roles, instructions, and allowed tool lists in the right inspector.
- Switch to the **Code** tab and apply validated JSON configuration edits.
- Recruit up to six specialists and see new workstations appear.
- Edit the mission prompt and prepare/run a scripted teaching simulation.
- Run a live mission and inspect observed specialist outputs and the integrated answer.
- Watch animated delegation and result messages between desks.
- Pause, step forward/backward, seek to a timeline event, reset and replay.
- Responsive navigation and inspector; accessibility labels and reduced-motion CSS.

## Current limits (intentional)

**Simulation mode** creates deterministic teaching events and makes no AI requests. **Live mode** uses Responses API calls through the local backend with OpenAI or OpenRouter. It returns text and code drafts, with no repository inspection, file writes or tool execution. Configured tool names remain illustrative and are disabled in live mode.

**Code view edits JSON definitions**, not executable SDK TypeScript. Sandboxed tool execution, additional provider adapters, persistent live traces and accounts remain future work. Live traces retain a frozen team configuration; switch to Simulation to edit the team for the next run.

The backend binds to loopback and supports one active mission with up to six specialists. It retains the latest 20 traces in memory until restart. Each mission uses up to team size + 2 API calls. Robots and studio furnishings are procedural Three.js geometry; no model or 3D label font downloads are needed. The surrounding UI uses Google Fonts with local fallbacks.

## Architecture

- `src/model.ts`: Typed domain models, simulated trace generation, deterministic projection of events into agent statuses.
- `src/Office.tsx`: WebGL/R3F office scene, selectable stations, animated robots and active handoff paths.
- `src/Robot.tsx`: Articulated robot model, state poses, idle strolling, handoff walks and smooth animation transitions.
- `src/routes.ts`: Floor layout, amenity spots and walking routes that avoid desks and furniture.
- `src/Amenities.tsx`: Mission board (canvas-drawn), bookshelf, coffee bar and lounge pod.
- `src/OfficeEnvironment.tsx`: Procedural studio furnishings and lighting palette definitions.
- `src/useReducedMotion.ts`: Reactive system motion preference.
- `src/main.tsx`: UI shell, Learn/Simulate/Live mode state, banner, timeline controls, mission setup, editing and agent recruitment.
- `src/lessons.ts`: Lesson content and validated walkthrough/question transitions.
- `src/LessonGuide.tsx`: Lesson introduction, observation, explanations, questions and completion.
- `src/scenarios.ts`: The five Simulate missions and their compiler into timeline events.
- `src/LessonPicker.tsx`: Inline lesson list shown in Learn before a lesson starts.
- `src/useUiTheme.ts`: Browser-persisted light/dark interface preference.
- `src/style.css`: Responsive dark visual system.
- `shared/trace.ts`: Shared runtime event contract and input validation.
- `server/responses.ts`: OpenAI/OpenRouter Responses API adapter using native fetch.
- `server/config.ts`, `shared/providers.ts`: Explicit provider selection and provider metadata.
- `server/orchestrate.ts`: Planning, sequential specialist dispatch and final integration.
- `server/runs.ts`: Bounded in-memory runs, cancellation and redacted events.
- `server/app.ts`: Session authentication and HTTP/SSE routes.
- `src/runtime.ts`, `src/useLiveRun.ts`, `src/LiveMission.tsx`: Connection, trace consumption, Live status and recovery controls.

### Local runtime

See [live-runtime.md](docs/live-runtime.md) for the execution boundary, setup, API contract, recovery behavior and manual verification steps. Raw provider payloads and credentials are not stored in browser traces.

## Verification note

The automated suite passes 36 tests, including five for the Simulate missions,, including backend/startup checks, selective specialist delegation, and two lesson-flow checks covering all three lessons, real event targets, progression guards, question retries and revisiting steps. `npm run build` passes frontend/backend TypeScript checking and produces the production bundle. The current browser checks for the guided walkthrough, question feedback, theme persistence, configuration preservation, scroll behavior, keyboard controls and mobile access are recorded in [the browser report](docs/browser-testing-v04.md) and [the tracker](docs/tracker.md). An actual OpenRouter browser smoke test completed planning, three specialist responses and final review in 8.8 seconds; see [verification evidence](docs/evidence/openrouter-success.png). Vite reports a large bundle warning for the Three.js application. Remaining browser release checks are listed in the tracker.
