import type { Module, Scene, VRow } from '../types'
import { T, custom, flowScene, vrows, vt } from './helpers'
import { E, Q, cmpS, d2, grid, num } from './kit'

const custs = T('shop.Customers')
const prods = T('shop.Products')
const orders = T('shop.Orders')
const emps = T('hr.Employees')

/* ---------- scenes ---------- */
const cCols = ['CustId', 'Name', 'City', 'Country']
const lastC = vrows(custs.slice(-4), cCols, 'CustId')
const newRow: VRow = { id: 'new', cells: [21, 'Zeta Mart', 'Pune', 'India'], state: 'new' }
const insertScene: Scene = custom([
  { caption: 'shop.Customers currently ends at CustId 20.', tables: [vt('shop.Customers (last rows)', cCols, lastC)] },
  { caption: 'INSERT adds a brand-new row at the end. CustId is IDENTITY, so SQL Server picks the next number (21) for you.', tables: [vt('shop.Customers (last rows)', cCols, [...lastC, newRow])], code: [0, 1] },
  { caption: 'Constraints guard the door: Name is NOT NULL. A row without a Name is REJECTED and nothing is added.', tables: [vt('shop.Customers (last rows)', cCols, [...lastC, { id: 'bad', cells: [22, null, 'Pune', 'India'], state: 'warn' }])], code: [0, 1] },
], `INSERT INTO shop.Customers (Name, City, Country, CreatedAt)\nVALUES (N'Zeta Mart', N'Pune', N'India', '2024-12-01');`)

const pCols = ['ProdId', 'Name', 'CatId', 'Price']
const toys = prods.filter((p) => num(p.CatId) === 4)
const updScene: Scene = (() => {
  const base = vrows(prods.slice(7, 12), pCols, 'ProdId')
  const after = (all: boolean) => base.map((r) => ({ ...r, cells: [r.cells[0], r.cells[1], r.cells[2], d2(num(r.cells[3]) * 1.1)], state: (all || num(r.cells[2]) === 4 ? 'warn' : 'normal') as 'warn' | 'normal' }))
  return custom([
    { caption: 'Five products. Goal: raise prices of Toys (CatId 4) by 10%.', tables: [vt('shop.Products', pCols, base)] },
    { caption: 'DANGER: UPDATE without WHERE changes EVERY row. Everything turns amber!', tables: [vt('shop.Products', pCols, after(true))], code: [0, 1] },
    { caption: 'With WHERE CatId = 4 only matching rows change. Always write WHERE first, test it with SELECT.', tables: [vt('shop.Products', pCols, after(false))], code: [0, 2] },
  ], `UPDATE shop.Products\nSET    Price = Price * 1.10\nWHERE  CatId = 4;`)
})()

const neverOrdered = custs.filter((c) => !orders.some((o) => o.CustId === c.CustId))
const delScene: Scene = (() => {
  const sample = [...neverOrdered.slice(0, 3), ...custs.slice(0, 2)]
  const base = vrows(sample, cCols, 'CustId')
  return custom([
    { caption: 'Customers 1 and 2 have orders; the first three have none.', tables: [vt('shop.Customers', cCols, base.map((r, i) => ({ ...r, state: i < 3 ? ('warn' as const) : undefined })))] },
    { caption: 'DELETE removes only the rows the WHERE finds — and logs every deleted row.', tables: [vt('shop.Customers', cCols, base.slice(3))], code: [0, 3] },
    { caption: 'If a child row still points to the customer (an order), the FOREIGN KEY blocks the delete.', tables: [vt('shop.Customers', cCols, base.map((r, i) => ({ ...r, state: i >= 3 ? ('warn' as const) : undefined })))], code: [0, 3] },
  ], `DELETE c\nFROM   shop.Customers AS c\nWHERE  NOT EXISTS (SELECT 1 FROM shop.Orders AS o\n                   WHERE o.CustId = c.CustId);`)
})()

const mergeScene: Scene = (() => {
  const tgt = vrows(prods.filter((p) => ['Laptop', 'Phone'].includes(String(p.Name))), ['Name', 'Price'], 'ProdId')
  const src = [{ id: 's1', cells: ['Laptop', 1250] as (string | number)[] }, { id: 's2', cells: ['Tablet', 450] as (string | number)[] }]
  return custom([
    { caption: 'Target = shop.Products. Source = new prices from a supplier file.', tables: [vt('Target', ['Name', 'Price'], tgt), vt('Source', ['Name', 'Price'], src)], code: [0, 2] },
    { caption: 'MERGE matches rows on Name. Laptop exists (MATCHED), Tablet does not (NOT MATCHED).', tables: [vt('Target', ['Name', 'Price'], tgt.map((r, i) => ({ ...r, state: i === 0 ? ('hit' as const) : ('dim' as const) }))), vt('Source', ['Name', 'Price'], src.map((r, i) => ({ ...r, state: i === 0 ? ('hit' as const) : ('warn' as const) })))], code: [1, 2] },
    { caption: 'MATCHED → UPDATE the price. NOT MATCHED → INSERT a new row. One statement = "upsert".', tables: [vt('Target after MERGE', ['Name', 'Price'], [{ id: 'a', cells: ['Laptop', 1250], state: 'warn' }, { id: 'b', cells: ['Phone', 800] }, { id: 'c', cells: ['Tablet', 450], state: 'new' }])], code: [3, 5] },
  ], `MERGE shop.Products AS t\nUSING (VALUES (N'Laptop', 1250), (N'Tablet', 450)) AS s(Name, Price)\n   ON t.Name = s.Name\nWHEN MATCHED THEN UPDATE SET t.Price = s.Price\nWHEN NOT MATCHED THEN\n     INSERT (Name, CatId, Price, Stock) VALUES (s.Name, 1, s.Price, 10);`)
})()

const outputScene: Scene = custom([
  { caption: 'UPDATE changes the table…', tables: [vt('shop.Products', ['Name', 'Price'], toys.map((p) => ({ id: String(p.ProdId), cells: [p.Name, d2(num(p.Price))] })))], code: [0, 2] },
  { caption: 'OUTPUT hands back the BEFORE (deleted.) and AFTER (inserted.) values in the same statement. No second query, no race.', tables: [vt('OUTPUT result', ['Name', 'OldPrice', 'NewPrice'], toys.map((p) => ({ id: String(p.ProdId), cells: [p.Name, d2(num(p.Price)), d2(num(p.Price) * 1.1)], state: 'new' as const })))], code: [1, 2] },
], `UPDATE shop.Products\nSET    Price = Price * 1.10\nOUTPUT inserted.Name, deleted.Price AS OldPrice, inserted.Price AS NewPrice\nWHERE  CatId = 4;`)

const safeTran: Scene = flowScene(
  ['BEGIN TRAN', 'SELECT (preview)', 'UPDATE / DELETE', 'Check @@ROWCOUNT', 'COMMIT or ROLLBACK'],
  ['Open a transaction so you can still undo.', 'First run the same WHERE as a SELECT: do the rows look right?', 'Run the change.', 'Is the number of affected rows what you expected?', 'Yes → COMMIT. No → ROLLBACK and nothing is changed.'],
  `BEGIN TRAN;\nSELECT * FROM shop.Products WHERE CatId = 4;\nUPDATE shop.Products SET Price = Price * 1.1 WHERE CatId = 4;\nSELECT @@ROWCOUNT;   -- expect 2\nCOMMIT;  -- or ROLLBACK;`,
  [[0, 0], [1, 1], [2, 2], [3, 3], [4, 4]],
)

const compare: Scene = custom([
  { caption: 'Three ways to get rid of data. Differences matter in interviews and on Friday afternoons.', tables: [vt('Comparison', ['Command', 'Removes', 'WHERE?', 'Logged', 'Identity reset', 'Undo (in tran)'], [
    { id: '1', cells: ['DELETE', 'chosen rows', 'yes', 'row by row', 'no', 'yes'], state: 'hit' },
    { id: '2', cells: ['TRUNCATE', 'ALL rows', 'no', 'page deallocation', 'yes', 'yes'], state: 'warn' },
    { id: '3', cells: ['DROP', 'table itself', 'no', 'metadata', '-', 'yes'], state: 'dim' }])] },
  { caption: 'TRUNCATE is fast because it throws away whole pages instead of deleting row by row. It is blocked if another table has a FOREIGN KEY to it, and needs ALTER permission.', tables: [] , flow: { nodes: ['DELETE (rows)', 'TRUNCATE (pages)', 'DROP (table)'], active: 1 } },
], `DELETE FROM dbo.AuditLog WHERE LogId < 100;\nTRUNCATE TABLE dbo.AuditLog;\nDROP TABLE dbo.AuditLog;`)

const constraints: Scene = custom([
  { caption: 'Constraints are rules the DATABASE enforces for everyone, forever.', tables: [vt('Constraint', ['Type', 'Stops…'], [
    { id: '1', cells: ['PRIMARY KEY', 'duplicates & NULL in the ID'], state: 'hit' },
    { id: '2', cells: ['FOREIGN KEY', 'pointing at a missing parent row'], state: 'hit' },
    { id: '3', cells: ['UNIQUE', 'duplicate values (one NULL allowed)'], state: 'hit' },
    { id: '4', cells: ['CHECK', 'values failing a rule (Rating 1–5)'], state: 'hit' },
    { id: '5', cells: ['DEFAULT', 'nothing — fills a value when you omit it'], state: 'new' },
    { id: '6', cells: ['NOT NULL', 'missing values'], state: 'hit' }])] },
  { caption: 'Watch a bad insert get rejected by CHECK (Rating BETWEEN 1 AND 5).', tables: [vt('shop.Reviews', ['ReviewId', 'ProdId', 'Rating'], [{ id: 'a', cells: [1, 5, 4], state: 'new' }, { id: 'b', cells: [2, 5, 9], state: 'warn' }])], code: [0, 8] },
], `CREATE TABLE shop.Reviews (\n  ReviewId  INT IDENTITY(1,1) PRIMARY KEY,\n  ProdId    INT NOT NULL REFERENCES shop.Products(ProdId),\n  Rating    TINYINT NOT NULL CHECK (Rating BETWEEN 1 AND 5),\n  Comment   NVARCHAR(500) NULL,\n  CreatedAt DATETIME2 NOT NULL DEFAULT SYSDATETIME()\n);`)

const batchDelete: Scene = flowScene(
  ['DELETE TOP (5000)', 'check @@ROWCOUNT', 'loop', 'done'],
  ['Delete a small batch (e.g. 5,000 rows) so locks stay short and the log stays small.', 'Did we delete anything? If @@ROWCOUNT = 0 we are finished.', 'Repeat (optionally WAITFOR DELAY to let others work).', 'All old rows gone without one giant blocking transaction.'],
  `WHILE 1 = 1\nBEGIN\n  DELETE TOP (5000) FROM dbo.AuditLog\n  WHERE ChangedAt < DATEADD(YEAR, -2, SYSDATETIME());\n  IF @@ROWCOUNT = 0 BREAK;\nEND`,
  [[2, 3], [4, 4], [1, 1], undefined],
)

const identityScene: Scene = custom([
  { caption: 'After INSERT you often need the new ID. Three functions look alike but behave differently:', tables: [vt('Get the new identity', ['Function', 'Scope', 'Safe?'], [
    { id: '1', cells: ['SCOPE_IDENTITY()', 'this session + this scope', 'YES — use this'], state: 'hit' },
    { id: '2', cells: ['@@IDENTITY', 'this session, ANY scope (triggers!)', 'risky'], state: 'warn' },
    { id: '3', cells: ['IDENT_CURRENT(\'table\')', 'any session', 'race-prone'], state: 'warn' },
    { id: '4', cells: ['OUTPUT inserted.Id', 'the statement itself', 'YES — best for multi-row'], state: 'new' }])] },
], `INSERT INTO shop.Categories (CatName) VALUES (N'Sports');\nSELECT SCOPE_IDENTITY() AS NewId;`)

/* ---------- expected results ---------- */
const prodAfterBooks = prods.filter((p) => num(p.CatId) === 2).map((p) => ({ Name: p.Name, Stock: num(p.Stock) + 50 })).sort((a, b) => cmpS(a.Name, b.Name))
const empsDept5 = emps.filter((e) => num(e.DeptId) === 5).sort((a, b) => cmpS(a.Name, b.Name))
const expensive = prods.filter((p) => num(p.Price) >= 300).length

const ex4 = [
  E('4-1', 'Easy', 'Add a customer', 'Insert a new customer: Name Zeta Mart, City Pune, Country India, no email, CreatedAt 2024-12-01. Then SELECT Name, City, Country, Email for that customer.', ['shop.Customers'],
    ['INSERT INTO table (columns) VALUES (values).', 'Skip CustId (IDENTITY) and Email (NULLable).', 'Finish with SELECT … WHERE Name = N\'Zeta Mart\'.'],
    `INSERT INTO shop.Customers (Name, City, Country, CreatedAt)\nVALUES (N'Zeta Mart', N'Pune', N'India', '2024-12-01');\n\nSELECT Name, City, Country, Email\nFROM   shop.Customers\nWHERE  Name = N'Zeta Mart';`, insertScene,
    grid(['Name', 'City', 'Country', 'Email'], [['Zeta Mart', 'Pune', 'India', null]]), '⚠ Data-changing exercise. To reset, re-run SQLTraining_Setup_All.sql.'),
  E('4-2', 'Easy', 'Copy rows into a temp table', 'Copy all products with Price >= 300 into a temp table #Expensive (SELECT … INTO). Then return the number of rows as Cnt.', ['shop.Products'],
    ['SELECT columns INTO #Name FROM … WHERE … creates AND fills the table.', 'Names starting with # are temporary (live until your session ends).', 'Then SELECT COUNT(*) AS Cnt FROM #Expensive.'],
    `SELECT ProdId, Name, Price\nINTO   #Expensive\nFROM   shop.Products\nWHERE  Price >= 300;\n\nSELECT COUNT(*) AS Cnt FROM #Expensive;`,
    custom([{ caption: 'The three products with Price ≥ 300 are copied into a brand-new temp table.', tables: [vt('#Expensive', ['ProdId', 'Name', 'Price'], vrows(prods.filter((p) => num(p.Price) >= 300), ['ProdId', 'Name', 'Price'], 'ProdId').map((r) => ({ ...r, state: 'new' as const })))] }]),
    grid(['Cnt'], [[expensive]])),
  E('4-3', 'Easy', '10% raise for Support', 'Give every employee in department 5 a 10% raise. Then SELECT Name, Salary for department 5 ordered by Name.', ['hr.Employees'],
    ['UPDATE table SET column = expression WHERE condition.', 'Salary * 1.10', 'Don\'t forget the WHERE — preview with SELECT first!'],
    `UPDATE hr.Employees\nSET    Salary = Salary * 1.10\nWHERE  DeptId = 5;\n\nSELECT Name, Salary\nFROM   hr.Employees\nWHERE  DeptId = 5\nORDER BY Name;`, updScene,
    grid(['Name', 'Salary'], empsDept5.map((e) => [e.Name as string, d2(num(e.Salary) * 1.1)])), '⚠ Data-changing. Re-run the setup script to reset. Expected salaries appear with 2 decimals because the column is DECIMAL(10,2).'),
  E('4-4', 'Medium', 'Restock all Books (UPDATE with JOIN)', 'Add 50 to Stock for every product in the category named Books (use the category NAME, not its id). Then SELECT Name, Stock of those products ordered by Name.', ['shop.Products', 'shop.Categories'],
    ['T-SQL allows UPDATE alias SET … FROM table alias JOIN other …', 'Join Products to Categories on CatId and filter CatName = N\'Books\'.', 'Then a SELECT with the same join.'],
    `UPDATE p\nSET    p.Stock = p.Stock + 50\nFROM   shop.Products   AS p\nJOIN   shop.Categories AS c ON c.CatId = p.CatId\nWHERE  c.CatName = N'Books';\n\nSELECT p.Name, p.Stock\nFROM   shop.Products AS p\nJOIN   shop.Categories AS c ON c.CatId = p.CatId\nWHERE  c.CatName = N'Books'\nORDER BY p.Name;`, updScene,
    grid(['Name', 'Stock'], prodAfterBooks.map((p) => [p.Name as string, p.Stock]))),
  E('4-5', 'Medium', 'Remove customers who never ordered', 'Delete every customer who has no orders, then return the number of customers left as Remaining.', ['shop.Customers', 'shop.Orders'],
    ['Use NOT EXISTS (see Module 3).', 'DELETE alias FROM table alias WHERE NOT EXISTS (…)', 'Then SELECT COUNT(*) AS Remaining.'],
    `DELETE c\nFROM   shop.Customers AS c\nWHERE  NOT EXISTS (SELECT 1 FROM shop.Orders AS o WHERE o.CustId = c.CustId);\n\nSELECT COUNT(*) AS Remaining FROM shop.Customers;`, delScene,
    grid(['Remaining'], [[custs.length - neverOrdered.length]]), '⚠ Data-changing. Re-run the setup script to reset.'),
  E('4-6', 'Medium', 'Upsert with MERGE', 'Using ONE MERGE on shop.Products matched by Name: source rows (Laptop, 1250) and (Tablet, 450). Matched → update Price. Not matched → insert with CatId 1, Stock 10. Then SELECT Name, Price, Stock for Laptop and Tablet ordered by Name.', ['shop.Products'],
    ['USING (VALUES (…),(…)) AS s(Name, Price)', 'WHEN MATCHED THEN UPDATE … WHEN NOT MATCHED THEN INSERT …', 'End the MERGE with a semicolon.'],
    `MERGE shop.Products AS t\nUSING (VALUES (N'Laptop', 1250), (N'Tablet', 450)) AS s(Name, Price)\n   ON t.Name = s.Name\nWHEN MATCHED THEN\n     UPDATE SET t.Price = s.Price\nWHEN NOT MATCHED THEN\n     INSERT (Name, CatId, Price, Stock) VALUES (s.Name, 1, s.Price, 10);\n\nSELECT Name, Price, Stock\nFROM   shop.Products\nWHERE  Name IN (N'Laptop', N'Tablet')\nORDER BY Name;`, mergeScene,
    grid(['Name', 'Price', 'Stock'], [['Laptop', d2(1250), 15], ['Tablet', d2(450), 10]])),
  E('4-7', 'Hard', 'See old and new prices (OUTPUT)', 'Raise prices of category 4 (Toys) by 10% and, IN THE SAME statement, return Name, OldPrice and NewPrice.', ['shop.Products'],
    ['OUTPUT inserted.col = value AFTER the change.', 'OUTPUT deleted.col = value BEFORE the change.', 'OUTPUT sits between SET and WHERE.'],
    `UPDATE shop.Products\nSET    Price = Price * 1.10\nOUTPUT inserted.Name, deleted.Price AS OldPrice, inserted.Price AS NewPrice\nWHERE  CatId = 4;`, outputScene,
    grid(['Name', 'OldPrice', 'NewPrice'], toys.map((p) => [p.Name as string, d2(num(p.Price)), d2(num(p.Price) * 1.1)])), 'Row order of OUTPUT is not guaranteed.'),
  E('4-8', 'Hard', 'Design a table', 'Create shop.Reviews: ReviewId (identity primary key), ProdId (required, FK to Products), Rating (required tinyint, 1–5), Comment (optional, up to 500 chars), CreatedAt (required, default current time). Then list COLUMN_NAME and IS_NULLABLE from INFORMATION_SCHEMA.COLUMNS in column order.', ['shop.Products'],
    ['Columns with a PRIMARY KEY are NOT NULL automatically.', 'CHECK (Rating BETWEEN 1 AND 5)', 'DEFAULT SYSDATETIME() on a DATETIME2 column.'],
    `CREATE TABLE shop.Reviews (\n  ReviewId  INT IDENTITY(1,1) CONSTRAINT PK_Reviews PRIMARY KEY,\n  ProdId    INT NOT NULL CONSTRAINT FK_Reviews_Prod REFERENCES shop.Products(ProdId),\n  Rating    TINYINT NOT NULL CONSTRAINT CK_Reviews_Rating CHECK (Rating BETWEEN 1 AND 5),\n  Comment   NVARCHAR(500) NULL,\n  CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_Reviews_At DEFAULT SYSDATETIME()\n);\n\nSELECT COLUMN_NAME, IS_NULLABLE\nFROM   INFORMATION_SCHEMA.COLUMNS\nWHERE  TABLE_SCHEMA = N'shop' AND TABLE_NAME = N'Reviews'\nORDER BY ORDINAL_POSITION;`, constraints,
    grid(['COLUMN_NAME', 'IS_NULLABLE'], [['ReviewId', 'NO'], ['ProdId', 'NO'], ['Rating', 'NO'], ['Comment', 'YES'], ['CreatedAt', 'NO']])),
]

const interview4 = [
  Q('4-1', 'Junior', 'DELETE vs TRUNCATE vs DROP?',
    'DELETE removes chosen rows (WHERE allowed, fully logged, fires triggers, keeps identity). TRUNCATE removes ALL rows quickly (minimal logging, resets identity, no WHERE, blocked by incoming foreign keys). DROP removes the whole table.',
    ['All three can be rolled back inside a transaction in SQL Server (a common wrong answer is that TRUNCATE cannot).', 'TRUNCATE does not fire DELETE triggers.', 'TRUNCATE needs ALTER permission on the table; DELETE needs DELETE permission.', 'DELETE of millions of rows creates huge log + lock escalation — batch it.'],
    compare, ['Saying TRUNCATE cannot be rolled back.', 'Forgetting FK blocks TRUNCATE.'], ['How would you empty a table that other tables reference?']),
  Q('4-2', 'Mid', 'How do you protect yourself from a runaway UPDATE or DELETE?',
    'Write the WHERE first, run it as a SELECT, wrap the change in BEGIN TRAN, check @@ROWCOUNT, then COMMIT or ROLLBACK. On shared systems use least-privilege logins and run changes through reviewed scripts.',
    ['SSMS tip: put the transaction in, then compare affected rows with the SELECT count.', 'Take a backup / snapshot or copy affected rows to a temp table first (SELECT … INTO).', 'Use OUTPUT to log what changed.', 'Never rely on "I will remember WHERE" — design guard rails.'],
    safeTran, ['Running UPDATE without WHERE on production.', 'Leaving a transaction open (blocks everyone).'], ['What happens to locks if you forget to COMMIT?']),
  Q('4-3', 'Senior', 'What are the pitfalls of MERGE? Would you use it in production?',
    'MERGE is convenient but has a history of bugs, requires HOLDLOCK/SERIALIZABLE to avoid race conditions between the match check and the insert, and triggers/OUTPUT behave subtly. Many senior teams use separate UPDATE + INSERT inside a transaction instead.',
    ['Without WITH (HOLDLOCK) two sessions can both decide "not matched" and insert duplicates (or hit PK errors).', 'Each source row may match only one target row, otherwise error 8672.', 'Known bugs and unclear semantics with triggers and indexed views.', 'Safe pattern: UPDATE … ; IF @@ROWCOUNT = 0 INSERT … inside a transaction with proper lock hints.'],
    mergeScene, ['Using MERGE without HOLDLOCK for concurrent upserts.', 'Forgetting the terminating semicolon.'], ['Write an upsert without MERGE.']),
  Q('4-4', 'Mid', 'SCOPE_IDENTITY vs @@IDENTITY vs IDENT_CURRENT vs OUTPUT?',
    'SCOPE_IDENTITY() returns the last identity created in YOUR session AND scope — the safe choice. @@IDENTITY includes triggers (wrong ID if a trigger inserts elsewhere). IDENT_CURRENT is table-wide across sessions (race-prone). OUTPUT inserted.Id is best for multi-row inserts.',
    ['Identity values can have gaps (rollbacks, restarts) — never assume contiguous.', 'SEQUENCE objects are an alternative when you need numbers before inserting or shared across tables.', 'IDENTITY_INSERT lets you insert explicit values (used by our seed script).'],
    identityScene, ['Using @@IDENTITY in code with triggers.', 'Assuming no gaps.'], ['IDENTITY vs SEQUENCE?']),
  Q('4-5', 'Mid', 'Explain the OUTPUT clause and a real use case.',
    'OUTPUT returns (or inserts into a table) the rows affected by INSERT/UPDATE/DELETE/MERGE, exposing inserted.* (new) and deleted.* (old) values. Use it for audit trails, getting generated IDs, queue processing and archiving deleted rows.',
    ['OUTPUT … INTO @table captures rows for further processing.', 'DELETE … OUTPUT deleted.* INTO Archive = archive and delete atomically.', 'Cannot be used directly against tables with enabled triggers unless INTO is used.'],
    outputScene, ['Running a second SELECT after the change (race).'], ['How do you implement a queue table with OUTPUT?']),
  Q('4-6', 'Junior', 'Name the constraint types and what each guarantees.',
    'PRIMARY KEY (unique + NOT NULL row identity), FOREIGN KEY (parent must exist), UNIQUE (no duplicates), CHECK (value rule), DEFAULT (fills omitted value), NOT NULL (value required).',
    ['Constraints enforce integrity at the database level for every application.', 'CHECK passes when the expression is UNKNOWN (NULL), so combine with NOT NULL.', 'Name your constraints explicitly (PK_Table) — generated names make deployments painful.', 'WITH NOCHECK constraints are "untrusted" and the optimizer ignores them.'],
    constraints, ['Relying on the application to validate and skipping constraints.'], ['What is an untrusted constraint?']),
  Q('4-7', 'Senior', 'How do you delete 50 million old rows from a busy table safely?',
    'Delete in small batches (e.g. TOP (5000)) in a loop so locks stay short and the log can clear, ideally off-peak, with an index on the filter column. For removing most of the table, switch partitions out or copy the keepers to a new table and swap.',
    ['A single huge DELETE causes lock escalation to a table lock and a massive log.', 'Batches + log backups (or SIMPLE recovery) keep the log under control.', 'Partition switching (SWITCH OUT / TRUNCATE partition) is nearly instant.', 'Consider a soft-delete or archive pipeline for the long term.'],
    batchDelete, ['One giant DELETE during business hours.'], ['What is lock escalation and its threshold?']),
] as Module['interview']

export const m4: Module = {
  id: 'm4', title: 'DML & DDL', emoji: '✏️', color: '#f59e0b',
  blurb: 'INSERT, UPDATE, DELETE, MERGE, OUTPUT and building tables with constraints.',
  lessons: [
    { id: '4-1', title: 'INSERT', emoji: '➕',
      analogy: { title: 'Adding a card to the cabinet', text: 'INSERT puts a new card (row) into a drawer (table). The cabinet\'s rules (constraints) check the card first — a bad card is refused.' },
      sections: [{ heading: 'A row flies in', text: 'IDENTITY gives the next number; constraints can reject bad rows.', scene: insertScene }, { heading: 'Getting the new ID', text: 'Pick the right function.', scene: identityScene }],
      remember: ['INSERT INTO table (cols) VALUES (…).', 'IDENTITY columns number themselves — do not insert them.', 'Use SCOPE_IDENTITY() or OUTPUT to read the new ID.'],
      quiz: [{ q: 'Safest way to read the ID you just inserted?', options: ['@@IDENTITY', 'SCOPE_IDENTITY()', 'MAX(Id)'], answer: 1, why: 'SCOPE_IDENTITY is limited to your session and scope; MAX(Id) races with others.' }] },
    { id: '4-2', title: 'UPDATE & DELETE', emoji: '🛠️',
      analogy: { title: 'Editing or shredding cards — with a sieve', text: 'UPDATE edits cards, DELETE shreds them. WHERE is the sieve choosing WHICH cards. No sieve = every card!' },
      sections: [{ heading: 'UPDATE — WHERE saves the day', text: 'Compare with and without WHERE.', scene: updScene }, { heading: 'DELETE and foreign keys', text: 'Parents with children cannot be deleted.', scene: delScene }, { heading: 'DELETE vs TRUNCATE vs DROP', text: 'Know the table.', scene: compare }, { heading: 'The safety routine', text: 'Do this every time.', scene: safeTran }],
      remember: ['No WHERE = every row changes.', 'Preview with SELECT, then BEGIN TRAN, check @@ROWCOUNT, COMMIT/ROLLBACK.', 'TRUNCATE = all rows, fast; DELETE = chosen rows.'],
      quiz: [{ q: 'UPDATE without WHERE affects…', options: ['One row', 'No rows', 'Every row'], answer: 2, why: 'Without a filter SQL updates the entire table.' }] },
    { id: '4-3', title: 'MERGE & OUTPUT', emoji: '🔀',
      analogy: { title: 'A clerk with a delivery list', text: 'The clerk checks each delivery: item already in stock? Update its count. New item? Put it on the shelf. That is MERGE (an "upsert"). OUTPUT is the receipt the clerk hands back.' },
      sections: [{ heading: 'MERGE = update + insert', text: 'Matched rows update, unmatched rows insert.', scene: mergeScene }, { heading: 'OUTPUT = the receipt', text: 'See before and after in one statement.', scene: outputScene }],
      remember: ['MATCHED → UPDATE, NOT MATCHED → INSERT.', 'Use HOLDLOCK with MERGE under concurrency.', 'OUTPUT shows inserted.* (new) and deleted.* (old).'],
      quiz: [{ q: 'In OUTPUT, the OLD value of an updated column is in…', options: ['inserted.', 'deleted.'], answer: 1, why: 'deleted. holds the before-image; inserted. the after-image.' }] },
    { id: '4-4', title: 'CREATE TABLE & constraints', emoji: '🏗️',
      analogy: { title: 'Building the cabinet with rules', text: 'Before storing anything, you design the drawer: which fields exist, what type each is, and which rules are enforced (constraints).' },
      sections: [{ heading: 'Constraints are guard rails', text: 'See each type and a CHECK rejecting a bad rating.', scene: constraints }],
      remember: ['PK, FK, UNIQUE, CHECK, DEFAULT, NOT NULL.', 'Name constraints explicitly.', 'Constraints beat application-only validation.'],
      quiz: [{ q: 'Which constraint fills a value when you omit it?', options: ['CHECK', 'DEFAULT', 'UNIQUE'], answer: 1, why: 'DEFAULT supplies the value automatically.' }] },
  ],
  exercises: ex4,
  interview: interview4,
  cheat: [
    { title: 'INSERT', code: "INSERT INTO shop.Customers (Name, City, Country, CreatedAt)\nVALUES (N'Zeta', N'Pune', N'India', '2024-12-01');\nSELECT SCOPE_IDENTITY();" },
    { title: 'UPDATE with JOIN', code: 'UPDATE p SET p.Stock = p.Stock + 50\nFROM shop.Products p JOIN shop.Categories c ON c.CatId = p.CatId\nWHERE c.CatName = N\'Books\';' },
    { title: 'DELETE / TRUNCATE', code: 'DELETE FROM t WHERE ...;   -- chosen rows\nTRUNCATE TABLE t;          -- all rows, resets identity' },
    { title: 'MERGE (upsert)', code: 'MERGE t WITH (HOLDLOCK) AS tgt\nUSING src ON tgt.Id = src.Id\nWHEN MATCHED THEN UPDATE SET ...\nWHEN NOT MATCHED THEN INSERT (...) VALUES (...);' },
    { title: 'OUTPUT', code: 'UPDATE t SET c = c + 1\nOUTPUT deleted.c AS Old, inserted.c AS New\nWHERE ...;' },
    { title: 'Safe change routine', code: 'BEGIN TRAN;\n  UPDATE ... WHERE ...;\n  SELECT @@ROWCOUNT;   -- expected?\nCOMMIT;  -- or ROLLBACK;' },
  ],
}
