import {ArrowRight, BookOpen, Check, Play, ShieldAlert} from 'lucide-react'
import {lessons} from './lessons'

/** The Learn mode's starting point: every lesson, inline beside the office. */
export function LessonPicker({completed, onStart, disabled}: {completed: string[]; onStart: (id: string) => void; disabled: boolean}) {
  const next = lessons.find(lesson => !completed.includes(lesson.id))
  return <aside className="lesson-guide lesson-picker" aria-label="Lessons">
    <div className="lesson-guide-body" role="region" aria-label="Lesson list" tabIndex={0}>
      <span className="guide-kicker">GUIDED LESSONS · {completed.length} OF {lessons.length} COMPLETE</span>
      <h2 tabIndex={-1}>Learn by watching.</h2>
      <p>Three short lessons. Each one shows a moment in the office, explains it, then checks your understanding.</p>
      <div className="learning-method"><span><Play size={14}/> Watch</span><ArrowRight size={12}/><span><BookOpen size={14}/> Understand</span><ArrowRight size={12}/><span><Check size={14}/> Quick check</span></div>
      <div className="lesson-list">{lessons.map((lesson, index) => {
        const done = completed.includes(lesson.id)
        return <article className={`lesson-card ${next?.id === lesson.id ? 'is-next' : ''}`} key={lesson.id}>
          <div className="lesson-card-index">{done ? <Check size={16}/> : String(index + 1).padStart(2, '0')}</div>
          <div className="lesson-card-body"><span className="eyebrow">{lesson.topic}{done ? ' · COMPLETE' : next?.id === lesson.id ? ' · UP NEXT' : ''}</span><h3>{lesson.title}</h3><p>{lesson.summary}</p><small>3 moments · 1 question · ~2 min</small></div>
          <button className={`btn ${next?.id === lesson.id ? 'accent' : 'outline'}`} disabled={disabled} onClick={() => onStart(lesson.id)}>{done ? 'Revisit lesson' : 'Start lesson'} <ArrowRight size={14}/></button>
        </article>
      })}</div>
      <div className="learning-footnote"><ShieldAlert size={15}/><p>Lessons use scripted examples and never call an AI provider. Completion saves in this browser.</p></div>
    </div>
  </aside>
}
