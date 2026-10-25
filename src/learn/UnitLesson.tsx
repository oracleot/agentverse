import {useEffect, useRef, useState} from 'react'
import {ArrowLeft, ArrowRight, BookOpen, Check, CheckCircle2, Copy, Download, FileCode, FlaskConical, Lightbulb, Lock, RotateCcw, ShieldAlert, Terminal, TriangleAlert, X} from 'lucide-react'
import {Rich} from '../LessonGuide'
import {canOpen, hintLevels, maxPrediction, sectionLabels, sections, type Section, type UnitAction, type UnitProgress} from './progress'
import {practiceLabel, request, spanLabel, unitLessons, type Branch, type Span, type TraceStep, type UnitLesson as Lesson} from './unit1'
import {archiveName, sdkNote, setupSteps, type Code, type Step} from './practice'
import {downloadProject} from './project'
import './unit.css'

export type SaveState = 'saved' | 'unsaved'

/** A fixture excerpt with its real line numbers. */
function Excerpt({span, caption}: {span: Span; caption?: string}) {
  return <figure className="lesson-code unit-code">
    <figcaption><FileCode size={12}/> {caption ? <>{caption} · </> : null}{spanLabel(span)}</figcaption>
    <pre><code>{span.text.split('\n').map((line, index) => <span key={index} className="unit-code-line"><i aria-hidden="true">{span.start + index}</i>{line || ' '}</span>)}</code></pre>
  </figure>
}

function StepBody({step}: {step: TraceStep}) {
  return <>
    {step.lines.map(line => <p key={line}>{line}</p>)}
    {step.spans.map(span => <Excerpt key={spanLabel(span)} span={span}/>)}
    {step.paths && <ul className="unit-paths">{step.paths.map(path => <li key={path}><code>{path}</code></li>)}</ul>}
    {step.answer && <dl className="unit-answer" aria-label="Parsed reply">
      <dt>Diagnosis</dt><dd>{step.answer.diagnosis}</dd>
      <dt>Citations</dt><dd>{step.answer.citations.length ? step.answer.citations.map(spanLabel).join('; ') : 'None'}</dd>
      <dt>Caveat</dt><dd>{step.answer.caveat}</dd>
    </dl>}
  </>
}

const kindLabel: Record<TraceStep['kind'], string> = {request: 'Request', response: 'Reply', tool: 'Your code', stop: 'Stop'}

/** One scripted run, in order. Collapsed steps open on demand; evidence steps are marked and open. */
function Trace({branch, evidence, collapsed = false}: {branch: Branch; evidence: Set<string>; collapsed?: boolean}) {
  return <ol className="unit-trace" aria-label={`${branch.label}: steps in order`}>
    {branch.steps.map((step, index) => {
      const marked = evidence.has(`${branch.id}/${step.id}`)
      const head = <><span className="unit-trace-num" aria-hidden="true">{index + 1}</span><span className="unit-trace-kind">{kindLabel[step.kind]}</span><strong>{step.title}</strong>{marked && <span className="unit-evidence-tag">Evidence</span>}</>
      return <li key={step.id} id={`trace-${branch.id}-${step.id}`} data-kind={step.kind} className={marked ? 'is-evidence' : undefined} tabIndex={-1}>
        {collapsed
          ? <details open={marked}><summary>{head}</summary><div className="unit-trace-body"><StepBody step={step}/></div></details>
          : <><div className="unit-trace-head">{head}</div><div className="unit-trace-body"><StepBody step={step}/></div></>}
      </li>
    })}
  </ol>
}

/** Code to type or paste, with its file name (or Terminal) and a copy button. */
function CodeBlock({code}: {code: Code}) {
  const [copied, setCopied] = useState(false)
  const copy = () => void navigator.clipboard?.writeText(code.code).then(() => {setCopied(true); window.setTimeout(() => setCopied(false), 1800)}, () => { /* Selecting the text still works. */ })
  return <figure className="lesson-code unit-snippet">
    <figcaption>{code.file ? <><FileCode size={12}/> {code.file}</> : <><Terminal size={12}/> Terminal</>}<button className="unit-copy" onClick={copy} aria-label={`Copy ${code.file ? `the ${code.file} code` : 'the command'}`}>{copied ? <Check size={12}/> : <Copy size={12}/>} {copied ? 'Copied' : 'Copy'}</button></figcaption>
    <pre><code>{code.code.replace(/\n$/, '')}</code></pre>
  </figure>
}

function PracticeStep({step}: {step: Step}) {
  const [shown, setShown] = useState(false)
  return <li>
    <p><Rich text={step.text}/></p>
    {step.code && <CodeBlock code={step.code}/>}
    {step.check && <p className="unit-step-check"><CheckCircle2 size={14}/><span><Rich text={step.check}/></span></p>}
    {step.solution && (shown
      ? <><p className="unit-note">One way to finish it. Compare it with yours rather than pasting it over.</p><CodeBlock code={step.solution}/></>
      : <button className="lesson-text-button" onClick={() => setShown(true)}>Stuck? Show one way to finish it</button>)}
  </li>
}

function Setup() {
  return <ol className="unit-numbered">{setupSteps.map((step, position) => <li key={step.text}>
    <p><Rich text={step.text}/></p>
    {position === 0 && <button className="btn outline unit-download" onClick={downloadProject}><Download size={14}/> Download {archiveName}.zip</button>}
    {step.code && <CodeBlock code={step.code}/>}
    {step.check && <p className="unit-step-check"><CheckCircle2 size={14}/><span><Rich text={step.check}/></span></p>}
  </li>)}</ol>
}

function PracticeLabel() {
  return <p className="unit-practice-label"><FlaskConical size={14}/><span>{practiceLabel}</span></p>
}

export default function UnitLesson({lessonId, progress, onAction, done, onMarkDone, saveState, onRetrySave, onExit, onNextLesson}: {
  lessonId: string
  progress: UnitProgress
  onAction: (action: UnitAction) => void
  done: boolean
  onMarkDone: () => void
  saveState: SaveState
  onRetrySave: () => void
  onExit: () => void
  onNextLesson?: () => void
}) {
  const lesson = unitLessons.find(item => item.id === lessonId) as Lesson
  const scroller = useRef<HTMLElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  /** A trace step to bring into view once its section has rendered. */
  const [target, setTarget] = useState<string | null>(null)
  const {section} = progress
  const index = sections.indexOf(section)
  const answered = progress.answer !== null
  const correct = progress.answer === lesson.question.correct
  const evidence = new Set(correct || progress.solution ? lesson.evidence.map(item => `${item.runId}/${item.eventId}`) : [])

  useEffect(() => {
    if (target) return
    scroller.current?.scrollTo({top: 0})
    if (window.matchMedia('(max-width: 820px)').matches) scroller.current?.scrollIntoView({block: 'start', behavior: 'instant'})
    heading.current?.focus({preventScroll: true})
  }, [lessonId, section])
  useEffect(() => {
    if (!target) return
    const element = document.getElementById(target)
    element?.scrollIntoView({block: 'center', behavior: 'instant'})
    element?.focus({preventScroll: true})
    setTarget(null)
  }, [target])

  const go = (next: Section) => onAction({type: 'go', section: next})
  const showEvidence = (runId: string, eventId: string) => {go('compare'); setTarget(`trace-${runId}-${eventId}`)}
  const branchName = (runId: string) => lesson.branches.find(branch => branch.id === runId)?.label || runId
  const stepName = (runId: string, eventId: string) => lesson.branches.find(branch => branch.id === runId)?.steps.find(step => step.id === eventId)?.title || eventId
  const [baseline, changed] = lesson.branches
  const nextSection = sections[index + 1]
  const requestDetails = <details className="unit-request"><summary>See the exact instructions and task every run sends</summary>
    <h3>Instructions</h3><p>{request.instructions}</p>
    <h3>Task</h3><p>{request.task}</p>
  </details>

  return <article className="unit-lesson" ref={scroller} aria-labelledby="unit-lesson-title">
    <header className="unit-head">
      <div className="unit-head-top">
        <button className="lesson-text-button unit-back" onClick={onExit}><ArrowLeft size={14}/> All lessons</button>
        <span className="unit-meta">Part 1 · Lesson {lesson.number} of {unitLessons.length} · {lesson.topic}{done ? ' · Marked done' : ''}</span>
      </div>
      <h1 id="unit-lesson-title">{lesson.title}</h1>
      <p>{lesson.summary}</p>
      <nav aria-label="Lesson sections"><ol className="unit-steps">{sections.map((item, position) => {
        const open = canOpen(progress, item)
        return <li key={item}><button aria-current={item === section ? 'step' : undefined} className={position < index ? 'is-past' : undefined} disabled={!open} aria-describedby={open ? undefined : 'unit-locked-note'} onClick={() => go(item)}>
          <span aria-hidden="true">{open ? position + 1 : <Lock size={11}/>}</span>{sectionLabels[item]}
        </button></li>
      })}</ol><span id="unit-locked-note" className="sr-only">Opens after you save your prediction.</span></nav>
    </header>

    <section className="unit-body" aria-labelledby="unit-section-title">
      <h2 id="unit-section-title" ref={heading} tabIndex={-1}>{section === 'baseline' ? baseline.label : section === 'change' ? changed.label : section === 'check' ? 'Check your understanding' : sectionLabels[section]}</h2>

      {section === 'idea' && <>
        <div className="unit-outcomes"><span>By the end you can</span><ul>{lesson.outcomes.map(item => <li key={item}>{item}</li>)}</ul></div>
        {lesson.idea.map(item => <div key={item.text} className="unit-idea"><p><Rich text={item.text}/></p>{item.span && <Excerpt span={item.span} caption={item.caption}/>}</div>)}
        {lesson.isolation && <div className="unit-isolation"><span><ShieldAlert size={14}/> {lesson.isolation.title}</span>{lesson.isolation.paragraphs.map(item => <p key={item}>{item}</p>)}</div>}
        {requestDetails}
      </>}

      {section === 'predict' && <>
        <p className="unit-lead"><Rich text={lesson.prediction}/></p>
        {progress.predicted
          ? <div className="unit-callout"><Lock size={15}/><div><strong>Your prediction</strong><p className="unit-quote">{progress.prediction}</p><p>Saved. It can’t be edited now, so you can compare it honestly with what happens.</p></div></div>
          : <>
              <label className="unit-label" htmlFor="unit-prediction">Your prediction</label>
              <textarea id="unit-prediction" className="field unit-textarea" maxLength={maxPrediction} value={progress.prediction} onChange={e => onAction({type: 'draft', text: e.target.value})} placeholder="A sentence or two is plenty." aria-describedby="unit-prediction-note"/>
              <p id="unit-prediction-note" className="unit-note">Any answer is fine. The point is to commit before you look. Your prediction stays in this browser.</p>
              <button className="btn accent" disabled={!progress.prediction.trim()} onClick={() => onAction({type: 'predict'})}>Save and see run 1 <ArrowRight size={15}/></button>
            </>}
      </>}

      {section === 'baseline' && <>
        <PracticeLabel/>
        <p className="unit-lead"><strong>{lesson.variable.label}: {baseline.value}.</strong> Read the steps in order. Steps with code open to show it.</p>
        <Trace branch={baseline} evidence={evidence}/>
      </>}

      {section === 'change' && <>
        <PracticeLabel/>
        <div className="unit-diff" role="group" aria-label={`The one change: ${lesson.variable.label}`}>
          <div><span>{baseline.label}</span><strong>{baseline.value}</strong></div>
          <ArrowRight size={18} aria-hidden="true"/>
          <div className="is-changed"><span>{changed.label}</span><strong>{changed.value}</strong></div>
        </div>
        <p className="unit-note">Only the {lesson.variable.label.toLowerCase()} changes. The model, instructions, task and other settings are the same, and run 2 starts fresh, with nothing from run 1.</p>
        <Trace branch={changed} evidence={evidence}/>
      </>}

      {section === 'compare' && <>
        <PracticeLabel/>
        <div className="unit-callout"><Lightbulb size={15}/><div><strong>You predicted</strong><p className="unit-quote">{progress.prediction}</p></div></div>
        <div className="unit-look"><span>Look for</span><ul>{lesson.lookFor.map(item => <li key={item}><Rich text={item}/></li>)}</ul></div>
        <div className="unit-branches">{lesson.branches.map(branch => <section key={branch.id} className="unit-branch" aria-label={branch.label}>
          <header><span>{branch.label}</span><strong>{lesson.variable.label}: {branch.value}</strong></header>
          <Trace branch={branch} evidence={evidence} collapsed/>
        </section>)}</div>
      </>}

      {section === 'check' && <>
        <PracticeLabel/>
        <p className="unit-lead"><Rich text={lesson.question.prompt}/></p>
        <div className="lesson-answers" role="group" aria-label="Answers">{lesson.question.options.map((option, position) => {
          const chosen = progress.answer === option.id
          const state = chosen ? (option.id === lesson.question.correct ? 'is-correct' : 'attempted') : ''
          return <button key={option.id} className={`lesson-answer ${state}`} aria-pressed={chosen} onClick={() => onAction({type: 'answer', option: option.id})}><span>{state === 'is-correct' ? <Check size={13} aria-label="Correct"/> : state === 'attempted' ? <X size={13} aria-label="Not quite"/> : String.fromCharCode(65 + position)}</span><Rich text={option.text}/></button>
        })}</div>
        <div role="status" aria-live="polite">{answered && <div className={`unit-feedback ${correct ? 'is-correct' : ''}`}>
          <strong>{correct ? 'That’s it.' : 'Not quite.'}</strong>
          <p><Rich text={lesson.question.options.find(option => option.id === progress.answer)?.feedback || ''}/></p>
          {!correct && <button className="lesson-text-button" onClick={() => go('compare')}><RotateCcw size={13}/> Look at the comparison again</button>}
        </div>}</div>
        {(correct || progress.solution) && <div className="unit-observation"><span>What happened</span><p><Rich text={lesson.observation}/></p></div>}
        {(correct || progress.solution) && <div className="unit-evidence"><span>Where the answer comes from</span><ul>{lesson.evidence.map(item => <li key={`${item.runId}/${item.eventId}`}><button className="lesson-text-button" onClick={() => showEvidence(item.runId, item.eventId)}>{branchName(item.runId)}: {stepName(item.runId, item.eventId)} <ArrowRight size={12}/></button></li>)}</ul></div>}
        <div className="unit-help">
          {lesson.question.hints.slice(0, progress.hints).map((hint, level) => <p key={hint} className="unit-hint"><Lightbulb size={14}/><span><strong>Hint {level + 1}</strong> <Rich text={hint}/></span></p>)}
          {progress.hints < hintLevels && <button className="btn outline" onClick={() => onAction({type: 'hint'})}><Lightbulb size={14}/> {progress.hints ? 'Another hint' : 'Show a hint'} <small>({progress.hints + 1} of {hintLevels})</small></button>}
          {progress.solution
            ? <div className="unit-solution"><strong>Worked solution</strong><p><Rich text={lesson.question.solution}/></p></div>
            : <button className="lesson-text-button" onClick={() => onAction({type: 'solution'})}>Show the worked solution</button>}
        </div>
      </>}

      {section === 'practice' && <>
        <p className="unit-lead"><strong>{lesson.practice.title}.</strong> <Rich text={lesson.practice.goal}/></p>
        <p className="unit-callout"><CheckCircle2 size={15}/><span><strong>When it works</strong><Rich text={lesson.practice.see}/></span></p>

        <h3 className="unit-h3">Before you start</h3>
        {lesson.practice.before.length > 0
          ? <>
              <ul className="unit-before">{lesson.practice.before.map(item => <li key={item}><Rich text={item}/></li>)}</ul>
              <details className="unit-request"><summary>New here? Set up Python, the project and your key</summary><Setup/></details>
            </>
          : <Setup/>}
        <p className="unit-note">{sdkNote}</p>

        <h3 className="unit-h3">Steps</h3>
        <ol className="unit-numbered">{lesson.practice.steps.map(step => <PracticeStep key={step.text} step={step}/>)}</ol>

        {lesson.practice.tests && <>
          <h3 className="unit-h3">Test it</h3>
          <p><Rich text={lesson.practice.tests.intro}/></p>
          {lesson.practice.tests.code && <CodeBlock code={lesson.practice.tests.code}/>}
          <ul className="unit-tests">{lesson.practice.checks.map(check => <li key={check.id}>
            {check.try && <p><Rich text={check.try}/></p>}
            {check.code && <CodeBlock code={{code: check.code, file: 'Python'}}/>}
            <p className="unit-step-check"><ArrowRight size={14}/><span><strong>You should see:</strong> <Rich text={check.expect}/></span></p>
          </li>)}</ul>
          {lesson.practice.tests.note && <p className="unit-note">{lesson.practice.tests.note}</p>}
        </>}

        <p className="unit-finish"><CheckCircle2 size={15}/><span><Rich text={lesson.practice.done}/></span></p>
        {requestDetails}
        <div className="unit-done">
          {done
            ? <p className="unit-done-state"><CheckCircle2 size={16}/> You marked this lesson done.</p>
            : <><button className="btn accent" onClick={onMarkDone}><Check size={15}/> Mark this lesson done</button><p className="unit-note">This is a note for yourself. Nothing checks your code yet.</p></>}
          <p className={`unit-save ${saveState === 'unsaved' ? 'is-unsaved' : ''}`} role="status">{saveState === 'saved'
            ? <><CheckCircle2 size={13}/> Saved in this browser: your place, prediction and answers.</>
            : <><TriangleAlert size={13}/> Not saved. This browser is blocking storage, so your progress will be lost when you close the tab. <button className="lesson-text-button" onClick={onRetrySave}>Try again</button></>}</p>
        </div>
      </>}
    </section>

    <footer className="unit-foot">
      <button className="btn outline" disabled={index === 0} onClick={() => go(sections[index - 1])}><ArrowLeft size={15}/> Back</button>
      {nextSection
        ? <button className="btn accent" disabled={!canOpen(progress, nextSection)} onClick={() => go(nextSection)}>{sectionLabels[nextSection]} <ArrowRight size={15}/></button>
        : onNextLesson ? <button className="btn accent" onClick={onNextLesson}>Next lesson <ArrowRight size={15}/></button> : <button className="btn accent" onClick={onExit}><BookOpen size={15}/> All lessons</button>}
    </footer>
  </article>
}
