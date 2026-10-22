import {useEffect, useRef} from 'react'
import {ArrowLeft, ArrowRight, BookOpen, Check, CheckCircle2, Eye, Play, RotateCcw, X} from 'lucide-react'
import {type Lesson, type LessonAction, type LessonProgress} from './lessons'

export function LessonGuide({lesson, progress, onAction, onWatch, onExit, onExplore, onNextLesson, onReplay, motion, showingStep}: {
  lesson: Lesson
  progress: LessonProgress
  onAction: (action: LessonAction) => void
  onWatch: () => void
  onExit: () => void
  onExplore: () => void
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
  return <aside className="lesson-guide" aria-label="Lesson guide">
    <div className="lesson-guide-top"><span className="eyebrow"><BookOpen size={14}/> GUIDED LESSON</span><button className="iconbtn" aria-label="Back to all lessons" title="Back to all lessons" onClick={onExit}><X size={17}/></button></div>
    <div className="lesson-guide-identity"><span>{lesson.topic}</span><strong>{lesson.title}</strong><small>Scripted simulation · No API usage</small></div>
    <ol className="lesson-stages" aria-label="Lesson stages">{['Watch & learn', 'Quick check', 'Complete'].map((label,index) => {
      const current = progress.phase === 'check' ? 1 : isComplete ? 2 : 0
      return <li key={label} aria-current={current === index ? 'step' : undefined} className={current > index ? 'done' : ''}><span>{current > index ? <Check size={12}/> : index + 1}</span>{label}</li>
    })}</ol>
    <div className="lesson-guide-body" role="region" aria-label="Lesson content" tabIndex={0}>
      {progress.phase === 'intro' && <>
        <span className="guide-kicker">YOUR FIRST MOVE</span>
        <h2 ref={heading} tabIndex={-1}>Watch it happen.<br/>Then make sense of it.</h2>
        <p>{lesson.summary}</p>
        <div className="lesson-how"><div><Eye size={18}/><p><strong>Watch one moment</strong>Use the Watch button to show an event in the office.</p></div><div><BookOpen size={18}/><p><strong>Understand it</strong>Read the explanation, then choose Next.</p></div><div><CheckCircle2 size={18}/><p><strong>Try a quick check</strong>Answer one question to finish the lesson.</p></div></div>
        <p className="lesson-reassurance">Everything is prepared. You can explore the timeline freely; only this guide moves the lesson on.</p>
      </>}
      {progress.phase === 'observe' && <>
        <div className="lesson-step-count"><span>WATCH & LEARN</span><strong>{progress.step + 1} / {lesson.steps.length}</strong></div>
        <div className="lesson-step-track" aria-hidden="true">{lesson.steps.map((item,index) => <span key={item.eventId} className={index <= progress.step ? 'filled' : ''}/>)}</div>
        <h2 ref={heading} tabIndex={-1}>{step.title}</h2>
        {progress.observed ? <>
          <div className="lesson-explanation revealed" role="status" aria-live="polite"><span><CheckCircle2 size={15}/> WHAT HAPPENED</span><p>{step.explanation}</p>{!motion && <small>Motion is off. The station labels and selected event show the same state.</small>}</div>
        </> : <>
          <p>{step.instruction}</p>
          <p className="lesson-reassurance">The office will show this moment, then the explanation appears here.</p>
        </>}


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
        <p className="progress-saved"><CheckCircle2 size={14}/> Completion saved in this browser.</p>

      </>}
    </div>
    <div className="lesson-guide-footer">
      {progress.phase === 'intro' && <><button className="btn accent full" onClick={() => onAction({type: 'begin'})}>Start walkthrough <ArrowRight size={16}/></button><span className="guide-duration">3 moments · 1 question · About 2 minutes</span></>}
      {progress.phase === 'observe' && <><div className="lesson-nav"><button className="btn outline" disabled={progress.step === 0} onClick={() => onAction({type: 'back'})}><ArrowLeft size={15}/> Back</button>{progress.observed&&<button className="iconbtn" aria-label="Watch this moment again" title="Watch this moment again" onClick={onWatch}><RotateCcw size={15}/></button>}{progress.observed?<button className="btn accent" onClick={() => onAction({type: 'next'})}>{progress.step === lesson.steps.length - 1 ? 'Try the quick check' : 'Next moment'} <ArrowRight size={15}/></button>:<button className="btn accent" onClick={onWatch}><Play size={15}/> {step.watchLabel}</button>}</div><p className="lesson-reassurance">{progress.observed?(showingStep?'Continue when you’re ready.':'You’re exploring another event. Use the replay arrow to return to this moment.'):'Watch this moment. Then read what happened and choose Next.'}</p></>}
      {progress.phase === 'check' && <button className="btn outline full" onClick={() => onAction({type: 'back'})}><ArrowLeft size={15}/> Revisit the last moment</button>}
      {isComplete && <>{onNextLesson && <button className="btn accent full" onClick={onNextLesson}>Next lesson <ArrowRight size={15}/></button>}<button className={`btn ${onNextLesson ? 'outline' : 'accent'} full`} onClick={onExplore}>Try it with your own team in Simulate <ArrowRight size={15}/></button><button className="lesson-text-button" onClick={onExit}>Back to all lessons</button><button className="lesson-text-button" onClick={onReplay}><RotateCcw size={13}/> Replay this lesson</button></>}
    </div>
  </aside>
}
