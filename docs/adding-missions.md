# Adding a mission

Missions live in [`src/scenarios.ts`](../src/scenarios.ts) and are shared by Simulate and Live: Simulate plays one with your team for free, and Live lists the same missions so you can run them for real. Adding one means adding a single object to the `scenarios` array. Both dropdowns, the timeline, the office and the tests pick it up automatically.

A mission scripts only what a model would decide: the plan, each specialist's tool calls and each answer. Everything else is generated exactly as [`server/orchestrate.ts`](../server/orchestrate.ts) does it in Live, including event titles and wording, and tool output comes from running the calls on the mission's sample project. That is what keeps Simulate honest.

## Template

```ts
{
  id: 'readme-intro',                              // unique, lowercase, hyphens
  group: 'team',                                   // 'team', or 'lesson' for a Learn lesson's mission
  title: 'Write a README introduction',            // shown in both dropdowns
  briefing: 'Write a short introduction for the README.', // also Live's briefing; must be unique
  summary: 'Frontend drafts the text; QA checks the setup steps.', // one line under the Simulate dropdown
  project: 'tasks-app',                            // a sample project, or leave out for no tools
  plan: '{frontend} writes the introduction; {qa} checks it against the code. {backend} is not needed.',
  assignments: [
    { role: 'frontend', task: 'Write a three-sentence introduction at the top of README.md.',
      calls: [
        { id: 'frontend-read', tool: 'read_file', args: { path: 'README.md' } },
        { id: 'frontend-write', tool: 'write_file', args: { path: 'README.md', content: '# Tasks app\n\n…\n' } },
      ],
      result: 'Added a short introduction…',          // its answer when it could make those calls
      withoutTools: 'Draft (I could not read the code): …' }, // its answer otherwise
  ],
  answer: 'The orchestrator’s final, integrated answer.',
},
```

## The rules

- **Roles** are `frontend`, `backend` and `qa`, matched to the team by agent id. Write `{frontend}`, `{backend}` or `{qa}` in the plan and it becomes the specialist's current name. Roles missing from the user's team are left out of the plan; recruited specialists stay idle, as the plan says.
- **Behave like Live does today.** Specialists work in parallel on independent assignments, report only to the orchestrator and get one round each. There are no fix rounds, messages between specialists or `run_tests` yet (see the tracker). Live shares one workspace copy between specialists, so only read another specialist's file in your first call, before it can have been changed.
- **Tool calls** use the real tools (`list_files`, `read_file`, `search`, `write_file`, `create_files`) on the sample project. Writes get an approval step automatically; add `declined: true` to a write to show what happens when the user says no. Keep to 8 calls for read-only specialists.
- **Two answers.** A specialist gives `result` when it has every tool its calls need, and `withoutTools` when it doesn't (or the mission has no project), so users can see what changes when they remove a tool.
- **Sample projects** are in [`src/sampleProjects.ts`](../src/sampleProjects.ts). Add files there if a mission needs them; Live can upload the same files with **Use it here**.
- Timing is generated: each model call takes a few seconds, and each approval adds a wait.

Run `npm test` afterwards. [`server/simulate.test.ts`](../server/simulate.test.ts) runs the real orchestrator and tools on every mission, with a model that follows your script, for several teams, and fails if Live would emit anything different from Simulate. It also checks every call succeeds on the sample project.
