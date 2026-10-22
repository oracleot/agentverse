# GitHub and deployment preparation

## First push

Use Node.js 24 (`nvm use` if you use nvm) and install dependencies from the
committed lockfile:

```bash
npm ci
npm test
npm run build
```

Commit the source, documentation, `.env.example`, `.nvmrc`, `package.json`, and
`package-lock.json`. The ignore rules exclude local credentials (`.env` and
`.env.*`, except `.env.example`), dependencies, build output, TypeScript build
metadata, logs, coverage, local files, and Vercel project metadata.

This folder does not yet have Git metadata. For a new, empty GitHub repository:

```bash
git init -b main
git add .
git diff --cached --stat
git diff --cached --name-only
```

Review the staged file list before committing. It must not include `.env`,
`node_modules`, or `dist`. Then commit and connect your actual repository URL:

```bash
git commit -m "Initial AgentVerse Studio project"
git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPOSITORY.git
git push -u origin main
```

If the GitHub repository already contains commits, clone it separately and bring
these project files into that checkout rather than overwriting its history.

## Current deployment status

The React/Vite frontend builds to `dist`. Guided lessons and scripted simulations
run in the browser. Live AI missions require the Node backend. The development
and preview commands provide a local `/api` proxy; a deployed static frontend
does not include that proxy or start the backend.

The backend currently binds to loopback, accepts local HTTP origins only, and
keeps sessions, runs, and event listeners in memory. It supports one active
mission and retains up to 20 traces until restart. Session cookies identify a
browser but do not restrict who can create a session and spend provider credits.

## Next step: Vercel

Hosting the frontend and backend together on Vercel requires an adaptation before
the full app can be deployed:

- Expose API routes as Vercel Functions.
- Run a mission and stream its events within one request, or introduce durable
  job execution and external state to preserve reconnect/cancellation behavior.
- Remove reliance on in-memory session state across requests and support the
  deployed HTTPS origin, including deliberate handling of preview domains.
- Add access control and usage limits before offering public paid AI missions.
- Keep provider keys and model settings in server environment variables; never
  use `VITE_` variables for credentials.
- Configure function duration limits and define the behavior on timeout,
  disconnect, cancellation, and retries.
- Serve the in-app `/docs/user-guide.md` link as a public asset or change it to
  the published documentation URL. Vite does not copy the repository's `docs`
  folder into `dist` automatically.
- Verify a deployed mission end to end, including an irrelevant specialist
  staying idle, provider errors, and the chosen disconnect behavior.

The repository does not currently include Vercel API handlers or deployment
configuration. Pushing it to GitHub is separate from completing this work.

## Remaining verification

The automated suite and production build pass. Selective delegation is tested
with injected provider responses; the new routing prompt still needs a live
provider smoke test. Remaining browser checks are recorded in
[the tracker](tracker.md). The production build emits a Three.js bundle-size
warning; bundle splitting can be considered during deployment preparation.
