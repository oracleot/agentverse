# Deploying AgentVerse on Vercel

AgentVerse runs on Vercel as one project: the React app as static files, and the
Live runtime as a function behind `/api`. It is set up for a small, invite-only
group. Each person has their own access code and brings their own OpenAI or
OpenRouter key. The project works on the Hobby plan (non-commercial use).

For running AgentVerse on your own computer, see the [README](../README.md) and
the [Live runtime guide](live-runtime.md). How the hosted runtime was built,
phase by phase, is recorded in [the migration plan](vercel-migration.md).

## How it fits together

| Part | Where it runs |
| --- | --- |
| The app (`dist`) | Static files, served by Nitro's Vercel output. Unknown paths load `index.html`; `/docs/*.md` is served as plain text. |
| The runtime (`server/vercel.ts`) | One Node function for `/api/**`. It calls the same handler as the local runtime (`server/app.ts`). |
| Live missions (`workflows/mission.ts`) | Vercel Workflows. Each model call and tool call is a step, so no function call runs longer than Hobby's 300 seconds. |
| Sessions, access codes, mission records | Upstash Redis (Vercel Marketplace), under `agentverse:<production\|preview\|local>:` keys. |
| Uploaded folders and mission copies | A private Vercel Blob store. |

`vercel.json` runs `npm run build:vercel`, which builds the app with Vite and
then the Vercel output with Nitro (`nitro.config.ts`).

## Set up a project

1. Create a Vercel project from the GitHub repository and use Node.js 24.
2. Add **Upstash Redis** from the Vercel Marketplace and connect it to
   Production, Preview and Development. It provides `KV_REST_API_URL` and
   `KV_REST_API_TOKEN`.
3. Create a **Blob** store with private access and connect it to the project.
   It provides `BLOB_STORE_ID`. The runtime signs in with the function's
   `VERCEL_OIDC_TOKEN`, so it needs no `BLOB_READ_WRITE_TOKEN`.
4. Set `AGENTVERSE_SECRET` for Production and Preview, marked **Sensitive**:
   at least 32 random characters, for example from `openssl rand -hex 32`. It
   encrypts the keys people enter in the app. If you change it, everyone has to
   enter their key again.
5. Optional: set `AGENTVERSE_ALLOWED_ORIGINS` to a comma-separated list of
   `https://` origins, such as a custom domain. Each deployment already accepts
   its own Vercel URLs (the deployment, its branch alias and the production
   domain).

Don't set `OPENAI_API_KEY` or `OPENROUTER_API_KEY` in Vercel. Without them,
nobody can spend your provider credit: each person enters their own key in the
app. Never put a secret in a `VITE_` variable, because Vite builds those into
the browser code.

Pushing a branch creates a preview deployment, and `main` deploys to
production. Previews stay behind Vercel Deployment Protection.

## Access codes

Live needs an access code when hosted. Learn and Simulate work without one.

```bash
npm run access -- create "Ada" --env production
npm run access -- list --env production
npm run access -- revoke "Ada" --env production
```

The command uses the Redis credentials in `.env.local` (see below).
- `--env` chooses `production` (the default), `preview` or `local`.
- `--missions` sets a code's daily allowance (20 by default). The allowance
  resets at midnight UTC.

A new code is printed once and only its hash is kept, so send it to the person
privately straight away. A revoked or expired code stops working on its next
request.

## Limits

| Limit | Value |
| --- | --- |
| Missions running at once | One per access code, and one per browser session |
| Missions per access code | 20 a day by default (`--missions`) |
| Requests per address | 120 a minute on `/api` |
| Wrong access codes | 10 per address in 15 minutes |
| Mission deadline | 10 minutes; 30 minutes when a specialist can write files |
| Unanswered approval | Declined after 5 minutes |
| Uploaded folder | 2,000 text files and 20 MB, uploaded straight to Blob |
| Live stream | Ends every 4 minutes; the browser reconnects automatically |

## What is kept, and for how long

| Data | Where | Kept |
| --- | --- | --- |
| Session (with the entered key, encrypted with `AGENTVERSE_SECRET`) | Redis | A day after the browser last connected |
| Uploaded folder | Blob, `workspaces/` | As long as its session, or until replaced or removed |
| A mission's copy of the folder, and the files it wrote | Blob, `runs/<id>/` | Until the mission ends |
| Mission record | Redis | A day after the mission ends |
| Workflow run data: inputs, step data and the trace stream | Vercel Workflows, encrypted | Readable for a day after the run ends (Hobby); Vercel deletes it within 66 days |

At most once an hour, connecting to the runtime also deletes what nothing uses
any more: uploads that were never accepted, folders whose session expired, and
files of missions that ended without cleaning up (for example after a
cancellation).

Workflow data keeps the Hobby default, the shortest that still lets a reloaded
page reopen a finished mission's trace. The SDK's experimental
`experimental_retention: 0` would delete it as soon as a mission ends, but then
a finished mission could not be reopened.

Model calls set `store: false`, so the provider does not keep the conversation
either. Files the agents read are sent to the provider as part of it.

## Local development against the hosted services

Pull the project's development variables into `.env.local`, not `.env`, so
your own provider keys in `.env` stay:

```bash
npx vercel env pull .env.local
```

`npm run dev` reads both files. With the Redis variables present, the local
runtime keeps sessions in Redis under `local` keys. It still runs missions in
memory and keeps folders on disk. The local `VERCEL_OIDC_TOKEN` expires after
about 12 hours. Run the command again when Blob calls start failing.

To try the hosted path (workflows, Blob and access codes) on your computer:

```bash
set -a; . ./.env; . ./.env.local; set +a
AGENTVERSE_SECRET=$(openssl rand -hex 32) AGENTVERSE_ALLOWED_ORIGINS=https://agentverse.test npx nitro dev --port 3999
```

Then call it with `Host: agentverse.test` and `Origin: https://agentverse.test`
headers. The session cookie is `Secure`, so send it back explicitly in a
`Cookie` header. Create a code with `--env local`. Workflow state is kept in
`.workflow-data/`.

## Checking a deployment

- Build status: the commit's status on GitHub, or the Vercel dashboard.
- Protected previews: `npx vercel curl /api/session --deployment <url>` gets
  past Deployment Protection.
- Missions: open the project's **Observability → Workflows** in Vercel to see
  each run's steps.
- Logs: the function's runtime logs. The runtime never logs keys. Trace events
  and drafts have the session's key and common key patterns redacted.

The Vercel build checks types and builds, but doesn't run the tests, so run
`npm test` before pushing.
