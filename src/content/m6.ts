import type { Module, Scene } from '../types'
import { T, custom, flowScene, vrows, vt, windowScene } from './helpers'
import { E, Q, cmpS, d1, d2, grid, groupBy, num } from './kit'
import type { Row } from '../data/db'

const emps = T('hr.Employees')
const orders = T('shop.Orders')
const payments = T('shop.Payments')

const days = (a: unknown, b: unknown) => Math.round((Date.parse(String(b)) - Date.parse(String(a))) / 864e5)
const bySalaryDesc = (a: Row, b: Row) => (b.Salary === null ? -1 : a.Salary === null ? 1 : num(b.Salary) - num(a.Salary)) || num(a.EmpId) - num(b.EmpId)

/* ---------- scenes (sample = first 10 employees: depts 1 and 2) ---------- */
const sample = emps.slice(0, 10)
const eCols = ['EmpId', 'Name', 'DeptId', 'Salary']
const sumOver = windowScene({ title: 'hr.Employees', cols: eCols, rows: sample, idKey: 'EmpId', partitionBy: 'DeptId', order: (a, b) => num(a.EmpId) - num(b.EmpId), name: 'DeptTotal', fn: (g) => g.reduce((s, r) => s + num(r.Salary), 0), frame: (_i, len) => [0, len - 1], frameLabel: 'the frame is the WHOLE department (purple)',
  code: `SELECT EmpId, Name, DeptId, Salary,\n       SUM(Salary) OVER (PARTITION BY DeptId) AS DeptTotal\nFROM   hr.Employees;`, line: [1, 1] })
const rowNumScene = windowScene({ title: 'hr.Employees', cols: eCols, rows: sample, idKey: 'EmpId', partitionBy: 'DeptId', order: bySalaryDesc, name: 'RowNum', fn: (_g, i) => i + 1,
  code: `SELECT EmpId, Name, DeptId, Salary,\n       ROW_NUMBER() OVER (PARTITION BY DeptId\n                          ORDER BY Salary DESC, EmpId) AS RowNum\nFROM   hr.Employees;`, line: [1, 3] })
const rank = (g: Row[], i: number, dense: boolean) => { const v = g[i].Salary; const higher = g.filter((r) => num(r.Salary) > num(v)).map((r) => r.Salary); return 1 + (dense ? new Set(higher).size : higher.length) }
const rankScene = windowScene({ title: 'hr.Employees', cols: ['EmpId', 'Name', 'Salary'], rows: sample.slice(0, 5), idKey: 'EmpId', order: bySalaryDesc, name: 'Rank', fn: (g, i) => rank(g, i, false), frameLabel: 'ties share a rank and leave a gap',
  code: `SELECT Name, Salary,\n       RANK() OVER (ORDER BY Salary DESC) AS Rank\nFROM   hr.Employees;`, line: [1, 1] })
const denseScene = windowScene({ title: 'hr.Employees', cols: ['EmpId', 'Name', 'Salary'], rows: sample.slice(0, 5), idKey: 'EmpId', order: bySalaryDesc, name: 'DenseRank', fn: (g, i) => rank(g, i, true), frameLabel: 'ties share a rank, NO gap',
  code: `SELECT Name, Salary,\n       DENSE_RANK() OVER (ORDER BY Salary DESC) AS DenseRank\nFROM   hr.Employees;`, line: [1, 1] })
const o123 = orders.filter((o) => num(o.CustId) <= 3).slice(0, 8)
const lagScene = windowScene({ title: 'shop.Orders', cols: ['OrderId', 'CustId', 'OrderDate'], rows: o123, idKey: 'OrderId', partitionBy: 'CustId', order: (a, b) => cmpS(a.OrderDate, b.OrderDate), name: 'PrevDate', fn: (g, i) => (i > 0 ? (g[i - 1].OrderDate as string) : null), frame: (i) => (i > 0 ? [i - 1, i - 1] : [0, 0]), frameLabel: 'LAG looks one row back (purple)',
  code: `SELECT OrderId, CustId, OrderDate,\n       LAG(OrderDate) OVER (PARTITION BY CustId\n                            ORDER BY OrderDate) AS PrevDate\nFROM   shop.Orders;`, line: [1, 3] })
const pay8 = [...payments].sort((a, b) => cmpS(a.PaidAt, b.PaidAt) || num(a.PaymentId) - num(b.PaymentId)).slice(0, 8)
const runScene = windowScene({ title: 'shop.Payments', cols: ['PaymentId', 'PaidAt', 'Amount'], rows: pay8, idKey: 'PaymentId', order: (a, b) => num(a.PaymentId) - num(b.PaymentId), name: 'Running', fn: (g, i) => d2(g.slice(0, i + 1).reduce((s, r) => s + num(r.Amount), 0)), frame: (i) => [0, i], frameLabel: 'frame = from the first row up to this row',
  code: `SELECT PaymentId, PaidAt, Amount,\n       SUM(Amount) OVER (ORDER BY PaidAt, PaymentId\n                         ROWS BETWEEN UNBOUNDED PRECEDING\n                              AND CURRENT ROW) AS Running\nFROM   shop.Payments;`, line: [1, 4] })
const movScene = windowScene({ title: 'shop.Payments', cols: ['PaymentId', 'Amount'], rows: pay8, idKey: 'PaymentId', order: (a, b) => num(a.PaymentId) - num(b.PaymentId), name: 'Avg3', fn: (g, i) => { const w = g.slice(Math.max(0, i - 2), i + 1); return d2(w.reduce((s, r) => s + num(r.Amount), 0) / w.length) }, frame: (i) => [Math.max(0, i - 2), i], frameLabel: 'frame = this row and the 2 before it',
  code: `SELECT PaymentId, Amount,\n       AVG(Amount) OVER (ORDER BY PaymentId\n                         ROWS BETWEEN 2 PRECEDING\n                              AND CURRENT ROW) AS Avg3\nFROM   shop.Payments;`, line: [1, 4] })

const vsGroup: Scene = (() => {
  const s = sample.slice(0, 6)
  const base = vrows(s, ['Name', 'DeptId', 'Salary'], 'EmpId')
  const tot = (d: unknown) => s.filter((r) => r.DeptId === d).reduce((a, r) => a + num(r.Salary), 0)
  return custom([
    { caption: 'Six employees in two departments.', tables: [vt('hr.Employees', ['Name', 'DeptId', 'Salary'], base)] },
    { caption: 'GROUP BY collapses: one row per department. Employee names are LOST.', tables: [vt('GROUP BY DeptId', ['DeptId', 'Total'], [...new Set(s.map((r) => r.DeptId))].map((d, i) => ({ id: String(d), group: i, state: 'new' as const, cells: [d as number, tot(d)] })))], code: [0, 2] },
    { caption: 'A WINDOW function keeps all 6 rows and adds the department total next to each.', tables: [vt('SUM() OVER (PARTITION BY DeptId)', ['Name', 'DeptId', 'Salary', 'DeptTotal'], s.map((r) => ({ id: String(r.EmpId), state: 'new' as const, group: [...new Set(s.map((x) => x.DeptId))].indexOf(r.DeptId), cells: [r.Name, r.DeptId, r.Salary, tot(r.DeptId)] as (string | number | null)[] })))], code: [4, 5] },
  ], `SELECT DeptId, SUM(Salary) AS Total FROM hr.Employees GROUP BY DeptId;   -- collapses\nSELECT Name, DeptId, Salary,\n       SUM(Salary) OVER (PARTITION BY DeptId) AS DeptTotal     -- keeps rows\nFROM hr.Employees;`)
})()

const ranksCompare: Scene = custom([
  { caption: 'Imagine (made-up example) three people tie for 2nd place on salary. See how each function numbers them.', tables: [vt('Salary DESC', ['Name', 'Salary', 'ROW_NUMBER', 'RANK', 'DENSE_RANK'], [
    { id: '1', cells: ['Asha', 150000, 1, 1, 1] }, { id: '2', cells: ['Ben', 120000, 2, 2, 2], state: 'hit' }, { id: '3', cells: ['Chloe', 120000, 3, 2, 2], state: 'hit' }, { id: '4', cells: ['Dev', 120000, 4, 2, 2], state: 'hit' }, { id: '5', cells: ['Elena', 70000, 5, 5, 3], state: 'warn' }])] },
  { caption: 'ROW_NUMBER never repeats (arbitrary among ties!). RANK repeats and SKIPS (2,2,2,5). DENSE_RANK repeats and does NOT skip (2,2,2,3).', tables: [vt('Remember', ['Function', 'Ties', 'Gaps after ties'], [{ id: 'a', cells: ['ROW_NUMBER', 'unique numbers', 'n/a'] }, { id: 'b', cells: ['RANK', 'same rank', 'YES'], state: 'warn' }, { id: 'c', cells: ['DENSE_RANK', 'same rank', 'NO'], state: 'hit' }])] },
])

const framesScene: Scene = custom([
  { caption: 'Same data (note the TIE on 20). Running total with ROWS vs the DEFAULT frame (RANGE).', tables: [vt('Running SUM(x) ORDER BY x', ['x', 'ROWS …CURRENT ROW', 'default (RANGE)'], [
    { id: '1', cells: [10, 10, 10] }, { id: '2', cells: [20, 30, 50], state: 'warn' }, { id: '3', cells: [20, 50, 50], state: 'warn' }, { id: '4', cells: [30, 80, 80] }])] },
  { caption: 'RANGE treats tied rows as one "peer group": both 20s see 50. ROWS counts physical rows: 30 then 50. Also, RANGE is slower (spools to disk). ALWAYS write ROWS explicitly for running totals.', tables: [] , flow: { nodes: ['ORDER BY only', '= RANGE default', 'peers share value', 'use ROWS'], active: 3 } },
], `SUM(x) OVER (ORDER BY x)                                   -- RANGE (default!)\nSUM(x) OVER (ORDER BY x ROWS UNBOUNDED PRECEDING)          -- physical rows`)

const topNScene: Scene = flowScene(
  ['CTE: ROW_NUMBER', 'rn <= 2', 'Result'],
  ['Number the employees inside each department by salary (rn = 1 is the top earner).', 'A window function cannot go in WHERE, so we filter on rn in the OUTER query.', 'Top 2 per department.'],
  `WITH r AS (\n  SELECT DeptId, Name, Salary,\n         ROW_NUMBER() OVER (PARTITION BY DeptId ORDER BY Salary DESC, EmpId) AS rn\n  FROM   hr.Employees\n)\nSELECT DeptId, Name, Salary FROM r WHERE rn <= 2;`,
  [[1, 4], [6, 6], [6, 6]],
)

const noWhere: Scene = flowScene(
  ['FROM', 'WHERE', 'GROUP BY', 'HAVING', 'WINDOW (SELECT)', 'ORDER BY'],
  ['Rows are read.', 'WHERE runs HERE — window values do not exist yet, so you cannot filter on them.', 'GROUP BY…', 'HAVING…', 'Window functions are computed here, in the SELECT step.', 'ORDER BY can use them. To filter on a window result: wrap in a CTE/subquery.'],
)

const pocIndex: Scene = custom([
  { caption: 'A window function must first SORT rows by (PARTITION BY columns, then ORDER BY columns).', tables: [vt('Plan operators', ['Step', 'Cost'], [{ id: '1', cells: ['Table scan', 'medium'] }, { id: '2', cells: ['Sort by DeptId, Salary DESC', 'HIGH (memory grant, spills)'], state: 'warn' }, { id: '3', cells: ['Segment → Sequence Project', 'cheap'] }])] },
  { caption: 'A "POC" index (Partition, Order, Covering) delivers rows already sorted, so the Sort operator disappears.', tables: [vt('With index (DeptId, Salary DESC) INCLUDE (Name)', ['Step', 'Cost'], [{ id: '1', cells: ['Index scan (already ordered)', 'low'], state: 'hit' }, { id: '2', cells: ['Sort', 'GONE'], state: 'dim' }, { id: '3', cells: ['Segment → Sequence Project', 'cheap'] }])] },
], `CREATE INDEX IX_Emp_Dept_Salary\n  ON hr.Employees (DeptId, Salary DESC)\n  INCLUDE (Name);`)

/* ---------- expected results ---------- */
const ranked = (rows: Row[], pk: string, ord: (a: Row, b: Row) => number) => groupBy(rows, pk).flatMap(([, g]) => [...g].sort(ord).map((r, i) => ({ ...r, rn: i + 1 }) as Row & { rn: number }))
const s2 = (v: unknown) => (v === null ? null : d2(num(v)))
const pays = [...payments].sort((a, b) => cmpS(a.PaidAt, b.PaidAt) || num(a.PaymentId) - num(b.PaymentId))
const cents = (v: unknown) => Math.round(num(v) * 100)
const withSal = emps.filter((e) => e.Salary !== null).sort((a, b) => num(b.Salary) - num(a.Salary) || cmpS(a.Name, b.Name))
const lastOrders = groupBy(orders, 'CustId').map(([k, os]) => { const l = [...os].sort((a, b) => cmpS(b.OrderDate, a.OrderDate) || num(b.OrderId) - num(a.OrderId))[0]; return [num(k), num(l.OrderId), l.OrderDate as string] }).sort((a, b) => num(a[0]) - num(b[0]))
const sup = emps.filter((e) => num(e.DeptId) === 5).sort((a, b) => num(b.Salary) - num(a.Salary) || cmpS(a.Name, b.Name))
const supTotal = sup.reduce((a, e) => a + num(e.Salary), 0)

const ex6 = [
  E('6-1', 'Easy', 'Number employees inside each department', 'Number the employees of each department from highest to lowest salary (ties: lower EmpId first). Columns DeptId, Name, Salary, RowNum. Order by DeptId, RowNum.', ['hr.Employees'],
    ['ROW_NUMBER() OVER (PARTITION BY … ORDER BY …)', 'PARTITION BY DeptId restarts the numbering for each department.', 'ORDER BY Salary DESC, EmpId inside OVER; NULL salaries sort last in DESC.'],
    `SELECT DeptId, Name, Salary,\n       ROW_NUMBER() OVER (PARTITION BY DeptId\n                          ORDER BY Salary DESC, EmpId) AS RowNum\nFROM   hr.Employees\nORDER BY DeptId, RowNum;`, rowNumScene,
    grid(['DeptId', 'Name', 'Salary', 'RowNum'], ranked(emps, 'DeptId', bySalaryDesc).sort((a, b) => num(a.DeptId) - num(b.DeptId) || a.rn - b.rn).map((r) => [num(r.DeptId), r.Name as string, s2(r.Salary), r.rn])), 'Animation uses the first 10 employees only.'),
  E('6-2', 'Easy', 'RANK vs DENSE_RANK', 'For employees with a KNOWN salary, show Name, Salary, Rnk (RANK by salary DESC) and DenseRnk (DENSE_RANK). Order by Salary DESC, Name.', ['hr.Employees'],
    ['Both use OVER (ORDER BY Salary DESC).', 'Filter out NULL salaries with WHERE Salary IS NOT NULL.', 'Look at how ties (95000, 80000, 52000) behave.'],
    `SELECT Name, Salary,\n       RANK()       OVER (ORDER BY Salary DESC) AS Rnk,\n       DENSE_RANK() OVER (ORDER BY Salary DESC) AS DenseRnk\nFROM   hr.Employees\nWHERE  Salary IS NOT NULL\nORDER BY Salary DESC, Name;`, ranksCompare,
    grid(['Name', 'Salary', 'Rnk', 'DenseRnk'], withSal.map((e) => [e.Name as string, s2(e.Salary), 1 + withSal.filter((x) => num(x.Salary) > num(e.Salary)).length, 1 + new Set(withSal.filter((x) => num(x.Salary) > num(e.Salary)).map((x) => x.Salary)).size]))),
  E('6-3', 'Medium', 'Top 2 earners per department', 'Show the 2 highest-paid employees in each department (ties: lower EmpId first): DeptId, Name, Salary. Order by DeptId, then salary rank.', ['hr.Employees'],
    ['A window function cannot be used in WHERE.', 'Compute ROW_NUMBER in a CTE, then filter rn <= 2.', 'Same PARTITION BY / ORDER BY as the numbering exercise.'],
    `WITH r AS (\n  SELECT DeptId, Name, Salary,\n         ROW_NUMBER() OVER (PARTITION BY DeptId\n                            ORDER BY Salary DESC, EmpId) AS rn\n  FROM   hr.Employees\n)\nSELECT DeptId, Name, Salary\nFROM   r\nWHERE  rn <= 2\nORDER BY DeptId, rn;`, topNScene,
    grid(['DeptId', 'Name', 'Salary'], ranked(emps, 'DeptId', bySalaryDesc).filter((r) => r.rn <= 2).sort((a, b) => num(a.DeptId) - num(b.DeptId) || a.rn - b.rn).map((r) => [num(r.DeptId), r.Name as string, s2(r.Salary)]))),
  E('6-4', 'Medium', 'Share of department payroll', 'For department 5 only, show Name, Salary and PctOfDept = 100 * Salary / department total, rounded to 1 decimal (DECIMAL(5,1)). Order by Salary DESC, Name.', ['hr.Employees'],
    ['SUM(Salary) OVER (PARTITION BY DeptId) gives the department total on every row.', 'Filter DeptId = 5 in WHERE (WHERE runs before windows).', 'CAST(100.0 * Salary / SUM(Salary) OVER (…) AS DECIMAL(5,1))'],
    `SELECT Name, Salary,\n       CAST(100.0 * Salary / SUM(Salary) OVER (PARTITION BY DeptId) AS DECIMAL(5,1)) AS PctOfDept\nFROM   hr.Employees\nWHERE  DeptId = 5\nORDER BY Salary DESC, Name;`, sumOver,
    grid(['Name', 'Salary', 'PctOfDept'], sup.map((e) => [e.Name as string, s2(e.Salary), d1((100 * num(e.Salary)) / supTotal)])), 'Animation shows SUM OVER on departments 1 and 2 (first 10 employees).'),
  E('6-5', 'Medium', 'Days since the previous order', 'For customers 1, 2 and 3 show CustId, OrderId, OrderDate and DaysSincePrev = days since that customer\'s previous order (NULL for the first). Order by CustId, OrderDate, OrderId.', ['shop.Orders'],
    ['LAG(OrderDate) OVER (PARTITION BY CustId ORDER BY OrderDate, OrderId)', 'DATEDIFF(DAY, previous, current)', 'DATEDIFF with a NULL previous date returns NULL.'],
    `SELECT CustId, OrderId, OrderDate,\n       DATEDIFF(DAY,\n                LAG(OrderDate) OVER (PARTITION BY CustId ORDER BY OrderDate, OrderId),\n                OrderDate) AS DaysSincePrev\nFROM   shop.Orders\nWHERE  CustId IN (1, 2, 3)\nORDER BY CustId, OrderDate, OrderId;`, lagScene,
    grid(['CustId', 'OrderId', 'OrderDate', 'DaysSincePrev'], groupBy(orders.filter((o) => [1, 2, 3].includes(num(o.CustId))), 'CustId').flatMap(([, g]) => [...g].sort((a, b) => cmpS(a.OrderDate, b.OrderDate) || num(a.OrderId) - num(b.OrderId)).map((o, i, arr) => [num(o.CustId), num(o.OrderId), o.OrderDate as string, i === 0 ? null : days(arr[i - 1].OrderDate, o.OrderDate)])).sort((a, b) => num(a[0]) - num(b[0]))),
    'Animation uses the first 8 orders of customers 1–3.'),
  E('6-6', 'Hard', 'Running total of payments', 'List payments in date order (PaidAt, then PaymentId) with PaymentId, PaidAt, Amount and RunningTotal (cumulative sum). Use an explicit ROWS frame.', ['shop.Payments'],
    ['SUM(Amount) OVER (ORDER BY PaidAt, PaymentId ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)', 'Without ROWS the default is RANGE (slower, ties behave differently).', 'Add ORDER BY PaidAt, PaymentId at the end too.'],
    `SELECT PaymentId, PaidAt, Amount,\n       SUM(Amount) OVER (ORDER BY PaidAt, PaymentId\n                         ROWS BETWEEN UNBOUNDED PRECEDING\n                              AND CURRENT ROW) AS RunningTotal\nFROM   shop.Payments\nORDER BY PaidAt, PaymentId;`, runScene,
    grid(['PaymentId', 'PaidAt', 'Amount', 'RunningTotal'], pays.map((p, i) => [num(p.PaymentId), p.PaidAt as string, d2(num(p.Amount)), ((pays.slice(0, i + 1).reduce((s, x) => s + cents(x.Amount), 0)) / 100).toFixed(2)])), 'Animation shows the first 8 payments.'),
  E('6-7', 'Hard', 'Moving average of 3 payments', 'For each payment (ordered by PaidAt, PaymentId) show PaymentId, Amount and Avg3 = average of this payment and the two before it (2 decimals, DECIMAL(12,2)). Early rows average whatever is available.', ['shop.Payments'],
    ['Frame: ROWS BETWEEN 2 PRECEDING AND CURRENT ROW.', 'AVG(Amount) OVER (…)', 'CAST(… AS DECIMAL(12,2)).'],
    `SELECT PaymentId, Amount,\n       CAST(AVG(Amount) OVER (ORDER BY PaidAt, PaymentId\n                              ROWS BETWEEN 2 PRECEDING AND CURRENT ROW)\n            AS DECIMAL(12,2)) AS Avg3\nFROM   shop.Payments\nORDER BY PaidAt, PaymentId;`, movScene,
    grid(['PaymentId', 'Amount', 'Avg3'], pays.map((p, i) => { const w = pays.slice(Math.max(0, i - 2), i + 1); const sum = w.reduce((s, x) => s + cents(x.Amount), 0); return [num(p.PaymentId), d2(num(p.Amount)), (Math.round(sum / w.length) / 100).toFixed(2)] })), 'Animation shows the first 8 payments.'),
  E('6-8', 'Hard', 'Most recent order per customer', 'Return each customer\'s most recent order (latest OrderDate, tie → higher OrderId): CustId, OrderId, OrderDate. Order by CustId.', ['shop.Orders'],
    ['Number each customer\'s orders newest-first: ROW_NUMBER() OVER (PARTITION BY CustId ORDER BY OrderDate DESC, OrderId DESC).', 'Keep rn = 1 (filter in the outer query).', 'This is the "latest row per group" pattern.'],
    `WITH r AS (\n  SELECT CustId, OrderId, OrderDate,\n         ROW_NUMBER() OVER (PARTITION BY CustId\n                            ORDER BY OrderDate DESC, OrderId DESC) AS rn\n  FROM   shop.Orders\n)\nSELECT CustId, OrderId, OrderDate\nFROM   r\nWHERE  rn = 1\nORDER BY CustId;`, topNScene,
    grid(['CustId', 'OrderId', 'OrderDate'], lastOrders)),
]

const interview6 = [
  Q('6-1', 'Junior', 'How is a window function different from GROUP BY?',
    'GROUP BY collapses rows into one per group. A window function (OVER) computes a value across a set of rows but KEEPS every detail row, so you can show detail and aggregate side by side.',
    ['Window functions can mix partitions: per-department total AND company-wide total in the same query.', 'They are evaluated after WHERE/GROUP BY/HAVING, in the SELECT step.', 'Aggregates inside OVER can also be ranking, offset (LAG/LEAD) and distribution (NTILE, PERCENT_RANK) functions.'],
    vsGroup, ['Writing a self-join or correlated subquery when a window function is simpler and faster.'], ['Show employee salary and % of company total in one query.']),
  Q('6-2', 'Mid', 'ROW_NUMBER vs RANK vs DENSE_RANK?',
    'ROW_NUMBER gives unique sequential numbers (ties broken arbitrarily). RANK gives ties the same number and skips the following numbers. DENSE_RANK gives ties the same number without gaps. NTILE(n) splits into n buckets.',
    ['Make ROW_NUMBER deterministic by adding a unique tiebreaker to ORDER BY.', 'Use DENSE_RANK for "Nth highest salary" questions (2nd distinct highest = DENSE_RANK = 2).', 'RANK/DENSE_RANK require ORDER BY; ROW_NUMBER does too (PARTITION BY is optional for all).'],
    ranksCompare, ['Using ROW_NUMBER for "second highest salary" when ties exist.'], ['Find the 3rd highest distinct salary per department.']),
  Q('6-3', 'Mid', 'Why can\'t I use a window function in WHERE, and what do I do instead?',
    'WHERE is evaluated before the SELECT step where window functions are computed. Put the window function in a CTE or derived table and filter in the outer query.',
    ['Same reason you cannot use a SELECT alias in WHERE (logical processing order).', 'QUALIFY (Snowflake, BigQuery) does this in one step — SQL Server has no QUALIFY.', 'Window functions are allowed only in SELECT and ORDER BY.'],
    noWhere, ['Trying WHERE ROW_NUMBER() OVER (…) = 1.'], ['Rewrite top-N per group without a CTE.']),
  Q('6-4', 'Senior', 'ROWS vs RANGE frames — what is the default and why does it matter?',
    'With ORDER BY and no frame, the default is RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW: tied ORDER BY values are peers and all share the same running value. ROWS counts physical rows. RANGE is also much slower (on-disk spool). Always specify ROWS for running totals.',
    ['Unique ORDER BY key → both give the same answer, but RANGE is still slower.', 'Without ORDER BY the frame is the whole partition.', 'LAST_VALUE with the default frame often returns the current row — a classic bug; extend the frame to UNBOUNDED FOLLOWING.', 'RANGE with offsets (e.g. 7 PRECEDING) works only on a single numeric/date ORDER BY.'],
    framesScene, ['Running totals with the default RANGE frame and duplicate dates.'], ['Why does LAST_VALUE return the current row?']),
  Q('6-5', 'Mid', 'How do you get the top N rows per group?',
    'ROW_NUMBER() (or RANK/DENSE_RANK) partitioned by the group, ordered by the metric, then filter rn <= N in an outer query; or CROSS APPLY (SELECT TOP (N) …). Choose RANK/DENSE_RANK if ties must all be included.',
    ['APPLY can be faster when the group table is small and the detail table has a good index (seek per group).', 'ROW_NUMBER approach scans/sorts everything once — better when most groups are needed.', 'Always add a tiebreaker for deterministic results.'],
    topNScene, ['Using TOP in a subquery without correlation.'], ['Compare ROW_NUMBER and APPLY performance.']),
  Q('6-6', 'Senior', 'A query with ROW_NUMBER() OVER (PARTITION BY … ORDER BY …) is slow. What do you check?',
    'Look at the plan for a Sort (often with a spill to tempdb). Create a POC index — Partition columns, then Order columns, with needed Columns INCLUDEd — so rows arrive pre-sorted and the Sort disappears. Also reduce rows early with WHERE and select fewer columns.',
    ['Sort memory grants that are too small spill to disk (warning in the plan).', 'Batch-mode on rowstore (SQL Server 2019+) speeds up window aggregates.', 'Columnstore indexes improve window functions on large analytical tables.'],
    pocIndex, ['Adding indexes only on the WHERE column and ignoring PARTITION/ORDER BY.'], ['What is a spill and how do you detect it?']),
  Q('6-7', 'Mid', 'What do LAG and LEAD do? Give a use case.',
    'LAG(col, n, default) reads a value from n rows BEFORE the current row; LEAD reads from n rows AFTER, within the partition/order. Use cases: change since previous period, gaps between events, detecting status changes.',
    ['Default offset is 1; third argument sets a value instead of NULL at the edges.', 'Replaces self-joins on "row number + 1" and is much faster.', 'Combine with CASE to flag when the value changed.'],
    lagScene, ['Forgetting ORDER BY inside OVER (it is required).'], ['Find customers whose order gap exceeded 30 days.']),
] as Module['interview']

export const m6: Module = {
  id: 'm6', title: 'Window Functions', emoji: '🔭', color: '#a855f7',
  blurb: 'OVER, PARTITION BY, ranking, LAG/LEAD, running totals and frames — a senior favorite.',
  lessons: [
    { id: '6-1', title: 'OVER & PARTITION BY', emoji: '🔭',
      analogy: { title: 'Looking through a window at your neighbours', text: 'Each row looks through a window at some other rows (its department, the rows before it …), calculates something, and writes the answer next to itself. No row leaves the room.' },
      sections: [{ heading: 'Window vs GROUP BY', text: 'GROUP BY collapses; windows keep every row.', scene: vsGroup }, { heading: 'SUM() OVER (PARTITION BY …)', text: 'Colors are partitions. The purple frame is what the function sees.', scene: sumOver }],
      remember: ['OVER makes an aggregate a window function.', 'PARTITION BY = separate windows (like GROUP BY, without collapsing).', 'Windows run in the SELECT step, after WHERE.'],
      quiz: [{ q: 'Does a window function reduce the number of rows?', options: ['Yes', 'No'], answer: 1, why: 'It adds a column and keeps every row.' }] },
    { id: '6-2', title: 'ROW_NUMBER, RANK, DENSE_RANK', emoji: '🏅',
      analogy: { title: 'Race results', text: 'ROW_NUMBER: strict finishing order, even if two runners tied (someone gets 2nd, someone 3rd). RANK: two runners tied for 2nd both get "2nd" and nobody gets 3rd. DENSE_RANK: both get 2nd, next is 3rd.' },
      sections: [{ heading: 'Numbering inside departments', text: 'Watch numbering restart in every partition.', scene: rowNumScene }, { heading: 'How ties behave', text: 'Same salary → same rank?', scene: ranksCompare }, { heading: 'RANK animated', text: 'RANK leaves gaps.', scene: rankScene }, { heading: 'DENSE_RANK animated', text: 'DENSE_RANK has no gaps.', scene: denseScene }],
      remember: ['ROW_NUMBER = unique 1,2,3…', 'RANK = ties share, then GAP.', 'DENSE_RANK = ties share, NO gap.'],
      quiz: [{ q: 'Salaries 100, 90, 90, 80 — DENSE_RANK of 80?', options: ['3', '4'], answer: 0, why: 'Dense rank: 1, 2, 2, 3 — no gaps.' }] },
    { id: '6-3', title: 'LAG & LEAD', emoji: '⏪',
      analogy: { title: 'Peeking at the previous page', text: 'LAG lets a row peek at the row BEFORE it; LEAD at the row AFTER. Handy for "how much did it change since last time?".' },
      sections: [{ heading: 'LAG shows the previous order date', text: 'The purple row is the one LAG reads.', scene: lagScene }],
      remember: ['LAG = previous row, LEAD = next row.', 'ORDER BY inside OVER is required.', 'The first row has no previous → NULL (or your default).'],
      quiz: [{ q: 'LAG of the very first row in a partition is…', options: ['0', 'NULL', 'an error'], answer: 1, why: 'There is no previous row, so NULL (unless a default is given).' }] },
    { id: '6-4', title: 'Running totals & frames', emoji: '📈',
      analogy: { title: 'A snowball rolling downhill', text: 'A running total grows as it rolls: each row adds itself to everything before. The FRAME says how far back the snowball reaches.' },
      sections: [{ heading: 'Running total', text: 'Frame = first row up to the current row.', scene: runScene }, { heading: 'Moving average', text: 'Frame = current + 2 previous rows.', scene: movScene }, { heading: 'ROWS vs RANGE', text: 'Ties change everything.', scene: framesScene }],
      remember: ['Running total = SUM() OVER (ORDER BY … ROWS UNBOUNDED PRECEDING).', 'Always write ROWS (default RANGE is slower and tie-aware).', 'Frame = the rows the function can see for the current row.'],
      quiz: [{ q: 'Safer frame for running totals?', options: ['ROWS', 'RANGE'], answer: 0, why: 'ROWS is physical and faster; RANGE merges ties.' }] },
  ],
  exercises: ex6,
  interview: interview6,
  cheat: [
    { title: 'Ranking', code: 'ROW_NUMBER() OVER (PARTITION BY g ORDER BY v DESC, id)\nRANK()       OVER (ORDER BY v DESC)\nDENSE_RANK() OVER (ORDER BY v DESC)\nNTILE(4)     OVER (ORDER BY v)' },
    { title: 'Aggregate window', code: 'SUM(x) OVER (PARTITION BY g)            -- total per group\n100.0*x / SUM(x) OVER ()                -- % of grand total' },
    { title: 'LAG / LEAD', code: 'LAG(x, 1, 0)  OVER (PARTITION BY g ORDER BY d)\nLEAD(x)       OVER (PARTITION BY g ORDER BY d)' },
    { title: 'Running total / moving avg', code: 'SUM(x) OVER (ORDER BY d ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)\nAVG(x) OVER (ORDER BY d ROWS BETWEEN 2 PRECEDING AND CURRENT ROW)' },
    { title: 'Top-N per group', code: 'WITH r AS (SELECT *, ROW_NUMBER() OVER (PARTITION BY g ORDER BY v DESC) rn FROM t)\nSELECT * FROM r WHERE rn <= 3;' },
  ],
}
