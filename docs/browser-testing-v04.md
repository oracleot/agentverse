# v0.4 browser verification — 2026-10-21

## Latest pass: lesson UX and interface themes

The earlier event-card exercises below have been replaced by a dedicated lesson
guide. The current flow is Introduction → three Watch/Understand moments → one
multiple-choice question → completion with a takeaway and next action.

### UX decisions

- Watching, navigating and answering have distinct controls. Clicking a trace card
  only explores the trace; it cannot silently advance or finish a lesson.
- The primary guide action stays visible. Desktop instruction extends beside both
  the office and the trace, so a short window does not squeeze the explanation.
- Phones keep a 230px office above the guide. Explicit lesson navigation brings
  the new step into view beneath that office; playback events never trigger that
  document navigation.
- A prepared team makes each lesson repeatable. Exiting restores the user's own
  team and briefing. Starting a lesson also resets the camera framing.
- Light and dark themes cover the interface; Midnight/Daybreak remain independent
  scene lighting choices. Browser storage retains the selected interface theme.

### Verified scenarios

| Scenario | Result |
| --- | --- |
| Walkthrough and question | PASS: Follow a handoff starts with an explanation, then three explicit Watch/Next moments. Wrong answers explain the difference and allow retry. The correct answer opens the takeaway/completion screen. |
| Keyboard | PASS: Enter activates the flow, focus transfers to the current heading, and Tab reaches the guide navigation. Dialog focus/Escape behavior is preserved. |
| Explore independently | PASS: selecting Mission complete during moment 2 leaves the guide at moment 2. The guide explains how to return; its replay arrow returns to the right event. |
| Stable desktop scene | PASS: document scroll and work scroll remain 0, with the scene top unchanged at 235.796875px across observation and event exploration at 1280 × 800. |
| Custom configuration | PASS: a custom briefing and Frontend role survive lesson entry and exit. Lesson mission controls are absent and the prepared trace uses its own team. |
| Theme persistence | PASS: switch to dark, reload, and dark remains selected. Switching interface theme does not change the Daybreak lighting selection. Light and dark both render correctly. |
| Short desktop | PASS: at 1280 × 650 the guide spans y=75–650, its explanation ends at y=478.68 above the footer at y=553, and the visible scene is 257px tall. |
| Phone | PASS: at 390 × 844 the page width remains 390px; the sticky office occupies y=52–282, the step count begins at y=300, and the primary footer remains in the viewport. |
| Motion off | PASS: Watch still selects the correct event and shows explanatory copy that labels/static state communicate the moment with motion off. System preference emulation remains pending. |
| Automated checks | PASS: 24 tests, including real-event targets and progression/answer guards for every lesson; production build passes. |

No provider requests were made. Existing live-runtime and system reduced-motion
release checks remain open. React/R3F development reload/unmount warnings noted
below have not been independently resolved by this UI work.

Evidence: [light desktop](evidence/lesson-rework-desktop-light.jpg),
[dark desktop](evidence/lesson-rework-desktop-dark.jpg),
[dark phone](evidence/lesson-rework-mobile-dark.jpg).

## Earlier pass: keyboard focus and mobile entry

Target: the user-started app at `http://127.0.0.1:5173/`, in-app Chromium browser.
Viewports: 1040 × 853, 1280 × 800, and 390 × 844.

## Reproduced and fixed

- Opening Learning Path with Enter left focus on the underlying navigation.
  Tab then focused Agent Traces behind the overlay. Native modal dialogs now
  focus a dialog control, make the office inert, wrap Tab/Shift+Tab at the
  boundaries, close with Escape, and restore focus to the opener.
- At 1040px, hidden navigation text left icon buttons unnamed. Each navigation
  button now has an explicit accessible name and title.
- At 390px, the sidebar was hidden with no lesson entry point. The header now
  exposes Lessons on compact and mobile layouts.

## Results

| Scenario | Result |
| --- | --- |
| Keyboard lesson | PASS: Enter opens Learning Path; Tab selects Specialists at work; focus transfers to the timeline. Tab/Shift+Tab and Enter complete assignment, work, result and challenge steps. |
| Challenge feedback | PASS: selecting a plan during the challenge asks the learner to try another event; selecting specialist work completes it. |
| Saved progress | PASS: reload, reopen Learning Path; Specialists at work is COMPLETE and offers Replay. Existing completed progress is preserved. |
| Dialog boundaries | PASS: Shift+Tab from Close wraps to the last lesson action; Tab wraps back. Escape returns to Learning Path. Guide wraps to Back to the office. Recruitment initially focuses Agent name and closes with Escape. |
| Compact navigation | PASS: Agent Office, Learning Path, Agent Traces and Challenges expose names with their text hidden. |
| Mobile lessons | PASS: Lessons opens the full picker at 390 × 844; document width is 390px with no horizontal overflow. |
| Full replay scroll | PASS: reset and play all 12 events. Document scroll stays 0, work-area scroll stays 0, and scene top stays 252.28125px at 1280 × 800. The strip moves to scrollLeft=652 and the final selected event is Mission complete. |
| Motion control | PASS for the control state: keyboard activation changes Motion on to Motion off. System preference and animation-frame behavior are still pending. |

The replay check compared document scroll, work-area scroll and the scene rectangle
before starting playback and after selecting the final event. It asserted all three
were unchanged and the strip had moved horizontally. This was executed through the
browser tooling; no persistent browser test runner is installed in the project.

The existing 22 backend/startup tests pass. The production build, including both
TypeScript checks, passes with the existing Three.js bundle-size warning.

## Remaining checks and observations

- Live-run following, pause, cancellation and reconnection were not exercised in
  this pass. No provider requests were made.
- The browser reports system reduced motion as false. System preference emulation
  is not exposed by the available browser tooling; that check remains open.
- React/R3F synchronous-root-unmount warnings appeared during development reloads,
  hot updates and/or the motion-control pass; there was also a duplicate-createRoot
  warning during a hot update. Their exact trigger has not been isolated. The
  office continued rendering and the tested interactions worked. Do not treat
  this run as a clean-console certification.
- Other outstanding v0.2/v0.3 checks remain in the roadmap tracker.

## Evidence

![Completed keyboard lesson with the office visible](evidence/v04-keyboard-lesson.jpg)

![Mobile lesson picker](evidence/v04-mobile-lessons.jpg)
