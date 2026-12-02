import type { Module, Scene, VRow } from '../types'
import { T, custom, flowScene, levelsScene, vt } from './helpers'
import { E, Q, cmpS, d2, grid, groupBy, num } from './kit'

const emps = T('hr.Employees')
const depts = T('hr.Departments')
const custs = T('shop.Customers')
const orders = T('shop.Orders')
const lines = T('shop.OrderLines')

const rev = (l: Record<string, unknown>) => num(l.Qty) * num(l.UnitPrice) * (1 - num(l.Discount))
const orderRev = groupBy(lines, 'OrderId').map(([k, ls]) => ({ OrderId: k as number, Revenue: ls.reduce((a, l) => a + rev(l), 0) })).sort((a, b) => a.OrderId - b.OrderId)
const avgRev = orderRev.reduce((a, o) => a + o.Revenue, 0) / orderRev.length

/* ---------- scenes ---------- */
const cteCode = `WITH OrderRevenue AS (\n    SELECT OrderId, SUM(Qty * UnitPrice * (1 - Discount)) AS Revenue\n    FROM   shop.OrderLines\n    GROUP BY OrderId\n)\nSELECT OrderId, Revenue\nFROM   OrderRevenue\nWHERE  Revenue > (SELECT AVG(Revenue) FROM OrderRevenue);`
const cteScene: Scene = (() => {
  const s = orderRev.slice(0, 7)
  const rows: VRow[] = s.map((o) => ({ id: String(o.OrderId), cells: [o.OrderId, d2(o.Revenue)] }))
  const a = s.reduce((x, o) => x + o.Revenue, 0) / s.length
  return custom([
    { caption: 'Step 1: the CTE "OrderRevenue" is defined first — a named, temporary result you can use like a table. (Showing 7 orders.)', tables: [vt('OrderRevenue (CTE)', ['OrderId', 'Revenue'], rows)], code: [0, 4] },
    { caption: `Step 2: the main query reads from the CTE. The average of these rows is ${d2(a)}.`, tables: [vt('OrderRevenue (CTE)', ['OrderId', 'Revenue'], rows)], code: [5, 7] },
    { caption: 'Step 3: rows above the average win (green).', tables: [vt('OrderRevenue (CTE)', ['OrderId', 'Revenue'], rows.map((r, i) => ({ ...r, state: s[i].Revenue > a ? ('hit' as const) : ('dim' as const) })))], code: [7, 7] },
  ], cteCode)
})()

const multiCte: Scene = flowScene(
  ['Customers', 'CTE: OrderCounts', 'CTE: BigBuyers', 'Final SELECT'],
  ['Start from the base tables.', 'First CTE: count orders per customer.', 'Second CTE reads the FIRST one — CTEs can build on each other (separate them with commas).', 'The final query uses the last CTE.'],
  `WITH OrderCounts AS (\n    SELECT CustId, COUNT(*) AS Orders\n    FROM shop.Orders GROUP BY CustId\n),\nBigBuyers AS (\n    SELECT CustId FROM OrderCounts WHERE Orders >= 2\n)\nSELECT c.Name\nFROM   shop.Customers c JOIN BigBuyers b ON b.CustId = c.CustId;`,
  [[0, 0], [1, 3], [4, 6], [7, 8]],
)

const numbersScene: Scene = (() => {
  const code = `WITH Nums AS (\n    SELECT 1 AS n              -- anchor\n    UNION ALL\n    SELECT n + 1 FROM Nums     -- recursive part\n    WHERE n < 5                -- stop condition\n)\nSELECT n FROM Nums;`
  const rows = (k: number, cur: number): VRow[] => Array.from({ length: k }, (_, i) => ({ id: String(i + 1), cells: [i + 1], state: i + 1 === cur ? ('new' as const) : ('normal' as const) }))
  return custom([
    { caption: 'ANCHOR runs once: n = 1.', tables: [vt('Nums', ['n'], rows(1, 1))], code: [1, 1] },
    { caption: 'RECURSIVE part takes the newest row (1) and adds 1 → 2.', tables: [vt('Nums', ['n'], rows(2, 2))], code: [3, 4] },
    { caption: 'Again: 2 → 3, then 3 → 4 …', tables: [vt('Nums', ['n'], rows(4, 4))], code: [3, 4] },
    { caption: 'n = 5 is produced; now WHERE n < 5 fails for the next round → no new row → STOP.', tables: [vt('Nums', ['n'], rows(5, 5))], code: [4, 4] },
  ], code)
})()

const orgScene = levelsScene(emps, 'EmpId', 'ManagerId', 'Name',
  `WITH Org AS (\n    SELECT EmpId, Name, ManagerId, 1 AS Level\n    FROM   hr.Employees WHERE ManagerId IS NULL\n    UNION ALL\n    SELECT e.EmpId, e.Name, e.ManagerId, o.Level + 1\n    FROM   hr.Employees e JOIN Org o ON e.ManagerId = o.EmpId\n)\nSELECT Name, Level FROM Org;`,
  [[1, 2], [4, 5], [7, 7]])

const topPerDept = depts.map((d) => {
  const es = emps.filter((e) => e.DeptId === d.DeptId).sort((a, b) => (b.Salary === null ? -1 : a.Salary === null ? 1 : num(b.Salary) - num(a.Salary)) || num(a.EmpId) - num(b.EmpId))
  return { d, top: es[0] }
})
const applyScene: Scene = (() => {
  const L = depts.map((d) => ({ id: 'D' + d.DeptId, cells: [d.DeptId, d.DeptName] as (string | number | null)[] }))
  const R = topPerDept.filter((x) => x.top).map((x) => ({ id: 'E' + x.top.EmpId, cells: [x.top.Name, x.top.Salary] as (string | number | null)[] }))
  const links = topPerDept.filter((x) => x.top).map((x) => ['D' + x.d.DeptId, 'E' + x.top.EmpId] as [string, string])
  return custom([
    { caption: 'For EACH department row, APPLY runs a small inner query (the "top 1 earner"). Think: a for-each loop that may use the outer row.', tables: [vt('hr.Departments', ['DeptId', 'DeptName'], L)], code: [1, 6] },
    { caption: 'Each department gets its own top earner (lines).', tables: [vt('hr.Departments', ['DeptId', 'DeptName'], L), vt('Inner query result', ['Name', 'Salary'], R)], links, code: [1, 6] },
    { caption: 'CROSS APPLY drops departments where the inner query returns NOTHING (Legal). OUTER APPLY would keep Legal with NULLs.', tables: [vt('hr.Departments', ['DeptId', 'DeptName'], L.map((r) => ({ ...r, state: links.some(([a]) => a === r.id) ? ('hit' as const) : ('warn' as const) })))], code: [1, 1] },
  ], `SELECT d.DeptName, t.Name, t.Salary\nFROM   hr.Departments AS d\nCROSS APPLY (SELECT TOP (1) e.Name, e.Salary\n             FROM   hr.Employees AS e\n             WHERE  e.DeptId = d.DeptId\n             ORDER BY e.Salary DESC, e.EmpId) AS t\nORDER BY d.DeptName;`)
})()

const cteCompare: Scene = custom([
  { caption: 'Pick the right tool for a temporary result:', tables: [vt('Temporary result options', ['Option', 'Stored?', 'Indexes', 'Reusable in batch', 'Best for'], [
    { id: '1', cells: ['Subquery / derived table', 'no (inlined)', '-', 'no', 'one-off logic'], state: 'normal' },
    { id: '2', cells: ['CTE', 'no (inlined)', '-', 'one statement', 'readability, recursion'], state: 'hit' },
    { id: '3', cells: ['#Temp table', 'tempdb', 'yes + statistics', 'yes', 'big/reused intermediates'], state: 'new' },
    { id: '4', cells: ['@Table variable', 'tempdb', 'limited', 'yes', 'tiny row counts'], state: 'warn' }])] },
])

const cteUpdate: Scene = flowScene(
  ['CTE with ROW_NUMBER', 'Keep rn = 1', 'DELETE rn > 1'],
  ['Number the duplicates inside each group: the first gets 1, copies get 2, 3 …', 'The row we keep has rn = 1.', 'DELETE through the CTE removes only the extra copies from the real table.'],
  `WITH d AS (\n  SELECT *, ROW_NUMBER() OVER (PARTITION BY Email ORDER BY CustId) AS rn\n  FROM   shop.Customers\n)\nDELETE FROM d WHERE rn > 1;`,
  [[1, 3], [1, 3], [4, 4]],
)

const outerApply: Scene = (() => {
  const sel = custs.filter((c) => num(c.CustId) <= 5)
  const last = (id: unknown) => orders.filter((o) => o.CustId === id).sort((a, b) => cmpS(b.OrderDate, a.OrderDate))[0]
  const L = sel.map((c) => ({ id: 'C' + c.CustId, cells: [c.CustId, c.Name] as (string | number | null)[] }))
  const R = sel.map((c) => { const o = last(c.CustId); return { id: 'O' + c.CustId, cells: [o ? o.OrderDate : null] as (string | number | null)[], state: o ? ('new' as const) : ('warn' as const) } })
  return custom([
    { caption: 'OUTER APPLY = LEFT JOIN with a per-row inner query: it keeps every customer, even when the inner query returns nothing (NULL).', tables: [vt('shop.Customers', ['CustId', 'Name'], L), vt('Latest order (inner)', ['OrderDate'], R)], links: sel.filter((c) => last(c.CustId)).map((c) => ['C' + c.CustId, 'O' + c.CustId] as [string, string]), code: [1, 5] },
  ], `SELECT c.CustId, c.Name, x.OrderDate AS LastOrderDate\nFROM   shop.Customers AS c\nOUTER APPLY (SELECT TOP (1) o.OrderDate\n             FROM   shop.Orders AS o\n             WHERE  o.CustId = c.CustId\n             ORDER BY o.OrderDate DESC) AS x\nWHERE  c.CustId <= 5;`)
})()

/* ---------- expected ---------- */
const levelOf = new Map<number, number>()
const calc = (id: number): number => { if (levelOf.has(id)) return levelOf.get(id)!; const e = emps.find((x) => num(x.EmpId) === id)!; const l = e.ManagerId === null ? 1 : calc(num(e.ManagerId)) + 1; levelOf.set(id, l); return l }
emps.forEach((e) => calc(num(e.EmpId)))
const underFarid = (root: number): number => emps.filter((e) => e.ManagerId === root).reduce((a, e) => a + 1 + underFarid(num(e.EmpId)), 0)
const orderCounts = groupBy(orders, 'CustId').map(([k, os]) => ({ CustId: k as number, n: os.length }))

const ex5 = [
  E('5-1', 'Easy', 'Orders above average revenue', 'With a CTE that computes revenue per order (SUM(Qty*UnitPrice*(1-Discount))), list orders whose revenue is ABOVE the average order revenue. Columns OrderId, Revenue (2 decimals). Order by OrderId.', ['shop.OrderLines'],
    ['WITH name AS ( SELECT … ) SELECT … FROM name', 'Average of the CTE: (SELECT AVG(Revenue) FROM name)', 'CAST(Revenue AS DECIMAL(12,2)) in the final select.'],
    `WITH OrderRevenue AS (\n    SELECT OrderId, SUM(Qty * UnitPrice * (1 - Discount)) AS Revenue\n    FROM   shop.OrderLines\n    GROUP BY OrderId\n)\nSELECT OrderId, CAST(Revenue AS DECIMAL(12,2)) AS Revenue\nFROM   OrderRevenue\nWHERE  Revenue > (SELECT AVG(Revenue) FROM OrderRevenue)\nORDER BY OrderId;`, cteScene,
    grid(['OrderId', 'Revenue'], orderRev.filter((o) => o.Revenue > avgRev).map((o) => [o.OrderId, d2(o.Revenue)])), 'The animation shows 7 orders only to keep it readable.'),
  E('5-2', 'Easy', 'Repeat customers', 'Using a CTE, find customers with 2 or more orders. Show Name and OrderCount ordered by OrderCount DESC, Name.', ['shop.Customers', 'shop.Orders'],
    ['CTE 1: COUNT orders per CustId.', 'Join the CTE to Customers.', 'Filter OrderCount >= 2.'],
    `WITH OrderCounts AS (\n    SELECT CustId, COUNT(*) AS OrderCount\n    FROM   shop.Orders\n    GROUP BY CustId\n)\nSELECT c.Name, oc.OrderCount\nFROM   OrderCounts AS oc\nJOIN   shop.Customers AS c ON c.CustId = oc.CustId\nWHERE  oc.OrderCount >= 2\nORDER BY oc.OrderCount DESC, c.Name;`, multiCte,
    grid(['Name', 'OrderCount'], orderCounts.filter((o) => o.n >= 2).map((o) => [custs.find((c) => num(c.CustId) === o.CustId)!.Name as string, o.n]).sort((a, b) => num(b[1]) - num(a[1]) || cmpS(a[0], b[0])))),
  E('5-3', 'Easy', 'Count to 10', 'Use a recursive CTE to return the numbers 1 to 10 in a column called n.', [],
    ['Anchor: SELECT 1.', 'Recursive part: SELECT n + 1 FROM the CTE itself.', 'Stop with WHERE n < 10 in the recursive part.'],
    `WITH Nums AS (\n    SELECT 1 AS n\n    UNION ALL\n    SELECT n + 1 FROM Nums WHERE n < 10\n)\nSELECT n FROM Nums;`, numbersScene,
    grid(['n'], Array.from({ length: 10 }, (_, i) => [i + 1]))),
  E('5-4', 'Medium', 'Org chart levels', 'Show every employee with their Level in the hierarchy (the top boss = 1). Columns Name, Level. Order by Level, Name.', ['hr.Employees'],
    ['Anchor: employees with ManagerId IS NULL, Level 1.', 'Recursive: join employees to the CTE on e.ManagerId = cte.EmpId and add 1.', 'UNION ALL connects the two parts.'],
    `WITH Org AS (\n    SELECT EmpId, Name, 1 AS Level\n    FROM   hr.Employees\n    WHERE  ManagerId IS NULL\n    UNION ALL\n    SELECT e.EmpId, e.Name, o.Level + 1\n    FROM   hr.Employees AS e\n    JOIN   Org AS o ON e.ManagerId = o.EmpId\n)\nSELECT Name, Level\nFROM   Org\nORDER BY Level, Name;`, orgScene,
    grid(['Name', 'Level'], emps.map((e) => [e.Name as string, levelOf.get(num(e.EmpId))!]).sort((a, b) => num(a[1]) - num(b[1]) || cmpS(a[0], b[0])))),
  E('5-5', 'Medium', 'Everyone under Farid', 'How many people report to Farid Khan (EmpId 6), directly or indirectly? Return one number called TotalReports.', ['hr.Employees'],
    ['Anchor: the people whose ManagerId = 6.', 'Recursive: people whose manager is already in the CTE.', 'SELECT COUNT(*) FROM the CTE.'],
    `WITH Team AS (\n    SELECT EmpId FROM hr.Employees WHERE ManagerId = 6\n    UNION ALL\n    SELECT e.EmpId\n    FROM   hr.Employees AS e\n    JOIN   Team AS t ON e.ManagerId = t.EmpId\n)\nSELECT COUNT(*) AS TotalReports FROM Team;`, orgScene,
    grid(['TotalReports'], [[underFarid(6)]]), 'The animation shows the whole company tree; Farid\'s branch is part of it.'),
  E('5-6', 'Medium', 'Top earner per department', 'For each department that has employees, show DeptName, the Name and Salary of its highest-paid employee (ties: lowest EmpId). Use CROSS APPLY. Order by DeptName.', ['hr.Departments', 'hr.Employees'],
    ['CROSS APPLY runs the inner query once per department row.', 'Inner: SELECT TOP (1) … WHERE e.DeptId = d.DeptId ORDER BY Salary DESC, EmpId.', 'Departments with no rows from the inner query disappear.'],
    `SELECT d.DeptName, t.Name, t.Salary\nFROM   hr.Departments AS d\nCROSS APPLY (SELECT TOP (1) e.Name, e.Salary\n             FROM   hr.Employees AS e\n             WHERE  e.DeptId = d.DeptId\n             ORDER BY e.Salary DESC, e.EmpId) AS t\nORDER BY d.DeptName;`, applyScene,
    grid(['DeptName', 'Name', 'Salary'], topPerDept.filter((x) => x.top).map((x) => [x.d.DeptName as string, x.top.Name as string, d2(num(x.top.Salary))]).sort((a, b) => cmpS(a[0], b[0])))),
  E('5-7', 'Hard', 'Latest order per customer (or none)', 'For customers 1 to 5 show CustId, Name and LastOrderDate (their most recent order date, NULL if none). Use OUTER APPLY. Order by CustId.', ['shop.Customers', 'shop.Orders'],
    ['The inner query: TOP (1) OrderDate … ORDER BY OrderDate DESC.', 'OUTER APPLY keeps customers with no order.', 'Filter customers with WHERE c.CustId <= 5.'],
    `SELECT c.CustId, c.Name, x.OrderDate AS LastOrderDate\nFROM   shop.Customers AS c\nOUTER APPLY (SELECT TOP (1) o.OrderDate\n             FROM   shop.Orders AS o\n             WHERE  o.CustId = c.CustId\n             ORDER BY o.OrderDate DESC) AS x\nWHERE  c.CustId <= 5\nORDER BY c.CustId;`, outerApply,
    grid(['CustId', 'Name', 'LastOrderDate'], custs.filter((c) => num(c.CustId) <= 5).map((c) => { const o = orders.filter((x) => x.CustId === c.CustId).sort((a, b) => cmpS(b.OrderDate, a.OrderDate))[0]; return [num(c.CustId), c.Name as string, o ? (o.OrderDate as string) : null] }))),
]

const interview5 = [
  Q('5-1', 'Junior', 'What is a CTE and why use one?',
    'A Common Table Expression is a named temporary result defined with WITH that exists for ONE statement. It makes complex queries readable, lets you reference a result several times, and enables recursion.',
    ['A CTE is not stored or indexed — it is just a name for a query, like an inline view.', 'Syntax detail: the statement BEFORE WITH must end with a semicolon.', 'You can define several CTEs separated by commas; later ones can use earlier ones.', 'You can UPDATE / DELETE through a CTE (the dedupe pattern).'],
    cteScene, ['Believing a CTE is materialized once and cached (it is usually re-evaluated per reference).'], ['Can you update through a CTE?']),
  Q('5-2', 'Mid', 'CTE vs temp table vs table variable vs subquery — how do you choose?',
    'CTE/subquery: readability, no storage, re-evaluated. #Temp table: materialized in tempdb with statistics and indexes — best for large or reused intermediate results. @Table variable: no real statistics (cardinality guess of 1 pre-2019), fine for tiny sets.',
    ['If a CTE is referenced twice and is expensive, it runs twice — consider a #temp table.', 'Temp tables can be indexed and give the optimizer real row counts.', 'Table variables do not participate in rollback and recompile less.', 'SQL Server 2019 introduced deferred compilation for table variables to improve estimates.'],
    cteCompare, ['Using table variables for thousands of rows.', 'Assuming a CTE improves performance by itself.'], ['What is deferred compilation?']),
  Q('5-3', 'Mid', 'Explain how a recursive CTE works and how to prevent infinite loops.',
    'It has an anchor member (runs once), UNION ALL, and a recursive member that joins to the CTE itself. SQL Server repeats the recursive part using the previous round\'s rows until it returns no rows. Limit runaway recursion with OPTION (MAXRECURSION n) (default 100) and cycle checks.',
    ['MAXRECURSION 0 removes the limit — dangerous.', 'Cyclic data (A manages B manages A) causes infinite recursion; track a path/visited list to detect it.', 'Typical uses: org charts, bills of materials, date/number generators, graph traversal.', 'For very deep or large hierarchies consider hierarchyid or a closure table.'],
    orgScene, ['Forgetting the stop condition.', 'Using UNION instead of UNION ALL.'], ['How would you detect a cycle?']),
  Q('5-4', 'Mid', 'What is APPLY and when do you prefer it over JOIN?',
    'APPLY runs a table expression once per row of the outer table, letting the inner query reference outer columns. CROSS APPLY behaves like INNER JOIN (drops empty), OUTER APPLY like LEFT JOIN (keeps with NULLs). Use it for top-N per group, calling table-valued functions, and unpivoting.',
    ['A JOIN cannot reference the outer row inside a derived table; APPLY can.', 'Top-N per group with APPLY + TOP + ORDER BY can use an index well.', 'APPLY with an inline table-valued function is inlined by the optimizer; multi-statement TVFs are not.'],
    applyScene, ['Using a JOIN where a correlated inner TOP is needed.'], ['Top 3 orders per customer — show two ways.']),
  Q('5-5', 'Senior', 'Delete duplicate rows keeping one. How?',
    'Number the duplicates with ROW_NUMBER() OVER (PARTITION BY the duplicate key ORDER BY a tiebreaker) in a CTE, then DELETE rows where rn > 1 through the CTE.',
    ['Choose ORDER BY deliberately — it decides which copy survives.', 'Run it as a SELECT first to inspect rn > 1 rows.', 'Add a UNIQUE constraint afterwards so duplicates cannot return.', 'For huge tables delete in batches.'],
    cteUpdate, ['Deleting with SELECT DISTINCT INTO and forgetting indexes/constraints.'], ['How do you prevent the duplicates in the first place?']),
  Q('5-6', 'Senior', 'Your recursive CTE over 2 million rows is slow. What do you check?',
    'Check the join column in the recursive member is indexed (ManagerId), that the anchor is selective, that you carry only needed columns, and consider a temp-table / hierarchyid / closure-table approach for very deep trees.',
    ['Recursive CTEs run row-by-row in rounds (spool in the plan) — deep trees mean many rounds.', 'Indexes on the parent-id column turn each round into seeks.', 'Look at the plan for Index Spool / Table Spool operators and row estimates.', 'Pre-compute paths for read-heavy trees.'],
    orgScene, ['No index on the parent column.'], ['What is hierarchyid?']),
] as Module['interview']

export const m5: Module = {
  id: 'm5', title: 'CTEs, Recursion & APPLY', emoji: '🧬', color: '#06b6d4',
  blurb: 'WITH queries, recursive CTEs for hierarchies, CROSS/OUTER APPLY and top-N per group.',
  lessons: [
    { id: '5-1', title: 'CTEs: name your query', emoji: '🏷️',
      analogy: { title: 'A sticky note on a calculation', text: 'You write a small calculation once, stick a name on it ("OrderRevenue"), and then use that name in the main question — like writing "total" on a note instead of recomputing it every time.' },
      sections: [{ heading: 'Define first, use after', text: 'Watch the CTE result feed the main query.', scene: cteScene }, { heading: 'Chaining CTEs', text: 'Later CTEs can read earlier ones.', scene: multiCte }, { heading: 'Which temporary container?', text: 'CTE vs temp table vs table variable.', scene: cteCompare }],
      remember: ['WITH name AS (query) then use name.', 'A CTE lives for ONE statement.', 'CTE = readability, not automatic speed.'],
      quiz: [{ q: 'How long does a CTE exist?', options: ['One statement', 'Whole session', 'Forever'], answer: 0, why: 'It is scoped to the single statement that follows it.' }] },
    { id: '5-2', title: 'Recursive CTEs', emoji: '🔁',
      analogy: { title: 'A family tree, generation by generation', text: 'Start with the grandparent (anchor). Then repeatedly ask "who are the children of the people I just found?" until nobody new appears.' },
      sections: [{ heading: 'Counting with recursion', text: 'Anchor, recursive step, stop condition.', scene: numbersScene }, { heading: 'Walking an org chart', text: 'Each round finds the next level.', scene: orgScene }],
      remember: ['Anchor + UNION ALL + recursive member.', 'Stops when a round returns no rows.', 'OPTION (MAXRECURSION n) protects against loops.'],
      quiz: [{ q: 'What stops a recursive CTE?', options: ['A round that returns no new rows', 'The first row', 'COMMIT'], answer: 0, why: 'When the recursive member yields nothing, SQL stops.' }] },
    { id: '5-3', title: 'CROSS & OUTER APPLY', emoji: '🎯',
      analogy: { title: 'A for-each loop with its own mini-question', text: 'For each department, ask a mini question: "who earns the most here?" APPLY runs that mini question per row and glues the answer on.' },
      sections: [{ heading: 'CROSS APPLY: top earner per department', text: 'Inner query runs once per row.', scene: applyScene }, { heading: 'OUTER APPLY keeps empty rows', text: 'Like a LEFT JOIN.', scene: outerApply }],
      remember: ['APPLY = inner query per outer row.', 'CROSS ≈ INNER, OUTER ≈ LEFT.', 'Perfect for top-N per group.'],
      quiz: [{ q: 'Which keeps outer rows with no inner result?', options: ['CROSS APPLY', 'OUTER APPLY'], answer: 1, why: 'OUTER APPLY pads with NULLs like LEFT JOIN.' }] },
    { id: '5-4', title: 'CTE tricks: dedupe', emoji: '🧹',
      analogy: { title: 'Numbered tickets', text: 'Give duplicates numbered tickets inside each group. Keep ticket #1, tear up the rest.' },
      sections: [{ heading: 'Delete duplicates through a CTE', text: 'ROW_NUMBER + DELETE rn > 1.', scene: cteUpdate }],
      remember: ['ROW_NUMBER() OVER (PARTITION BY key ORDER BY tiebreak).', 'Delete where rn > 1.', 'Add a UNIQUE constraint afterwards.'],
      quiz: [{ q: 'Which row do you keep when deduping?', options: ['rn = 1', 'rn > 1'], answer: 0, why: 'rn = 1 is the survivor; extras have rn > 1.' }] },
  ],
  exercises: ex5,
  interview: interview5,
  cheat: [
    { title: 'CTE', code: 'WITH A AS (SELECT ...), B AS (SELECT ... FROM A)\nSELECT * FROM B;' },
    { title: 'Recursive CTE', code: 'WITH R AS (\n  SELECT Id, ParentId, 1 AS Lvl FROM t WHERE ParentId IS NULL\n  UNION ALL\n  SELECT c.Id, c.ParentId, r.Lvl + 1 FROM t c JOIN R r ON c.ParentId = r.Id\n)\nSELECT * FROM R OPTION (MAXRECURSION 200);' },
    { title: 'Top-N per group (APPLY)', code: 'SELECT d.*, x.*\nFROM d CROSS APPLY (SELECT TOP (3) * FROM f WHERE f.k = d.k ORDER BY f.v DESC) x;' },
    { title: 'Dedupe', code: 'WITH x AS (SELECT *, ROW_NUMBER() OVER (PARTITION BY k ORDER BY id) rn FROM t)\nDELETE FROM x WHERE rn > 1;' },
  ],
}
