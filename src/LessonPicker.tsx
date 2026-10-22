import {ArrowRight, BookOpen, Check, Code2, Play, ShieldAlert} from 'lucide-react'
import {lessonLength, lessons, parts} from './lessons'

/** The Learn mode's starting point: every lesson, grouped by part, inline beside the office. */
export function LessonPicker({completed, onStart, disabled}: {completed: string[]; onStart: (id: string) => void; disabled: boolean}) {
  const next = lessons.find(lesson => !completed.includes(lesson.id))
  return <aside className="lesson-guide lesson-picker" aria-label="Lessons">
    <div className="lesson-guide-body" role="region" aria-label="Lesson list" tabIndex={0}>
      <span className="guide-kicker">GUIDED LESSONS · {completed.length} OF {lessons.length} COMPLETE</span>
      <h2 tabIndex={-1}>Learn how agents work.</h2>
      <p>Start from a single model call and build up to a team of agents. Each lesson explains an idea with the app’s real code, shows it happening in the office, then checks your understanding.</p>
      <div className="learning-method"><span><Code2 size={14}/> Read</span><ArrowRight size={12}/><span><Play size={14}/> Watch</span><ArrowRight size={12}/><span><Check size={14}/> Check</span></div>
      {parts.map(part => <section key={part.id} className="lesson-part" aria-labelledby={`lesson-part-${part.id}`}>
        <div className="lesson-part-head"><span className="eyebrow">PART {part.id}</span><h3 id={`lesson-part-${part.id}`}>{part.title}</h3><p>{part.summary}</p></div>
        <div className="lesson-list">{lessons.filter(lesson => lesson.part === part.id).map(lesson => {
          const done = completed.includes(lesson.id)
          return <article className={`lesson-card ${next?.id === lesson.id ? 'is-next' : ''}`} key={lesson.id}>
            <div className="lesson-card-index">{done ? <Check size={16}/> : String(lessons.indexOf(lesson) + 1).padStart(2, '0')}</div>
            <div className="lesson-card-body"><span className="eyebrow">{lesson.topic}{done ? ' · COMPLETE' : next?.id === lesson.id ? ' · UP NEXT' : ''}</span><h3>{lesson.title}</h3><p>{lesson.summary}</p><small>{lessonLength(lesson)}</small></div>
            <button className={`btn ${next?.id === lesson.id ? 'accent' : 'outline'}`} disabled={disabled} onClick={() => onStart(lesson.id)}>{done ? 'Revisit lesson' : 'Start lesson'} <ArrowRight size={14}/></button>
          </article>
        })}</div>
      </section>)}
      <div className="learning-footnote"><BookOpen size={15}/><p>Code excerpts come straight from this app’s source, so you can open the files and read on.</p></div>
      <div className="learning-footnote"><ShieldAlert size={15}/><p>Lessons use scripted examples and never call an AI provider. Completion saves in this browser.</p></div>
    </div>
  </aside>
}
