import { motion } from 'framer-motion'
import { Link, useParams } from 'react-router-dom'
import { useT } from '../i18n'
import { useModule } from '../i18n/content'
import { useProgress } from '../store/progress'

const lvl: Record<string, string> = { Easy: 'bg-emerald-400/20 text-emerald-300', Medium: 'bg-amber-400/20 text-amber-300', Hard: 'bg-rose-400/20 text-rose-300' }

export function ModulePage() {
  const { mid } = useParams()
  const m = useModule(mid)
  const t = useT()
  const done = useProgress((s) => s.done)
  if (!m) return <div>Module not found.</div>
  const Item = ({ to, done: d, children, i }: { to: string; done?: boolean; children: React.ReactNode; i: number }) => (
    <motion.div initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.04 }}>
      <Link to={to} className="glass flex items-center gap-3 px-4 py-3 hover:bg-white/10 transition">
        <span className={`w-6 h-6 rounded-full grid place-items-center text-xs ${d ? 'bg-emerald-400 text-black pulse-glow' : 'bg-white/10'}`}>{d ? '✓' : ''}</span>
        {children}
      </Link>
    </motion.div>
  )
  return (
    <div>
      <div className="text-5xl">{m.emoji}</div>
      <h1 className="text-3xl font-black mt-1">{m.title}</h1>
      <p className="text-slate-300 mt-1">{m.blurb}</p>

      <h2 className="text-xl font-bold mt-6 mb-2">🎬 {t('Lessons (watch first)')}</h2>
      <div className="space-y-2">{m.lessons.map((l, i) => <Item key={l.id} i={i} to={`/m/${m.id}/lesson/${l.id}`} done={!!done[`L${l.id}`]}><span className="text-xl">{l.emoji}</span><span className="font-semibold">{l.title}</span></Item>)}</div>

      <h2 className="text-xl font-bold mt-6 mb-2">✏️ {t('Exercises (practice in SQL Server)')}</h2>
      <div className="space-y-2">{m.exercises.map((e, i) => (
        <Item key={e.id} i={i} to={`/m/${m.id}/exercise/${e.id}`} done={!!done[`E${e.id}`]}>
          <span className="font-semibold">{e.title}</span><span className={`ml-auto text-xs px-2 py-0.5 rounded ${lvl[e.level]}`}>{t(e.level)}</span>
        </Item>))}</div>

      <h2 className="text-xl font-bold mt-6 mb-2">🎤 {t('Interview questions')}</h2>
      <Link to={`/m/${m.id}/interview`} className="glass flex items-center gap-3 px-4 py-3 hover:bg-white/10">
        <span className="text-xl">🎤</span><span className="font-semibold">{m.interview.length} {t('questions with animated answers')}</span>
        <span className="ml-auto text-sm text-slate-300">{m.interview.filter((q) => done[`Q${q.id}`]).length}/{m.interview.length} {t('reviewed')}</span>
      </Link>
    </div>
  )
}
