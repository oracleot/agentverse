# AgentVerse user guide

AgentVerse is a visual teaching app for exploring how an orchestrator coordinates specialist agents.

## Three modes

Choose a mode with the **Learn · Simulate · Live** switcher at the top of the screen. Each mode has its own colour, which appears on the strip under the top bar, the banner, the office frame and the main buttons, so you can always tell where you are.

| Mode | Colour | What it is | Cost |
|---|---|---|---|
| **Learn** | Amber | Guided lessons with a prepared team and mission | Free, scripted |
| **Simulate** | Teal | Your own team in a scripted run | Free, scripted |
| **Live** | Coral | A real mission through your AI provider | Real API calls, billed to your account |

The banner under the top bar always says which mode you are in and what it costs. In Live it also shows the provider, the model and whether the runtime is ready. Your last mode is remembered in this browser; first-time visitors start in Learn.

Simulate and Live share one team. Lessons always use their own prepared team, so they never change yours. While a live mission runs, the other modes are disabled until it finishes or you cancel it.

## Start with a lesson

1. Choose **Learn**. The lessons are listed beside the office (below it on phones) and in the left menu.
2. Pick a lesson, then choose **Start walkthrough** in its guide.
3. Choose the **Watch / Show** button at the bottom of the guide. The office shows that moment, and the guide explains what happened.
4. Read the explanation and choose **Next moment**. Use **Back** to revisit a step or the replay arrow to watch it again.
5. After three moments, choose **Try the quick check** and answer one multiple-choice question. An incorrect answer explains the difference and lets you try again.
6. The completion screen gives you a takeaway. Choose **Next lesson**, **Try it with your own team in Simulate**, **Back to all lessons** or **Replay this lesson**.

**Timeline cards are for exploration.** Selecting a card, stepping or pressing Play updates the office; it does not advance the lesson. If you explore another event, the guide's replay arrow brings you back to the current lesson moment.

Lessons have a prepared team and mission, so you can focus on learning. The guide's close button returns you to the lesson list. If you switch to Simulate or Live part-way through, the lesson keeps its place and resumes on the same moment when you come back to Learn. Completion is stored in this browser; each replay starts its walkthrough again.

Use Tab and Shift+Tab to move between controls, Enter or Space to activate buttons, and Escape to close a dialog. The guide receives focus as you move through it. In Learn, the timeline's play button is deliberately secondary: the guide moves the lesson on. On phones, the office stays above the guide while you scroll; on desktop, the guide has its own content area and keeps its main action visible.

The lessons use deterministic simulation events. They make no API requests and do not execute tools.

## Choose an interface theme

Use the **Light / Dark** button in the header (a sun or moon icon on phones). The choice applies to the whole interface and saves in this browser when storage is available. On your first visit, the default uses your system's color preference.

**Lighting** controls the 3D office separately: Midnight and Daybreak change the scene, while Light and Dark change the surrounding interface.

## Explore the office

- Drag inside the operations floor to orbit the camera.
- Scroll over the floor to zoom.
- Select an agent on the floor or in the team list to inspect it.
- Use **Reset camera** to restore the initial view.
- Use **Lighting** to switch between Midnight and Daybreak.
- Use **Motion** to turn animation off. The app also honors your operating system's reduced-motion preference.

On desktop, the office and execution timeline stay in the viewport while the work area and inspector scroll independently. On a narrow screen, free exploration uses normal page scrolling; lessons keep a compact office visible above the guide. The left menu also scrolls independently when its contents are taller than the window.

## Configure your team

This happens in **Simulate** or **Live**.

1. Select a specialist from the office or team list.
2. In the inspector's **Visual** tab, edit its role, system instructions and allowed tools.
3. Or open **Code**, edit the JSON definition, and choose **Apply to office**.
4. Choose **Add agent** to recruit another specialist; the team supports up to six.
5. Your next run uses the changes. In Simulate, a *Team or briefing changed* reminder appears until you run again.

The orchestrator definition is read-only. Tool names in Simulation describe the scripted trace; no real tools run.

## Run a Simulation

1. Choose **Simulate**.
2. Pick a mission from the dropdown above the office. Each shows its briefing, which specialists it needs, its mission time and whether it includes a QA fix round.
3. Choose **Run simulation** and watch the office.

| Mission | What it teaches |
|---|---|
| Build a task manager with filters | Parallel work, an API contract handed from Backend to Frontend, and a QA fix round |
| Fix: users logged out early | QA reproduces first and hands a failing test to Backend; Frontend stays idle |
| Redesign the landing page hero | Front-end only; QA flags contrast and mobile issues; Backend stays idle |
| Add CSV export to reports | A dependency chain, and a timeout found on large reports |
| Investigate a slow dashboard | All three investigate in parallel, one test is retried, and the orchestrator ranks findings |

Each mission has realistic timings: the timeline shows mission time (for example `1:27`), and playback waits longer where the work takes longer. Use the speed dropdown (0.5×, 1×, 2×) on the timeline to slow it down or speed it up. To add your own mission, see [Adding a Simulate mission](adding-missions.md). You can also pause, step, select any event, and reset.

Specialists only join when the mission needs them. Specialists you recruit stay idle in these scripted missions, and the plan says so. Your edits to names and instructions show up in the trace. If you change the team after a run, a reminder asks you to run again.

Handoffs are drawn as arcs between desks: mint for assignments, amber for results returned to the orchestrator, and violet when one specialist hands something to another. Each packet travels the full arc, so several can be in flight at once.

This mode is local and makes no AI requests.

## Run a live mission

Live mode calls the provider configured for this app. The runtime first builds a plan selecting relevant specialists, then requests work from those specialists, and finally asks the orchestrator to review the results. Specialists not needed for the mission stay idle.

1. Choose **Live**.
2. Check the banner. It shows the provider, model and status (*Ready*, *Connecting*, *Setup required* or *Runtime offline*). If setup is required, the banner names the `.env` variables to set; see [live-runtime.md](live-runtime.md). If missions fail with a token-limit message, raise `AGENTVERSE_MAX_OUTPUT_TOKENS` in `.env` (default 16,000) and restart `npm run dev`.
3. Enter the task and choose **Run with** your provider. The cost reminder sits beside the button.
4. Watch the office and the **Live trace** as events arrive. The right panel switches to **Results**, which shows the full output of the selected event.
5. While the mission runs, the trace shows **Pause view / Follow live** and **Cancel mission**. Pausing only stops the view from following; it does not stop the provider request.
6. The speed dropdown is hidden while a mission streams in, because events arrive in real time. Once the mission ends you can replay the recorded trace at any speed.
7. After the run, the team is a snapshot of that mission. Choose **New mission** to clear the trace and edit the team again, or just run another briefing.

Live missions send the task and team instructions to the configured provider and may incur API usage. The current runtime returns text and code drafts. It cannot inspect this repository, read or write files, run commands, or execute configured tools.

## Full-screen office

Choose the full-screen button in the office's top-right corner (next to Reset camera). The office fills the screen, with a dock at the bottom showing the mode, the current event and its details, the timeline controls and a scrollable strip of every event. Press **Esc** or the button again to leave. In Live, the dock offers Pause view and Cancel mission while a mission runs.

## Side menu

**Collapse** at the bottom of the side menu shrinks it to a slim rail. Use the expand button at the top of the rail to bring it back. On medium-width windows the menu is always compact, and on phones it is hidden.

## Understand the timeline

The timeline records the sequence of a mission:

- **Request** — the mission briefing arrives.
- **Plan** — the orchestrator outlines specialist assignments.
- **Delegate** — work is assigned to a specialist.
- **Tool / Working** — a specialist is shown working. Simulation events are illustrative; live traces report observed provider activity.
- **Result** — a specialist returns its response.
- **Complete** — the orchestrator finishes the mission.
- **Error / Cancelled** — a live mission stopped with an error or was cancelled.

The active event follows horizontally within the timeline strip. The page itself does not jump during playback.

## Learn more

See [live-runtime.md](live-runtime.md) for provider configuration, API behavior, session protections and the live execution boundary. See [tracker.md](tracker.md) for the roadmap and remaining release checks.
