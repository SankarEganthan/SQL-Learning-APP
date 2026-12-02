import { AnimatePresence, motion } from 'framer-motion'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { CodeBlock } from '../components/CodeBlock'
import { ResultTable } from '../components/ResultTable'
import { SceneViz } from '../components/SceneViz'
import { useT } from '../i18n'
import { useModule } from '../i18n/content'
import { useProgress } from '../store/progress'

export function ExercisePage() {
  const { mid, id } = useParams()
  const m = useModule(mid)
  const t = useT()
  const ex = m?.exercises.find((e) => e.id === id)
  const { mark, done } = useProgress()
  const [hints, setHints] = useState(0)
  const [answer, setAnswer] = useState(false)
  if (!m || !ex) return <div>Exercise not found.</div>
  const idx = m.exercises.indexOf(ex)
  const next = m.exercises[idx + 1]
  const changesData = /\b(INSERT|UPDATE|DELETE|MERGE|TRUNCATE|DROP)\b|ALTER (DATABASE|TABLE)|CREATE (TABLE|INDEX|UNIQUE|NONCLUSTERED|OR ALTER|VIEW|PROC|FUNCTION|TRIGGER)/i.test(ex.solution.replace(/#\w+/g, ''))
  const xp = ex.level === 'Easy' ? 10 : ex.level === 'Medium' ? 20 : 35
  return (
    <div className="space-y-5" key={ex.id}>
      <Link to={`/m/${m.id}`} className="text-sm text-indigo-300">← {m.title}</Link>
      <div className="flex items-center gap-3 flex-wrap">
        <h1 className="text-2xl md:text-3xl font-black">✏️ {ex.title}</h1>
        <span className="text-xs px-2 py-0.5 rounded bg-white/10">{t(ex.level)} · {xp} XP</span>
      </div>

      <div className="glass p-4 border-l-4 border-indigo-400">
        <div className="text-xs uppercase font-bold text-indigo-300 mb-1">{t('Your task')}</div>
        <p className="text-lg">{ex.task}</p>
        <div className="mt-2 text-xs text-slate-300">{t('Tables:')} {ex.uses.map((u) => <code key={u} className="mx-1 px-1.5 py-0.5 rounded bg-white/10">{u}</code>)}</div>
        <div className="mt-2 text-xs text-slate-400">👉 {t('Write it in SQL Server (database SQLTraining), then compare with the expected result below.')}</div>
      </div>

      {changesData && (
        <div className="rounded-xl border border-amber-300/50 bg-amber-400/10 p-3 text-sm flex flex-wrap items-center gap-3">
          <span>⚠ {t('This exercise changes the practice database. When you finish, re-run SQLTraining_Setup_All.sql so later exercises match their expected results.')}</span>
          <Link to="/setup" className="btn text-xs">{t('Open Setup & reset')}</Link>
        </div>
      )}

      <section>
        <h2 className="font-bold mb-2">🎯 {t('Expected result')} <span className="text-xs font-normal text-slate-400">({t('your output must match')})</span></h2>
        <ResultTable columns={ex.columns} rows={ex.rows} />
        {ex.note && <p className="text-sm text-amber-300 mt-2">💡 {ex.note}</p>}
      </section>

      <section>
        <h2 className="font-bold mb-2">💡 {t('Hints (use one at a time)')}</h2>
        <div className="space-y-2">
          <AnimatePresence>
            {ex.hints.slice(0, hints).map((h, i) => (
              <motion.div key={i} initial={{ opacity: 0, y: -8, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} className="glass px-3 py-2 text-sm">
                <b className="text-amber-300 mr-2">{t('Hint')} {i + 1}</b>{h}
              </motion.div>
            ))}
          </AnimatePresence>
          {hints < ex.hints.length && <button className="btn" onClick={() => setHints(hints + 1)}>{t('Show hint')} {hints + 1} / {ex.hints.length}</button>}
        </div>
      </section>

      <section>
        {!answer ? (
          <button className="btn btn-primary" onClick={() => setAnswer(true)}>👀 {t('Show the answer + animation')}</button>
        ) : (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-3">
            <h2 className="font-bold">✅ {t('Answer')}</h2>
            <CodeBlock code={ex.solution} title={t('Solution (T-SQL)')} />
            <h2 className="font-bold">🎬 {t('Watch how it works')}</h2>
            <SceneViz scene={ex.explain} />
            <p className="text-xs text-slate-400">{t('There are usually several correct queries. If your result matches the expected table, your answer is right. (SQL Server shows DECIMAL columns with 2 decimals, e.g. 95000.00 — same value as 95000.)')}</p>
          </motion.div>
        )}
      </section>

      <div className="flex flex-wrap gap-3">
        <button className="btn btn-primary" onClick={() => mark(`E${ex.id}`, xp)}>{done[`E${ex.id}`] ? '✓ ' + t('Solved') : `🎉 ${t('I solved it')} (+${xp} XP)`}</button>
        {next && <Link to={`/m/${m.id}/exercise/${next.id}`} className="btn">{t('Next exercise')} ▶</Link>}
        <Link to={`/m/${m.id}/interview`} className="btn">🎤 {t('Interview Qs')}</Link>
      </div>
    </div>
  )
}
