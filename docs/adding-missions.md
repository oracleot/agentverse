# Adding a Simulate mission

Simulate missions live in [`src/scenarios.ts`](../src/scenarios.ts). Adding one means adding a single object to the `scenarios` array. The dropdown, timeline, office, mission time and tests pick it up automatically.

## Template

```ts
{
  id: 'onboarding-email',                       // unique, lowercase, hyphens
  title: 'Send a welcome email to new users',   // shown in the dropdown
  briefing: 'Email every new user a welcome message within a minute of sign-up.',
  summary: 'Backend builds the job, QA catches a duplicate send.', // one line under the dropdown
  roles: ['backend', 'qa'],                     // who takes part; others stay idle
  plan: '{backend} adds a sign-up job that sends the email. {qa} checks timing and duplicates.',
  steps: [
    { at: 4,  kind: 'delegate', from: O, to: 'backend', title: 'Assigned to {backend}', detail: 'Send a welcome email when a user signs up.' },
    { at: 8,  kind: 'tool', to: 'backend', title: '{backend} reads the sign-up flow', detail: 'read_file api/signup.ts → no background jobs yet.' },
    { at: 30, kind: 'result', from: 'backend', to: O, title: '{backend} returned · 26s', detail: 'Queued job sends the email after sign-up.' },
    { at: 33, kind: 'delegate', from: O, to: 'qa', title: 'Assigned to {qa}', detail: 'Check timing and duplicate sends.' },
    { at: 38, kind: 'tool', to: 'qa', title: '{qa} runs the tests', detail: 'run_tests jobs/welcome.spec.ts → passed.' },
    { at: 45, kind: 'result', from: 'qa', to: O, title: '{qa} approved · 12s', detail: 'Sent once, within 5 seconds.' },
  ],
  outcome: 'A background job that sends one welcome email per new user, tested for timing and duplicates.',
},
```

## The rules

- **Roles:** `frontend`, `backend` and `qa`. Write `{frontend}`, `{backend}` or `{qa}` in any text and it becomes the specialist's current name. `O` means the orchestrator.
- **`at`** is mission time in seconds. Keep it increasing; the timeline shows it as `42s` or `1:05`, and playback waits longer between events that are further apart.
- **Kinds** and what they do in the office:

  | kind | Use for | Effect |
  |---|---|---|
  | `delegate` | Orchestrator assigns work (`from: O, to: role`) | Mint arrow; specialist becomes *Assigned* |
  | `tool` | A specialist works (`to: role`) | Specialist becomes *Working* |
  | `working` | One specialist hands something to another (`from: role, to: role`) | Violet arrow; receiver becomes *Working* |
  | `result` | A specialist reports back (`from: role, to: O`) | Amber arrow; specialist becomes *Complete* |

- Every specialist in `roles` should end with a `result`, so it finishes *Complete*.
- For a QA fix round, give QA a result titled `{qa}: changes requested`, delegate the fix, then re-test. The dropdown then shows *Includes a QA fix round*.
- The request, plan and "Mission complete" events are added for you.

Run `npm test` afterwards. `scripts/scenarios.test.mjs` checks every mission: unique ids, time order, known roles, filled-in names, and that each specialist ends in the right state. If you add a sixth mission, update the count in the first test.
