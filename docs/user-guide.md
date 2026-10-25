# AgentVerse user guide

AgentVerse is a visual teaching app for exploring how an orchestrator coordinates specialist agents.

## Three modes

Choose a mode with the **Learn · Simulate · Live** switcher at the top of the screen. Each mode has its own colour, which appears on the strip under the top bar, the banner, the office frame and the main buttons, so you can always tell where you are.

| Mode | Colour | What it is | Cost |
|---|---|---|---|
| **Learn** | Amber | Guided lessons with a prepared team and mission | Free, scripted |
| **Simulate** | Teal | A preview of what Live would do with your team | Free, scripted |
| **Live** | Coral | A real mission through your AI provider | Real API calls, billed to your account |

The banner under the top bar always says which mode you are in and what it costs. In Live it also shows the provider, the model and whether the runtime is ready. Your last mode is remembered in this browser; first-time visitors start in Learn.

Simulate and Live share one team. Lessons always use their own prepared team, so they never change yours. While a live mission runs, the other modes are disabled until it finishes or you cancel it.

## Start with a lesson

Choose **Learn**. The lessons are listed in the left menu and beside the office (below it on phones). **Part 1 · What an agent is** goes from a single model call to a bounded file-reading agent; **Part 2 · Many agents together** covers delegation. Lessons make no API requests.

### Part 1: predict, compare, build

Part 1's three lessons investigate one small bug in a tiny Python project, read as text and never run. Each lesson takes over the main area; the office stays out of the way. Its sections are listed under the title:

1. **The idea** explains the concept, with exact excerpts from the project.
2. **Predict** asks what will happen. Write a sentence or two and choose **Save and see run 1**. The runs stay locked until you do, and your prediction is locked once saved so you can compare it honestly.
3. **Run 1** shows a prepared run step by step: each request, the model's reply, what your code ran and why the run stopped.
4. **Run 2** changes a single setting (the context, the tools or the call limit) and shows the run again.
5. **Compare** puts the two runs side by side with your prediction and a few things to look for. Open any step to read it.
6. **Check** asks one question. A wrong answer explains why; hints open one at a time, and the worked solution appears only when you ask for it. A right answer explains what happened and links to the steps it rests on.
7. **Build it in Python** walks you through the same idea in your own editor: what you'll build, setup (with a download of the task-list project), numbered steps with example code and a check after each, tests to try, and how you'll know you're done. The examples use the OpenAI Python SDK; another provider's SDK works with the same steps.

The runs are prepared examples, not live calls: no model was called. **Mark this lesson done** records that you finished; it isn't a completion check. Your section, prediction and answers are saved in this browser, and reloading returns you to the lesson you had open. If the browser blocks storage, the exercise section says so and offers **Try again**.

### Part 2: watch the office

1. Pick a lesson, then choose **Start walkthrough** in its guide.
2. Each step shows a moment in the office. Choose the **Watch / Show** button, then read what happened. Use **Back** to revisit a step or the replay arrow to watch a moment again.
3. After the last step, choose **Try the quick check** and answer one multiple-choice question. An incorrect answer explains the difference and lets you try again.
4. The completion screen gives you a takeaway and two ways to try the lesson's mission yourself: **Simulate it with your team** (free) or **Try it live** (uses your API key; sets a $0.10 budget and the mission's sample project). Then choose **Next lesson**, **Back to all lessons** or **Replay this lesson**.

**Timeline cards are for exploration.** Selecting a card, stepping or pressing Play updates the office; it does not advance the lesson. If you explore another event, the guide's replay arrow brings you back to the current lesson moment.

Part 2 lessons have a prepared team and mission, so you can focus on learning. The guide's close button returns you to the lesson list. If you switch to Simulate or Live part-way through, the lesson keeps its place and resumes on the same moment when you come back to Learn. Each replay starts its walkthrough again. Each lesson plays a prepared mission exactly as Simulate would with the starter team, so what you watch is what Live would do.

Use Tab and Shift+Tab to move between controls, Enter or Space to activate buttons, and Escape to close a dialog. Focus moves to each new section or step's heading. On phones, Part 2 keeps the office above the guide while you scroll; on desktop, the guide has its own content area and keeps its main action visible.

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

The orchestrator definition is read-only. Only the workspace tools (`list_files`, `read_file`, `search`, `run_tests`, `write_file`) do anything, in Simulate and Live; other names are illustrative. `run_tests` runs the project's test files in a sandbox with no network, files or packages, and reports which tests pass.

## Run a Simulation

Simulate is a free preview of what Live would do with your team.

1. Choose **Simulate**.
2. Pick a mission from the dropdown above the office. *Team missions* use several specialists; *Lesson missions* show one agent at a time, building up from a single model call. Under the dropdown you see which specialists it needs, its mission time, how many model calls it would make in Live, any approvals and its sample project.
3. Choose **Run simulation** and watch the office.

| Mission | What it shows |
|---|---|
| Add due-date filters to the task list | Backend writes the API and its tests first; Frontend builds on Backend's API contract while QA runs the tests. A test fails, so the orchestrator sends Backend back with QA's findings, and QA re-runs the tests: a fix round |
| Find why users are logged out early | Backend searches, finds and fixes the bug; QA plans the regression test; Frontend stays idle |
| Make the landing hero work on phones | Frontend fixes the CSS; QA reviews contrast; Backend stays idle |
| Lesson missions (4) | One agent: no tools, one tool, the agent loop, and an approval with a planted instruction |

**What matches Live.** The plan, assignments, tool calls, approvals and every event's wording are what Live produces, and tool output is real: the calls run on a small sample project that ships with the app. Only the model's choices (the plan, which tools to call, the answers) are scripted. Your team matters: names and models appear in the trace, specialists you recruit stay idle, and if you remove a tool a specialist needs (for example `read_file`), it answers without looking at the code, as it would in Live.

**What doesn't.** A real model may plan differently, choose other tool calls, or send different work back after reviewing it. In Simulate, `run_tests` shows output recorded from a real run of the same code, since the browser doesn't run tests itself.

**Run this mission live** under the dropdown opens the same mission in Live. The timeline shows mission time; use the speed dropdown (0.5×, 1×, 2×) to slow playback down or speed it up. To add your own mission, see [Adding a mission](adding-missions.md). If you change the team after a run, a reminder asks you to run again.

This mode is local and makes no AI requests.

## Run a live mission

Live mode calls the provider configured for this app. The runtime first builds a plan selecting relevant specialists, then requests work from those specialists, and finally asks the orchestrator to review the results. Specialists not needed for the mission stay idle.

Specialists work in parallel unless one needs another's result first; the result then travels between them as a violet handoff. When the review finds a real problem, such as a failing test, the orchestrator can send fixes back for up to two **fix rounds**, for example to Backend with QA's findings and then to QA to re-check. Each round costs more model calls, and the mission budget still applies.

1. Choose **Live**.
2. Check the banner. It shows the provider, model and status (*Ready*, *Connecting*, *Access code needed*, *Setup required* or *Runtime offline*).
   - **Access code needed** (hosted AgentVerse): choose **Access code** and enter the code you were given. This browser stays signed in for a day after your last visit.
   - **Setup required**: choose **Use your key** and enter your OpenAI or OpenRouter API key. Missions in this browser are then billed to that key. On your own computer you can instead set the `.env` variables the banner names; see [live-runtime.md](live-runtime.md).
3. Optionally choose a project folder in the mission card (**Choose folder**), or **New project** to start from an empty one. Specialists with workspace tools can then read it, run its tests and ask to write files. Only text files are uploaded: dependencies, build output, secrets such as `.env`, and binaries are left out first.
4. Enter the task and choose **Run with** your provider. The cost reminder sits beside the button.
5. Watch the office and the **Live trace** as events arrive. The right panel switches to **Results**, which shows the full output of the selected event.
6. When a specialist asks to write files, the mission waits for you: open each file in the card, then choose **Approve** or **Decline**. An unanswered request is declined after five minutes. Approved files change only the mission's copy; download them from **Approved changes** in Results, one by one or with **Download all (.zip)**.
7. While the mission runs, the trace shows **Pause view / Follow live** and **Cancel mission**. Pausing only stops the view from following; it does not stop the provider request.
8. The speed dropdown is hidden while a mission streams in, because events arrive in real time. Once the mission ends you can replay the recorded trace at any speed.
9. After the run, the team is a snapshot of that mission. Choose **New mission** to clear the trace and edit the team again, or just run another briefing.

Live missions send the task, team instructions and any files the agents read to the provider, and are billed to your API account. Agents can only use the workspace tools on the folder you chose; they have no shell, browser or network, and your own files are never changed. If missions fail with a token-limit message on your own computer, raise `AGENTVERSE_MAX_OUTPUT_TOKENS` in `.env` (default 16,000) and restart `npm run dev`.

On hosted AgentVerse, each access code runs one mission at a time and has a daily allowance of missions. A mission keeps running if you close the tab; reopen Live in the same tab to see it again. Finished missions can be reopened for a day.

## Full-screen office

Choose the full-screen button in the office's top-right corner (next to Reset camera). The office fills the screen, with a dock at the bottom showing the mode, the current event and its details, the timeline controls and a scrollable strip of every event. Press **Esc** or the button again to leave. In Live, the dock offers Pause view and Cancel mission while a mission runs.

## Side menu

**Collapse** at the bottom of the side menu shrinks it to a slim rail. Use the expand button at the top of the rail to bring it back. On medium-width windows the menu is always compact, and on phones it is hidden.

## Understand the timeline

The timeline records the sequence of a mission:

- **Request** — the mission briefing arrives.
- **Plan** — the orchestrator outlines specialist assignments.
- **Delegate** — work is assigned to a specialist.
- **Tool / Working** — a specialist calls its model or runs a tool. In Simulate, tool output comes from the mission's sample project; live traces report what actually happened.
- **Result** — a specialist returns its response.
- **Complete** — the orchestrator finishes the mission.
- **Error / Cancelled** — a live mission stopped with an error or was cancelled.

The active event follows horizontally within the timeline strip. The page itself does not jump during playback.

## Learn more

See [live-runtime.md](live-runtime.md) for provider configuration, API behavior, session protections and the live execution boundary. See [tracker.md](tracker.md) for the roadmap and remaining release checks.
