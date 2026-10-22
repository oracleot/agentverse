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
    { role: 'qa', task: 'Check the setup steps against the code.', needs: ['frontend'], // starts once Frontend returns
      calls: [{ id: 'qa-read', tool: 'read_file', args: { path: 'README.md' } }],
      result: 'Step 2 names the wrong script.', withoutTools: 'Checklist (unverified): …' },
  ],
  fixRounds: [                                     // optional: work sent back after the review
    { note: 'QA found a wrong step. {frontend} fixes it, then {qa} checks again.',
      assignments: [
        { role: 'frontend', task: 'Fix step 2.', needs: ['qa'], calls: [/* … */], result: 'Fixed.', withoutTools: '' },
        { role: 'qa', task: 'Check step 2 again.', needs: ['frontend'], calls: [/* … */], result: 'Correct now.', withoutTools: '' },
      ] },
  ],
  answer: 'The orchestrator’s final, integrated answer.',
  answerWithoutFixes: 'Its answer when the fix round does not happen.', // required with fixRounds
},
```

## The rules

- **Roles** are `frontend`, `backend` and `qa`, matched to the team by agent id. Write `{frontend}`, `{backend}` or `{qa}` in the plan and it becomes the specialist's current name. Roles missing from the user's team are left out of the plan; recruited specialists stay idle, as the plan says.
- **Behave like Live does.** Specialists work in parallel unless `needs` names others whose result they must see first. In the plan, `needs` may only name roles listed before it. Each result handed over becomes a message between specialists. Live shares one workspace copy between specialists, so a specialist that reads or tests another's files should need them; otherwise only read another specialist's file in your first call, before it can have been changed.
- **Fix rounds** (at most two) are what the orchestrator sends back after reviewing the results: `note` is its *Fix round N* text, and the assignments run like a plan. In a fix round, `needs` naming a role listed earlier waits for its new result; naming any other role hands over its latest result. So *fixer (needs the checker), then checker (needs the fixer)* gives the fixer the findings and has the checker re-check the fix. A fix round only plays when every specialist in it is on the team and could do its scripted work in every round (otherwise there is nothing to fix); the orchestrator then answers with `answerWithoutFixes`. A specialist also answers `withoutTools` when someone it needs did.
- **Tool calls** use the real tools (`list_files`, `read_file`, `search`, `run_tests`, `write_file`, `create_files`) on the sample project. Writes get an approval step automatically; add `declined: true` to a write to show what happens when the user says no. Keep to 8 calls for read-only specialists.
- **`run_tests`** runs code, which Simulate doesn't do in the browser, so its call records the `output` Live prints. Write your best guess and run `npm test`: the sync test runs the real sandbox and shows the actual output if yours differs. The output has no timings, so it stays stable.
- **Two answers.** A specialist gives `result` when it has every tool its calls need, and `withoutTools` when it doesn't (or the mission has no project), so users can see what changes when they remove a tool.
- **Sample projects** are in [`src/sampleProjects.ts`](../src/sampleProjects.ts). Add files there if a mission needs them; Live can upload the same files with **Use it here**.
- Timing is generated: each model call takes a few seconds, and each approval adds a wait.

Run `npm test` afterwards. [`server/simulate.test.ts`](../server/simulate.test.ts) runs the real orchestrator and tools on every mission, with a model that follows your script, for several teams, and fails if Live would emit anything different from Simulate, fix rounds and test runs included. It also checks every call succeeds on the sample project, that `needs` only name roles that can be heard from, and that only `run_tests` calls record output.
