import { parseLiveDraft, parseLiveEvent, parseRunInput, type LiveDraft, type LiveEvent, type RunInput } from '../shared/trace.ts'
import type { Provider } from '../shared/providers.ts'
import type { WorkspaceFile, WorkspaceInfo } from '../shared/workspace.ts'

/**
 * `byok` is true while this session uses a key entered in the app; `keyEntry` says whether the runtime accepts one. `workspace` is the folder chosen for tools, if any.
 * `access` is set when the runtime needs an access code (hosted): `required` until one is entered, then `granted`, with `accessLabel` naming whose code it is.
 * `upload: 'blob'` means a chosen folder goes straight to Blob storage (hosted), rather than in the request.
 */
export type RuntimeSession = { csrf: string; configured: boolean; model: string; provider: Provider; byok?: boolean; keyEntry?: boolean; workspace?: WorkspaceInfo | null; access?: 'required' | 'granted'; accessLabel?: string; upload?: 'blob' }

/** True when the app is served from this computer by `npm run dev` or `npm run preview`, rather than hosted. */
export const localRuntime = typeof location !== 'undefined' && ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)
/** What to show when the runtime cannot be reached: how to start it locally, or that the hosted one is down. */
export const runtimeUnavailable = localRuntime ? 'Local runtime unavailable. Start the app with npm run dev.' : 'The hosted runtime is unavailable. Learn and Simulate still work; try Live again later.'

export class RuntimeError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

async function jsonRequest<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, { credentials: 'same-origin', ...options })
  let data: Record<string, unknown>
  try { data = await response.json() } catch { throw new Error(runtimeUnavailable) }
  if (!response.ok) throw new RuntimeError(typeof data.error === 'string' ? data.error : 'The runtime request failed.', response.status)
  return data as T
}

export function connectRuntime(signal?: AbortSignal) {
  return jsonRequest<RuntimeSession>('/api/session', { signal })
}

export function createRun(input: RunInput, session: RuntimeSession, runId: string, signal: AbortSignal) {
  return jsonRequest<{ runId: string }>('/api/runs', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': session.csrf, 'X-Run-ID': runId }, body: JSON.stringify(input), signal })
}

/** A mission this session started, with the input it ran, so a reloaded page can show it again. */
export async function getRun(runId: string, signal?: AbortSignal) {
  const run = await jsonRequest<{ runId: string; input: unknown }>(`/api/runs/${encodeURIComponent(runId)}`, { signal })
  return { runId: run.runId, input: parseRunInput(run.input) }
}

/** Enters an access code for this session. */
export function enterAccessCode(code: string, session: RuntimeSession) {
  return jsonRequest<RuntimeSession>('/api/access', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': session.csrf }, body: JSON.stringify({ code }) })
}

/** Sends a key to the local runtime, which keeps it in memory for this session only. */
export function saveKey(provider: Provider, apiKey: string, session: RuntimeSession) {
  return jsonRequest<RuntimeSession>('/api/key', { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': session.csrf }, body: JSON.stringify({ provider, apiKey }) })
}

/**
 * Uploads a chosen folder's text files; the runtime keeps them for this session only. The hosted runtime has the
 * browser send them straight to its private Blob store, with a URL it signs for this one upload, since a request
 * to it is limited to 4.5 MB; the folder is then named to the runtime, which checks it.
 */
export async function uploadWorkspace(name: string, files: WorkspaceFile[], session: RuntimeSession) {
  const headers = { 'Content-Type': 'application/json', 'X-CSRF-Token': session.csrf }
  if (session.upload !== 'blob') return jsonRequest<RuntimeSession>('/api/workspace', { method: 'PUT', headers, body: JSON.stringify({ name, files }) })
  const { uploadPresigned } = await import('@vercel/blob/client')
  const upload = crypto.randomUUID()
  try {
    await uploadPresigned(`uploads/${upload}.json`, new Blob([JSON.stringify({ files })], { type: 'application/json' }), { access: 'private', contentType: 'application/json', handleUploadUrl: '/api/workspace/upload', headers: { 'X-CSRF-Token': session.csrf } })
  } catch {
    throw new Error('The folder could not be uploaded. Check your connection and try again.')
  }
  return jsonRequest<RuntimeSession>('/api/workspace', { method: 'PUT', headers, body: JSON.stringify({ name, upload }) })
}

export function clearWorkspace(session: RuntimeSession) {
  return jsonRequest<RuntimeSession>('/api/workspace', { method: 'DELETE', headers: { 'X-CSRF-Token': session.csrf } })
}

export function clearKey(session: RuntimeSession) {
  return jsonRequest<RuntimeSession>('/api/key', { method: 'DELETE', headers: { 'X-CSRF-Token': session.csrf } })
}

export function answerApproval(runId: string, callId: string, approved: boolean, session: RuntimeSession) {
  return jsonRequest(`/api/runs/${encodeURIComponent(runId)}/approvals/${encodeURIComponent(callId)}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': session.csrf }, body: JSON.stringify({ approved }) })
}

export function cancelRun(runId: string, session: RuntimeSession) {
  return jsonRequest(`/api/runs/${encodeURIComponent(runId)}`, { method: 'DELETE', headers: { 'X-CSRF-Token': session.csrf } })
}

/** The runtime sends a heartbeat every 15 seconds; this long without any data means the connection silently died (a proxy can hold it open). */
export const streamIdleLimit = 45_000

/** `onDraft` receives streamed text, sent as `event: draft` frames beside the numbered trace events. */
export type StreamOptions = { idleLimit?: number; onDraft?: (draft: LiveDraft) => void }

/** Resolves `retry` when the runtime ended the stream on purpose (the hosted one does every few minutes) and the caller should reconnect at once. */
export async function readEventStream(body: ReadableStream<Uint8Array>, runId: string, after: number, onEvent: (event: LiveEvent) => void, signal: AbortSignal, { idleLimit = streamIdleLimit, onDraft }: StreamOptions = {}): Promise<'retry' | undefined> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let pending = ''
  let sequence = after
  let retry = false
  const abort = () => { void reader.cancel().catch(() => {}) }
  signal.addEventListener('abort', abort, { once: true })
  try {
    signal.throwIfAborted()
    while (true) {
      let timer: ReturnType<typeof setTimeout> | undefined
      const quiet = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('The live stream went quiet. Reconnect to recover the mission; it may still be running.')), idleLimit) })
      const chunk = await Promise.race([reader.read(), quiet]).finally(() => clearTimeout(timer))
      signal.throwIfAborted()
      pending += decoder.decode(chunk.value, { stream: !chunk.done })
      pending = pending.replace(/\r\n/g, '\n')
      let boundary = pending.indexOf('\n\n')
      while (boundary >= 0) {
        const frame = pending.slice(0, boundary)
        pending = pending.slice(boundary + 2)
        const data = frame.split('\n').filter(line => line.startsWith('data:')).map(line => line.slice(5).trimStart()).join('\n')
        if (frame.split('\n').includes('event: retry')) retry = true
        else if (data && frame.split('\n').includes('event: draft')) onDraft?.(parseLiveDraft(JSON.parse(data)))
        else if (data) {
          const event = parseLiveEvent(JSON.parse(data))
          if (event.runId !== runId || event.sequence !== sequence + 1) throw new Error('The runtime trace has a gap or belongs to a different mission. Reconnect to recover it.')
          sequence = event.sequence
          onEvent(event)
        }
        boundary = pending.indexOf('\n\n')
      }
      // Approval events carry up to 100,000 characters of proposed files.
      if (pending.length > 600_000) throw new Error('Runtime event exceeded the supported size.')
      if (chunk.done) {
        if (pending.trim() && !pending.trim().startsWith(':')) throw new Error('The runtime stream ended with an incomplete event.')
        break
      }
    }
    return retry ? 'retry' : undefined
  } finally {
    signal.removeEventListener('abort', abort)
    await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}

export async function streamRun(runId: string, after: number, onEvent: (event: LiveEvent) => void, signal: AbortSignal, onDraft?: (draft: LiveDraft) => void) {
  const response = await fetch(`/api/runs/${encodeURIComponent(runId)}/events?after=${after}`, { credentials: 'same-origin', headers: { Accept: 'text/event-stream' }, signal })
  if (!response.ok || !response.body || !response.headers.get('content-type')?.includes('text/event-stream')) throw new RuntimeError(response.status === 404 ? 'This trace is no longer in the runtime. It may have restarted.' : 'The live stream is unavailable. Reconnect to recover the trace.', response.status)
  return readEventStream(response.body, runId, after, onEvent, signal, { onDraft })
}
