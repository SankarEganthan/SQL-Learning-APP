import type { Module, Scene } from '../types'
import { T, computeScene, custom, vrows, vt } from './helpers'
import { E, Q, cmpS, grid, groupBy, num } from './kit'
import type { Row } from '../data/db'

const emps = T('hr.Employees')
const depts = T('hr.Departments')
const custs = T('shop.Customers')
const orders = T('shop.Orders')

const band = (s: unknown) => (s === null ? 'Unknown' : num(s) >= 100000 ? 'High' : num(s) >= 70000 ? 'Mid' : 'Low')
const monthKey = (d: unknown) => String(d).slice(0, 7) + '-01'

/* ---------- scenes ---------- */
const caseSample = emps.filter((e) => [1, 5, 9, 13, 15, 19].includes(num(e.EmpId)))
const caseScene = computeScene({ title: 'hr.Employees', cols: ['EmpId', 'Name', 'Salary'], rows: caseSample, idKey: 'EmpId', name: 'Band', fn: (r) => band(r.Salary),
  code: `SELECT Name, Salary,\n       CASE WHEN Salary IS NULL    THEN 'Unknown'\n            WHEN Salary >= 100000  THEN 'High'\n            WHEN Salary >= 70000   THEN 'Mid'\n            ELSE 'Low' END AS Band\nFROM hr.Employees;`, line: [1, 4], note: 'CASE checks the WHEN lines top to bottom and returns at the FIRST TRUE one.' })
const coalSample = custs.slice(0, 6)
const coalesceScene = computeScene({ title: 'shop.Customers', cols: ['CustId', 'Name', 'Email'], rows: coalSample, idKey: 'CustId', name: 'Contact', fn: (r) => (r.Email === null ? 'no email' : (r.Email as string)),
  code: `SELECT Name, COALESCE(Email, 'no email') AS Contact\nFROM   shop.Customers;`, line: [0, 0], note: 'COALESCE returns the FIRST non-NULL value in its list.' })
const nullFns: Scene = custom([
  { caption: 'Four NULL helpers. Know them cold.', tables: [vt('NULL functions', ['Function', 'Does what', 'Example → result'], [
    { id: '1', cells: ['ISNULL(a, b)', 'a, or b if a is NULL (2 args, T-SQL only)', 'ISNULL(NULL, 0) → 0'], state: 'hit' },
    { id: '2', cells: ['COALESCE(a, b, c…)', 'first non-NULL (ANSI, many args)', 'COALESCE(NULL, NULL, 5) → 5'], state: 'hit' },
    { id: '3', cells: ['NULLIF(a, b)', 'NULL if a = b, else a', 'NULLIF(0, 0) → NULL'], state: 'new' },
    { id: '4', cells: ['IIF(test, x, y)', 'short CASE', 'IIF(1 > 0, \'Y\', \'N\') → Y'], state: 'warn' }])] },
  { caption: 'NULLIF is the divide-by-zero shield: x / NULLIF(y, 0) gives NULL instead of an error.', tables: [vt('10 / NULLIF(y, 0)', ['y', 'Result'], [{ id: 'a', cells: [5, '2'] }, { id: 'b', cells: [0, 'NULL (no error!)'], state: 'new' }])], code: undefined },
])
const ukSample = custs.filter((c) => c.Country === 'UK')
const upperScene = computeScene({ title: 'shop.Customers (UK)', cols: ['CustId', 'Name'], rows: ukSample, idKey: 'CustId', name: 'UpperName | Len', fn: (r) => `${String(r.Name).toUpperCase()} | ${String(r.Name).length}`,
  code: `SELECT UPPER(Name) AS UpperName, LEN(Name) AS NameLen\nFROM   shop.Customers\nWHERE  Country = N'UK';`, line: [0, 0] })
const domainSample = custs.filter((c) => c.Email !== null).slice(0, 5)
const domainScene = computeScene({ title: 'shop.Customers', cols: ['CustId', 'Email'], rows: domainSample, idKey: 'CustId', name: 'Domain', fn: (r) => String(r.Email).slice(String(r.Email).indexOf('@') + 1),
  code: `SELECT Email,\n       SUBSTRING(Email, CHARINDEX('@', Email) + 1, 100) AS Domain\nFROM   shop.Customers;`, line: [1, 1], note: 'CHARINDEX finds the @ position; SUBSTRING cuts everything after it.' })
const aggScene: Scene = (() => {
  const d = depts.filter((x) => num(x.DeptId) <= 3)
  const names = (id: unknown) => emps.filter((e) => e.DeptId === id).map((e) => e.Name as string).sort(cmpS)
  const emp = emps.filter((e) => num(e.DeptId) <= 3).slice(0, 9)
  return custom([
    { caption: 'One row per employee…', tables: [vt('hr.Employees', ['Name', 'DeptId'], vrows(emp, ['Name', 'DeptId'], 'EmpId').map((r) => ({ ...r, group: num(r.cells[1]) - 1 })))] },
    { caption: 'STRING_AGG glues each department\'s names into ONE text value.', tables: [vt('Result', ['DeptName', 'Employees'], d.map((x, i) => ({ id: String(x.DeptId), group: i, state: 'new' as const, cells: [x.DeptName as string, names(x.DeptId).slice(0, 4).join(', ') + (names(x.DeptId).length > 4 ? ', …' : '')] })))], code: [0, 3] },
  ], `SELECT d.DeptName,\n       STRING_AGG(e.Name, ', ') WITHIN GROUP (ORDER BY e.Name) AS Employees\nFROM   hr.Departments d JOIN hr.Employees e ON e.DeptId = d.DeptId\nGROUP BY d.DeptName;`)
})()
const monthsSample = emps.filter((e) => String(e.HireDate) >= '2022-01-01')
const months = (h: unknown) => { const [y, m] = String(h).split('-').map(Number); return (2025 - y) * 12 + (1 - m) }
const monthsScene = computeScene({ title: 'hr.Employees (hired 2022+)', cols: ['EmpId', 'Name', 'HireDate'], rows: monthsSample, idKey: 'EmpId', name: 'Months', fn: (r) => months(r.HireDate),
  code: `SELECT Name, HireDate,\n       DATEDIFF(MONTH, HireDate, '2025-01-01') AS Months\nFROM   hr.Employees;`, line: [1, 1], note: 'DATEDIFF counts how many month BOUNDARIES are crossed between the two dates.' })
const dateTrap: Scene = custom([
  { caption: 'DATEDIFF counts boundaries crossed, not full units elapsed.', tables: [vt('DATEDIFF(YEAR, a, b)', ['From', 'To', 'Real age', 'DATEDIFF(YEAR)'], [
    { id: '1', cells: ['2024-12-31', '2025-01-01', '1 day', 1], state: 'warn' },
    { id: '2', cells: ['2024-01-01', '2024-12-31', '364 days', 0], state: 'hit' }])] },
  { caption: 'One day apart but 1 year?! The year boundary (Dec 31 → Jan 1) was crossed. For exact ages compare dates or adjust with DATEADD.', tables: [], flow: { nodes: ['DATEDIFF = boundaries', 'not elapsed time', 'adjust for anniversary'], active: 2 } },
], `SELECT DATEDIFF(YEAR, '2024-12-31', '2025-01-01');  -- 1 !`)
const monthSample = orders.slice(0, 8)
const monthScene = computeScene({ title: 'shop.Orders', cols: ['OrderId', 'OrderDate'], rows: monthSample, idKey: 'OrderId', name: 'Month', fn: (r) => monthKey(r.OrderDate),
  code: `SELECT OrderId, OrderDate,\n       DATEFROMPARTS(YEAR(OrderDate), MONTH(OrderDate), 1) AS Month\nFROM   shop.Orders;`, line: [1, 1], note: 'Every date is snapped to the first day of its month — a handy grouping key.' })
const sargable: Scene = custom([
  { caption: 'Wrapping a column in a function hides it from the index.', tables: [vt('Two ways to find 2024 orders', ['Query', 'Index use', 'Why'], [
    { id: '1', cells: ['WHERE YEAR(OrderDate) = 2024', 'SCAN every row', 'function applied to each row'], state: 'warn' },
    { id: '2', cells: ["WHERE OrderDate >= '2024-01-01' AND OrderDate < '2025-01-01'", 'SEEK', 'range on the raw column'], state: 'hit' }])] },
  { caption: 'Rule: keep the COLUMN alone on one side of the comparison (SARGable = Search ARGument able). Move calculations to the other side.', tables: [vt('Rewrite', ['Not SARGable', 'SARGable'], [
    { id: 'a', cells: ['WHERE LEFT(Name,1) = N\'C\'', 'WHERE Name LIKE N\'C%\''] }, { id: 'b', cells: ['WHERE Price * 1.1 > 100', 'WHERE Price > 100 / 1.1'] }, { id: 'c', cells: ['WHERE ISNULL(ShipDate,\'1900\') = …', 'WHERE ShipDate = … OR ShipDate IS NULL'] }])] },
], `-- bad\nSELECT * FROM shop.Orders WHERE YEAR(OrderDate) = 2024;\n-- good\nSELECT * FROM shop.Orders\nWHERE OrderDate >= '2024-01-01' AND OrderDate < '2025-01-01';`)
const statuses = groupBy(orders, 'Status').map(([k, g]) => ({ Status: k as string, n: g.length })).sort((a, b) => cmpS(a.Status, b.Status))
const pivotScene: Scene = custom([
  { caption: 'Normal result: one ROW per status.', tables: [vt('GROUP BY Status', ['Status', 'Orders'], statuses.map((s) => ({ id: s.Status, cells: [s.Status, s.n] })))], code: [0, 0] },
  { caption: 'PIVOT / conditional aggregation rotates the values into COLUMNS.', tables: [vt('Pivoted', statuses.map((s) => s.Status), [{ id: 'p', state: 'new', cells: statuses.map((s) => s.n) }])], code: [1, 7] },
], `-- classic\nSELECT SUM(CASE WHEN Status = N'Cancelled' THEN 1 ELSE 0 END) AS Cancelled,\n       SUM(CASE WHEN Status = N'Delivered' THEN 1 ELSE 0 END) AS Delivered,\n       SUM(CASE WHEN Status = N'Pending'   THEN 1 ELSE 0 END) AS Pending,\n       SUM(CASE WHEN Status = N'Shipped'   THEN 1 ELSE 0 END) AS Shipped\nFROM   shop.Orders;`)
const jsonScene: Scene = custom([
  { caption: 'A JSON document is just text. JSON_VALUE pulls out ONE scalar using a path.', tables: [vt('@j = {"name":"Ana","skills":["SQL","C#"],"age":30}', ['Path', 'JSON_VALUE'], [
    { id: '1', cells: ['$.name', 'Ana'], state: 'new' }, { id: '2', cells: ['$.skills[1]', 'C#'], state: 'new' }, { id: '3', cells: ['$.age', '30 (text! CAST it)'], state: 'warn' }])], code: [1, 3] },
  { caption: 'OPENJSON turns an array into rows; FOR JSON PATH turns rows into JSON text. Validate with ISJSON().', tables: [vt('OPENJSON(@j, \'$.skills\')', ['key', 'value'], [{ id: 'a', cells: [0, 'SQL'], state: 'hit' }, { id: 'b', cells: [1, 'C#'], state: 'hit' }])] },
], `DECLARE @j NVARCHAR(MAX) = N'{"name":"Ana","skills":["SQL","C#"],"age":30}';\nSELECT JSON_VALUE(@j, '$.name')        AS Name,\n       JSON_VALUE(@j, '$.skills[1]')   AS SecondSkill,\n       CAST(JSON_VALUE(@j, '$.age') AS INT) AS Age;`)
const castScene: Scene = custom([
  { caption: 'Converting types: three tools.', tables: [vt('Conversion', ['Function', 'On bad input', 'Notes'], [
    { id: '1', cells: ['CAST(x AS INT)', 'ERROR', 'ANSI standard, portable'], state: 'warn' },
    { id: '2', cells: ['CONVERT(INT, x, style)', 'ERROR', 'T-SQL; style codes for dates/money'], state: 'warn' },
    { id: '3', cells: ['TRY_CAST(x AS INT)', 'NULL', 'safe for dirty data (2012+)'], state: 'hit' },
    { id: '4', cells: ['TRY_CONVERT(INT, x)', 'NULL', 'safe + style codes'], state: 'hit' }])] },
  { caption: 'TRY_CAST(\'abc\' AS INT) → NULL while CAST(\'abc\' AS INT) crashes the whole query. Use TRY_ when loading messy data.', tables: [vt('Dirty data', ['Value', 'CAST', 'TRY_CAST'], [{ id: 'a', cells: ['42', 42, 42] }, { id: 'b', cells: ['abc', 'ERROR', 'NULL'], state: 'warn' }])] },
], `SELECT TRY_CAST('abc' AS INT);   -- NULL\nSELECT CAST('abc' AS INT);       -- Conversion failed`)
const caseOrder: Scene = custom([
  { caption: 'CASE returns the result of the FIRST WHEN that is true and stops — mostly.', tables: [vt('CASE WHEN … THEN', ['WHEN test', 'Value of x', 'Result'], [
    { id: '1', cells: ['x > 100', 150, 'Big'], state: 'hit' }, { id: '2', cells: ['x > 10', 150, '(never reached)'], state: 'dim' }])] },
  { caption: 'Caveat: aggregates inside CASE and constant folding can be evaluated EARLY, so do not rely on CASE to guard against errors like division by zero — use NULLIF instead.', tables: [], flow: { nodes: ['x / NULLIF(y,0)', 'not', 'CASE WHEN y<>0 THEN x/y'], active: 0 } },
])

/* ---------- expected ---------- */
const sup = (rows: Row[], ...f: ((r: Row) => unknown)[]) => rows.map((r) => f.map((g) => g(r) as string | number | null))

const ex7 = [
  E('7-1', 'Easy', 'Salary bands with CASE', 'Label every employee: High (>= 100000), Mid (>= 70000), Low (below 70000) and Unknown when the salary is NULL. Columns Name, Band. Order by Name.', ['hr.Employees'],
    ['CASE WHEN … THEN … ELSE … END', 'Test NULL first with IS NULL.', 'WHEN lines are checked top to bottom.'],
    `SELECT Name,\n       CASE WHEN Salary IS NULL   THEN 'Unknown'\n            WHEN Salary >= 100000 THEN 'High'\n            WHEN Salary >= 70000  THEN 'Mid'\n            ELSE 'Low' END AS Band\nFROM   hr.Employees\nORDER BY Name;`, caseScene,
    grid(['Name', 'Band'], sup([...emps].sort((a, b) => cmpS(a.Name, b.Name)), (r) => r.Name, (r) => band(r.Salary)))),
  E('7-2', 'Easy', 'Customer contact', 'Show every customer Name and Contact where Contact is the Email, or the text no email when it is NULL. Order by Name.', ['shop.Customers'],
    ['COALESCE(a, b) returns the first non-NULL.', 'ISNULL(a, b) also works for two arguments.', 'Order by Name.'],
    `SELECT Name, COALESCE(Email, 'no email') AS Contact\nFROM   shop.Customers\nORDER BY Name;`, coalesceScene,
    grid(['Name', 'Contact'], sup([...custs].sort((a, b) => cmpS(a.Name, b.Name)), (r) => r.Name, (r) => (r.Email === null ? 'no email' : r.Email)))),
  E('7-3', 'Easy', 'Shout the UK names', 'For customers in the UK show UpperName (name in capitals) and NameLen (number of characters). Order by Name.', ['shop.Customers'],
    ['UPPER(text) and LEN(text).', 'WHERE Country = N\'UK\'.', 'Alias both columns exactly as asked.'],
    `SELECT UPPER(Name) AS UpperName, LEN(Name) AS NameLen\nFROM   shop.Customers\nWHERE  Country = N'UK'\nORDER BY Name;`, upperScene,
    grid(['UpperName', 'NameLen'], sup([...ukSample].sort((a, b) => cmpS(a.Name, b.Name)), (r) => String(r.Name).toUpperCase(), (r) => String(r.Name).length))),
  E('7-4', 'Medium', 'Team lists', 'One row per department that has employees: DeptName and Employees = all employee names A→Z joined with ", ". Order by DeptName.', ['hr.Departments', 'hr.Employees'],
    ['STRING_AGG(Name, \', \') gathers values into one string.', 'WITHIN GROUP (ORDER BY Name) sorts the names inside the string.', 'GROUP BY d.DeptName and use an inner join.'],
    `SELECT d.DeptName,\n       STRING_AGG(e.Name, ', ') WITHIN GROUP (ORDER BY e.Name) AS Employees\nFROM   hr.Departments AS d\nJOIN   hr.Employees   AS e ON e.DeptId = d.DeptId\nGROUP BY d.DeptName\nORDER BY d.DeptName;`, aggScene,
    grid(['DeptName', 'Employees'], depts.filter((d) => emps.some((e) => e.DeptId === d.DeptId)).map((d) => [d.DeptName as string, emps.filter((e) => e.DeptId === d.DeptId).map((e) => e.Name as string).sort(cmpS).join(', ')]).sort((a, b) => cmpS(a[0], b[0]))),
    'Needs SQL Server 2017+. Sorting uses your database collation; names here sort the same in typical English collations.'),
  E('7-5', 'Medium', 'Months employed', 'For employees hired on or after 2022-01-01 show Name, HireDate and Months = DATEDIFF in months from HireDate to 2025-01-01. Order by HireDate.', ['hr.Employees'],
    ['DATEDIFF(MONTH, start, end)', 'Remember: it counts month boundaries crossed.', 'WHERE HireDate >= \'2022-01-01\''],
    `SELECT Name, HireDate,\n       DATEDIFF(MONTH, HireDate, '2025-01-01') AS Months\nFROM   hr.Employees\nWHERE  HireDate >= '2022-01-01'\nORDER BY HireDate;`, monthsScene,
    grid(['Name', 'HireDate', 'Months'], sup([...monthsSample].sort((a, b) => cmpS(a.HireDate, b.HireDate)), (r) => r.Name, (r) => r.HireDate, (r) => months(r.HireDate)))),
  E('7-6', 'Medium', 'Orders per month', 'Count orders per calendar month. Show Month (the first day of that month as a date) and OrderCount, ordered by Month.', ['shop.Orders'],
    ['DATEFROMPARTS(YEAR(d), MONTH(d), 1) snaps a date to the first of its month.', 'GROUP BY the same expression.', 'COUNT(*) AS OrderCount.'],
    `SELECT DATEFROMPARTS(YEAR(OrderDate), MONTH(OrderDate), 1) AS Month,\n       COUNT(*) AS OrderCount\nFROM   shop.Orders\nGROUP BY DATEFROMPARTS(YEAR(OrderDate), MONTH(OrderDate), 1)\nORDER BY Month;`, monthScene,
    grid(['Month', 'OrderCount'], groupBy(orders.map((o) => ({ ...o, M: monthKey(o.OrderDate) })), 'M').map(([k, g]) => [k as string, g.length]).sort((a, b) => cmpS(a[0], b[0])))),
  E('7-7', 'Hard', 'Pivot the statuses', 'Return ONE row with a column per order status — Cancelled, Delivered, Pending, Shipped — each holding how many orders have that status.', ['shop.Orders'],
    ['Conditional aggregation: SUM(CASE WHEN Status = … THEN 1 ELSE 0 END).', 'No GROUP BY needed — the whole table is one group.', 'Or use PIVOT (COUNT(OrderId) FOR Status IN (…)).'],
    `SELECT SUM(CASE WHEN Status = N'Cancelled' THEN 1 ELSE 0 END) AS Cancelled,\n       SUM(CASE WHEN Status = N'Delivered' THEN 1 ELSE 0 END) AS Delivered,\n       SUM(CASE WHEN Status = N'Pending'   THEN 1 ELSE 0 END) AS Pending,\n       SUM(CASE WHEN Status = N'Shipped'   THEN 1 ELSE 0 END) AS Shipped\nFROM   shop.Orders;`, pivotScene,
    grid(['Cancelled', 'Delivered', 'Pending', 'Shipped'], [['Cancelled', 'Delivered', 'Pending', 'Shipped'].map((s) => orders.filter((o) => o.Status === s).length)])),
  E('7-8', 'Hard', 'Read a JSON document', 'Given @j = {"name":"Ana","skills":["SQL","C#"],"age":30}, return Name, SecondSkill (the 2nd array item) and Age as a real INT.', [],
    ['DECLARE @j NVARCHAR(MAX) = N\'{…}\';', 'JSON_VALUE(@j, \'$.name\') ; arrays are 0-based: $.skills[1].', 'JSON_VALUE returns text: CAST(… AS INT).'],
    `DECLARE @j NVARCHAR(MAX) = N'{"name":"Ana","skills":["SQL","C#"],"age":30}';\n\nSELECT JSON_VALUE(@j, '$.name')       AS Name,\n       JSON_VALUE(@j, '$.skills[1]')  AS SecondSkill,\n       CAST(JSON_VALUE(@j, '$.age') AS INT) AS Age;`, jsonScene,
    grid(['Name', 'SecondSkill', 'Age'], [['Ana', 'C#', 30]])),
]

const interview7 = [
  Q('7-1', 'Junior', 'ISNULL vs COALESCE?',
    'Both replace NULL. ISNULL(a, b) is T-SQL only, takes exactly two arguments and returns the data type of the first. COALESCE is ANSI standard, takes many arguments, returns the highest-precedence type among them.',
    ['ISNULL(varchar(5) col, \'too long text\') truncates to the first argument\'s type!', 'COALESCE is expanded into a CASE, so a subquery inside may be evaluated twice.', 'In computed columns ISNULL often makes a column NOT NULL for the engine; COALESCE may not.'],
    nullFns, ['Using ISNULL with a shorter type as first argument.'], ['Why can ISNULL truncate a string?']),
  Q('7-2', 'Mid', 'Why does DATEDIFF(YEAR, \'2024-12-31\', \'2025-01-01\') return 1?',
    'DATEDIFF counts how many date-part BOUNDARIES are crossed between two values, not complete elapsed units. Dec 31 → Jan 1 crosses one year boundary even though only a day passed.',
    ['For an accurate age: DATEDIFF(YEAR, birth, today) minus 1 if the birthday has not occurred yet.', 'DATEDIFF_BIG avoids overflow for small parts like milliseconds over long ranges.', 'Use DATEADD to build dates safely; use EOMONTH for month ends.'],
    dateTrap, ['Using DATEDIFF(YEAR…) for age calculations.'], ['Write an exact age calculation.']),
  Q('7-3', 'Mid', 'What does SARGable mean and how do you fix a non-SARGable filter?',
    'A predicate is SARGable if the engine can use an index SEEK for it. Wrapping the column in a function (YEAR(col), LEFT(col,1), col + 1) forces a scan. Rewrite so the bare column is compared to a computed value or range.',
    ['YEAR(OrderDate) = 2024 → OrderDate >= \'2024-01-01\' AND OrderDate < \'2025-01-01\'.', 'Leading wildcard LIKE \'%abc\' cannot seek; LIKE \'abc%\' can.', 'Implicit conversions on the column side (VARCHAR vs NVARCHAR) are hidden non-SARGable predicates.', 'Computed columns + index can make an expression SARGable.'],
    sargable, ['Using functions on indexed columns in WHERE/JOIN.'], ['How would you index "WHERE LOWER(Email) = …"?']),
  Q('7-4', 'Junior', 'CAST vs CONVERT vs TRY_CAST?',
    'CAST is ANSI standard. CONVERT is T-SQL with style codes (dates, money). TRY_CAST/TRY_CONVERT return NULL instead of raising an error when conversion fails — ideal for cleaning dirty data.',
    ['Prefer ISO yyyy-MM-dd (or yyyyMMdd) literals to avoid language/DATEFORMAT surprises.', 'Converting a column in WHERE/JOIN can be non-SARGable.', 'PARSE/TRY_PARSE use .NET culture rules but are slow — avoid on big tables.'],
    castScene, ['Using CAST on dirty imports and failing the whole load.'], ['Why is FORMAT() slow?']),
  Q('7-5', 'Mid', 'How do you pivot rows to columns in T-SQL?',
    'Either the PIVOT operator (aggregate FOR column IN (list)) or conditional aggregation with SUM/COUNT(CASE …). Both need the column list known up front; for dynamic lists build the statement with dynamic SQL (carefully, with QUOTENAME).',
    ['Conditional aggregation is more flexible (mixed aggregates, extra logic) and easier to read.', 'UNPIVOT or CROSS APPLY (VALUES …) goes the other way: columns to rows.', 'Always aggregate in a subquery first so PIVOT sees only the needed columns, otherwise unexpected grouping.'],
    pivotScene, ['PIVOT directly on a wide table (extra columns become groups).'], ['How would you do a dynamic pivot safely?']),
  Q('7-6', 'Mid', 'How do you work with JSON in SQL Server?',
    'JSON is stored as NVARCHAR text. ISJSON validates, JSON_VALUE extracts a scalar, JSON_QUERY extracts an object/array, OPENJSON shreds arrays into rows, and FOR JSON PATH/AUTO produces JSON from query results. SQL Server 2025 adds a native json type.',
    ['JSON_VALUE returns NVARCHAR(4000) — cast to the type you need.', 'Index JSON values by adding a computed column on JSON_VALUE(…) and indexing it.', 'JSON is fine for flexible attributes, but relational columns are better for data you filter and join on.'],
    jsonScene, ['Storing everything as JSON and losing constraints and statistics.'], ['How would you index a JSON property?']),
  Q('7-7', 'Senior', 'Can you rely on CASE to prevent a divide-by-zero error?',
    'Not always. The optimizer may evaluate sub-expressions (especially aggregates and constants) before the CASE decides. The robust pattern is x / NULLIF(y, 0), which can never divide by zero.',
    ['CASE usually short-circuits for plain row-level expressions but guarantees are weaker with aggregates and compile-time constant folding.', 'Same principle for TRY_CAST instead of CASE WHEN ISNUMERIC(…) (ISNUMERIC is unreliable).', 'Test error-guarding logic with both zero and non-zero data.'],
    caseOrder, ['Relying on ISNUMERIC to validate numbers.'], ['Why is ISNUMERIC unreliable?']),
] as Module['interview']

export const m7: Module = {
  id: 'm7', title: 'Functions & Expressions', emoji: '🛠️', color: '#f43f5e',
  blurb: 'CASE, NULL helpers, strings, dates, conversions, JSON, PIVOT and SARGable filters.',
  lessons: [
    { id: '7-1', title: 'CASE & NULL helpers', emoji: '🔀',
      analogy: { title: 'A decision tree on every row', text: 'CASE walks down a list of questions for each row and answers with the first "yes". COALESCE walks down a list of values and picks the first one that is not missing.' },
      sections: [{ heading: 'CASE builds labels', text: 'Each row gets its own band.', scene: caseScene }, { heading: 'COALESCE picks the first non-NULL', text: 'Fill gaps with a default.', scene: coalesceScene }, { heading: 'NULL toolbox', text: 'ISNULL, COALESCE, NULLIF, IIF.', scene: nullFns }],
      remember: ['CASE returns at the first TRUE WHEN.', 'COALESCE = first non-NULL; ISNULL is the 2-argument T-SQL version.', 'x / NULLIF(y, 0) prevents divide-by-zero.'],
      quiz: [{ q: 'COALESCE(NULL, NULL, 7, 9) returns…', options: ['NULL', '7', '9'], answer: 1, why: 'The first non-NULL value.' }] },
    { id: '7-2', title: 'String functions', emoji: '🔤',
      analogy: { title: 'Scissors and glue for text', text: 'CHARINDEX finds a spot, SUBSTRING cuts, UPPER/LOWER changes style, REPLACE swaps, STRING_AGG glues many values into one.' },
      sections: [{ heading: 'UPPER and LEN', text: 'Per-row text functions.', scene: upperScene }, { heading: 'Cut out the e-mail domain', text: 'CHARINDEX + SUBSTRING.', scene: domainScene }, { heading: 'STRING_AGG glues rows together', text: 'Opposite of splitting.', scene: aggScene }],
      remember: ['SUBSTRING(text, start, length) — start is 1-based.', 'LEN ignores trailing spaces; DATALENGTH counts bytes.', 'STRING_AGG = group values into one string (2017+).'],
      quiz: [{ q: 'First character position in SUBSTRING is…', options: ['0', '1'], answer: 1, why: 'T-SQL strings are 1-based.' }] },
    { id: '7-3', title: 'Dates', emoji: '📅',
      analogy: { title: 'A calendar with doors', text: 'DATEDIFF counts how many DOORS (day/month/year boundaries) you walk through, not how much time passed.' },
      sections: [{ heading: 'DATEDIFF counts boundaries', text: 'Months between hire date and a fixed day.', scene: monthsScene }, { heading: 'The boundary trap', text: 'One day apart, "1 year".', scene: dateTrap }, { heading: 'Snap dates to the month', text: 'Great for grouping.', scene: monthScene }, { heading: 'SARGable date filters', text: 'Keep the column bare.', scene: sargable }],
      remember: ['DATEDIFF counts boundaries crossed.', 'Filter dates with a range, not YEAR(col) = …', 'ISO format yyyy-MM-dd is the safe literal.'],
      quiz: [{ q: 'Which filter can use an index on OrderDate?', options: ['YEAR(OrderDate) = 2024', 'OrderDate >= \'2024-01-01\' AND OrderDate < \'2025-01-01\''], answer: 1, why: 'The range keeps the column bare → index seek.' }] },
    { id: '7-4', title: 'Conversions, PIVOT & JSON', emoji: '🔄',
      analogy: { title: 'Translators and turntables', text: 'CAST/TRY_CAST translate between types. PIVOT is a turntable that rotates rows into columns. JSON functions open a JSON envelope and pick items out.' },
      sections: [{ heading: 'Safe conversions', text: 'TRY_CAST returns NULL instead of crashing.', scene: castScene }, { heading: 'Rows → columns', text: 'Conditional aggregation.', scene: pivotScene }, { heading: 'JSON', text: 'JSON_VALUE and OPENJSON.', scene: jsonScene }],
      remember: ['TRY_CAST = NULL on failure.', 'Pivot = SUM(CASE …) per output column.', 'JSON_VALUE returns text — cast it.'],
      quiz: [{ q: 'TRY_CAST(\'abc\' AS INT) returns…', options: ['0', 'NULL', 'an error'], answer: 1, why: 'The TRY_ versions return NULL on failure.' }] },
  ],
  exercises: ex7,
  interview: interview7,
  cheat: [
    { title: 'CASE / NULL', code: "CASE WHEN x IS NULL THEN 'n/a' WHEN x > 10 THEN 'big' ELSE 'small' END\nCOALESCE(a, b, 0)   ISNULL(a, 0)   NULLIF(x, 0)   IIF(x > 0, 'Y', 'N')" },
    { title: 'Strings', code: "LEN(s) UPPER(s) LOWER(s) TRIM(s) LEFT(s,3) RIGHT(s,3)\nSUBSTRING(s, 2, 5)  CHARINDEX('@', s)  REPLACE(s,'a','b')\nCONCAT(a, ' ', b)   STRING_AGG(x, ', ') WITHIN GROUP (ORDER BY x)" },
    { title: 'Dates', code: "GETDATE()  SYSDATETIME()  DATEADD(DAY, 7, d)\nDATEDIFF(DAY, a, b)  EOMONTH(d)  DATEFROMPARTS(y, m, 1)\nYEAR(d)  MONTH(d)  DATEPART(WEEKDAY, d)  FORMAT(d, 'yyyy-MM')  -- FORMAT is slow" },
    { title: 'SARGable dates', code: "WHERE d >= '2024-01-01' AND d < '2025-01-01'   -- seek\nWHERE YEAR(d) = 2024                           -- scan" },
    { title: 'Conversion & JSON', code: "TRY_CAST(x AS INT)  TRY_CONVERT(DATE, x, 23)\nJSON_VALUE(@j,'$.a.b')  JSON_QUERY(@j,'$.arr')  OPENJSON(@j,'$.arr')  FOR JSON PATH" },
    { title: 'Pivot', code: "SELECT SUM(CASE WHEN s = 'A' THEN 1 ELSE 0 END) AS A,\n       SUM(CASE WHEN s = 'B' THEN 1 ELSE 0 END) AS B\nFROM t;" },
  ],
}
