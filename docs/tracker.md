# AgentVerse roadmap and build tracker

## Roadmap

| Version | Focus | Status |
| --- | --- | --- |
| v0.1 | Interactive 3D simulation | Done |
| v0.2 | Polished robot animations and environments | Implemented; browser checks carried to v0.6 |
| v0.3 | Real agent orchestration integration | Implemented; Live cancel/reconnect browser check carried to v0.6 |
| v0.4 | Guided lessons and interactive challenges | Implemented; reduced-motion and live-playback checks carried to v0.6 |
| v0.5 | Learn · Simulate · Live modes | Done |
| v0.6 | The office comes alive, ready to share | Done; carried browser checks passed 2026-10-22, three small items open |
| v0.7 | Models per agent and a named orchestrator | Done |
| v0.8 | Tool calls and bring-your-own-key (BYOK) | Done, except a session key test with your own provider key |
| v0.9 | Streamed responses and resilient Live | In progress |
| Hosting | AgentVerse on Vercel for an invited group | Built; production checks and release pending ([plan](vercel-migration.md)) |

Open release checks from v0.2–v0.4 are collected under v0.6 below; the original
items stay unticked in their sections for history.

## v0.1 — Interactive 3D simulation

- [x] Selectable agents and editable configurations.
- [x] Recruit specialists and generate a scripted mission.
- [x] Play, pause, step, seek and reset the execution timeline.
- [x] Inspect delegation, tool and result events.

## v0.2 — Polished robot animations and environments

### Direction

A miniature midnight robotics studio: porcelain robots, articulated limbs,
illuminated workstations, warm architectural lighting and a city outside.
Animation should make execution state readable even without the inspector.
Keep the environment procedural and self-contained, with no model or font downloads.

### Implementation

- [x] Articulated robot with separate head, shoulders, hands and antenna.
- [x] Idle breathing, assignment attention, working gestures, completion wave and error pose.
- [x] Smooth transitions between poses; working and handoff motion respect replay pause.
- [x] Furnished studio with windows, skyline, plants, equipment and architectural lighting.
- [x] Workstation screen detail, selection ring and visible state labels.
- [x] Curved delegation/result paths with directional packet animation.
- [x] Functional camera reset and responsive framing.
- [x] Motion control that also honors the operating system's reduced motion preference.
- [x] Updated version badge and project documentation.
- [x] Midnight and Daybreak lighting presets.

Implementation complete; release remains in progress until the browser checks below pass.
The error pose is implemented for future runtime events; v0.1's script never emits an error.

### Release checks

- [x] TypeScript and production build pass.
- [ ] Browser: initial three specialists, all execution states and timeline seeking.
- [ ] Browser: recruit up to six specialists and inspect every station.
- [ ] Browser: orbit, zoom, reset camera and resize to narrow screens.
- [ ] Browser: pause replay and disable motion; check reduced motion behavior.

Browser checks are **blocked**, not passed: local server startup fails with `listen EPERM`
even with elevated execution, and browser security policy rejects `file:` previews.
Run `npm run dev` on a host that permits local ports to complete these checks.
Vite also reports the existing large Three.js bundle; no bundle size target is set for v0.2.

### Session log

- 2026-10-21: Roadmap recorded. v0.2 implementation started from the v0.1 procedural office.
- 2026-10-21: v0.2 implementation completed and production build passed. Browser release checks blocked by host restrictions; next session should start with visual QA.

## v0.3 — Real agent orchestration integration

### Decision

OpenAI API with a local Node backend, selected by the user on 2026-10-21.
OpenRouter support added at the user's request, selected with `AGENTVERSE_PROVIDER`.
The live runtime generates a delegation plan, calls selected relevant specialists in sequence,
and asks the orchestrator to integrate their results. It returns text and code drafts.
Filesystem access, shell execution and workspace tools are outside this version's boundary.

### Implementation

- [x] Decide the first supported provider/runtime and execution boundary.
- [x] Normalize observed request, plan, delegation, working, result and terminal events into typed traces.
- [x] Stream real execution state into the office and timeline through resumable SSE.
- [x] Session authentication, origin/Host validation and CSRF protection.
- [x] Cancellation, per-request and mission timeouts, explicit failure states and reconnection.
- [x] Redact the configured API key and common bearer/key patterns from trace text.
- [x] Clearly distinguish simulation from connected execution and disclose API usage before running.
- [x] Keep credentials on the server and freeze configuration for a live trace.
- [x] Make mission starts idempotent and recover a lost start response using its known run ID.
- [x] Bound active missions, retained traces and request sizes.
- [x] Provide local setup instructions and a single development command for UI and backend.
- [x] OpenRouter Responses endpoint with separate server credentials and provider-aware UI/errors.

### Release checks

- [x] 22 automated tests: orchestration, cancellation, failure/redaction, input validation, authentication, session isolation, idempotency, SSE replay/disconnect/decoding, provider selection, credential isolation, OpenRouter flow/readiness/errors, startup cleanup, proxy-origin regression and Responses adapter behavior.
- [x] Frontend/backend TypeScript checks and production build.
- [x] Live API smoke test with a configured key and Responses-compatible model (OpenRouter).
- [x] OpenRouter smoke test: `openai/gpt-6-luna`, actual planning, three specialist responses and final review; 14 events in 8.8 seconds.
- [ ] Browser: live/simulation selection, mission outputs, cancellation, paused view and reconnection.
- [ ] Browser: finish the outstanding v0.2 visual and motion checks.

Tests use an injected provider and in-process HTTP request/response fixtures. They make
no API calls and require no listening ports. They do not replace a live API or browser check.
Shell-based networking remains restricted, but browser access to the user-started server
now works. The OpenRouter smoke test above made real API requests through that server.
See [live-runtime.md](live-runtime.md) for configuration, verification and current limits.

### Session log

- 2026-10-21: Rechecked v0.2 preview startup; host restriction persists. User selected OpenAI for v0.3. Live runtime and UI implemented; 16 tests and production build pass. API smoke test and browser release checks remain pending.
- 2026-10-21: Added OpenRouter provider selection, isolated credentials, runtime labels and error messages. 20 tests pass; live provider smoke tests remain pending.
- 2026-10-21: Reproduced Offline state in the browser. Backend startup failed because a separate Python process owns port 8787. Moved this checkout's backend configuration to unused port 8788, preserved credentials, and removed the backend watcher that hid startup failure while Vite kept serving. Added a startup cleanup test; 21 tests and build pass. Awaiting a full development-command restart to verify the connection.
- 2026-10-21: After the user's restart, reproduced POST rejection from Vite's string proxy rewriting Host. Added a failing proxy regression test and replaced shorthand with explicit `changeOrigin: false` for dev and preview. All 22 tests and build pass. Browser verification completed a real OpenRouter mission in 8.8 seconds; [evidence](evidence/openrouter-success.png). Connection issue resolved.

### 2026-10-22 maintenance

- Fixed live planning to select the smallest relevant subset instead of requiring
  every specialist. Unselected specialists stay idle; duplicate, unknown, empty,
  and malformed assignments are rejected before dispatch.
- Added four regression tests covering frontend-only work, multiple selected
  specialists, full-team work, and invalid subset plans. All 28 tests and the
  production build pass. Tests use injected responses; live routing verification
  remains pending.
- Prepared the first GitHub push: expanded ignore rules, added `.nvmrc` for Node
  24, updated README setup/test information, and documented remaining Vercel work
  in [deployment preparation](deployment.md). Source/config/documentation scanning
  found no obvious credential matches; Git ignore rules were independently checked.
- Dependency vulnerability audit could not complete because npm registry DNS
  resolution failed, including on a retry with network access. Run `npm audit`
  from a working connection before deployment.
- This directory still has no Git metadata or configured GitHub remote.

## v0.4 — Guided lessons and interactive challenges

- [x] Define learning outcomes and lesson progression: handoffs, specialist work, and mission integration.
- [x] Build three guided lessons with prepared simulation traces and a dedicated Watch → Understand → Quick check guide.
- [x] Add conceptual multiple-choice checks with explanations, retries and a clear completion screen.
- [x] Save completed lesson IDs in browser storage and offer replay for completed lessons.
- [x] Keep the animated office visible during desktop replay; follow active events within the timeline strip without moving the document.
- [x] Give the desktop studio a viewport-aware layout with independent inspector/work-area scrolling and a narrow-screen page-flow layout.
- [x] Browser: replay preserves document scroll, active event follows horizontally, guided challenge completes, progress survives reload, and 390px layout remains in page flow.
- [ ] Browser: live-run playback alongside the fixed studio and timeline layout.
- [x] Browser: keyboard-only lesson and challenge flow, modal focus containment/Escape/restoration, and lesson access at 390px.
- [ ] Browser: system reduced-motion preference.

### Lesson UX rework and themes

- [x] Explain the lesson flow before the walkthrough starts.
- [x] Replace hidden card-selection progression with explicit Watch and Next actions.
- [x] Separate lesson examples from the user's editable team and briefing; restore the office on exit.
- [x] Keep the main guide action visible and use the full desktop height for instruction.
- [x] Keep a compact office visible above the guide on phones.
- [x] Give timeline exploration a separate purpose and a clear return-to-moment action.
- [x] Explain answers and show a takeaway, replay and next-lesson action on completion.
- [x] Add persistent light/dark interface themes independent of office lighting.
- [x] Add two automated lesson-flow checks; 24 tests and production build pass.
- [x] Browser: full walkthrough, wrong/correct answer, keyboard controls, free exploration, configuration on exit, theme persistence and responsive layouts.

### Follow-up usability fixes

- [x] Native modal dialogs contain keyboard focus, support Escape, restore the opener and transfer focus into the lesson guide when it starts.
- [x] Name sidebar icons independently of hidden text; expose a Lessons button when the sidebar is compact or hidden.

- [x] Make the desktop sidebar independently scroll when its contents exceed the available height.
- [x] Add an in-app usage guide and a full [user guide](user-guide.md) covering lessons, office controls, team editing, simulation and live execution.
- [x] Browser: at 1280 × 650, sidebar content exceeds its viewport and can be scrolled; the Guide panel exposes the full help content.

### v0.5 mode clarity (Learn · Simulate · Live)

- [x] Replace the separate lesson/simulation/live state with one persisted mode and a top-bar switcher.
- [x] Mode colour tokens for light and dark themes; banner with mode, cost and Live readiness.
- [x] Per-mode panels: inline lesson list, briefing above the office, Live Agent/Results tabs, trace Follow/Cancel, New mission.
- [x] Remove Prepare mission; stale-run reminder in Simulate; lesson resume after switching modes.
- [x] Browser: all three modes at desktop and 375px, light and dark, lesson resume, stale reminder, compact sidebar.
- [x] Five scripted Simulate missions with handoffs, fix rounds and realistic timings; time-paced playback with speed control; slower handoff arrows that complete and overlap.
- [x] Browser: task-manager mission end to end, including the fix round and handoff arrows; pacing measured at 1.6–2.7s per step.
- [x] Speed dropdown without label; hidden while a live mission streams, available to replay a finished trace.
- [x] Side menu: collapse leaves a 52px rail with an expand button (the old expand icon was hidden among the header actions).
- [x] Full-screen office (window-filling, plus native full screen where allowed) with a timeline dock; Esc exits.
- [x] Live output budget: default 16,000 tokens, `AGENTVERSE_MAX_OUTPUT_TOKENS`, one retry at double the budget; 3 tests.
- [x] Browser: live run on the old server reproduced the 4,096-token failure; error state, Results tab, Pause view/Cancel, New mission verified.
- [x] Browser: after restarting the backend, a live OpenRouter mission (openai/gpt-6-luna) completed in 1:27 with an ~11,900-character integrated answer; no token-limit error.
- [ ] Automated tests for mode switching (would need a component test setup).
- [x] Idle and cancelled robots stroll around their station with a walk cycle and return to the desk when assigned; motion off keeps them home.
- [x] Browser: idle robots stroll in Learn; in a Simulate run, assigned robots walk back and work at their desks while idle QA keeps strolling.

### Session log

- 2026-10-21: Reproduced the timeline cursor's `scrollIntoView()` moving the document to `scrollY=495.5`, taking the office out of view. Scoped event following to horizontal movement in the event strip and added a viewport-owned desktop studio layout with independently scrolling work area and inspector. Implemented three replayable deterministic lessons, event-based challenges and per-browser lesson progress. Browser verified simulation replay, challenge success, progress after reload, and 390px responsive layout. `npm run build` passes. Remaining browser checks are listed above. The checkout has no Git metadata.
- 2026-10-21: Follow-up fix makes the desktop sidebar independently scrollable. Added a detailed in-app Guide and `docs/user-guide.md`. Browser verified sidebar wheel scrolling and the guide content at 1280 × 650. Production build passes.

- 2026-10-21: Continued from the older v0.4 handoff and confirmed its implementation was already present. Reproduced lesson-dialog focus remaining behind the overlay and unnamed navigation at 1040px; mobile had no lesson entry point. Added shared native dialogs with keyboard wrapping, Escape and focus restoration, named sidebar actions and a compact/mobile Lessons button. Completed Specialists at work using Tab/Shift+Tab/Enter; checked incorrect/correct feedback, saved progress after reload, and mobile access at 390 × 844. A full replay kept document/work scroll at 0 and the office at the same vertical position while the strip advanced to scrollLeft=652. All 22 existing tests and the production build pass. [Browser report](browser-testing-v04.md) records remaining checks and observed development-console warnings.

- 2026-10-21: Reworked lessons after the user found the card-selection mechanics unclear. Added a dedicated introduction, three Watch/Understand moments with explicit Next controls, conceptual questions, retries and a completion takeaway. The prepared lesson team and mission are isolated from free exploration. Added a full-height desktop guide, sticky compact phone office, theme tokens and a saved light/dark toggle. Verified complete keyboard activation, non-advancing timeline exploration, custom team/briefing restoration, theme reload and independent lighting, motion-off copy, 1280 × 650 / 1280 × 800 and 390 × 844 layouts. The new reducer tests cover all three lessons. 24 tests and production build pass; earlier live and system reduced-motion checks remain open.

- 2026-10-22: The user found it hard to tell Learn, Simulation and Live apart. Confirmed in the browser that the Simulation/Live toggle sat below the office out of view, the top-bar mode badge was not clickable, Live looked the same as Simulation, and lessons had two competing primary buttons. Implemented v0.5: one Learn/Simulate/Live switcher, per-mode colours and banner, per-mode panels and controls, inline lessons, Live Results tab and New mission, stale-run reminder, lesson resume. Originals saved in `_backup-before-modes/`. Typecheck passes; 27 tests pass (the Vite proxy test needs the Mac dependencies and was run outside macOS). A real Live run was not started.
- 2026-10-22: Simulate replaced its single generic script with five missions chosen from a dropdown (`src/scenarios.ts`), each with dependencies, peer handoffs, QA fix loops where relevant, tool-call details and realistic mission seconds. Playback is now paced by mission time with a speed control. Handoff packets travel once over 2.6s with easing and linger, so fast live events no longer cut them short. Added `scripts/scenarios.test.mjs` (5 tests). Lessons keep their original script.
- 2026-10-22: Follow-ups: unlabeled speed dropdown, side-menu expand rail, full-screen office with a timeline dock, configurable Live output-token budget with an automatic retry, and docs/adding-missions.md. A live OpenRouter run on the not-yet-restarted backend failed at the old 4,096-token cap, confirming the issue.

## v0.6 — The office comes alive, ready to share

### Release hygiene

- [x] Remove `_backup-before-modes/` (moved out of the project before the first commit).
- [x] Bump `package.json` and the app badge to 0.6.0.
- [x] Version history moved from the README to [CHANGELOG.md](../CHANGELOG.md) (2026-10-22).
- [x] Roadmap table updated with v0.5 and v0.6.
- [x] Initial commit and push to a private GitHub repository (oracleot/agentverse).
- [x] Code-split Three.js to clear the large-bundle warning (2026-10-22): the 3D office loads lazily; first screen 104 kB gzipped instead of 366 kB.

### Features

- [x] Idle and cancelled robots stroll around their station and walk back when assigned.
- [x] Walk the handoff: specialists walk to the orchestrator or a peer's desk to deliver results, routed around desks (`src/routes.ts`, 4 tests).
- [x] Browser: Backend walks to Frontend for the API contract and to the orchestrator with its result, then returns to its desk.
- [x] Mission board: task cards per assignment move To do → In Progress → Done with the trace (`taskBoard`, 7 tests); drawn on a canvas texture, no font download. Planned tasks appear in To do at the plan event; fix rounds join when sent. Board moved beside the server racks and enlarged (4 × 2.35).
- [x] Coffee bar, bookshelf and lounge pod; idle robots visit one spot each (sip, read, laptop) and return to work when assigned. Reachability covered by a route test.
- [x] Browser: board fills during the task-manager mission; robots claimed separate coffee/book/pod spots and all three assigned robots were back at their desks within 10s of the mission starting.
- [ ] Board text is small at the default zoom; consider a larger board or an on-screen board panel.
- [x] Persist the team and mission in the browser; JSON export/import (done in v0.8).
- [x] Live: dispatch independent specialists in parallel (done in v0.8).
- [ ] A Simulate mission that uses the error pose and recovers.

### Carried release checks

All run 2026-10-22 against a scripted runtime (no provider calls) on separate ports.

- [x] Browser: initial three specialists, idle/assigned/working/complete states and timeline seeking backwards and forwards (v0.2). The error pose still has no Simulate mission (see Features).
- [x] Browser: recruit up to six specialists (Add is then disabled) and inspect every station (v0.2). Three recruits keep the same default name, "Researcher".
- [x] Browser: orbit, zoom, reset camera, and 390 × 844 with no horizontal scroll (v0.2). With six specialists, desk labels overlap at phone width.
- [x] Browser: pause holds the timeline; Motion off keeps robots at their desks while the trace plays; a reduced-motion system preference turns motion off and locks the toggle (v0.2/v0.4). The preference was simulated by stubbing `matchMedia`, as the browser pane cannot emulate it.
- [x] Browser: Live cancellation, paused view and reconnection (v0.3). Found and fixed: a stream cut behind the Vite proxy hung on "Mission running"; it now reports Disconnected after 45 s of silence and Reconnect resumes without duplicates. Cancelling showed "This operation was aborted"; it now shows the intended message.
- [x] Browser: live-run playback alongside the fixed studio and timeline layout (v0.4).
- [ ] Automated tests for mode switching (v0.5).

### Session log

- 2026-10-22: Added idle strolling with a walk cycle; browser-verified in Learn and Simulate, 36 tests pass. Release hygiene: backup folder removed, version 0.6.0, roadmap updated, Git initialised and pushed.
- 2026-10-22: Specialists now walk to the receiver's desk for results and peer handoffs, pause, and walk home. Routes go around desks using a small shortest-path planner over desk corners. 40 tests pass; browser-verified in the task-manager mission.
- 2026-10-22: User testing found handoff walks missing during Simulate/Live replay and cards skipping To do. Cause of the walks: a robot still returning from a peer handoff restarted from its own door, arriving ~6s late, and 1.5 u/s walks lagged playback. Visits now route from the robot's current position at 2.6 u/s; measured arrival 2–2.5s after the event. Board cards now wait in To do from the plan; column renamed In Progress; board moved beside the servers and enlarged. 48 tests pass.
- 2026-10-22: Added the mission board, coffee bar, bookshelf and lounge pod with idle visits. 45 tests and build pass. The browser pane ran with animation frames paused while hidden, so visit behaviour was checked with a timer-driven frame loop and a temporary debug hook (removed).

## v0.7 — Models per agent and a named orchestrator

- [x] Research the best and most cost-effective OpenAI and Claude models per role; [model guide](model-guide.md) with sources.
- [x] Curated model list with tiers and prices (`shared/models.ts`); suggested model per starter role.
- [x] Optional `model` per specialist and `orchestrator: { name, model }` in the run input, validated in `parseRunInput`.
- [x] Each Responses call uses its role's model; OpenAI's own API receives the bare model name. Trace names the orchestrator and the model used.
- [x] `GET /api/models`: curated picks plus OpenRouter's live OpenAI/Claude catalogue (Structured Outputs, text only), cached hourly with offline fallback. Missions naming an unlisted model are rejected.
- [x] Inspector: orchestrator name field, model picker for every agent with tier, price, purpose and "Use suggested"; Code tab accepts `model` and edits the orchestrator.
- [x] Fixed: the first robot label never rendered (drei `Html` lost its root when its target changed); labels now portal into a stable layer.
- [x] 5 new runtime tests (53 total). Browser: picker, suggested model, rename updating the desk label, label clicks and full screen.
- [x] Live run with mixed models after restarting the backend (done in v0.8: GPT-6 Luna + Claude Haiku 5.5).
- [x] Persist the team, orchestrator and models in the browser (done in v0.8).

## v0.8 — Tool calls and BYOK

Decisions (user, 2026-10-22): build everything listed; users choose the workspace folder in the app (no `.env`), and tools read a per-mission copy; ask before every write; the budget is a USD estimate, and in-flight calls finish when it is reached.

- [x] Workspace chosen in the app: browser folder picker, filtered in the browser and again on the server, kept per session, deleted on Remove, expiry and shutdown.
- [x] Approved writes listed in Results with a Download button, and Download all (.zip) with folder paths.
- [x] Start from an empty folder (or New project); `create_files` batches new files under one approval; writers get 30 tool rounds and a 30-minute mission deadline.
- [x] Tool calls: specialists call `list_files`, `read_file`, `search` and `write_file` on a per-mission workspace copy through the Responses tool-calling loop (up to eight tool rounds each); tool events appear in the trace.
- [x] Bring your own key: enter an OpenRouter or OpenAI key in the app; kept server-side in session memory, redacted from traces, never stored in the browser.
- [x] Cost and token tracking: `usage` from each Responses call, priced from the catalogue (or the provider's own cost); total and per agent in Results, spend so far in the banner.
- [x] Mission budget cap: no new calls once the estimate reaches the budget; in-flight calls finish; ends with *Budget reached*.
- [x] Tool approval: every `write_file` waits for Approve / Decline (declined after five minutes); read-only tools run without asking.
- [x] Tool calls in the office: robots walk to the server racks for each tool call; tool and approval events keep the board card In progress.
- [x] Parallel specialist dispatch for independent assignments.
- [x] Persist the team, orchestrator, models and budget in the browser, with JSON export/import.

### Release checks

- [x] Tests (79) and production build pass.
- [x] Browser, scripted runtime (no provider calls): enter a key, run a mission with parallel specialists, tool events, an approval card, approve a write, see cost and budget, mission completes; the key is absent from browser storage; tool walk to the racks in Simulate; team saved in the browser.
- [x] Real OpenRouter mission in the browser (no workspace): parallel specialists, unselected QA stays idle, per-agent cost ($0.0014), board Done.
- [x] Real OpenRouter mission in the browser with a folder chosen in the app: upload left out `.env`, `node_modules` and a PNG; the model read a file, asked to write it, was approved, and the download had the new content; Remove cleared the folder.
- [x] Real build from an empty folder in the browser: GPT-6 Luna created a React + Vite task manager as one 4-file batch, one approval, $0.0046; the zip passed `unzip -t`, installed, built, and the app added, completed and filtered tasks.
- [x] Real OpenRouter tool mission over HTTP (workspace = this repo, via the earlier `.env` setting, GPT-6 Luna + Claude Haiku 5.5): reads, searches, a declined write followed by an approved retry, parallel QA; repo unchanged and copy deleted ($0.0034).
- [x] Real budget stop: $0.01 cap with GPT-6 Astra; next call blocked, in-flight QA result kept, *Budget reached* at $0.019.
- [x] Import a team file (invalid file rejected), saved across reload.
- [ ] Session key with a real provider key (UI flow verified with a scripted runtime; the user should enter their own key).
- [x] Security review of BYOK and the workspace tools (2026-10-22, local use). Sound: loopback binding with Host/Origin/Sec-Fetch-Site checks, HttpOnly SameSite=Strict session cookie plus CSRF token, keys only in server memory and never returned, key redaction (session key, `sk-…`, `Bearer`) in every trace field, owner checks on runs and approvals, path containment and no symlinks in workspace copies, fixed provider endpoints with `redirect: 'error'`, size limits on every body. Fixed: agents could ask to write `.git/hooks/*`, `.vscode/tasks.json`, `node_modules/…` or `.npmrc`/`.env`. An approved file is unzipped into the user's project, so a prompt-injected workspace file could plant a hook or redirect installs. Writes now refuse the folders and secret files that uploads leave out (case-insensitive). Before public deployment: per-user limits (sessions, workspace disk, missions), a real secret store for keys, and TLS.

Later (v0.9+, now tracked below): streamed responses in Live, specialist-to-specialist handoffs in Live plans, a fallback model when a call fails, a sandboxed `run_tests` tool (container), and public deployment (needs per-user limits first).

### Follow-ups

- [ ] Recruits get unique default names (Researcher 2, …).
- [x] Reload during a Live mission reattaches to it (done in v0.9).

### Session log

- 2026-10-22: Closed out v0.8: security review (write-path fix), Three.js code split, and every carried browser check from v0.2–v0.4. Fixed a silently hung live stream and the cancellation message. 83 tests and build pass.
- 2026-10-22: v0.7 started. Researched OpenAI and Claude models from OpenRouter's catalogue and third-party benchmarks; added per-agent models, a named orchestrator, the models endpoint and picker. Found and fixed the missing orchestrator label. 53 tests and build pass. User asked to plan BYOK alongside tool calls in v0.8.
- 2026-10-22: v0.8 built from the handoff. Added the tool loop with a temporary workspace copy and write approvals, session keys, usage and cost, the budget cap, parallel dispatch, tool walks to the racks, and saved/exported teams. Verified the full flow in the browser against a scripted runtime on separate ports (the user's dev server was left running). 70 tests and build pass. Real-provider mission not yet run.
- 2026-10-22: Real-provider testing after restart: browser mission, tool mission with decline/approve, budget stop and team import all pass. Search titles now show the query. 71 tests pass.
- 2026-10-22: User pointed out real users cannot edit `.env`. Replaced `AGENTVERSE_WORKSPACE` with a folder picker in the Live card (filtered in the browser, stored per session, copied per mission, deleted on remove/expiry/shutdown) and added downloads for approved writes. Verified in the browser with a real OpenRouter mission. 75 tests pass.
- 2026-10-22: Building from an empty folder: New project / empty-folder workspaces, `create_files` batch approvals, more rounds and a longer deadline for writers, zip download with folder paths. A real mission built a working React app from an empty folder. 79 tests pass.

## v0.9 — Streamed responses and resilient Live

Decision (user, 2026-10-22): start v0.9 with streaming in its own worktree and open a PR when done.

- [x] Responses calls stream (`stream: true`) for specialist work and the final review; the plan stays a single structured response. A JSON reply to a streamed request is still read.
- [x] Drafts travel beside the numbered trace as `event: draft` frames, batched every 100 ms, redacted, and sent only up to the last whitespace so a key arriving in pieces is never sent before redaction. A reconnecting page gets the drafts written so far.
- [x] **Writing now** in Results shows each agent's draft as it streams, pinned to the newest text unless the reader scrolls up.
- [x] A page reload reattaches to the tab's mission (ID in session storage) with its team snapshot from `GET /api/runs/:id`.
- [x] Tests: streamed parsing, retry restart, broken streams, draft batching, ordering, redaction and SSE draft frames (85 total).
- [x] Browser, streaming scripted runtime: three parallel drafts, the orchestrator's review, reload mid-mission and after completion.
- [x] Real OpenRouter smoke test of streaming (2026-10-22, GPT-6 Luna, $0.00017): a direct call streamed 27 deltas that matched the final text; a one-specialist mission streamed the specialist's and the review's drafts, each ended before its trace event, no draft left open, no key in drafts or trace.
- [ ] Real OpenAI smoke test of streaming (no OpenAI key configured here).
- [ ] Specialist-to-specialist handoffs in Live plans.
- [ ] Fallback model when a call fails (and a Simulate mission that shows the error pose and recovery).
- [ ] Sandboxed `run_tests` tool (container).
- [x] Public deployment (per-user limits, a secret store for keys, TLS): hosted on Vercel for an invited group with access codes, per-code limits, keys encrypted with `AGENTVERSE_SECRET` and HTTPS. See [the migration plan](vercel-migration.md).

### Session log

- 2026-10-22: Streaming and reload reattach built in worktree `worktree-v0.9-streaming`. Found while testing: sending drafts as they arrived could expose the start of a key before redaction recognised it; drafts now stop at the last whitespace. 85 tests and build pass.
- 2026-10-22: Real OpenRouter streaming smoke test passed (direct call and a full mission) for $0.00017.

## Learn curriculum — agentic development from scratch

The agreed [learning experience rework](learning-rework.md) (2026-10-24) supersedes
the original direction below. It adds tailored paths, external Python exercises,
required real-run evidence, security foundations and persistent learner profiles.
Existing checked items describe the current implementation, not completion of
the redesigned learning requirements.

Original goal: someone who can code but is new to LLMs can learn agentic development from the Learn mode alone. Lessons quote the app's real code (checked by `scripts/lessons.test.mjs`).

- [x] Step kinds: *the idea* (concept with a code excerpt), *watch*, *predict, then watch*.
- [x] Lesson parts in the picker and left menu; per-lesson scripted traces.
- [x] Part 1 · What an agent is: One model call, Give it tools, The agent loop, Guardrails and approval.
- [ ] Part 2 · Many agents together: planning with structured output, delegation and context, choosing who to involve, feedback loops, integration. Replace the three original lessons; build on the Simulate missions.
- [ ] Part 3 · Running it for real: tokens, cost and budgets; when things go wrong; capstone in Simulate, then Live.
- [ ] Glossary linked from lessons.
- [x] Each lesson plays a prepared mission, and its completion screen offers Simulate (your team) and Live (your key, $0.10 budget).
- [ ] Try someone new to agents on Part 1 and note where they get stuck.

### Log

- 2026-10-22: Reviewed Learn against the goal of teaching agentic development from scratch; the three lessons only taught trace labels. Agreed the audience (developers new to LLMs) and a three-part curriculum. Built Part 1 and the new step kinds. Browser verified all four Part 1 lessons end to end at 1280 × 800, predict gating and feedback, and 375px light theme without horizontal scroll. 83 tests and build pass.

## Simulate ↔ Live sync

Rule: Simulate shows what Live would do with the same team and mission. Only the model's choices are scripted.

- [x] Missions shared by Simulate and Live (`src/scenarios.ts`); Live mission dropdown fills the briefing.
- [x] Sample projects shipped with the app; Live can use the same files (**Use it here**).
- [x] Simulate compiles Live's steps and wording, uses the user's team (names, models, tools, recruits) and runs real tool logic on the sample project.
- [x] `server/simulate.test.ts` runs the real orchestrator and tools on every mission for four teams and requires identical events.
- [x] Simulate shows Live model calls and approvals per mission, and **Run this mission live**.
- [ ] Browser: **Use it here** uploading a sample project against a running runtime (blocked in this session: the runtime only accepts the UI on port 5173, which another session was using).
- [ ] Simulate an approval the user can decline interactively.

## Live fix rounds

Simulate used to show behaviour Live can't do. It was removed from Simulate to keep the two in step; add it to Live first, then back to the missions.

- [x] Review rounds: the review offers a `send_back` tool; up to `maxFixRounds` (2) rounds, then the review must answer. The review input carries `fixRoundsLeft` and, with a budget, the spend; the meter still checks before every call (`server/fixrounds.test.ts`).
- [x] Dependencies: `needs` on an assignment names specialists listed before it (or, in a fix round, anyone who has returned). It starts once they return and receives their results as `messages`.
- [x] Messages between specialists: `working` events with `from` and `to` set to specialists, drawn as violet handoffs.
- [x] Sandboxed `run_tests` (`server/sandbox.ts`): QuickJS compiled to WebAssembly, in-process, so no shell or child process. Imports resolve only to files in the mission's copy, with TypeScript types stripped; 2 s, 64 MB and a 1 MB stack per file; deterministic output. Tests in `server/sandbox.test.ts`.
- [x] Simulate: `needs`, `fixRounds`, `answerWithoutFixes` and recorded `run_tests` output in `src/scenarios.ts`; `resolveScript` is shared by `compileScenario` and the sync test's scripted model. *Add due-date filters* has a QA → fix → re-check round. `server/simulate.test.ts` covers it for every test team.
- [ ] Part 2 feedback-loop lesson built on the due-date mission's fix round.
- [ ] Browser: watch the due-date mission's fix round in Simulate (violet handoffs, the board's fix cards) and run it live against a real provider.
- [ ] Consider a per-test time limit; today an endless loop stops the whole test file.
- [ ] Merge with the v0.9 streaming branch (`worktree-v0.9-streaming`), which also changes `server/orchestrate.ts`.

### Log

- 2026-10-22: User asked for Simulate to sync with Live and for each lesson to be simulated or run live. Found Simulate showed fix rounds, peer messages, `run_tests` and fixed roles that Live doesn't have. Rebuilt Simulate on Live's steps with sample projects and shared missions; lessons now play missions. Fix rounds moved to a planned Live feature. 113 tests and build pass; browser checked Simulate, Learn → Simulate and Learn → Live (without a runtime).
- 2026-10-22: Built Live fix rounds: `send_back` review rounds (max 2, budget-aware), `needs` dependencies with specialist-to-specialist messages, and a QuickJS/WebAssembly `run_tests` sandbox with no process execution. Restored a fix round in the due-date mission, with recorded test output checked against the real sandbox. 125 tests and build pass. Not browser-checked yet; not run against a real provider.

## Hosting on Vercel

Decision (user, 2026-10): host the app and Live runtime on Vercel (Hobby) for a small, invite-only group, with an access code per person and each person's own provider key. Workspace tools stay available when hosted. The phases, how each was checked and their test checkpoints are in [the migration plan](vercel-migration.md); how to run it is in [Deploying AgentVerse on Vercel](deployment.md).

- [x] Phases 0–5: project setup, the frontend, shared state and the API function, access codes, missions as Vercel Workflows, workspaces and approvals.
- [x] Phase 6 code: per-address request limit, key audit of logs and workflow data, workflow data retention, documentation.
- [ ] Phase 6 production checks, then merge `new-ui` into `main` and create the real access codes.

### Log

- 2026-10-23: Phase 5 checked locally under `nitro dev` with the real Redis, Blob and Workflows: a presigned folder upload, a building mission with an approved, a declined and a timed-out write, `run_tests` before and after the fix, and cleanup of the run's files. 139 tests pass.
- 2026-10-23: Phase 6: a 120-requests-a-minute limit per address. Finished mission records kept for a day, matching Hobby's workflow data retention. Hosted documentation added. 140 tests pass.

## Learning experience rework — agreed 2026-10-24

Direction and acceptance criteria: [learning experience rework](learning-rework.md).
Resolved investigations: [decision map](learning-decision-map.md). Tickets #1–#6
are resolved as proposals, including a bounded browser exercise of #6’s three
disposable layouts. A [sequenced implementation backlog](learning/implementation-backlog.md)
is prepared locally with its observed corrections. LU-01 content is merged to main in
[PR #7](https://github.com/oracleot/agentverse/pull/7), with [static authoring validation](../shared/learning/unit1/README.md#authoring-validation)
and its stated limits. LU-02 is merged to main in
[PR #6](https://github.com/oracleot/agentverse/pull/6). On 2026-10-25 delivery was
phased by the [lean first release](learning/lean-first-release.md): phase 1 ships
the unit 1 lessons (LN-1 to LN-3) with learners marking lessons done themselves;
verified real-run completion and the remaining LU tickets follow in phases 2–4.
No backlog issue has been published yet.
Actual shell/provider/storage/lab and learner validation remain implementation work;
no S1 profile is verified.
Start with one complete unit, from a model call to a bounded file-reading agent,
and validate its full learning journey before rewriting the rest of the course.

- [x] Agree audience, outcomes, learning layout, Python project, completion evidence, providers, feedback, security scope and profile persistence.
- [x] Bootstrap the decision map and capture agreed domain vocabulary in root `CONTEXT.md` (2026-10-24).
- [x] Resolve ticket #1's [first-unit lesson blueprint](learning/first-unit-blueprint.md): three lessons, Python task-list investigation, outcome-to-evidence table, challenge coverage, local boundary checks alongside real runs, hints and retries (2026-10-24).
- [x] Resolve ticket #2's [provider compatibility research](learning/provider-compatibility.md): official five-provider capability matrix, app/Python adapter proposal, model/route gates and verification plan; runtime compatibility remains unverified (2026-10-24).
- [x] Resolve ticket #3's [profile/progress design](learning/profile-progress-design.md): stable learner identity, administrator recovery, durable storage proposal, retention/deletion, concurrent save conflicts, guest/legacy handling and 23 lifecycle scenarios; implementation/runtime validation remains outstanding (2026-10-24).
- [x] Resolve ticket #4's [proposed report/replay contract](learning/report-replay-contract.md) and [observed synthetic prototype results](learning/report-prototype-results.md): bounded validation, coherent evidence/answer bundles, partial challenge, owner-scoped duplicates, single-assistant projection and deletion/recomputation; production import/replay remains unimplemented (2026-10-24).
- [x] Resolve ticket #5's [supplied isolation lab proposal](learning/isolation-lab.md) and [proposed probe descriptor](learning/isolation-lab-profile.proposed.json): bounded offline Docker/CPython lab, candidate setups, explicit enforcement/credential limits, six measured probes, separate approval exercise and release validation gates (2026-10-24). No profile is verified or enabled; unverified lab evidence cannot satisfy S1.
- [x] Resolve ticket #6’s [editor-to-app journey](learning/editor-app-journey.md) and [browser observations](learning/editor-app-journey-results.md): three disposable layouts, 59 observation records/twelve screenshots, desktop/mobile/keyboard sample flows and six corrections; real services, actual shells/3D and learner validation remain unimplemented (2026-10-24).
- [x] Prepare the sequenced first-unit implementation backlog: one parent, seventeen implementation/validation issue bodies, dependency manifest and source/correction coverage (2026-10-24).
- [x] Implement LU-01 versioned content, public fixture and assessment questions (2026-10-24; merged to main in [PR #7](https://github.com/oracleot/agentverse/pull/7)); see [authoring validation and limits](../shared/learning/unit1/README.md#authoring-validation).
- [x] Implement LU-02 report contract, parser and canonical identity (PR #6).
- [x] Adopt the [lean first release](learning/lean-first-release.md): lessons first, verified completion in phase 2 (2026-10-25).
- [x] Phase 1, LN-1: render the unit 1 lessons in Learn in both shells (2026-10-25, branch `lean-ln1-unit1-lessons`). The three lessons replace Part 1's office lessons; facts come from `shared/learning/unit1/`, learner wording from `src/learn/unit1.ts`, checked against each other by `scripts/unit-lessons.test.mjs`. Browser-checked in both shells at 1440 px and 375 px, light and dark. The Build it in Python section gives beginners setup, a download of the task-list project and example code for the OpenAI Python SDK; `scripts/unit-practice.test.mjs` runs that code against the SDK over a fake network, so it is not yet proven against a real model. Not yet tried by learners (LN-3).
- [ ] Phase 1, LN-2: Python starter, exercises and local checks with one SDK.
- [ ] Phase 1, LN-3: browser pass and two or three learner walkthroughs.
- [ ] Check GitHub issues and labels, then publish each phase's tickets when it starts. On 2026-10-25 the repository had no issues and only `wontfix` of the five canonical labels.
- [ ] Phases 2–4: verified completion, progress across devices, then providers, lab and S1, against the brief's acceptance criteria.
- [ ] Validate the unit with beginner and experienced learners, including the editor-to-app journey.
- [ ] Extend the validated structure through the remaining core curriculum.

These investigations record design, research and disposable synthetic prototyping.
Local LU-01 implementation is recorded below; complete-unit delivery and runtime
validation remain pending.

Ticket #1 validation: blueprint/map/glossary consistency, prerequisite readiness,
local document links and whitespace checked. No application tests/build, Python
exercise, lab, browser flow or provider calls were run in this investigation.

Ticket #2 validation: inspected existing provider/catalogue/Responses and loop
boundaries; researched current official documentation for all five providers;
checked document links/anchors, whitespace, outcome coverage and map/tracker
readiness. No credentials were read, account-specific catalogue queried, paid
calls made, application tests/build run, or Python/lab/browser/report runtime
validated. The research resolves design boundaries, not release certification.

Ticket #3 validation: inspected invitations/session authorization, stores,
mission/workspace lifecycle, workflow key lookup, both learning shells and related
test sources; consulted official Upstash/Vercel persistence, conditional-update
and private-storage documentation. User resolved recovery, retention, evidence
deletion, concurrency and guest-transfer policies. Reviewed 23 expected lifecycle
scenarios; checked local links/anchors, document whitespace and map readiness.
No credentials or deployed settings were read, remote records changed, app
tests/build run, or storage/browser/Python/provider runtime validated. Scenarios
and save/deletion protocols are a design and future validation plan, not observed
behaviour.

Ticket #4 validation: inspected current trace/model/lesson/office and playback
boundaries; executed 70 synthetic logic scenarios (30 rejected operations) and
an interactive terminal sequence; saved four report examples, their teaching
manifest and the actual machine-readable observations. Independent Python/Node
canonical hashes matched for all four reports. Synthetic evidence awarded zero
completion credit. The temporary runner/npm command were removed after capture;
no product code was absorbed. Document links/anchors, whitespace and readiness
were checked. No imported code, target Python exercise, actual local boundary
check/lab, provider, deployed account, storage or browser was run. Runtime source
claims, private continuation, redaction security, real exports, question authoring,
single-assistant rendering and durable/concurrent operations remain release work.

Ticket #5 validation: inspected the blueprint/S1, report lab envelope and existing
QuickJS sandbox; consulted official Docker and Python documentation; checked the
proposal/profile consistency, document links/anchors, whitespace and map readiness.
Saved an [actual local environment inventory](learning/isolation-lab-environment-observed.json):
macOS arm64, Python descriptor API availability and a Docker CLI whose configured
daemon socket denied access on normal and elevated version checks. Zero isolation
probes ran. No image/container, download, provider call, direct credential/config inspection,
app tests/build or browser flow occurred. Filesystem/network/noexec/quota/approval
observations, supported runtime tuples, real reports and S1 assessment remain
implementation validation; the JSON descriptor is proposed, not an import report.

Ticket #6 validation: inspected both supported shells/shared state, authored
three disposable sample layouts, passed frontend TypeScript checking and bundled
a standalone review page. Agent-side localhost/file preview attempts failed; the
user then started the repaired ordinary HTTP preview. Browser exercise produced
[59 observation records](learning/journey-evidence/observed.json) and twelve
screenshots, including beginner/experienced entry, comparison, provider/import
fixtures, feedback/replay/hints/retry, unsupported lab, guest/conflict/device/
deletion sketches, workspace return, desktop/mobile and focused keyboard checks.
Console inspection returned no warnings/errors; network traffic was not instrumented.

Recommended A’s notebook with B’s compact mobile trail. Six observed prototype
corrections are documented as implementation criteria: save-status visibility,
immediate transfer prompt, conflict focus, separate comparison branches, gap
navigation preserving experience and missing-evidence feedback. #6 is resolved
as a flow proposal, not production validation. No actual storage/provider/Python/
lab, real shell/3D integration, report parser or learner study ran; no app build/
test suite, new policy/ticket or remote mutation was needed. Actual completion
remained zero. Disposable sources/bundle stay outside the repo; original app root
is restored. The isolated Vite launcher is temporarily retained while the user’s
review server runs and should be removed after preview use ends.

Backlog preparation: staged one parent and seventeen child issue bodies under
docs/learning/implementation-issues/ with exact titles, dependencies, acceptance
criteria, source paths and validation requirements. The index maps all seven
outcomes, five-provider app/Python checks, 23 profile scenarios, six UI corrections,
released lab/S1 and beginner/experienced learner gates. Local identifiers are not
GitHub issue numbers. Both ordinary and network-enabled gh issue/label reads
returned “error connecting to api.github.com”; duplicate inspection and remote
label verification remain pending. No authentication failure was established,
remote issue/label changed, product implementation started or preview launcher
removed. Publication must also make currently untracked supporting assets available.
Artifact checks passed: 35 planning/guidance Markdown files, 153 local links/anchors,
manifest/body title and dependency consistency, acyclic publication order, seven
outcomes/six corrections, whitespace/final newlines and git diff --check. No product
test/build, model/storage/lab run or commit was performed for backlog preparation.

LU-01 implementation (2026-10-24): added versioned content under
`shared/learning/unit1/`: pinned public fixture bytes/spans/hashes and reference
diagnosis, three lessons, seven questions with hints/feedback/reveal, fourteen
local-check requirements and forty-nine synthetic evidence examples, including
partial-read, missing-check and stop-reason edge cases. Added
`scripts/learning-content.test.mjs`; content checks passed 14/14 and full `npm test` 154/154 when first
written; after review hardening (2026-10-25) the content file has 16 tests and
full `npm test` passed 156/156 (point-in-time results), `npm run build` and `git diff --check` passed. See the
[content README](../shared/learning/unit1/README.md#authoring-validation) for
static validation scope and limits. No target Python execution/import/tests, provider calls or
lab probes occurred. Executable exercises, report/assessment runtime, app
integration, verified providers/storage/lab and learner validation remain later
tasks; S1 stays disabled and this does not complete the unit. The work is now
committed on `codex/lu01-versioned-learning-content` and merged as
[PR #7](https://github.com/oracleot/agentverse/pull/7). No issue publication
occurred.
