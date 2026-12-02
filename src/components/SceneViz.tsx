import { AnimatePresence, motion } from 'framer-motion'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Cell, PlanSpec, RowState, Scene, TimelineSpec, TreeSpec, VTable } from '../types'
import { CodeBlock } from './CodeBlock'
import { useT } from '../i18n'

const GROUP_COLORS = ['#6366f1', '#ec4899', '#10b981', '#f59e0b', '#06b6d4', '#a855f7', '#ef4444', '#84cc16']

const stateStyle: Record<RowState, string> = {
  normal: 'bg-white/[0.04] border-white/10',
  hit: 'bg-emerald-400/20 border-emerald-300/60 shadow-[0_0_14px_rgba(52,211,153,.35)]',
  dim: 'bg-white/[0.02] border-white/5 opacity-30',
  new: 'bg-violet-400/20 border-violet-300/60 shadow-[0_0_14px_rgba(167,139,250,.35)]',
  warn: 'bg-amber-400/20 border-amber-300/60',
}
const show = (c: Cell) => (c === null ? <span className="italic text-rose-300/90">NULL</span> : String(c))

function AnimTable({ t }: { t: VTable }) {
  const tr = useT()
  const cols = `repeat(${t.columns.length}, minmax(0, 1fr))`
  return (
    <div className="min-w-0 flex-1" style={{ minWidth: Math.min(60 + t.columns.length * 78, 440) }}>
      <div className="text-xs font-semibold tracking-wide text-indigo-200/80 mb-1 flex items-center gap-2">
        <span className="px-2 py-0.5 rounded bg-indigo-500/20">{t.title}</span>
        <span className="text-slate-400 font-normal">{t.rows.length} {t.rows.length === 1 ? tr('row') : tr('rows')}</span>
      </div>
      <div className="grid text-[11px] font-semibold uppercase text-slate-300 px-2 pb-1" style={{ gridTemplateColumns: cols }}>
        {t.columns.map((c, i) => (
          <motion.div key={c} animate={{ opacity: t.dimCols?.includes(i) ? 0.25 : 1 }} className="truncate pr-1">{c}</motion.div>
        ))}
      </div>
      <div className="flex flex-col gap-1">
        <AnimatePresence mode="popLayout" initial={false}>
          {t.rows.map((r) => (
            <motion.div
              key={r.id}
              layout="position"
              data-rid={r.id}
              initial={{ opacity: 0, x: -20, scale: 0.96 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 40, scale: 0.9, transition: { duration: 0.35 } }}
              transition={{ type: 'spring', stiffness: 260, damping: 28 }}
              className={`grid text-[12px] px-2 py-1 rounded-md border transition-colors duration-500 ${stateStyle[r.state ?? 'normal']}`}
              style={{
                gridTemplateColumns: cols,
                borderLeftWidth: r.group !== undefined ? 5 : 1,
                borderLeftColor: r.group !== undefined ? GROUP_COLORS[r.group % GROUP_COLORS.length] : undefined,
              }}
            >
              {r.cells.map((c, i) => (
                <motion.div
                  key={i}
                  animate={{ opacity: t.dimCols?.includes(i) ? 0.2 : 1 }}
                  className="truncate pr-1 font-mono"
                  title={c === null ? 'NULL' : String(c)}
                >
                  {show(c)}
                </motion.div>
              ))}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  )
}

const treeStyle = {
  path: 'bg-emerald-400/25 border-emerald-300 shadow-[0_0_14px_rgba(52,211,153,.5)]',
  scan: 'bg-amber-400/25 border-amber-300 shadow-[0_0_12px_rgba(251,191,36,.4)]',
  hit: 'bg-violet-400/30 border-violet-300 shadow-[0_0_14px_rgba(167,139,250,.5)]',
  dim: 'bg-white/[0.02] border-white/10 opacity-40',
  none: 'bg-white/[0.05] border-white/15',
} as const
function Trees({ trees }: { trees: TreeSpec[] }) {
  return (
    <div className="flex flex-wrap gap-6 justify-center py-2">
      {trees.map((t) => (
        <div key={t.title} className="flex flex-col items-center gap-1">
          <div className="text-xs font-semibold px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-200 mb-1">{t.title}</div>
          {t.levels.map((lv, li) => (
            <div key={li} className="flex flex-col items-center gap-1">
              {li > 0 && <div className="text-indigo-300/60 text-xs leading-none">▼</div>}
              <div className="flex gap-2">
                {lv.map((n, ni) => (
                  <motion.div key={li + '-' + ni} animate={{ scale: n.state === 'path' || n.state === 'hit' ? 1.08 : 1 }}
                    className={`px-2 py-1 rounded-lg border text-[11px] font-mono transition-colors duration-500 ${treeStyle[n.state ?? 'none']}`}>
                    {n.label}
                  </motion.div>
                ))}
              </div>
              <div className="text-[9px] text-slate-500 uppercase tracking-wider">{li === 0 ? 'root' : li === t.levels.length - 1 ? 'leaf pages' : 'intermediate'}</div>
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}

const kindStyle = {
  read: 'bg-sky-400/20 border-sky-300/60', write: 'bg-amber-400/20 border-amber-300/60', lock: 'bg-violet-400/20 border-violet-300/60',
  wait: 'bg-slate-400/20 border-slate-300/40 border-dashed', ok: 'bg-emerald-400/20 border-emerald-300/60', bad: 'bg-rose-500/25 border-rose-300/70',
} as const
const kindIcon = { read: '👁', write: '✏️', lock: '🔒', wait: '⏳', ok: '✅', bad: '💥' } as const
function Timeline({ spec }: { spec: TimelineSpec }) {
  const cols = `repeat(${spec.max + 1}, minmax(0, 1fr))`
  return (
    <div className="space-y-2 py-2 min-w-[520px]">
      <div className="grid text-[10px] text-slate-500 pl-24" style={{ gridTemplateColumns: cols }}>
        {Array.from({ length: spec.max + 1 }, (_, i) => <div key={i} className="text-center">t{i}</div>)}
      </div>
      {spec.lanes.map((l, li) => (
        <div key={l} className="flex items-stretch gap-2">
          <div className="w-22 shrink-0 w-[88px] text-xs font-bold text-indigo-200 flex items-center">{l}</div>
          <div className="relative grid flex-1 rounded-lg bg-white/[0.03] border border-white/10 py-1 gap-1 min-h-[54px]" style={{ gridTemplateColumns: cols }}>
            {spec.events.filter((e) => e.lane === li && e.t <= spec.upTo).map((e) => (
              <motion.div key={e.t + e.text} initial={{ opacity: 0, y: -10, scale: 0.8 }} animate={{ opacity: 1, y: 0, scale: 1 }}
                className={`rounded border px-1 py-0.5 text-[10px] leading-tight ${kindStyle[e.kind]}`} style={{ gridColumn: e.t + 1 }}>
                {kindIcon[e.kind]} {e.text}
              </motion.div>
            ))}
            <motion.div className="absolute top-0 bottom-0 w-px bg-emerald-300/70" animate={{ left: `${((spec.upTo + 0.5) / (spec.max + 1)) * 100}%` }} />
          </div>
        </div>
      ))}
    </div>
  )
}

const planStyle = { hot: 'border-rose-300 bg-rose-500/20', good: 'border-emerald-300 bg-emerald-400/20', normal: 'border-white/15 bg-white/[0.05]' } as const
function Plan({ spec }: { spec: PlanSpec }) {
  const t = useT()
  return (
    <div className="py-2 overflow-x-auto">
      <div className="text-[10px] text-slate-500 mb-1">{t('Execution plans are read from RIGHT to LEFT (data flows ◀)')}</div>
      <div className="flex flex-row-reverse items-center gap-1 justify-end">
        {spec.nodes.map((n, i) => (
          <div key={n.label + i} className="flex flex-row-reverse items-center gap-1">
            <motion.div animate={{ scale: i === spec.active ? 1.06 : 1, opacity: i <= spec.active ? 1 : 0.3 }}
              className={`w-[128px] rounded-lg border p-2 text-center ${planStyle[n.state ?? 'normal']} ${i === spec.active ? 'shadow-[0_0_16px_rgba(129,140,248,.6)]' : ''}`}>
              <div className="text-[11px] font-bold">{n.label}</div>
              <div className="text-[10px] text-slate-300">{n.detail}</div>
              <div className="mt-1 h-1.5 rounded bg-white/10 overflow-hidden"><div className={`h-full ${n.state === 'hot' ? 'bg-rose-400' : 'bg-emerald-400'}`} style={{ width: n.cost + '%' }} /></div>
              <div className="text-[10px] mt-0.5">{t('cost')} {n.cost}% · {n.rows} {t('rows')}</div>
            </motion.div>
            {i < spec.nodes.length - 1 && <motion.span animate={{ opacity: i < spec.active ? 1 : 0.2 }} className="text-indigo-300">◀</motion.span>}
          </div>
        ))}
      </div>
    </div>
  )
}

function Flow({ nodes, active }: { nodes: string[]; active: number }) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-2 py-3">
      {nodes.map((n, i) => (
        <div key={n + i} className="flex items-center gap-2">
          <motion.div
            animate={{
              scale: i === active ? 1.12 : 1,
              backgroundColor: i === active ? 'rgba(52,211,153,.30)' : i < active ? 'rgba(99,102,241,.30)' : 'rgba(255,255,255,.05)',
              borderColor: i === active ? 'rgba(110,231,183,.9)' : 'rgba(255,255,255,.15)',
            }}
            transition={{ type: 'spring', stiffness: 300, damping: 20 }}
            className="px-3 py-2 rounded-xl border text-sm font-semibold"
          >
            <span className="text-xs text-slate-400 mr-1">{i + 1}</span>{n}
          </motion.div>
          {i < nodes.length - 1 && (
            <motion.span animate={{ x: i === active ? [0, 6, 0] : 0, opacity: i < active ? 1 : 0.4 }} transition={{ repeat: i === active ? Infinity : 0, duration: 0.9 }} className="text-indigo-300">➜</motion.span>
          )}
        </div>
      ))}
    </div>
  )
}

export function SceneViz({ scene, autoPlay = false, title }: { scene: Scene; autoPlay?: boolean; title?: string }) {
  const t = useT()
  const [i, setI] = useState(0)
  const [playing, setPlaying] = useState(autoPlay)
  const [speed, setSpeed] = useState(1)
  const [lines, setLines] = useState<{ x1: number; y1: number; x2: number; y2: number; k: string }[]>([])
  const box = useRef<HTMLDivElement>(null)
  const n = scene.steps.length
  const step = scene.steps[Math.min(i, n - 1)]

  useEffect(() => {
    if (!playing) return
    if (i >= n - 1) { setPlaying(false); return }
    const t = setTimeout(() => setI((x) => x + 1), 3200 / speed)
    return () => clearTimeout(t)
  }, [playing, i, n, speed])

  const measure = useCallback(() => {
    const el = box.current
    if (!el || !step.links) { setLines([]); return }
    const base = el.getBoundingClientRect()
    const out: typeof lines = []
    for (const [a, b] of step.links) {
      const ea = el.querySelector(`[data-rid="${a}"]`), eb = el.querySelector(`[data-rid="${b}"]`)
      if (!ea || !eb) continue
      const ra = ea.getBoundingClientRect(), rb = eb.getBoundingClientRect()
      out.push({ x1: ra.right - base.left, y1: ra.top + ra.height / 2 - base.top, x2: rb.left - base.left, y2: rb.top + rb.height / 2 - base.top, k: a + b })
    }
    setLines(out)
  }, [step])
  useLayoutEffect(() => {
    setLines([])
    const t = setTimeout(measure, 650)
    window.addEventListener('resize', measure)
    return () => { clearTimeout(t); window.removeEventListener('resize', measure) }
  }, [measure])

  const go = (d: number) => { setPlaying(false); setI((x) => Math.max(0, Math.min(n - 1, x + d))) }
  const replay = () => { setI(0); setPlaying(true) }

  return (
    <div className="glass p-3 md:p-4">
      {title && <div className="text-sm font-semibold text-indigo-200 mb-2">🎬 {t(title)}</div>}
      <div className={`grid gap-3 ${scene.code ? 'xl:grid-cols-[minmax(240px,2fr)_3fr]' : ''}`}>
        {scene.code && <CodeBlock code={scene.code} active={step.code} compact />}
        <div className="relative overflow-x-auto" ref={box}>
          {step.flow && <Flow {...step.flow} />}
          {step.trees && <Trees trees={step.trees} />}
          {step.timeline && <Timeline spec={step.timeline} />}
          {step.plan && <Plan spec={step.plan} />}
          {step.tables.length > 0 && (
            <div className="flex gap-8 items-start">
              {step.tables.map((t, k) => <AnimTable key={t.title + k} t={t} />)}
            </div>
          )}
          {lines.length > 0 && (
            <svg className="absolute inset-0 w-full h-full pointer-events-none overflow-visible">
              {lines.map((l) => (
                <motion.path
                  key={l.k}
                  d={`M ${l.x1} ${l.y1} C ${l.x1 + 40} ${l.y1}, ${l.x2 - 40} ${l.y2}, ${l.x2} ${l.y2}`}
                  stroke="#34d399" strokeWidth={2} fill="none" strokeLinecap="round"
                  initial={{ pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: 0.9 }} transition={{ duration: 0.6 }}
                />
              ))}
            </svg>
          )}
        </div>
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={i}
          initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
          className="mt-3 rounded-lg bg-indigo-500/15 border border-indigo-300/20 px-3 py-2 text-sm leading-relaxed"
        >
          <span className="font-bold text-indigo-300 mr-2">{t('Step')} {Math.min(i, n - 1) + 1}/{n}</span>
          {step.caption}
        </motion.div>
      </AnimatePresence>

      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        <button onClick={() => go(-1)} disabled={i === 0} className="btn">◀ {t('Back')}</button>
        {i >= n - 1 && !playing
          ? <button onClick={replay} className="btn btn-primary">↻ {t('Replay')}</button>
          : <button onClick={() => setPlaying((p) => !p)} className="btn btn-primary">{playing ? '⏸ ' + t('Pause') : '▶ ' + t('Play')}</button>}
        <button onClick={() => go(1)} disabled={i >= n - 1} className="btn">{t('Next')} ▶</button>
        <div className="flex-1 mx-2 h-1.5 rounded bg-white/10 overflow-hidden">
          <motion.div className="h-full bg-gradient-to-r from-indigo-400 to-emerald-400" animate={{ width: `${((i + 1) / n) * 100}%` }} />
        </div>
        <label className="flex items-center gap-1 text-xs text-slate-300">
          {t('Speed')}
          <select value={speed} onChange={(e) => setSpeed(+e.target.value)} className="bg-white/10 rounded px-1 py-0.5">
            <option value={0.5}>0.5×</option><option value={1}>1×</option><option value={2}>2×</option>
          </select>
        </label>
      </div>
    </div>
  )
}
