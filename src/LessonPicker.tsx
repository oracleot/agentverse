import {ArrowRight, BookOpen, Check, Code2, HelpCircle, ShieldAlert} from 'lucide-react'
import {catalogue, parts} from './lessons'

/** The Learn mode's starting point: every lesson, grouped by part, inline beside the office. */
export function LessonPicker({completed, onStart, disabled}: {completed: string[]; onStart: (id: string) => void; disabled: boolean}) {
  const next = catalogue.find(lesson => !completed.includes(lesson.id))
  return <aside className="lesson-guide lesson-picker" aria-label="Lessons">
    <div className="lesson-guide-body" role="region" aria-label="Lesson list" tabIndex={0}>
      <span className="guide-kicker">GUIDED LESSONS · {completed.length} OF {catalogue.length} DONE</span>
      <h2 tabIndex={-1}>Learn how agents work.</h2>
      <p>Start from a single model call and build up to a team of agents. In Part 1 you predict, compare two runs and build each step in Python. Part 2 shows a team of agents at work in the office.</p>
      <div className="learning-method"><span><Code2 size={14}/> Read</span><ArrowRight size={12}/><span><HelpCircle size={14}/> Predict</span><ArrowRight size={12}/><span><Check size={14}/> Check</span></div>
      {parts.map(part => <section key={part.id} className="lesson-part" aria-labelledby={`lesson-part-${part.id}`}>
        <div className="lesson-part-head"><span className="eyebrow">PART {part.id}</span><h3 id={`lesson-part-${part.id}`}>{part.title}</h3><p>{part.summary}</p></div>
        <div className="lesson-list">{catalogue.filter(lesson => lesson.part === part.id).map(lesson => {
          const done = completed.includes(lesson.id)
          return <article className={`lesson-card ${next?.id === lesson.id ? 'is-next' : ''}`} key={lesson.id}>
            <div className="lesson-card-index">{done ? <Check size={16}/> : String(catalogue.indexOf(lesson) + 1).padStart(2, '0')}</div>
            <div className="lesson-card-body"><span className="eyebrow">{lesson.topic}{done ? ' · DONE' : next?.id === lesson.id ? ' · UP NEXT' : ''}</span><h3>{lesson.title}</h3><p>{lesson.summary}</p><small>{lesson.length}</small></div>
            <button className={`btn ${next?.id === lesson.id ? 'accent' : 'outline'}`} disabled={disabled} onClick={() => onStart(lesson.id)}>{done ? 'Revisit lesson' : 'Start lesson'} <ArrowRight size={14}/></button>
          </article>
        })}</div>
      </section>)}
      <div className="learning-footnote"><BookOpen size={15}/><p>Part 1 investigates a tiny Python project as text. Part 2 plays prepared missions in the office.</p></div>
      <div className="learning-footnote"><ShieldAlert size={15}/><p>Lessons use scripted examples and never call an AI provider. Your progress saves in this browser.</p></div>
    </div>
  </aside>
}
