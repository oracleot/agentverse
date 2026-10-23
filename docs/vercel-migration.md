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
      - a code-hashing secret
      Leave out `OPENAI_API_KEY` and `OPENROUTER_API_KEY`, because people bring
      their own keys. Never use `VITE_` names for these.
- [ ] Run `vercel env pull .env.local` so local development can reach the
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

**Test (preview deploy):** Learn and Simulate work end to end, deep links and
refreshes load, the 3D office renders, the guide link opens, and Live fails
cleanly with a clear message.

## Phase 2 — Shared state and the API function

- [ ] Add a small store interface (sessions, runs index, access codes) with an
      in-memory version for tests and `npm run dev`, and a Redis version for
      Vercel.
- [ ] Move sessions and CSRF tokens out of the `Map` in `server/app.ts` and
      into the store, with a 24-hour expiry.
- [ ] Connect over REST with `@upstash/redis`, using `KV_REST_API_URL` and
      `KV_REST_API_TOKEN` (the names the Marketplace integration adds). Ignore
      `KV_URL`, `REDIS_URL` and the read-only token. Start every key with
      `agentverse:<VERCEL_ENV or local>:` so production, preview and local
      development never share data.
- [ ] Read allowed hosts and origins from the environment. Accept `https://`
      origins. Decide how preview URLs are handled (default: allowed only
      behind Vercel Deployment Protection).
- [ ] Add `api/[...path].ts`, which wraps `createApp` in a Vercel Node function.
      `server/index.ts` stays as the local server.
- [ ] Mark the session cookie `Secure` when served over HTTPS.
- [ ] Keep keys entered in the app encrypted (AES-GCM, with the secret from the
      environment) in the session record, and expire them with it. Only
      decrypt a key inside the step that calls the model.

**Test:** `npm test` passes. On a preview deploy, `/api/session` survives
repeated reloads (proving the state is shared), `/api/models` lists models, and
a request from another origin gets 403.

## Phase 3 — Access codes

- [ ] Add a gate. Without a valid code, `/api/session` returns "access code
      required", and every other `/api` route returns 401.
- [ ] Add an access screen to the frontend that runs before Live (Learn and
      Simulate can stay open).
- [ ] Store codes hashed in Redis, each with a label (who it is for), a
      creation date, an optional expiry, and a revoked flag.
- [ ] Add `scripts/access.mjs` to create, list and revoke codes. It prints a new
      code once.
- [ ] Add per-code limits: one running mission, and a daily mission count that
      protects the free-tier quotas.
- [ ] Rate-limit failed code attempts by IP, using counters in Redis (no
      Pro-only features needed).

**Test:** with no code, Live is locked. A valid code unlocks it, a revoked code
locks that person out on their next request, and repeated wrong guesses are
throttled.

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
