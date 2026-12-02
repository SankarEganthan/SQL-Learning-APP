import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { SceneViz } from '../components/SceneViz'
import { levelKey, useT } from '../i18n'
import { useModules } from '../i18n/content'
import type { Interview, Module } from '../types'
import { useProgress } from '../store/progress'

type Q = Interview & { mid: string; mtitle: string; emoji: string }
type Grade = 'missed' | 'partly' | 'nailed'
const buildPool = (modules: Module[]): Q[] => modules.flatMap((m) => m.interview.map((q) => ({ ...q, mid: m.id, mtitle: m.title, emoji: m.emoji })))
const shuffle = <T,>(a: T[]) => { const x = [...a]; for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [x[i], x[j]] = [x[j], x[i]] } return x }

function Ring({ left, total }: { left: number; total: number }) {
  const r = 44, c = 2 * Math.PI * r
  const frac = Math.max(0, left / total)
  const color = frac > 0.5 ? '#34d399' : frac > 0.2 ? '#fbbf24' : '#f43f5e'
  return (
    <div className="relative w-28 h-28 shrink-0">
      <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
        <circle cx="50" cy="50" r={r} stroke="rgba(255,255,255,.1)" strokeWidth="8" fill="none" />
        <motion.circle cx="50" cy="50" r={r} stroke={color} strokeWidth="8" fill="none" strokeLinecap="round" strokeDasharray={c} animate={{ strokeDashoffset: c * (1 - frac) }} transition={{ duration: 0.9, ease: 'linear' }} />
      </svg>
      <div className={`absolute inset-0 grid place-items-center text-2xl font-black ${left <= 10 ? 'text-rose-300' : ''}`}>
        {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
      </div>
    </div>
  )
}

export function MockInterview() {
  const { rate, mark } = useProgress()
  const t = useT()
  const modules = useModules()
  const pool = useMemo(() => buildPool(modules), [modules])
  const [phase, setPhase] = useState<'setup' | 'run' | 'done'>('setup')
  const [mods, setMods] = useState<string[]>(modules.map((m) => m.id))
  const [level, setLevel] = useState<'All' | Interview['level']>('All')
  const [count, setCount] = useState(8)
  const [secs, setSecs] = useState(120)
  const [qs, setQs] = useState<Q[]>([])
  const [i, setI] = useState(0)
  const [left, setLeft] = useState(120)
  const [revealed, setRevealed] = useState(false)
  const [grades, setGrades] = useState<Grade[]>([])
  const timedOut = useRef(false)

  const available = useMemo(() => pool.filter((q) => mods.includes(q.mid) && (level === 'All' || q.level === level)), [mods, level, pool])

  useEffect(() => {
    if (phase !== 'run' || revealed) return
    if (left <= 0) { timedOut.current = true; setRevealed(true); return }
    const timer = setTimeout(() => setLeft((x) => x - 1), 1000)
    return () => clearTimeout(timer)
  }, [phase, left, revealed])

  const start = () => {
    const picked = shuffle(available).slice(0, Math.min(count, available.length))
    setQs(picked); setI(0); setGrades([]); setLeft(secs); setRevealed(false); timedOut.current = false; setPhase('run')
  }
  const grade = (g: Grade) => {
    const q = qs[i]
    if (g === 'missed') rate(`Q${q.id}`, false)
    if (g === 'nailed') rate(`Q${q.id}`, true)
    const next = [...grades, g]
    setGrades(next)
    if (i + 1 >= qs.length) { mark(`mock-${Date.now()}`, 10 + next.filter((x) => x === 'nailed').length * 3); setPhase('done') }
    else { setI(i + 1); setLeft(secs); setRevealed(false); timedOut.current = false }
  }

  if (phase === 'setup') {
    return (
      <div className="space-y-5 max-w-3xl">
        <h1 className="text-3xl font-black">🎙️ {t('Mock interview')} <span className="grad-text">{t('timed')}</span></h1>
        <p className="text-slate-300 text-sm">{t('Practice like the real thing. A random question appears, the clock runs, and you answer out loud. Then reveal the model answer, watch the animation, and grade yourself honestly. Questions you miss go straight into your flashcard queue.')}</p>

        <div className="glass p-4 space-y-3">
          <div>
            <div className="text-xs font-bold uppercase text-indigo-300 mb-1">{t('Topics')}</div>
            <div className="flex flex-wrap gap-2">
              {modules.map((m) => {
                const on = mods.includes(m.id)
                return <button key={m.id} onClick={() => setMods(on ? mods.filter((x) => x !== m.id) : [...mods, m.id])} className={`btn text-xs ${on ? 'btn-primary' : ''}`}>{m.emoji} {m.title}</button>
              })}
              <button className="btn text-xs" onClick={() => setMods(mods.length === modules.length ? [] : modules.map((m) => m.id))}>{mods.length === modules.length ? t('Clear all') : t('Select all')}</button>
            </div>
          </div>
          <div className="grid sm:grid-cols-3 gap-3 text-sm">
            <label>{t('Level')}<select value={level} onChange={(e) => setLevel(e.target.value as typeof level)} className="block w-full mt-1 bg-white/10 rounded px-2 py-1.5">{['All', 'Junior', 'Mid', 'Senior'].map((l) => <option key={l} value={l}>{t(levelKey(l))}</option>)}</select></label>
            <label>{t('Questions')}<select value={count} onChange={(e) => setCount(+e.target.value)} className="block w-full mt-1 bg-white/10 rounded px-2 py-1.5">{[5, 8, 10, 15, 20].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
            <label>{t('Time per question')}<select value={secs} onChange={(e) => setSecs(+e.target.value)} className="block w-full mt-1 bg-white/10 rounded px-2 py-1.5">{[60, 90, 120, 180, 300].map((n) => <option key={n} value={n}>{n / 60 >= 1 && n % 60 === 0 ? `${n / 60} ${t('min')}` : `${n} ${t('s')}`}</option>)}</select></label>
          </div>
          <div className="text-sm text-slate-300">📚 {available.length} {t('matching questions in the pool.')}</div>
          <button className="btn btn-primary" disabled={!available.length} onClick={start}>▶ {t('Start interview')} ({Math.min(count, available.length)} {t('questions')})</button>
        </div>
      </div>
    )
  }

  if (phase === 'done') {
    const score = grades.reduce((s, g) => s + (g === 'nailed' ? 1 : g === 'partly' ? 0.5 : 0), 0)
    const pct = Math.round((score / grades.length) * 100)
    const byMod = modules.map((m) => { const idx = qs.map((q, k) => (q.mid === m.id ? k : -1)).filter((k) => k >= 0); const sc = idx.reduce((s, k) => s + (grades[k] === 'nailed' ? 1 : grades[k] === 'partly' ? 0.5 : 0), 0); return { m, n: idx.length, pct: idx.length ? Math.round((sc / idx.length) * 100) : -1 } }).filter((x) => x.n > 0)
    const weak = qs.map((q, k) => ({ q, g: grades[k] })).filter((x) => x.g !== 'nailed')
    return (
      <div className="space-y-5 max-w-3xl">
        <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="glass p-6 text-center">
          <div className="text-5xl">{pct >= 80 ? '🏆' : pct >= 50 ? '👍' : '💪'}</div>
          <motion.div className="text-6xl font-black grad-text mt-2" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>{pct}%</motion.div>
          <div className="text-slate-300">{grades.filter((g) => g === 'nailed').length} {t('nailed')} · {grades.filter((g) => g === 'partly').length} {t('partly')} · {grades.filter((g) => g === 'missed').length} {t('missed')}</div>
          <div className="text-sm text-emerald-300 mt-1">+{10 + grades.filter((g) => g === 'nailed').length * 3} XP</div>
        </motion.div>
        <div className="glass p-4 space-y-2">
          <div className="font-bold">{t('By topic')}</div>
          {byMod.map(({ m, n, pct: p }) => (
            <div key={m.id} className="flex items-center gap-3 text-sm">
              <div className="w-48 truncate">{m.emoji} {m.title}</div>
              <div className="flex-1 h-3 rounded bg-white/10 overflow-hidden"><motion.div className="h-full" style={{ background: m.color }} initial={{ width: 0 }} animate={{ width: `${p}%` }} transition={{ duration: 0.9 }} /></div>
              <div className="w-20 text-right">{p}% · {n}Q</div>
            </div>
          ))}
        </div>
        {weak.length > 0 && (
          <div className="glass p-4">
            <div className="font-bold mb-2">📌 {t("Review these (missed ones are already in tomorrow's flashcards)")}</div>
            <ul className="space-y-1 text-sm">{weak.map(({ q, g }) => <li key={q.id} className="flex gap-2"><span>{g === 'missed' ? '😵' : '😐'}</span><Link className="text-indigo-300 hover:underline" to={`/m/${q.mid}/interview`}>{q.q}</Link></li>)}</ul>
          </div>
        )}
        <div className="flex gap-3"><button className="btn btn-primary" onClick={() => setPhase('setup')}>↻ {t('New interview')}</button><Link className="btn" to="/review">🧠 {t('Flashcards')}</Link></div>
      </div>
    )
  }

  const q = qs[i]
  return (
    <div className="space-y-4 max-w-3xl">
      <div className="flex items-center justify-between text-sm text-slate-300">
        <span>{t('Question')} {i + 1} / {qs.length} · {q.emoji} {q.mtitle} · <b>{t(levelKey(q.level))}</b></span>
        <button className="btn text-xs" onClick={() => setPhase('setup')}>✖ {t('End')}</button>
      </div>
      <div className="h-1.5 rounded bg-white/10 overflow-hidden"><motion.div className="h-full bg-gradient-to-r from-indigo-400 to-emerald-400" animate={{ width: `${(i / qs.length) * 100}%` }} /></div>
      <AnimatePresence mode="wait">
        <motion.div key={q.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} className="glass p-5">
          <div className="flex items-center gap-4">
            <Ring left={left} total={secs} />
            <div>
              <div className="text-xs uppercase tracking-widest text-indigo-300 mb-1">{t('Interviewer asks')}</div>
              <div className="text-xl font-bold leading-snug">{q.q}</div>
              {!revealed && <div className="text-sm text-slate-400 mt-2">🗣 {t('Say your answer out loud, with an example.')}</div>}
              {timedOut.current && <div className="text-sm text-rose-300 mt-2">⏰ {t("Time's up!")}</div>}
            </div>
          </div>
        </motion.div>
      </AnimatePresence>

      {!revealed ? (
        <button className="btn btn-primary" onClick={() => setRevealed(true)}>🙈 {t('I answered — show the model answer')}</button>
      ) : (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-3">
          <div className="rounded-lg bg-emerald-400/10 border border-emerald-300/30 p-3"><div className="text-xs font-bold text-emerald-300 mb-1">⚡ {t('Model answer')}</div>{q.short}</div>
          <div className="rounded-lg bg-indigo-400/10 border border-indigo-300/30 p-3"><div className="text-xs font-bold text-indigo-300 mb-1">🔬 {t('Senior-level detail')}</div><ul className="text-sm space-y-1">{q.deep.map((d, k) => <li key={k} className="flex gap-2"><span className="text-indigo-300">▸</span>{d}</li>)}</ul></div>
          <SceneViz scene={q.scene} title={t('Watch it')} />
          <div className="rounded-lg bg-white/5 border border-white/10 p-3">
            <div className="text-sm font-semibold mb-2">{t('How did you do?')}</div>
            <div className="flex flex-wrap gap-3">
              <motion.button whileTap={{ scale: 0.92 }} className="btn !border-rose-300/50 !bg-rose-500/20" onClick={() => grade('missed')}>😵 {t('Missed it')}</motion.button>
              <motion.button whileTap={{ scale: 0.92 }} className="btn !border-amber-300/50 !bg-amber-500/20" onClick={() => grade('partly')}>😐 {t('Partly')}</motion.button>
              <motion.button whileTap={{ scale: 0.92 }} className="btn !border-emerald-300/50 !bg-emerald-500/20" onClick={() => grade('nailed')}>😎 {t('Nailed it')}</motion.button>
            </div>
          </div>
        </motion.div>
      )}
    </div>
  )
}
