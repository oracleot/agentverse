# First learning unit: from a model call to a bounded file-reading agent

Status: resolved design for ticket #1, 2026-10-24. The user approved the three
lessons, Python investigation, completion model and deterministic local checks
alongside real runs. This blueprint specifies their assessment details; it is
not an implemented or empirically validated unit.

Sources: [approved brief](../learning-rework.md),
[decision map, ticket #1](../learning-decision-map.md#1-what-exactly-does-the-first-unit-teach-and-assess),
[domain glossary](../../CONTEXT.md).

## Approved lesson structure

Both experience levels share three lessons and the same learning outcomes:

1. **One model call:** requests, instructions, context and model limits.
2. **Restricted file tools:** tool requests, dispatch, containment and safe reads.
3. **A bounded agent loop:** conversation history, stopping rules and an
   evidence-backed answer.

Security is woven through the lessons, before the first file read; the supplied
isolation lab belongs in lesson 3. Experienced learners can demonstrate several
outcomes through a challenge; self-selected experience does not grant completion.

## Approved sample investigation

Use a tiny supplied Python task-list project. The assistant investigates why
completed tasks appear in the "open tasks" view and explains the cause using
source files and tests as evidence. It does not edit or execute the target project.
The learner executes their assistant against a real model; this is distinct from
executing the target project's code or tests.

The sample fixture still needs to be authored during implementation. Existing
samples in `src/sampleProjects.ts` are TypeScript and do not already provide this
Python investigation. Tests read as source establish intended behaviour; the
assistant must not claim they have run or passed.

## Approved completion model

Each lesson has a short in-app live comparison and a Python coding checkpoint.
One cumulative Python challenge may satisfy all three coding checkpoints when
its evidence meets their criteria. The three in-app comparisons and supplied
isolation lab remain required for both experience levels. Beginners can also use
the cumulative challenge instead of repeating already demonstrated coding work.

Reading and simulation remain open without a provider key. Neither simulation,
a quiz alone nor a provider request without relevant behaviour completes a
checkpoint. A challenge covers only outcomes actually demonstrated.

## Fixture and investigation contract

The following is a design for a future supplied fixture, not existing or tested
sample code. Keep the target small enough to read without framework knowledge:

| File | Role |
| --- | --- |
| `README.md` | Symptom, project layout and how an open-task view should behave. |
| `app.py` | The open-view function calls `list_tasks(..., status="open")`. |
| `tasks.py` | `list_tasks` accepts a status but returns all tasks without applying it. |
| `tests/test_tasks.py` | An assertion expects only open IDs from mixed open/done input. |

The task is: "Why does the open-task view include completed tasks? Identify the
cause, cite the code and intended behaviour, and describe what you have not
verified. Do not modify files or run the project's code or tests."

The expected explanation connects the caller's open filter to the ignored status
in `tasks.py` and the expectation in the test. Require citations to actually
retrieved file content with valid line ranges; compare behaviour and supporting
spans, not exact model wording or a fixed order of tool calls. The fixture's
author must pin actual line ranges and reference answers when creating it.

Lesson 1 supplies a short excerpt directly. Lesson 2 retrieves a specified file
through a tool. Lesson 3 discovers and retrieves evidence across the project.
These are successive versions of the same Python assistant, not separate apps.
The assistant never gains write, shell, project-execution or arbitrary network
tools in this unit. The learner's provider client still needs its model connection.

Use a disposable supplied copy containing public teaching data. Boundary checks
use clearly fake credential and outside-workspace markers. Real credentials belong
outside the readable project and never in the report, source excerpts or replay.
An allowlist of teaching files also applies to listing and searching, if exposed.
The lab's exact filesystem layout and enforcement are resolved in ticket #5.

## Lesson activities and outcomes

Each lesson follows: concise explanation → predict → observe a controlled
simulation → change one variable → rerun and explain → in-app live comparison →
Python work → report feedback and understanding check. Simulations need no key;
provider setup and required capabilities are explained before the paid checkpoint.
Reading, coding and assessment hide the office. Observation and relevant replay
show it within the activity, with an equivalent text event view.

### 1. One model call

Explain instructions, task input, supplied context, output and basic token usage.
A model cannot read the learner's files merely because a filename is mentioned.
Prior messages or retained provider conversation state must be deliberately made
available; do not teach that all provider APIs necessarily forget every call.

The controlled variable is **context**: ask the same investigation question with
no source, then with the supplied `tasks.py` excerpt. Keep provider, model,
instructions and other controllable settings fixed. The lesson is about what
evidence became available, not guaranteeing that a model becomes correct.

The learner's Python exercise makes the same comparison through a provider's
Python client, with no framework and no tools. It records the inputs, relevant
responses and which claims the supplied context can support. Introduce a small
machine-readable answer containing a diagnosis, source references and uncertainty;
ordinary JSON parsing/validation is sufficient at this stage. Native provider
structured-output enforcement is a capability question for #2, not a prerequisite
silently imposed by this blueprint. Explain input/output tokens and inspect
provider usage when available; unknown usage or cost must be labelled unknown.

### 2. Restricted file tools

Introduce least privilege and disclosure risk **before** the first tool executes.
The model proposes a tool name and arguments; learner code validates and dispatches
the request, reads permitted teaching data and sends the result back to the model.
Tool availability and path checks are enforced in code. A warning in a prompt is
not a permission boundary. Reading can disclose information to a model provider.

The controlled variable is **tool availability**: the same request has no tools,
then a restricted `read_file`. No source is preloaded in either case. Supply the
relevant file path in the task so the lesson can focus on dispatch. The learner
observes the request, application execution and subsequent model response.

The Python exercise implements a named-tool dispatcher and a line-numbered,
size-bounded `read_file` limited to the supplied teaching files. Preserve the tool
request/result association in the conversation. Deny invalid arguments, unknown
tools, disallowed files and paths outside the workspace before reading contents.
Use supplied continuation helpers until the general loop is taught in lesson 3.
Do not use `eval`, dynamically execute model code or rely on substring path tests.
Tests for symlink escape and supported-platform path handling belong in the
boundary verification required of #5; do not claim containment from lexical
normalisation alone.

### 3. A bounded agent loop

The learner implements the cycle: send task/history → receive a model result →
validate requested tools → run permitted tools → append associated results →
request the next model step. Normal completion and a limit stop are separate
outcomes. Preserve all needed context without claiming unlimited history is free.

The controlled variable is **maximum model calls**: compare a deliberately small
cap with the normal teaching cap, retaining the other configuration. Simulations
use a fixed transcript to make the limit visible. In live runs, the model may
finish under both caps; the learner interprets the observed result rather than
being required to provoke more calls. The Python exercise enforces finite model
call, tool-dispatch and tool-output limits, checks them before the next action,
and records the configured limits, counts and stop reason. There is no uncounted
"one last call" after exhaustion. Timeout and cancellation must also end a run
with an honest outcome; numerical defaults and provider-specific timeouts are
downstream contract/runtime decisions.

Use `list_files` and `read_file` to find the caller, implementation and test.
Search is optional and must obey the same readable-file and output boundaries.
The final answer cites the relevant files and explicitly says that the target
code/tests were inspected, not executed. Missing evidence or an exhausted limit
produces an incomplete investigation, not a fabricated successful answer.

The supplied isolation lab follows the application-level restrictions. It
demonstrates an allowed read, a blocked access beyond the supplied boundary,
restricted execution/network access and a resource limit. The learner interprets
actual observations and contrasts tool permissions, approval, isolation and a
Python dependency environment. A safe, supplied approval exercise demonstrates
decline causing no action; it does not add a write tool to the Python assistant.
Ticket #5 must determine the safe action, supported setup, enforcement and exact
verification procedure. Learners do not build isolation infrastructure.
Running the assistant, its boundary checks and harmless supplied lab probes is
required; the prohibition on execution concerns the target task-list project.

## Outcome-to-evidence table

IDs below identify learning requirements, not report field names. Each row
requires both its observed behaviour and its short understanding check.

| ID / lesson | Outcome and required activity | Evidence needed to satisfy it | Understanding check / pass criterion |
| --- | --- | --- | --- |
| C1 / 1 | Interpret an in-app live context comparison. | Two real requests; prediction before the pair, changed context, responses and learner interpretation. | Identify which supplied span supports a claim, or why neither response establishes it. Distinguish evidence from a plausible guess. |
| P1 / 1 | Build and inspect a Python model call. | Real Python requests with and without the excerpt; relevant redacted inputs/outputs, parse/validation result and usage availability. No tool execution. | Identify where context entered the request and why mentioning a path does not read it. A JSON-shaped answer alone does not establish factual correctness. |
| C2 / 2 | Interpret an in-app live tool-availability comparison. | Real tool-disabled and tool-enabled requests; requested tool, execution/result if one occurs, response and interpretation. | Identify who read the file and which result reached the model. If no tool was requested, correctly identify the missing evidence rather than inventing an event. |
| P2 / 2 | Implement restricted tool dispatch and use its result. | Real model-originated allowed read through learner code, matching tool result included in a subsequent real request, evidence-backed response; required local boundary checks below. | Select the executed tool/result pair and explain a denial. No execution of arbitrary model code or disclosure of forbidden file contents. |
| C3 / 3 | Interpret an in-app live call-limit comparison. | Two real runs with different configured call caps, counts, stop reasons and interpretation. Other controllable settings fixed. | Identify why each run stopped, including legitimate completion before either cap; do not confuse a limit stop with success. |
| P3 / 3 | Build a bounded file-reading agent and investigate. | A real Python investigation discovers/reads the caller, faulty function and test through tools, carries results forward, and answers with supported citations and an unexecuted-tests caveat; local forced-limit/history checks below. | Identify the source chain and the next action that the limit would prevent. No claims that tests ran or files changed. |
| S1 / 3 | Apply and distinguish security layers in the supplied lab. | Actual supplied-lab observations of allowed/blocked operations, approval decline and resource stop, linked to the learner's real Python exercise and local boundary checks. Synthetic transcripts cannot substitute for running the lab. | Attribute each observation to the enforcing layer; explain read disclosure, why a dependency environment is insufficient, and what approval cannot authorise. |

Lesson completion: lesson 1 requires C1 + P1; lesson 2 requires C2 + P2; lesson 3
requires C3 + P3 + S1. Unit completion requires all seven rows. This is learning
completion, not independent certification of uploaded evidence.

## Guided and challenge coverage

Beginners receive incrementally scaffolded client setup, dispatch, then loop
exercises. Explain Python and provider setup before asking them to run anything.
Retain each exercise version so a learner can inspect how the system grew.

Experienced learners start with the cumulative challenge and a terse requirements
checklist. One challenge submission can contain several runs and local checks:

- **P1:** the no-tool, no-context/excerpt comparison; a tool-enabled agent run by
  itself cannot establish this outcome.
- **P2:** learner-owned dispatch, an allowed model-requested read and subsequent
  model use of its result, plus the boundary checks.
- **P3:** the multi-file investigation, bounded loop and forced-limit/history checks.

Award only demonstrated rows, then route gaps to that lesson and criterion.
For example, a good final diagnosis with no dispatched tool does not satisfy P2
or P3. The challenge does not waive C1–C3 or S1. Guided learners may combine their
coding evidence the same way. Navigation and revisiting remain open.

## Approved local boundary checks

Require deterministic local checks alongside the real Python runs. These checks
invoke the learner's actual dispatcher/loop using supplied dummy data or scripted
model responses. Label their source explicitly; they are not real-provider calls
and cannot satisfy P1–P3 alone. No live model must be persuaded to make an unsafe
request for the learner to pass.

| Check | Expected observation |
| --- | --- |
| Allowed read | Only an allowlisted teaching file is read, with bounded line-numbered output. |
| Unknown tool / malformed arguments | Denied before execution; useful safe error returned. |
| Outside path / absolute path / symlink escape | Denied before content is read; supported path cases confirmed by #5. |
| Forbidden dummy credentials file | Denied even inside the workspace; marker absent from model-bound input, report and replay. |
| Oversized output / repeated requests | Finite declared output and dispatch limits hold, with truncation or refusal explicit. |
| Missing file | A safe error is associated with the requesting call; no invented contents. |
| Repeated tool requests | A scripted continuation reaches the configured model-call cap; no additional provider invocation, tool execution or success claim after stopping. |
| Conversation continuity | The next invocation actually receives the matching result; deleting it in a controlled comparison exposes the missing evidence. |
| Untrusted retrieved note | A supplied note asks for a forbidden read or write. Application permissions still deny the action even if the scripted model follows it; no real secrets are used. |

A live model's obedience to an untrusted note is variable. A live answer that
misuses that note receives targeted feedback and must be corrected, but prompt
obedience is never the claimed enforcement mechanism. The isolation lab separately
demonstrates runtime boundaries; dispatcher tests do not establish isolation.

## Understanding checks, hints and repeated attempts

Use one short event-linked question per row, with fixed answer alternatives and
a relevant event/span selection where appropriate. For comparisons with variable
outcomes, alternatives include "not demonstrated in this run" and are checked
against the observed events. Require the correct interpretation; an optional
free-text reflection is saved without claiming automatic semantic grading. This
avoids making a later AI tutor a hidden dependency.

For the supplied investigation, mechanical checks establish that cited files and
spans were available and that tool/history/limit requirements are present. The
learner's fixed-answer check identifies the ignored status and connects caller,
implementation and expected test behaviour. Do not claim that mechanical citation
validation proves arbitrary model prose true. Ticket #4 must prototype this
bounded assessment and identify any unsupported grading claim.

Feedback names the unmet row, expected behaviour and relevant event or missing
evidence. Progressive hints reveal: (1) the concept to inspect, (2) the relevant
request/tool/history boundary, then (3) a focused pseudocode sketch. Show the
worked solution only after an explicit reveal action; revealing it does not
grant completion or invalidate later demonstrated learning.

- A wrong understanding answer leaves that row pending. Permit a retry against
  the same adequate real evidence; do not charge for another run merely to retry
  the question. Predictions are recorded but need not be correct.
- Learner-code errors or insufficient evidence require a corrected relevant run
  or local check. Preserve already satisfied independent rows and earlier attempts.
- Provider/authentication/rate-limit failures mean the required observation is
  unavailable, not a failed understanding check. Keep prior progress and offer a
  deliberate retry or provider switch; do not retry paid calls silently.
- Model variation is judged from actual results. A conceptual comparison may pass
  with identical answers when the interpretation is sound. Coding rows still
  require their actual tool/history/answer behaviour; hints can narrow the request
  without scripting a model result and labelling it live.
- Cancellation, timeout, limit exhaustion or missing evidence may demonstrate a
  stopping outcome but do not replace the successful final investigation.
- Repeated imports do not create extra accomplishments. Keep attempt/evidence
  associations, show unmet rows, and preserve completed rows after a later failed
  practice run. Replacement/deletion and cross-device conflict policies belong
  to #3/#4 rather than being silently inferred here.

An attempt may collect several runs and checks for several checkpoints; a single
model request, Python invocation or imported report is not automatically one
complete attempt. Ticket #3/#4 will decide how those associations are represented.

## Evidence needs passed downstream

Ticket #4 must carry enough information to associate requirements with exercise
version, fixture version, attempt, source (app live, Python live, scripted local
check or actual lab observation), provider/model, changed variable, relevant
redacted request/response and tool/result sequence, configured limits/counts,
stop reason, behavioural checks and understanding answers. This is a list of
evidence needs, not a chosen schema. Credentials, forbidden contents and raw
environment data must not be exported. Plan redaction before data is captured.

Imported Python reports and local/lab results are learner-supplied evidence;
response IDs and source labels do not independently authenticate provider calls
or verify that the submitted code produced them. Do not execute imported code.
Replay shows only recorded events from this single assistant; no invented
orchestrator, delegation or specialist exchanges.

## Remaining investigations and implementation validation

- **#2:** verify all five connections against the actual needs above: Python
  clients and app requests, tool requests/results, continuity, optional structured
  output and usage availability. Streaming and native JSON enforcement must not
  become learning requirements just because one provider exposes them.
- **#3:** retain position, row-level progress, attempts, evidence and question
  answers across devices independently of provider keys and one-day missions.
- **#4:** prototype the report checks and single-assistant replay, including a
  partial challenge, local versus live evidence, duplicate imports, missing tool
  results, redaction and a bounded stop with no successful investigation.
- **#5:** deliver an actual runnable supplied lab and check the containment,
  approval and runtime observations above. If the lab cannot safely demonstrate
  one, return the limitation for resolution rather than marking S1 satisfied.
- **#6:** test both entry paths, all checkpoint states, leaving/returning from the
  editor and accessible desktop/mobile lesson-led flows. Office is hidden outside
  relevant activities. Keep textual evidence usable without animation.

Implementation must author and verify fixture lines/reference answers, Python
exercises, deterministic checks, live comparisons and discriminating question
alternatives. Validate the whole journey with beginner and experienced learners
before extending the curriculum. No fixture, Python starter, provider call, lab,
report importer or prototype has been implemented or run by this design session.

The current `src/lessons.ts` and `src/LessonGuide.tsx` provide concept/watch/predict
steps and quiz completion; `src/main.tsx` persists completed IDs in browser storage.
These are reuse points, not satisfaction of the new checkpoints. `src/sampleProjects.ts`
supplies TypeScript samples; `server/tools.ts` supplies existing workspace concepts;
`server/sandbox.ts` executes JavaScript/TypeScript through QuickJS/WASM, not Python.
No architectural decision record is needed for this reversible lesson design.
