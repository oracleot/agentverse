import React, {Suspense, lazy, useEffect, useMemo, useRef, useState} from 'react'
import {createRoot} from 'react-dom/client'
import {Activity, ArrowLeft, ArrowRight, BookOpen, Check, CircleHelp, Code2, Compass, FastForward, FileCode, FileText, FlaskConical, GitBranch, Download, KeyRound, LocateFixed, LockKeyhole, Maximize2, Minimize2, Moon, PanelLeftClose, PanelLeftOpen, Pause, Play, Plus, Radio, RotateCcw, Settings2, ShieldAlert, Sparkles, Square, Sun, Terminal, Upload, Users, X} from 'lucide-react'
import {Modal} from './Modal'
import {LessonGuide} from './LessonGuide'
import {LessonPicker} from './LessonPicker'
import {lessons, parts, catalogue, isUnitLesson, advanceLesson, initialLessonProgress, lessonTrace, type Lesson, type LessonProgress, type LessonAction} from './lessons'
import {advanceUnit, initialUnitProgress, readUnitProgress, type UnitAction, type UnitProgress} from './learn/progress'
import {unitOutline} from './learn/outline'
import type {SaveState} from './learn/UnitLesson'
import {UnitLessonView} from './learn/lazy'
import {useUiTheme} from './useUiTheme'
import {initialAgents, palette, statusesAt, taskBoard, type Agent} from './model'
import {useReducedMotion} from './useReducedMotion'
import type {StudioTheme} from './OfficeEnvironment'
import {useLiveRun} from './useLiveRun'
import {AccessDialog, ChangedFiles, CostSummary, KeyDialog, LiveDrafts, LiveMission, WorkspaceBar, liveStatus} from './LiveMission'
import {formatCost, formatTokens} from './liveUsage'
import {maxBudget, parseRunInput, type LiveEvent} from '../shared/trace'
import {providerInfo} from '../shared/providers'
import {defaultOrchestrator, isModelId, type Orchestrator} from '../shared/models'
import {ModelPicker, useModels} from './ModelPicker'
import {compileScenario, defaultScenarioId, findScenario, formatSeconds, scenarioFacts, scenarioForBriefing, scenarios, type Scenario} from './scenarios'
import {findProject} from './sampleProjects'
import {NextApp} from './next/NextApp'
import {useShell} from './next/useShell'
import {localRuntime} from './runtime'
import './style.css'

// Three.js is most of the bundle: load the 3D office separately so the interface appears first.
const Office = lazy(() => import('./Office').then(module => ({default: module.Office})))

/** The three ways to use the office. Each has its own colour, banner and controls. */
export type AppMode = 'learn' | 'simulate' | 'live'
const modes: {id: AppMode; label: string; icon: typeof BookOpen; hint: string}[] = [
  {id: 'learn', label: 'Learn', icon: BookOpen, hint: 'Guided lessons with scripted examples'},
  {id: 'simulate', label: 'Simulate', icon: FlaskConical, hint: 'Your own team in a free scripted run'},
  {id: 'live', label: 'Live', icon: Radio, hint: 'A real mission using your AI provider'},
]
const defaultTask = findScenario(defaultScenarioId).briefing
/** Everything a simulation depends on, to tell when it no longer matches the team. */
const teamKey = (agents: Agent[], orchestrator: Orchestrator, mission: string) => JSON.stringify([agents.map(a => [a.name, a.role, a.instructions, a.tools, a.model || '']), orchestrator.name, orchestrator.model, mission])
const missionGroups = [['Team missions', 'team'], ['Lesson missions', 'lesson']] as const
/** Prepared missions grouped for a select; Simulate and Live list the same ones. */
const missionOptions = missionGroups.map(([label, group]) => <optgroup key={group} label={label}>{scenarios.filter(item => item.group === group).map(item => <option key={item.id} value={item.id}>{item.title}</option>)}</optgroup>)
const speeds = [0.5, 1, 2] as const
/** Playback waits in proportion to the mission time between events, kept within a watchable range. */
const stepDelay = (gapSeconds: number, speed: number) => Math.min(5200, Math.max(1600, 900 + gapSeconds * 125)) / speed

const completedKey = 'agentverse.v04.lessons'
const unitKey = 'agentverse.unit1.progress'
function loadCompletedLessons() {try {const value = JSON.parse(localStorage.getItem(completedKey) || '[]'); return Array.isArray(value) ? value.filter((id: unknown) => catalogue.some(lesson => lesson.id === id)) : []} catch {return []}}
const openLessonKey = 'agentverse.unit1.open'
/** The unit 1 lesson open when the page closed, so returning from the editor lands back in it. */
function loadOpenLesson() {try {const id = localStorage.getItem(openLessonKey); return isUnitLesson(id) ? id : null} catch {return null}}
function loadUnitProgress() {try {return readUnitProgress(JSON.parse(localStorage.getItem(unitKey) || '{}'), unitOutline.map(lesson => lesson.id))} catch {return {}}}
/** The team, orchestrator and budget, saved in this browser and in exported team files. Never the API key. */
type SavedTeam = {agents: Agent[]; orchestrator: Orchestrator; budget: string}
const teamStorageKey = 'agentverse.team'
/** Checks a saved or imported team with the runtime's own mission validation. */
function readTeam(value: unknown): SavedTeam {
  const data = value as Partial<SavedTeam> | null
  const {agents, orchestrator} = parseRunInput({task: 'Saved team', agents: data?.agents, orchestrator: data?.orchestrator})
  return {agents, orchestrator: {...defaultOrchestrator, ...orchestrator}, budget: typeof data?.budget === 'string' ? data.budget : '1.00'}
}
function loadTeam(): SavedTeam {try {const saved = localStorage.getItem(teamStorageKey); if (saved) return readTeam(JSON.parse(saved))} catch { /* Start from the starter team. */ } return {agents: initialAgents, orchestrator: defaultOrchestrator, budget: '1.00'}}
/** The budget field as dollars, `undefined` for no cap, or `null` when it is invalid. */
function parseBudget(value: string) {if (!value.trim()) return undefined; const amount = Number(value); return Number.isFinite(amount) && amount >= 0.01 && amount <= maxBudget ? amount : null}
function loadMode(): AppMode {try {const saved = localStorage.getItem('agentverse.mode'); if (saved === 'learn' || saved === 'simulate' || saved === 'live') return saved} catch { /* Fall back to Learn. */ } return 'learn'}

/** All of the office's state and actions, shared by the classic and new interfaces. */
function useStudio() {
  const [mode, setMode] = useState<AppMode>(loadMode)
  const [saved] = useState(loadTeam)
  const [agents, setAgents] = useState<Agent[]>(saved.agents)
  const [selected, setSelected] = useState('orchestrator')
  const [task, setTask] = useState(defaultTask)
  const [scenarioId, setScenarioId] = useState(defaultScenarioId)
  const [events, setEvents] = useState(() => compileScenario(findScenario(defaultScenarioId), saved.agents, saved.orchestrator))
  const [simKey, setSimKey] = useState(() => teamKey(saved.agents, saved.orchestrator, defaultScenarioId))
  const [speed, setSpeed] = useState<number>(1)
  const [cursor, setCursor] = useState(-1)
  const [playing, setPlaying] = useState(false)
  const [tab, setTab] = useState<'visual' | 'code'>('visual')
  const [panel, setPanel] = useState<'agent' | 'results'>('agent')
  const [edit, setEdit] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [showAdd, setShowAdd] = useState(false)
  const [newName, setNewName] = useState('Researcher')
  const [showHelp, setShowHelp] = useState(false)
  const [activeLessonId, setActiveLessonId] = useState<string | null>(loadOpenLesson)
  const [lessonProgress, setLessonProgress] = useState<LessonProgress>(initialLessonProgress)
  const [lessonPreview, setLessonPreview] = useState(false)
  const [uiTheme, toggleUiTheme] = useUiTheme()
  const [completedLessons, setCompletedLessons] = useState<string[]>(loadCompletedLessons)
  const [unitProgress, setUnitProgress] = useState<Record<string, UnitProgress>>(loadUnitProgress)
  const [learningSave, setLearningSave] = useState<SaveState>('saved')
  const [sidebar, setSidebar] = useState(true)
  const [theme, setTheme] = useState<StudioTheme>('midnight')
  const [motionEnabled, setMotionEnabled] = useState(true)
  const [cameraReset, setCameraReset] = useState(0)
  const [followLive, setFollowLive] = useState(mode === 'live')
  const [liveTeam, setLiveTeam] = useState<Agent[]>(initialAgents)
  const [orchestrator, setOrchestrator] = useState<Orchestrator>(saved.orchestrator)
  const [budget, setBudget] = useState(saved.budget)
  const [liveBudget, setLiveBudget] = useState<number | undefined>()
  const [showKey, setShowKey] = useState(false)
  const [showAccess, setShowAccess] = useState(false)
  const importer = useRef<HTMLInputElement>(null)
  const [liveOrchestrator, setLiveOrchestrator] = useState<Orchestrator>(defaultOrchestrator)
  const live = useLiveRun()
  // Hosted Live needs an access code first: ask for it as soon as Live opens locked.
  useEffect(() => {if (mode === 'live' && live.connection === 'locked') setShowAccess(true)}, [mode, live.connection])
  const providerName = live.session ? providerInfo[live.session.provider].label : null
  const provider = live.session ? providerInfo[live.session.provider] : null
  const status = liveStatus(live)
  const liveCost = useMemo(() => live.events.reduce((sum, item) => sum + (item.usage?.cost ?? 0), 0), [live.events])
  const workspace = live.session?.workspace?.name
  const reducedMotion = useReducedMotion()
  const motion = motionEnabled && !reducedMotion
  const scroller = useRef<HTMLDivElement>(null)
  const officeRef = useRef<HTMLDivElement>(null)
  const [fullscreen, setFullscreen] = useState(false)

  const learning = mode === 'learn'
  const activeLesson = learning ? lessons.find(lesson => lesson.id === activeLessonId) : undefined
  /** A unit 1 lesson: it owns the workspace, so the office and timeline step aside. */
  const activeUnitId = learning && isUnitLesson(activeLessonId) ? activeLessonId : null
  const activeEntry = learning ? catalogue.find(lesson => lesson.id === activeLessonId) : undefined
  const lessonIndex = activeEntry ? catalogue.indexOf(activeEntry) : -1
  const nextEntry = lessonIndex >= 0 ? catalogue[lessonIndex + 1] : undefined
  const lessonEvents = useMemo(() => activeLesson ? lessonTrace(activeLesson) : [], [activeLesson])
  const timeline = mode === 'live' ? live.events : learning ? lessonEvents : events
  const liveLocked = mode === 'live' && live.events.length > 0
  const displayAgents = learning ? initialAgents : liveLocked ? liveTeam : agents
  const lead = learning ? defaultOrchestrator : liveLocked ? liveOrchestrator : orchestrator
  const modelList = useModels(live.session)
  const readOnly = learning || liveLocked || live.active
  const scenario = findScenario(scenarioId)
  const simStale = mode === 'simulate' && simKey !== teamKey(agents, orchestrator, scenarioId)
  const facts = useMemo(() => scenarioFacts(scenario, agents, compileScenario(scenario, agents, orchestrator)), [scenario, agents, orchestrator])
  /** The prepared mission Live's briefing matches, if any. */
  const liveMission = scenarioForBriefing(task)
  const liveMissionProject = liveMission && findProject(liveMission.project)
  const event = cursor >= 0 ? timeline[cursor] : undefined
  const eventUsage = event && 'usage' in event ? (event as LiveEvent).usage : undefined
  const current = displayAgents.find(a => a.id === selected)
  const statuses = useMemo(() => statusesAt(displayAgents, timeline, cursor), [displayAgents, timeline, cursor])
  const tasks = useMemo(() => taskBoard(timeline, cursor), [timeline, cursor])
  const lessonTargetId = activeLesson && lessonProgress.phase === 'observe' ? activeLesson.steps[lessonProgress.step].eventId : null

  useEffect(() => {setEdit(JSON.stringify(current ? {name: current.name, model: current.model || '', role: current.role, instructions: current.instructions, tools: current.tools} : {name: lead.name, model: lead.model, role: 'Coordinates the team', instructions: 'Plan, delegate, review and integrate specialist results.', tools: ['delegate', 'review']}, null, 2)); setError('')}, [selected, displayAgents, lead])
  useEffect(() => {
    if (!playing || live.active) return
    const next = timeline[cursor + 1]
    if (!next) {setPlaying(false); return}
    const gap = cursor >= 0 ? next.seconds - timeline[cursor].seconds : 0
    const timeout = window.setTimeout(() => setCursor(c => Math.min(c + 1, timeline.length - 1)), stepDelay(gap, speed))
    return () => window.clearTimeout(timeout)
  }, [playing, cursor, timeline, live.active, speed])
  useEffect(() => {if (mode === 'live' && followLive) setCursor(live.events.length - 1)}, [mode, followLive, live.events.length])
  // A mission found again after a reload shows the team, orchestrator and budget it ran with.
  useEffect(() => {if (live.restored) {setLiveTeam(live.restored.agents); setLiveOrchestrator(live.restored.orchestrator); setLiveBudget(live.restored.budget); setFollowLive(true)}}, [live.restored])
  useEffect(() => {if (!event || !scroller.current) return; const container = scroller.current; const el = container.querySelector<HTMLElement>('[data-current="true"]'); if (!el) return; const bounds = container.getBoundingClientRect(); const item = el.getBoundingClientRect(); if (item.left < bounds.left) container.scrollTo({left: container.scrollLeft - (bounds.left - item.left), behavior: motion ? 'smooth' : 'instant'}); else if (item.right > bounds.right) container.scrollTo({left: container.scrollLeft + (item.right - bounds.right), behavior: motion ? 'smooth' : 'instant'})}, [cursor, motion, event])
  // Learning progress is kept in this browser. When storage refuses, progress lasts for this visit and the lesson says so.
  const saveLearning = () => {try {localStorage.setItem(completedKey, JSON.stringify(completedLessons)); localStorage.setItem(unitKey, JSON.stringify(unitProgress)); setLearningSave('saved')} catch {setLearningSave('unsaved')}}
  useEffect(saveLearning, [completedLessons, unitProgress])
  useEffect(() => {try {if (isUnitLesson(activeLessonId)) localStorage.setItem(openLessonKey, activeLessonId!); else localStorage.removeItem(openLessonKey)} catch { /* The lesson list opens next visit. */ }}, [activeLessonId])
  useEffect(() => {try {localStorage.setItem(teamStorageKey, JSON.stringify({agents, orchestrator, budget}))} catch { /* The team lasts for this visit when storage is unavailable. */ }}, [agents, orchestrator, budget])
  useEffect(() => {try {localStorage.setItem('agentverse.mode', mode)} catch { /* The mode resets to Learn next visit. */ }}, [mode])
  useEffect(() => {if (!lessonPreview) return; const timeout = window.setTimeout(() => setLessonPreview(false), 2600); return () => window.clearTimeout(timeout)}, [lessonPreview, cursor])
  useEffect(() => {if (activeLesson && lessonProgress.phase === 'complete') setCompletedLessons(items => items.includes(activeLesson.id) ? items : [...items, activeLesson.id])}, [activeLesson, lessonProgress.phase])

  // Fullscreen office: native Fullscreen API where available, otherwise a fixed overlay.
  useEffect(() => {
    // Leaving native full screen (e.g. Esc) also leaves the expanded office.
    const sync = () => {if (!document.fullscreenElement) setFullscreen(false)}
    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [])
  useEffect(() => {
    if (!fullscreen) return
    const onKey = (e: KeyboardEvent) => {if (e.key === 'Escape') setFullscreen(false)}
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [fullscreen])
  useEffect(() => {if (fullscreen) officeRef.current?.querySelector<HTMLElement>('.fs-chip.chosen')?.scrollIntoView({inline: 'center', block: 'nearest', behavior: motion ? 'smooth' : 'instant'})}, [cursor, fullscreen, motion])
  const toggleFullscreen = () => {
    const element = officeRef.current
    if (!element) return
    if (fullscreen) {setFullscreen(false); if (document.fullscreenElement) void document.exitFullscreen().catch(() => {}); return}
    // Fill the window immediately; also use the browser's full screen where it is allowed.
    setFullscreen(true)
    element.requestFullscreen?.().catch(() => { /* The window-filling view remains. */ })
  }

  const switchMode = (next: AppMode) => {
    if (live.active || next === mode) return
    setMode(next); setPlaying(false); setLessonPreview(false); setNotice(''); setSelected('orchestrator'); setPanel('agent')
    if (next === 'live') {setFollowLive(true); setCursor(live.events.length - 1)} else {setFollowLive(false); setCursor(-1)}
    if (next === 'learn') {
      setCameraReset(value => value + 1)
      // Resume a lesson exactly where it was: show the moment the guide is explaining.
      const lesson = lessons.find(item => item.id === activeLessonId)
      if (lesson && lessonProgress.phase === 'observe' && lessonProgress.observed) {
        const eventId = lesson.steps[lessonProgress.step].eventId
        const resumed = lessonTrace(lesson)
        const index = resumed.findIndex(item => item.id === eventId)
        setCursor(index)
        if (index >= 0) setSelected(resumed[index].to || resumed[index].from || 'orchestrator')
      }
    }
  }
  const start = () => {if (!timeline.length) return; if (cursor === timeline.length - 1 || cursor === -1) setCursor(0); setPlaying(true); setNotice('')}
  const rewind = () => {
    setPlaying(false); setFollowLive(false); setLessonPreview(false); setCursor(-1)
    if (mode === 'simulate') {setEvents(compileScenario(scenario, agents, orchestrator)); setSimKey(teamKey(agents, orchestrator, scenarioId)); setNotice('Simulation reset to reflect your current team and mission.')}
    else if (mode === 'live') setNotice('Live trace rewound. Replay it, or start a new mission.')
  }
  const runMission = () => {
    setNotice(''); setPlaying(false)
    if (mode === 'live') {const cap = parseBudget(budget); if (cap === null) {setNotice(`Set a budget from $0.01 to $${maxBudget}, or leave it empty for no cap.`); return} setLiveTeam(agents.map(agent => ({...agent, tools: [...agent.tools]}))); const lead = {...orchestrator, name: orchestrator.name.trim() || defaultOrchestrator.name}; setLiveOrchestrator(lead); setLiveBudget(cap); setFollowLive(true); setCursor(-1); setPanel('results'); void live.start({task, agents, orchestrator: lead, ...(cap !== undefined ? {budget: cap} : {})})}
    else {setEvents(compileScenario(scenario, agents, orchestrator)); setSimKey(teamKey(agents, orchestrator, scenarioId)); setCursor(0); setPlaying(true); setNotice('')}
  }
  /** Picks a prepared mission for both modes: Simulate's mission and Live's briefing stay the same. */
  const chooseScenario = (id: string) => {const next = findScenario(id); setScenarioId(next.id); setTask(next.briefing); setEvents(compileScenario(next, agents, orchestrator)); setSimKey(teamKey(agents, orchestrator, next.id)); setCursor(-1); setPlaying(false); setNotice('')}
  /** Gives Live the workspace Simulate uses for a mission: its sample project, or none. */
  const applyMissionWorkspace = async (next: Scenario, extra = '') => {
    const project = findProject(next.project)
    try {await live.useWorkspace(project?.name ?? '', project ? project.files : null); setNotice(`${project ? `Workspace set to the sample project ${project.name}, as in Simulate.` : 'No workspace: this mission runs without tools, as in Simulate.'}${extra ? ` ${extra}` : ''}`)}
    catch (failure) {setNotice(`Could not set the workspace: ${failure instanceof Error ? failure.message : 'the runtime is unavailable.'}`)}
  }
  const chooseLiveMission = (id: string) => {if (!id) return; const next = findScenario(id); chooseScenario(next.id); void applyMissionWorkspace(next)}
  /** Opens a prepared mission in Live, set up as Simulate runs it. */
  const tryMissionLive = (next: Scenario, extra = '') => {switchMode('live'); chooseScenario(next.id); void applyMissionWorkspace(next, `${extra}${live.connection === 'setup' ? ' Add your API key from the banner to run it.' : ''}`.trim())}
  const newLiveMission = () => {live.clear(); setCursor(-1); setFollowLive(true); setPanel('agent'); setSelected('orchestrator'); setNotice('Ready for a new mission. Your team can be edited again.')}
  const startLesson = (id: string) => {if (live.active || !catalogue.some(lesson => lesson.id === id)) return; setMode('learn'); setCameraReset(value => value + 1); setActiveLessonId(id); setSelected('orchestrator'); setCursor(-1); setPlaying(false); setLessonPreview(false); setLessonProgress(initialLessonProgress); setFollowLive(false); setNotice('')}
  const backToLessons = () => {setActiveLessonId(null); setLessonPreview(false); setLessonProgress(initialLessonProgress); setPlaying(false); setCursor(-1); setSelected('orchestrator'); requestAnimationFrame(() => document.querySelector<HTMLElement>('.lesson-picker h2')?.focus({preventScroll: true}))}
  const simulateLesson = (lesson: Lesson) => {backToLessons(); switchMode('simulate'); chooseScenario(lesson.mission); setNotice(`This is the lesson’s mission with your own team. Press Run simulation, then ${findScenario(lesson.mission).project ? 'remove read_file from Backend’s tools' : 'rename an agent or change its model'} and run it again to see what changes.`)}
  const tryLessonLive = (lesson: Lesson) => {
    backToLessons()
    const cap = parseBudget(budget)
    const capped = cap === undefined || cap === null || cap > 0.1
    if (capped) setBudget('0.10')
    tryMissionLive(findScenario(lesson.mission), capped ? 'Budget set to $0.10.' : '')
  }
  const unitAction = (action: UnitAction) => {if (activeUnitId) setUnitProgress(value => ({...value, [activeUnitId]: advanceUnit(value[activeUnitId] ?? initialUnitProgress, action)}))}
  const markLessonDone = (id: string) => setCompletedLessons(items => items.includes(id) ? items : [...items, id])
  const lessonAction = (action: LessonAction) => {if (!activeLesson) return; setLessonPreview(false); setPlaying(false); setLessonProgress(value => advanceLesson(value, action, activeLesson))}
  const inspectEvent = (e: typeof timeline[number], index: number) => {setFollowLive(false); setPlaying(false); setLessonPreview(false); setCursor(index); setSelected(e.to || e.from || 'orchestrator'); if (mode === 'live') setPanel('results')}
  const watchLessonStep = () => {if (!activeLesson) return; const index = timeline.findIndex(item => item.id === activeLesson.steps[lessonProgress.step].eventId); if (index < 0) return; setCursor(index); setSelected(timeline[index].to || timeline[index].from || 'orchestrator'); setPlaying(false); setLessonPreview(true); setLessonProgress(value => advanceLesson(value, {type: 'observe'}, activeLesson))}
  const saveCode = () => {if (readOnly) return; try {const data = JSON.parse(edit); if (!data || typeof data.name !== 'string' || !data.name.trim() || typeof data.role !== 'string' || typeof data.instructions !== 'string' || !Array.isArray(data.tools) || !data.tools.every((t: unknown) => typeof t === 'string')) throw Error('Expected name, role, instructions and a string[] tools.'); const model = data.model ?? ''; if (typeof model !== 'string' || (model && !isModelId(model))) throw Error('model must be empty (server default) or a model ID such as anthropic/claude-haiku-5.5.'); if (!current) {setOrchestrator({name: data.name.trim().slice(0, 32), model}); setError(''); setNotice('Orchestrator updated. It applies to your next run.'); return} setAgents(xs => xs.map(a => a.id === current.id ? {...a, name: data.name.trim().slice(0, 32), role: data.role, instructions: data.instructions, tools: data.tools, model} : a)); setError(''); setNotice('Agent updated. It applies to your next run.')} catch (e) {setError(e instanceof Error ? e.message : 'Invalid JSON')}}
  const patch = (field: keyof Agent, value: string) => {if (!current || readOnly) return; setAgents(xs => xs.map(a => a.id === current.id ? {...a, [field]: field === 'tools' ? value.split(',').map(v => v.trim()).filter(Boolean) : value} : a))}
  const exportTeam = () => {const url = URL.createObjectURL(new Blob([JSON.stringify({agents, orchestrator, budget}, null, 2)], {type: 'application/json'})); const link = document.createElement('a'); link.href = url; link.download = 'agentverse-team.json'; link.click(); URL.revokeObjectURL(url)}
  const importTeam = async (file?: File) => {if (!file || readOnly) return; try {if (file.size > 64_000) throw Error('That file is too large for a team.'); const team = readTeam(JSON.parse(await file.text())); setAgents(team.agents); setOrchestrator(team.orchestrator); setBudget(team.budget); setSelected('orchestrator'); setCursor(-1); setPlaying(false); setNotice(`Imported a team of ${team.agents.length} specialist${team.agents.length === 1 ? '' : 's'}.`)} catch (e) {setNotice(`Could not import that team: ${e instanceof Error ? e.message : 'invalid file'}`)} finally {if (importer.current) importer.current.value = ''}}
  const addAgent = () => {if (agents.length >= 6 || !newName.trim() || readOnly) return; const id = `agent-${Date.now()}`; setAgents(xs => [...xs, {id, name: newName.trim().slice(0, 32), emoji: '✧', role: 'Research specialist', instructions: 'Investigate the assigned problem and return useful findings to the orchestrator.', tools: ['read_file'], color: palette[agents.length % palette.length]}]); setSelected(id); setCursor(-1); setPlaying(false); setShowAdd(false); setNotice('Specialist recruited. They join your next run.')}

  const heading = learning
    ? {title: activeEntry ? activeEntry.title : 'Learn how agents work.', text: activeUnitId ? 'Predict, compare two runs, then build it in Python.' : activeLesson ? 'Follow the guide. Watch each moment unfold in the office.' : 'Pick a lesson. Start with Part 1 if you’re new to agents.'}
    : mode === 'simulate'
      ? {title: 'Preview a mission, free.', text: 'See what Live would do with your team: the same plan, tool calls and approvals, on a sample project. The model’s choices are scripted, so nothing is sent to an AI provider.'}
      : {title: 'Run a real mission.', text: `Your briefing and team instructions are sent to ${providerName || 'your AI provider'}. Each run is billed to your API account.`}
  const timelineTitle = learning ? 'Lesson trace' : mode === 'live' ? 'Live trace' : 'Simulation timeline'
  const timelineHint = learning ? 'EXPLORE FREELY · THE GUIDE MOVES THE LESSON ON' : mode === 'live' ? (live.active ? 'STREAMING · PAUSING THE VIEW DOES NOT CANCEL' : live.events.length ? 'RECORDED TRACE' : 'NO MISSION YET') : 'SCRIPTED REPLAY'
  const emptyTimeline = learning ? (activeLesson ? 'Use the guide to watch a moment, or explore the trace here.' : 'Choose a lesson to load its trace.') : mode === 'live' ? 'Run a live mission to see real events here.' : 'Pick a mission and press Run simulation, or select an event to explore.'

  return {modes, missionOptions, speeds, mode, setMode, agents, setAgents, selected, setSelected, task, setTask, scenarioId, events, speed, setSpeed, cursor, setCursor, playing, setPlaying, tab, setTab, panel, setPanel, edit, setEdit, error, notice, setNotice, showAdd, setShowAdd, newName, setNewName, showHelp, setShowHelp, activeLessonId, activeUnitId, activeEntry, nextEntry, unitProgress, unitAction, markLessonDone, learningSave, saveLearning, lessonProgress, lessonPreview, setLessonPreview, uiTheme, toggleUiTheme, completedLessons, sidebar, setSidebar, theme, setTheme, motionEnabled, setMotionEnabled, cameraReset, setCameraReset, followLive, setFollowLive, orchestrator, setOrchestrator, budget, setBudget, liveBudget, showKey, setShowKey, showAccess, setShowAccess, importer, live, providerName, provider, status, liveCost, workspace, reducedMotion, motion, scroller, officeRef, fullscreen, learning, activeLesson, lessonIndex, timeline, liveLocked, displayAgents, lead, modelList, readOnly, scenario, simStale, facts, liveMission, liveMissionProject, event, eventUsage, current, statuses, tasks, lessonTargetId, toggleFullscreen, switchMode, start, rewind, runMission, chooseScenario, applyMissionWorkspace, chooseLiveMission, tryMissionLive, newLiveMission, startLesson, backToLessons, simulateLesson, tryLessonLive, lessonAction, inspectEvent, watchLessonStep, saveCode, patch, exportTeam, importTeam, addAgent, heading, timelineTitle, timelineHint, emptyTimeline}
}
export type Studio = ReturnType<typeof useStudio>

/** The original interface, kept behind the interface toggle. */
function ClassicApp({s, onSwitchUi}: {s: Studio; onSwitchUi: () => void}) {
  const {mode, agents, selected, setSelected, task, setTask, scenarioId, speed, setSpeed, cursor, setCursor, playing, setPlaying, tab, setTab, panel, setPanel, edit, setEdit, error, notice, showAdd, setShowAdd, newName, setNewName, showHelp, setShowHelp, activeLessonId, activeUnitId, activeEntry, nextEntry, unitProgress, unitAction, markLessonDone, learningSave, saveLearning, lessonProgress, lessonPreview, setLessonPreview, uiTheme, toggleUiTheme, completedLessons, sidebar, setSidebar, theme, setTheme, setMotionEnabled, cameraReset, setCameraReset, followLive, setFollowLive, setOrchestrator, budget, setBudget, liveBudget, showKey, setShowKey, showAccess, setShowAccess, importer, live, providerName, provider, status, liveCost, workspace, reducedMotion, motion, scroller, officeRef, fullscreen, learning, activeLesson, lessonIndex, timeline, liveLocked, displayAgents, lead, modelList, readOnly, scenario, simStale, facts, liveMission, liveMissionProject, event, eventUsage, current, statuses, tasks, lessonTargetId, toggleFullscreen, switchMode, start, rewind, runMission, chooseScenario, applyMissionWorkspace, chooseLiveMission, tryMissionLive, newLiveMission, startLesson, backToLessons, simulateLesson, tryLessonLive, lessonAction, inspectEvent, watchLessonStep, saveCode, patch, exportTeam, importTeam, addAgent, heading, timelineTitle, timelineHint, emptyTimeline} = s
  const timelineControls = (mode === 'live' && live.active
    ? <><button className="btn outline" aria-pressed={followLive} onClick={() => {setFollowLive(value => !value); setPlaying(false)}}>{followLive ? <><Pause size={13}/> Pause view</> : <><Activity size={13}/> Follow live</>}</button><button className="btn danger" disabled={!live.runId} onClick={() => void live.cancel()}><Square size={12}/> Cancel mission</button></>
          : <><button className="iconbtn" disabled={cursor < 0} aria-label="Previous event" onClick={() => {setLessonPreview(false); setFollowLive(false); setPlaying(false); setCursor(x => Math.max(-1, x - 1))}}><ArrowLeft size={17}/></button><button className="iconbtn play-btn" disabled={!timeline.length} aria-label={playing || lessonPreview ? 'Pause replay' : 'Play replay'} onClick={() => {setFollowLive(false); if (lessonPreview) {setLessonPreview(false); setPlaying(false)} else if (playing) setPlaying(false); else start()}}>{playing || lessonPreview ? <Pause size={16}/> : <Play size={16} fill="currentColor"/>}</button><button className="iconbtn" aria-label="Next event" disabled={cursor >= timeline.length - 1} onClick={() => {setLessonPreview(false); setFollowLive(false); setPlaying(false); setCursor(x => Math.min(timeline.length - 1, x + 1))}}><ArrowRight size={17}/></button>{(mode !== 'live' || live.events.length > 0) && <label className="speed-control" title="Playback speed"><select aria-label="Playback speed" value={speed} onChange={e => setSpeed(Number(e.target.value))}>{speeds.map(value => <option key={value} value={value}>{value}×</option>)}</select></label>}<button className="iconbtn" aria-label="Reset timeline" disabled={!timeline.length && mode !== 'simulate'} onClick={rewind}><RotateCcw size={16}/></button></>)
  const unitView = activeUnitId && <Suspense fallback={<div className="office-loading" role="status">Loading the lesson…</div>}><UnitLessonView lessonId={activeUnitId} progress={unitProgress[activeUnitId] ?? initialUnitProgress} onAction={unitAction} done={completedLessons.includes(activeUnitId)} onMarkDone={() => markLessonDone(activeUnitId)} saveState={learningSave} onRetrySave={saveLearning} onExit={backToLessons} onNextLesson={nextEntry ? () => startLesson(nextEntry.id) : undefined}/></Suspense>
  return <div className={`app ${activeLesson ? 'is-learning' : ''} ${activeUnitId ? 'is-unit' : ''} ${!sidebar ? 'is-nav-collapsed' : ''}`} data-mode={mode}>
    <header className="topbar">
      <div className="mark"><span className="mark-symbol">⬡</span><span>AGENT<span className="word-accent">VERSE</span></span><span className="version">ALPHA / 0.9</span></div>
      <div className="mode-switch" role="group" aria-label="Mode">{modes.map(item => {const Icon = item.icon; return <button key={item.id} data-for={item.id} aria-pressed={mode === item.id} disabled={live.active && mode !== item.id} title={live.active && mode !== item.id ? 'Cancel the live mission or wait for it to finish before switching' : item.hint} onClick={() => switchMode(item.id)}><Icon size={15}/><span>{item.label}</span>{item.id === 'live' && live.active && <i className="live-pulse" aria-label="Mission running"/>}</button>})}</div>
      <div className="top-actions"><button className="btn theme-toggle" aria-label={`Switch to ${uiTheme === 'dark' ? 'light' : 'dark'} theme`} title={`Switch to ${uiTheme === 'dark' ? 'light' : 'dark'} theme`} onClick={toggleUiTheme}>{uiTheme === 'dark' ? <Moon size={15}/> : <Sun size={15}/>}<span>{uiTheme === 'dark' ? 'Dark' : 'Light'}</span></button><button className="btn muted" onClick={() => setShowHelp(true)}><CircleHelp size={15}/> <span>Guide</span></button><button className="btn accent ui-switch" title="Switch to the new interface" onClick={onSwitchUi}><Sparkles size={15}/> <span>New UI</span></button></div>
    </header>

    <div className="mode-banner" role="status">
      {learning && <><span className="mode-banner-name"><BookOpen size={14}/> Learn</span><span className="mode-banner-text">{activeEntry ? `Lesson ${lessonIndex + 1} of ${catalogue.length} · ${activeEntry.title}` : `${completedLessons.length} of ${catalogue.length} lessons done`}</span><span className="banner-chip">Scripted · Free · No API calls</span></>}
      {mode === 'simulate' && <><span className="mode-banner-name"><FlaskConical size={14}/> Simulate</span><span className="mode-banner-text">What Live would do with your team, scripted. Edits apply to the next run.</span><span className="banner-chip">Scripted · Free · No API calls</span></>}
      {mode === 'live' && <><span className="mode-banner-name"><Radio size={14}/> Live</span><span className="mode-banner-text">{providerName || 'AI provider'}{live.session?.model ? ` · ${live.session.model}` : ''} <span className={`status-pill tone-${status.tone}`}><i/>{status.label}</span>{live.connection === 'locked' && <span className="banner-help">Live is by invitation. Enter your access code to use it.</span>}{live.connection === 'locked' && <button className="key-chip" onClick={() => setShowAccess(true)}><LockKeyhole size={11}/>Access code</button>}{live.connection === 'setup' && provider && <span className="banner-help">{localRuntime ? <>{live.session?.keyEntry ? 'Enter an API key, or set' : 'Set'} {provider.keyVariable} and {provider.modelVariable} in .env, then restart npm run dev.</> : 'Enter your API key to run Live missions.'}</span>}{live.session?.keyEntry && live.connection !== 'locked' && <button className="key-chip" disabled={live.active} onClick={() => setShowKey(true)}><KeyRound size={11}/>{live.session.byok ? 'Your key' : 'Use your key'}</button>}</span><span className="banner-chip">Real API calls · billed to {live.session?.byok ? 'your key' : 'your account'}{live.events.length > 0 ? ` · ${formatCost(liveCost)} so far` : ''}</span></>}
    </div>

    <div className={`main-grid ${sidebar ? '' : 'nav-collapsed'} ${activeLesson ? 'lesson-active' : ''}`}>
      <nav className="sidebar" aria-label={learning ? 'Lessons' : 'Your team'}>
        {!sidebar ? <button className="expand-nav" onClick={() => setSidebar(true)} title="Expand side menu" aria-label="Expand side menu"><PanelLeftOpen size={18}/></button> : learning ? <>
          <div className="nav-section-label">LESSONS</div>
          {parts.map(part => <React.Fragment key={part.id}><div className="side-part-label nav-text">PART {part.id} · {part.title}</div>{catalogue.filter(lesson => lesson.part === part.id).map(lesson => <button key={lesson.id} className={`side-lesson ${activeLessonId === lesson.id ? 'active' : ''}`} title={lesson.title} aria-current={activeLessonId === lesson.id ? 'page' : undefined} onClick={() => startLesson(lesson.id)}><span className={`side-lesson-num ${completedLessons.includes(lesson.id) ? 'done' : ''}`}>{completedLessons.includes(lesson.id) ? <Check size={11}/> : catalogue.indexOf(lesson) + 1}</span><span className="nav-text">{lesson.title}</span></button>)}</React.Fragment>)}
          {activeEntry && <button className="add-mini" onClick={backToLessons} title="All lessons"><ArrowLeft size={14}/> <span className="nav-text">All lessons</span></button>}
          <div className="side-bottom"><div className="lesson-icon"><Sparkles size={19}/></div><strong>YOUR PROGRESS</strong><h3>{completedLessons.length} of {catalogue.length}<br/>lessons done</h3><div className="progress"><span style={{width: `${completedLessons.length / catalogue.length * 100}%`}}/></div></div>
        </> : <>
          <div className="nav-section-label">YOUR TEAM</div>
          {displayAgents.map(a => <button className={`mini-agent ${selected === a.id ? 'active' : ''}`} key={a.id} title={a.name} onClick={() => {setSelected(a.id); setPanel('agent')}}><span className="tiny-orb" style={{background: a.color}}/><span className="nav-text">{a.name}</span></button>)}
          <button className="add-mini" onClick={() => setShowAdd(true)} disabled={agents.length >= 6 || readOnly} title="Add specialist"><Plus size={14}/> <span className="nav-text">Add specialist</span></button>
          <div className="team-file"><button className="btn outline" onClick={exportTeam} title="Download this team as JSON"><Download size={12}/> <span className="nav-text">Export</span></button><button className="btn outline" disabled={readOnly} onClick={() => importer.current?.click()} title="Load a team from a JSON file"><Upload size={12}/> <span className="nav-text">Import</span></button><input ref={importer} type="file" accept="application/json,.json" hidden onChange={e => void importTeam(e.target.files?.[0])}/></div>
          <p className="side-note">Simulate and Live share this team. It is saved in this browser.</p>
        </>}
        {sidebar && <button className="collapse" onClick={() => setSidebar(false)} title="Collapse side menu" aria-label="Collapse side menu"><PanelLeftClose size={16}/> Collapse</button>}
      </nav>

      {unitView ? <main className="work-area unit-area">{unitView}</main> : <main className="work-area">
        <div className="world-header"><div><h1 tabIndex={-1}>{heading.title}</h1><p>{heading.text}</p></div><div className="world-actions">{!learning && <><span className="team-count"><Users size={15}/> {displayAgents.length} SPECIALISTS</span><button className="btn outline" onClick={() => setShowAdd(true)} disabled={agents.length >= 6 || readOnly}><Plus size={15}/> Add agent</button></>}</div></div>

        {!learning && <div className="mission-entry">
          <div className="mission-caption"><Sparkles size={14}/> {mode === 'simulate' ? 'MISSION' : 'MISSION BRIEFING'}{simStale && <span className="stale-chip">Team or mission changed · run again to update</span>}</div>
          {mode === 'live' && <select className="scenario-select live-mission-select" aria-label="Prepared mission" value={liveMission?.id ?? ''} disabled={live.active} onChange={e => chooseLiveMission(e.target.value)}><option value="">Your own briefing</option>{missionOptions}</select>}
          <div className="task-row">{mode === 'simulate'
            ? <select className="scenario-select" aria-label="Simulation mission" value={scenarioId} onChange={e => chooseScenario(e.target.value)}>{missionOptions}</select>
            : <><input aria-label="Mission briefing" maxLength={8000} disabled={live.active} value={task} onChange={e => setTask(e.target.value)} placeholder="Describe a task for your agents…"/><label className="budget-field" title="Stop the mission once its estimated cost reaches this amount. Leave empty for no cap.">Budget $<input aria-label="Mission budget in US dollars" inputMode="decimal" disabled={live.active} value={budget} onChange={e => setBudget(e.target.value)} placeholder="none" aria-invalid={parseBudget(budget) === null}/></label></>}<button className="btn accent run-btn" disabled={(mode === 'live' && !task.trim()) || live.active || (mode === 'live' && live.connection !== 'ready')} onClick={runMission}>{mode === 'live' ? <Radio size={15}/> : <Play size={15} fill="currentColor"/>} {live.active ? 'Mission running…' : mode === 'live' ? `Run with ${providerName || 'provider'}` : 'Run simulation'}</button></div>
          {mode === 'simulate' && <div className="scenario-meta"><p>“{scenario.briefing}”</p><p>{scenario.summary}</p><div className="scenario-facts"><span>{facts.assigned} of {facts.team} specialists</span><span>~{formatSeconds(facts.seconds)} mission time</span><span>{facts.calls} model call{facts.calls === 1 ? '' : 's'} in Live</span>{facts.approvals > 0 && <span>{facts.approvals} approval{facts.approvals === 1 ? '' : 's'}</span>}{facts.fixRounds > 0 && <span>{facts.fixRounds} fix round{facts.fixRounds === 1 ? '' : 's'}</span>}<span>{facts.project ? `Sample project: ${facts.project.name}` : 'No project, so no tools'}</span></div><button className="lesson-text-button mission-live-link" disabled={live.active} onClick={() => tryMissionLive(scenario)}>Run this mission live <ArrowRight size={13}/></button></div>}
          {mode === 'live' && <WorkspaceBar live={live} disabled={live.active || live.connection === 'unavailable' || live.connection === 'checking' || live.connection === 'locked'}/>}
          {mode === 'live' && liveMission && !live.active && (liveMissionProject?.name ?? '') !== (workspace ?? '') && <p className="mission-sync"><FlaskConical size={13}/><span>{liveMissionProject ? `Simulate runs this mission on the sample project ${liveMissionProject.name}.` : 'Simulate runs this mission without a workspace, so agents have no tools.'}</span><button className="btn outline" disabled={live.connection === 'unavailable' || live.connection === 'checking'} onClick={() => void applyMissionWorkspace(liveMission)}>{liveMissionProject ? 'Use it here' : 'Remove workspace'}</button></p>}
          {mode === 'live' && <p className="run-cost"><ShieldAlert size={13}/> Sends your briefing and team instructions to {providerName || 'your provider'}. {workspace ? ` Specialists with read_file, list_files or search can read ${workspace}. With write_file they can change or create files (create_files batches new ones); each write asks you first and changes only a copy you can download.` : ' Without a workspace, agents return text and code drafts only.'} The budget stops new model calls once the estimate reaches it.</p>}
          {mode === 'live' && <LiveMission live={live} locked={liveLocked} agents={displayAgents} onNewMission={newLiveMission}/>}
          {notice && <div className="notice" role="status">{notice}</div>}
        </div>}

        <div className="studio-toolbar"><div className="studio-location"><span className="live-light"/> STUDIO 001 <span className="studio-subtitle">ROBOTICS LAB</span></div><div className="studio-controls"><label className="lighting-control">Lighting<select aria-label="Studio lighting" value={theme} onChange={e => setTheme(e.target.value as StudioTheme)}><option value="midnight">Midnight</option><option value="daybreak">Daybreak</option></select></label><button className="motion-control" aria-pressed={motion} disabled={reducedMotion} title={reducedMotion ? 'Reduced motion is enabled in your system settings' : 'Toggle robot and handoff animations'} onClick={() => setMotionEnabled(value => !value)}><Activity size={13}/>{reducedMotion ? 'Reduced motion' : motion ? 'Motion on' : 'Motion off'}</button></div></div>
        <div ref={officeRef} className={`canvas-wrap studio-${theme} ${fullscreen ? 'is-fullscreen' : ''}`}><div className="canvas-label">OPERATIONS FLOOR <span className="dim">/ ISOMETRIC VIEW</span></div><Suspense fallback={<div className="office-loading" role="status">Loading the office…</div>}><Office agents={displayAgents} status={statuses} selected={selected} onSelect={id => {setSelected(id); if (mode === 'live') setPanel('agent')}} event={event} playing={lessonPreview || playing || (mode === 'live' && live.state === 'running' && followLive)} motion={motion} theme={theme} cameraReset={cameraReset} tasks={tasks} orchestratorName={lead.name || defaultOrchestrator.name}/></Suspense><div className="canvas-hint"><Compass size={14}/> Drag to orbit · Scroll to zoom · Select a robot</div><div className="canvas-bottom"><span><span className="small-led"/> {event ? `${event.title} · ${formatSeconds(event.seconds)}` : 'Office ready'}</span><button className="iconbtn" title="Reset camera" aria-label="Reset camera" onClick={() => setCameraReset(value => value + 1)}><LocateFixed size={16}/></button><button className="iconbtn" title={fullscreen ? 'Exit full screen (Esc)' : 'Full screen'} aria-label={fullscreen ? 'Exit full screen' : 'Full screen'} aria-pressed={fullscreen} onClick={toggleFullscreen}>{fullscreen ? <Minimize2 size={16}/> : <Maximize2 size={16}/>}</button></div>
          {fullscreen && <div className="fs-dock" role="region" aria-label="Timeline">
            <div className="fs-dock-top"><span className="fs-mode">{modes.find(item => item.id === mode)?.label}{mode === 'simulate' ? ` · ${scenario.title}` : activeLesson ? ` · ${activeLesson.title}` : mode === 'live' && providerName ? ` · ${providerName}` : ''}</span><div className="fs-event">{event ? <><strong>{event.title}</strong><span>{formatSeconds(event.seconds)} · {Math.max(0, cursor + 1)} / {timeline.length}</span></> : <span>{emptyTimeline}</span>}</div><div className="timeline-actions">{timelineControls}</div></div>
            {event && <p className="fs-detail">{event.detail}</p>}
            <div className="fs-strip">{timeline.map((e, i) => <button key={e.id} className={`fs-chip ${cursor === i ? 'chosen' : ''} ${cursor > i ? 'passed' : ''}`} data-kind={e.kind} title={e.title} onClick={() => inspectEvent(e, i)} aria-current={cursor === i ? 'step' : undefined}><i/>{e.title}</button>)}</div>
            <div className="timeline-progress fs-progress"><span style={{width: `${timeline.length ? ((cursor + 1) / timeline.length) * 100 : 0}%`}}/></div>
          </div>}<div className="studio-legend"><span><i className="legend-assigned"/>Assigned</span><span><i className="legend-working"/>Working</span><span><i className="legend-complete"/>Complete</span></div></div>
        {activeLesson && <div className="lesson-scenario"><span>THE EXAMPLE MISSION</span><p>{findScenario(activeLesson.mission).briefing}</p></div>}
      </main>}

      {unitView ? null : learning ? (activeLesson
        ? <LessonGuide lesson={activeLesson} progress={lessonProgress} onAction={lessonAction} onWatch={watchLessonStep} onExit={backToLessons} onSimulate={() => simulateLesson(activeLesson)} onTryLive={() => tryLessonLive(activeLesson)} onReplay={() => startLesson(activeLesson.id)} motion={motion} showingStep={event?.id === activeLesson.steps[lessonProgress.step].eventId} onNextLesson={nextEntry ? () => startLesson(nextEntry.id) : undefined}/>
        : <LessonPicker completed={completedLessons} onStart={startLesson} disabled={live.active}/>)
      : <aside className="inspector">
        {mode === 'live' && <div className="switcher panel-tabs" role="group" aria-label="Right panel"><button className={panel === 'agent' ? 'active' : ''} aria-pressed={panel === 'agent'} onClick={() => setPanel('agent')}><Users size={14}/> Agent</button><button className={panel === 'results' ? 'active' : ''} aria-pressed={panel === 'results'} onClick={() => setPanel('results')}><FileText size={14}/> Results{live.events.length > 0 && <span className="tab-count">{live.events.length}</span>}</button></div>}
        {mode === 'live' && panel === 'results' ? <div className="results-panel">
          <CostSummary live={live} agents={displayAgents} orchestratorName={lead.name} budget={liveBudget}/>
          <ChangedFiles live={live}/>
          <LiveDrafts live={live} agents={displayAgents} orchestratorName={lead.name}/>
          <div className="eyebrow">MISSION OUTPUT</div>
          {event ? <section className="run-output" aria-label="Selected live event output"><div><strong>{event.title}</strong><span>{event.kind} · {formatSeconds(event.seconds)}{eventUsage ? ` · ${formatTokens(eventUsage.inputTokens + eventUsage.outputTokens)} tokens · ${formatCost(eventUsage.cost)}` : ''}</span></div><pre>{event.detail}</pre></section>
            : <p className="results-empty">{live.active ? 'Waiting for the first event…' : 'Run a live mission, then select any event in the trace to read its full output here.'}</p>}
        </div> : <>
          <div className="inspector-head"><div><div className="eyebrow">OBJECT INSPECTOR</div><h2>{current?.name || lead.name}</h2></div><div className="inspect-badge">{current ? 'SUBAGENT' : 'COORDINATOR'}</div></div>
          <div className="profile"><div className="profile-avatar" style={{'--agent-color': current?.color || '#b6a2ff'} as React.CSSProperties}><span>{current?.emoji || '♛'}</span></div><div><strong>{current?.role || 'Team orchestrator'}</strong><p><span className="small-led"/> {statuses[selected] || 'idle'} · {current?.tools.length || 2} tools</p></div></div>
          <div className="switcher"><button className={tab === 'visual' ? 'active' : ''} onClick={() => setTab('visual')}><Settings2 size={14}/> Visual</button><button className={tab === 'code' ? 'active' : ''} onClick={() => setTab('code')}><Code2 size={14}/> Code</button></div>
          {tab === 'visual' ? <div className="inspect-content">{!current && <><label htmlFor="orchestrator-name">ORCHESTRATOR NAME</label><input id="orchestrator-name" className="field" maxLength={32} value={lead.name} disabled={readOnly} onChange={e => setOrchestrator(value => ({...value, name: e.target.value}))} onBlur={() => setOrchestrator(value => ({...value, name: value.name.trim() || defaultOrchestrator.name}))}/></>}<label htmlFor="agent-model">MODEL{mode !== 'live' ? ' (USED IN LIVE)' : ''}</label><ModelPicker id="agent-model" agentId={current?.id || 'orchestrator'} value={(current ? current.model : lead.model) || ''} models={modelList.models} defaultModel={modelList.defaultModel} disabled={readOnly} onChange={model => current ? patch('model', model) : setOrchestrator(value => ({...value, model}))}/><label htmlFor="agent-role">AGENT ROLE</label><input id="agent-role" className="field" value={current?.role || 'Coordinates the team'} disabled={!current || readOnly} onChange={e => patch('role', e.target.value)}/><label htmlFor="agent-instructions">SYSTEM INSTRUCTIONS</label><textarea id="agent-instructions" className="field instruction" value={current?.instructions || 'Plan the mission, delegate tasks to specialists, review their results and report the outcome.'} disabled={!current || readOnly} onChange={e => patch('instructions', e.target.value)}/><div className="field-foot">{liveLocked ? 'This is a snapshot of the team used in the trace. Choose New mission to edit it.' : live.active ? 'The team is locked while the mission runs.' : 'Edits apply to your next run, in Simulate and Live.'}</div><label htmlFor="agent-tools">{mode === 'live' && !workspace ? 'TOOLS (NEED A WORKSPACE IN LIVE)' : 'ALLOWED TOOLS'}</label><input id="agent-tools" className="field" value={current?.tools.join(', ') || 'delegate, review'} disabled={!current || readOnly} onChange={e => patch('tools', e.target.value)}/>{current && mode === 'live' && <div className="field-foot">Live runs read_file, list_files and search{workspace ? ` on ${workspace}` : ' once you choose a workspace folder'}; write_file (which includes create_files for batches of new files) asks you first. Other names are illustrative.</div>}<label>EXECUTION STATE</label><div className="status-card"><Activity size={17}/><div><strong>{(statuses[selected] || 'idle').toUpperCase()}</strong><small>As of selected timeline event</small></div></div></div>
            : <div className="inspect-content"><label>AGENT DEFINITION</label><textarea className="field code-editor" spellCheck={false} readOnly={readOnly} value={edit} onChange={e => setEdit(e.target.value)} aria-label="Agent JSON definition"/><div className="code-note">{readOnly ? 'This team is locked. Choose New mission to edit it.' : 'JSON configures agent roles, instructions, model and tools.'}</div>{error && <div className="validation">{error}</div>}<button className="btn accent full" onClick={saveCode} disabled={!current || readOnly}><Check size={15}/> Apply to office</button></div>}
        </>}
        <div className="inspector-foot"><ShieldAlert size={15}/>{mode === 'live' ? `${providerName || 'Model'} responses through your local runtime. ${workspace ? `Tools work on a copy of ${workspace}; your files are never changed.` : 'Drafts only; no workspace tools.'}` : 'Local scripted simulation. No AI requests are made in this mode.'}</div>
      </aside>}
    </div>

    {!unitView && <section className={`timeline ${activeLesson ? 'lesson-timeline' : ''}`} aria-label={timelineTitle} tabIndex={-1}>
      <div className="timeline-top"><div className="timeline-title"><Activity size={17}/><strong>{timelineTitle}</strong><span>{timelineHint}</span></div>
        <div className="timeline-actions">{timelineControls}
        </div></div>
      <div className="event-scroll" ref={scroller}>{timeline.map((e, i) => <button data-current={i === cursor} key={e.id} className={`event-item ${cursor === i ? 'chosen' : ''} ${cursor > i ? 'passed' : ''} ${lessonTargetId === e.id ? 'lesson-target' : ''}`} onClick={() => inspectEvent(e, i)} aria-current={cursor === i ? 'step' : undefined}><div className="event-meta"><span>{String(i + 1).padStart(3, '0')}</span><span>{lessonTargetId === e.id ? 'THIS MOMENT' : formatSeconds(e.seconds)}</span></div><div className="event-kind">{e.kind === 'delegate' ? <GitBranch size={14}/> : e.kind === 'tool' ? <Terminal size={14}/> : e.kind === 'approval' ? <ShieldAlert size={14}/> : e.kind === 'result' ? <Check size={14}/> : e.kind === 'plan' ? <FileCode size={14}/> : e.kind === 'complete' ? <Sparkles size={14}/> : <Activity size={14}/>} {e.kind}</div><strong>{e.title}</strong></button>)}</div>
      <div className="timeline-footer"><div className="timeline-progress"><span style={{width: `${timeline.length ? ((cursor + 1) / timeline.length) * 100 : 0}%`}}/></div><div className="event-description">{event ? <><span className="event-highlight">{event.title}:</span> {mode === 'live' ? 'Read the full output in the Results tab.' : event.detail}</> : emptyTimeline}</div><span className="stepcount">{Math.max(0, cursor + 1)} / {timeline.length}</span></div>
    </section>}

    {showKey && <KeyDialog live={live} onClose={() => setShowKey(false)}/>}
    {showAccess && <AccessDialog live={live} onClose={() => setShowAccess(false)}/>}
    {showAdd && <Modal label="Recruit an agent" onClose={() => setShowAdd(false)}><div className="modal-head"><h2>Recruit a specialist</h2><button className="iconbtn" onClick={() => setShowAdd(false)} aria-label="Close recruitment"><X size={19}/></button></div><p>Give your team another skill. A new workstation will appear in the office. Simulate and Live share this team.</p><label>AGENT NAME</label><input className="field" aria-label="Agent name" data-autofocus autoFocus maxLength={32} value={newName} onChange={e => setNewName(e.target.value)} onKeyDown={e => {if (e.key === 'Enter') addAgent()}}/><div className="modal-tip"><Sparkles size={17}/> You can edit the new agent's instructions and tools after recruiting it.</div><button className="btn accent full" onClick={addAgent} disabled={!newName.trim()}><Plus size={16}/> Recruit agent</button></Modal>}
    {showHelp && <Modal label="AgentVerse app guide" className="guide-modal" onClose={() => setShowHelp(false)}><div className="modal-head"><div><div className="eyebrow">AGENTVERSE · USER GUIDE</div><h2>Three modes, one office</h2></div><button className="iconbtn" onClick={() => setShowHelp(false)} aria-label="Close app guide"><X size={19}/></button></div><p>Choose a mode at the top of the screen. The colour strip, the banner under the top bar and the main buttons always show which mode you are in.</p><div className="guide-grid">
      <section className="guide-card" data-for="learn"><h3><BookOpen size={15}/> Learn <small>amber</small></h3><p>Guided lessons with a prepared example mission. Choose a lesson, use each Watch button to see a moment in the office, read what happened, then answer one question. The timeline is there to explore; only the guide moves the lesson on. Progress is kept if you switch modes and saved in this browser when you finish.</p></section>
      <section className="guide-card" data-for="simulate"><h3><FlaskConical size={15}/> Simulate <small>teal</small></h3><p>A free preview of what Live would do with your team. Pick a prepared mission and choose <strong>Run simulation</strong>: you see the same plan, tool calls, approvals and wording as a live run, on a small sample project. Only the model’s choices are scripted. Change an agent’s tools, model or name and run again to see the difference; specialists join only when the mission needs them. <strong>Run this mission live</strong> opens the same mission in Live. Nothing is sent to an AI provider.</p></section>
      <section className="guide-card" data-for="live"><h3><Radio size={15}/> Live <small>coral</small></h3><p>A real mission through your local runtime. The banner shows the provider, model and whether it is ready. Your briefing and team instructions are sent to that provider and billed to your API account. While a mission runs, use <strong>Follow live / Pause view</strong> and <strong>Cancel mission</strong> on the trace; read outputs in the <strong>Results</strong> tab. Afterwards, choose <strong>New mission</strong> to edit the team again.</p></section>
      <section className="guide-card"><h3><Compass size={15}/> Explore the office</h3><ul><li>Drag the floor to orbit; scroll over it to zoom.</li><li>Select a robot on the floor or in the team list to inspect it.</li><li>Use Lighting, Motion and Reset camera to adjust the view.</li></ul></section>
    </div><div className="modal-tip"><ShieldAlert size={17}/> Simulate and Live share one team. Lessons always use their own prepared team, so they never change yours. The full guide is in <a className="guide-link" href="/docs/user-guide.md" target="_blank" rel="noreferrer">docs/user-guide.md</a>.</div><button className="btn accent full" onClick={() => setShowHelp(false)}>Back to the office <FastForward size={16}/></button></Modal>}
  </div>
}

function App() {
  const studio = useStudio()
  const [shell, toggleShell] = useShell()
  return shell === 'classic' ? <ClassicApp s={studio} onSwitchUi={toggleShell}/> : <NextApp s={studio} onSwitchUi={toggleShell}/>
}

createRoot(document.getElementById('root')!).render(<React.StrictMode><App/></React.StrictMode>)
