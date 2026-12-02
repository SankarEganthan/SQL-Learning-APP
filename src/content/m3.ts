import type { Module, Scene } from '../types'
import { T, custom, joinScene, vrows, vt } from './helpers'
import type { Row } from '../data/db'

const emps = T('hr.Employees')
const depts = T('hr.Departments')
const custs = T('shop.Customers')
const prods = T('shop.Products')
const orders = T('shop.Orders')
const lines = T('shop.OrderLines')
const num = (v: unknown) => v as number
const d2 = (n: number) => (Math.round(n * 100) / 100).toFixed(2)
const res = (rows: Row[], cols: string[]) => ({ columns: cols, rows: rows.map((r) => cols.map((c) => r[c] ?? null)) })
const cmpS = (a: unknown, b: unknown) => String(a).localeCompare(String(b))

/* ---------- scene samples (small, computed from real data) ---------- */
const eSmall = emps.filter((e) => [1, 2, 6, 11, 16].includes(num(e.EmpId)))
const dSmall = depts.filter((d) => [1, 2, 3, 6].includes(num(d.DeptId)))
const eCols = ['EmpId', 'Name', 'DeptId'], dCols = ['DeptId', 'DeptName']
const jn = (type: 'INNER' | 'LEFT' | 'RIGHT' | 'FULL' | 'CROSS', code: string, joinLine: [number, number]) =>
  joinScene({ left: { title: 'hr.Employees', cols: eCols, rows: eSmall, id: 'EmpId' }, right: { title: 'hr.Departments', cols: dCols, rows: dSmall, id: 'DeptId' }, on: (l, r) => l.DeptId === r.DeptId, type, code, joinLine })

const innerCode = `SELECT e.Name, d.DeptName\nFROM   hr.Employees  AS e\nINNER JOIN hr.Departments AS d\n        ON d.DeptId = e.DeptId;`
const leftCode = `SELECT d.DeptName, e.Name\nFROM   hr.Departments AS d\nLEFT JOIN hr.Employees AS e\n       ON e.DeptId = d.DeptId;`
const innerScene = jn('INNER', innerCode, [2, 3])
const leftScene = joinScene({ left: { title: 'hr.Departments', cols: dCols, rows: dSmall, id: 'DeptId' }, right: { title: 'hr.Employees', cols: eCols, rows: eSmall, id: 'EmpId' }, on: (l, r) => l.DeptId === r.DeptId, type: 'LEFT', code: leftCode, joinLine: [2, 3] })
const fullScene = jn('FULL', `SELECT e.Name, d.DeptName\nFROM   hr.Employees AS e\nFULL JOIN hr.Departments AS d\n       ON d.DeptId = e.DeptId;`, [2, 3])
const crossScene = joinScene({ left: { title: 'Sizes', cols: ['SizeId', 'Size'], rows: [{ SizeId: 1, Size: 'S' }, { SizeId: 2, Size: 'M' }], id: 'SizeId' }, right: { title: 'Colors', cols: ['ColorId', 'Color'], rows: [{ ColorId: 1, Color: 'Red' }, { ColorId: 2, Color: 'Blue' }, { ColorId: 3, Color: 'Green' }], id: 'ColorId' }, on: () => true, type: 'CROSS', code: `SELECT s.Size, c.Color\nFROM   Sizes AS s\nCROSS JOIN Colors AS c;`, joinLine: [2, 2] })

const custPick = custs.filter((c) => [3, 4, 15, 17, 18].includes(num(c.CustId)))
const ordPick = orders.filter((o) => custPick.some((c) => c.CustId === o.CustId)).slice(0, 6)
const antiScene = joinScene({
  left: { title: 'shop.Customers', cols: ['CustId', 'Name'], rows: custPick, id: 'CustId' },
  right: { title: 'shop.Orders', cols: ['OrderId', 'CustId'], rows: ordPick, id: 'OrderId' },
  on: (l, r) => l.CustId === r.CustId, type: 'LEFT',
  code: `SELECT c.Name\nFROM   shop.Customers AS c\nLEFT JOIN shop.Orders AS o ON o.CustId = c.CustId\nWHERE  o.OrderId IS NULL;   -- amber rows only`, joinLine: [2, 3],
})

const selfPick = emps.filter((e) => [1, 2, 3, 6, 7].includes(num(e.EmpId)))
const selfScene = joinScene({
  left: { title: 'Employees AS e', cols: ['EmpId', 'Name', 'ManagerId'], rows: selfPick, id: 'EmpId' },
  right: { title: 'Employees AS m', cols: ['EmpId', 'Name'], rows: selfPick, id: 'EmpId' },
  on: (l, r) => l.ManagerId === r.EmpId, type: 'LEFT',
  code: `SELECT e.Name AS Employee, m.Name AS Manager\nFROM   hr.Employees AS e\nLEFT JOIN hr.Employees AS m\n       ON m.EmpId = e.ManagerId;`, joinLine: [2, 3],
})

const existsScene: Scene = (() => {
  const c = custPick
  const hasOrder = (x: Row) => orders.some((o) => o.CustId === x.CustId)
  const base = vrows(c, ['CustId', 'Name'], 'CustId')
  const code = `SELECT c.Name\nFROM   shop.Customers AS c\nWHERE  NOT EXISTS (SELECT 1\n                   FROM   shop.Orders AS o\n                   WHERE  o.CustId = c.CustId);`
  return custom([
    { caption: 'For EACH customer SQL runs the tiny inner question: "is there at least one order for you?"', tables: [vt('shop.Customers', ['CustId', 'Name'], base)], code: [2, 4] },
    { caption: 'EXISTS = TRUE as soon as ONE match is found (it stops looking). Green = has orders.', tables: [vt('shop.Customers', ['CustId', 'Name'], base.map((r, i) => ({ ...r, state: hasOrder(c[i]) ? ('hit' as const) : ('warn' as const) })))], code: [2, 4] },
    { caption: 'NOT EXISTS keeps the customers where the inner question is FALSE.', tables: [vt('Result', ['CustId', 'Name'], base.filter((_, i) => !hasOrder(c[i])).map((r) => ({ ...r, state: 'new' as const })))], code: [0, 0] },
  ], code)
})()

const notInTrap: Scene = custom([
  { caption: 'NOT IN (1, 2, NULL) — for a customer with id 3 …', tables: [vt('Check: 3 NOT IN (1, 2, NULL)', ['Compare', 'Result'], [{ id: 'a', cells: ['3 <> 1', 'TRUE'], state: 'hit' }, { id: 'b', cells: ['3 <> 2', 'TRUE'], state: 'hit' }, { id: 'c', cells: ['3 <> NULL', 'UNKNOWN'], state: 'warn' }])] },
  { caption: 'TRUE AND TRUE AND UNKNOWN = UNKNOWN → WHERE discards the row. With a single NULL in the list, NOT IN returns NOTHING.', tables: [vt('Final', ['Expression', 'Result'], [{ id: 'z', cells: ['TRUE AND TRUE AND UNKNOWN', 'UNKNOWN → row rejected'], state: 'warn' }])] },
  { caption: 'NOT EXISTS has no such problem: it only asks "is a matching row there?", NULLs never match.', tables: [vt('Safe', ['Pattern', 'NULL-safe?'], [{ id: '1', cells: ['NOT IN (subquery)', 'NO — breaks with NULL'], state: 'warn' }, { id: '2', cells: ['NOT EXISTS (subquery)', 'YES'], state: 'hit' }, { id: '3', cells: ['LEFT JOIN … IS NULL', 'YES'], state: 'hit' }])] },
], `SELECT * FROM shop.Customers\nWHERE CustId NOT IN (SELECT CustId FROM shop.Orders);  -- risky if CustId can be NULL`)

const unionScene: Scene = (() => {
  const a = prods.filter((p) => num(p.Price) >= 300), b = prods.filter((p) => num(p.Stock) < 20)
  const code = `SELECT Name FROM shop.Products WHERE Price >= 300\nUNION\nSELECT Name FROM shop.Products WHERE Stock < 20;`
  const names = [...new Set([...a, ...b].map((p) => p.Name))].sort(cmpS)
  return custom([
    { caption: 'Two separate result sets with the SAME number and type of columns.', tables: [vt('Price >= 300', ['Name'], vrows(a, ['Name'], 'ProdId', 'A')), vt('Stock < 20', ['Name'], vrows(b, ['Name'], 'ProdId', 'B'))], code: [0, 2] },
    { caption: 'UNION stacks them and removes duplicates (a Laptop in both lists appears once). UNION ALL would keep duplicates and is faster (no dedupe).', tables: [vt('UNION result', ['Name'], names.map((n) => ({ id: n as string, cells: [n as string], state: 'new' as const })))], code: [1, 1] },
  ], code)
})()

const joinExplosion: Scene = custom([
  { caption: 'One order has 2 lines and 1 payment.', tables: [vt('Order 3', ['Part', 'Rows'], [{ id: '1', cells: ['OrderLines', 2] }, { id: '2', cells: ['Payments', 1] }])] },
  { caption: 'Joining BOTH to the order gives 2 × 1 = 2 rows. Add a table with 3 rows and you get 2 × 1 × 3 = 6. Rows MULTIPLY.', tables: [vt('Row multiplication', ['Join', 'Rows'], [{ id: '1', cells: ['Orders ⨝ Lines', 2], state: 'hit' }, { id: '2', cells: ['… ⨝ Payments', 2], state: 'hit' }, { id: '3', cells: ['… ⨝ Another table (3 rows)', 6], state: 'warn' }])] },
  { caption: 'So SUM(Amount) over that result counts the payment TWICE. Fix: aggregate each child in a subquery/CTE first, then join the one-row-per-order results.', tables: [vt('Fix', ['Step', 'Rows per order'], [{ id: '1', cells: ['Aggregate lines → 1 row', 1], state: 'new' }, { id: '2', cells: ['Aggregate payments → 1 row', 1], state: 'new' }, { id: '3', cells: ['Join them → 1 row', 1], state: 'hit' }])] },
])

/* ---------- expected results ---------- */
const custIdsWithOrders = new Set(orders.map((o) => num(o.CustId)))
const cancelled = new Set(orders.filter((o) => o.Status === 'Cancelled').map((o) => num(o.OrderId)))
const prodIdsCancelled = new Set(lines.filter((l) => cancelled.has(num(l.OrderId))).map((l) => num(l.ProdId)))
const orderCust = new Map(orders.map((o) => [num(o.OrderId), num(o.CustId)]))
const revByCust = new Map<number, number>()
lines.forEach((l) => { const c = orderCust.get(num(l.OrderId))!; revByCust.set(c, (revByCust.get(c) ?? 0) + num(l.Qty) * num(l.UnitPrice) * (1 - num(l.Discount))) })
const deptAvg = new Map<number, number>()
depts.forEach((d) => { const s = emps.filter((e) => e.DeptId === d.DeptId && e.Salary !== null).map((e) => num(e.Salary)); if (s.length) deptAvg.set(num(d.DeptId), s.reduce((a, b) => a + b, 0) / s.length) })

const E = (id: string, level: 'Easy' | 'Medium' | 'Hard', title: string, task: string, uses: string[], hints: string[], solution: string, explain: Scene, r: { columns: string[]; rows: (string | number | null)[][] }, note?: string) =>
  ({ id, title, level, task, uses, hints, solution, explain, ...r, note })

const ex3 = [
  E('3-1', 'Easy', 'Employees with department names', 'List every employee Name with the DeptName of their department, ordered by Name.', ['hr.Employees', 'hr.Departments'],
    ['The two tables share DeptId.', 'INNER JOIN … ON e.DeptId = d.DeptId', 'Use short aliases (e, d) to keep it readable.'],
    `SELECT e.Name, d.DeptName\nFROM   hr.Employees   AS e\nINNER JOIN hr.Departments AS d\n        ON d.DeptId = e.DeptId\nORDER BY e.Name;`, innerScene,
    res(emps.map((e) => ({ Name: e.Name, DeptName: depts.find((d) => d.DeptId === e.DeptId)!.DeptName })).sort((a, b) => cmpS(a.Name, b.Name)), ['Name', 'DeptName'])),
  E('3-2', 'Easy', 'Empty departments', 'Which departments have NO employees? Show DeptName.', ['hr.Departments', 'hr.Employees'],
    ['Start FROM the table you want to keep ALL rows of (departments).', 'LEFT JOIN employees, then keep rows where the employee side is NULL.', 'WHERE e.EmpId IS NULL'],
    `SELECT d.DeptName\nFROM   hr.Departments AS d\nLEFT JOIN hr.Employees AS e\n       ON e.DeptId = d.DeptId\nWHERE  e.EmpId IS NULL;`, leftScene,
    res(depts.filter((d) => !emps.some((e) => e.DeptId === d.DeptId)), ['DeptName'])),
  E('3-3', 'Easy', 'Customers who never ordered', 'List customers (Name, City) that have never placed an order. Order by Name.', ['shop.Customers', 'shop.Orders'],
    ['Anti-join pattern: LEFT JOIN then IS NULL on the other side\'s key.', 'Or use NOT EXISTS.', 'Both give the same rows.'],
    `SELECT c.Name, c.City\nFROM   shop.Customers AS c\nLEFT JOIN shop.Orders AS o\n       ON o.CustId = c.CustId\nWHERE  o.OrderId IS NULL\nORDER BY c.Name;`, antiScene,
    res(custs.filter((c) => !custIdsWithOrders.has(num(c.CustId))).sort((a, b) => cmpS(a.Name, b.Name)), ['Name', 'City'])),
  E('3-4', 'Medium', 'Employee and their manager', 'Show each employee and the NAME of their manager (Employee, Manager). Include the top boss with a NULL manager. Order by Employee.', ['hr.Employees'],
    ['Same table twice with two aliases = self join.', 'The boss has no manager → needs LEFT JOIN.', 'ON m.EmpId = e.ManagerId'],
    `SELECT e.Name AS Employee, m.Name AS Manager\nFROM   hr.Employees AS e\nLEFT JOIN hr.Employees AS m\n       ON m.EmpId = e.ManagerId\nORDER BY e.Name;`, selfScene,
    { columns: ['Employee', 'Manager'], rows: emps.map((e) => [e.Name as string, e.ManagerId === null ? null : (emps.find((m) => m.EmpId === e.ManagerId)!.Name as string)] as (string | null)[]).sort((a, b) => cmpS(a[0], b[0])) }),
  E('3-5', 'Medium', 'Top 5 customers by revenue', 'Revenue = SUM(Qty * UnitPrice * (1 - Discount)). Show the 5 customers with the most revenue: Name and Revenue (2 decimals). Ties: Name A→Z.', ['shop.Customers', 'shop.Orders', 'shop.OrderLines'],
    ['Chain three tables: Customers → Orders → OrderLines.', 'GROUP BY customer, SUM(expression).', 'CAST(... AS DECIMAL(12,2)), TOP (5), ORDER BY Revenue DESC, Name.'],
    `SELECT TOP (5) c.Name,\n       CAST(SUM(l.Qty * l.UnitPrice * (1 - l.Discount)) AS DECIMAL(12,2)) AS Revenue\nFROM   shop.Customers  AS c\nJOIN   shop.Orders     AS o ON o.CustId  = c.CustId\nJOIN   shop.OrderLines AS l ON l.OrderId = o.OrderId\nGROUP BY c.CustId, c.Name\nORDER BY Revenue DESC, c.Name;`,
    joinScene({ left: { title: 'shop.Customers', cols: ['CustId', 'Name'], rows: custs.slice(0, 3), id: 'CustId' }, right: { title: 'shop.Orders', cols: ['OrderId', 'CustId'], rows: orders.filter((o) => num(o.CustId) <= 3).slice(0, 5), id: 'OrderId' }, on: (l, r) => l.CustId === r.CustId, type: 'INNER', code: `FROM shop.Customers AS c\nJOIN shop.Orders AS o ON o.CustId = c.CustId\n-- then JOIN OrderLines, GROUP BY, SUM`, joinLine: [1, 1] }),
    res(custs.filter((c) => revByCust.has(num(c.CustId))).map((c) => ({ Name: c.Name, Revenue: revByCust.get(num(c.CustId))! })).sort((a, b) => b.Revenue - a.Revenue || cmpS(a.Name, b.Name)).slice(0, 5).map((x) => ({ Name: x.Name, Revenue: d2(x.Revenue) })), ['Name', 'Revenue']),
    'Animation shows only the first join step (customers ↔ orders). The remaining join and SUM work like Module 2.'),
  E('3-6', 'Medium', 'Never in a cancelled order', 'List Name of products that have NEVER been part of a Cancelled order. Order by Name.', ['shop.Products', 'shop.OrderLines', 'shop.Orders'],
    ['"Never" = there is NO matching row → NOT EXISTS.', 'Inner query: join OrderLines to Orders and keep Status = N\'Cancelled\'.', 'Correlate with l.ProdId = p.ProdId.'],
    `SELECT p.Name\nFROM   shop.Products AS p\nWHERE  NOT EXISTS (SELECT 1\n                   FROM   shop.OrderLines AS l\n                   JOIN   shop.Orders     AS o ON o.OrderId = l.OrderId\n                   WHERE  l.ProdId = p.ProdId\n                     AND  o.Status = N'Cancelled')\nORDER BY p.Name;`, existsScene,
    res(prods.filter((p) => !prodIdsCancelled.has(num(p.ProdId))).sort((a, b) => cmpS(a.Name, b.Name)), ['Name']),
    'The animation shows the same NOT EXISTS idea on customers/orders.'),
  E('3-7', 'Medium', 'Expensive OR nearly sold out', 'Using UNION, list the product Names that cost 300 or more, plus those with Stock below 20, each name once, A→Z.', ['shop.Products'],
    ['Write two SELECT statements, one per condition.', 'UNION removes duplicates, UNION ALL keeps them.', 'ORDER BY goes once, at the very end.'],
    `SELECT Name FROM shop.Products WHERE Price >= 300\nUNION\nSELECT Name FROM shop.Products WHERE Stock < 20\nORDER BY Name;`, unionScene,
    res([...new Set(prods.filter((p) => num(p.Price) >= 300 || num(p.Stock) < 20).map((p) => p.Name))].sort(cmpS).map((Name) => ({ Name })), ['Name'])),
  E('3-8', 'Hard', 'Above their department average', 'Which employees earn MORE than the average salary of their own department? Show Name, DeptId, Salary ordered by DeptId, Name.', ['hr.Employees'],
    ['You need a per-department average to compare against.', 'Correlated subquery: (SELECT AVG(Salary) FROM hr.Employees WHERE DeptId = e.DeptId)', 'Or join to a grouped derived table.'],
    `SELECT e.Name, e.DeptId, e.Salary\nFROM   hr.Employees AS e\nWHERE  e.Salary > (SELECT AVG(x.Salary)\n                   FROM   hr.Employees AS x\n                   WHERE  x.DeptId = e.DeptId)\nORDER BY e.DeptId, e.Name;`,
    custom([
      { caption: 'Each department has its own average salary (computed from non-NULL salaries).', tables: [vt('Dept averages', ['DeptId', 'AvgSalary'], [...deptAvg.entries()].map(([k, v]) => ({ id: String(k), cells: [k, d2(v)] })))], code: [2, 4] },
      { caption: 'Every employee is compared to THEIR department\'s average. Green = above.', tables: [vt('hr.Employees', ['Name', 'DeptId', 'Salary'], emps.slice(0, 10).map((e) => ({ id: String(e.EmpId), cells: [e.Name, e.DeptId, e.Salary], state: e.Salary !== null && num(e.Salary) > (deptAvg.get(num(e.DeptId)) ?? Infinity) ? ('hit' as const) : ('dim' as const) })))], code: [2, 4] },
    ], `SELECT e.Name, e.DeptId, e.Salary\nFROM   hr.Employees AS e\nWHERE  e.Salary > (SELECT AVG(x.Salary)\n                   FROM   hr.Employees AS x\n                   WHERE  x.DeptId = e.DeptId)\nORDER BY e.DeptId, e.Name;`),
    res(emps.filter((e) => e.Salary !== null && num(e.Salary) > deptAvg.get(num(e.DeptId))!).sort((a, b) => num(a.DeptId) - num(b.DeptId) || cmpS(a.Name, b.Name)), ['Name', 'DeptId', 'Salary']),
    'Animation shows the first 10 employees only.'),
]

/* ---------- interview ---------- */
const mkQ = (id: string, level: 'Junior' | 'Mid' | 'Senior', q: string, short: string, deep: string[], scene: Scene, mistakes: string[], followups: string[]) => ({ id, level, q, short, deep, scene, mistakes, followups })
const interview3 = [
  mkQ('3-1', 'Junior', 'Explain INNER, LEFT, RIGHT and FULL OUTER JOIN.',
    'INNER keeps only matching rows. LEFT keeps all left rows (NULLs for missing right). RIGHT keeps all right rows. FULL keeps all rows from both sides. CROSS pairs everything.',
    ['RIGHT JOIN is just a LEFT JOIN with tables swapped — most teams only use LEFT for readability.', 'FULL JOIN is rare; useful to compare two datasets (reconciliation).', '"Matching" is decided by the ON predicate, and NULL never equals NULL.'],
    fullScene, ['Mixing up which side keeps its rows.'], ['How do you find rows in A but not in B?', 'Does NULL match NULL in a join?']),
  mkQ('3-2', 'Mid', 'What changes when you put a filter on the right table in WHERE instead of ON for a LEFT JOIN?',
    'A WHERE condition on the right table rejects the NULL-extended rows, silently turning the LEFT JOIN into an INNER JOIN. Put right-side filters in ON to keep unmatched left rows.',
    ['ON decides which rows match; WHERE filters the final result.', 'The deliberate exception is the anti-join: WHERE right.Key IS NULL.', 'For INNER JOIN, ON and WHERE are equivalent.'],
    leftScene, ['Filtering the outer table in WHERE and wondering where rows went.'], ['Show a query where it matters.']),
  mkQ('3-3', 'Mid', 'NOT IN vs NOT EXISTS vs LEFT JOIN … IS NULL — which and why?',
    'NOT IN breaks if the subquery returns any NULL (returns zero rows). NOT EXISTS and LEFT JOIN…IS NULL are NULL-safe, and usually produce the same anti-semi-join plan. Prefer NOT EXISTS.',
    ['NOT IN also cannot use some optimizations when the column is nullable.', 'LEFT JOIN…IS NULL can be less clear and, if the join key is not unique, can produce duplicates before filtering (still fine for the anti-join test).', 'Always check the execution plan: Left Anti Semi Join is what you want.'],
    notInTrap, ['Using NOT IN on a nullable column.'], ['Rewrite NOT IN with EXISTS.']),
  mkQ('3-4', 'Mid', 'EXISTS vs IN — any difference?',
    'Logically the same for positive checks. EXISTS stops at the first match and is NULL-safe. The optimizer usually converts both to a semi join, so performance is usually equal; pick for clarity and NULL-safety.',
    ['IN with a list of literals is just shorthand for ORs.', 'EXISTS ignores the select list — SELECT 1 is a convention.', 'Prefer EXISTS when the subquery references the outer query (correlated).'],
    existsScene, ['Believing EXISTS is always faster.'], ['What is a semi join?']),
  mkQ('3-5', 'Mid', 'UNION vs UNION ALL?',
    'UNION removes duplicates (needs a sort/hash). UNION ALL just concatenates — faster. Use UNION ALL unless you really need deduplication.',
    ['Column counts and compatible types must match; names come from the first query.', 'ORDER BY applies to the whole combined result and goes last.', 'INTERSECT and EXCEPT also dedupe and compare on all columns (NULLs ARE treated as equal here, unlike =).'],
    unionScene, ['Using UNION by habit.'], ['How do INTERSECT/EXCEPT treat NULLs?']),
  mkQ('3-6', 'Senior', 'Your report double-counts revenue after adding a join. Why, and how do you fix it?',
    'Joining two one-to-many tables to the same parent multiplies rows (fan-out), so SUMs of the parent (or one child) repeat. Aggregate each child to one row per key first (CTE/derived table), then join.',
    ['Spot it by comparing COUNT(*) before/after the join, or COUNT(DISTINCT key) vs COUNT(*).', 'COUNT(DISTINCT) can hide the issue for counts but not for SUMs.', 'Window functions or APPLY can also pre-aggregate per parent.'],
    joinExplosion, ['Wrapping everything in DISTINCT to "fix" duplicates (wrong totals remain).'], ['How would you detect fan-out in a code review?']),
  mkQ('3-7', 'Mid', 'How does a self join work? Give a real use case.',
    'Join a table to itself using two aliases. Typical use: employee→manager hierarchies, comparing rows within a table (e.g. find duplicates, consecutive rows).',
    ['Use LEFT JOIN so the top of the hierarchy (NULL manager) is kept.', 'For unlimited depth hierarchies use a recursive CTE (Module 5).', 'Window functions (LAG/LEAD) often replace self joins for "previous row" problems.'],
    selfScene, ['Forgetting to alias the two copies.'], ['How would you list the full management chain?']),
] as Module['interview']

export const m3: Module = {
  id: 'm3', title: 'Joins, Subqueries & Set Ops', emoji: '🔗', color: '#10b981',
  blurb: 'Combine tables: INNER/LEFT/FULL/CROSS joins, anti-joins, EXISTS, UNION.',
  lessons: [
    { id: '3-1', title: 'INNER JOIN', emoji: '🤝',
      analogy: { title: 'Matching dance partners', text: 'Two lines of people. An INNER JOIN pairs people only when the rule says they match. People without a partner leave the dance floor.' },
      sections: [{ heading: 'Rows find partners', text: 'Lines show matches. Faded rows have no partner and are dropped.', scene: innerScene }],
      remember: ['ON defines "matching".', 'INNER JOIN keeps only matched rows.', 'Aliases (e, d) keep queries short and readable.'],
      quiz: [{ q: 'An employee with no department row (INNER JOIN) is…', options: ['Kept with NULLs', 'Dropped'], answer: 1, why: 'INNER JOIN drops rows without a partner.' }] },
    { id: '3-2', title: 'LEFT, RIGHT & FULL joins', emoji: '↔️',
      analogy: { title: 'A guest list', text: 'LEFT JOIN: "everyone on MY list comes; if you have no partner you get a blank (NULL)". FULL: both lists come. RIGHT: the other list wins.' },
      sections: [{ heading: 'LEFT JOIN keeps every left row', text: 'Amber rows = no partner, filled with NULL. Legal department has no employees.', scene: leftScene }, { heading: 'FULL JOIN keeps both sides', text: 'Compare with INNER and LEFT.', scene: fullScene }, { heading: 'Find the lonely rows (anti-join)', text: 'LEFT JOIN + IS NULL = rows with no partner.', scene: antiScene }],
      remember: ['LEFT = all left rows. RIGHT = all right rows. FULL = all rows.', 'No partner → NULLs on the other side.', 'Anti-join: LEFT JOIN … WHERE right.key IS NULL.'],
      quiz: [{ q: 'Which join keeps departments that have NO employees?', options: ['INNER', 'LEFT (from departments)', 'CROSS'], answer: 1, why: 'LEFT keeps every left row even without a partner.' }] },
    { id: '3-3', title: 'Self join & CROSS join', emoji: '🪞',
      analogy: { title: 'Looking in a mirror / all combinations', text: 'Self join: a table meets itself (employee → manager). CROSS join: every item with every other (every size × every color).' },
      sections: [{ heading: 'Self join: employee and manager', text: 'The same table plays two roles.', scene: selfScene }, { heading: 'CROSS join: every combination', text: '2 sizes × 3 colors = 6 rows.', scene: crossScene }],
      remember: ['Self join = same table, two aliases.', 'CROSS JOIN rows = left rows × right rows.', 'A forgotten ON clause can create an accidental CROSS join!'],
      quiz: [{ q: '10 rows CROSS JOIN 100 rows =', options: ['110', '1000', '100'], answer: 1, why: 'Multiply: 10 × 100.' }] },
    { id: '3-4', title: 'Subqueries, EXISTS & UNION', emoji: '🧩',
      analogy: { title: 'A question inside a question', text: 'A subquery asks a small side question for each row ("does this customer have any order?"). UNION stacks two lists into one.' },
      sections: [{ heading: 'EXISTS / NOT EXISTS', text: 'The inner question is asked per customer.', scene: existsScene }, { heading: 'The NOT IN trap', text: 'One NULL ruins NOT IN.', scene: notInTrap }, { heading: 'UNION stacks lists', text: 'Duplicates removed by UNION, kept by UNION ALL.', scene: unionScene }],
      remember: ['EXISTS stops at the first match and is NULL-safe.', 'Prefer NOT EXISTS over NOT IN.', 'UNION dedupes (slower); UNION ALL does not.'],
      quiz: [{ q: 'Which is NULL-safe?', options: ['NOT IN', 'NOT EXISTS'], answer: 1, why: 'NOT IN returns nothing if the list contains NULL.' }] },
  ],
  exercises: ex3,
  interview: interview3,
  cheat: [
    { title: 'Joins', code: 'FROM A JOIN B ON B.a_id = A.id        -- INNER\nFROM A LEFT JOIN B ON ...              -- all of A\nFROM A FULL JOIN B ON ...              -- all of both\nFROM A CROSS JOIN B                    -- every pair' },
    { title: 'Anti-join (no match)', code: 'SELECT a.* FROM A a\nWHERE NOT EXISTS (SELECT 1 FROM B b WHERE b.a_id = a.id);' },
    { title: 'Set operators', code: 'SELECT .. UNION ALL SELECT ..   -- keep duplicates (fast)\nSELECT .. UNION SELECT ..       -- dedupe\nSELECT .. INTERSECT / EXCEPT ..' },
    { title: 'Self join', code: 'FROM hr.Employees e LEFT JOIN hr.Employees m ON m.EmpId = e.ManagerId' },
  ],
}
