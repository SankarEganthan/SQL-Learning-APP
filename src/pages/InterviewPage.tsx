import { AnimatePresence, motion } from 'framer-motion'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { SceneViz } from '../components/SceneViz'
import { levelKey, useT } from '../i18n'
import { useModule } from '../i18n/content'
import { useProgress } from '../store/progress'

const lv = { Junior: 'bg-emerald-400/20 text-emerald-300', Mid: 'bg-amber-400/20 text-amber-300', Senior: 'bg-rose-400/20 text-rose-300' }

export function InterviewPage() {
  const { mid } = useParams()
  const m = useModule(mid)
  const t = useT()
  const { mark, done } = useProgress()
  const [open, setOpen] = useState<string | null>(null)
  const [stage, setStage] = useState<Record<string, number>>({})
  if (!m) return <div>Module not found.</div>
  return (
    <div className="space-y-4">
      <Link to={`/m/${m.id}`} className="text-sm text-indigo-300">← {m.title}</Link>
      <h1 className="text-3xl font-black">🎤 {t('Interview questions')} — {m.title}</h1>
      <p className="text-slate-300 text-sm">{t('Practice like the real thing: read the question, say your answer out loud, then reveal. Three levels: short answer → deep dive → animation.')}</p>
      {m.interview.map((q, i) => {
        const isOpen = open === q.id
        const st = stage[q.id] ?? 0
        return (
          <motion.div key={q.id} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="glass overflow-hidden">
            <button className="w-full text-left p-4 flex items-start gap-3" onClick={() => setOpen(isOpen ? null : q.id)}>
              <span className={`mt-0.5 w-6 h-6 shrink-0 rounded-full grid place-items-center text-xs ${done[`Q${q.id}`] ? 'bg-emerald-400 text-black' : 'bg-white/10'}`}>{done[`Q${q.id}`] ? '✓' : i + 1}</span>
              <span className="font-semibold flex-1">{q.q}</span>
              <span className={`text-xs px-2 py-0.5 rounded ${lv[q.level]}`}>{t(levelKey(q.level))}</span>
            </button>
            <AnimatePresence initial={false}>
              {isOpen && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                  <div className="px-4 pb-4 space-y-3">
                    {st === 0 && <button className="btn btn-primary" onClick={() => setStage({ ...stage, [q.id]: 1 })}>🙈 {t('Reveal the short answer')}</button>}
                    {st >= 1 && (
                      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="rounded-lg bg-emerald-400/10 border border-emerald-300/30 p-3">
                        <div className="text-xs font-bold text-emerald-300 mb-1">⚡ {t('30-second answer')}</div>{q.short}
                      </motion.div>
                    )}
                    {st === 1 && <button className="btn" onClick={() => setStage({ ...stage, [q.id]: 2 })}>🔬 {t('Deep dive (senior-level detail)')}</button>}
                    {st >= 2 && (
                      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-3">
                        <div className="rounded-lg bg-indigo-400/10 border border-indigo-300/30 p-3">
                          <div className="text-xs font-bold text-indigo-300 mb-1">🔬 {t('Go deeper')}</div>
                          <ul className="space-y-1 text-sm">{q.deep.map((d, k) => <li key={k} className="flex gap-2"><span className="text-indigo-300">▸</span><span>{d}</span></li>)}</ul>
                        </div>
                        <SceneViz scene={q.scene} title={t('See it in motion')} />
                        <div className="grid md:grid-cols-2 gap-3 text-sm">
                          <div className="rounded-lg bg-rose-400/10 border border-rose-300/30 p-3"><div className="text-xs font-bold text-rose-300 mb-1">⚠ {t('Common mistakes')}</div>{q.mistakes.map((x, k) => <div key={k}>• {x}</div>)}</div>
                          <div className="rounded-lg bg-amber-400/10 border border-amber-300/30 p-3"><div className="text-xs font-bold text-amber-300 mb-1">🎯 {t('Likely follow-ups')}</div>{q.followups.map((x, k) => <div key={k}>• {x}</div>)}</div>
                        </div>
                        <button className="btn btn-primary" onClick={() => mark(`Q${q.id}`, 15)}>{done[`Q${q.id}`] ? '✓ ' + t('Reviewed') : t('Got it (+15 XP)')}</button>
                      </motion.div>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )
      })}
    </div>
  )
}
