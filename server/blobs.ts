import type { IncomingMessage } from 'node:http'
import { mkdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { copy, del, get, issueSignedToken, list, put } from '@vercel/blob'
import { handleUploadPresigned, type HandleUploadPresignedBody } from '@vercel/blob/client'
import { cleanWorkspace, workspaceLimits, type WorkspaceFile } from '../shared/workspace.ts'
import { writeFiles } from './tools.ts'
import type { Store } from './store.ts'

/**
 * Uploaded workspaces on the hosted runtime, kept in the project's private Blob store. The SDK authenticates
 * with `BLOB_STORE_ID` and the function's `VERCEL_OIDC_TOKEN`; locally, `vercel env pull` provides both.
 *
 * - `uploads/<id>.json`: a folder as the browser sent it, straight to Blob with a presigned URL (`signUpload`),
 *   so it is not held to Vercel's 4.5 MB request limit. `acceptUpload` checks it with the same rules as the
 *   local runtime and keeps the result as
 * - `workspaces/<id>.json`: the session's workspace, `{ name, skipped, files }`. Each mission copies it to
 * - `runs/<runId>/base.json`, plus `runs/<runId>/files/<path>` for each file the mission writes.
 *
 * A tool step materialises the run's files in this instance's /tmp (`runFolder`), runs the tool there, and
 * saves what a write tool wrote back to Blob (`saveRunFiles`), so steps on any instance see the same files.
 */
export type StoredWorkspace = { id: string; name: string; files: number; skipped: number }
type Bundle = { name: string; skipped: number; files: WorkspaceFile[] }

const access = 'private' as const
/** The most an upload may be: the workspace's text plus JSON escaping. */
export const uploadBytes = Math.ceil(workspaceLimits.bytes * 1.5)
const uuid = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i
/** An upload's pathname, which the browser chooses as `uploads/<random UUID>.json`. */
const uploadPattern = /^uploads\/([\da-f-]{36})\.json$/i
/** How long a stored workspace lasts after its session last connected, as the session does. */
const keepSeconds = 86_400
const workspaceKey = (id: string) => `workspace:${id}`

async function readJson<T>(pathname: string): Promise<T | undefined> {
  const result = await get(pathname, { access, useCache: false })
  if (!result || result.statusCode !== 200) return undefined
  return JSON.parse(await new Response(result.stream).text()) as T
}

/**
 * Answers the browser's request for a presigned upload URL (`uploadPresigned` in @vercel/blob/client). The URL
 * allows one PUT of JSON to the pathname asked for, within 10 minutes; `upload:<id>` records which session asked.
 */
export async function signUpload(request: IncomingMessage, body: HandleUploadPresignedBody, store: Store, owner: string) {
  if (body?.type !== 'blob.generate-presigned-url') throw new Error('Expected a request for an upload URL.')
  return handleUploadPresigned({
    body, request,
    // Only used to check upload-completed callbacks, which this runtime never asks for and refuses above.
    webhookPublicKey: process.env.BLOB_WEBHOOK_PUBLIC_KEY || 'unused',
    getSignedToken: async pathname => {
      const id = pathname.match(uploadPattern)?.[1]
      if (!id || !uuid.test(id)) throw new Error('Invalid upload name.')
      await store.set(`upload:${id}`, owner, 3600)
      const validUntil = Date.now() + 600_000
      const limits = { maximumSizeInBytes: uploadBytes, allowedContentTypes: ['application/json'], validUntil }
      return { token: await issueSignedToken({ pathname, operations: ['put'], ...limits }), urlOptions: limits }
    },
  })
}

/**
 * Turns a session's finished upload into its workspace: checks it was this session's, keeps the files the
 * rules allow and deletes the upload. Throws a message the user can read when the folder is unusable.
 */
export async function acceptUpload(store: Store, owner: string, id: unknown, name: string): Promise<StoredWorkspace> {
  if (typeof id !== 'string' || !uuid.test(id) || await store.get(`upload:${id}`) !== owner) throw new Error('Upload the folder again.')
  const pathname = `uploads/${id}.json`
  try {
    const sent = await readJson<{ files?: unknown }>(pathname).catch(() => undefined)
    if (!sent || !Array.isArray(sent.files) || sent.files.length > workspaceLimits.files * 2) throw new Error('The upload did not finish. Choose the folder again.')
    const { kept, skipped } = cleanWorkspace(sent.files)
    if (!kept.length && sent.files.length) throw new Error('That folder has no text files the agents can read. To start a new project, choose an empty folder.')
    const bundle: Bundle = { name, skipped, files: kept }
    await put(`workspaces/${id}.json`, JSON.stringify(bundle), { access, contentType: 'application/json', addRandomSuffix: false, allowOverwrite: true })
    await store.set(workspaceKey(id), owner, keepSeconds)
    return { id, name, files: kept.length, skipped }
  } finally {
    await store.delete(`upload:${id}`)
    await del(pathname).catch(() => {})
  }
}

/** Keeps a session's workspace for as long as the session. */
export const touchWorkspace = (store: Store, owner: string, id: string) => store.set(workspaceKey(id), owner, keepSeconds)

export async function deleteWorkspace(store: Store, id: string) {
  await store.delete(workspaceKey(id))
  await del(`workspaces/${id}.json`).catch(() => {})
}

/** A run's own copy of the session's workspace, so its writes never reach the session's folder or later missions. */
export async function copyToRun(runId: string, workspaceId: string) {
  await copy(`workspaces/${workspaceId}.json`, `runs/${runId}/base.json`, { access, contentType: 'application/json', addRandomSuffix: false, allowOverwrite: true })
}

/** Written files are kept one blob each, with the path encoded so any character in it is safe in a URL. */
const writtenPrefix = (runId: string) => `runs/${runId}/files/`

/**
 * This instance's copy of a run's files. The base is downloaded once per instance; files the run has written
 * since (on any instance) are fetched again whenever their ETag changes.
 */
type Local = { root: string; base: Promise<{ name: string; files: number; skipped: number }>; etags: Map<string, string> }
const locals = new Map<string, Local>()

export async function runFolder(runId: string) {
  let local = locals.get(runId)
  if (!local) {
    const root = join(tmpdir(), `agentverse-run-${runId}`)
    const base = (async () => {
      await rm(root, { recursive: true, force: true })
      await mkdir(root, { recursive: true })
      const bundle = await readJson<Bundle>(`runs/${runId}/base.json`)
      if (!bundle) throw new Error('The mission workspace is no longer available.')
      await writeFiles(root, bundle.files)
      return { name: bundle.name, files: bundle.files.length, skipped: bundle.skipped }
    })()
    local = { root, base, etags: new Map() }
    locals.set(runId, local)
    base.catch(() => locals.delete(runId))
  }
  const info = await local.base
  const changed: WorkspaceFile[] = []
  let cursor: string | undefined
  do {
    const page = await list({ prefix: writtenPrefix(runId), cursor })
    for (const blob of page.blobs) {
      if (local.etags.get(blob.pathname) === blob.etag) continue
      const result = await get(blob.pathname, { access, useCache: false })
      if (!result || result.statusCode !== 200) continue
      changed.push({ path: decodeURIComponent(blob.pathname.slice(writtenPrefix(runId).length)), content: await new Response(result.stream).text() })
      local.etags.set(blob.pathname, blob.etag)
    }
    cursor = page.hasMore ? page.cursor : undefined
  } while (cursor)
  await writeFiles(local.root, changed)
  return { root: local.root, ...info }
}

/** Saves files a write tool wrote in this instance's copy, so other steps see them. */
export async function saveRunFiles(runId: string, files: WorkspaceFile[]) {
  const local = locals.get(runId)
  for (const file of files) {
    const saved = await put(writtenPrefix(runId) + encodeURIComponent(file.path), file.content, { access, contentType: 'text/plain; charset=utf-8', addRandomSuffix: false, allowOverwrite: true })
    local?.etags.set(saved.pathname, saved.etag)
  }
}

/** Deletes a run's files, in Blob and in this instance's /tmp. */
export async function deleteRun(runId: string) {
  const local = locals.get(runId)
  locals.delete(runId)
  if (local) await rm(local.root, { recursive: true, force: true })
  await deletePrefix(`runs/${runId}/`)
}

async function deletePrefix(prefix: string) {
  let cursor: string | undefined
  do {
    const page = await list({ prefix, cursor })
    if (page.blobs.length) await del(page.blobs.map(blob => blob.pathname))
    cursor = page.hasMore ? page.cursor : undefined
  } while (cursor)
}

/**
 * Deletes what nothing uses any more: uploads never accepted, workspaces whose session expired, and files of
 * runs that are no longer running (a mission deletes its own when it ends, unless it was cancelled or failed).
 * Runs at most once an hour, from the session route.
 */
export async function sweep(store: Store, now = Date.now()) {
  if (await store.increment('blob:sweep', 3600) > 1) return
  const stale = now - 3_600_000
  const doomed: string[] = []
  /** Each run's newest blob, so a run that has only just started is never mistaken for an abandoned one. */
  const runs = new Map<string, number>()
  let cursor: string | undefined
  do {
    const page = await list({ cursor })
    for (const blob of page.blobs) {
      const [area, name] = blob.pathname.split('/')
      if (area === 'runs') runs.set(name, Math.max(runs.get(name) ?? 0, blob.uploadedAt.getTime()))
      else if (blob.uploadedAt.getTime() > stale) continue
      else if (area === 'uploads') doomed.push(blob.pathname)
      else if (area === 'workspaces' && !await store.get(workspaceKey(name.replace(/\.json$/, '')))) doomed.push(blob.pathname)
    }
    cursor = page.hasMore ? page.cursor : undefined
  } while (cursor)
  if (doomed.length) await del(doomed)
  for (const [runId, newest] of runs) {
    const record = await store.get<{ state: string }>(`run:${runId}`)
    if (record ? record.state !== 'running' : newest < stale) await deletePrefix(`runs/${runId}/`)
  }
}
