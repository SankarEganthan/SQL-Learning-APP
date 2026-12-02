import type { PlanNode, Scene, Step, TimelineEvent, TreeNode, TreeSpec } from '../types'

const N = (label: string, state?: TreeNode['state']): TreeNode => ({ label, state })

/* ---------- B-tree: seek vs scan ---------- */
const leaves = ['1-3', '4-6', '7-9', '10-12']
const mid = ['1-6', '7-12']
const treeOf = (title: string, st: { root?: TreeNode['state']; mid?: (TreeNode['state'])[]; leaf?: (TreeNode['state'])[] }): TreeSpec => ({
  title,
  levels: [[N('1-12', st.root)], mid.map((m, i) => N(m, st.mid?.[i])), leaves.map((l, i) => N(l, st.leaf?.[i]))],
})

export function seekVsScan(code: string): Scene {
  const steps: (Omit<Step, 'tables'> & { tables?: Step['tables'] })[] = [
    { caption: 'An index is a balanced tree (B-tree) of pages. The ROOT points to INTERMEDIATE pages which point to LEAF pages that hold the rows. Our toy tree has 12 rows; a real million-row table has just 3–4 levels.', trees: [treeOf('Clustered index on ProdId', {})] },
    { caption: 'INDEX SEEK for ProdId = 8: start at the root…', trees: [treeOf('Clustered index on ProdId', { root: 'path' })], code: [0, 2] },
    { caption: '…root says "7–12 is on the right", go to that intermediate page…', trees: [treeOf('Clustered index on ProdId', { root: 'path', mid: ['dim', 'path'] })], code: [0, 2] },
    { caption: '…which points to the leaf page 7–9. Found row 8 after reading only 3 pages. 🎯', trees: [treeOf('Clustered index on ProdId', { root: 'path', mid: ['dim', 'path'], leaf: ['dim', 'dim', 'hit', 'dim'] })], code: [0, 2] },
    { caption: 'Now the alternative: INDEX/TABLE SCAN reads EVERY leaf page from the start (no filter on the key).', trees: [treeOf('Scan: read all leaves', { leaf: ['scan', undefined, undefined, undefined] })], code: [3, 5] },
    { caption: '…page after page…', trees: [treeOf('Scan: read all leaves', { leaf: ['scan', 'scan', 'scan', undefined] })], code: [3, 5] },
    { caption: 'All 4 leaf pages read. With 1,000,000 rows a seek still reads ~4 pages while a scan reads ~5,000 pages. THAT is why indexes matter.', trees: [treeOf('Scan: read all leaves', { leaf: ['scan', 'scan', 'scan', 'scan'] })], code: [3, 5] },
  ]
  return { code, steps: steps.map((x) => ({ ...x, tables: x.tables ?? [] })) }
}

export function keyLookupScene(code: string): Scene {
  const nc = (st: (TreeNode['state'])[]): TreeSpec => ({ title: 'Non-clustered index on CustId (leaf = CustId + row key)', levels: [[N('1-20')], [N('1-10'), N('11-20')], [N('1-5', st[0]), N('6-10', st[1]), N('11-15', st[2]), N('16-20', st[3])]] })
  const cl = (st: (TreeNode['state'])[]): TreeSpec => ({ title: 'Clustered index (leaf = the FULL rows)', levels: [[N('1-30')], [N('1-15', st[0]), N('16-30', st[1])], [N('1-8', st[2]), N('9-15', st[3]), N('16-23', st[4]), N('24-30', st[5])]] })
  const off = [undefined, undefined, undefined, undefined] as (TreeNode['state'])[]
  const offC = [undefined, undefined, undefined, undefined, undefined, undefined] as (TreeNode['state'])[]
  const raw: (Omit<Step, 'tables'> & { tables?: Step['tables'] })[] = [
      { caption: 'Two trees: the non-clustered index (small, only CustId + a pointer) and the clustered index (the real table, all columns).', trees: [nc(off), cl(offC)] },
      { caption: 'Query: WHERE CustId = 3 → SEEK in the non-clustered index finds the matching entries quickly.', trees: [{ ...nc(off), levels: [[N('1-20', 'path')], [N('1-10', 'path'), N('11-20', 'dim')], [N('1-5', 'hit'), N('6-10', 'dim'), N('11-15', 'dim'), N('16-20', 'dim')]] }, cl(offC)] },
      { caption: 'But we also SELECT Status, which is NOT in this index. Each matching entry needs a KEY LOOKUP: a jump into the clustered index to fetch the rest of the row.', trees: [nc(off), { ...cl(offC), levels: [[N('1-30', 'path')], [N('1-15', 'path'), N('16-30', 'dim')], [N('1-8', 'hit'), N('9-15', 'dim'), N('16-23', 'dim'), N('24-30', 'dim')]] }] },
      { caption: 'One lookup per matching row = random reads. 10,000 matches = 10,000 lookups! The optimizer may give up on the index and scan instead.', trees: [nc(off), cl(offC)] },
      { caption: 'FIX: a COVERING index — add Status with INCLUDE so the index leaf already has everything. No lookups needed.', trees: [{ title: 'IX (CustId) INCLUDE (Status) — covering', levels: [[N('1-20')], [N('1-10', 'path'), N('11-20', 'dim')], [N('1-5 +Status', 'hit'), N('6-10', 'dim'), N('11-15', 'dim'), N('16-20', 'dim')]] }] },
  ]
  return { code, steps: raw.map((x) => ({ ...x, tables: x.tables ?? [] })) }
}

/* ---------- Transactions: two sessions on a timeline ---------- */
export function timelineScene(lanes: string[], events: TimelineEvent[], captions: string[], code?: string, codeLines?: ([number, number] | undefined)[]): Scene {
  const max = Math.max(...events.map((e) => e.t))
  const ts = [...new Set(events.map((e) => e.t))].sort((a, b) => a - b)
  const steps: Step[] = ts.map((t, i) => ({
    caption: captions[i] ?? '',
    timeline: { lanes, events, upTo: t, max },
    tables: [],
    code: codeLines?.[i],
  }))
  return { code, steps }
}

/* ---------- Execution plan ---------- */
export function planScene(nodes: PlanNode[], captions: string[], code?: string): Scene {
  return { code, steps: nodes.map((_, i) => ({ caption: captions[i] ?? '', tables: [], plan: { nodes, active: i } })) }
}
