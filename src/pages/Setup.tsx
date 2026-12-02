import { motion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { CodeBlock } from '../components/CodeBlock'
import { ResultTable } from '../components/ResultTable'
import { tables } from '../data/db'
import { _, useT } from '../i18n'

const base = import.meta.env.BASE_URL + 'sample-data/'
const files = [
  { name: '01_CreateDatabase.sql', desc: _('Creates the SQLTraining database, schemas, tables, keys, indexes (safe to re-run).') },
  { name: '02_SeedData.sql', desc: _('Fills all tables with small, easy-to-trace data + row-count check.') },
  { name: 'SQLTraining_Setup_All.sql', desc: _('Files 01 + 02 in ONE script — easiest: open, press F5.') },
  { name: '03_BigData.sql', desc: _('Optional: 1,000,000-row table for the indexing/performance module.') },
  { name: '00_RunAll.cmd', desc: _('Command-line option using sqlcmd (Windows).') },
]
const steps = [_('Download script'), _('Open in SSMS / Azure Data Studio'), _('Press F5 (Execute)'), _('Run lesson queries'), _('Compare with expected result')]

const erd: { name: string; x: number; y: number; cols: string[] }[] = [
  { name: 'hr.Departments', x: 0, y: 0, cols: ['DeptId 🔑', 'DeptName'] },
  { name: 'hr.Employees', x: 0, y: 130, cols: ['EmpId 🔑', 'Name', 'DeptId 🔗', 'ManagerId 🔗', 'Salary', 'HireDate'] },
  { name: 'shop.Customers', x: 330, y: 0, cols: ['CustId 🔑', 'Name', 'City', 'Country', 'Email', 'CreatedAt'] },
  { name: 'shop.Orders', x: 330, y: 150, cols: ['OrderId 🔑', 'CustId 🔗', 'OrderDate', 'Status', 'ShipDate'] },
  { name: 'shop.OrderLines', x: 330, y: 300, cols: ['OrderId 🔑🔗', 'LineNo 🔑', 'ProdId 🔗', 'Qty', 'UnitPrice', 'Discount'] },
  { name: 'shop.Products', x: 660, y: 300, cols: ['ProdId 🔑', 'Name', 'CatId 🔗', 'Price', 'Stock'] },
  { name: 'shop.Categories', x: 660, y: 150, cols: ['CatId 🔑', 'CatName'] },
  { name: 'shop.Payments', x: 660, y: 0, cols: ['PaymentId 🔑', 'OrderId 🔗', 'Amount', 'Method', 'PaidAt'] },
]

export function Setup() {
  const t = useT()
  const [tab, setTab] = useState(Object.keys(tables)[0])
  const [script, setScript] = useState('-- loading…')
  useEffect(() => {
    fetch(base + 'SQLTraining_Setup_All.sql').then((r) => r.text()).then(setScript).catch(() => setScript('-- Could not load. Use the Download button.'))
  }, [])
  const rows = tables[tab]
  const cols = Object.keys(rows[0])
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-black">⬇️ {t('Setup: your practice database')}</h1>
      <p className="text-indigo-100/80">{t('You practice on your own SQL Server (Express/Developer/Azure SQL) using SSMS or Azure Data Studio. Everything here is free.')}</p>

      <div className="glass p-4">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {steps.map((s, i, a) => (
            <motion.span key={s} initial={{ opacity: 0, x: -14 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.25 }} className="flex items-center gap-2">
              <span className="glass px-3 py-1.5"><b className="text-emerald-300 mr-1">{i + 1}</b>{t(s)}</span>{i < a.length - 1 && <span className="text-indigo-300">➜</span>}
            </motion.span>
          ))}
        </div>
      </div>

      <section>
        <h2 className="text-xl font-bold mb-2">{t('Downloads')}</h2>
        <div className="grid md:grid-cols-2 gap-3">
          {files.map((f) => (
            <a key={f.name} href={base + f.name} download className="glass p-3 flex items-center gap-3 hover:bg-white/10 transition">
              <span className="text-2xl">📄</span>
              <div className="min-w-0"><div className="font-mono text-sm font-semibold truncate">{f.name}</div><div className="text-xs text-slate-300">{t(f.desc)}</div></div>
              <span className="ml-auto btn btn-primary text-xs">{t('Download')}</span>
            </a>
          ))}
        </div>
        <p className="text-xs text-amber-300 mt-2">⚠ {t('The create script DROPS and re-creates a database named SQLTraining. Run it on a learning/dev server only. Needs SQL Server 2017 or newer.')}</p>
      </section>

      <section className="glass p-4 border-l-4 border-amber-400">
        <h2 className="text-xl font-bold mb-1">🔄 {t('Reset the database anytime')}</h2>
        <p className="text-sm text-slate-300">{t('Some exercises (INSERT, UPDATE, DELETE, MERGE, creating objects) change the data. Run SQLTraining_Setup_All.sql again to drop and rebuild everything back to the original state — then every expected result in the app matches again.')}</p>
        <a href={base + 'SQLTraining_Setup_All.sql'} download className="btn btn-primary text-xs mt-2 inline-block">{t('Download reset script')}</a>
      </section>

      <section>
        <h2 className="text-xl font-bold mb-2">{t('Or copy the script')}</h2>
        <div className="max-h-80 overflow-auto rounded-xl"><CodeBlock code={script} title="SQLTraining_Setup_All.sql" compact /></div>
      </section>

      <section>
        <h2 className="text-xl font-bold mb-2">{t('The database map')} <span className="text-sm font-normal text-slate-400">🔑 {t('primary key')} · 🔗 {t('foreign key')}</span></h2>
        <div className="glass p-4 overflow-x-auto">
          <div className="relative" style={{ width: 960, height: 460 }}>
            {erd.map((tb, i) => (
              <motion.div key={tb.name} initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: i * 0.18, type: 'spring' }} className="absolute rounded-xl border border-indigo-300/30 bg-indigo-500/10 w-[280px] overflow-hidden" style={{ left: tb.x, top: tb.y }}>
                <div className="px-3 py-1 bg-indigo-500/30 font-semibold text-sm">{tb.name}</div>
                <div className="px-3 py-1 text-xs font-mono text-slate-200 grid grid-cols-2 gap-x-2">{tb.cols.map((c) => <span key={c}>{c}</span>)}</div>
              </motion.div>
            ))}
          </div>
          <p className="text-xs text-slate-300 mt-2">{t('Relationships: Employees→Departments, Employees→Employees (manager), Orders→Customers, OrderLines→Orders & Products, Products→Categories, Payments→Orders.')}</p>
        </div>
      </section>

      <section>
        <h2 className="text-xl font-bold mb-2">{t('Peek at the data')}</h2>
        <div className="flex flex-wrap gap-2 mb-3">
          {Object.keys(tables).map((k) => (
            <button key={k} onClick={() => setTab(k)} className={`btn text-xs ${tab === k ? 'btn-primary' : ''}`}>{k}</button>
          ))}
        </div>
        <ResultTable key={tab} columns={cols} rows={rows.map((r) => cols.map((c) => r[c]))} max={30} />
      </section>
    </div>
  )
}
