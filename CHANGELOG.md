# Changelog

All notable changes to AgentVerse Studio. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/) while the project is in `0.x` alpha.
Planned work and release checks live in [docs/tracker.md](docs/tracker.md).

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
