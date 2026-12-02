import { motion } from 'framer-motion'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { useModules } from '../i18n/content'
import { useLang, useT } from '../i18n'
import { useProgress } from '../store/progress'

export function Layout({ children }: { children: React.ReactNode }) {
  const { xp, streak } = useProgress()
  const loc = useLocation()
  const t = useT()
  const modules = useModules()
  const { lang, setLang } = useLang()
  const on = ({ isActive }: { isActive: boolean }) => `nav ${isActive ? 'nav-on' : ''}`
  return (
    <div className="min-h-screen flex flex-col md:flex-row">
      <aside className="md:w-64 md:min-h-screen md:sticky md:top-0 md:self-start p-4 md:border-r border-white/10 bg-black/20 backdrop-blur">
        <Link to="/" className="flex items-center gap-2 mb-4">
          <span className="text-2xl floaty">🗃️</span>
          <div><div className="font-extrabold grad-text leading-tight">SQL Mastery</div><div className="text-[11px] text-slate-400">{t('T-SQL · SQL Server · Senior track')}</div></div>
        </Link>
        <div className="flex gap-2 mb-3 text-xs flex-wrap">
          <div className="glass px-2 py-1">⭐ {xp} XP</div>
          <div className="glass px-2 py-1">🔥 {streak} {streak === 1 ? t('day') : t('days')}</div>
        </div>
        <div className="flex mb-4 rounded-xl overflow-hidden border border-white/15 text-sm" role="group" aria-label="Language">
          {(['en', 'ta'] as const).map((l) => (
            <button key={l} onClick={() => setLang(l)} className={`flex-1 py-1.5 transition ${lang === l ? 'bg-gradient-to-r from-indigo-500 to-pink-500 font-bold' : 'bg-white/5 hover:bg-white/10'}`}>
              {l === 'en' ? 'English' : 'தமிழ்'}
            </button>
          ))}
        </div>
        <nav className="flex md:flex-col gap-1 overflow-x-auto text-sm">
          <NavLink to="/" end className={on}>🏠 {t('Home')}</NavLink>
          <NavLink to="/setup" className={on}>⬇️ {t('Setup & Data')}</NavLink>
          <NavLink to="/review" className={on}>🧠 {t('Flashcards')}</NavLink>
          <NavLink to="/mock" className={on}>🎙️ {t('Mock interview')}</NavLink>
          <NavLink to="/cheats" className={on}>📋 {t('Cheat sheets')}</NavLink>
          {modules.map((m, i) => (
            <NavLink key={m.id} to={`/m/${m.id}`} className={() => `nav ${loc.pathname.startsWith(`/m/${m.id}/`) || loc.pathname === `/m/${m.id}` ? 'nav-on' : ''}`}>
              {m.emoji} {i + 1}. {m.title}
            </NavLink>
          ))}
        </nav>
      </aside>
      <main className="flex-1 min-w-0 p-4 md:p-8 max-w-6xl">
        <motion.div key={loc.pathname} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
          {children}
        </motion.div>
      </main>
    </div>
  )
}
