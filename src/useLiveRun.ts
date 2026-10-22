import { useEffect, useRef, useState } from 'react'
import { terminalKinds, type LiveDraft, type LiveEvent, type RunInput } from '../shared/trace'
import { answerApproval, cancelRun, clearKey, clearWorkspace, connectRuntime, createRun, getRun, saveKey, streamRun, uploadWorkspace, RuntimeError, type RuntimeSession } from './runtime'
import type { WorkspaceFile } from '../shared/workspace'
import type { Provider } from '../shared/providers'

type LiveState = 'idle' | 'starting' | 'running' | 'complete' | 'error' | 'cancelled' | 'disconnected'

/** The mission this tab is showing, so a reload can find it again. Only the ID is kept; the trace stays in the runtime. */
const runKey = 'agentverse.live-run'
const remember = (runId: string | null) => { try { if (runId) sessionStorage.setItem(runKey, runId); else sessionStorage.removeItem(runKey) } catch { /* A reload then starts empty. */ } }
const recall = () => { try { return sessionStorage.getItem(runKey) } catch { return null } }

/** Adds a streamed draft update to the text each agent is writing. */
function applyDraft(drafts: Record<string, string>, draft: LiveDraft) {
  const next = { ...drafts }
  if (draft.done) delete next[draft.agentId]
  else next[draft.agentId] = (draft.append ? next[draft.agentId] ?? '' : '') + draft.text
  return next
}

export function useLiveRun() {
  const [session, setSession] = useState<RuntimeSession | null>(null)
  const [connection, setConnection] = useState<'checking' | 'ready' | 'setup' | 'unavailable'>('checking')
  const [state, setState] = useState<LiveState>('idle')
  const [events, setEvents] = useState<LiveEvent[]>([])
  const [error, setError] = useState('')
  const [runId, setRunId] = useState<string | null>(null)
  /** Text each agent is writing right now, by agent ID. */
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  /** The input of a mission found again after a reload, so the page can show its team. */
  const [restored, setRestored] = useState<RunInput | null>(null)
  const trace = useRef<LiveEvent[]>([])
  const active = useRef(false)
  const transport = useRef<AbortController | null>(null)

  const connect = async (signal?: AbortSignal) => {
    setConnection('checking')
    try {
      const connected = await connectRuntime(signal)
      if (signal?.aborted) return null
      setSession(connected)
      setConnection(connected.configured ? 'ready' : 'setup')
      setError('')
      return connected
    } catch (failure) {
      if (signal?.aborted) return null
      setConnection('unavailable')
      setSession(null)
      setError(failure instanceof Error ? failure.message : 'Local runtime unavailable.')
      return null
    }
  }

  useEffect(() => {
    const controller = new AbortController()
    void connect(controller.signal).then(connected => { if (connected) void restore(controller.signal) })
    return () => { controller.abort(); transport.current?.abort() }
  }, [])

  /** Shows the mission this tab was showing before a reload, if the runtime still has it. */
  const restore = async (signal: AbortSignal) => {
    const id = recall()
    if (!id || active.current) return
    try {
      const run = await getRun(id, signal)
      if (signal.aborted || active.current) return
      trace.current = []
      setEvents([])
      setRunId(run.runId)
      setRestored(run.input)
      await attach(run.runId)
    } catch (failure) {
      if (failure instanceof RuntimeError && failure.status === 404) remember(null)
    }
  }

  const attach = async (id: string) => {
    const last = trace.current.at(-1)
    if (last && terminalKinds.has(last.kind)) {
      active.current = false
      setState(last.kind as LiveState)
      return
    }
    transport.current?.abort()
    const controller = new AbortController()
    transport.current = controller
    setError('')
    setState('running')
    setDrafts({})
    active.current = true
    try {
      await streamRun(id, trace.current.length, event => {
        trace.current = [...trace.current, event]
        setEvents(trace.current)
        if (terminalKinds.has(event.kind)) {
          active.current = false
          setDrafts({})
          setState(event.kind as LiveState)
          if (event.kind === 'error') setError(event.detail)
        }
      }, controller.signal, draft => setDrafts(current => applyDraft(current, draft)))
      if (active.current && !controller.signal.aborted) throw new Error('The connection ended before a terminal event. Reconnect to recover the mission; it may still be running.')
    } catch (failure) {
      if (controller.signal.aborted) return
      const last = trace.current.at(-1)
      if (last && terminalKinds.has(last.kind)) return
      if (failure instanceof RuntimeError && failure.status === 404) {
        active.current = false
        setState('error')
        setRunId(null)
        remember(null)
        setError(failure.message)
        return
      }
      setDrafts({})
      setState('disconnected')
      setError(failure instanceof Error ? failure.message : 'The live connection was lost. Reconnect to recover it.')
    }
  }

  const start = async (input: RunInput) => {
    if (active.current) return
    active.current = true
    setState('starting')
    setError('')
    trace.current = []
    setEvents([])
    setRunId(null)
    const controller = new AbortController()
    transport.current?.abort()
    transport.current = controller
    let submitted = false
    try {
      const connected = session || await connect(controller.signal)
      if (!connected?.configured) throw new Error('Enter an API key, or configure the provider’s key and model in .env and restart the runtime.')
      const id = crypto.randomUUID()
      setRunId(id)
      setRestored(null)
      remember(id)
      submitted = true
      const created = await createRun(input, connected, id, controller.signal)
      if (controller.signal.aborted) return
      trace.current = []
      setEvents([])
      setRunId(created.runId)
      await attach(created.runId)
    } catch (failure) {
      if (controller.signal.aborted) return
      const uncertain = submitted && !(failure instanceof RuntimeError)
      active.current = uncertain
      setState(uncertain ? 'disconnected' : 'error')
      if (!uncertain) { setRunId(null); remember(null) }
      setError(uncertain ? 'The start response was lost. Reconnect to recover this mission before starting another.' : failure instanceof Error ? failure.message : 'The mission could not start.')
    }
  }

  const cancel = async () => {
    if (!runId || !session) return
    try {
      await cancelRun(runId, session)
      if (state === 'disconnected') await attach(runId)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Cancellation failed. The mission may still be running.')
    }
  }

  const reconnect = async () => {
    const connected = await connect()
    if (connected && runId) await attach(runId)
  }

  /** Uses a key for this session (or removes it with an empty key). The key is sent once and never kept in the browser. */
  const useKey = async (provider: Provider, apiKey: string) => {
    const connected = session || await connect()
    if (!connected) throw new Error('Local runtime unavailable. Start the app with npm run dev.')
    const updated = apiKey ? await saveKey(provider, apiKey, connected) : await clearKey(connected)
    setSession(updated)
    setConnection(updated.configured ? 'ready' : 'setup')
    setError('')
    return updated
  }

  /** Gives this session's missions a folder to work on (or removes it with no files). */
  const useWorkspace = async (name: string, files: WorkspaceFile[] | null) => {
    const connected = session || await connect()
    if (!connected) throw new Error('Local runtime unavailable. Start the app with npm run dev.')
    const updated = files ? await uploadWorkspace(name, files, connected) : await clearWorkspace(connected)
    setSession(updated)
    return updated
  }

  const approve = async (callId: string, approved: boolean) => {
    if (!runId || !session) return
    try { await answerApproval(runId, callId, approved, session) } catch (failure) { setError(failure instanceof Error ? failure.message : 'The answer could not be sent.') }
  }

  /** Discards a finished trace so the team can be edited for the next mission. */
  const clear = () => {
    if (active.current) return
    trace.current = []
    setEvents([])
    setRunId(null)
    setRestored(null)
    setDrafts({})
    remember(null)
    setState('idle')
    setError('')
  }

  return { session, connection, state, events, drafts, restored, error, runId, active: state === 'starting' || state === 'running' || state === 'disconnected', connect, start, cancel, reconnect, clear, useKey, useWorkspace, approve }
}
