import { AnimatePresence, motion } from 'framer-motion'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { SceneViz } from '../components/SceneViz'
import { useT } from '../i18n'
import { useModule } from '../i18n/content'
import { useProgress } from '../store/progress'

export function LessonPage() {
  const { mid, id } = useParams()
  const m = useModule(mid)
  const t = useT()
  const lesson = m?.lessons.find((l) => l.id === id)
  const { mark, done } = useProgress()
  const [picked, setPicked] = useState<Record<number, number>>({})
  if (!m || !lesson) return <div>Lesson not found.</div>
  const idx = m.lessons.indexOf(lesson)
  const next = m.lessons[idx + 1]
  const allCorrect = lesson.quiz.every((q, i) => picked[i] === q.answer)
  return (
    <div className="space-y-6">
      <Link to={`/m/${m.id}`} className="text-sm text-indigo-300">← {m.title}</Link>
      <h1 className="text-3xl font-black">{lesson.emoji} {lesson.title}</h1>

      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="glass p-4 border-l-4 border-pink-400">
        <div className="text-xs uppercase tracking-wider text-pink-300 font-bold">🧠 {t('Think of it like…')}</div>
        <div className="font-bold text-lg">{lesson.analogy.title}</div>
        <p className="text-indigo-100/90 mt-1">{lesson.analogy.text}</p>
      </motion.div>

      {lesson.sections.map((s, i) => (
        <section key={i}>
          <h2 className="text-xl font-bold"><span className="text-indigo-300 mr-2">{i + 1}.</span>{s.heading}</h2>
          <p className="text-slate-300 mb-2">{s.text}</p>
          <SceneViz scene={s.scene} />
        </section>
      ))}

      <div className="glass p-4 border-l-4 border-emerald-400">
        <div className="font-bold text-emerald-300 mb-2">📌 {t('Remember this (3 things)')}</div>
        <ul className="space-y-1.5">
          {lesson.remember.map((r, i) => (
            <motion.li key={i} initial={{ opacity: 0, x: -16 }} whileInView={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.15 }} viewport={{ once: true }} className="flex gap-2"><span className="text-emerald-300">▸</span>{r}</motion.li>
          ))}
        </ul>
      </div>

      <section>
        <h2 className="text-xl font-bold mb-2">❓ {t('Quick check')}</h2>
        <div className="space-y-4">
          {lesson.quiz.map((q, qi) => (
            <div key={qi} className="glass p-4">
              <div className="font-semibold mb-2">{q.q}</div>
              <div className="flex flex-wrap gap-2">
                {q.options.map((o, oi) => {
                  const chosen = picked[qi] === oi
                  const right = oi === q.answer
                  return (
                    <motion.button key={oi} whileTap={{ scale: 0.95 }} animate={chosen ? { x: right ? 0 : [0, -8, 8, -4, 0] } : {}} onClick={() => setPicked({ ...picked, [qi]: oi })}
                      className={`btn ${chosen ? (right ? '!bg-emerald-500/40 !border-emerald-300' : '!bg-rose-500/40 !border-rose-300') : ''}`}>{o}</motion.button>
                  )
                })}
              </div>
              <AnimatePresence>
                {picked[qi] !== undefined && (
                  <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="text-sm mt-2 text-indigo-100/90">
                    {picked[qi] === q.answer ? '✅ ' : '❌ ' + t('Not quite.') + ' '}{q.why}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ))}
        </div>
      </section>

      <div className="flex flex-wrap gap-3 items-center">
        <button className="btn btn-primary" disabled={!allCorrect && !done[`L${lesson.id}`]} onClick={() => mark(`L${lesson.id}`, 20)}>
          {done[`L${lesson.id}`] ? '✓ ' + t('Lesson complete') : allCorrect ? '🎉 ' + t('Complete lesson (+20 XP)') : t('Answer the quiz to finish')}
        </button>
        {next ? <Link className="btn" to={`/m/${m.id}/lesson/${next.id}`}>{t('Next lesson')} ▶</Link> : <Link className="btn" to={`/m/${m.id}/exercise/${m.exercises[0].id}`}>{t('Go to exercises')} ▶</Link>}
      </div>
    </div>
  )
}
