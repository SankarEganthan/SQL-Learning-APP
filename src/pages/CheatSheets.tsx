import { motion } from 'framer-motion'
import { useState } from 'react'
import { CodeBlock } from '../components/CodeBlock'
import { useT } from '../i18n'
import { useModules } from '../i18n/content'

export function CheatSheets() {
  const t = useT()
  const modules = useModules()
  const withCheat = modules.filter((m) => m.cheat?.length)
  const [id, setId] = useState(withCheat[0].id)
  const m = withCheat.find((x) => x.id === id)!
  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-black">📋 {t('Cheat sheets')}</h1>
      <p className="text-slate-300 text-sm">{t('The whole module on one screen. Read it before an interview or before you start a lesson. Click Copy to paste into SSMS.')}</p>
      <div className="flex flex-wrap gap-2">
        {withCheat.map((x) => (
          <button key={x.id} onClick={() => setId(x.id)} className={`btn text-sm ${id === x.id ? 'btn-primary' : ''}`}>{x.emoji} {x.title}</button>
        ))}
      </div>
      <div className="grid md:grid-cols-2 gap-4" key={id}>
        {m.cheat!.map((c, i) => (
          <motion.div key={c.title} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.07 }}>
            <div className="text-sm font-semibold mb-1" style={{ color: m.color }}>{c.title}</div>
            <CodeBlock code={c.code} compact />
          </motion.div>
        ))}
      </div>
    </div>
  )
}
