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

- [ ] Add the `workflow` package (follow the Workflow SDK's Vite guide).
- [ ] Turn `orchestrate` into a workflow. Each model call becomes a step, and
      the plan, fix rounds and final review become workflow logic.
- [ ] Write trace events and drafts to the run's stream (`getWritable`). The
      events endpoint reads from the `after` cursor
      (`getReadable({ startIndex })`).
- [ ] Store a run's owner, input and state in Redis, so `GET /api/runs/:id` and
      reloads work.
- [ ] Cancel: `DELETE /api/runs/:id` cancels the workflow run. Enforce the
      10-minute and 30-minute mission limits inside the workflow.
- [ ] Never pass API keys as workflow inputs (team owners can read run data).
      Each step loads the session's encrypted key from Redis by session ID.
- [ ] Remove the single-mission-per-server lock. Replace it with one running
      mission per access code.

**Test:** run a three-specialist mission without tools on a preview deploy.
Watch the stream, reload partway through and confirm it resumes, cancel a
second mission, and let a third run longer than 5 minutes (past the Hobby
request limit).

## Phase 5 — Workspaces and approvals

- [ ] Upload a chosen folder straight from the browser to Blob (a client upload
      with a token from `/api/workspace`). This gets past the 4.5 MB request
      limit.
- [ ] For each mission, copy the workspace into a run-owned Blob prefix. A step
      that runs tools materialises the files it needs in `/tmp`, then writes any
      changes back.
- [ ] Turn approvals into workflow hooks. The approvals endpoint resumes the
      hook. Unanswered approvals are still declined after 5 minutes.
- [ ] Confirm the QuickJS `.wasm` file is bundled with the function (add
      `includeFiles` if not), and that `run_tests` works.
- [ ] Clean up: delete Blob files when a session or run expires.
- [ ] The Blob store is private and provides `BLOB_STORE_ID`, with no
      `BLOB_READ_WRITE_TOKEN` pulled. Authenticate with the store ID and
      `VERCEL_OIDC_TOKEN` (check what the current `@vercel/blob` expects).
      Locally, the OIDC token expires after about 12 hours: run
      `npx vercel env pull .env.local` again to refresh it.

**Test:** upload a folder larger than 4.5 MB, then run a build mission:
- approve one write and decline another
- let one approval time out
- run the tests in the sandbox
- download the result as a zip

## Phase 6 — Hardening and release

- [ ] Add a general per-IP request limit on `/api/*`, using Redis counters.
- [ ] Check that logs and workflow run data never contain keys (the redactor
      already covers trace events).
- [ ] Set workflow data retention to the shortest you need.
- [ ] Update `docs/deployment.md`, `.env.example`, `README.md` and
      `docs/tracker.md`.

**Test (production):** a full Live mission with your own key entered in the
app, an
irrelevant specialist staying idle, a provider error (bad key), closing the tab
during a mission and returning, and a revoked code.
