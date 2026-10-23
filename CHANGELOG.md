# Changelog

All notable changes to AgentVerse Studio. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/) while the project is in `0.x` alpha.
Planned work and release checks live in [docs/tracker.md](docs/tracker.md).

## Unreleased — Hosted on Vercel

- **AgentVerse can be hosted.** The app and the Live runtime deploy together to Vercel for a small, invited group. Learn and Simulate work for anyone; Live needs an access code. See [Deploying AgentVerse on Vercel](docs/deployment.md).
- **Access codes.** Each person gets their own code, created, listed and revoked with `npm run access`. A code runs one mission at a time and has a daily allowance (20 by default). Live asks for it in both interfaces.
- **Bring your own key.** The hosted runtime has no provider key. Keys entered in the app are encrypted with the session and decrypted only for each model call.
- **Durable missions.** Hosted missions run as Vercel Workflows: they keep going when the tab closes, survive redeploys, stream drafts and events, and reconnect every four minutes without a visible break. Cancel stops them.
- **Workspaces, approvals and `run_tests` when hosted.** Chosen folders upload straight to a private Blob store, up to the usual 20 MB. Each mission works on its own copy, deleted when it ends. Approvals wait for you and are declined after five minutes, as locally.
- **Limits and cleanup.** 120 requests a minute per address, throttled wrong codes, and an hourly sweep of folders and mission files nothing uses any more.
- Local development is unchanged: `npm run dev` runs missions in memory and also reads `.env.local`.

## Unreleased — Learn from scratch

- **Part 1 · What an agent is.** Four new lessons for developers new to LLMs: *One model call*, *Give it tools*, *The agent loop* and *Guardrails and approval*. Each follows one specialist through its own scripted mission.
- **Real code in lessons.** *The idea* steps explain a concept with an excerpt of the app's own source, labelled with its file. A test fails if an excerpt stops matching the file it quotes.
- **Predict, then watch.** Some steps ask what will happen before showing it, then mark the right answer and explain it.
- Lessons are grouped into parts in the lesson list and the left menu; the three original lessons are now Part 2. Lesson cards show their own length.
- **Simulate matches Live.** Simulate now shows what Live would do with your team: the same steps, wording, tool calls and approvals, with real tool output from a sample project that ships with the app. Only the model's choices are scripted. Removing a tool, renaming an agent or changing a model shows up in the trace. A new test runs the real orchestrator and tools on every mission and fails if they differ.
- **One set of missions.** Simulate and Live share prepared missions (three team missions and four lesson missions). Live has a mission dropdown; picking one fills the briefing and offers its sample project with **Use it here**. Simulate shows how many model calls and approvals the mission would take in Live, and **Run this mission live**.
- **Every lesson can be simulated or run live.** Lessons play their mission's simulated trace. The completion screen offers **Simulate it with your team** and **Try it live** (with a $0.10 budget).
- Removed from Simulate until Live supports them: QA fix rounds, messages between specialists and `run_tests`. Live now supports all three (below), and they are back in Simulate.
- **Fix rounds in Live.** After reviewing the results, the orchestrator can send fixes back with a `send_back` tool instead of answering, for up to two rounds. Each round appears as *Fix round N* with *Sent back to …* cards on the mission board. The review sees the rounds left and the spend against the budget, and the budget meter still stops new calls.
- **Dependencies and messages.** An assignment can wait for others with `needs`, for example Frontend for Backend's API contract or QA for Backend's change. Each result handed over is a message between specialists, drawn as a violet handoff in the office. In a fix round, the fixer hears QA's findings and QA re-checks the fix.
- **`run_tests`.** QA (or any specialist given the tool) can run the project's tests. They run in a QuickJS WebAssembly sandbox inside the runtime, with no shell, child process, network, files or packages, and with time and memory limits. TypeScript works; JSX doesn't.
- **A fix round in Simulate.** *Add due-date filters* now has Backend write the API and its tests first, Frontend and QA build on it, QA's test run fail, Backend fix it and QA re-run the tests. The Simulate card counts fix rounds. The sync test covers dependencies, messages, fix rounds and recorded test output, checked against the real sandbox.

## [0.9.0] — Streamed responses (unreleased)

- **Watch agents write.** In Live, the Results tab's **Writing now** shows each specialist's answer, and the orchestrator's final review, word by word as the model writes it. When a call finishes, its text moves into the trace as before.
- **Reload without losing a mission.** Reloading the page finds the mission you were watching, running or finished, with the team that ran it.

## [0.8.0] — Tool calls and your own key (unreleased)

- **Workspace tools.** Choose a project folder in the Live mission card and specialists can `list_files`, `read_file` and `search` it. Dependencies, build output, secrets and binaries are left out in the browser before upload; the folder is kept for your session only, and each mission works on its own copy.
- **Build from an empty folder.** Pick an empty folder, or choose **New project**, and ask the team to build something. New files arrive in batches (`create_files`) that you approve in one step, opening each file to review it. Specialists that can write get up to 30 tool rounds and missions up to 30 minutes.
- **Download all as a zip.** Approved changes download together as a zip that keeps folder paths.
- **Approve every write.** `write_file` pauses the mission with an Approve / Decline card in the mission briefing. Approved writes change only the mission's copy, never your files, and appear under **Approved changes** in Results with a Download button.
- **Use your own key.** Enter an OpenAI or OpenRouter key from the Live banner. It stays in the local runtime's memory for that session only, is never stored in the browser and is redacted from traces.
- **Cost tracking.** Every model call's tokens and estimated cost are recorded. The Results tab shows the mission total and a per-agent breakdown, and the banner shows spend so far.
- **Mission budget.** Set a budget (default $1.00) beside the briefing. Once the estimate reaches it, no new model calls start and the mission ends with *Budget reached*.
- **Parallel specialists.** Live now runs the planned specialists at the same time, like Simulate.
- **Tool walks.** A specialist running a tool walks to the server racks, in Live and in Simulate. Tool calls and approvals appear on the trace and keep their card In progress on the mission board.
- **Your team is saved** in this browser (agents, orchestrator, models and budget, never the key), with **Export** and **Import** as JSON in the team list.
- The starter team now lists the real tool names (`list_files`, `read_file`, `search`, `write_file`).
- Search tool events name the query, such as *search “TODO” in server*.
- Fixed: the Results tab footer could overlap long mission output.
- **Safer writes.** Agents can no longer write into `.git`, `node_modules`, editor folders such as `.vscode`, or secret files such as `.env` and `.npmrc`. Approved files end up in your project, where those could run code or redirect installs.
- **Faster start.** The 3D office loads separately, so the interface appears after about 104 kB (gzipped) instead of 366 kB.
- Fixed: a dropped Live connection could sit on *Mission running* forever. After 45 seconds of silence it now shows *Disconnected* with Reconnect.
- Fixed: cancelling a mission said *This operation was aborted*; it now says completed results remain available.

## [0.7.0] — Models per agent (unreleased)

- Every specialist and the orchestrator can use its own model. The inspector's **Model** picker lists recommended OpenAI and Claude models with tier and price, then the rest of OpenRouter's OpenAI and Claude catalogue; **Default** keeps the `.env` model. See the [model guide](docs/model-guide.md) for the research behind the picks.
- Name the orchestrator. The name appears on its desk, in the inspector and in Live trace titles.
- The orchestrator's desk label now shows (it was never rendered before).

## [0.6.0] — The office comes alive — 2026-10-22

- Robots without a task stroll around their station and walk back when assigned.
- Specialists walk over to deliver results to the orchestrator and hand work to peers, routing around desks, then return to their own desk.
- A **mission board** beside the server racks breaks the mission into task cards. Planned tasks wait in To do from the moment the plan is made, then move to In Progress and Done as the trace plays; fix rounds join when they are sent.
- A coffee bar, a bookshelf and a lounge pod. Idle robots wander over to sip coffee, read, or sit with a laptop, and head straight back when given work.

## [0.5.0] — Learn · Simulate · Live — 2026-10-22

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

## [0.4.0] — Guided lessons — 2026-10-21

- Three guided, deterministic lessons teach handoffs, specialist work, and mission integration.
- Follow a dedicated guide: watch a prepared moment, read what happened, choose Next, then answer one conceptual question.
- Explore timeline cards freely; only the guide controls advance a lesson.
- A complete screen explains the takeaway and offers the next lesson or a return to your own office.
- Completed lessons save in this browser and can be replayed.
- Keyboard-accessible dialogs support Escape and focus restoration; a Lessons button keeps learning accessible on small screens.
- A full-height desktop guide sits beside the office and its timeline. On phones, a compact office stays visible above the lesson as you scroll.
- Switch the whole interface between light and dark themes. The saved browser choice is separate from Midnight/Daybreak office lighting.

## [0.3.0] — Live orchestration — 2026-10-21

- Switch between the local scripted simulation and live OpenAI or OpenRouter orchestration.
- A local Node backend requests a structured plan, delegates to relevant specialists, and integrates their returned drafts. Unselected specialists stay idle.
- Actual runtime events stream into the office and timeline. Inspect complete results in the output panel.
- Cancel a mission or reconnect to its trace. Pausing the live view only pauses following the trace.
- Server-side API credentials, session authentication, CSRF/origin checks and redacted trace output.

Setup and API details: [docs/live-runtime.md](docs/live-runtime.md).

## [0.2.0] — Robots and studio — 2026-10-21

- Articulated porcelain robots with breathing, blinking, assignment attention, typing and completion waves. An error pose is available to the scene for future runtime failures; the scripted timeline does not emit errors yet.
- A furnished studio with skyline windows, plants, server racks, wood desks and illuminated screens.
- Midnight and Daybreak lighting presets, selectable above the scene.
- State labels, selection rings and directional delegation/result packets.
- Camera reset and responsive framing; keyboard-accessible station labels.
- A motion toggle that honors the system's reduced motion preference. Work gestures and packets pause with replay; ambient idle animation continues while motion is enabled. Turning motion off shows static poses and renders on demand.

The implementation builds successfully. Browser access to the user-started development server works; completed checks and remaining release checks are recorded in [the tracker](docs/tracker.md).

## [0.1.0] — Interactive 3D simulation — 2026-10-21

- Selectable agents with editable configurations.
- Recruit specialists and generate a scripted mission.
- Play, pause, step, seek and reset the execution timeline.
- Inspect delegation, tool and result events.
