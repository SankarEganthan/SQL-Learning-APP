import { motion } from 'framer-motion'
import type { Cell } from '../types'
import { useT } from '../i18n'

export function ResultTable({ columns, rows, max = 12 }: { columns: string[]; rows: Cell[][]; max?: number }) {
  const t = useT()
  const shown = rows.slice(0, max)
  return (
    <div className="overflow-x-auto rounded-xl border border-white/10">
      <table className="w-full text-sm font-mono">
        <thead className="bg-white/10 text-indigo-200">
          <tr>{columns.map((c) => <th key={c} className="text-left px-3 py-1.5 font-semibold">{c}</th>)}</tr>
        </thead>
        <tbody>
          {shown.map((r, i) => (
            <motion.tr key={i} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.04 }} className="odd:bg-white/[0.03]">
              {r.map((c, j) => (
                <td key={j} className="px-3 py-1">{c === null ? <span className="italic text-rose-300">NULL</span> : String(c)}</td>
              ))}
            </motion.tr>
          ))}
        </tbody>
      </table>
      <div className="px-3 py-1 text-xs text-slate-400 bg-white/5">
        {rows.length} {rows.length === 1 ? t('row') : t('rows')} {t('total')}{rows.length > max ? ` (${t('showing first')} ${max})` : ''}
      </div>
    </div>
  )
}
