import {useEffect, useRef} from 'react'
import {ArrowLeft, ArrowRight, BookOpen, Check, CheckCircle2, Code2, Eye, FileCode, FlaskConical, HelpCircle, Play, Radio, RotateCcw, X} from 'lucide-react'
import {lessonLength, type Lesson, type LessonAction, type LessonProgress, type Snippet} from './lessons'

/** Lesson text with `backticks` shown as inline code. */
export function Rich({text}: {text: string}) {
  return <>{text.split('`').map((part, index) => index % 2 ? <code key={index}>{part}</code> : part)}</>
}

/** A real excerpt of the app's source, labelled with its file. Wrapped lines hang under their first line so each source line stays distinct. */
function CodeExcerpt({snippet}: {snippet: Snippet}) {
  return <figure className="lesson-code"><figcaption><FileCode size={12}/> {snippet.file}</figcaption><pre><code>{snippet.code.split('\n').map((line, index) => <span key={index} className={line.trim() === '…' ? 'code-line is-gap' : 'code-line'}>{line}</span>)}</code></pre></figure>
}

const stepLabel = {concept: 'THE IDEA', watch: 'WATCH', predict: 'PREDICT, THEN WATCH'}

export function LessonGuide({lesson, progress, onAction, onWatch, onExit, onSimulate, onTryLive, onNextLesson, onReplay, motion, showingStep}: {
  lesson: Lesson
  progress: LessonProgress
  onAction: (action: LessonAction) => void
  onWatch: () => void
  onExit: () => void
  /** Opens the lesson's mission in Simulate with the user's own team. */
  onSimulate: () => void
  /** Opens the same mission in Live, set up as Simulate runs it. */
  onTryLive: () => void
  onNextLesson?: () => void
  onReplay: () => void
  motion: boolean
  showingStep: boolean
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    heading.current?.closest('.lesson-guide-body')?.scrollTo({top: 0})
    heading.current?.focus({preventScroll: true})
    if (window.matchMedia('(max-width: 820px)').matches) {
      const anchor = heading.current?.closest('.lesson-guide-body')?.querySelector('.lesson-step-count') || heading.current
      anchor?.scrollIntoView({block: 'start', behavior: 'instant'})
    }
  }, [lesson.id, progress.phase, progress.step, progress.observed])
  const step = lesson.steps[progress.step]
  const isComplete = progress.phase === 'complete'
  const kinds = new Set(lesson.steps.map(item => item.kind))
  const canWatch = step.kind === 'watch' || (step.kind === 'predict' && progress.prediction !== null)
  return <aside className="lesson-guide" aria-label="Lesson guide">
    <div className="lesson-guide-top"><span className="eyebrow"><BookOpen size={14}/> GUIDED LESSON</span><button className="iconbtn" aria-label="Back to all lessons" title="Back to all lessons" onClick={onExit}><X size={17}/></button></div>
    <div className="lesson-guide-identity"><span>Part {lesson.part} · {lesson.topic}</span><strong>{lesson.title}</strong><small>Scripted simulation · No API usage</small></div>
    <ol className="lesson-stages" aria-label="Lesson stages">{['Walkthrough', 'Quick check', 'Complete'].map((label,index) => {
      const current = progress.phase === 'check' ? 1 : isComplete ? 2 : 0
      return <li key={label} aria-current={current === index ? 'step' : undefined} className={current > index ? 'done' : ''}><span>{current > index ? <Check size={12}/> : index + 1}</span>{label}</li>
    })}</ol>
    <div className="lesson-guide-body" role="region" aria-label="Lesson content" tabIndex={0}>
      {progress.phase === 'intro' && <>
        <span className="guide-kicker">YOUR FIRST MOVE</span>
        <h2 ref={heading} tabIndex={-1}>{kinds.has('concept') ? <>Read the idea.<br/>Then watch it work.</> : <>Watch it happen.<br/>Then make sense of it.</>}</h2>
        <p>{lesson.summary}</p>
        <div className="lesson-how">
          {kinds.has('concept') && <div><Code2 size={18}/><p><strong>Read the idea</strong>Short explanations, with the app’s real code.</p></div>}
          {kinds.has('predict') && <div><HelpCircle size={18}/><p><strong>Predict, then watch</strong>Guess what happens next, then see it in the office.</p></div>}
          {kinds.has('watch') && <div><Eye size={18}/><p><strong>Watch one moment</strong>Use the Watch button to show an event in the office.</p></div>}
          <div><CheckCircle2 size={18}/><p><strong>Try a quick check</strong>Answer one question to finish the lesson.</p></div>
        </div>
        <p className="lesson-reassurance">Everything is prepared. You can explore the timeline freely; only this guide moves the lesson on.</p>
      </>}
      {progress.phase === 'observe' && <>
        <div className="lesson-step-count"><span>{stepLabel[step.kind]}</span><strong>{progress.step + 1} / {lesson.steps.length}</strong></div>
        <div className="lesson-step-track" aria-hidden="true">{lesson.steps.map((_,index) => <span key={index} className={index <= progress.step ? 'filled' : ''}/>)}</div>
        <h2 ref={heading} tabIndex={-1}>{step.title}</h2>
        {step.kind === 'concept' && <>
          {step.body.map(text => <p key={text}><Rich text={text}/></p>)}
          {step.snippet && <CodeExcerpt snippet={step.snippet}/>}
        </>}
        {step.kind === 'predict' && <>
          <p><Rich text={step.question}/></p>
          <div className="lesson-answers" role="group" aria-label="Your prediction">{step.options.map((option, index) => {
            const chosen = progress.prediction === index
            const state = progress.observed ? (index === step.correct ? 'is-correct' : chosen ? 'attempted' : '') : chosen ? 'is-chosen' : ''
            return <button key={option} className={`lesson-answer ${state}`} aria-pressed={chosen} disabled={progress.observed} onClick={() => onAction({type: 'predict', answer: index})}><span>{state === 'is-correct' ? <Check size={13} aria-label="Correct"/> : state === 'attempted' ? <X size={13} aria-label="Your prediction"/> : String.fromCharCode(65 + index)}</span>{option}</button>
          })}</div>
        </>}
        {step.kind !== 'concept' && (progress.observed ? <>
          <div className="lesson-explanation revealed" role="status" aria-live="polite">
            <span><CheckCircle2 size={15}/> {step.kind === 'predict' ? (progress.prediction === step.correct ? 'YOU CALLED IT' : 'NOT QUITE — HERE’S WHAT HAPPENED') : 'WHAT HAPPENED'}</span>
            <p><Rich text={step.explanation}/></p>
            {!motion && <small>Motion is off. The station labels and selected event show the same state.</small>}
          </div>
          {step.snippet && <CodeExcerpt snippet={step.snippet}/>}
        </> : step.kind === 'watch' && <>
          <p><Rich text={step.instruction}/></p>
          <p className="lesson-reassurance">The office will show this moment, then the explanation appears here.</p>
        </>)}
      </>}
      {progress.phase === 'check' && <>
        <span className="guide-kicker">ONE QUICK CHECK</span>
        <h2 ref={heading} tabIndex={-1}>{lesson.question}</h2>
        <p>Choose one answer. You can try again if you’re unsure.</p>
        <div className="lesson-answers">{lesson.answers.map((answer,index) => <button key={answer.text} className={`lesson-answer ${progress.answer === index ? 'attempted' : ''}`} onClick={() => onAction({type: 'answer', answer: index})}><span>{String.fromCharCode(65 + index)}</span>{answer.text}</button>)}</div>
        <div role="status" aria-live="polite">{progress.answer !== null && <div className="answer-feedback"><strong>Not quite — here’s the difference.</strong><p>{lesson.answers[progress.answer].explanation}</p><span>Try another answer, or revisit the walkthrough.</span></div>}</div>
      </>}
      {isComplete && <>
        <div className="lesson-success-mark"><Check size={30}/></div>
        <span className="guide-kicker">LESSON COMPLETE</span>
        <h2 ref={heading} tabIndex={-1}>You’ve got it.</h2>
        <p>{lesson.answers[lesson.correctAnswer].explanation}</p>
        <div className="lesson-takeaway"><span>TAKE THIS WITH YOU</span><p>{lesson.takeaway}</p></div>
        <div className="lesson-try">
          <span>NOW TRY IT YOURSELF</span>
          <p>Run this lesson’s mission with your own team. Simulate is free and shows exactly the steps Live would take. Live runs it for real with your API key; a real model may choose different steps.</p>
          <button className="btn outline full" onClick={onSimulate}><FlaskConical size={15}/> Simulate it with your team</button>
          <button className="btn outline full" onClick={onTryLive}><Radio size={15}/> Try it live</button>
        </div>
        <p className="progress-saved"><CheckCircle2 size={14}/> Completion saved in this browser.</p>
      </>}
    </div>
    <div className="lesson-guide-footer">
      {progress.phase === 'intro' && <><button className="btn accent full" onClick={() => onAction({type: 'begin'})}>Start walkthrough <ArrowRight size={16}/></button><span className="guide-duration">{lessonLength(lesson)}</span></>}
      {progress.phase === 'observe' && <>
        <div className="lesson-nav">
          <button className="btn outline" disabled={progress.step === 0} onClick={() => onAction({type: 'back'})}><ArrowLeft size={15}/> Back</button>
          {progress.observed && <button className="iconbtn" aria-label="Watch this moment again" title="Watch this moment again" onClick={onWatch}><RotateCcw size={15}/></button>}
          {step.kind === 'concept' || progress.observed
            ? <button className="btn accent" onClick={() => onAction({type: 'next'})}>{progress.step === lesson.steps.length - 1 ? 'Try the quick check' : 'Next'} <ArrowRight size={15}/></button>
            : <button className="btn accent" disabled={!canWatch} onClick={onWatch}><Play size={15}/> {step.watchLabel}</button>}
        </div>
        <p className="lesson-reassurance">{step.kind === 'concept' ? 'Read this, then choose Next.' : progress.observed ? (showingStep ? 'Continue when you’re ready.' : 'You’re exploring another event. Use the replay arrow to return to this moment.') : step.kind === 'predict' && progress.prediction === null ? 'Pick an answer first. There’s no penalty for guessing.' : 'Watch this moment. Then read what happened and choose Next.'}</p>
      </>}
      {progress.phase === 'check' && <button className="btn outline full" onClick={() => onAction({type: 'back'})}><ArrowLeft size={15}/> Revisit the last step</button>}
      {isComplete && <>{onNextLesson ? <button className="btn accent full" onClick={onNextLesson}>Next lesson <ArrowRight size={15}/></button> : <button className="btn accent full" onClick={onExit}>Back to all lessons</button>}{onNextLesson && <button className="lesson-text-button" onClick={onExit}>Back to all lessons</button>}<button className="lesson-text-button" onClick={onReplay}><RotateCcw size={13}/> Replay this lesson</button></>}
    </div>
  </aside>
}
