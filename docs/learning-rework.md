# Learning experience rework

Status: agreed product direction, 2026-10-24. Delivery phased on 2026-10-25 by
the [lean first release](learning/lean-first-release.md): the unit 1 lessons ship
first, and verified real-run completion arrives in phase 2.

This brief records the learning design agreed with the project owner. It guides
implementation and review of the first complete learning unit. It describes
planned behaviour; the existing app does not yet provide these capabilities.

The [decision map](learning-decision-map.md) records six resolved investigations.
The [implementation backlog](learning/implementation-backlog.md) stages sequenced
GitHub issue drafts, now grouped into the lean plan's phases.

## Audience and destination

Learn serves developers who can write basic code and are either new to agents or
already building agent applications. Ask learners about their experience when
they enter Learn, then tailor their starting point, explanation depth and
exercises. Let them change their level and revisit foundations.

Both paths aim at the same outcome: **explain, build and debug a small agent
system**. Use a shared curriculum with guided exercises for beginners and
challenges for experienced learners. Experienced learners can attempt a real-run
challenge that demonstrates several foundational skills; direct them to specific
lessons for gaps. Keep navigation open. Self-selected experience alone does not
establish completion.

## Learning workspace

Lesson content owns the main workspace. Hide the office entirely during reading,
coding and assessments. Show it only when an activity needs it, within the lesson
alongside the objective, instructions and results. Preserve the learner's place
when entering or leaving that activity. Do not require switching to the separate
Simulate module to complete a lesson simulation.

Apply this hierarchy on desktop and mobile. A persistent office preview or sticky
office above reading content is outside the agreed design.

## One continuous Python project

Build a small code-investigation assistant throughout the course: start with a
model call, add file-reading tools and a loop, then introduce reliable behaviour,
specialist delegation and verification of the final answer.

Use Python as the primary teaching language. AgentVerse's TypeScript implementation
can remain in place. Connect the Python project's concepts and events to the
office rather than requiring learners to read production TypeScript as their
first example.

Teach mechanics before agent frameworks. A provider's Python client handles model
requests; learners implement tool dispatch, the loop, stopping rules and
delegation. Coding happens in the learner's editor. An embedded Python execution
environment is outside the initial scope.

## Activities, evidence and feedback

Simulation activities follow this sequence:

1. Predict what will happen.
2. Observe an interaction.
3. Change one meaningful variable.
4. Rerun and explain the difference.

Simulations are practice. From phase 2 of the [lean first release](learning/lean-first-release.md),
completing a lesson or project requires a real model run relevant to its learning
outcomes. In phase 1, learners mark a lesson done themselves; the app calls this
**marked done**, never complete, and it awards no completion:

| Outcome | Required real-run activity |
| --- | --- |
| Conceptual understanding | Run an experiment in AgentVerse and interpret its result. |
| Coding skill | Execute the learner's Python exercise against a real model. |
| Final project | Run the learner's Python system and demonstrate the required behaviours and understanding. |

The Python starter project includes a command that runs an exercise and exports a
report. Learners import that report into AgentVerse. Check the expected behaviour,
ask a short question about the result and replay recorded interactions in the
office where useful. Contacting a model by itself is insufficient evidence.

Use targeted feedback and progressive hints. Identify the unmet requirement and
relevant trace event, then offer increasingly specific guidance. Reveal the worked
solution only when explicitly requested. Distinguish learner-code failures from
provider errors and model variability. An AI tutor is a later extension.

## Model access

Learners supply their own API key. Explain that real model access is required for
completion (from phase 2) when they enter the course; provide setup guidance before their first
live checkpoint. They can study and simulate before connecting a key.

Retain OpenAI and OpenRouter and add direct connections for Anthropic (Claude),
MiniMax and Moonshot (Kimi). Cover both in-app live experiments and the Python
project. Use one direct provider per run initially. Learners can switch providers
between runs; retain existing access to multiple model vendors through OpenRouter.
Mixing several direct providers within one team is deferred.

Assess the same learning outcomes across supported providers. Check that the
selected model supports an exercise's required features before starting a paid
run. Provider choice changes connection setup and request handling, not the
curriculum's destination.

## Core curriculum

| Stage | What learners build and understand |
| --- | --- |
| Model foundations | Requests, instructions, context, tokens and structured responses. |
| One working agent | File-reading tools, tool execution, the agent loop and stopping rules. |
| Reliable behaviour | Evidence-backed answers, approvals, errors, debugging and checks that verify results. |
| Multiple agents | Task decomposition, delegation, dependencies, integration and when one agent is sufficient. |
| Final project | Build, run, diagnose and explain the complete system. |

Include context management and retrieving evidence from files in the core.
Dedicated RAG, persistent agent memory and framework-specific material are later
extensions. Production operations are beyond the initial destination.

### Security and sandboxing foundations

Introduce boundaries before agents act on files or execute code. Learners apply
and test least privilege, tool restrictions, workspace containment, credential
protection, disposable copies, approvals and handling untrusted retrieved text.
Explain execution isolation and resource/network restrictions using a supplied
lab. Learners implement application-level tool restrictions; building isolation
infrastructure and deeper sandbox security belongs in extensions.

Distinguish prompt guidance, tool permissions, approval and execution isolation;
do not describe them as interchangeable protections. Correct the existing claim
that reading files cannot cause harm: reads can expose sensitive information to
the model provider. Keep the distinction between Python dependency environments
and security isolation explicit.

## Learner profiles and continuity

Save the learner's path, exact lesson position, attempts, imported reports and
completed checkpoints against a persistent learner profile across devices. Keep
API-key storage separate from learning progress. Learning records need a lifetime
independent of the current one-day mission history.

Implementation starting point: the current invite system assigns a record to each
individual access code. Investigate linking those records to durable learner IDs,
including recovery when a code changes. Reusing invitations is a proposal based
on the existing app, not a requirement to introduce a new account system.

## First delivery: one complete learning unit

Validate the full experience from a first model call to a bounded file-reading
agent before rewriting the rest of the curriculum. The unit includes tailored
entry points, lesson-led layout, controlled simulations, external Python work,
real-run completion, report import, feedback and saved progress. Multi-agent
coordination remains part of the full curriculum, after this unit is validated.

Acceptance criteria (the full unit, across all phases of the lean plan; phase 1
covers the lesson-led layout, the predict/observe/change/compare sequence, hints
and reveal, and the Python exercises):

- [ ] Experience selection changes the entry point and teaching depth.
- [ ] An experienced learner can attempt a challenge and receive targeted lessons for gaps.
- [ ] Reading, coding and assessments show no office; simulation activities show it in context.
- [ ] The learner can predict, observe, change one variable and inspect the resulting difference.
- [ ] Python starter exercises build toward a file-reading agent with enforced tool boundaries.
- [ ] A supplied isolation lab demonstrates the boundaries taught in the unit.
- [ ] Each completion checkpoint requires a real run appropriate to its outcome; simulation alone cannot complete it.
- [ ] An exported Python report can be imported, checked and connected to feedback and relevant office events.
- [ ] Feedback identifies unmet criteria, offers progressive hints and requires an explicit action to reveal a solution.
- [ ] Live exercises and Python examples support the agreed provider choices with one direct provider per run.
- [ ] Returning from the editor, reloading or using another device restores the saved learning state.
- [ ] A beginner can complete the unit from its instructions; an experienced learner can demonstrate the same outcomes through the challenge route.

Before building the full curriculum, resolve these implementation details through
focused investigation: the versioned run-report contract and its evidence limits;
mapping Python events to existing office events; provider capability handling;
durable profile storage and invite recovery; and the supplied isolation lab's
runtime and setup requirements. A locally imported report is learner-supplied
evidence, not independently authenticated proof of provider execution.

Validate the complete editor-to-app journey with both learner types. Build on the
existing lesson and runtime checks, then browser-test the new learning flow,
keyboard access, mobile hierarchy, completion rules and cross-device resumption.
Record actual observed results before extending the pattern across the course.
