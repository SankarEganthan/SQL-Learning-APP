import type { Module, Scene } from '../types'
import { T, custom, flowScene, vt } from './helpers'
import { E, Q, cmpS, d2, grid, groupBy, num } from './kit'

const orders = T('shop.Orders')
const lines = T('shop.OrderLines')
const custs = T('shop.Customers')

const pending = orders.filter((o) => o.Status === 'Pending').length
const cust2 = orders.filter((o) => num(o.CustId) === 2).sort((a, b) => cmpS(a.OrderDate, b.OrderDate))
const cust3 = orders.filter((o) => num(o.CustId) === 3).length
const india = custs.filter((c) => c.Country === 'India').length
const rev = groupBy(lines, 'OrderId').map(([k, ls]) => ({ OrderId: k as number, R: ls.reduce((a, l) => a + num(l.Qty) * num(l.UnitPrice) * (1 - num(l.Discount)), 0) })).sort((a, b) => b.R - a.R || a.OrderId - b.OrderId).slice(0, 3)

/* ---------- scenes ---------- */
const varScene: Scene = (() => {
  const code = `DECLARE @n INT;\nSELECT @n = COUNT(*) FROM shop.Orders WHERE Status = N'Pending';\nIF @n > 5\n    PRINT 'Many pending orders';\nELSE\n    PRINT 'Under control';`
  return custom([
    { caption: 'A variable is a named box in memory that lives for the batch. DECLARE creates it (empty = NULL).', tables: [vt('Memory', ['Variable', 'Type', 'Value'], [{ id: 'n', cells: ['@n', 'INT', null], state: 'new' }])], code: [0, 0] },
    { caption: `SELECT @n = … fills the box from a query. Pending orders: ${pending}.`, tables: [vt('Memory', ['Variable', 'Type', 'Value'], [{ id: 'n', cells: ['@n', 'INT', pending], state: 'hit' }])], code: [1, 1] },
    { caption: `IF tests the value and runs only ONE branch (@n = ${pending} > 5 is ${pending > 5 ? 'TRUE' : 'FALSE'}).`, tables: [vt('Memory', ['Variable', 'Type', 'Value'], [{ id: 'n', cells: ['@n', 'INT', pending] }])], code: pending > 5 ? [2, 3] : [4, 5] },
  ], code)
})()

const tempCompare: Scene = custom([
  { caption: 'Three ways to hold temporary rows:', tables: [vt('Temp storage', ['', '#Temp table', '@Table variable', 'CTE'], [
    { id: '1', cells: ['Lives', 'session / proc', 'batch / proc', 'one statement'] },
    { id: '2', cells: ['Statistics', 'yes ✅', 'no ❌ (guess)', 'n/a'], state: 'hit' },
    { id: '3', cells: ['Indexes', 'any', 'only inline constraints', 'none'] },
    { id: '4', cells: ['Rollback aware', 'yes', 'NO', 'n/a'], state: 'warn' },
    { id: '5', cells: ['Best for', 'many rows, reuse', 'few rows', 'readability'], state: 'new' }])] },
])

const procFlow: Scene = flowScene(
  ['EXEC proc', 'Parameters bound', 'Plan from cache', 'Statements run', 'Result / OUTPUT'],
  ['The client sends only the proc name and parameters — not the whole SQL text.', 'Parameters are typed and bound (safe from injection).', 'The compiled plan is reused from the plan cache — no recompile each call.', 'Statements run server-side next to the data: fewer network round trips.', 'Results come back as a result set, OUTPUT parameters and a RETURN code.'],
  `CREATE OR ALTER PROCEDURE shop.GetCustomerOrders\n    @CustId INT\nAS\nBEGIN\n    SET NOCOUNT ON;\n    SELECT OrderId, OrderDate, Status\n    FROM   shop.Orders\n    WHERE  CustId = @CustId\n    ORDER BY OrderDate;\nEND;`,
  [[0, 0], [1, 2], [6, 6], [4, 9], [4, 9]],
)

const fnKinds: Scene = custom([
  { caption: 'Four kinds of routines. Performance differs a lot!', tables: [vt('Functions & views', ['Kind', 'Returns', 'Performance'], [
    { id: '1', cells: ['Scalar UDF', 'one value', 'slow row-by-row (inlined only in 2019+ when simple)'], state: 'warn' },
    { id: '2', cells: ['Inline table-valued (iTVF)', 'a table from ONE SELECT', 'FAST — expanded like a parameterized view'], state: 'hit' },
    { id: '3', cells: ['Multi-statement TVF', 'a table built in steps', 'poor estimates (fixed guess)'], state: 'warn' },
    { id: '4', cells: ['View', 'a saved SELECT', 'no storage; expanded into the query'], state: 'normal' },
    { id: '5', cells: ['Indexed view', 'a materialized view', 'stored + maintained, fast reads, slower writes'], state: 'new' }])] },
])

const triggerScene: Scene = (() => {
  const before = [{ id: '1', cells: ['Laptop', 15] }]
  return custom([
    { caption: 'A trigger is code that runs AUTOMATICALLY when INSERT/UPDATE/DELETE happens. Here: AFTER UPDATE on Products.', tables: [vt('shop.Products', ['Name', 'Stock'], before)], code: [0, 1] },
    { caption: 'During the trigger two magic tables exist: deleted = OLD rows, inserted = NEW rows.', tables: [vt('deleted (old)', ['Name', 'Stock'], [{ id: 'd', cells: ['Laptop', 15], state: 'warn' }]), vt('inserted (new)', ['Name', 'Stock'], [{ id: 'i', cells: ['Laptop', 10], state: 'new' }])], code: [2, 3] },
    { caption: 'The trigger writes an audit row. It fires ONCE PER STATEMENT (not per row), so always handle multi-row inserted/deleted sets.', tables: [vt('dbo.AuditLog', ['TableName', 'Action'], [{ id: 'a', cells: ['Products', 'UPDATE'], state: 'new' }])], code: [2, 3] },
  ], `CREATE TRIGGER shop.trg_Products_Audit ON shop.Products\nAFTER UPDATE AS\nBEGIN\n  SET NOCOUNT ON;\n  INSERT dbo.AuditLog (TableName, Action) VALUES (N'Products', N'UPDATE');\nEND;`)
})()

const tryCatch: Scene = flowScene(
  ['BEGIN TRY', 'error!', 'jump to CATCH', 'ROLLBACK + log', 'THROW / return'],
  ['Statements run normally inside TRY.', 'An error with severity > 10 occurs (e.g. divide by zero = 8134).', 'Execution jumps to the CATCH block; the rest of TRY is skipped.', 'Inspect ERROR_NUMBER(), ERROR_MESSAGE(), ERROR_LINE(); roll back if @@TRANCOUNT > 0.', 'Re-raise with THROW so the caller knows (a bare THROW keeps the original error).'],
  `BEGIN TRY\n    SELECT 1 / 0;\nEND TRY\nBEGIN CATCH\n    SELECT ERROR_NUMBER() AS Err, ERROR_MESSAGE() AS Msg;\nEND CATCH;`,
  [[0, 1], [1, 1], [3, 3], [4, 4], [4, 4]],
)

const injection: Scene = custom([
  { caption: 'DANGER: gluing user text into SQL lets attackers add their own commands.', tables: [vt('String concatenation', ['User types', 'SQL that runs'], [
    { id: '1', cells: ["India", "WHERE Country = 'India'"], state: 'hit' },
    { id: '2', cells: ["x'; DROP TABLE shop.Orders;--", "WHERE Country = 'x'; DROP TABLE shop.Orders;--'"], state: 'warn' }])], code: [0, 1] },
  { caption: 'sp_executesql keeps the SQL text FIXED and passes the user value as a typed parameter — it can never become code.', tables: [vt('Parameterized', ['User types', 'What the server sees'], [
    { id: '1', cells: ["x'; DROP TABLE shop.Orders;--", '@Country = the literal text (just no rows found)'], state: 'hit' }])], code: [3, 6] },
], `-- BAD\nEXEC('SELECT * FROM shop.Customers WHERE Country = ''' + @c + '''');\n\n-- GOOD\nEXEC sp_executesql\n     N'SELECT COUNT(*) FROM shop.Customers WHERE Country = @Country',\n     N'@Country NVARCHAR(50)', @Country = @c;`)

const viewScene: Scene = (() => {
  const base = rev.map((r) => ({ id: String(r.OrderId), cells: [r.OrderId, d2(r.R)] as (string | number)[], state: 'new' as const }))
  return custom([
    { caption: 'A view is a SAVED query with a name. Selecting from it runs the stored SELECT.', tables: [vt('shop.vOrderTotals (top 3)', ['OrderId', 'Revenue'], base)], code: [0, 6] },
  ], `CREATE OR ALTER VIEW shop.vOrderTotals AS\nSELECT OrderId,\n       CAST(SUM(Qty * UnitPrice * (1 - Discount)) AS DECIMAL(12,2)) AS Revenue\nFROM   shop.OrderLines\nGROUP BY OrderId;\nGO\nSELECT TOP (3) * FROM shop.vOrderTotals ORDER BY Revenue DESC, OrderId;`)
})()

const nocount: Scene = custom([
  { caption: 'Without SET NOCOUNT ON, SQL Server sends a "(n rows affected)" message after EVERY statement.', tables: [vt('Network chatter', ['Statements in proc', 'Extra messages'], [{ id: '1', cells: [20, 20], state: 'warn' }])] },
  { caption: 'With SET NOCOUNT ON those messages disappear: less network traffic, and some client libraries behave better. Make it the first line of every proc/trigger.', tables: [vt('Network chatter', ['Statements in proc', 'Extra messages'], [{ id: '1', cells: [20, 0], state: 'hit' }])] },
])

const ex10 = [
  E('10-1', 'Easy', 'Count into a variable', 'Declare @n, fill it with the number of Pending orders, and return it as PendingOrders.', ['shop.Orders'],
    ['DECLARE @n INT;', 'SELECT @n = COUNT(*) FROM … WHERE Status = N\'Pending\';', 'SELECT @n AS PendingOrders;'],
    `DECLARE @n INT;\nSELECT @n = COUNT(*) FROM shop.Orders WHERE Status = N'Pending';\nSELECT @n AS PendingOrders;`, varScene,
    grid(['PendingOrders'], [[pending]])),
  E('10-2', 'Easy', 'Your first stored procedure', 'Create shop.GetCustomerOrders (@CustId INT) returning OrderId, OrderDate, Status ordered by OrderDate. Then run it for customer 2.', ['shop.Orders'],
    ['CREATE OR ALTER PROCEDURE name @param type AS BEGIN … END;', 'Start with SET NOCOUNT ON;', 'EXEC shop.GetCustomerOrders @CustId = 2;'],
    `CREATE OR ALTER PROCEDURE shop.GetCustomerOrders\n    @CustId INT\nAS\nBEGIN\n    SET NOCOUNT ON;\n    SELECT OrderId, OrderDate, Status\n    FROM   shop.Orders\n    WHERE  CustId = @CustId\n    ORDER BY OrderDate;\nEND;\nGO\nEXEC shop.GetCustomerOrders @CustId = 2;`, procFlow,
    grid(['OrderId', 'OrderDate', 'Status'], cust2.map((o) => [num(o.OrderId), o.OrderDate as string, o.Status as string]))),
  E('10-3', 'Medium', 'Inline table-valued function', 'Create an inline table-valued function shop.OrdersByCustomer(@CustId INT) returning that customer\'s orders (OrderId, OrderDate). Then count the orders of customer 3 as Cnt.', ['shop.Orders'],
    ['CREATE FUNCTION … RETURNS TABLE AS RETURN (SELECT …);', 'An inline TVF has NO BEGIN…END — just one SELECT.', 'SELECT COUNT(*) AS Cnt FROM shop.OrdersByCustomer(3);'],
    `CREATE OR ALTER FUNCTION shop.OrdersByCustomer (@CustId INT)\nRETURNS TABLE\nAS\nRETURN (SELECT OrderId, OrderDate FROM shop.Orders WHERE CustId = @CustId);\nGO\nSELECT COUNT(*) AS Cnt FROM shop.OrdersByCustomer(3);`, fnKinds,
    grid(['Cnt'], [[cust3]])),
  E('10-4', 'Medium', 'A reporting view', 'Create view shop.vOrderTotals(OrderId, Revenue) where Revenue = SUM(Qty*UnitPrice*(1-Discount)) per order as DECIMAL(12,2). Then return the 3 orders with the highest Revenue (ties: lower OrderId).', ['shop.OrderLines'],
    ['A view is a SELECT with a name: CREATE VIEW … AS SELECT …', 'GROUP BY OrderId inside the view.', 'ORDER BY is NOT allowed in a view — put it in the outer query.'],
    `CREATE OR ALTER VIEW shop.vOrderTotals AS\nSELECT OrderId,\n       CAST(SUM(Qty * UnitPrice * (1 - Discount)) AS DECIMAL(12,2)) AS Revenue\nFROM   shop.OrderLines\nGROUP BY OrderId;\nGO\nSELECT TOP (3) OrderId, Revenue\nFROM   shop.vOrderTotals\nORDER BY Revenue DESC, OrderId;`, viewScene,
    grid(['OrderId', 'Revenue'], rev.map((r) => [r.OrderId, d2(r.R)]))),
  E('10-5', 'Hard', 'An audit trigger', 'Create an AFTER UPDATE trigger on shop.Products that inserts (TableName = Products, Action = UPDATE) into dbo.AuditLog. Update the stock of ProdId 1, then return TableName and Action from dbo.AuditLog.', ['shop.Products', 'dbo.AuditLog'],
    ['CREATE TRIGGER name ON table AFTER UPDATE AS BEGIN … END;', 'Insert into dbo.AuditLog (TableName, Action) VALUES (…).', 'The other AuditLog columns have defaults.'],
    `CREATE OR ALTER TRIGGER shop.trg_Products_Audit ON shop.Products\nAFTER UPDATE AS\nBEGIN\n    SET NOCOUNT ON;\n    INSERT dbo.AuditLog (TableName, Action) VALUES (N'Products', N'UPDATE');\nEND;\nGO\nUPDATE shop.Products SET Stock = Stock + 1 WHERE ProdId = 1;\nSELECT TableName, Action FROM dbo.AuditLog;`, triggerScene,
    grid(['TableName', 'Action'], [['Products', 'UPDATE']]), 'Assumes dbo.AuditLog is empty (fresh setup). A trigger fires once per STATEMENT, even if 100 rows change.'),
  E('10-6', 'Medium', 'Catch a divide-by-zero', 'Run SELECT 1/0 inside TRY…CATCH and, in CATCH, return ERROR_NUMBER() as Err and ERROR_MESSAGE() as Msg.', [],
    ['BEGIN TRY … END TRY BEGIN CATCH … END CATCH;', 'ERROR_NUMBER() and ERROR_MESSAGE() work only inside CATCH.', 'Divide by zero is error 8134.'],
    `BEGIN TRY\n    SELECT 1 / 0;\nEND TRY\nBEGIN CATCH\n    SELECT ERROR_NUMBER() AS Err, ERROR_MESSAGE() AS Msg;\nEND CATCH;`, tryCatch,
    grid(['Err', 'Msg'], [[8134, 'Divide by zero error encountered.']])),
  E('10-7', 'Hard', 'Safe dynamic SQL', 'With sp_executesql and a typed parameter @Country = N\'India\', count customers in that country. Return the count as Cnt.', ['shop.Customers'],
    ['The SQL text must be a Unicode string: N\'SELECT …\'.', 'Pass parameter definitions: N\'@Country NVARCHAR(50)\'.', 'Never concatenate the value into the string.'],
    `DECLARE @sql NVARCHAR(MAX) = N'SELECT COUNT(*) AS Cnt FROM shop.Customers WHERE Country = @Country';\nEXEC sp_executesql @sql, N'@Country NVARCHAR(50)', @Country = N'India';`, injection,
    grid(['Cnt'], [[india]])),
]

const interview10 = [
  Q('10-1', 'Junior', 'Stored procedure vs function — differences?',
    'A procedure can modify data, use transactions, return multiple result sets and OUTPUT parameters, and is called with EXEC. A function must be deterministic-ish and side-effect free (no data modification), returns a value or a table and can be used inside a SELECT, WHERE or JOIN.',
    ['Procedures cannot be used in a SELECT; functions can.', 'Functions cannot use TRY/CATCH or temp tables (inline TVFs are only one SELECT).', 'Prefer inline TVFs over scalar UDFs for performance.'],
    procFlow, ['Using scalar UDFs on big result sets (row-by-row).'], ['When is a scalar UDF inlined?']),
  Q('10-2', 'Mid', 'Why are scalar UDFs slow and what is the alternative?',
    'Before SQL Server 2019 a scalar UDF is called once per row like a hidden loop, blocks parallelism and hides cost from the plan. Replace with an inline table-valued function (used with CROSS APPLY) or inline the expression. SQL Server 2019+ can inline simple scalar UDFs automatically.',
    ['Check sys.sql_modules.is_inlineable.', 'Multi-statement TVFs have a fixed row estimate (1 or 100), producing poor plans.', 'iTVF is expanded into the calling query like a view, so the optimizer sees everything.'],
    fnKinds, ['Putting a data-access scalar UDF in a WHERE clause.'], ['Rewrite a scalar UDF as an iTVF.']),
  Q('10-3', 'Mid', 'Temp table vs table variable vs CTE?',
    'Temp tables (#) live in tempdb, have statistics, can be indexed and support rollback — best for larger or reused sets. Table variables have no statistics (until deferred compilation in 2019) and ignore rollback — fine for tiny sets. CTEs are just named queries for one statement.',
    ['Table variables do not cause recompiles; temp tables can.', 'Table variables can be passed as table-valued parameters (READONLY).', 'Global temp tables (##) are visible to all sessions — avoid.'],
    tempCompare, ['Using table variables for large result sets.'], ['Which can have a non-clustered index?']),
  Q('10-4', 'Senior', 'How do you prevent SQL injection in T-SQL?',
    'Never concatenate user input into SQL text. Use parameterized queries / sp_executesql with typed parameters, validate or whitelist identifiers (QUOTENAME for object names), follow least privilege (no db_owner for the app login) and avoid exposing error details.',
    ['Parameters keep data and code separate — the value can never be parsed as SQL.', 'Dynamic ORDER BY/column names cannot be parameters: whitelist against sys.columns and use QUOTENAME.', 'Stored procedures only help if they do not build dynamic SQL from raw strings.'],
    injection, ['Escaping quotes manually instead of using parameters.'], ['How do you handle a dynamic column name safely?']),
  Q('10-5', 'Mid', 'Triggers: when to use and when to avoid?',
    'Triggers run automatically on DML. Good for auditing, enforcing complex cross-row/cross-table integrity, and maintaining denormalized data. Avoid for business logic: they are invisible, hurt performance, can recurse, and fire per statement so must handle multi-row inserted/deleted tables.',
    ['INSTEAD OF triggers allow updatable views.', 'SET NOCOUNT ON in triggers avoids confusing client row counts.', 'Prefer temporal tables or Change Tracking/CDC for auditing in modern systems.'],
    triggerScene, ['Writing triggers that assume one row.'], ['How do you audit changes without triggers?']),
  Q('10-6', 'Mid', 'Describe good error handling in T-SQL.',
    'Use SET XACT_ABORT ON, wrap work in TRY…CATCH, roll back if @@TRANCOUNT > 0 in CATCH, log ERROR_* details, and re-raise with THROW. Use RAISERROR/THROW for your own errors with meaningful numbers/messages.',
    ['THROW (2012+) preserves the original error number; RAISERROR does not.', 'Some errors (compile errors, severity ≥ 20) are not caught by TRY…CATCH.', 'XACT_ABORT makes most run-time errors abort and roll back the whole transaction.'],
    tryCatch, ['Swallowing errors with an empty CATCH.'], ['What is XACT_ABORT?']),
  Q('10-7', 'Junior', 'Why put SET NOCOUNT ON in procedures?',
    'It stops SQL Server sending the "(n rows affected)" message after every statement, reducing network traffic and avoiding client libraries mistaking those counts for results.',
    ['It does not affect @@ROWCOUNT.', 'Put it right after AS BEGIN in procs and triggers.'],
    nocount, ['Thinking it changes query results.'], ['Does it change @@ROWCOUNT?']),
  Q('10-8', 'Mid', 'View vs indexed view?',
    'A normal view stores only the query; it is expanded into the calling statement. An indexed (materialized) view has a unique clustered index so its result is physically stored and maintained on every base-table change — great for expensive aggregates, but with strict requirements (SCHEMABINDING, deterministic) and write overhead.',
    ['Enterprise edition auto-matches indexed views even when queries reference base tables; other editions need NOEXPAND.', 'Views with ORDER BY are not ordered unless TOP is present.'],
    viewScene, ['Assuming a view stores data.'], ['What does SCHEMABINDING do?']),
] as Module['interview']

export const m10: Module = {
  id: 'm10', title: 'Programmability', emoji: '🧰', color: '#8b5cf6',
  blurb: 'Variables, stored procedures, functions, views, triggers, TRY/CATCH and safe dynamic SQL.',
  lessons: [
    { id: '10-1', title: 'Variables, control flow & temp tables', emoji: '📦',
      analogy: { title: 'Labelled boxes and traffic signs', text: 'Variables are labelled boxes in memory. IF/WHILE are traffic signs choosing which road the code takes. Temp tables are scratch notebooks you throw away when done.' },
      sections: [{ heading: 'Fill a variable, take a branch', text: 'Watch @n change and the IF pick a path.', scene: varScene }, { heading: 'Which temporary storage?', text: 'Temp table vs table variable vs CTE.', scene: tempCompare }],
      remember: ['DECLARE @x type; SET/SELECT fills it.', 'IF…ELSE and WHILE control the flow.', '#temp for many rows, @table for a few.'],
      quiz: [{ q: 'Which temp structure has statistics?', options: ['#Temp table', '@Table variable'], answer: 0, why: 'Temp tables get statistics; classic table variables do not.' }] },
    { id: '10-2', title: 'Stored procedures, functions & views', emoji: '🧩',
      analogy: { title: 'Saved recipes', text: 'A stored procedure is a saved recipe you run by name. A function is a recipe you can use as an ingredient inside another query. A view is a saved question.' },
      sections: [{ heading: 'How a procedure call flows', text: 'Params in, cached plan, result out.', scene: procFlow }, { heading: 'Pick the right kind', text: 'Inline TVF is the performance hero.', scene: fnKinds }, { heading: 'A view in action', text: 'A saved SELECT.', scene: viewScene }, { heading: 'SET NOCOUNT ON', text: 'Quiet the chatter.', scene: nocount }],
      remember: ['Procedures: do things. Functions: return things.', 'Prefer inline table-valued functions.', 'Views store the query, not the data.'],
      quiz: [{ q: 'Which can modify data?', options: ['Stored procedure', 'Scalar function'], answer: 0, why: 'Functions must be side-effect free.' }] },
    { id: '10-3', title: 'Triggers & error handling', emoji: '🚨',
      analogy: { title: 'A tripwire and a safety net', text: 'A trigger is a tripwire: touch the table and it fires. TRY/CATCH is the safety net under a trapeze artist: if you fall (error), you land in CATCH.' },
      sections: [{ heading: 'A trigger fires', text: 'inserted and deleted tables.', scene: triggerScene }, { heading: 'TRY … CATCH', text: 'Errors jump to CATCH.', scene: tryCatch }],
      remember: ['Triggers fire per STATEMENT with inserted/deleted tables.', 'TRY…CATCH + ROLLBACK + THROW.', 'ERROR_NUMBER() only inside CATCH.'],
      quiz: [{ q: 'A trigger fires once per…', options: ['Row', 'Statement'], answer: 1, why: 'Even if 100 rows change, the trigger body runs once.' }] },
    { id: '10-4', title: 'Safe dynamic SQL', emoji: '🛡️',
      analogy: { title: 'Fill-in-the-blank form vs open notepad', text: 'A parameter is a blank on a printed form: whatever is written there is just data. Concatenation is handing someone an open notepad — they can write new instructions.' },
      sections: [{ heading: 'Injection vs parameters', text: 'Compare the two.', scene: injection }],
      remember: ['Never concatenate user input.', 'sp_executesql + typed parameters.', 'Use QUOTENAME for identifiers.'],
      quiz: [{ q: 'Safest way to include a user value in dynamic SQL?', options: ['String concatenation', 'sp_executesql parameter'], answer: 1, why: 'Parameters can never be parsed as code.' }] },
  ],
  exercises: ex10,
  interview: interview10,
  cheat: [
    { title: 'Variables & flow', code: "DECLARE @n INT = 0;\nIF @n > 0 PRINT 'pos'; ELSE PRINT 'zero';\nWHILE @n < 3 BEGIN SET @n += 1; END" },
    { title: 'Stored procedure', code: 'CREATE OR ALTER PROCEDURE s.P @id INT, @out INT OUTPUT AS\nBEGIN\n  SET NOCOUNT ON;\n  SELECT @out = COUNT(*) FROM t WHERE id = @id;\nEND;' },
    { title: 'Inline TVF', code: 'CREATE FUNCTION s.F (@id INT) RETURNS TABLE AS\nRETURN (SELECT * FROM t WHERE id = @id);' },
    { title: 'Trigger', code: 'CREATE TRIGGER s.trg ON s.T AFTER INSERT AS\nBEGIN SET NOCOUNT ON;\n  INSERT log SELECT i.Id FROM inserted i; END;' },
    { title: 'Dynamic SQL (safe)', code: "EXEC sp_executesql N'SELECT * FROM t WHERE c = @c', N'@c NVARCHAR(50)', @c = @value;" },
  ],
}
