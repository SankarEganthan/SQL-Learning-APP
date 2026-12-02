import type { Module, Scene } from '../types'
import { T, custom, filterScene, flowScene, sortScene, vrows, vt } from './helpers'
import type { Row } from '../data/db'

const emps = T('hr.Employees')
const depts = T('hr.Departments')
const custs = T('shop.Customers')
const prods = T('shop.Products')
const res = (rows: Row[], cols: string[]) => ({ columns: cols, rows: rows.map((r) => cols.map((c) => r[c] ?? null)) })

/* ---------- reusable scenes ---------- */
const empCols = ['EmpId', 'Name', 'DeptId', 'Salary']
const tableAnatomy: Scene = custom([
  { caption: 'A TABLE is like a spreadsheet tab. This one is hr.Departments.', tables: [vt('hr.Departments', ['DeptId', 'DeptName'], vrows(depts, ['DeptId', 'DeptName'], 'DeptId'))] },
  { caption: 'Each ROW (green) is ONE thing: one department. Also called a record.', tables: [vt('hr.Departments', ['DeptId', 'DeptName'], vrows(depts, ['DeptId', 'DeptName'], 'DeptId').map((r, i) => ({ ...r, state: i === 1 ? 'hit' : 'dim' })))] },
  { caption: 'Each COLUMN (bright) is ONE fact about the thing. Also called a field/attribute. Every value in a column has the same data type.', tables: [vt('hr.Departments', ['DeptId', 'DeptName'], vrows(depts, ['DeptId', 'DeptName'], 'DeptId'), [0])] },
  { caption: 'DeptId is the PRIMARY KEY: unique + never NULL. It is the row\'s ID card.', tables: [vt('hr.Departments', ['DeptId 🔑', 'DeptName'], vrows(depts, ['DeptId', 'DeptName'], 'DeptId').map((r) => ({ ...r, state: 'new' })))] },
])

const pkfk: Scene = (() => {
  const E = vrows(emps.slice(0, 7), ['Name', 'DeptId'], 'EmpId', 'E')
  const D = vrows(depts.slice(0, 5), ['DeptId', 'DeptName'], 'DeptId', 'D')
  const links = emps.slice(0, 7).map((e) => [`E${e.EmpId}`, `D${e.DeptId}`] as [string, string])
  return custom([
    { caption: 'Two tables: Employees (left) and Departments (right).', tables: [vt('hr.Employees', ['Name', 'DeptId'], E), vt('hr.Departments', ['DeptId 🔑', 'DeptName'], D)] },
    { caption: 'Employees.DeptId is a FOREIGN KEY: it POINTS to a Departments row. Watch the lines.', tables: [vt('hr.Employees', ['Name', 'DeptId'], E), vt('hr.Departments', ['DeptId 🔑', 'DeptName'], D)], links },
    { caption: 'The database REFUSES a DeptId that does not exist in Departments. That is how data stays honest (referential integrity).', tables: [vt('hr.Employees', ['Name', 'DeptId'], [...E.slice(0, 3), { id: 'Ex', cells: ['New Guy', 99], state: 'warn' }]), vt('hr.Departments', ['DeptId 🔑', 'DeptName'], D)] },
  ])
})()

const nullScene: Scene = (() => {
  const rows = emps.filter((e) => (e.EmpId as number) >= 11 && (e.EmpId as number) <= 16)
  const base = vrows(rows, empCols, 'EmpId')
  const code = `SELECT Name, Salary FROM hr.Employees
WHERE Salary = NULL;      -- WRONG: returns nothing

SELECT Name, Salary FROM hr.Employees
WHERE Salary IS NULL;     -- RIGHT`
  return custom([
    { caption: 'Olivia\'s Salary is NULL = "unknown / not set". NULL is NOT zero and NOT empty text.', tables: [vt('hr.Employees', empCols, base.map((r) => ({ ...r, state: r.cells[3] === null ? 'warn' : undefined })))], code: undefined },
    { caption: 'Salary = NULL asks "is unknown equal to unknown?". Answer: UNKNOWN (not TRUE). WHERE keeps only TRUE → ZERO rows!', tables: [vt('hr.Employees', empCols, base.map((r) => ({ ...r, state: 'dim' })))], code: [0, 1] },
    { caption: 'IS NULL is the special test made for this. Now Olivia is found.', tables: [vt('hr.Employees', empCols, base.map((r) => ({ ...r, state: r.cells[3] === null ? 'hit' : 'dim' })))], code: [3, 4] },
  ], code)
})()

const logic3: Scene = custom([
  { caption: 'SQL has THREE truth values: TRUE, FALSE and UNKNOWN (because of NULL).', tables: [vt('AND truth table', ['A', 'B', 'A AND B'], [
    { id: '1', cells: ['TRUE', 'TRUE', 'TRUE'] }, { id: '2', cells: ['TRUE', 'FALSE', 'FALSE'] }, { id: '3', cells: ['TRUE', 'UNKNOWN', 'UNKNOWN'] }, { id: '4', cells: ['FALSE', 'UNKNOWN', 'FALSE'] }, { id: '5', cells: ['UNKNOWN', 'UNKNOWN', 'UNKNOWN'] }])] },
  { caption: 'Spot the UNKNOWN rows (amber). WHERE only keeps rows that evaluate to TRUE, so UNKNOWN is thrown away just like FALSE.', tables: [vt('AND truth table', ['A', 'B', 'A AND B'], [
    { id: '1', cells: ['TRUE', 'TRUE', 'TRUE'], state: 'hit' }, { id: '2', cells: ['TRUE', 'FALSE', 'FALSE'], state: 'dim' }, { id: '3', cells: ['TRUE', 'UNKNOWN', 'UNKNOWN'], state: 'warn' }, { id: '4', cells: ['FALSE', 'UNKNOWN', 'FALSE'], state: 'dim' }, { id: '5', cells: ['UNKNOWN', 'UNKNOWN', 'UNKNOWN'], state: 'warn' }])] },
  { caption: 'Trick to remember: FALSE AND anything = FALSE. TRUE OR anything = TRUE. Otherwise a NULL makes the answer UNKNOWN.', tables: [vt('OR truth table', ['A', 'B', 'A OR B'], [
    { id: '1', cells: ['TRUE', 'UNKNOWN', 'TRUE'], state: 'hit' }, { id: '2', cells: ['FALSE', 'UNKNOWN', 'UNKNOWN'], state: 'warn' }, { id: '3', cells: ['FALSE', 'FALSE', 'FALSE'] }])] },
])

const top3Code = `SELECT TOP (3) Name, Salary
FROM   hr.Employees
ORDER BY Salary DESC;`

const distinctScene: Scene = (() => {
  const all = vrows(custs.slice(0, 10), ['Name', 'Country'], 'CustId')
  const seen = new Set<string>()
  const uniq = all.filter((r) => !seen.has(String(r.cells[1])) && seen.add(String(r.cells[1])))
  const countries = [...new Set(custs.slice(0, 10).map((c) => c.Country))]
  const grp = (r: { cells: unknown[] }) => countries.indexOf(r.cells[1] as string)
  return custom([
    { caption: 'Many customers share a country, so the country repeats.', tables: [vt('shop.Customers', ['Name', 'Country'], all)], code: undefined },
    { caption: 'DISTINCT groups identical rows by color…', tables: [vt('shop.Customers', ['Name', 'Country'], all.map((r) => ({ ...r, group: grp(r) })))] },
    { caption: '…and keeps ONE row from each color. Duplicates fly away.', tables: [vt('Result', ['Name', 'Country'], uniq.map((r) => ({ ...r, group: grp(r), state: 'new' })))] },
  ], `SELECT DISTINCT Country\nFROM   shop.Customers;`)
})()

/* ---------- exercises ---------- */
const E = (id: string, level: 'Easy' | 'Medium' | 'Hard', title: string, task: string, uses: string[], hints: string[], solution: string, explain: Scene, rows: Row[], cols: string[], note?: string) =>
  ({ id, title, level, task, uses, hints, solution, explain, ...res(rows, cols), note })

const ex1 = [
  E('1-1', 'Easy', 'Customers from India', 'List the Name and City of every customer whose Country is India.', ['shop.Customers'],
    ['You need only 2 columns after SELECT.', 'Filter with WHERE Country = ...', 'Text values go in single quotes. In SQL Server, N\'India\' is the unicode form.'],
    `SELECT Name, City\nFROM   shop.Customers\nWHERE  Country = N'India';`,
    filterScene({ title: 'shop.Customers', cols: ['CustId', 'Name', 'City', 'Country'], rows: custs, idKey: 'CustId', test: (r) => r.Country === 'India', code: `SELECT Name, City\nFROM   shop.Customers\nWHERE  Country = N'India';`, whereLines: [2, 2], selectLines: [0, 0], selectCols: ['Name', 'City'] }),
    custs.filter((c) => c.Country === 'India'), ['Name', 'City']),
  E('1-2', 'Easy', 'Pricey products', 'Show Name and Price of products costing MORE than 100, most expensive first.', ['shop.Products'],
    ['Two ideas: a filter (WHERE) and a sort (ORDER BY).', 'ORDER BY comes AFTER WHERE.', 'Highest first = DESC.'],
    `SELECT Name, Price\nFROM   shop.Products\nWHERE  Price > 100\nORDER BY Price DESC;`,
    filterScene({ title: 'shop.Products', cols: ['ProdId', 'Name', 'Price'], rows: prods, idKey: 'ProdId', test: (r) => (r.Price as number) > 100, code: `SELECT Name, Price\nFROM   shop.Products\nWHERE  Price > 100\nORDER BY Price DESC;`, whereLines: [2, 2], selectLines: [0, 0], selectCols: ['Name', 'Price'] }),
    [...prods.filter((p) => (p.Price as number) > 100)].sort((a, b) => (b.Price as number) - (a.Price as number)), ['Name', 'Price']),
  E('1-3', 'Easy', 'Top 3 earners', 'Return the 3 highest-paid employees (Name, Salary).', ['hr.Employees'],
    ['TOP (n) limits how many rows come back.', 'TOP is meaningless without ORDER BY, so add one.', 'ORDER BY Salary DESC puts big salaries first.'],
    top3Code,
    sortScene({ title: 'hr.Employees', cols: ['Name', 'Salary'], rows: emps.slice(0, 8), idKey: 'EmpId', cmp: (a, b) => (b.Salary as number) - (a.Salary as number), code: top3Code, line: [2, 2], label: 'Salary DESC' }),
    [...emps].filter((e) => e.Salary !== null).sort((a, b) => (b.Salary as number) - (a.Salary as number)).slice(0, 3), ['Name', 'Salary']),
  E('1-4', 'Easy', 'Missing emails', 'Which customers have NO email on file? Show Name and City.', ['shop.Customers'],
    ['"No email" means the value is NULL.', 'You cannot use = for NULL.', 'Use IS NULL.'],
    `SELECT Name, City\nFROM   shop.Customers\nWHERE  Email IS NULL;`,
    filterScene({ title: 'shop.Customers', cols: ['CustId', 'Name', 'City', 'Email'], rows: custs, idKey: 'CustId', test: (r) => r.Email === null, code: `SELECT Name, City\nFROM   shop.Customers\nWHERE  Email IS NULL;`, whereLines: [2, 2], selectLines: [0, 0], selectCols: ['Name', 'City'], testNote: '(NULL tests need IS NULL)' }),
    custs.filter((c) => c.Email === null), ['Name', 'City']),
  E('1-5', 'Easy', 'Recent hires', 'List employees hired on or after 2022-01-01 with Name and HireDate, oldest hire first.', ['hr.Employees'],
    ['Dates can be compared like numbers.', 'Write the date as text: \'2022-01-01\' (ISO format is safest).', '>= means "on or after".'],
    `SELECT Name, HireDate\nFROM   hr.Employees\nWHERE  HireDate >= '2022-01-01'\nORDER BY HireDate;`,
    filterScene({ title: 'hr.Employees', cols: ['EmpId', 'Name', 'HireDate'], rows: emps, idKey: 'EmpId', test: (r) => (r.HireDate as string) >= '2022-01-01', code: `SELECT Name, HireDate\nFROM   hr.Employees\nWHERE  HireDate >= '2022-01-01'\nORDER BY HireDate;`, whereLines: [2, 2], selectLines: [0, 0], selectCols: ['Name', 'HireDate'] }),
    emps.filter((e) => (e.HireDate as string) >= '2022-01-01').sort((a, b) => (a.HireDate as string).localeCompare(b.HireDate as string)), ['Name', 'HireDate']),
  E('1-6', 'Easy', 'Which countries?', 'List each country our customers live in, once only, A to Z.', ['shop.Customers'],
    ['Without help you get one row per customer.', 'DISTINCT removes duplicate rows.', 'ORDER BY Country sorts A→Z (ASC is the default).'],
    `SELECT DISTINCT Country\nFROM   shop.Customers\nORDER BY Country;`, distinctScene,
    [...new Set(custs.map((c) => c.Country as string))].sort().map((Country) => ({ Country })), ['Country']),
  E('1-7', 'Medium', 'Mid-range staff in two departments', 'Employees in department 1 or 2 whose salary is between 60000 and 100000 (inclusive). Show Name, DeptId, Salary ordered by Salary then Name.', ['hr.Employees'],
    ['IN (1, 2) is a short way to write DeptId = 1 OR DeptId = 2.', 'BETWEEN a AND b includes both ends.', 'Combine tests with AND. Sort by two columns: ORDER BY Salary, Name.'],
    `SELECT Name, DeptId, Salary\nFROM   hr.Employees\nWHERE  DeptId IN (1, 2)\n  AND  Salary BETWEEN 60000 AND 100000\nORDER BY Salary, Name;`,
    filterScene({ title: 'hr.Employees', cols: ['EmpId', 'Name', 'DeptId', 'Salary'], rows: emps, idKey: 'EmpId', test: (r) => [1, 2].includes(r.DeptId as number) && r.Salary !== null && (r.Salary as number) >= 60000 && (r.Salary as number) <= 100000, code: `SELECT Name, DeptId, Salary\nFROM   hr.Employees\nWHERE  DeptId IN (1, 2)\n  AND  Salary BETWEEN 60000 AND 100000\nORDER BY Salary, Name;`, whereLines: [2, 3], selectLines: [0, 0], selectCols: ['Name', 'DeptId', 'Salary'], testNote: 'Both conditions must be TRUE.' }),
    emps.filter((e) => [1, 2].includes(e.DeptId as number) && e.Salary !== null && (e.Salary as number) >= 60000 && (e.Salary as number) <= 100000).sort((a, b) => (a.Salary as number) - (b.Salary as number) || (a.Name as string).localeCompare(b.Name as string)), ['Name', 'DeptId', 'Salary']),
  E('1-8', 'Medium', 'Names starting with C, or out of stock', 'Show products whose Name starts with the letter C OR whose Stock is 0. Columns: Name, Stock. Order by Name.', ['shop.Products'],
    ['LIKE with % is a wildcard: \'C%\' = starts with C.', 'Join the two ideas with OR.', 'Out of stock means Stock = 0.'],
    `SELECT Name, Stock\nFROM   shop.Products\nWHERE  Name LIKE 'C%'\n   OR  Stock = 0\nORDER BY Name;`,
    filterScene({ title: 'shop.Products', cols: ['ProdId', 'Name', 'Stock'], rows: prods, idKey: 'ProdId', test: (r) => (r.Name as string).startsWith('C') || r.Stock === 0, code: `SELECT Name, Stock\nFROM   shop.Products\nWHERE  Name LIKE 'C%'\n   OR  Stock = 0\nORDER BY Name;`, whereLines: [2, 3], selectLines: [0, 0], selectCols: ['Name', 'Stock'], testNote: 'Either condition being TRUE is enough.' }),
    prods.filter((p) => (p.Name as string).startsWith('C') || p.Stock === 0).sort((a, b) => (a.Name as string).localeCompare(b.Name as string)), ['Name', 'Stock']),
  E('1-9', 'Hard', 'Low or unknown salary (the NULL trap)', 'List employees whose salary is below 60000 OR not known yet. Show Name, Salary. Order by Name.', ['hr.Employees'],
    ['WHERE Salary < 60000 alone MISSES people with NULL salary.', 'NULL < 60000 is UNKNOWN, so the row is discarded.', 'Add OR Salary IS NULL.'],
    `SELECT Name, Salary\nFROM   hr.Employees\nWHERE  Salary < 60000\n   OR  Salary IS NULL\nORDER BY Name;`,
    filterScene({ title: 'hr.Employees', cols: ['EmpId', 'Name', 'Salary'], rows: emps, idKey: 'EmpId', test: (r) => r.Salary === null || (r.Salary as number) < 60000, code: `SELECT Name, Salary\nFROM   hr.Employees\nWHERE  Salary < 60000\n   OR  Salary IS NULL\nORDER BY Name;`, whereLines: [2, 3], selectLines: [0, 0], selectCols: ['Name', 'Salary'], testNote: 'Watch Olivia (NULL salary).' }),
    emps.filter((e) => e.Salary === null || (e.Salary as number) < 60000).sort((a, b) => (a.Name as string).localeCompare(b.Name as string)), ['Name', 'Salary'],
    'Without the IS NULL part you would get 6 rows instead of 7 — the classic silent bug.'),
]

/* ---------- interview ---------- */
const mkQ = (id: string, level: 'Junior' | 'Mid' | 'Senior', q: string, short: string, deep: string[], scene: Scene, mistakes: string[], followups: string[]) => ({ id, level, q, short, deep, scene, mistakes, followups })

const interview1 = [
  mkQ('1-1', 'Junior', 'What is the difference between a PRIMARY KEY, a UNIQUE key and a FOREIGN KEY?',
    'PRIMARY KEY uniquely identifies each row (unique, NOT NULL, one per table). UNIQUE also forbids duplicates but allows one NULL (SQL Server) and you can have many. FOREIGN KEY points to a key in another table and enforces that the referenced row exists.',
    ['A PRIMARY KEY creates a clustered index by default in SQL Server (you can choose non-clustered).', 'UNIQUE constraints create a unique non-clustered index by default; SQL Server allows only ONE NULL in a UNIQUE column.', 'A FOREIGN KEY does not auto-create an index on the child column — add one yourself for JOIN and delete performance.', 'FKs can cascade (ON DELETE CASCADE / SET NULL) or block (NO ACTION, the default).'],
    pkfk, ['Saying a table can have many primary keys (only one, but it may be composite).', 'Forgetting FKs are not indexed automatically.'], ['Can a primary key be composite?', 'What happens when you delete a parent row that has children?']),
  mkQ('1-2', 'Junior', 'What is NULL and why does "WHERE col = NULL" return nothing?',
    'NULL means unknown/missing, not zero or empty. Any comparison with NULL (=, <>, <, >) yields UNKNOWN, and WHERE only keeps TRUE rows. Use IS NULL / IS NOT NULL.',
    ['SQL uses three-valued logic: TRUE, FALSE, UNKNOWN.', 'NULL = NULL is UNKNOWN, not TRUE.', 'Aggregates (SUM, AVG, MIN, MAX, COUNT(col)) ignore NULLs; COUNT(*) counts rows.', 'ISNULL(x, 0) / COALESCE(x, 0) replace NULL with a value.', 'SET ANSI_NULLS OFF would change the = NULL behavior, but it is deprecated — never rely on it.'],
    nullScene, ['Writing = NULL or <> NULL.', 'Assuming NULL equals empty string or 0.'], ['How does NULL affect ORDER BY?', 'What does AVG do with NULL values?']),
  mkQ('1-3', 'Mid', 'Explain three-valued logic. Where does it bite in real queries?',
    'Predicates evaluate to TRUE, FALSE or UNKNOWN. WHERE, ON and HAVING keep only TRUE; CHECK constraints accept anything that is NOT FALSE. It bites with NOT IN + NULL, <> filters that silently drop NULL rows, and outer-join filters.',
    ['NOT (UNKNOWN) is still UNKNOWN, so NOT IN (1, NULL) never returns rows.', '`WHERE Status <> \'X\'` drops rows with NULL Status.', 'CHECK (Salary >= 0) passes when Salary is NULL (UNKNOWN is not FALSE).', 'Use NOT EXISTS instead of NOT IN when the subquery column is nullable.'],
    logic3, ['Believing NOT IN and NOT EXISTS are interchangeable.', 'Forgetting that CHECK allows NULL.'], ['Rewrite a NOT IN query safely.', 'How would you find rows where Status is not X including NULLs?']),
  mkQ('1-4', 'Junior', 'Why should you avoid SELECT * in production code?',
    'It reads unnecessary columns (more I/O, memory, network), blocks covering-index seeks, breaks when columns are added/reordered, and hides intent.',
    ['A narrow index can answer a query only if every selected column is in the index; SELECT * forces key lookups into the clustered index.', 'Views/ETL/ORMs that depend on column order break after ALTER TABLE.', 'Exposes sensitive columns accidentally.', 'Fine for ad-hoc exploration and for EXISTS (SELECT 1 / *) — the optimizer ignores the select list there.'],
    custom([
      { caption: 'You only need Name and Salary…', tables: [vt('hr.Employees', ['Name', 'Salary'], vrows(emps.slice(0, 5), ['Name', 'Salary'], 'EmpId'))] },
      { caption: 'SELECT * drags every column along (wasted reading!).', tables: [vt('hr.Employees', ['EmpId', 'Name', 'DeptId', 'ManagerId', 'Salary', 'HireDate'], vrows(emps.slice(0, 5), ['EmpId', 'Name', 'DeptId', 'ManagerId', 'Salary', 'HireDate'], 'EmpId'), [0, 2, 3, 5])] },
      { caption: 'Naming columns keeps the result lean and index-friendly.', tables: [vt('Result', ['Name', 'Salary'], vrows(emps.slice(0, 5), ['Name', 'Salary'], 'EmpId').map((r) => ({ ...r, state: 'new' as const })))] },
    ], `-- avoid\nSELECT * FROM hr.Employees;\n-- prefer\nSELECT Name, Salary FROM hr.Employees;`),
    ['Saying "it is slower because of the star symbol".', 'Not mentioning covering indexes.'], ['Is SELECT * inside EXISTS a problem?']),
  mkQ('1-5', 'Mid', 'TOP vs OFFSET-FETCH — when do you use which, and what makes paging deterministic?',
    'TOP (n) [WITH TIES] returns the first n rows by ORDER BY. OFFSET m ROWS FETCH NEXT n ROWS ONLY skips m rows — used for paging and requires ORDER BY. Paging is only deterministic if the ORDER BY is unique (add a tiebreaker like the primary key).',
    ['Without a unique ORDER BY, ties can move between pages → duplicates/missing rows.', 'Large OFFSET values are slow (SQL Server still reads and discards rows); use keyset pagination (WHERE Id > @last ORDER BY Id) for deep pages.', 'TOP WITH TIES returns extra rows that tie with the last row.', 'ORDER BY inside views/subqueries is not allowed unless TOP/OFFSET is present, and does not guarantee the final order.'],
    sortScene({ title: 'hr.Employees', cols: ['Name', 'Salary'], rows: emps.slice(0, 8), idKey: 'EmpId', cmp: (a, b) => (b.Salary as number) - (a.Salary as number) || (a.EmpId as number) - (b.EmpId as number), code: `SELECT Name, Salary FROM hr.Employees\nORDER BY Salary DESC, EmpId\nOFFSET 0 ROWS FETCH NEXT 3 ROWS ONLY;`, line: [1, 2], label: 'Salary DESC, EmpId (unique tiebreaker)' }),
    ['Paging with a non-unique ORDER BY.', 'Using OFFSET for million-row deep paging.'], ['What is keyset pagination?', 'What does WITH TIES do?']),
  mkQ('1-6', 'Junior', 'CHAR vs VARCHAR vs NVARCHAR?',
    'CHAR(n) is fixed length (padded). VARCHAR(n) is variable length, 1 byte/char (code-page). NVARCHAR(n) is variable length Unicode, 2 bytes/char — use it for names/text that may include any language.',
    ['VARCHAR(MAX)/NVARCHAR(MAX) go up to 2 GB but can be slower and cannot be indexed key columns.', 'Mismatched types in a JOIN or WHERE (e.g. VARCHAR column vs NVARCHAR literal) cause implicit conversion that can kill index seeks.', 'Prefix string literals with N for Unicode: N\'Café\'.', 'SQL Server 2019+ UTF-8 collations let VARCHAR store Unicode.'],
    flowScene(['CHAR(5)', 'VARCHAR(5)', 'NVARCHAR(5)'], ['CHAR(5) stores "Hi" as "Hi   " — always 5 bytes.', 'VARCHAR(5) stores "Hi" in just 2 bytes (+ small overhead).', 'NVARCHAR(5) stores "Hi" in 4 bytes (2 bytes per char) but can hold ANY language.']),
    ['Using NVARCHAR(MAX) everywhere.', 'Comparing a VARCHAR column to an NVARCHAR parameter (implicit conversion).'], ['What is an implicit conversion and why is it dangerous?']),
  mkQ('1-7', 'Mid', 'Are rows returned in a guaranteed order without ORDER BY?',
    'No. SQL tables are unordered sets. The order you see depends on the plan/index used and can change. Only ORDER BY guarantees order.',
    ['A clustered index scan often returns rows in key order, tempting people to rely on it — it can change with parallelism or a different plan.', 'Never rely on insertion order or "it was always sorted".', 'Tests that pass on dev can fail in prod when the plan changes.'],
    sortScene({ title: 'hr.Employees', cols: ['Name', 'Salary'], rows: emps.slice(0, 6), idKey: 'EmpId', cmp: (a, b) => (a.Name as string).localeCompare(b.Name as string), code: `SELECT Name, Salary FROM hr.Employees\nORDER BY Name;`, line: [1, 1], label: 'Name' }),
    ['Relying on clustered index order.'], ['Does a view with ORDER BY guarantee sorted output?']),
] as Module['interview']

/* ---------- lessons ---------- */
const filterExample = filterScene({ title: 'hr.Employees', cols: ['EmpId', 'Name', 'Salary'], rows: emps.slice(0, 10), idKey: 'EmpId', test: (r) => (r.Salary as number) > 90000, code: `SELECT Name, Salary\nFROM   hr.Employees\nWHERE  Salary > 90000;`, whereLines: [2, 2], selectLines: [0, 0], selectCols: ['Name', 'Salary'] })

export const m1: Module = {
  id: 'm1', title: 'Foundations', emoji: '🧱', color: '#6366f1',
  blurb: 'Tables, keys, SELECT, WHERE, ORDER BY, TOP, DISTINCT and the NULL trap.',
  lessons: [
    {
      id: '1-1', title: 'Tables, rows, columns & keys', emoji: '🗄️',
      analogy: { title: 'A filing cabinet of spreadsheets', text: 'A database is a cabinet. Each drawer is a TABLE (like one spreadsheet tab). Each card in a drawer is a ROW. Each line on the card is a COLUMN. The card number that makes each card unique is the PRIMARY KEY. A note on a card saying "see card #3 in the other drawer" is a FOREIGN KEY.' },
      sections: [
        { heading: 'Anatomy of a table', text: 'Press Play and watch each part light up.', scene: tableAnatomy },
        { heading: 'Keys connect tables', text: 'Instead of typing the department name on every employee, we store only the department\'s ID and point to it.', scene: pkfk },
      ],
      remember: ['Row = one thing. Column = one fact.', 'PRIMARY KEY = unique ID card, never NULL.', 'FOREIGN KEY = pointer to another table\'s key; the database checks it exists.'],
      quiz: [
        { q: 'Which column type uniquely identifies a row?', options: ['Foreign key', 'Primary key', 'Any text column'], answer: 1, why: 'The primary key is unique and never NULL.' },
        { q: 'Employees.DeptId = 99 but no department 99 exists. What happens on INSERT?', options: ['It works', 'SQL Server rejects it (FK violation)', 'DeptId becomes NULL'], answer: 1, why: 'The foreign key constraint blocks values that do not exist in the parent table.' },
      ],
    },
    {
      id: '1-2', title: 'SELECT & WHERE', emoji: '🔍',
      analogy: { title: 'Choosing from a menu with a sieve', text: 'SELECT chooses WHICH COLUMNS you want to see. WHERE is a sieve: it checks every row, and only rows where the test is TRUE fall through.' },
      sections: [
        { heading: 'Watch WHERE filter rows, then SELECT pick columns', text: 'SQL reads FROM first, then WHERE, and SELECT last — even though you write SELECT first.', scene: filterExample },
        { heading: 'Combining tests: AND, OR, IN, BETWEEN, LIKE', text: 'AND = both must be TRUE. OR = at least one. IN (a,b) = shortcut for OR. BETWEEN includes both ends. LIKE \'C%\' = starts with C.', scene: filterScene({ title: 'shop.Products', cols: ['ProdId', 'Name', 'Price'], rows: prods, idKey: 'ProdId', test: (r) => (r.Price as number) >= 40 && (r.Price as number) <= 150, code: `SELECT Name, Price\nFROM   shop.Products\nWHERE  Price BETWEEN 40 AND 150;`, whereLines: [2, 2], selectLines: [0, 0], selectCols: ['Name', 'Price'] }) },
      ],
      remember: ['SELECT = which columns. WHERE = which rows.', 'WHERE keeps only rows that are TRUE.', 'BETWEEN includes both ends; IN is a tidy OR.'],
      quiz: [
        { q: 'Which clause filters ROWS?', options: ['SELECT', 'WHERE', 'ORDER BY'], answer: 1, why: 'WHERE tests each row; SELECT only chooses columns.' },
        { q: 'Does BETWEEN 40 AND 150 include 150?', options: ['Yes', 'No'], answer: 0, why: 'BETWEEN is inclusive on both ends.' },
      ],
    },
    {
      id: '1-3', title: 'ORDER BY, TOP & DISTINCT', emoji: '🔢',
      analogy: { title: 'Lining people up', text: 'ORDER BY lines the rows up (like students by height). TOP takes the first few in line. DISTINCT says "only one of each, please".' },
      sections: [
        { heading: 'ORDER BY + TOP', text: 'Ask for the 3 highest salaries. Order first, then take the top of the line.', scene: sortScene({ title: 'hr.Employees', cols: ['Name', 'Salary'], rows: emps.slice(0, 8), idKey: 'EmpId', cmp: (a, b) => (b.Salary as number) - (a.Salary as number), code: top3Code, line: [2, 2], label: 'Salary DESC' }) },
        { heading: 'DISTINCT removes duplicates', text: 'Same color = same value. DISTINCT keeps one per color.', scene: distinctScene },
      ],
      remember: ['ORDER BY is the ONLY way to guarantee order.', 'ASC = small→big (default). DESC = big→small.', 'TOP needs ORDER BY to be meaningful. DISTINCT drops duplicate rows.'],
      quiz: [
        { q: 'Default sort direction?', options: ['ASC', 'DESC'], answer: 0, why: 'ASC is the default.' },
        { q: 'Is TOP (3) without ORDER BY predictable?', options: ['Yes', 'No — any 3 rows'], answer: 1, why: 'Without ORDER BY, "first" has no meaning.' },
      ],
    },
    {
      id: '1-4', title: 'NULL — the unknown value', emoji: '❓',
      analogy: { title: 'A sealed envelope', text: 'NULL is a sealed envelope: you don\'t know what is inside. Is the envelope equal to another sealed envelope? You cannot say. Is it greater than 5? You cannot say. That "cannot say" is UNKNOWN.' },
      sections: [
        { heading: '= NULL fails, IS NULL works', text: 'Watch what happens to Olivia, whose salary has not been decided.', scene: nullScene },
        { heading: 'Three-valued logic', text: 'AND / OR with UNKNOWN. WHERE keeps only TRUE.', scene: logic3 },
      ],
      remember: ['NULL = unknown, not 0, not empty text.', 'Use IS NULL / IS NOT NULL — never = NULL.', 'WHERE throws away FALSE and UNKNOWN rows.'],
      quiz: [
        { q: 'NULL = NULL evaluates to…', options: ['TRUE', 'FALSE', 'UNKNOWN'], answer: 2, why: 'Comparing unknowns gives UNKNOWN.' },
        { q: 'WHERE Salary < 60000 — is a NULL-salary employee returned?', options: ['Yes', 'No'], answer: 1, why: 'NULL < 60000 is UNKNOWN → row discarded.' },
      ],
    },
  ],
  exercises: ex1,
  interview: interview1,
  cheat: [
    { title: 'SELECT skeleton', code: 'SELECT col1, col2\nFROM   schema.Table\nWHERE  col1 > 10\nORDER BY col2 DESC;' },
    { title: 'Filters', code: "WHERE a IN (1, 2) AND b BETWEEN 10 AND 20\n  AND name LIKE N'C%'  AND email IS NULL" },
    { title: 'TOP / paging / DISTINCT', code: 'SELECT TOP (3) ... ORDER BY x DESC;\nORDER BY id OFFSET 20 ROWS FETCH NEXT 10 ROWS ONLY;\nSELECT DISTINCT Country FROM shop.Customers;' },
    { title: 'NULL rules', code: 'x = NULL   -- never TRUE\nx IS NULL  -- correct\nNOT IN with NULL in list -> returns nothing!' },
  ],
}
