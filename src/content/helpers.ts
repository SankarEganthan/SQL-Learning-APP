import type { Cell, RowState, Scene, Step, VRow, VTable } from '../types'
import { tables, type Row } from '../data/db'

export const T = (key: string): Row[] => tables[key]

export const vrows = (rows: Row[], cols: string[], idKey: string, prefix = ''): VRow[] =>
  rows.map((r) => ({ id: `${prefix}${r[idKey]}`, cells: cols.map((c) => r[c] ?? null) }))

export const vt = (title: string, columns: string[], rows: VRow[], dimCols?: number[]): VTable => ({
  title, columns, rows, dimCols,
})
const setState = (rows: VRow[], fn: (r: VRow, i: number) => RowState | undefined): VRow[] =>
  rows.map((r, i) => ({ ...r, state: fn(r, i) }))

/** Pick the first n rows of a table, handy for keeping animations small. */
export const first = (rows: Row[], n: number) => rows.slice(0, n)

/* ---------- Scene builders (all computed from the real sample data) ---------- */

export interface FilterOpts {
  title: string; cols: string[]; rows: Row[]; idKey: string
  test: (r: Row) => boolean
  code: string; whereLines: [number, number]; selectLines?: [number, number]
  selectCols?: string[]; testNote?: string
}
export function filterScene(o: FilterOpts): Scene {
  const all = vrows(o.rows, o.cols, o.idKey)
  const pass = new Set(o.rows.filter(o.test).map((r) => `${r[o.idKey]}`))
  const marked = setState(all, (r) => (pass.has(r.id) ? 'hit' : 'dim'))
  const kept = marked.filter((r) => r.state === 'hit')
  const steps: Step[] = [
    { caption: `Start: the whole ${o.title} table (${all.length} rows).`, tables: [vt(o.title, o.cols, all)], code: [0, o.code.split('\n').length - 1] },
    { caption: `WHERE looks at EVERY row and asks: "is this TRUE?" ${o.testNote ?? ''}`.trim(), tables: [vt(o.title, o.cols, marked)], code: o.whereLines },
    { caption: `Rows that are not TRUE disappear. ${kept.length} row(s) survive.`, tables: [vt(o.title, o.cols, kept)], code: o.whereLines },
  ]
  if (o.selectCols) {
    const idx = o.cols.map((c, i) => (o.selectCols!.includes(c) ? -1 : i)).filter((i) => i >= 0)
    steps.push({ caption: 'SELECT picks only the columns you asked for (others fade).', tables: [vt(o.title, o.cols, kept, idx)], code: o.selectLines })
    const ci = o.selectCols.map((c) => o.cols.indexOf(c))
    steps.push({
      caption: 'Final result: only the chosen columns and rows.',
      tables: [vt('Result', o.selectCols, kept.map((r) => ({ ...r, cells: ci.map((i) => r.cells[i]), state: 'new' as RowState })))],
      code: o.selectLines,
    })
  }
  return { code: o.code, steps }
}

export interface SortOpts {
  title: string; cols: string[]; rows: Row[]; idKey: string
  cmp: (a: Row, b: Row) => number; code: string; line: [number, number]; label: string
}
export function sortScene(o: SortOpts): Scene {
  const a = vrows(o.rows, o.cols, o.idKey)
  const sorted = [...o.rows].sort(o.cmp)
  const b = vrows(sorted, o.cols, o.idKey)
  return {
    code: o.code,
    steps: [
      { caption: 'Rows come out in no guaranteed order (without ORDER BY).', tables: [vt(o.title, o.cols, a)] },
      { caption: `ORDER BY ${o.label}: rows slide into their new positions.`, tables: [vt(o.title, o.cols, setState(b, (_, i) => (i === 0 ? 'hit' : undefined)))], code: o.line },
      { caption: 'The first row (green) is the "top" row. TOP / OFFSET would take rows from here.', tables: [vt(o.title, o.cols, setState(b, (_, i) => (i < 3 ? 'hit' : 'dim')))], code: o.line },
    ],
  }
}

export interface GroupOpts {
  title: string; cols: string[]; rows: Row[]; idKey: string
  groupBy: string; aggName: string; agg: (rows: Row[]) => Cell
  code: string; groupLine: [number, number]; selectLine: [number, number]
  having?: { test: (v: Cell) => boolean; line: [number, number]; label: string }
}
export function groupScene(o: GroupOpts): Scene {
  const keys = [...new Set(o.rows.map((r) => r[o.groupBy]))]
  const sorted = [...o.rows].sort((a, b) => keys.indexOf(a[o.groupBy]) - keys.indexOf(b[o.groupBy]))
  const base = vrows(sorted, o.cols, o.idKey)
  const gi = (r: VRow) => keys.indexOf(r.cells[o.cols.indexOf(o.groupBy)] as never)
  const colored = base.map((r) => ({ ...r, group: gi(r) }))
  const aggRows: VRow[] = keys.map((k, i) => ({
    id: `g${i}`, group: i, state: 'new' as RowState,
    cells: [k as Cell, o.agg(o.rows.filter((r) => r[o.groupBy] === k))],
  }))
  const steps: Step[] = [
    { caption: 'Start: all the detail rows.', tables: [vt(o.title, o.cols, vrows(o.rows, o.cols, o.idKey))] },
    { caption: `GROUP BY ${o.groupBy}: rows with the same ${o.groupBy} gather into one bucket (same color).`, tables: [vt(o.title, o.cols, colored)], code: o.groupLine },
    { caption: `Each bucket collapses into ONE row; the aggregate (${o.aggName}) is computed per bucket.`, tables: [vt('After GROUP BY', [o.groupBy, o.aggName], aggRows)], code: o.selectLine },
  ]
  if (o.having) {
    const h = aggRows.map((r) => ({ ...r, state: (o.having!.test(r.cells[1]) ? 'hit' : 'dim') as RowState }))
    steps.push({ caption: `HAVING ${o.having.label} filters the BUCKETS (after grouping).`, tables: [vt('After GROUP BY', [o.groupBy, o.aggName], h)], code: o.having.line })
    steps.push({ caption: 'Only buckets that pass HAVING remain.', tables: [vt('Result', [o.groupBy, o.aggName], h.filter((r) => r.state === 'hit'))], code: o.having.line })
  }
  return { code: o.code, steps }
}

export interface JoinOpts {
  left: { title: string; cols: string[]; rows: Row[]; id: string }
  right: { title: string; cols: string[]; rows: Row[]; id: string }
  on: (l: Row, r: Row) => boolean
  type: 'INNER' | 'LEFT' | 'RIGHT' | 'FULL' | 'CROSS'
  code: string; joinLine: [number, number]
}
export function joinScene(o: JoinOpts): Scene {
  const L = vrows(o.left.rows, o.left.cols, o.left.id, 'L')
  const R = vrows(o.right.rows, o.right.cols, o.right.id, 'R')
  const links: [string, string][] = []
  const lm = new Set<string>(), rm = new Set<string>()
  const out: VRow[] = []
  const lc = o.left.cols.length, rc = o.right.cols.length
  const nulls = (n: number) => Array<Cell>(n).fill(null)
  o.left.rows.forEach((l, i) => {
    o.right.rows.forEach((r, j) => {
      if (o.type === 'CROSS' || o.on(l, r)) {
        links.push([L[i].id, R[j].id]); lm.add(L[i].id); rm.add(R[j].id)
        out.push({ id: `${L[i].id}-${R[j].id}`, cells: [...L[i].cells, ...R[j].cells], state: 'new' })
      }
    })
  })
  if (o.type === 'LEFT' || o.type === 'FULL')
    L.forEach((l) => { if (!lm.has(l.id)) out.push({ id: `${l.id}-x`, cells: [...l.cells, ...nulls(rc)], state: 'warn' }) })
  if (o.type === 'RIGHT' || o.type === 'FULL')
    R.forEach((r) => { if (!rm.has(r.id)) out.push({ id: `x-${r.id}`, cells: [...nulls(lc), ...r.cells], state: 'warn' }) })
  const dimL = L.map((r) => ({ ...r, state: (lm.has(r.id) ? 'hit' : 'dim') as RowState }))
  const dimR = R.map((r) => ({ ...r, state: (rm.has(r.id) ? 'hit' : 'dim') as RowState }))
  const cap: Record<string, string> = {
    INNER: 'INNER JOIN keeps ONLY rows that found a partner. Lonely rows (faded) are dropped.',
    LEFT: 'LEFT JOIN keeps EVERY left row. Left rows with no partner get NULLs (amber).',
    RIGHT: 'RIGHT JOIN keeps EVERY right row. Right rows with no partner get NULLs (amber).',
    FULL: 'FULL JOIN keeps everything from both sides; missing partners become NULL (amber).',
    CROSS: 'CROSS JOIN pairs EVERY left row with EVERY right row (no ON condition).',
  }
  const steps: Step[] = [
      { caption: 'Two tables. A JOIN lines rows up using a matching rule (ON).', tables: [vt(o.left.title, o.left.cols, L), vt(o.right.title, o.right.cols, R)], code: [0, o.code.split('\n').length - 1] },
      { caption: o.type === 'CROSS' ? 'Every left row connects to every right row.' : 'Each left row looks for right rows where the ON rule is TRUE (lines appear).', tables: [vt(o.left.title, o.left.cols, L), vt(o.right.title, o.right.cols, R)], links, code: o.joinLine },
      { caption: 'Rows with a partner glow green. Rows without any partner fade.', tables: [vt(o.left.title, o.left.cols, dimL), vt(o.right.title, o.right.cols, dimR)], links, code: o.joinLine },
      { caption: cap[o.type], tables: [vt('Result', [...o.left.cols, ...o.right.cols], out)], code: o.joinLine },
  ]
  return { code: o.code, steps }
}

/** A conceptual flow animation: boxes light up one by one with a caption each. */
export function flowScene(nodes: string[], captions: string[], code?: string, lines?: ([number, number] | undefined)[]): Scene {
  return {
    code,
    steps: captions.map((caption, i) => ({
      caption, tables: [], flow: { nodes, active: Math.min(i, nodes.length - 1) }, code: lines?.[i],
    })),
  }
}

/** A hand-written table animation (for cases the builders do not cover). */
export const custom = (steps: Step[], code?: string): Scene => ({ code, steps })

/* ---------- Phase 2 builders ---------- */

/** A function runs on every row and fills a NEW column. */
export function computeScene(o: {
  title: string; cols: string[]; rows: Row[]; idKey: string; name: string
  fn: (r: Row, i: number) => Cell; code: string; line: [number, number]; note?: string
}): Scene {
  const base = vrows(o.rows, o.cols, o.idKey)
  const withCol = (fill: boolean, st?: RowState): VRow[] =>
    base.map((r, i) => ({ ...r, cells: [...r.cells, fill ? o.fn(o.rows[i], i) : '…'], state: st }))
  const cols = [...o.cols, o.name]
  return {
    code: o.code,
    steps: [
      { caption: `The input rows (${o.rows.length}).`, tables: [vt(o.title, o.cols, base)] },
      { caption: `${o.note ?? 'The expression is evaluated for EVERY row on its own.'}`, tables: [vt(o.title, cols, withCol(false))], code: o.line },
      { caption: `Each row now has its computed ${o.name}.`, tables: [vt('Result', cols, withCol(true, 'new'))], code: o.line },
    ],
  }
}

export interface WindowOpts {
  title: string; cols: string[]; rows: Row[]; idKey: string
  partitionBy?: string
  order: (a: Row, b: Row) => number
  name: string
  fn: (group: Row[], i: number) => Cell
  frame?: (i: number, len: number) => [number, number]
  code: string; line: [number, number]; frameLabel?: string
}
/** Window functions: partition -> order -> slide the frame row by row. */
export function windowScene(o: WindowOpts): Scene {
  const keys: unknown[] = []
  o.rows.forEach((r) => { const k = o.partitionBy ? r[o.partitionBy] : 'all'; if (!keys.includes(k)) keys.push(k) })
  const groups = keys.map((k) => o.rows.filter((r) => (o.partitionBy ? r[o.partitionBy] : 'all') === k).sort(o.order))
  type Item = { row: Row; gi: number; idx: number; val: Cell; frame: [number, number] }
  const flat: Item[] = []
  groups.forEach((g, gi) => g.forEach((row, idx) => flat.push({ row, gi, idx, val: o.fn(g, idx), frame: o.frame ? o.frame(idx, g.length) : [idx, idx] })))
  const cols = [...o.cols, o.name]
  const grp = o.partitionBy ? (gi: number) => gi : undefined
  const mk = (upTo: number, current: number): VRow[] =>
    flat.map((it, k) => {
      let state: RowState | undefined
      if (current >= 0) {
        const cur = flat[current]
        if (k === current) state = 'hit'
        else if (it.gi === cur.gi && it.idx >= cur.frame[0] && it.idx <= cur.frame[1]) state = 'new'
        else state = 'dim'
      }
      return { id: String(it.row[o.idKey]), group: grp?.(it.gi), state, cells: [...o.cols.map((c) => it.row[c] ?? null), k <= upTo ? it.val : '…'] }
    })
  const raw = vrows(o.rows, o.cols, o.idKey)
  const steps: Step[] = [
    { caption: 'Start: the detail rows. A window function will ADD a column without collapsing any row.', tables: [vt(o.title, o.cols, raw)] },
    { caption: o.partitionBy ? `PARTITION BY ${o.partitionBy}: rows are split into separate windows (one color each). Each window is calculated independently.` : 'No PARTITION BY: the whole table is ONE window.', tables: [vt(o.title, cols, flat.map((it) => ({ id: String(it.row[o.idKey]), group: grp?.(it.gi), cells: [...o.cols.map((c) => it.row[c] ?? null), '…'] })))], code: o.line },
    { caption: 'ORDER BY (inside OVER) sorts the rows inside each window.', tables: [vt(o.title, cols, mk(-1, -1))], code: o.line },
  ]
  const n = flat.length
  const picks = [...new Set([0, 1, 2, Math.floor(n / 2), n - 2, n - 1].filter((x) => x >= 0 && x < n))].sort((a, b) => a - b).slice(0, 6)
  picks.forEach((k) => {
    steps.push({
      caption: `Row ${flat[k].row[o.idKey]}: ${o.frameLabel ?? 'the window frame (purple) feeds the function'} → ${o.name} = ${flat[k].val === null ? 'NULL' : flat[k].val}.`,
      tables: [vt(o.title, cols, mk(k, k))], code: o.line,
    })
  })
  steps.push({ caption: `Done: every row keeps its detail AND gets ${o.name}.`, tables: [vt('Result', cols, mk(n, -1).map((r) => ({ ...r, state: 'new' as RowState })))], code: o.line })
  return { code: o.code, steps }
}

/** Recursive CTE / hierarchy: levels appear one by one. */
export function levelsScene(rows: Row[], idKey: string, parentKey: string, nameKey: string, code: string, lines: ([number, number] | undefined)[]): Scene {
  const level = new Map<unknown, number>()
  let frontier = rows.filter((r) => r[parentKey] === null)
  frontier.forEach((r) => level.set(r[idKey], 1))
  const by: Row[][] = [frontier]
  while (frontier.length) {
    const next = rows.filter((r) => r[parentKey] !== null && frontier.some((f) => f[idKey] === r[parentKey]))
    next.forEach((r) => level.set(r[idKey], by.length + 1))
    if (next.length) by.push(next)
    frontier = next
  }
  const cols = [nameKey, 'ManagerId', 'Level']
  const steps: Step[] = by.map((_lv, i) => ({
    caption: i === 0 ? 'ANCHOR member: the starting row(s) — people with no manager. Level 1.' : `RECURSIVE member, round ${i}: find everyone whose manager is in the previous level (green). Level ${i + 1}.`,
    tables: [vt('CTE result so far', cols, by.slice(0, i + 1).flatMap((g, gi) => g.map((r) => ({ id: String(r[idKey]), cells: [r[nameKey] ?? null, r[parentKey] ?? null, gi + 1] as Cell[], state: (gi === i ? 'new' : 'normal') as RowState }))))],
    code: lines[Math.min(i === 0 ? 0 : 1, lines.length - 1)],
  }))
  steps.push({ caption: 'No new rows found → recursion stops. UNION ALL gave us the whole tree.', tables: [vt('Final CTE result', cols, by.flat().map((r) => ({ id: String(r[idKey]), cells: [r[nameKey] ?? null, r[parentKey] ?? null, level.get(r[idKey]) as number] as Cell[], state: 'hit' as RowState })))], code: lines[lines.length - 1] })
  return { code, steps }
}
