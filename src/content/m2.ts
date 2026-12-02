import type { Module, Scene } from '../types'
import { T, custom, flowScene, groupScene, vrows, vt } from './helpers'
import type { Row } from '../data/db'

const emps = T('hr.Employees')
const custs = T('shop.Customers')
const orders = T('shop.Orders')
const lines = T('shop.OrderLines').map((l) => ({ ...l, Key: `${l.OrderId}-${l.LineNo}` }))
const num = (v: unknown) => v as number
const d2 = (n: number) => (Math.round(n * 100) / 100).toFixed(2)
const res = (rows: Row[], cols: string[]) => ({ columns: cols, rows: rows.map((r) => cols.map((c) => r[c] ?? null)) })
const by = <K extends string>(rows: Row[], key: string) => {
  const m = new Map<unknown, Row[]>()
  rows.forEach((r) => m.set(r[key], [...(m.get(r[key]) ?? []), r]))
  return [...m.entries()] as [K | unknown, Row[]][]
}

/* ---------- scenes ---------- */
const aggScene: Scene = (() => {
  const sample = emps.filter((e) => [1, 2, 3, 4, 13, 14, 15].includes(num(e.EmpId)))
  const cols = ['Name', 'Salary']
  const base = vrows(sample, ['EmpId', ...cols].slice(1), 'EmpId')
  const vals = sample.map((e) => e.Salary).filter((s) => s !== null) as number[]
  const code = `SELECT COUNT(*)      AS Rows_,\n       COUNT(Salary) AS Known,\n       SUM(Salary)   AS Total,\n       AVG(Salary)   AS Average,\n       MAX(Salary)   AS Biggest\nFROM   hr.Employees;`
  return custom([
    { caption: `An aggregate squashes MANY rows into ONE value. Here are ${sample.length} employees.`, tables: [vt('hr.Employees (sample)', cols, base)] },
    { caption: `COUNT(*) counts ROWS = ${sample.length}. It does not care about NULLs.`, tables: [vt('hr.Employees (sample)', cols, base.map((r) => ({ ...r, state: 'hit' as const })))], code: [0, 0] },
    { caption: `COUNT(Salary) counts only NON-NULL salaries = ${vals.length}. NULL rows fade out.`, tables: [vt('hr.Employees (sample)', cols, base.map((r) => ({ ...r, state: r.cells[1] === null ? ('dim' as const) : ('hit' as const) })))], code: [1, 1] },
    { caption: `SUM / AVG / MAX also IGNORE NULL: SUM = ${vals.reduce((a, b) => a + b, 0)}, MAX = ${Math.max(...vals)}, AVG = SUM ÷ ${vals.length} (not ÷ ${sample.length}!).`, tables: [vt('One result row', ['Rows_', 'Known', 'Total', 'Average', 'Biggest'], [{ id: 'r', state: 'new', cells: [sample.length, vals.length, vals.reduce((a, b) => a + b, 0), d2(vals.reduce((a, b) => a + b, 0) / vals.length), Math.max(...vals)] }])], code: [2, 4] },
  ], code)
})()

const empGroup = groupScene({
  title: 'hr.Employees', cols: ['EmpId', 'Name', 'DeptId'], rows: emps.slice(0, 12), idKey: 'EmpId', groupBy: 'DeptId', aggName: 'Headcount',
  agg: (r) => r.length,
  code: `SELECT DeptId, COUNT(*) AS Headcount\nFROM   hr.Employees\nGROUP BY DeptId;`, groupLine: [2, 2], selectLine: [0, 0],
})
const havingScene = groupScene({
  title: 'shop.Customers', cols: ['CustId', 'Name', 'Country'], rows: custs, idKey: 'CustId', groupBy: 'Country', aggName: 'Customers',
  agg: (r) => r.length,
  code: `SELECT Country, COUNT(*) AS Customers\nFROM   shop.Customers\nGROUP BY Country\nHAVING COUNT(*) > 1;`, groupLine: [2, 2], selectLine: [0, 0],
  having: { test: (v) => num(v) > 1, line: [3, 3], label: 'COUNT(*) > 1' },
})
const orderFlow: Scene = flowScene(
  ['FROM', 'WHERE', 'GROUP BY', 'HAVING', 'SELECT', 'ORDER BY', 'TOP'],
  [
    'FROM / JOIN: first, SQL picks the tables and builds the big combined row set.',
    'WHERE: throw away individual rows that fail the test. (No aggregates allowed here — groups do not exist yet!)',
    'GROUP BY: gather the surviving rows into buckets.',
    'HAVING: now throw away whole buckets. Aggregates ARE allowed here.',
    'SELECT: only now are column aliases and expressions computed.',
    'ORDER BY: sort. This is the first place that can use SELECT aliases.',
    'TOP / OFFSET-FETCH: finally cut the list to the requested size.',
  ],
  `SELECT   DeptId, COUNT(*) AS Cnt\nFROM     hr.Employees\nWHERE    Salary > 50000\nGROUP BY DeptId\nHAVING   COUNT(*) > 2\nORDER BY Cnt DESC;`,
  [[1, 1], [2, 2], [3, 3], [4, 4], [0, 0], [5, 5], undefined],
)
const condAgg: Scene = (() => {
  const sample = orders.slice(0, 10)
  const code = `SELECT SUM(CASE WHEN Status = 'Delivered' THEN 1 ELSE 0 END) AS Delivered,\n       SUM(CASE WHEN Status = 'Pending'   THEN 1 ELSE 0 END) AS Pending\nFROM   shop.Orders;`
  const base = vrows(sample, ['OrderId', 'Status'], 'OrderId')
  return custom([
    { caption: 'Conditional aggregation = a pivot with CASE inside SUM.', tables: [vt('shop.Orders', ['OrderId', 'Status'], base)] },
    { caption: 'CASE turns each row into 1 or 0 for the "Delivered" counter.', tables: [vt('shop.Orders', ['OrderId', 'Status'], base.map((r) => ({ ...r, state: r.cells[1] === 'Delivered' ? ('hit' as const) : ('dim' as const) })))], code: [0, 0] },
    { caption: 'SUM adds the 1s → count of Delivered orders. Same trick with Pending.', tables: [vt('Result', ['Delivered', 'Pending'], [{ id: 'r', state: 'new', cells: [sample.filter((o) => o.Status === 'Delivered').length, sample.filter((o) => o.Status === 'Pending').length] }])], code: [0, 1] },
  ], code)
})()

/* ---------- exercises ---------- */
const E = (id: string, level: 'Easy' | 'Medium' | 'Hard', title: string, task: string, uses: string[], hints: string[], solution: string, explain: Scene, r: { columns: string[]; rows: (string | number | null)[][] }, note?: string) =>
  ({ id, title, level, task, uses, hints, solution, explain, ...r, note })

const salNonNull = emps.filter((e) => e.Salary !== null).map((e) => num(e.Salary))
const avgAll = salNonNull.reduce((a, b) => a + b, 0) / salNonNull.length

const lineRev = (l: Row) => num(l.Qty) * num(l.UnitPrice) * (1 - num(l.Discount))
const revByOrder = by(lines, 'OrderId').map(([id, ls]) => ({ OrderId: id as number, Revenue: ls.reduce((a, l) => a + lineRev(l), 0) }))

const ex2 = [
  E('2-1', 'Easy', 'Company salary facts', 'In ONE row show: number of employees (TotalEmployees), number with a known salary (WithSalary) and the average salary rounded to 2 decimals (AvgSalary).', ['hr.Employees'],
    ['COUNT(*) counts rows, COUNT(column) counts non-NULL values.', 'AVG ignores NULL automatically.', 'CAST(AVG(Salary) AS DECIMAL(10,2)) gives 2 decimals.'],
    `SELECT COUNT(*)      AS TotalEmployees,\n       COUNT(Salary) AS WithSalary,\n       CAST(AVG(Salary) AS DECIMAL(10,2)) AS AvgSalary\nFROM   hr.Employees;`, aggScene,
    res([{ TotalEmployees: emps.length, WithSalary: salNonNull.length, AvgSalary: d2(avgAll) }], ['TotalEmployees', 'WithSalary', 'AvgSalary'])),
  E('2-2', 'Easy', 'Headcount per department', 'How many employees are in each department? Show DeptId and Headcount, ordered by DeptId.', ['hr.Employees'],
    ['One output row per department → GROUP BY DeptId.', 'COUNT(*) per bucket.', 'ORDER BY DeptId at the end.'],
    `SELECT DeptId, COUNT(*) AS Headcount\nFROM   hr.Employees\nGROUP BY DeptId\nORDER BY DeptId;`, empGroup,
    res(by(emps, 'DeptId').map(([k, r]) => ({ DeptId: k as number, Headcount: r.length })).sort((a, b) => a.DeptId - b.DeptId), ['DeptId', 'Headcount'])),
  E('2-3', 'Easy', 'Orders per status', 'Count orders for each Status. Show Status and OrderCount, most common first (ties: Status A→Z).', ['shop.Orders'],
    ['GROUP BY Status.', 'COUNT(*) AS OrderCount.', 'ORDER BY OrderCount DESC, Status.'],
    `SELECT Status, COUNT(*) AS OrderCount\nFROM   shop.Orders\nGROUP BY Status\nORDER BY OrderCount DESC, Status;`,
    groupScene({ title: 'shop.Orders', cols: ['OrderId', 'Status'], rows: orders.slice(0, 12), idKey: 'OrderId', groupBy: 'Status', aggName: 'OrderCount', agg: (r) => r.length, code: `SELECT Status, COUNT(*) AS OrderCount\nFROM   shop.Orders\nGROUP BY Status\nORDER BY OrderCount DESC, Status;`, groupLine: [2, 2], selectLine: [0, 0] }),
    res(by(orders, 'Status').map(([k, r]) => ({ Status: k as string, OrderCount: r.length })).sort((a, b) => b.OrderCount - a.OrderCount || a.Status.localeCompare(b.Status)), ['Status', 'OrderCount'])),
  E('2-4', 'Medium', 'Countries with several customers', 'Which countries have MORE than one customer? Show Country, Customers; biggest first, ties A→Z.', ['shop.Customers'],
    ['Filtering buckets by their size needs HAVING, not WHERE.', 'HAVING COUNT(*) > 1', 'ORDER BY Customers DESC, Country.'],
    `SELECT Country, COUNT(*) AS Customers\nFROM   shop.Customers\nGROUP BY Country\nHAVING COUNT(*) > 1\nORDER BY Customers DESC, Country;`, havingScene,
    res(by(custs, 'Country').map(([k, r]) => ({ Country: k as string, Customers: r.length })).filter((x) => x.Customers > 1).sort((a, b) => b.Customers - a.Customers || a.Country.localeCompare(b.Country)), ['Country', 'Customers'])),
  E('2-5', 'Medium', 'Best-selling products by quantity', 'Show the 5 products with the highest TOTAL quantity sold (from order lines). Columns ProdId, TotalQty. Ties: lower ProdId first.', ['shop.OrderLines'],
    ['Group the order lines by ProdId.', 'SUM(Qty) per bucket.', 'TOP (5) with ORDER BY TotalQty DESC, ProdId.'],
    `SELECT TOP (5) ProdId, SUM(Qty) AS TotalQty\nFROM   shop.OrderLines\nGROUP BY ProdId\nORDER BY TotalQty DESC, ProdId;`,
    groupScene({ title: 'shop.OrderLines', cols: ['OrderId', 'ProdId', 'Qty'], rows: lines.slice(0, 12), idKey: 'Key', groupBy: 'ProdId', aggName: 'TotalQty', agg: (r) => r.reduce((a, x) => a + num(x.Qty), 0), code: `SELECT TOP (5) ProdId, SUM(Qty) AS TotalQty\nFROM   shop.OrderLines\nGROUP BY ProdId\nORDER BY TotalQty DESC, ProdId;`, groupLine: [2, 2], selectLine: [0, 0] }),
    res(by(lines, 'ProdId').map(([k, r]) => ({ ProdId: k as number, TotalQty: r.reduce((a, x) => a + num(x.Qty), 0) })).sort((a, b) => b.TotalQty - a.TotalQty || a.ProdId - b.ProdId).slice(0, 5), ['ProdId', 'TotalQty']),
    'Heads-up: the animation uses the first 12 lines only, to keep it readable. Your query uses all 60 lines.'),
  E('2-6', 'Medium', 'Average salary of bigger departments', 'For departments with at least 3 employees, show DeptId, Headcount and AvgSalary (2 decimals). Order by DeptId.', ['hr.Employees'],
    ['Group by DeptId.', 'HAVING COUNT(*) >= 3 (count ALL employees, even NULL salary).', 'CAST(AVG(Salary) AS DECIMAL(10,2)).'],
    `SELECT DeptId,\n       COUNT(*) AS Headcount,\n       CAST(AVG(Salary) AS DECIMAL(10,2)) AS AvgSalary\nFROM   hr.Employees\nGROUP BY DeptId\nHAVING COUNT(*) >= 3\nORDER BY DeptId;`,
    groupScene({ title: 'hr.Employees', cols: ['EmpId', 'DeptId', 'Salary'], rows: emps, idKey: 'EmpId', groupBy: 'DeptId', aggName: 'Headcount', agg: (r) => r.length, code: `SELECT DeptId, COUNT(*) AS Headcount\nFROM   hr.Employees\nGROUP BY DeptId\nHAVING COUNT(*) >= 3;`, groupLine: [2, 2], selectLine: [0, 0], having: { test: (v) => num(v) >= 3, line: [3, 3], label: 'COUNT(*) >= 3' } }),
    res(by(emps, 'DeptId').map(([k, r]) => { const s = r.filter((e) => e.Salary !== null).map((e) => num(e.Salary)); return { DeptId: k as number, Headcount: r.length, AvgSalary: d2(s.reduce((a, b) => a + b, 0) / s.length) } }).filter((x) => x.Headcount >= 3).sort((a, b) => a.DeptId - b.DeptId), ['DeptId', 'Headcount', 'AvgSalary']),
    'Finance has 3 people but only 2 known salaries — AVG divides by 2.'),
  E('2-7', 'Hard', 'Big orders', 'Compute revenue per order = SUM(Qty * UnitPrice * (1 - Discount)) from order lines. Show OrderId and Revenue (2 decimals) only for orders above 2000. Highest first.', ['shop.OrderLines'],
    ['Group by OrderId.', 'The expression goes INSIDE SUM(...).', 'HAVING SUM(...) > 2000, and CAST the output to DECIMAL(12,2).'],
    `SELECT OrderId,\n       CAST(SUM(Qty * UnitPrice * (1 - Discount)) AS DECIMAL(12,2)) AS Revenue\nFROM   shop.OrderLines\nGROUP BY OrderId\nHAVING SUM(Qty * UnitPrice * (1 - Discount)) > 2000\nORDER BY Revenue DESC;`,
    groupScene({ title: 'shop.OrderLines', cols: ['OrderId', 'LineNo', 'Qty', 'UnitPrice'], rows: lines.slice(0, 10), idKey: 'Key', groupBy: 'OrderId', aggName: 'Revenue', agg: (r) => d2(r.reduce((a, l) => a + lineRev(l), 0)), code: `SELECT OrderId, SUM(...) AS Revenue\nFROM   shop.OrderLines\nGROUP BY OrderId\nHAVING SUM(...) > 2000;`, groupLine: [2, 2], selectLine: [0, 0], having: { test: (v) => parseFloat(String(v)) > 2000, line: [3, 3], label: 'SUM(...) > 2000' } }),
    res(revByOrder.filter((x) => x.Revenue > 2000).sort((a, b) => b.Revenue - a.Revenue || a.OrderId - b.OrderId).map((x) => ({ OrderId: x.OrderId, Revenue: d2(x.Revenue) })), ['OrderId', 'Revenue']),
    'Animation shows the first 10 lines only. Ties (same revenue) would be ordered arbitrarily — add OrderId as a tiebreaker if you need certainty.'),
  E('2-8', 'Hard', 'Known vs unknown salaries per department', 'For every department that has employees show DeptId, Employees (COUNT of rows) and WithSalary (COUNT of non-NULL salaries). Order by DeptId.', ['hr.Employees'],
    ['COUNT(*) and COUNT(Salary) behave differently with NULL.', 'Group by DeptId.', 'One department has a difference between the two numbers.'],
    `SELECT DeptId,\n       COUNT(*)      AS Employees,\n       COUNT(Salary) AS WithSalary\nFROM   hr.Employees\nGROUP BY DeptId\nORDER BY DeptId;`, aggScene,
    res(by(emps, 'DeptId').map(([k, r]) => ({ DeptId: k as number, Employees: r.length, WithSalary: r.filter((e) => e.Salary !== null).length })).sort((a, b) => a.DeptId - b.DeptId), ['DeptId', 'Employees', 'WithSalary'])),
]

/* ---------- interview ---------- */
const mkQ = (id: string, level: 'Junior' | 'Mid' | 'Senior', q: string, short: string, deep: string[], scene: Scene, mistakes: string[], followups: string[]) => ({ id, level, q, short, deep, scene, mistakes, followups })
const interview2 = [
  mkQ('2-1', 'Junior', 'What is the difference between WHERE and HAVING?',
    'WHERE filters individual rows BEFORE grouping; HAVING filters groups AFTER aggregation. Aggregates are allowed in HAVING, not in WHERE.',
    ['Filter early with WHERE whenever you can — it reduces rows before the expensive grouping.', 'A condition on a non-aggregated column usually belongs in WHERE (the optimizer may push it down, but be explicit).', 'HAVING without GROUP BY treats the whole table as one group.'],
    havingScene, ['Putting row filters in HAVING.', 'Using aggregates in WHERE (error).'], ['Can you use HAVING without GROUP BY?']),
  mkQ('2-2', 'Junior', 'COUNT(*) vs COUNT(column) vs COUNT(DISTINCT column)?',
    'COUNT(*) counts all rows. COUNT(col) counts rows where col is not NULL. COUNT(DISTINCT col) counts distinct non-NULL values.',
    ['COUNT(1) and COUNT(*) are identical in SQL Server — no performance difference.', 'COUNT_BIG returns BIGINT for results above 2.1 billion.', 'COUNT(DISTINCT) is more expensive (needs sorting/hashing); APPROX_COUNT_DISTINCT is a fast estimate (2019+).'],
    aggScene, ['Believing COUNT(1) is faster than COUNT(*).', 'Forgetting COUNT(col) skips NULLs.'], ['What if the count exceeds INT range?']),
  mkQ('2-3', 'Mid', 'Describe the logical query processing order of a SELECT statement.',
    'FROM/JOIN → WHERE → GROUP BY → HAVING → SELECT → DISTINCT → ORDER BY → TOP/OFFSET. It is the logical order, not necessarily the physical execution order chosen by the optimizer.',
    ['This explains why you cannot use a SELECT alias in WHERE, GROUP BY or HAVING but can in ORDER BY.', 'Window functions are evaluated at the SELECT step, so they can only appear in SELECT and ORDER BY.', 'The optimizer may reorder operations as long as the result is identical.'],
    orderFlow, ['Using a column alias in WHERE.', 'Thinking the optimizer physically follows the logical order.'], ['Why can ORDER BY use an alias?', 'Where do window functions fit?']),
  mkQ('2-4', 'Mid', 'Why do all non-aggregated SELECT columns have to appear in GROUP BY?',
    'After grouping there is only one row per bucket. A column that is not in GROUP BY and not aggregated has many possible values in that bucket, so SQL cannot pick one.',
    ['Fix by adding it to GROUP BY (changes the buckets), aggregating it (MIN/MAX), or using a window function if you need detail rows too.', 'Functionally dependent columns (e.g. a column determined by the primary key) are still required in GROUP BY in SQL Server.'],
    empGroup, ['Adding every column to GROUP BY just to silence the error (changes the meaning).'], ['How do you keep detail rows AND show a group total?']),
  mkQ('2-5', 'Mid', 'DISTINCT vs GROUP BY — are they the same?',
    'For simply removing duplicates they produce the same result and usually the same plan. GROUP BY is needed when you aggregate; DISTINCT is clearer when you only deduplicate.',
    ['DISTINCT applies to the whole select list, not just the first column.', 'DISTINCT is often a smell for a bad join that creates duplicates — fix the join instead of masking it.'],
    custom([
      { caption: 'Same rows in…', tables: [vt('shop.Customers', ['Name', 'Country'], vrows(custs.slice(0, 6), ['Name', 'Country'], 'CustId'))] },
      { caption: 'DISTINCT Country and GROUP BY Country both give one row per country.', tables: [vt('Result', ['Country'], [...new Set(custs.slice(0, 6).map((c) => c.Country))].map((c) => ({ id: String(c), cells: [c as string], state: 'new' as const })))] },
    ], `SELECT DISTINCT Country FROM shop.Customers;\nSELECT Country FROM shop.Customers GROUP BY Country;`),
    ['Using DISTINCT to hide duplicate-producing joins.'], ['When is DISTINCT hiding a bug?']),
  mkQ('2-6', 'Mid', 'How do aggregates treat NULL? What does AVG do with NULL values?',
    'SUM, AVG, MIN, MAX and COUNT(col) ignore NULLs. AVG = SUM of non-NULLs ÷ COUNT of non-NULLs. If all values are NULL, they return NULL (COUNT returns 0).',
    ['To treat NULL as 0 in an average use AVG(ISNULL(col, 0)) — that changes the meaning, so be sure it is what the business wants.', 'SUM over zero rows returns NULL, not 0 — wrap with ISNULL/COALESCE.'],
    aggScene, ['Assuming NULL counts as 0 in AVG.'], ['What does SUM return for an empty set?']),
  mkQ('2-7', 'Senior', 'How do you pivot rows into columns without PIVOT? (conditional aggregation)',
    'Use SUM(CASE WHEN … THEN 1/value ELSE 0 END) per output column together with GROUP BY. It is portable, flexible and often as fast as PIVOT.',
    ['PIVOT needs the column list known up front (dynamic SQL otherwise); conditional aggregation has the same limit but is easier to read and to add extra logic.', 'COUNT(CASE WHEN … THEN 1 END) also works because COUNT ignores the NULLs produced by a missing ELSE.', 'FILTER (WHERE …) exists in PostgreSQL but NOT in SQL Server — CASE is the way.'],
    condAgg, ['Using separate subqueries per column (many scans).'], ['Write a monthly sales matrix with one column per month.']),
] as Module['interview']

export const m2: Module = {
  id: 'm2', title: 'Aggregation & Grouping', emoji: '📊', color: '#ec4899',
  blurb: 'COUNT/SUM/AVG, GROUP BY, HAVING and the logical order SQL really follows.',
  lessons: [
    {
      id: '2-1', title: 'Aggregate functions', emoji: '🧮',
      analogy: { title: 'A blender for rows', text: 'Aggregates blend many rows into ONE value: how many (COUNT), the total (SUM), the middle (AVG), the smallest/largest (MIN/MAX). Empty spots (NULL) are simply skipped, like air in the blender.' },
      sections: [{ heading: 'Many rows in, one row out', text: 'Step through and watch NULL get ignored.', scene: aggScene }],
      remember: ['COUNT(*) counts rows. COUNT(col) counts non-NULL.', 'SUM, AVG, MIN, MAX ignore NULL.', 'AVG = SUM ÷ number of NON-NULL values.'],
      quiz: [
        { q: '3 rows: 10, 20, NULL. AVG = ?', options: ['10', '15', '30'], answer: 1, why: '(10+20) ÷ 2 non-NULL values = 15.' },
        { q: 'COUNT(*) vs COUNT(Salary) on 20 employees, 1 NULL salary?', options: ['20 and 20', '20 and 19', '19 and 19'], answer: 1, why: 'COUNT(*) counts rows; COUNT(col) skips NULL.' },
      ],
    },
    {
      id: '2-2', title: 'GROUP BY', emoji: '🗂️',
      analogy: { title: 'Sorting laundry into baskets', text: 'GROUP BY puts rows into baskets (one per value). Then each basket is summarized into one row — "3 shirts, 2 socks".' },
      sections: [{ heading: 'Rows gather into buckets, then collapse', text: 'Same color = same department.', scene: empGroup }, { heading: 'Conditional aggregation (pivot trick)', text: 'CASE inside SUM lets you make several counters in one pass.', scene: condAgg }],
      remember: ['GROUP BY = one output row per distinct value.', 'Every SELECT column is either in GROUP BY or inside an aggregate.', 'CASE inside SUM = count by condition.'],
      quiz: [
        { q: 'You GROUP BY DeptId. Can you SELECT Name?', options: ['Yes', 'No, unless aggregated or grouped'], answer: 1, why: 'A bucket has many names, SQL cannot choose one.' },
      ],
    },
    {
      id: '2-3', title: 'HAVING vs WHERE', emoji: '🚦',
      analogy: { title: 'Two security gates', text: 'WHERE is the gate for individual people entering. HAVING is the gate for whole groups after they formed: "only groups bigger than 1 may pass".' },
      sections: [{ heading: 'HAVING filters the buckets', text: 'Countries with more than one customer.', scene: havingScene }],
      remember: ['WHERE = rows, before grouping.', 'HAVING = groups, after grouping.', 'Only HAVING may use aggregates.'],
      quiz: [{ q: 'Filter "groups with COUNT(*) > 1" uses…', options: ['WHERE', 'HAVING'], answer: 1, why: 'Aggregates exist only after GROUP BY, so HAVING.' }],
    },
    {
      id: '2-4', title: 'The logical processing order', emoji: '🧭',
      analogy: { title: 'A recipe is read in a different order than it is cooked', text: 'You WRITE SELECT first, but SQL THINKS in this order: FROM → WHERE → GROUP BY → HAVING → SELECT → ORDER BY → TOP. This one idea explains many errors.' },
      sections: [{ heading: 'Follow the flow', text: 'Press play; each box lights up as SQL reaches it.', scene: orderFlow }],
      remember: ['FROM → WHERE → GROUP BY → HAVING → SELECT → ORDER BY → TOP.', 'Aliases born in SELECT are visible only from ORDER BY onward.', 'WHERE cannot see aggregates (groups do not exist yet).'],
      quiz: [{ q: 'Can WHERE use an alias defined in SELECT?', options: ['Yes', 'No'], answer: 1, why: 'WHERE runs before SELECT, so the alias does not exist yet.' }],
    },
  ],
  exercises: ex2,
  interview: interview2,
  cheat: [
    { title: 'Aggregates', code: 'COUNT(*)  COUNT(col)  COUNT(DISTINCT col)  SUM  AVG  MIN  MAX' },
    { title: 'GROUP BY + HAVING', code: 'SELECT DeptId, COUNT(*) AS Cnt\nFROM hr.Employees\nWHERE Salary > 50000      -- rows\nGROUP BY DeptId\nHAVING COUNT(*) > 2;     -- groups' },
    { title: 'Logical order', code: 'FROM -> WHERE -> GROUP BY -> HAVING -> SELECT -> DISTINCT -> ORDER BY -> TOP' },
    { title: 'Conditional counts', code: "SUM(CASE WHEN Status = 'Pending' THEN 1 ELSE 0 END)" },
  ],
}
