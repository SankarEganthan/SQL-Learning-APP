import { AnimatePresence, motion } from 'framer-motion'
import { useMemo, useState } from 'react'
import { levelKey, useT } from '../i18n'
import { useModules } from '../i18n/content'
import type { Module } from '../types'
import { BOX_DAYS, useProgress } from '../store/progress'

interface Card { id: string; module: string; tag: string; front: string; back: string[] }

const buildDeck = (modules: Module[], t: (s: string) => string): Card[] => modules.flatMap((m) => [
  ...m.lessons.map((l) => ({ id: `L${l.id}`, module: m.id, tag: `${m.emoji} ${l.title}`, front: `${t('What are the key ideas of')} “${l.title}”?`, back: l.remember })),
  ...m.interview.map((q) => ({ id: `Q${q.id}`, module: m.id, tag: `${m.emoji} ${t('Interview')} · ${t(levelKey(q.level))}`, front: q.q, back: [q.short] })),
])
const todayStr = () => new Date().toISOString().slice(0, 10)

export function Flashcards() {
  const t = useT()
  const modules = useModules()
  const deck = useMemo(() => buildDeck(modules, t), [modules, t])
  const { cards, rate } = useProgress()
  const [filter, setFilter] = useState('all')
  const [session, setSession] = useState(0)
  const [i, setI] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const [stats, setStats] = useState({ ok: 0, bad: 0 })

  const pool = deck.filter((c) => filter === 'all' || c.module === filter)
  const due = useMemo(() => {
    const t = todayStr()
    const seen = pool.filter((c) => cards[c.id] && cards[c.id].due <= t).sort((a, b) => cards[a.id].box - cards[b.id].box)
    const fresh = pool.filter((c) => !cards[c.id]).slice(0, 10)
    return [...seen, ...fresh].slice(0, 20)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter, session, deck])
  const mastered = pool.filter((c) => (cards[c.id]?.box ?? 0) >= 5).length
  const learning = pool.filter((c) => cards[c.id] && cards[c.id].box < 5).length
  const card = due[i]

  const answer = (ok: boolean) => {
    rate(card.id, ok)
    setStats((s) => ({ ok: s.ok + (ok ? 1 : 0), bad: s.bad + (ok ? 0 : 1) }))
    setFlipped(false)
    setI(i + 1)
  }
  const restart = () => { setSession(session + 1); setI(0); setStats({ ok: 0, bad: 0 }); setFlipped(false) }

  return (
    <div className="space-y-5 max-w-3xl">
      <h1 className="text-3xl font-black">🧠 {t('Flashcards')} <span className="grad-text">{t('spaced repetition')}</span></h1>
      <p className="text-slate-300 text-sm">{t('Forgetting is normal. Cards you miss come back tomorrow; cards you know come back after')} {BOX_DAYS.slice(2).join(', ')} {t('days. Five minutes a day beats two hours once a week.')}</p>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <select value={filter} onChange={(e) => { setFilter(e.target.value); setI(0); setFlipped(false); setSession(session + 1) }} className="bg-white/10 rounded-lg px-2 py-1.5">
          <option value="all">{t('All modules')}</option>
          {modules.map((m) => <option key={m.id} value={m.id}>{m.emoji} {m.title}</option>)}
        </select>
        <span className="glass px-3 py-1">📥 {due.length} {t('in this session')}</span>
        <span className="glass px-3 py-1">📚 {learning} {t('learning')}</span>
        <span className="glass px-3 py-1">🏆 {mastered} {t('mastered')}</span>
        <span className="glass px-3 py-1">🃏 {pool.length} {t('total')}</span>
      </div>

      {card ? (
        <>
          <div className="h-2 rounded bg-white/10 overflow-hidden"><motion.div className="h-full bg-gradient-to-r from-indigo-400 to-emerald-400" animate={{ width: `${(i / due.length) * 100}%` }} /></div>
          <div className="text-xs text-slate-400">{t('Card')} {i + 1} / {due.length} · {card.tag} · {t('Box')} {cards[card.id]?.box ?? 0}/5</div>
          <div style={{ perspective: 1200 }}>
            <AnimatePresence mode="wait">
              <motion.div
                key={card.id + session}
                initial={{ opacity: 0, x: 80, rotate: 3 }} animate={{ opacity: 1, x: 0, rotate: 0 }} exit={{ opacity: 0, x: -80 }}
                transition={{ type: 'spring', stiffness: 220, damping: 24 }}
              >
                <motion.div
                  onClick={() => setFlipped(!flipped)}
                  animate={{ rotateY: flipped ? 180 : 0 }}
                  transition={{ duration: 0.55 }}
                  style={{ transformStyle: 'preserve-3d' }}
                  className="relative min-h-[260px] cursor-pointer"
                >
                  <div className="glass absolute inset-0 p-6 flex flex-col items-center justify-center text-center" style={{ backfaceVisibility: 'hidden' }}>
                    <div className="text-xs uppercase tracking-widest text-indigo-300 mb-3">{t('Question — try to answer in your head')}</div>
                    <div className="text-xl font-bold">{card.front}</div>
                    <div className="mt-5 text-sm text-slate-400">👆 {t('tap to flip')}</div>
                  </div>
                  <div className="glass absolute inset-0 p-6 flex flex-col justify-center border-emerald-300/40" style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}>
                    <div className="text-xs uppercase tracking-widest text-emerald-300 mb-3">{t('Answer')}</div>
                    <ul className="space-y-2">{card.back.map((b, k) => <li key={k} className="flex gap-2"><span className="text-emerald-300">▸</span>{b}</li>)}</ul>
                  </div>
                </motion.div>
              </motion.div>
            </AnimatePresence>
          </div>
          <div className="flex gap-3 justify-center">
            {!flipped ? (
              <button className="btn btn-primary" onClick={() => setFlipped(true)}>{t('Show answer')}</button>
            ) : (
              <>
                <motion.button whileTap={{ scale: 0.92 }} className="btn !border-rose-300/50 !bg-rose-500/20" onClick={() => answer(false)}>😵 {t('Forgot — again tomorrow')}</motion.button>
                <motion.button whileTap={{ scale: 0.92 }} className="btn !border-emerald-300/50 !bg-emerald-500/20" onClick={() => answer(true)}>😀 {t('Knew it (+2 XP)')}</motion.button>
              </>
            )}
          </div>
        </>
      ) : (
        <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="glass p-8 text-center">
          <div className="text-5xl floaty">🎉</div>
          <div className="text-xl font-bold mt-2">{due.length ? t('Session complete!') : t('Nothing due right now')}</div>
          {due.length > 0 && <div className="text-slate-300 mt-1">✅ {stats.ok} {t('remembered')} · 🔁 {stats.bad} {t('to repeat tomorrow')}</div>}
          <div className="text-sm text-slate-400 mt-2">{t('Come back tomorrow for the next review. Learning a new module also adds new cards.')}</div>
          <button className="btn btn-primary mt-4" onClick={restart}>↻ {t('Check for more')}</button>
        </motion.div>
      )}
    </div>
  )
}
