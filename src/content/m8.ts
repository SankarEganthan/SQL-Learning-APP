import type { Module, Scene } from '../types'
import { T, custom, flowScene, vt } from './helpers'
import { keyLookupScene, planScene, seekVsScan } from './builders2'
import { E, Q, cmpS, grid, num } from './kit'

const orders = T('shop.Orders')
const custs = T('shop.Customers')

/* ---------- scenes ---------- */
const seekCode = `-- Seek: filter on the index key\nSELECT * FROM shop.Products WHERE ProdId = 8;\n\n-- Scan: no useful filter\nSELECT * FROM shop.Products WHERE Name LIKE N'%top%';`
const seekScene = seekVsScan(seekCode)
const lookupCode = `SELECT CustId, OrderDate, Status\nFROM   shop.Orders\nWHERE  CustId = 3;   -- index only has CustId\n\nCREATE INDEX IX_Orders_Cust\n  ON shop.Orders (CustId) INCLUDE (OrderDate, Status);`
const lookupScene = keyLookupScene(lookupCode)

const kinds: Scene = custom([
  { caption: 'Two kinds of index. Know the difference cold.', tables: [vt('Index types', ['', 'Clustered', 'Non-clustered'], [
    { id: '1', cells: ['Leaf pages hold', 'the ACTUAL table rows', 'key + pointer to the row'], state: 'hit' },
    { id: '2', cells: ['How many per table', 'exactly ONE', 'up to 999'], state: 'new' },
    { id: '3', cells: ['Physical order', 'table is sorted by it', 'separate structure'], state: 'hit' },
    { id: '4', cells: ['Default for', 'PRIMARY KEY', 'CREATE INDEX / UNIQUE'], state: 'new' },
    { id: '5', cells: ['Table without clustered index', 'is a HEAP (unordered)', '—'], state: 'warn' }])] },
])

const badPlan = planScene([
  { label: 'Table Scan', detail: 'shop.BigOrderLines', cost: 92, rows: '1,000,000', state: 'hot' },
  { label: 'Filter', detail: 'CustId = 5', cost: 6, rows: '62,500', state: 'normal' },
  { label: 'Compute Scalar', detail: 'Qty * UnitPrice', cost: 2, rows: '62,500', state: 'normal' },
  { label: 'SELECT', detail: 'result', cost: 0, rows: '62,500', state: 'normal' },
], [
  'Rightmost operator runs first: a TABLE SCAN reads all 1,000,000 rows. It takes 92% of the cost — the red flag.',
  'Only AFTER reading everything, a Filter throws most rows away. Wasteful.',
  'Compute Scalar calculates the expression for the surviving rows.',
  'SELECT returns the rows. Fix: an index on CustId so the scan becomes a seek.',
], `SELECT CustId, Qty * UnitPrice AS Total\nFROM   dbo.BigOrderLines\nWHERE  CustId = 5;`)

const goodPlan = planScene([
  { label: 'Index Seek', detail: 'IX_Big_Cust', cost: 8, rows: '62,500', state: 'good' },
  { label: 'Key Lookup', detail: 'clustered PK', cost: 88, rows: '62,500', state: 'hot' },
  { label: 'SELECT', detail: 'result', cost: 4, rows: '62,500', state: 'normal' },
], [
  'Better: an Index Seek jumps straight to CustId = 5 entries (cheap, 8%).',
  'But the query needs columns not in the index, so every row needs a Key Lookup — now 88% of the cost.',
  'Add INCLUDE (Qty, UnitPrice) to the index → lookup disappears and the plan is just Seek → Select.',
], `CREATE INDEX IX_Big_Cust\n  ON dbo.BigOrderLines (CustId);   -- add INCLUDE (Qty, UnitPrice)`)

const statsScene: Scene = custom([
  { caption: 'The optimizer chooses a plan from ESTIMATES (statistics = a histogram of your data). Compare estimated vs actual rows in the plan.', tables: [vt('Operator: Index Seek', ['Estimated rows', 'Actual rows', 'Verdict'], [
    { id: '1', cells: [1, '1', 'great'], state: 'hit' },
    { id: '2', cells: [1, '50,000', 'BAD estimate → wrong plan, spills, slow'], state: 'warn' }])] },
  { caption: 'Stale or missing statistics are a top cause of bad plans. Fixes: UPDATE STATISTICS, keep AUTO_UPDATE_STATISTICS ON, avoid functions/table variables that hide the data from the optimizer.', tables: [], flow: { nodes: ['data changes', 'stats get stale', 'bad estimate', 'bad plan', 'UPDATE STATISTICS'], active: 4 } },
], `UPDATE STATISTICS shop.Orders WITH FULLSCAN;\nDBCC SHOW_STATISTICS ('shop.Orders', IX_Orders_CustId);`)

const sniffing: Scene = flowScene(
  ['Call 1: @CustId = rare', 'Plan compiled: Seek + Lookup', 'Plan CACHED', 'Call 2: @CustId = popular', 'Reuses cached plan', 'Slow!'],
  ['The proc runs first with a customer that has 3 orders. SQL Server "sniffs" that value to build a plan.', 'For 3 rows, Seek + Key Lookup is ideal.', 'The plan is stored in the plan cache for reuse.', 'Later someone calls it with a customer that has 500,000 orders.', 'The SAME cached plan is reused (it assumes few rows).', '500,000 key lookups instead of one scan → minutes. This is PARAMETER SNIFFING.'],
  `CREATE PROCEDURE shop.GetOrders @CustId INT AS\n  SELECT * FROM dbo.BigOrderLines WHERE CustId = @CustId\n  OPTION (RECOMPILE);   -- one fix`)

const sargScene: Scene = custom([
  { caption: 'Predicate shapes that stop index seeks (non-SARGable):', tables: [vt('Rewrite them', ['Slow (scan)', 'Fast (seek)'], [
    { id: '1', cells: ['WHERE YEAR(OrderDate) = 2024', "WHERE OrderDate >= '20240101' AND OrderDate < '20250101'"], state: 'normal' },
    { id: '2', cells: ["WHERE Name LIKE N'%Mart'", "WHERE Name LIKE N'Bright%'   (or index a reversed/computed column)"], state: 'normal' },
    { id: '3', cells: ['WHERE ISNULL(ShipDate, \'1900-01-01\') = \'1900-01-01\'', 'WHERE ShipDate IS NULL'], state: 'normal' },
    { id: '4', cells: ["WHERE VarcharCol = N'abc'  (implicit convert)", "WHERE VarcharCol = 'abc'  (same type)"], state: 'normal' }])] },
])

const writeCost: Scene = flowScene(
  ['INSERT 1 row', 'Update clustered index', 'Update IX 1', 'Update IX 2', 'Update IX 3', 'Slower write'],
  ['One INSERT…', '…writes the table row…', '…and EVERY non-clustered index must also be updated.', 'More indexes = more writes, more log, more storage.', 'Indexes speed up reads but tax writes.', 'Rule: index what you actually query; drop unused indexes (sys.dm_db_index_usage_stats).'],
)

const fragScene: Scene = custom([
  { caption: 'Leaf pages in order, each ~100% full.', tables: [vt('Leaf pages', ['Page', 'Fill %', 'Order'], [{ id: 'a', cells: ['P1 (1–100)', '100%', 'in order'] }, { id: 'b', cells: ['P2 (101–200)', '100%', 'in order'] }])] },
  { caption: 'Insert key 150: page P2 is full → PAGE SPLIT. SQL Server moves half the rows to a NEW page, which may sit anywhere on disk. Pages are now half empty and out of physical order = fragmentation.', tables: [vt('Leaf pages after split', ['Page', 'Fill %', 'Order'], [{ id: 'a', cells: ['P1 (1–100)', '100%', 'in order'] }, { id: 'b', cells: ['P2 (101–150)', '50%', 'in order'], state: 'warn' }, { id: 'c', cells: ['P9 (151–200)', '50%', 'OUT of order'], state: 'warn' }])] },
  { caption: 'Fixes: REORGANIZE (light, online) for ~5–30%, REBUILD for >30%; a lower FILLFACTOR leaves room; sequential keys (IDENTITY) avoid random splits.', tables: [], flow: { nodes: ['< 5%: ignore', '5–30%: REORGANIZE', '> 30%: REBUILD'], active: 1 } },
], `ALTER INDEX IX_Orders_CustId ON shop.Orders REORGANIZE;\nALTER INDEX ALL ON shop.Orders REBUILD WITH (FILLFACTOR = 90);`)

/* ---------- expected ---------- */
const march = orders.filter((o) => String(o.OrderDate) >= '2024-03-01' && String(o.OrderDate) < '2024-04-01').sort((a, b) => num(a.OrderId) - num(b.OrderId))
const unshipped = orders.filter((o) => o.ShipDate === null).sort((a, b) => num(a.OrderId) - num(b.OrderId))
const bigCounts = new Array(17).fill(0)
for (let n = 1; n <= 1000; n++) for (let m = 1; m <= 1000; m++) bigCounts[((n * 7 + m) % 16) + 1]++

const ex8 = [
  E('8-1', 'Easy', 'Create an index and list the indexes', 'Create a non-clustered index named IX_Orders_Status on shop.Orders(Status). Then list name and type_desc of ALL indexes on shop.Orders from sys.indexes, ordered by name.', ['shop.Orders'],
    ['CREATE NONCLUSTERED INDEX name ON table (column);', 'sys.indexes has object_id, name, type_desc.', 'WHERE object_id = OBJECT_ID(N\'shop.Orders\')'],
    `CREATE NONCLUSTERED INDEX IX_Orders_Status ON shop.Orders (Status);\n\nSELECT name, type_desc\nFROM   sys.indexes\nWHERE  object_id = OBJECT_ID(N'shop.Orders')\nORDER BY name;`, kinds,
    grid(['name', 'type_desc'], [['IX_Orders_CustId', 'NONCLUSTERED'], ['IX_Orders_OrderDate', 'NONCLUSTERED'], ['IX_Orders_Status', 'NONCLUSTERED'], ['PK_Orders', 'CLUSTERED']]), 'Setup already created IX_Orders_CustId and IX_Orders_OrderDate. Re-run setup to reset.'),
  E('8-2', 'Easy', 'SARGable March orders', 'List OrderId and OrderDate of orders placed in March 2024, written so an index on OrderDate can be SEEKED (no function on the column). Order by OrderId.', ['shop.Orders'],
    ['Do NOT use MONTH(OrderDate) = 3.', 'Use a half-open range: >= first day AND < first day of next month.', 'Compare the plans: Index Seek vs Scan (SET STATISTICS IO ON).'],
    `SELECT OrderId, OrderDate\nFROM   shop.Orders\nWHERE  OrderDate >= '2024-03-01'\n  AND  OrderDate <  '2024-04-01'\nORDER BY OrderId;`, sargScene,
    grid(['OrderId', 'OrderDate'], march.map((o) => [num(o.OrderId), o.OrderDate as string])), 'The result is the same either way — the difference is speed and the plan. Check the actual execution plan (Ctrl+M in SSMS).'),
  E('8-3', 'Medium', 'Design a covering index', 'Create IX_Orders_Cust_Date on shop.Orders with key columns (CustId, OrderDate) and INCLUDE (Status). Then list its columns from sys.index_columns: ColumnName and is_included_column, key columns first (by key position), then included columns.', ['shop.Orders'],
    ['CREATE INDEX … ON shop.Orders (CustId, OrderDate) INCLUDE (Status);', 'JOIN sys.index_columns to sys.columns on object_id AND column_id.', 'INDEXPROPERTY(OBJECT_ID(…), \'IX_Orders_Cust_Date\', \'IndexId\') gives the index_id.'],
    `CREATE NONCLUSTERED INDEX IX_Orders_Cust_Date\n  ON shop.Orders (CustId, OrderDate)\n  INCLUDE (Status);\n\nSELECT c.name AS ColumnName, ic.is_included_column\nFROM   sys.index_columns AS ic\nJOIN   sys.columns       AS c  ON c.object_id = ic.object_id AND c.column_id = ic.column_id\nWHERE  ic.object_id = OBJECT_ID(N'shop.Orders')\n  AND  ic.index_id  = INDEXPROPERTY(OBJECT_ID(N'shop.Orders'), N'IX_Orders_Cust_Date', 'IndexId')\nORDER BY ic.is_included_column, ic.key_ordinal;`, lookupScene,
    grid(['ColumnName', 'is_included_column'], [['CustId', 0], ['OrderDate', 0], ['Status', 1]])),
  E('8-4', 'Medium', 'The leading wildcard problem', 'Find customers whose Name ENDS with the word Mart. Return Name ordered A→Z. (Then think: why can this not use an index seek on Name?)', ['shop.Customers'],
    ['LIKE with a wildcard at the START (%Mart) cannot use the sort order of the index.', 'LIKE N\'%Mart\' works but scans.', 'Real fixes: computed column on RIGHT(Name, 4) with an index, or a full-text index.'],
    `SELECT Name\nFROM   shop.Customers\nWHERE  Name LIKE N'%Mart'\nORDER BY Name;`, sargScene,
    grid(['Name'], custs.filter((c) => String(c.Name).endsWith('Mart')).map((c) => [c.Name as string]).sort((a, b) => cmpS(a[0], b[0])))),
  E('8-5', 'Medium', 'Seek vs scan on a million rows', 'FIRST run 03_BigData.sql. Then count rows in dbo.BigOrderLines for CustId 1, 2 and 3. Columns CustId, Rows. Order by CustId. Run it before and after creating an index on CustId and compare SET STATISTICS IO ON.', ['dbo.BigOrderLines'],
    ['GROUP BY CustId with WHERE CustId IN (1,2,3).', 'Before the index: Clustered Index Scan (≈ 5,000+ logical reads).', 'After CREATE INDEX IX_Big_Cust ON dbo.BigOrderLines(CustId): a much smaller index scan/seek.'],
    `SET STATISTICS IO ON;\n\nSELECT CustId, COUNT(*) AS Rows\nFROM   dbo.BigOrderLines\nWHERE  CustId IN (1, 2, 3)\nGROUP BY CustId\nORDER BY CustId;\n\nCREATE INDEX IX_Big_Cust ON dbo.BigOrderLines (CustId);\n-- run the SELECT again and compare logical reads`, badPlan,
    grid(['CustId', 'Rows'], [1, 2, 3].map((c) => [c, bigCounts[c]])), 'Requires the optional 03_BigData.sql script (1,000,000 rows).'),
  E('8-6', 'Hard', 'Unshipped orders, index friendly', 'List OrderId and Status of orders with no ShipDate. Order by OrderId. (Avoid ISNULL on the column.)', ['shop.Orders'],
    ['ShipDate IS NULL is SARGable; ISNULL(ShipDate, …) = … is not.', 'Select only the columns you need so a narrow index can cover it.', 'A filtered index WHERE ShipDate IS NULL would be tiny and fast.'],
    `SELECT OrderId, Status\nFROM   shop.Orders\nWHERE  ShipDate IS NULL\nORDER BY OrderId;\n\n-- optional: a tiny filtered index\nCREATE INDEX IX_Orders_Unshipped ON shop.Orders (OrderId) INCLUDE (Status) WHERE ShipDate IS NULL;`, goodPlan,
    grid(['OrderId', 'Status'], unshipped.map((o) => [num(o.OrderId), o.Status as string]))),
]

const interview8 = [
  Q('8-1', 'Junior', 'Clustered vs non-clustered index?',
    'A clustered index IS the table: its leaf pages hold the actual rows sorted by the key, so there is only one. A non-clustered index is a separate B-tree whose leaf holds the key columns plus a pointer (the clustering key or RID) to the row; a table can have many.',
    ['A table without a clustered index is a heap.', 'Choose a clustered key that is narrow, unique, static and ever-increasing (e.g. INT IDENTITY) — every non-clustered index carries it.', 'PRIMARY KEY creates a clustered index by default but you can make it non-clustered.'],
    kinds, ['Saying a table can have several clustered indexes.', 'Using a wide GUID as the clustering key.'], ['What is a heap and when is it OK?']),
  Q('8-2', 'Mid', 'Index seek vs scan — what is the difference and is a scan always bad?',
    'A seek navigates the B-tree straight to the matching key range; a scan reads every page of the index/table. A scan is not always bad: for small tables or queries that need most rows, a scan is the cheapest plan.',
    ['The optimizer picks a scan when the predicate is not SARGable, no suitable index exists, or too many rows match (the "tipping point", roughly 1/4–1/3 of the pages).', 'Judge by logical reads and actual rows, not by the operator name.', 'A seek with a huge number of key lookups can be worse than a scan.'],
    seekScene, ['Treating every scan as a bug.'], ['What is the tipping point?']),
  Q('8-3', 'Mid', 'What is a key lookup and how do you eliminate it?',
    'After a non-clustered seek, SQL Server may need columns not in the index and must jump to the clustered index for each row — a key lookup (random I/O per row). Eliminate it with a covering index: add the needed columns as INCLUDE columns (or as keys).',
    ['INCLUDE columns are stored only in leaf pages, are not sorted and do not count towards key-size limits.', 'Do not blindly include everything: indexes get fat and slow writes.', 'Check the plan for Key Lookup / RID Lookup operators with high cost.'],
    lookupScene, ['Adding columns to the KEY instead of INCLUDE.'], ['Key columns vs included columns?']),
  Q('8-4', 'Senior', 'A query suddenly became slow, nothing changed in the code. How do you investigate?',
    'Get the actual execution plan and compare estimated vs actual rows; check for plan changes (Query Store), stale statistics, parameter sniffing, blocking, a new missing/duplicate index, and data growth. Fix the root cause (statistics, index, query rewrite or plan hint) rather than guessing.',
    ['Query Store shows plan history and lets you force the previous good plan.', 'sys.dm_exec_requests / sp_whoisactive show blocking and waits.', 'Check wait stats: PAGEIOLATCH (I/O), LCK_M_* (blocking), CXPACKET (parallelism), SOS_SCHEDULER_YIELD (CPU).', 'Re-run with SET STATISTICS IO, TIME ON to measure.'],
    badPlan, ['Rebuilding all indexes as the first reaction.', 'Adding OPTION (RECOMPILE) everywhere.'], ['What is Query Store?']),
  Q('8-5', 'Senior', 'Explain parameter sniffing. How do you fix it?',
    'When a stored procedure/parameterized query is first compiled, SQL Server uses the actual parameter value to estimate rows and caches that plan. If later values have a very different data distribution the cached plan is poor. Fixes: OPTION (RECOMPILE), OPTIMIZE FOR UNKNOWN / a specific value, splitting logic into separate procs, better indexing, or Query Store plan forcing.',
    ['Not always bad — reuse is usually a benefit (saves compile time).', 'Local-variable trick = OPTIMIZE FOR UNKNOWN behaviour (uses average density).', 'SQL Server 2022 Parameter Sensitive Plan optimization stores multiple plans.', 'Dynamic SQL or option(recompile) per call trades CPU for stable plans.'],
    sniffing, ['Blaming "bad statistics" without checking the compiled parameter value (plan XML: ParameterCompiledValue).'], ['What is PSP optimization?']),
  Q('8-6', 'Mid', 'Why not index every column?',
    'Every index must be maintained on each INSERT/UPDATE/DELETE, consumes storage and memory, and lengthens backups and maintenance. Index based on actual query patterns and drop unused or duplicate indexes.',
    ['Check sys.dm_db_index_usage_stats and missing-index DMVs (but treat suggestions as hints, not orders).', 'Write-heavy tables need fewer indexes; read-heavy reporting tables can afford more.', 'Composite index column order matters: equality columns first, then range, most selective usually first.'],
    writeCost, ['Creating every index the missing-index DMV suggests.'], ['How do you choose column order in a composite index?']),
  Q('8-7', 'Mid', 'What is index fragmentation and when do you rebuild vs reorganize?',
    'Fragmentation is logical page order differing from physical order and/or half-empty pages, caused by page splits. Guideline: <5% ignore, 5–30% REORGANIZE, >30% REBUILD — but on SSDs with modern workloads, statistics updates often matter more than defragmentation.',
    ['REBUILD recreates the index (and updates statistics with fullscan); REORGANIZE is online and incremental.', 'FILLFACTOR leaves free space to reduce splits; random GUID keys cause heavy splits.', 'Only worry for large indexes (thousands of pages).'],
    fragScene, ['Nightly rebuild of every index "just in case".'], ['What is fill factor?']),
] as Module['interview']

export const m8: Module = {
  id: 'm8', title: 'Indexes & Performance', emoji: '⚡', color: '#eab308',
  blurb: 'B-trees, seek vs scan, covering indexes, execution plans, statistics and parameter sniffing.',
  lessons: [
    { id: '8-1', title: 'How indexes find rows (seek vs scan)', emoji: '🌳',
      analogy: { title: 'A book index vs reading every page', text: 'To find "Zebra" you can read the whole book (a SCAN) or open the index at the back, jump to the page number and go straight there (a SEEK). An index is that back-of-book index, but organised as a tree.' },
      sections: [{ heading: 'Watch a seek and a scan', text: 'Green path = seek (3 pages). Amber = scan (every page).', scene: seekScene }, { heading: 'Clustered vs non-clustered', text: 'One is the table itself, the other is a side directory.', scene: kinds }],
      remember: ['Seek = walk the tree to the key; scan = read everything.', 'Clustered index = the table, sorted. Only one per table.', 'Non-clustered index = separate directory with pointers.'],
      quiz: [{ q: 'How many clustered indexes can a table have?', options: ['1', '999', 'Unlimited'], answer: 0, why: 'The clustered index is the table data, so only one.' }] },
    { id: '8-2', title: 'Key lookups & covering indexes', emoji: '🎯',
      analogy: { title: 'The index card that sends you to the shelf', text: 'A library card catalog (non-clustered index) tells you the shelf number. If you need the whole book you walk to the shelf (key lookup) — once per book. A covering index is a card that already prints everything you need.' },
      sections: [{ heading: 'The lookup problem and the covering fix', text: 'Step through both trees.', scene: lookupScene }, { heading: 'Cost of every index', text: 'Reads get faster, writes get slower.', scene: writeCost }],
      remember: ['Key lookup = extra trip to the clustered index per row.', 'Cover the query with INCLUDE columns.', 'Every index slows writes — index what you query.'],
      quiz: [{ q: 'Best way to remove a costly key lookup?', options: ['Add INCLUDE columns', 'Delete the clustered index', 'Use SELECT *'], answer: 0, why: 'INCLUDE puts needed columns in the index leaf, so no extra trip.' }] },
    { id: '8-3', title: 'Reading execution plans', emoji: '🗺️',
      analogy: { title: 'A recipe the chef chose', text: 'The optimizer writes a recipe (the plan) from estimates. You can read it — right to left — and see which step is expensive.' },
      sections: [{ heading: 'A bad plan: scan then filter', text: 'The red operator is the problem.', scene: badPlan }, { heading: 'A better plan, and its next bottleneck', text: 'Seek + lookup, then cover.', scene: goodPlan }],
      remember: ['Read plans right → left.', 'Look for big cost %, scans, key lookups and estimate-vs-actual gaps.', 'SET STATISTICS IO, TIME ON measures logical reads and time.'],
      quiz: [{ q: 'In which direction do you read a plan?', options: ['Right to left', 'Left to right'], answer: 0, why: 'Data flows from the rightmost operators leftwards to SELECT.' }] },
    { id: '8-4', title: 'SARGability, statistics & sniffing', emoji: '📈',
      analogy: { title: 'A GPS that trusts old maps', text: 'The optimizer navigates with statistics (a map of your data). Old maps or a route chosen for one traveller reused for another (parameter sniffing) lead to bad trips.' },
      sections: [{ heading: 'Keep the column bare', text: 'Rewrite non-SARGable filters.', scene: sargScene }, { heading: 'Estimates come from statistics', text: 'A wrong estimate = a wrong plan.', scene: statsScene }, { heading: 'Parameter sniffing', text: 'One plan, two very different parameters.', scene: sniffing }, { heading: 'Page splits and fragmentation', text: 'Why indexes get messy.', scene: fragScene }],
      remember: ['Functions on a column in WHERE block seeks.', 'Statistics drive plan choice — keep them fresh.', 'Parameter sniffing = a cached plan suited to the first parameter only.'],
      quiz: [{ q: 'Which filter is SARGable?', options: ['YEAR(d) = 2024', 'd >= \'2024-01-01\' AND d < \'2025-01-01\''], answer: 1, why: 'A range on the raw column lets the index seek.' }] },
  ],
  exercises: ex8,
  interview: interview8,
  cheat: [
    { title: 'Create indexes', code: 'CREATE CLUSTERED INDEX CX ON t (id);\nCREATE NONCLUSTERED INDEX IX ON t (a, b) INCLUDE (c);\nCREATE UNIQUE INDEX UX ON t (email) WHERE email IS NOT NULL;   -- filtered' },
    { title: 'Measure', code: 'SET STATISTICS IO, TIME ON;\n-- Ctrl+M: include actual execution plan\nSELECT ...;' },
    { title: 'Plan red flags', code: 'Table/Index Scan with big cost  |  Key Lookup high cost\nEstimated rows << Actual rows   |  Sort/Hash spill warning\nImplicit conversion warning     |  Missing index suggestion (a hint only)' },
    { title: 'Maintenance', code: 'UPDATE STATISTICS dbo.T WITH FULLSCAN;\nALTER INDEX IX ON dbo.T REORGANIZE;   -- 5-30%\nALTER INDEX IX ON dbo.T REBUILD;      -- >30%' },
    { title: 'Find unused / missing', code: 'SELECT * FROM sys.dm_db_index_usage_stats;\nSELECT * FROM sys.dm_db_missing_index_details;' },
  ],
}
