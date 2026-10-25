import React, {Suspense, lazy, useEffect, useState, type CSSProperties} from 'react'
import {Activity, ArrowRight, BookOpen, Check, ChevronDown, ChevronUp, CircleHelp, Code2, Compass, Download, FileCode, FileText, FlaskConical, FolderOpen, GitBranch, KeyRound, LockKeyhole, LayoutTemplate, LocateFixed, Maximize2, MessageSquare, Minimize2, Moon, MoonStar, PanelLeftClose, PanelLeftOpen, Pause, Play, Plus, Radio, RotateCcw, Settings2, ShieldAlert, ShieldQuestion, SkipBack, SkipForward, Sparkles, Square, Sun, Sunrise, Target, Terminal, TriangleAlert, Upload, Users, X} from 'lucide-react'
import type {Studio} from '../main'
import {Modal} from '../Modal'
import {LessonGuide} from '../LessonGuide'
import {LessonPicker} from '../LessonPicker'
import {catalogue, parts} from '../lessons'
import {UnitLessonView} from '../learn/lazy'
import {initialUnitProgress} from '../learn/progress'
import {AccessDialog, ChangedFiles, CostSummary, KeyDialog, LiveDrafts, LiveMission, WorkspaceBar} from '../LiveMission'
import {formatCost, formatTokens, pendingApprovals} from '../liveUsage'
import {ModelPicker} from '../ModelPicker'
import {defaultOrchestrator} from '../../shared/models'
import {maxBudget, type RunEvent} from '../../shared/trace'
import {findScenario, formatSeconds} from '../scenarios'
import {localRuntime} from '../runtime'
import './next.css'

const Office = lazy(() => import('../Office').then(module => ({default: module.Office})))

const kindIcons: Record<RunEvent['kind'], typeof Activity> = {request: MessageSquare, plan: FileCode, delegate: GitBranch, working: Activity, tool: Terminal, approval: ShieldAlert, result: Check, complete: Sparkles, error: TriangleAlert, cancelled: Square}
const coordinatorColor = '#c2b0ff'
const timelineKey = 'agentverse.next.timeline'
/** The same check the shared run action makes, so Live only jumps to Results for a run that starts. */
const budgetValid = (value: string) => {if (!value.trim()) return true; const amount = Number(value); return Number.isFinite(amount) && amount >= 0.01 && amount <= maxBudget}

function KindIcon({kind, size = 13}: {kind: RunEvent['kind']; size?: number}) {
  const Icon = kindIcons[kind] || Activity
  return <Icon size={size} aria-hidden="true"/>
}

function Mark() {
  return <svg className="nx-mark" viewBox="0 0 32 32" aria-hidden="true">
    <defs><linearGradient id="nx-mark" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="var(--nx-accent)"/><stop offset="1" stopColor="var(--nx-accent-2)"/></linearGradient></defs>
    <path d="M16 2.5 27.7 9.25v13.5L16 29.5 4.3 22.75V9.25Z" fill="none" stroke="url(#nx-mark)" strokeWidth="2.2" strokeLinejoin="round"/>
    <circle cx="16" cy="16" r="3.6" fill="url(#nx-mark)"/>
    <path d="M16 12.4V6.8M19.1 17.8l4.8 2.8M12.9 17.8l-4.8 2.8" stroke="url(#nx-mark)" strokeWidth="1.8" strokeLinecap="round"/>
  </svg>
}

function Ring({value, total}: {value: number; total: number}) {
  const radius = 15
  const length = 2 * Math.PI * radius
  return <svg className="nx-ring" viewBox="0 0 36 36" aria-hidden="true">
    <circle cx="18" cy="18" r={radius} className="nx-ring-track"/>
    <circle cx="18" cy="18" r={radius} className="nx-ring-fill" strokeDasharray={length} strokeDashoffset={length * (1 - (total ? value / total : 0))}/>
  </svg>
}

export function NextApp({s, onSwitchUi}: {s: Studio; onSwitchUi: () => void}) {
  const {mode, learning, live, timeline, cursor, event, displayAgents, lead, statuses, current} = s
  const [timelineOpen, setTimelineOpen] = useState(() => {try {return localStorage.getItem(timelineKey) !== 'closed'} catch {return true}})
  const [missionTab, setMissionTab] = useState(true)
  useEffect(() => {try {localStorage.setItem(timelineKey, timelineOpen ? 'open' : 'closed')} catch { /* Keep it for this visit. */ }}, [timelineOpen])
  useEffect(() => {setMissionTab(true)}, [mode])

  const tab = learning ? 'agent' : missionTab ? 'mission' : s.panel
  const approvals = mode === 'live' ? pendingApprovals(live.events) : []
  const modeIndex = s.modes.findIndex(item => item.id === mode)
  const playingView = s.playing || s.lessonPreview
  const streaming = mode === 'live' && live.active

  const select = (id: string) => {s.setSelected(id); s.setPanel('agent'); setMissionTab(false)}
  const inspect = (item: RunEvent, index: number) => {s.inspectEvent(item, index); if (mode === 'live') setMissionTab(false)}
  const run = () => {s.runMission(); if (mode === 'live' && budgetValid(s.budget)) setMissionTab(false)}
  const prev = () => {s.setLessonPreview(false); s.setFollowLive(false); s.setPlaying(false); s.setCursor(x => Math.max(-1, x - 1))}
  const next = () => {s.setLessonPreview(false); s.setFollowLive(false); s.setPlaying(false); s.setCursor(x => Math.min(timeline.length - 1, x + 1))}
  const togglePlay = () => {s.setFollowLive(false); if (s.lessonPreview) {s.setLessonPreview(false); s.setPlaying(false)} else if (s.playing) s.setPlaying(false); else s.start()}
  const canRun = !live.active && (mode !== 'live' || (!!s.task.trim() && live.connection === 'ready'))

  // Space plays or pauses, the arrow keys step through events and T opens or closes the timeline.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      if (e.metaKey || e.ctrlKey || e.altKey || target.closest('input, textarea, select, [contenteditable="true"], dialog')) return
      if (e.key === 't' || e.key === 'T') {setTimelineOpen(value => !value); return}
      if (streaming || !timeline.length) return
      if (e.key === 'ArrowRight') {e.preventDefault(); next()}
      else if (e.key === 'ArrowLeft') {e.preventDefault(); prev()}
      else if (e.key === ' ' && !target.closest('button, a')) {e.preventDefault(); togglePlay()}
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const transport = streaming
    ? <div className="nx-transport">
        <button className="nx-btn" aria-pressed={s.followLive} onClick={() => {s.setFollowLive(value => !value); s.setPlaying(false)}}>{s.followLive ? <><Pause size={13}/> Pause view</> : <><Activity size={13}/> Follow live</>}</button>
        <button className="nx-btn danger" disabled={!live.runId} onClick={() => void live.cancel()}><Square size={11}/> Cancel</button>
      </div>
    : <div className="nx-transport">
        <button className="nx-icon" disabled={cursor < 0} aria-label="Previous event" title="Previous event (←)" onClick={prev}><SkipBack size={15}/></button>
        <button className="nx-play" disabled={!timeline.length} aria-label={playingView ? 'Pause replay' : 'Play replay'} title={playingView ? 'Pause (Space)' : 'Play (Space)'} onClick={togglePlay}>{playingView ? <Pause size={15} fill="currentColor"/> : <Play size={15} fill="currentColor"/>}</button>
        <button className="nx-icon" disabled={cursor >= timeline.length - 1} aria-label="Next event" title="Next event (→)" onClick={next}><SkipForward size={15}/></button>
      </div>

  // A render function, not a component, so the timeline keeps its DOM (and focus) between renders.
  const timelineView = (floating: boolean) => {
    const open = timelineOpen && !floating && timeline.length > 0
    return <section className={`nx-timeline ${open ? 'is-open' : ''} ${floating ? 'is-floating' : ''}`} aria-label={s.timelineTitle}>
      <div className="nx-tl-bar">
        {transport}
        <div className="nx-tl-now" aria-live="polite">{event
          ? <><span className="nx-kind" data-kind={event.kind}><KindIcon kind={event.kind}/></span><strong>{event.title}</strong><span className="nx-mono nx-faint">{formatSeconds(event.seconds)}</span></>
          : <span className="nx-faint">{s.emptyTimeline}</span>}</div>
        <div className="nx-tl-end">
          <span className="nx-mono nx-tl-count">{String(Math.max(0, cursor + 1)).padStart(2, '0')}<i>/</i>{String(timeline.length).padStart(2, '0')}</span>
          {!streaming && (mode !== 'live' || live.events.length > 0) && <label className="nx-speed" title="Playback speed"><select aria-label="Playback speed" value={s.speed} onChange={e => s.setSpeed(Number(e.target.value))}>{s.speeds.map(value => <option key={value} value={value}>{value}×</option>)}</select></label>}
          {!streaming && <button className="nx-icon" aria-label="Reset timeline" title="Reset" disabled={!timeline.length && mode !== 'simulate'} onClick={s.rewind}><RotateCcw size={14}/></button>}
          {!floating && timeline.length > 0 && <button className="nx-icon" aria-expanded={open} aria-label={open ? 'Collapse timeline' : 'Expand timeline'} title={`${open ? 'Collapse' : 'Expand'} timeline (T)`} onClick={() => setTimelineOpen(value => !value)}>{open ? <ChevronDown size={16}/> : <ChevronUp size={16}/>}</button>}
        </div>
      </div>
      <div className="nx-scrub" role="group" aria-label="Timeline events">
        {timeline.length ? timeline.map((item, index) => <button key={item.id} className="nx-tick" data-kind={item.kind} data-state={index === cursor ? 'current' : index < cursor ? 'past' : 'future'} data-target={s.lessonTargetId === item.id || undefined} aria-label={`${index + 1}. ${item.title}`} aria-current={index === cursor ? 'step' : undefined} title={`${item.title} · ${formatSeconds(item.seconds)}`} onClick={() => inspect(item, index)}/>) : <span className="nx-scrub-empty"/>}
      </div>
      {open && <div className="nx-tl-drawer">
        <div className="nx-tl-caption"><strong>{s.timelineTitle}</strong><span>{s.timelineHint.toLowerCase()}</span><span className="nx-kbd-hint"><kbd>←</kbd><kbd>→</kbd> step · <kbd>Space</kbd> play · <kbd>T</kbd> hide</span></div>
        <div className="nx-cards" ref={s.scroller}>{timeline.length ? timeline.map((item, index) => <button key={item.id} data-current={index === cursor} className={`nx-card ${index === cursor ? 'is-current' : ''} ${index < cursor ? 'is-past' : ''} ${s.lessonTargetId === item.id ? 'is-target' : ''}`} onClick={() => inspect(item, index)} aria-current={index === cursor ? 'step' : undefined}>
          <span className="nx-card-meta"><span className="nx-mono">{String(index + 1).padStart(3, '0')}</span><span className="nx-mono">{s.lessonTargetId === item.id ? 'THIS MOMENT' : formatSeconds(item.seconds)}</span></span>
          <span className="nx-kind-label" data-kind={item.kind}><KindIcon kind={item.kind} size={12}/>{item.kind}</span>
          <strong>{item.title}</strong>
        </button>) : <div className="nx-cards-empty">{s.emptyTimeline}</div>}</div>
        {event && <p className="nx-tl-detail">{mode === 'live' ? <>Full output is in Results. <button className="nx-link" onClick={() => {s.setPanel('results'); setMissionTab(false)}}>Open Results <ArrowRight size={12}/></button></> : event.detail}</p>}
      </div>}
    </section>
  }

  const agentItem = (id: string, name: string, role: string, color: string, glyph: string) => {
    const state = statuses[id] || 'idle'
    return <button key={id} className="nx-agent" aria-pressed={s.selected === id} title={s.sidebar ? undefined : `${name} · ${state}`} onClick={() => select(id)} style={{'--c': color} as CSSProperties}>
      <span className="nx-avatar">{glyph}<i className="nx-state-dot" data-status={state}/></span>
      <span className="nx-agent-text"><strong>{name}</strong><small>{role}</small></span>
      <span className="nx-state" data-status={state}>{state}</span>
    </button>
  }

  const rail = learning
    ? <nav className="nx-rail" aria-label="Lessons">
        <div className="nx-rail-head">
          <div className="nx-progress"><Ring value={s.completedLessons.length} total={catalogue.length}/><div><span className="nx-label">Lessons</span><strong>{s.completedLessons.length} of {catalogue.length} done</strong></div></div>
          <button className="nx-icon nx-rail-toggle" onClick={() => s.setSidebar(value => !value)} aria-label={s.sidebar ? 'Collapse side menu' : 'Expand side menu'} title={s.sidebar ? 'Collapse' : 'Expand'}>{s.sidebar ? <PanelLeftClose size={15}/> : <PanelLeftOpen size={15}/>}</button>
        </div>
        <div className="nx-rail-list">{parts.map(part => <React.Fragment key={part.id}>
          <div className="nx-part"><span>Part {part.id}</span>{part.title}</div>
          {catalogue.filter(lesson => lesson.part === part.id).map(lesson => {const done = s.completedLessons.includes(lesson.id); return <button key={lesson.id} className="nx-lesson" aria-pressed={s.activeLessonId === lesson.id} title={lesson.title} disabled={live.active} onClick={() => s.startLesson(lesson.id)}>
            <span className={`nx-lesson-num ${done ? 'is-done' : ''}`}>{done ? <Check size={11} strokeWidth={3}/> : catalogue.indexOf(lesson) + 1}</span>
            <span className="nx-agent-text"><strong>{lesson.title}</strong><small>{lesson.topic}</small></span>
          </button>})}
        </React.Fragment>)}</div>
        {s.activeEntry && <button className="nx-add" onClick={s.backToLessons} title="All lessons"><BookOpen size={14}/><span>All lessons</span></button>}
      </nav>
    : <nav className="nx-rail" aria-label="Your team">
        <div className="nx-rail-head">
          <div><span className="nx-label">Team</span><strong className="nx-mono nx-faint">{displayAgents.length}/6</strong></div>
          <button className="nx-icon nx-rail-toggle" onClick={() => s.setSidebar(value => !value)} aria-label={s.sidebar ? 'Collapse side menu' : 'Expand side menu'} title={s.sidebar ? 'Collapse' : 'Expand'}>{s.sidebar ? <PanelLeftClose size={15}/> : <PanelLeftOpen size={15}/>}</button>
        </div>
        <div className="nx-rail-list">
          {agentItem('orchestrator', lead.name || defaultOrchestrator.name, 'Coordinator', coordinatorColor, '♛')}
          <div className="nx-rail-divider"/>
          {displayAgents.map(agent => agentItem(agent.id, agent.name, agent.role, agent.color, agent.emoji))}
          <button className="nx-add" onClick={() => s.setShowAdd(true)} disabled={s.agents.length >= 6 || s.readOnly} title="Add specialist"><Plus size={14}/><span>Add specialist</span></button>
        </div>
        <div className="nx-rail-foot">
          <div className="nx-rail-files"><button className="nx-btn" onClick={s.exportTeam} title="Download this team as JSON"><Download size={13}/><span>Export</span></button><button className="nx-btn" disabled={s.readOnly} onClick={() => s.importer.current?.click()} title="Load a team from a JSON file"><Upload size={13}/><span>Import</span></button><input ref={s.importer} type="file" accept="application/json,.json" hidden onChange={e => void s.importTeam(e.target.files?.[0])}/></div>
          <p>Simulate and Live share this team. It is saved in this browser.</p>
        </div>
      </nav>

  const lessonMission = s.activeLesson ? findScenario(s.activeLesson.mission).briefing : ''
  const eyebrow = learning
    ? (s.activeEntry ? `Lesson ${s.lessonIndex + 1} of ${catalogue.length}` : 'Guided lessons')
    : mode === 'simulate' ? 'Scripted · free · no API calls' : `${s.providerName || 'AI provider'}${live.session?.model ? ` · ${live.session.model}` : ''}`

  const header = <div className="nx-head">
    <div className="nx-head-text">
      <div className="nx-eyebrow"><span className="nx-mode-dot"/>{s.modes[modeIndex]?.label}<span className="nx-sep">/</span>{eyebrow}</div>
      <h1 tabIndex={-1}>{s.heading.title}</h1>
      <p>{s.activeLesson ? <><span className="nx-faint">Example mission · </span>{lessonMission}</> : s.heading.text}</p>
    </div>
    <div className="nx-head-end">
      {s.simStale && <span className="nx-pill warn"><TriangleAlert size={12}/> Changed · run again</span>}
      {mode === 'live' && live.events.length > 0 && <span className="nx-pill"><span className="nx-faint">Spent</span> <strong className="nx-mono">{formatCost(s.liveCost)}</strong></span>}
      {mode === 'live' && live.connection === 'locked' && <button className="nx-pill is-button" onClick={() => s.setShowAccess(true)}><LockKeyhole size={12}/>Access code</button>}
      {mode === 'live' && live.session?.keyEntry && live.connection !== 'locked' && <button className="nx-pill is-button" disabled={live.active} onClick={() => s.setShowKey(true)}><KeyRound size={12}/>{live.session.byok ? 'Your key' : 'Use your key'}</button>}
    </div>
  </div>

  const composer = mode === 'simulate'
    ? <div className="nx-composer">
        <span className="nx-composer-icon"><FlaskConical size={16}/></span>
        <label className="nx-select"><span className="sr-only">Simulation mission</span><select aria-label="Simulation mission" value={s.scenarioId} onChange={e => s.chooseScenario(e.target.value)}>{s.missionOptions}</select><ChevronDown size={14}/></label>
        <span className="nx-composer-meta nx-mono">{s.facts.assigned}/{s.facts.team} agents · ~{formatSeconds(s.facts.seconds)}</span>
        <button className="nx-run" disabled={!canRun} onClick={run}><Play size={14} fill="currentColor"/> Run simulation</button>
      </div>
    : <div className="nx-composer is-live">
        <label className="nx-select is-compact" title="Prepared mission"><select aria-label="Prepared mission" value={s.liveMission?.id ?? ''} disabled={live.active} onChange={e => s.chooseLiveMission(e.target.value)}><option value="">Own briefing</option>{s.missionOptions}</select><ChevronDown size={14}/></label>
        <input className="nx-brief" aria-label="Mission briefing" maxLength={8000} disabled={live.active} value={s.task} onChange={e => s.setTask(e.target.value)} onKeyDown={e => {if (e.key === 'Enter' && canRun) run()}} placeholder="Describe a task for your agents…"/>
        <label className="nx-budget" title="Stop the mission once its estimated cost reaches this amount. Leave empty for no cap."><span>$</span><input aria-label="Mission budget in US dollars" inputMode="decimal" disabled={live.active} value={s.budget} onChange={e => s.setBudget(e.target.value)} placeholder="no cap" aria-invalid={!budgetValid(s.budget)}/></label>
        <button className="nx-run" disabled={!canRun} title={`Run with ${s.providerName || 'your provider'}`} onClick={run}>{live.active ? <><span className="nx-spinner"/> Running</> : <><Radio size={14}/> Run live</>}</button>
      </div>

  const stage = <div ref={s.officeRef} className={`nx-stage studio-${s.theme} ${s.fullscreen ? 'is-fullscreen' : ''}`}>
    <Suspense fallback={<div className="nx-loading" role="status"><span className="nx-spinner"/> Loading the office…</div>}>
      <Office agents={displayAgents} status={statuses} selected={s.selected} onSelect={select} event={event} playing={s.lessonPreview || s.playing || (mode === 'live' && live.state === 'running' && s.followLive)} motion={s.motion} theme={s.theme} cameraReset={s.cameraReset} tasks={s.tasks} orchestratorName={lead.name || defaultOrchestrator.name}/>
    </Suspense>
    <div className="nx-stage-top">
      <div className="nx-glass nx-now-chip"><span className={`nx-live-dot ${s.playing || streaming ? 'is-on' : ''}`}/>{event ? <><span className="nx-now-title">{event.title}</span><span className="nx-mono nx-faint">{formatSeconds(event.seconds)}</span></> : <span>Office ready</span>}</div>
      <div className="nx-glass nx-tools" role="toolbar" aria-label="View">
        <div className="nx-seg" role="group" aria-label="Studio lighting">
          <button aria-pressed={s.theme === 'midnight'} title="Midnight lighting" aria-label="Midnight lighting" onClick={() => s.setTheme('midnight')}><MoonStar size={14}/></button>
          <button aria-pressed={s.theme === 'daybreak'} title="Daybreak lighting" aria-label="Daybreak lighting" onClick={() => s.setTheme('daybreak')}><Sunrise size={14}/></button>
        </div>
        <span className="nx-tools-sep"/>
        <button className="nx-tool" aria-pressed={s.motion} disabled={s.reducedMotion} aria-label="Animations" title={s.reducedMotion ? 'Reduced motion is enabled in your system settings' : s.motion ? 'Animations on' : 'Animations off'} onClick={() => s.setMotionEnabled(value => !value)}><Activity size={14}/></button>
        <button className="nx-tool" aria-label="Reset camera" title="Reset camera" onClick={() => s.setCameraReset(value => value + 1)}><LocateFixed size={14}/></button>
        <button className="nx-tool" aria-pressed={s.fullscreen} aria-label={s.fullscreen ? 'Exit full screen' : 'Full screen'} title={s.fullscreen ? 'Exit full screen (Esc)' : 'Full screen'} onClick={s.toggleFullscreen}>{s.fullscreen ? <Minimize2 size={14}/> : <Maximize2 size={14}/>}</button>
      </div>
    </div>
    {approvals.length > 0 && <button className="nx-alert" onClick={() => setMissionTab(true)}><ShieldQuestion size={15}/><span><strong>{approvals.length === 1 ? 'An agent is waiting for you' : `${approvals.length} approvals waiting`}</strong>{approvals[0].title}</span><span className="nx-alert-cta">Review <ArrowRight size={13}/></span></button>}
    {s.notice && <div className="nx-toast" role="status"><Sparkles size={14}/><span>{s.notice}</span><button className="nx-icon" aria-label="Dismiss" onClick={() => s.setNotice('')}><X size={13}/></button></div>}
    <div className="nx-stage-foot">
      <div className="nx-legend"><span><i data-status="assigned"/>Assigned</span><span><i data-status="working"/>Working</span><span><i data-status="complete"/>Complete</span></div>
      <span className="nx-hint"><Compass size={12}/> Drag to orbit · scroll to zoom</span>
    </div>
    {s.fullscreen && timelineView(true)}
  </div>

  const lockNote = s.liveLocked ? 'A snapshot of the team used in this trace. Choose New mission to edit it.' : live.active ? 'The team is locked while the mission runs.' : 'Edits apply to your next run, in Simulate and Live.'
  const agentPanel = <div className="nx-inspector">
    <div className="nx-profile" style={{'--c': current?.color || coordinatorColor} as CSSProperties}>
      <span className="nx-avatar is-large">{current?.emoji || '♛'}<i className="nx-state-dot" data-status={statuses[s.selected] || 'idle'}/></span>
      <div><span className="nx-label">{current ? 'Specialist' : 'Coordinator'}</span><h2>{current?.name || lead.name}</h2><p>{current?.role || 'Team orchestrator'}</p></div>
    </div>
    <div className="nx-stats">
      <div><span className="nx-label">State</span><strong className="nx-state" data-status={statuses[s.selected] || 'idle'}>{statuses[s.selected] || 'idle'}</strong></div>
      <div><span className="nx-label">Tools</span><strong>{current?.tools.length ?? 2}</strong></div>
      <div><span className="nx-label">Model</span><strong className="nx-mono nx-trunc" title={(current ? current.model : lead.model) || s.modelList.defaultModel || 'Default'}>{((current ? current.model : lead.model) || s.modelList.defaultModel || 'Default').split('/').pop()}</strong></div>
    </div>
    <div className="nx-seg is-wide" role="group" aria-label="Editor"><button aria-pressed={s.tab === 'visual'} onClick={() => s.setTab('visual')}><Settings2 size={13}/> Visual</button><button aria-pressed={s.tab === 'code'} onClick={() => s.setTab('code')}><Code2 size={13}/> JSON</button></div>
    {s.tab === 'visual' ? <div className="nx-form">
      {!current && <div className="nx-field"><label htmlFor="nx-orchestrator-name">Orchestrator name</label><input id="nx-orchestrator-name" className="field" maxLength={32} value={lead.name} disabled={s.readOnly} onChange={e => s.setOrchestrator(value => ({...value, name: e.target.value}))} onBlur={() => s.setOrchestrator(value => ({...value, name: value.name.trim() || defaultOrchestrator.name}))}/></div>}
      <div className="nx-field"><label htmlFor="nx-agent-model">Model{mode !== 'live' ? <span className="nx-faint"> · used in Live</span> : ''}</label><ModelPicker id="nx-agent-model" agentId={current?.id || 'orchestrator'} value={(current ? current.model : lead.model) || ''} models={s.modelList.models} defaultModel={s.modelList.defaultModel} disabled={s.readOnly} onChange={model => current ? s.patch('model', model) : s.setOrchestrator(value => ({...value, model}))}/></div>
      <div className="nx-field"><label htmlFor="nx-agent-role">Role</label><input id="nx-agent-role" className="field" value={current?.role || 'Coordinates the team'} disabled={!current || s.readOnly} onChange={e => s.patch('role', e.target.value)}/></div>
      <div className="nx-field"><label htmlFor="nx-agent-instructions">System instructions</label><textarea id="nx-agent-instructions" className="field instruction" value={current?.instructions || 'Plan the mission, delegate tasks to specialists, review their results and report the outcome.'} disabled={!current || s.readOnly} onChange={e => s.patch('instructions', e.target.value)}/><small>{lockNote}</small></div>
      <div className="nx-field"><label htmlFor="nx-agent-tools">{mode === 'live' && !s.workspace ? 'Tools · need a workspace in Live' : 'Allowed tools'}</label><input id="nx-agent-tools" className="field" value={current?.tools.join(', ') || 'delegate, review'} disabled={!current || s.readOnly} onChange={e => s.patch('tools', e.target.value)}/>
        {current && <div className="nx-tags">{current.tools.map(tool => <span key={tool} className="nx-mono">{tool}</span>)}</div>}
        {current && mode === 'live' && <small>Live runs read_file, list_files and search{s.workspace ? ` on ${s.workspace}` : ' once you choose a workspace folder'}; write_file (which includes create_files) asks you first. Other names are illustrative.</small>}
      </div>
    </div> : <div className="nx-form">
      <div className="nx-field"><label htmlFor="nx-agent-json">Agent definition</label><textarea id="nx-agent-json" className="field code-editor" spellCheck={false} readOnly={s.readOnly} value={s.edit} onChange={e => s.setEdit(e.target.value)}/><small>{s.readOnly ? 'This team is locked. Choose New mission to edit it.' : 'JSON configures the role, instructions, model and tools.'}</small></div>
      {s.error && <div className="validation">{s.error}</div>}
      <button className="nx-run is-full" onClick={s.saveCode} disabled={s.readOnly}><Check size={14}/> Apply to office</button>
    </div>}
  </div>

  const missionPanel = mode === 'simulate'
    ? <div className="nx-mission">
        <span className="nx-label">Mission</span>
        <h2>{s.scenario.title}</h2>
        <blockquote>“{s.scenario.briefing}”</blockquote>
        <p>{s.scenario.summary}</p>
        <div className="nx-facts">
          <div><strong>{s.facts.assigned}<small>/{s.facts.team}</small></strong><span>specialists</span></div>
          <div><strong>~{formatSeconds(s.facts.seconds)}</strong><span>mission time</span></div>
          <div><strong>{s.facts.calls}</strong><span>model call{s.facts.calls === 1 ? '' : 's'} in Live</span></div>
          <div><strong>{s.facts.approvals}</strong><span>approval{s.facts.approvals === 1 ? '' : 's'}</span></div>
          {s.facts.fixRounds > 0 && <div><strong>{s.facts.fixRounds}</strong><span>fix round{s.facts.fixRounds === 1 ? '' : 's'}</span></div>}
          <div className="is-wide"><FolderOpen size={14}/><span>{s.facts.project ? <>Sample project <strong className="nx-mono">{s.facts.project.name}</strong></> : 'No project, so no tools'}</span></div>
        </div>
        <button className="nx-link-card" disabled={live.active} onClick={() => s.tryMissionLive(s.scenario)}><Radio size={15}/><span><strong>Run this mission live</strong>Same briefing, a real model and your API key.</span><ArrowRight size={15}/></button>
      </div>
    : <div className="nx-mission">
        <div className="nx-conn">
          <div><span className="nx-label">Provider</span><strong>{s.providerName || 'AI provider'}</strong>{live.session?.model && <span className="nx-mono nx-faint">{live.session.model}</span>}</div>
          <span className={`status-pill tone-${s.status.tone}`}><i/>{s.status.label}</span>
        </div>
        {live.connection === 'locked' && <p className="nx-callout warn"><LockKeyhole size={14}/><span>Live is by invitation. Enter your access code to use it.</span><button className="nx-btn" onClick={() => s.setShowAccess(true)}>Enter code</button></p>}
        {live.connection === 'setup' && s.provider && <p className="nx-callout warn"><KeyRound size={14}/><span>{localRuntime ? <>{live.session?.keyEntry ? 'Enter an API key, or set' : 'Set'} <code>{s.provider.keyVariable}</code> and <code>{s.provider.modelVariable}</code> in .env, then restart <code>npm run dev</code>.</> : 'Enter your API key to run Live missions.'}</span></p>}
        <LiveMission live={live} locked={s.liveLocked} agents={displayAgents} onNewMission={s.newLiveMission}/>
        <span className="nx-label">Workspace</span>
        <WorkspaceBar live={live} disabled={live.active || live.connection === 'unavailable' || live.connection === 'checking' || live.connection === 'locked'}/>
        {s.liveMission && !live.active && (s.liveMissionProject?.name ?? '') !== (s.workspace ?? '') && <div className="nx-callout"><FlaskConical size={14}/><span>{s.liveMissionProject ? `Simulate runs this mission on the sample project ${s.liveMissionProject.name}.` : 'Simulate runs this mission without a workspace, so agents have no tools.'}</span><button className="nx-btn" disabled={live.connection === 'unavailable' || live.connection === 'checking'} onClick={() => void s.applyMissionWorkspace(s.liveMission!)}>{s.liveMissionProject ? 'Use it' : 'Remove'}</button></div>}
        <p className="nx-fine"><ShieldAlert size={13}/><span>Sends your briefing and team instructions to {s.providerName || 'your provider'}. {s.workspace ? `Specialists with read_file, list_files or search can read ${s.workspace}; write_file asks you first and changes only a copy you can download.` : 'Without a workspace, agents return text and code drafts only.'} The budget stops new model calls once the estimate reaches it.</span></p>
      </div>

  const resultsPanel = <div className="nx-results">
    <CostSummary live={live} agents={displayAgents} orchestratorName={lead.name} budget={s.liveBudget}/>
    <ChangedFiles live={live}/>
    <LiveDrafts live={live} agents={displayAgents} orchestratorName={lead.name}/>
    <span className="nx-label">Selected output</span>
    {event ? <section className="nx-output" aria-label="Selected live event output"><header><span className="nx-kind" data-kind={event.kind}><KindIcon kind={event.kind}/></span><div><strong>{event.title}</strong><span className="nx-mono nx-faint">{event.kind} · {formatSeconds(event.seconds)}{s.eventUsage ? ` · ${formatTokens(s.eventUsage.inputTokens + s.eventUsage.outputTokens)} tok · ${formatCost(s.eventUsage.cost)}` : ''}</span></div></header><pre>{event.detail}</pre></section>
      : <div className="nx-empty"><FileText size={20}/><p>{live.active ? 'Waiting for the first event…' : 'Run a live mission, then select any event on the timeline to read its full output here.'}</p></div>}
  </div>

  const panel = learning
    ? <div className="nx-panel is-learning">{s.activeLesson
        ? <LessonGuide lesson={s.activeLesson} progress={s.lessonProgress} onAction={s.lessonAction} onWatch={s.watchLessonStep} onExit={s.backToLessons} onSimulate={() => s.simulateLesson(s.activeLesson!)} onTryLive={() => s.tryLessonLive(s.activeLesson!)} onReplay={() => s.startLesson(s.activeLesson!.id)} motion={s.motion} showingStep={event?.id === s.activeLesson.steps[s.lessonProgress.step].eventId} onNextLesson={s.nextEntry ? () => s.startLesson(s.nextEntry!.id) : undefined}/>
        : <LessonPicker completed={s.completedLessons} onStart={s.startLesson} disabled={live.active}/>}</div>
    : <aside className="nx-panel" aria-label="Details">
        <div className="nx-tabs" role="tablist" aria-label="Panel">
          <button role="tab" aria-selected={tab === 'mission'} onClick={() => setMissionTab(true)}><Target size={14}/> Mission{approvals.length > 0 && <span className="nx-badge is-alert">{approvals.length}</span>}</button>
          <button role="tab" aria-selected={tab === 'agent'} onClick={() => {setMissionTab(false); s.setPanel('agent')}}><Users size={14}/> Agent</button>
          {mode === 'live' && <button role="tab" aria-selected={tab === 'results'} onClick={() => {setMissionTab(false); s.setPanel('results')}}><FileText size={14}/> Results{live.events.length > 0 && <span className="nx-badge">{live.events.length}</span>}</button>}
        </div>
        <div className="nx-panel-body" role="tabpanel">{tab === 'mission' ? missionPanel : tab === 'results' && mode === 'live' ? resultsPanel : agentPanel}</div>
        <div className="nx-panel-foot"><ShieldAlert size={13}/>{mode === 'live' ? `${s.providerName || 'Model'} responses through your local runtime. ${s.workspace ? `Tools work on a copy of ${s.workspace}.` : 'Drafts only; no workspace tools.'}` : 'Local scripted simulation. No AI requests are made.'}</div>
      </aside>

  const unit = s.activeUnitId
  const unitView = unit && <Suspense fallback={<div className="nx-loading" role="status"><span className="nx-spinner"/> Loading the lesson…</div>}><UnitLessonView lessonId={unit} progress={s.unitProgress[unit] ?? initialUnitProgress} onAction={s.unitAction} done={s.completedLessons.includes(unit)} onMarkDone={() => s.markLessonDone(unit)} saveState={s.learningSave} onRetrySave={s.saveLearning} onExit={s.backToLessons} onNextLesson={s.nextEntry ? () => s.startLesson(s.nextEntry!.id) : undefined}/></Suspense>

  return <div className="nx" data-mode={mode} data-rail={s.sidebar ? 'open' : 'closed'} data-learning={learning || undefined} data-lesson={s.activeLesson ? 'active' : undefined} data-unit={unit ? 'active' : undefined}>
    <div className="nx-glow" aria-hidden="true"/>
    <header className="nx-bar">
      <div className="nx-brand"><Mark/><span>Agent<b>Verse</b></span><span className="nx-ver nx-mono">0.9</span></div>
      <div className="nx-modes" role="group" aria-label="Mode" style={{'--i': modeIndex} as CSSProperties}>
        <span className="nx-modes-thumb" aria-hidden="true"/>
        {s.modes.map(item => {const Icon = item.icon; return <button key={item.id} data-for={item.id} aria-pressed={mode === item.id} disabled={live.active && mode !== item.id} title={live.active && mode !== item.id ? 'Cancel the live mission or wait for it to finish before switching' : item.hint} onClick={() => s.switchMode(item.id)}><Icon size={14}/><span>{item.label}</span>{item.id === 'live' && live.active && <i className="nx-live-dot is-on" aria-label="Mission running"/>}</button>})}
      </div>
      <div className="nx-bar-end">
        {mode === 'live' && <span className={`status-pill tone-${s.status.tone} nx-bar-status`}><i/>{s.status.label}</span>}
        <button className="nx-btn is-ghost nx-classic" onClick={onSwitchUi} title="Switch to the classic interface"><LayoutTemplate size={14}/><span>Classic UI</span></button>
        <button className="nx-icon" aria-label={`Switch to ${s.uiTheme === 'dark' ? 'light' : 'dark'} theme`} title={`${s.uiTheme === 'dark' ? 'Light' : 'Dark'} theme`} onClick={s.toggleUiTheme}>{s.uiTheme === 'dark' ? <Sun size={15}/> : <Moon size={15}/>}</button>
        <button className="nx-icon" aria-label="Open the app guide" title="Guide" onClick={() => s.setShowHelp(true)}><CircleHelp size={15}/></button>
      </div>
    </header>

    <div className="nx-body">
      {rail}
      {unitView ? <main className="nx-center is-unit">{unitView}</main> : <><main className="nx-center">
        {header}
        {!learning && composer}
        {!learning && <div className="nx-team-strip" aria-label="Team">{[{id: 'orchestrator', name: lead.name, color: coordinatorColor, emoji: '♛'}, ...displayAgents].map(agent => <button key={agent.id} aria-pressed={s.selected === agent.id} style={{'--c': agent.color} as CSSProperties} onClick={() => select(agent.id)}><span className="nx-avatar">{agent.emoji}<i className="nx-state-dot" data-status={statuses[agent.id] || 'idle'}/></span>{agent.name}</button>)}<button className="nx-strip-add" aria-label="Add specialist" disabled={s.agents.length >= 6 || s.readOnly} onClick={() => s.setShowAdd(true)}><Plus size={14}/></button></div>}
        {stage}
        {timelineView(false)}
      </main>
      {panel}</>}
    </div>

    {s.showKey && <KeyDialog live={live} onClose={() => s.setShowKey(false)}/>}
    {s.showAccess && <AccessDialog live={live} onClose={() => s.setShowAccess(false)}/>}
    {s.showAdd && <Modal label="Recruit an agent" className="nx-modal" onClose={() => s.setShowAdd(false)}>
      <div className="modal-head"><div><span className="nx-label">New specialist</span><h2>Recruit an agent</h2></div><button className="nx-icon" onClick={() => s.setShowAdd(false)} aria-label="Close recruitment"><X size={17}/></button></div>
      <p>Give your team another skill. A new workstation appears in the office, and Simulate and Live both use it.</p>
      <div className="nx-field"><label htmlFor="nx-new-agent">Name</label><input id="nx-new-agent" className="field" data-autofocus autoFocus maxLength={32} value={s.newName} onChange={e => s.setNewName(e.target.value)} onKeyDown={e => {if (e.key === 'Enter') s.addAgent()}}/></div>
      <p className="nx-fine"><Sparkles size={13}/><span>Edit the new agent’s instructions, model and tools after recruiting it.</span></p>
      <button className="nx-run is-full" onClick={s.addAgent} disabled={!s.newName.trim()}><Plus size={15}/> Recruit agent</button>
    </Modal>}
    {s.showHelp && <Modal label="AgentVerse app guide" className="nx-modal guide-modal" onClose={() => s.setShowHelp(false)}>
      <div className="modal-head"><div><span className="nx-label">AgentVerse guide</span><h2>Three modes, one office</h2></div><button className="nx-icon" onClick={() => s.setShowHelp(false)} aria-label="Close app guide"><X size={17}/></button></div>
      <p>Pick a mode at the top. Its colour follows you through the buttons, timeline and highlights, so you always know where you are.</p>
      <div className="nx-guide-grid">
        <section data-for="learn"><h3><BookOpen size={15}/> Learn</h3><p>Guided lessons with a prepared example. Use each Watch button to see a moment in the office, read what happened, then answer one question. Only the guide moves the lesson on.</p></section>
        <section data-for="simulate"><h3><FlaskConical size={15}/> Simulate</h3><p>A free preview of what Live would do with your team: the same plan, tool calls and approvals on a sample project. Change an agent and run again to see the difference.</p></section>
        <section data-for="live"><h3><Radio size={15}/> Live</h3><p>A real mission through your local runtime, billed to your API account. Follow or pause the view and cancel from the timeline; read outputs in Results.</p></section>
        <section><h3><Compass size={15}/> Get around</h3><ul><li>Drag the floor to orbit, scroll to zoom, select a robot to inspect it.</li><li><kbd>Space</kbd> plays, <kbd>←</kbd> <kbd>→</kbd> step, <kbd>T</kbd> folds the timeline.</li><li>Classic UI in the top bar brings back the original layout.</li></ul></section>
      </div>
      <p className="nx-fine"><ShieldAlert size={13}/><span>Simulate and Live share one team. Lessons use their own prepared team. The full guide is in <a className="guide-link" href="/docs/user-guide.md" target="_blank" rel="noreferrer">docs/user-guide.md</a>.</span></p>
      <button className="nx-run is-full" onClick={() => s.setShowHelp(false)}>Back to the office <ArrowRight size={15}/></button>
    </Modal>}
  </div>
}
