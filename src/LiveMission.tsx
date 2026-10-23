import { useEffect, useRef, useState } from 'react'
import { Check, Download, FileDiff, FolderOpen, FolderPlus, KeyRound, LockKeyhole, PenLine, Plus, RotateCcw, ShieldQuestion, X } from 'lucide-react'
import type { useLiveRun } from './useLiveRun'
import { Modal } from './Modal'
import { providerInfo, type Provider } from '../shared/providers'
import type { Agent } from '../shared/trace'
import { changedFiles, formatCost, formatTokens, missionUsage, pendingApprovals } from './liveUsage'
import { readFolder } from './workspaceFolder'
import { zip } from './zip'
import { localRuntime } from './runtime'

type Live = ReturnType<typeof useLiveRun>

export type LiveTone = 'ok' | 'busy' | 'pending' | 'warn' | 'error'

/** One readiness label for the Live banner, combining the runtime connection and the current mission. */
export function liveStatus(live: Live): { label: string; tone: LiveTone } {
  if (live.connection === 'checking') return { label: 'Connecting…', tone: 'pending' }
  if (live.connection === 'locked') return { label: 'Access code needed', tone: 'warn' }
  if (live.connection === 'setup') return { label: 'Setup required', tone: 'warn' }
  if (live.connection === 'unavailable') return { label: 'Runtime offline', tone: 'error' }
  if (pendingApprovals(live.events).length) return { label: 'Waiting for you', tone: 'warn' }
  if (live.state === 'starting' || live.state === 'running') return { label: 'Mission running', tone: 'busy' }
  if (live.state === 'disconnected') return { label: 'Disconnected', tone: 'warn' }
  return { label: 'Ready', tone: 'ok' }
}

/** Errors, approvals, recovery and the finished-trace lock shown inside the Live mission card. */
export function LiveMission({ live, locked, agents, onNewMission }: { live: Live; locked: boolean; agents: Agent[]; onNewMission: () => void }) {
  const needsReconnect = live.connection === 'unavailable' || live.state === 'disconnected'
  const [answering, setAnswering] = useState<string | null>(null)
  const answer = async (callId: string, approved: boolean) => { setAnswering(callId); await live.approve(callId, approved); setAnswering(null) }
  return <>
    {live.error && <div className="runtime-error" role="alert">{live.error}</div>}
    {pendingApprovals(live.events).map(request => <div key={request.callId} className="approval-card" role="alertdialog" aria-label={request.title}>
      <div className="approval-head"><ShieldQuestion size={15}/><strong>{request.title}</strong></div>
      <p>{agents.find(agent => agent.id === request.to)?.name || 'A specialist'} is waiting. Approving changes only this mission's copy of {live.session?.workspace?.name || 'the workspace'}; your own files stay as they are. {(request.files?.length ?? 0) > 1 ? ` One answer covers all ${request.files!.length} new files; open each to review it.` : ''} Approved files can be downloaded from Results.</p>
      {(request.files?.length ?? 0) > 1
        ? <div className="approval-files">{request.files!.map(file => <details key={file.path}><summary><code>{file.path}</code> · {file.content.split('\n').length} lines</summary><pre>{file.content}</pre></details>)}</div>
        : <pre>{request.files?.[0]?.content ?? request.detail}</pre>}
      <div className="runtime-actions"><button className="btn outline" disabled={answering === request.callId} onClick={() => void answer(request.callId!, false)}><X size={12}/> Decline</button><button className="btn accent" disabled={answering === request.callId} onClick={() => void answer(request.callId!, true)}><Check size={12}/> Approve</button></div>
    </div>)}
    {needsReconnect && <div className="runtime-actions"><button className="btn outline" onClick={() => void live.reconnect()}><RotateCcw size={12}/> Reconnect</button></div>}
    {locked && !live.active && <div className="trace-lock">
      <span>Viewing mission {live.runId ? live.runId.slice(0, 8) : 'trace'} · {live.state}. The team is a snapshot of that run.</span>
      <button className="btn outline" onClick={onNewMission}><Plus size={13}/> New mission</button>
    </div>}
  </>
}

/**
 * The folder this session's agents can work on. The user picks it with the
 * browser's folder picker; its text files are uploaded to the local runtime
 * and kept there for this session only.
 */
export function WorkspaceBar({ live, disabled }: { live: Live; disabled: boolean }) {
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [skipped, setSkipped] = useState(0)
  const picker = useRef<HTMLInputElement | null>(null)
  const workspace = live.session?.workspace
  const run = async (label: string, task: () => Promise<void>) => {
    setBusy(label); setError('')
    try { await task() } catch (failure) { setError(failure instanceof Error ? failure.message : 'The folder could not be used.') } finally { setBusy(''); if (picker.current) picker.current.value = '' }
  }
  const startEmpty = () => void run('Starting a new project…', async () => { await live.useWorkspace('new-project', []); setSkipped(0) })
  const choose = (list: FileList | null) => {
    // An empty folder gives the picker no files: start a new project.
    if (!list) return
    if (!list.length) { startEmpty(); return }
    void run(`Reading ${list.length.toLocaleString()} files…`, async () => {
      const folder = await readFolder(list)
      if (!folder.files.length) throw new Error('That folder has no text files the agents can read. To build something new, choose New project.')
      setBusy(`Uploading ${folder.files.length.toLocaleString()} files…`)
      await live.useWorkspace(folder.name, folder.files)
      setSkipped(folder.skipped)
    })
  }
  return <div className="workspace-bar">
    <div className="workspace-row">
      <FolderOpen size={14}/>
      <span className="workspace-state">{busy || (workspace ? <><strong>{workspace.name}</strong> · {workspace.files ? `${workspace.files.toLocaleString()} files${skipped ? ` · ${skipped.toLocaleString()} left out` : ''}` : 'empty, a new project'}</> : 'No workspace. Choose a folder so agents can read your code, or start a new project.')}</span>
      <button className="btn outline" disabled={disabled || !!busy} onClick={() => picker.current?.click()}>{workspace ? 'Change' : 'Choose folder'}</button>
      {!workspace && <button className="btn outline" disabled={disabled || !!busy} onClick={startEmpty}><FolderPlus size={12}/> New project</button>}
      {workspace && <button className="btn outline" disabled={disabled || !!busy} onClick={() => void run('Removing…', async () => { await live.useWorkspace('', null); setSkipped(0) })}>Remove</button>}
      <input ref={element => { picker.current = element; element?.setAttribute('webkitdirectory', '') }} type="file" multiple hidden aria-label="Choose a workspace folder" onChange={event => choose(event.target.files)}/>
    </div>
    <p className="workspace-note">Text files only; dependencies, build output, secrets such as .env, and binaries are left out before upload. {localRuntime ? 'They stay in your local runtime for this session.' : 'They are stored privately for this session, for up to a day after your last visit, and deleted when you remove or replace the folder.'} What agents read is sent to the AI provider; their writes need your approval and change only a copy.</p>
    {error && <div className="runtime-error" role="alert">{error}</div>}
  </div>
}

/** How much of a draft is shown: the end of it, where the model is writing. */
const draftShown = 6000

/** What each agent is writing right now, streamed as the model produces it. Finished text moves to the trace. */
export function LiveDrafts({ live, agents, orchestratorName }: { live: Live; agents: Agent[]; orchestratorName: string }) {
  const writing = Object.entries(live.drafts).filter(([, text]) => text.trim())
  if (!writing.length) return null
  return <section className="live-drafts" aria-label="Writing now">
    <div className="eyebrow"><PenLine size={12}/> WRITING NOW</div>
    {writing.map(([agentId, text]) => <Draft key={agentId} name={agentId === 'orchestrator' ? orchestratorName : agents.find(agent => agent.id === agentId)?.name || agentId} text={text}/>)}
  </section>
}

function Draft({ name, text }: { name: string; text: string }) {
  const box = useRef<HTMLPreElement>(null)
  // Keep the newest text in view unless the reader has scrolled up.
  const pinned = useRef(true)
  useEffect(() => { if (box.current && pinned.current) box.current.scrollTop = box.current.scrollHeight }, [text])
  return <div className="live-draft">
    <strong><span className="small-led"/> {name}</strong>
    <pre ref={box} onScroll={event => { const el = event.currentTarget; pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24 }}>{text.length > draftShown ? `…${text.slice(-draftShown)}` : text}</pre>
  </div>
}

/** Files the user approved during the mission, ready to download. */
export function ChangedFiles({ live }: { live: Live }) {
  const files = changedFiles(live.events)
  if (!files.length) return null
  const save = (blob: Blob, name: string) => {
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = name
    link.click()
    URL.revokeObjectURL(url)
  }
  const download = (path: string, content: string) => save(new Blob([content], { type: 'text/plain' }), path.split('/').pop() || 'file.txt')
  const name = live.session?.workspace?.name || 'agentverse'
  return <section className="changed-files" aria-label="Changed files">
    <div className="changed-head"><div className="eyebrow"><FileDiff size={12}/> APPROVED CHANGES · {files.length}</div><button className="btn accent" onClick={() => save(zip(files), `${name}-changes.zip`)}><Download size={12}/> Download all (.zip)</button></div>
    <ul>{files.map(file => <li key={file.path}><code title={file.path}>{file.path}</code><button className="btn outline" onClick={() => download(file.path, file.content)} aria-label={`Download ${file.path}`}><Download size={12}/> Download</button></li>)}</ul>
  </section>
}

/** Tokens and estimated cost so far, in total and per agent, for the Results tab. */
export function CostSummary({ live, agents, orchestratorName, budget }: { live: Live; agents: Agent[]; orchestratorName: string; budget?: number }) {
  if (!live.events.length) return null
  const { total, byAgent } = missionUsage(live.events)
  const name = (id: string) => id === 'orchestrator' ? orchestratorName : agents.find(agent => agent.id === id)?.name || id
  return <section className="cost-summary" aria-label="Mission cost">
    <div className="cost-total"><span>ESTIMATED COST</span><strong>{formatCost(total.cost)}</strong>{budget !== undefined && <small>of {formatCost(budget)} budget</small>}</div>
    {budget !== undefined && <div className="timeline-progress cost-bar"><span style={{ width: `${Math.min(100, total.cost / budget * 100)}%` }}/></div>}
    <p>{formatTokens(total.inputTokens)} input · {formatTokens(total.outputTokens)} output tokens. Estimated from catalogue prices unless the provider reports its own cost.</p>
    <ul>{Object.entries(byAgent).map(([id, usage]) => <li key={id}><span>{name(id)}</span><span>{formatTokens(usage.inputTokens + usage.outputTokens)} tokens</span><strong>{formatCost(usage.cost)}</strong></li>)}</ul>
  </section>
}

/**
 * Enter an OpenAI or OpenRouter key for this browser session. The key goes to the
 * local runtime once and stays in its memory; it is never stored in the browser.
 */
export function KeyDialog({ live, onClose }: { live: Live; onClose: () => void }) {
  const [provider, setProvider] = useState<Provider>(live.session?.provider ?? 'openrouter')
  const [key, setKey] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (apiKey: string) => {
    setBusy(true); setError('')
    try { await live.useKey(provider, apiKey); setKey(''); onClose() } catch (failure) { setError(failure instanceof Error ? failure.message : 'The key could not be saved.') } finally { setBusy(false) }
  }
  return <Modal label="Use your own API key" onClose={onClose}>
    <div className="modal-head"><h2><KeyRound size={18}/> Use your own key</h2><button className="iconbtn" onClick={onClose} aria-label="Close"><X size={19}/></button></div>
    <p>{localRuntime
      ? 'Live missions in this browser session are billed to this key. It is sent once to your local runtime and kept only in its memory until the session ends or the runtime restarts. It is never saved in the browser, shown again or written to traces.'
      : 'Live missions in this browser session are billed to this key. It is sent once to AgentVerse and stored encrypted with your session, for up to a day after your last visit. It is never saved in the browser, shown again or written to traces.'}</p>
    <label htmlFor="key-provider">PROVIDER</label>
    <select id="key-provider" className="field" value={provider} disabled={busy} onChange={event => setProvider(event.target.value as Provider)}>{(Object.keys(providerInfo) as Provider[]).map(id => <option key={id} value={id}>{providerInfo[id].label}</option>)}</select>
    <label htmlFor="key-value">API KEY</label>
    <input id="key-value" className="field" type="password" autoComplete="off" spellCheck={false} data-autofocus autoFocus value={key} disabled={busy} onChange={event => setKey(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && key.trim()) void submit(key) }} placeholder={provider === 'openai' ? 'sk-…' : 'sk-or-…'}/>
    {error && <div className="validation">{error}</div>}
    <div className="modal-actions">
      {live.session?.byok && <button className="btn outline" disabled={busy} onClick={() => void submit('')}>Remove key</button>}
      <button className="btn accent" disabled={busy || !key.trim()} onClick={() => void submit(key)}><KeyRound size={14}/> Use this key</button>
    </div>
  </Modal>
}

/** Enter the access code the host gave you. Hosted AgentVerse needs one before Live can be used; Learn and Simulate never do. */
export function AccessDialog({ live, onClose }: { live: Live; onClose: () => void }) {
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async () => {
    setBusy(true); setError('')
    try { await live.unlock(code); setCode(''); onClose() } catch (failure) { setError(failure instanceof Error ? failure.message : 'The code could not be checked.') } finally { setBusy(false) }
  }
  return <Modal label="Enter your access code" onClose={onClose}>
    <div className="modal-head"><h2><LockKeyhole size={18}/> Enter your access code</h2><button className="iconbtn" onClick={onClose} aria-label="Close"><X size={19}/></button></div>
    <p>Live missions on this AgentVerse are by invitation. Enter the code you were given; this browser stays signed in for a day after your last visit. Learn and Simulate work without one.</p>
    <label htmlFor="access-code">ACCESS CODE</label>
    <input id="access-code" className="field" autoComplete="off" autoCapitalize="characters" spellCheck={false} data-autofocus autoFocus value={code} disabled={busy} onChange={event => setCode(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && code.trim()) void submit() }} placeholder="AV-XXXX-XXXX-XXXX-XXXX"/>
    {error && <div className="validation">{error}</div>}
    <div className="modal-actions"><button className="btn accent" disabled={busy || !code.trim()} onClick={() => void submit()}><LockKeyhole size={14}/> Unlock Live</button></div>
  </Modal>
}
