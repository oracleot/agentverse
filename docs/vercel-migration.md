# Vercel migration plan

Goal: host the frontend and the Live runtime together on Vercel for a small,
invite-only group. Each phase ends with a deployable state and a test
checkpoint, and `npm run dev` keeps working locally throughout.

The browser keeps talking to the same `/api` endpoints (`/api/session`,
`/api/runs`, `/api/runs/:id/events?after=`, and so on). Most of the work happens
behind them, so the frontend changes stay small.

Target stack: Vercel Functions (Fluid compute), Vercel Workflows for missions,
Upstash Redis (Vercel Marketplace) for sessions and access codes, and Vercel
Blob for uploaded workspaces.

## Decisions

- **Access:** one access code per person. You hand them out and can revoke
  them.
- **Model costs:** each person brings their own key. In production there is no
  server key, so nobody can spend yours.
- **Plan:** Hobby. Each function call is capped at 300 seconds. Workflow steps
  must each fit inside that (one model call times out at 120 seconds), and
  nothing may rely on Pro-only features. Hobby is for non-commercial use.
- **Tools:** kept. Workspace folders, approvals and `run_tests` all work when
  hosted.

## Phase 0 — Project setup

- [x] Create the Vercel project from the GitHub repo. Use the Vite framework
      preset, output to `dist`, and Node 24.
- [x] Install Upstash Redis from the Marketplace and link it to Production,
      Preview and Development.
- [x] Create a Blob store.
- [x] Confirm that Workflows, Upstash's free tier and Blob are all available on
      Hobby, and note each one's free limits.
- [ ] Set the server environment variables in Vercel (when Phases 2 and 3
      first need them):
      - `AGENTVERSE_ALLOWED_ORIGINS`
      - a key-encryption secret
      Leave out `OPENAI_API_KEY` and `OPENROUTER_API_KEY`, because people bring
      their own keys. Never use `VITE_` names for these.
- [x] Run `vercel env pull .env.local` so local development can reach the
      same Redis. Don't pull into `.env`: that would overwrite your local
      provider keys. Phase 2 makes `npm run dev` read `.env.local` as well.
      Git ignores both files.

**Test:** the project exists, the integrations show in the dashboard, and
`vercel env pull` writes the variables locally.

## Phase 1 — Frontend only

- [x] Add `vercel.json`: keep `/api/*` for functions, and send every other path
      to `/index.html`.
- [x] Copy the user guide, and the guides it links to, into `dist/docs` at
      build time (a small plugin in `vite.config.ts`), so `/docs/user-guide.md`
      resolves once deployed.
- [x] Make Live's "runtime unavailable" message say "hosted runtime" rather
      than "Start the app with npm run dev" when not on localhost.

Checked locally: the build passes, all 129 tests pass, and the built app
(served at `hosted.localhost`) shows the hosted message in Live and serves the
guide.

**Test (preview deploy):** Learn and Simulate work end to end, refreshing loads the
app (the app has no URL routes yet; the fallback only stops a stray path such as
`/live` from showing Vercel's 404), the 3D office renders, the guide link opens, and Live fails
cleanly with a clear message.

## Phase 2 — Shared state and the API function

- [x] Add a store interface (`server/store.ts`): in memory for tests and for
      `npm run dev` without Redis, and Upstash Redis when `KV_REST_API_URL` and
      `KV_REST_API_TOKEN` are set. It uses `@upstash/redis` over REST and
      ignores `KV_URL`, `REDIS_URL` and the read-only token. Every key starts
      with `agentverse:<VERCEL_ENV or local>:`, so production, previews and
      local development never share data.
- [x] Move sessions and CSRF tokens out of the `Map` in `server/app.ts` and
      into the store, with a 24-hour expiry. Uploaded workspaces stay in this
      process until Phase 5.
- [x] Read allowed origins from the environment (`hostedOrigins` in
      `server/config.ts`). Each deployment accepts only its own Vercel URLs
      (the deployment, the branch alias and the production domain), plus any
      `https://` origins in `AGENTVERSE_ALLOWED_ORIGINS`, which is only needed
      for custom domains. Previews stay behind Vercel Deployment Protection.
- [x] Serve the runtime as a Vercel function through standalone Nitro
      (`nitro.config.ts`). `/api/**` goes to `server/vercel.ts`, which calls
      the same Node handler. Vite's `dist` is served as static files, unknown
      paths load `index.html`, and `/docs/*.md` is sent as plain text.
      `vercel.json` runs `npm run build:vercel`. Nitro is what the Workflow
      SDK builds with, so Phase 4 adds to this setup instead of replacing it.
      `server/index.ts` stays as the local server; `server/setup.ts` builds the
      runtime for both.
- [x] Mark the session cookie `Secure` when served over HTTPS.
- [x] Keep keys entered in the app encrypted (AES-256-GCM, `server/seal.ts`)
      in the session record. `AGENTVERSE_SECRET` is required when hosted. A key
      sealed under an older secret is forgotten. Decrypting only inside the
      model step comes with Phase 4.
- [x] `npm run dev` and `npm run dev:server` also read `.env.local`, so local
      development uses the same Redis (under `local` keys).
- [ ] Set `AGENTVERSE_SECRET` in Vercel for Production and Preview: 32 or more
      random characters, for example from `openssl rand -hex 32`.

Checked locally: 134 tests pass (5 new). The Nitro build, run against the real
Redis with a test host, reused sessions, listed models, stored the key sealed,
and refused other origins and hosts. `npm run dev` still works.

**Test (preview deploy):** `/api/session` survives repeated reloads (proving
the state is shared), Live shows "Setup required" with **Use your key** instead
of "runtime unavailable", `/api/models` lists models, a request from another
origin gets 403, and entering a key turns Live to Ready.

## Phase 3 — Access codes

- [x] Add a gate, on whenever the runtime is hosted (locally with
      `AGENTVERSE_REQUIRE_ACCESS=1`). `GET /api/session` reports
      `access: required`, `POST /api/access` takes a code, and every other
      `/api` route returns 401 until a code is entered. The code is checked on
      every request, so revoking it or letting it expire takes effect
      immediately.
- [x] Add an access screen (`AccessDialog`) that opens when Live is locked, in
      both interfaces. Learn and Simulate stay open.
- [x] Store codes in Redis as SHA-256 hashes, each with an id, a label (who it
      is for), a creation date, an optional expiry, a daily mission allowance
      and a revoked flag (`server/access.ts`). Codes look like
      `AV-XXXX-XXXX-XXXX-XXXX` (80 random bits). Case, spaces and dashes are
      ignored. No hashing secret is needed.
- [x] Add `npm run access -- create|list|revoke` (`scripts/access.mjs`), which
      uses the Redis credentials in `.env.local`. `--env` picks production
      (the default), preview or local. A new code is printed only once.
- [x] Add per-code limits: one running mission at a time, and a daily allowance
      (20 by default, set with `--missions`) that resets at midnight UTC.
- [x] Throttle wrong codes: 10 per IP address per 15 minutes, counted in
      Redis.

Checked locally: 137 tests pass (3 new for access). In the browser with the
gate on, Live opened the access dialog, a wrong code was refused, the right
code in lowercase unlocked Live to Ready, and after revoking the code a reload
locked it again.

**Test (preview deploy):** create a code with
`npm run access -- create "Me" --env preview`. Live asks for it, a wrong code
is refused, the right one unlocks Live and survives a reload, and
`npm run access -- revoke Me --env preview` locks Live again on the next
reload.

## Phase 4 — Missions as Vercel Workflows (no tools yet)

- [x] Add the `workflow` package with its Nitro module (`workflow/nitro` in
      `nitro.config.ts`). The Vite plugin route would have needed Vite 7 or
      later, so it isn't used.
- [x] Run `orchestrate` unchanged inside a workflow (`workflows/mission.ts`).
      Each model call is a step, so no single function call outlives Hobby's
      300 seconds (one call is capped at 120 seconds, with at most one retry).
      Tool helpers are now passed into `orchestrate` instead of imported,
      because workflow code cannot load Node modules.
- [x] Steps write trace events to the run's stream (one chunk per event) and
      drafts to a `drafts` stream. Workflow code can't write to streams, so
      events wait until the next step, and the final step writes the rest and
      closes the streams.
- [x] Model errors come back from a step as values, so a failed call is never
      retried and billed twice.
- [x] The API key never enters the workflow, whose inputs are stored. Each model
      step loads the session's sealed key from Redis and decrypts it there.
- [x] `server/missions.ts` keeps a mission record in Redis (owner, input,
      state, workflow id) for 2 days, so any instance can find, stream or
      cancel it. Hosted `GET /api/runs/:id` returns the record.
- [x] The events endpoint reads from the `after` cursor. Parallel steps can
      write events out of order, so it holds them until the gap fills. Drafts
      already written are folded into each agent's current text, so a reload
      shows the draft so far. Streams end after 240 seconds with
      `event: retry`, and the browser reconnects automatically.
- [x] Cancel stops the workflow. A cancelled or failed run can't write its own
      end event, so the record stores one and streams send it last. Model calls
      already in flight still finish, and are billed.
- [x] The 10-minute mission limit runs inside the workflow (a `sleep` race).
- [x] Replace the single-mission-per-server lock with one running mission per
      session and per access code.
- [x] Local development is unchanged: `npm run dev` still runs missions in
      memory with `RunManager`. The workflow path is used when hosted, and can
      be tried locally with `npx nitro dev` and the hosted variables.
- [x] Hosted missions have no workspace tools yet; a chosen folder is ignored.
      That's Phase 5 (done there).

Checked locally under `nitro dev`, with Redis, an access code and a real
OpenRouter key:
- A mission ran end to end: plan, two specialists in parallel, review,
  complete. Drafts streamed live.
- A second start while it ran was refused.
- Reconnecting from event 3 resumed in the right place.
- Cancelling mid-mission ended both the live and a reopened stream with
  "Mission cancelled", and no further steps ran.
- 138 tests pass (1 new for the hosted routes).

**Test (preview deploy):**
- Run a three-specialist mission without tools. Watch drafts stream, then
  reload partway through and confirm it resumes.
- Cancel a second mission.
- Let a third run past 5 minutes (past Hobby's request limit). The stream
  reconnects every 4 minutes without a visible break.

## Phase 5 — Workspaces and approvals

- [x] Upload a chosen folder straight from the browser to Blob. When the
      session reports `upload: 'blob'`, the browser sends the folder as one JSON
      file with `uploadPresigned` (`@vercel/blob/client`, loaded only then).
      `POST /api/workspace/upload` signs a URL that allows one PUT of JSON to
      `uploads/<random UUID>.json` within 10 minutes, and records which session
      asked. `PUT /api/workspace { name, upload }` then checks the upload with
      the same rules as locally (`cleanWorkspace` in `shared/workspace.ts`) and
      keeps the result as `workspaces/<id>.json`. The session record holds it,
      so any instance sees it.
- [x] For each mission, copy the workspace into a run-owned Blob prefix
      (`runs/<runId>/base.json`). Tool calls are steps (`useTool` in
      `workflows/mission.ts`): each one materialises the run's files in this
      instance's `/tmp` (the base once per instance, then any written files
      whose ETag changed), runs the tool there, and saves a write tool's files
      to `runs/<runId>/files/`. Tool definitions moved to
      `server/toolspecs.ts`, which imports no Node modules, so the workflow can
      use them. Blob failures throw and the step retries; tool errors come back
      as values.
- [x] Turn approvals into workflow hooks (`approvalToken`). The workflow writes
      the approval event, then races the hook against a 5-minute `sleep`, and
      disposes the hook either way. The approvals endpoint resumes it after
      checking that the hook belongs to this mission's workflow; a late answer
      gets 404.
- [x] Bundle the QuickJS `.wasm` file with the function. Nitro bundled the
      engine without its `.wasm`, which it loads from beside its own module, so
      `traceDeps` in `nitro.config.ts` keeps the package as a traced dependency.
      `run_tests` works in a workflow step.
- [x] Clean up. A mission deletes its run files when it finishes, and cancel
      deletes them too. Replacing or removing a workspace deletes the old one.
      At most once an hour, `GET /api/session` sweeps uploads never accepted,
      workspaces whose session has expired (`workspace:<id>` in Redis lasts as
      long as the session), and files of runs that are no longer running.
- [x] Authenticate with Blob using `BLOB_STORE_ID` and `VERCEL_OIDC_TOKEN`:
      `@vercel/blob` 2.8.1 supports this, with no `BLOB_READ_WRITE_TOKEN`
      needed. Locally, the OIDC token expires after about 12 hours: run
      `npx vercel env pull .env.local` again to refresh it.
- [x] Building missions get the 30-minute deadline when hosted too, as they do
      locally, since approvals wait on the user.

Checked locally under `nitro dev`, with the real Redis, Blob store (OIDC) and
an OpenRouter key:
- A 4.47 MB folder went from a presigned upload to an accepted workspace.
- A building mission ran `run_tests` (1 failed), then three write approvals:
  - the approved fix was written;
  - the declined one was reported as declined;
  - the third was declined automatically after 5 minutes, across a stream
    reconnect.
- `run_tests` then passed, and the mission completed.
- A late answer to an approval got 404.
- The run's Blob files were gone afterwards, and removing the workspace
  deleted it.
- 139 tests pass (1 new for the hosted workspace and approval routes).

Locally everything runs in one process, so a file written on one instance and
read on another is only exercised on Vercel.

**Test:** upload a folder larger than 4.5 MB, then run a build mission:
- approve one write and decline another
- let one approval time out
- run the tests in the sandbox
- download the result as a zip

## Phase 6 — Hardening and release

- [x] Add a general per-IP request limit on `/api/*`, using Redis counters:
      120 requests a minute per address (`requestLimit` in `server/app.ts`),
      answered with 429 and `Retry-After: 60`. On only when hosted.
- [x] Check that logs and workflow run data never contain keys. The runtime
      logs only configuration and sweep error messages. Model errors, results
      and drafts are redacted inside the step. The key is decrypted only inside
      the model step and never returned or passed to another step. Workflow
      inputs hold the session ID (`owner`) and the mission. Run payloads are
      end-to-end encrypted by Vercel. Hook tokens, which are unencrypted
      metadata, carry only the run ID and call ID.
- [x] Set workflow data retention to the shortest you need. Kept the Hobby
      default: payloads readable for a day after a run ends. The experimental
      `experimental_retention: 0` would make a finished mission's stream
      unreadable at once, so a reloaded page could not reopen it. Mission
      records now last a day too (they lasted two), so the app never offers a
      trace whose stream has expired.
- [x] Update `docs/deployment.md` (rewritten for Vercel), `.env.example`,
      `README.md`, `docs/tracker.md`, `docs/user-guide.md`,
      `docs/live-runtime.md` and `CHANGELOG.md`. The workspace note in Live no
      longer says hosted folders stay in a local runtime.

**Test (production):** a full Live mission with your own key entered in the
app, an
irrelevant specialist staying idle, a provider error (bad key), closing the tab
during a mission and returning, and a revoked code.
