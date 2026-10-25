# Lean first release: ship the unit 1 lessons first

Status: agreed 2026-10-25. It changes the completion rule in the
[learning rework brief](../learning-rework.md) and reorders the
[implementation backlog](implementation-backlog.md).

## Why

The current backlog has 17 tickets because a lesson only counts as complete
when the app can verify a real model run. That one rule pulls in report import,
learner identity, durable storage, export and deletion, five providers in two
languages, an isolation lab and a release validation matrix. None of that makes
a lesson better to read or do.

The lesson content itself is already on main: [lessons.json](../../shared/learning/unit1/lessons.json),
[assessments.json](../../shared/learning/unit1/assessments.json), the fixture and the
[local-check requirements](../../shared/learning/unit1/local-checks.json). The app
already has a Learn module in both shells, with local progress
(`src/lessons.ts`, `src/LessonGuide.tsx`, `src/next/NextApp.tsx`).

So phase 1 puts the new lessons in front of learners and treats verified
completion as a later layer, not a prerequisite.

## The decision this needs

Phase 1 drops the rule that **completion** needs a verified real run. Learners
mark a lesson done themselves. To keep the [glossary](../../CONTEXT.md) honest,
the UI says "Marked done", never "Complete", until phase 2 brings verified
completion back. The brief's other decisions stay: Python first, office hidden
while reading, predict → observe → change one thing → compare, hints before
solutions, mechanics before frameworks.

## Phase 1: ship the lessons (3 tickets)

### LN-1 Render the unit 1 lessons in Learn

Replace Part 1's current lessons (model call, tools, loop, guardrails) with the
three LU-01 lessons, in both Classic and Next. Part 2 (handoffs) stays as it is
until a later unit replaces it.

- Take the facts from `shared/learning/unit1/`: fixture spans, the scripted runs, the changed variable, option ids and the answer key. The content's prose is written for implementers, so the words learners read live in `src/learn/unit1.ts`, and a test keeps the two in step.
- Follow the content's sequence: explain → predict → scripted observation →
  change one variable → compare. Show the scripted observation as an ordered
  text trace built from its evidence example. The office stays hidden.
- Show the baseline and changed branches separately, each with its own
  configuration, events and narrative (finding 4).
- End each lesson with its question from `assessments.json`, answered against
  the scripted example, with three hint levels and an explicit "show solution".
  The scripted label stays visible: practice, not evidence.
- Hand off to the Python exercise with the lesson's setup and cost warnings.
- Keep open navigation. Links from a gap return the learner to where they were
  (finding 5).
- Progress stays in `localStorage` as it does today. Learners can mark a lesson
  done, and a "Saved" status sits next to the handoff (a light version of
  finding 1).
- Desktop, 390 px mobile, keyboard and reduced motion work in both shells.

Done when: all three lessons can be read, predicted, observed, compared,
answered and marked done in both shells without a key, and `npm test` covers
loading the content and checking answers against the pinned examples.

### LN-2 Python starter and exercises, one SDK

A small `python/` starter that learners clone and run in their own editor.

- Use the OpenAI Python SDK for OpenAI directly, and for OpenRouter (which
  covers Claude and other vendors) by changing the base URL. The app already
  supports these two providers. The other three providers wait for phase 4.
- Three exercises on the task-list fixture: lesson 1 a client (two requests, no
  context then the excerpt), lesson 2 a dispatcher with an allowlisted
  `read_file`, lesson 3 a bounded loop with `list_files`, limits and stop
  reasons. Each has a starter and a worked solution.
- Local checks from `local-checks.json` as pytest cases that call the
  learner's dispatcher and loop: unknown tool, malformed arguments,
  outside/absolute/symlink paths, the fake credential file, output overflow,
  forced call cap, retained versus removed history. They must fail against a
  deliberately broken solution.
- No report export, no upload, no agent framework, no hidden retries.
- The README covers setup, keeping the key out of the project folder, and what
  a run costs.

Done when: every solution passes its checks on macOS and Linux, a broken
solution fails them, and each exercise has run once against one real model.

### LN-3 Try it with people

- Browser pass through both shells on desktop, mobile and keyboard.
- Two or three walkthroughs: at least one learner new to agents and one already
  building them. Note where they get stuck, then fix the worst problems.

This is a quick check, not the LU-17 pilot.

## What moves out of the 17 tickets

| Ticket | Phase 1 | Moves to |
| --- | --- | --- |
| LU-01 Content | Done; this is what phase 1 ships | — |
| LU-02 Report contract | Done; not used in phase 1 | Phase 2, when reports come back |
| LU-03 Durable repository | — | Phase 3 |
| LU-04 Stable learner identity | — | Phase 3 |
| LU-05 Assessment | Only the fixed-answer check against scripted examples, in LN-1 | Phase 2, assessing imported evidence |
| LU-06 Import and evidence APIs | — | Phase 2 (import and feedback); phase 3 (owner scoping) |
| LU-07 Five app providers | — | Phase 4 |
| LU-08 Python transports and export | One SDK and two routes in LN-2 | Phase 2 (export); phase 4 (other three providers) |
| LU-09 Python exercises and checks | Most of it, in LN-2 | Phase 2 (challenge bundles); phase 4 (full host safe-open matrix) |
| LU-10 In-app live comparisons | Scripted comparisons only | Phase 2 |
| LU-11 Export and deletion | — | Phase 3 |
| LU-12 Isolation lab | Lesson 3 explains isolation in text; no lab offered | Phase 4 |
| LU-13 Single-assistant 3D replay | Text trace only | Phase 4 |
| LU-14 Learn journey integration | Slim version in LN-1: findings 4 and 5, plus a light finding 1 | Phases 2–3: import, transfer, conflicts, deletion, findings 2, 3 and 6 |
| LU-15 S1 from lab evidence | — | Phase 4 |
| LU-16 Release validation | A small browser and real-run check in LN-2/LN-3 | Phase 4 |
| LU-17 Learner pilot | Informal walkthroughs in LN-3 | Phase 4 |

The experienced-learner challenge path also moves to phase 2, because it is
built on evidence. In phase 1 experienced learners can skip ahead freely.

## Later phases

Each phase is only worth building if the one before it shows learners use the lessons.

- **Phase 2, verified completion:** Python report export (LU-08), import and
  assessment with feedback (LU-05, LU-06), live in-app comparisons (LU-10), the
  challenge path. This brings back the real-run completion rule.
- **Phase 3, progress that follows the learner:** durable storage, identity,
  export and deletion (LU-03, LU-04, LU-11, the rest of LU-14).
- **Phase 4, breadth and S1:** the other three providers, the lab and S1,
  3D replay, the full release validation and the learner pilot
  (LU-07, LU-12, LU-13, LU-15, LU-16, LU-17).

The ticket bodies in [implementation-issues/](implementation-issues/) stay as
the specifications for phases 2–4. Nothing in them is thrown away.

## Publication

LN-1 to LN-3 can be published as GitHub issues, with LN-1 and LN-2 as
`ready-for-agent`. Publish phases 2–4 from the existing drafts only when their
phase starts.
