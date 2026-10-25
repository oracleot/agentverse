# AgentVerse

AgentVerse teaches developers to explain, build and debug agent systems through
lessons, coding exercises and visible agent interactions.

## Language

**Learner**:
A person studying agent systems through AgentVerse.
_Avoid_: Agent, model user.

**Experience level**:
A learner's declared familiarity with building agents, used to tailor instruction
and starting points. It is not evidence of learning.
_Avoid_: Mastery level, completion level.

**Learning path**:
The sequence of lessons and challenges offered to a learner based on their
experience and demonstrated learning.
_Avoid_: Separate curriculum for each experience level.

**Learning unit**:
A connected group of lessons building toward one practical learning outcome.
_Avoid_: Lesson when referring to the whole group.

**Lesson**:
A guided learning experience with stated outcomes, activities and completion
checkpoints.
_Avoid_: Simulation, mission.

**Checkpoint**:
A requirement that demonstrates a lesson or project's learning outcome through
an appropriate real run and the associated checks of behaviour and understanding.
_Avoid_: Watch step, quiz answer alone.

**Challenge**:
An exercise that lets a learner demonstrate specified skills, potentially
satisfying checkpoints across several lessons.
_Avoid_: Experience-level selection.

**Attempt**:
A recorded effort to satisfy one or more checkpoints through relevant runs,
checks and understanding answers. An attempt can satisfy some checkpoints while
leaving others pending.
_Avoid_: Single model request, completed checkpoint.

**Completion**:
The state reached when the required checkpoints for a lesson or project are
satisfied, including the relevant real-run requirement.
_Avoid_: Viewed, simulated, self-declared proficiency.

**Marked done**:
A learner's own record that they finished a lesson, kept in their browser. It is
not completion and is not evidence of learning; phase 1 of the lean first release
uses it until verified completion arrives.
_Avoid_: Completed, passed, certified.

**Learner profile**:
The learner's persistent learning identity and record of their path, position,
attempts and completion evidence across visits and devices.
_Avoid_: Browser session, provider account, API key.

**Mission**:
A task briefing assigned to an agent team for execution.
_Avoid_: Lesson, checkpoint.

**Live run**:
An execution that makes actual requests to a model provider, either in AgentVerse
or through the learner's coding exercise.
_Avoid_: Simulation, replay.

**Simulation**:
A practice execution with scripted model choices; its tools can still operate on
sample data. Simulation alone cannot satisfy a completion checkpoint.
_Avoid_: Live run, real model decision.

**Run report**:
The record exported from a Python exercise for import, learning checks, feedback
and relevant replay in AgentVerse.
_Avoid_: Provider response, independently authenticated proof.

**Trace**:
An ordered record of the events that describe an execution.
_Avoid_: Final answer alone, run report when referring only to its events.

**Replay**:
A presentation of recorded events that lets a learner inspect an execution.
_Avoid_: Rerun, new model request.

**Office**:
The visual representation of agents and their interactions used during relevant
learning activities and mission inspection.
_Avoid_: Execution environment, sandbox.

**Provider**:
The API service accepting a learner's key and serving model requests, either
directly or through a gateway such as OpenRouter.
_Avoid_: Model, model vendor when referring to the request destination.

**Isolation lab**:
A supplied learning activity for observing and testing execution boundaries.
_Avoid_: Tool allowlist alone, Python dependency environment.
