import { motion } from 'framer-motion'
import { Link } from 'react-router-dom'
import { _, useT } from '../i18n'
import { useModules } from '../i18n/content'
import { useProgress } from '../store/progress'

export function Home() {
  const done = useProgress((s) => s.done)
  const t = useT()
  const modules = useModules()
  const total = modules.reduce((a, m) => a + m.lessons.length + m.exercises.length + m.interview.length, 0)
  const finished = Object.keys(done).filter((k) => /^[LEQ]\d/.test(k)).length
  const pct = total ? Math.round((finished / total) * 100) : 0
  return (
    <div>
      <motion.section initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="glass p-6 md:p-10 relative overflow-hidden">
        <motion.div className="absolute -right-10 -top-10 w-64 h-64 rounded-full bg-gradient-to-br from-indigo-500/30 to-pink-500/20 blur-2xl" animate={{ scale: [1, 1.15, 1] }} transition={{ repeat: Infinity, duration: 6 }} />
        <h1 className="text-3xl md:text-5xl font-black leading-tight relative">{t('Master')} <span className="grad-text">SQL Server</span><br />{t('like a senior engineer')}</h1>
        <p className="mt-3 text-indigo-100/80 max-w-2xl relative">{t('Small animated steps, real sample data, practice exercises with answers, and interview questions with animated explanations. Built for a forgetful brain: every idea is shown, repeated and summarised in 3 bullets.')}</p>
        <div className="mt-5 flex flex-wrap gap-3 relative">
          <Link to="/setup" className="btn btn-primary">⬇️ {t('1. Get the sample database')}</Link>
          <Link to="/m/m1" className="btn">▶ {t('2. Start Module 1')}</Link>
          <Link to="/review" className="btn">🧠 {t('Daily flashcards')}</Link>
          <Link to="/cheats" className="btn">📋 {t('Cheat sheets')}</Link>
          <Link to="/mock" className="btn">🎙️ {t('Mock interview')}</Link>
        </div>
        <div className="mt-6 flex items-center gap-4 relative">
          <div className="flex-1 h-3 rounded-full bg-white/10 overflow-hidden">
            <motion.div className="h-full bg-gradient-to-r from-indigo-400 via-pink-400 to-emerald-400" initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 1 }} />
          </div>
          <div className="text-sm font-semibold">{pct}% · {finished}/{total}</div>
        </div>
      </motion.section>

      <h2 className="text-xl font-bold mt-8 mb-3">{t('Your path')}</h2>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {modules.map((m, i) => {
          const keys = [...m.lessons.map((l) => `L${l.id}`), ...m.exercises.map((e) => `E${e.id}`), ...m.interview.map((q) => `Q${q.id}`)]
          const d = keys.filter((k) => done[k]).length
          return (
            <motion.div key={m.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.06 * i }} whileHover={{ y: -6, scale: 1.02 }}>
              <Link to={`/m/${m.id}`} className="glass block p-4 h-full" style={{ borderTop: `3px solid ${m.color}` }}>
                <div className="text-3xl">{m.emoji}</div>
                <div className="font-bold mt-1">{t('Module')} {i + 1}: {m.title}</div>
                <p className="text-sm text-slate-300 mt-1">{m.blurb}</p>
                <div className="text-xs text-slate-400 mt-2">{m.lessons.length} {t('lessons')} · {m.exercises.length} {t('exercises')} · {m.interview.length} {t('interview Qs')}</div>
                <div className="mt-2 h-1.5 rounded bg-white/10 overflow-hidden"><div className="h-full" style={{ width: `${(d / keys.length) * 100}%`, background: m.color }} /></div>
              </Link>
            </motion.div>
          )
        })}
      </div>

      <h2 className="text-xl font-bold mt-8 mb-3">{t('How each lesson works')}</h2>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {[['🧠', _('Analogy')], ['🎬', _('Animation')], ['📌', _('Remember card')], ['❓', _('Quiz')], ['✏️', _('Exercise')], ['🎤', _('Interview Q')]].map(([e, s], i, a) => (
          <motion.span key={s} initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.4 + i * 0.15 }} className="flex items-center gap-2">
            <span className="glass px-3 py-1.5">{e} {t(s)}</span>{i < a.length - 1 && <span className="text-indigo-300">➜</span>}
          </motion.span>
        ))}
      </div>
    </div>
  )
}
