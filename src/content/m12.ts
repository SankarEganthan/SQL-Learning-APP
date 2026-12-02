import type { Module, Scene } from '../types'
import { T, custom, flowScene, vt } from './helpers'
import { E, Q, cmpS, d1, d2, grid, groupBy, num } from './kit'

const emps = T('hr.Employees')
const custs = T('shop.Customers')
const orders = T('shop.Orders')

/* ---------- scenes ---------- */
const vals = [1, 2, 3, 7, 8, 10]
const islandsCode = `WITH v(n) AS (SELECT n FROM (VALUES (1),(2),(3),(7),(8),(10)) AS t(n)),\n     g AS (SELECT n, n - ROW_NUMBER() OVER (ORDER BY n) AS grp FROM v)\nSELECT MIN(n) AS StartN, MAX(n) AS EndN\nFROM   g\nGROUP BY grp\nORDER BY StartN;`
const grp = vals.map((n, i) => n - (i + 1))
const islands: Scene = custom([
  { caption: 'Goal: find runs of CONSECUTIVE numbers (islands). Values: 1,2,3, 7,8, 10.', tables: [vt('v', ['n'], vals.map((n) => ({ id: String(n), cells: [n] })))], code: [0, 0] },
  { caption: 'Trick: number the rows 1,2,3… with ROW_NUMBER().', tables: [vt('v + ROW_NUMBER', ['n', 'rn'], vals.map((n, i) => ({ id: String(n), cells: [n, i + 1] })))], code: [1, 1] },
  { caption: 'Subtract: n − rn. Inside a run of consecutive numbers BOTH grow by 1, so the difference stays CONSTANT (same color). A gap makes it jump.', tables: [vt('grp = n − rn', ['n', 'rn', 'grp'], vals.map((n, i) => ({ id: String(n), group: [...new Set(grp)].indexOf(grp[i]), cells: [n, i + 1, grp[i]] })))], code: [1, 1] },
  { caption: 'GROUP BY grp and take MIN / MAX: each island collapses to (start, end).', tables: [vt('Islands', ['StartN', 'EndN'], [...new Set(grp)].map((g, i) => ({ id: 'g' + g, group: i, state: 'new' as const, cells: [Math.min(...vals.filter((_, k) => grp[k] === g)), Math.max(...vals.filter((_, k) => grp[k] === g))] })))], code: [2, 5] },
], islandsCode)

const gapsCode = `WITH v(n) AS (SELECT n FROM (VALUES (1),(2),(3),(7),(8),(10)) AS t(n))\nSELECT n + 1 AS GapStart, nxt - 1 AS GapEnd\nFROM  (SELECT n, LEAD(n) OVER (ORDER BY n) AS nxt FROM v) AS x\nWHERE  nxt - n > 1;`
const gaps: Scene = custom([
  { caption: 'Gaps = the holes BETWEEN islands. Put each value next to the NEXT one with LEAD().', tables: [vt('n + LEAD', ['n', 'nxt', 'nxt − n'], vals.map((n, i) => ({ id: String(n), cells: [n, vals[i + 1] ?? null, vals[i + 1] ? vals[i + 1] - n : null] })))], code: [2, 2] },
  { caption: 'If nxt − n > 1, numbers are missing in between: from n+1 to nxt−1.', tables: [vt('n + LEAD', ['n', 'nxt', 'nxt − n'], vals.map((n, i) => ({ id: String(n), state: vals[i + 1] && vals[i + 1] - n > 1 ? ('warn' as const) : ('dim' as const), cells: [n, vals[i + 1] ?? null, vals[i + 1] ? vals[i + 1] - n : null] })))], code: [3, 3] },
  { caption: 'Result: the two gaps 4–6 and 9–9.', tables: [vt('Gaps', ['GapStart', 'GapEnd'], [{ id: 'a', cells: [4, 6], state: 'new' }, { id: 'b', cells: [9, 9], state: 'new' }])], code: [1, 1] },
], gapsCode)

const nth: Scene = (() => {
  const s = [...new Set(emps.filter((e) => e.Salary !== null).map((e) => num(e.Salary)))].sort((a, b) => b - a).slice(0, 5)
  return custom([
    { caption: 'Nth highest DISTINCT salary: DENSE_RANK numbers the distinct values without gaps, so rank = N picks it. (Top 5 distinct salaries shown.)', tables: [vt('Distinct salaries DESC', ['Salary', 'DENSE_RANK'], s.map((v, i) => ({ id: String(v), cells: [v, i + 1], state: i === 2 ? ('hit' as const) : ('normal' as const) })))], code: [0, 5] },
    { caption: 'With RANK or ROW_NUMBER, tied salaries would shift the numbers and the 3rd row might not be the 3rd highest VALUE.', tables: [], flow: { nodes: ['DENSE_RANK ✅', 'RANK (gaps)', 'ROW_NUMBER (ties split)'], active: 0 } },
  ], `WITH r AS (\n  SELECT DISTINCT Salary,\n         DENSE_RANK() OVER (ORDER BY Salary DESC) AS rk\n  FROM   hr.Employees WHERE Salary IS NOT NULL\n)\nSELECT Salary FROM r WHERE rk = 3;`)
})()

const medianScene: Scene = (() => {
  const sorted = emps.filter((e) => e.Salary !== null).map((e) => num(e.Salary)).sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  const view = sorted.slice(mid - 2, mid + 3)
  return custom([
    { caption: `19 known salaries sorted; the median is the MIDDLE one (10th). Showing the 5 values around the middle.`, tables: [vt('Sorted salaries (middle)', ['Salary', 'Position'], view.map((v, i) => ({ id: String(i), cells: [v, mid - 1 + i], state: i === 2 ? ('hit' as const) : ('normal' as const) })))], code: [0, 1] },
    { caption: 'PERCENTILE_CONT(0.5) interpolates between the two middle values when the count is even. It is a window function, so use DISTINCT (or TOP 1) to get one row.', tables: [vt('Result', ['MedianSalary'], [{ id: 'm', cells: [d2(sorted[mid])], state: 'new' }])], code: [0, 1] },
  ], `SELECT DISTINCT\n       CAST(PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY Salary) OVER () AS DECIMAL(10,2)) AS MedianSalary\nFROM hr.Employees;`)
})()

const scd2: Scene = custom([
  { caption: 'SCD Type 2 keeps HISTORY: never overwrite, add a new version. Start: one current row.', tables: [vt('#DimProduct', ['ProdId', 'Price', 'ValidFrom', 'ValidTo', 'IsCurrent'], [{ id: 'a', cells: [1, '1200.00', '2024-01-01', null, 1], state: 'hit' }])], code: [0, 1] },
  { caption: 'Price changes on 2024-06-01. Step 1: CLOSE the old row (set ValidTo, IsCurrent = 0).', tables: [vt('#DimProduct', ['ProdId', 'Price', 'ValidFrom', 'ValidTo', 'IsCurrent'], [{ id: 'a', cells: [1, '1200.00', '2024-01-01', '2024-06-01', 0], state: 'warn' }])], code: [2, 4] },
  { caption: 'Step 2: INSERT the new version as the current row. Both rows now tell the full story.', tables: [vt('#DimProduct', ['ProdId', 'Price', 'ValidFrom', 'ValidTo', 'IsCurrent'], [{ id: 'a', cells: [1, '1200.00', '2024-01-01', '2024-06-01', 0], state: 'dim' }, { id: 'b', cells: [1, '1100.00', '2024-06-01', null, 1], state: 'new' }])], code: [5, 6] },
], `UPDATE #DimProduct SET ValidTo = '2024-06-01', IsCurrent = 0\nWHERE  ProdId = 1 AND IsCurrent = 1;\n\nINSERT #DimProduct (ProdId, Price, ValidFrom, ValidTo, IsCurrent)\nVALUES (1, 1100.00, '2024-06-01', NULL, 1);`)

const rbar: Scene = flowScene(
  ['Cursor: 1 row', 'Cursor: next row', '… 1,000,000 times', 'Set-based: 1 statement'],
  ['A cursor/WHILE loop processes ONE row per iteration — "Row By Agonizing Row" (RBAR).', 'Every iteration has its own overhead (fetch, statements, logging, locks).', 'A million rows = a million round trips inside the engine: minutes or hours.', 'A set-based UPDATE/INSERT…SELECT lets the optimizer process all rows at once with parallelism and bulk logging: seconds.'],
  `-- RBAR (avoid)\nDECLARE c CURSOR FOR SELECT OrderId FROM shop.Orders;\n-- ... loop updating one row at a time ...\n\n-- Set-based (prefer)\nUPDATE o SET o.Status = N'Archived'\nFROM shop.Orders o WHERE o.OrderDate < '2024-03-01';`)

const keyset: Scene = custom([
  { caption: 'OFFSET paging must read AND discard all skipped rows: page 10,000 is slow.', tables: [vt('OFFSET 100000 ROWS FETCH 20', ['Step', 'Rows touched'], [{ id: '1', cells: ['skip 100,000 rows (read & throw away)', '100,000'], state: 'warn' }, { id: '2', cells: ['return 20 rows', '20'], state: 'normal' }])], code: [0, 3] },
  { caption: 'KEYSET (seek) paging remembers the last key of the previous page and seeks straight past it — always fast, no matter how deep.', tables: [vt('WHERE Id > @last ORDER BY Id', ['Step', 'Rows touched'], [{ id: '1', cells: ['index seek to @last', '≈ 3 pages'], state: 'hit' }, { id: '2', cells: ['read next 20 rows', '20'], state: 'hit' }])], code: [5, 8] },
], `-- OFFSET\nSELECT OrderId, OrderDate FROM shop.Orders\nORDER BY OrderId OFFSET 100000 ROWS FETCH NEXT 20 ROWS ONLY;\n\n-- KEYSET\nSELECT TOP (20) OrderId, OrderDate FROM shop.Orders\nWHERE  OrderId > @LastSeenOrderId\nORDER BY OrderId;`)

const tuning: Scene = flowScene(
  ['1 Measure', '2 Find the cost', '3 Why?', '4 Fix', '5 Verify'],
  ['Reproduce it. SET STATISTICS IO, TIME ON and capture the ACTUAL plan. Know the baseline (e.g. 2.1M logical reads, 9 s).', 'Which operator costs the most? Scan, key lookup, sort/spill, hash join, estimate vs actual gap?', 'Root cause: non-SARGable predicate, missing/wrong index, stale statistics, parameter sniffing, implicit conversion, blocking?', 'Smallest fix that addresses the cause: rewrite the predicate, add a covering index, update stats, simplify the query, change the design.', 'Re-measure with the same inputs; compare reads/time; check writes and other queries were not hurt. Document it.'],
)

const caseStudy: Scene = custom([
  { caption: 'CASE STUDY: "The orders report takes 40 seconds".', tables: [vt('Before', ['Symptom', 'Value'], [{ id: '1', cells: ['Logical reads', '1,850,000'], state: 'warn' }, { id: '2', cells: ['Plan', 'Clustered Index Scan 91%'], state: 'warn' }, { id: '3', cells: ['Predicate', 'WHERE YEAR(OrderDate) = 2024 AND CustId = @c'], state: 'warn' }])] },
  { caption: 'Fix 1: make the date filter SARGable. Fix 2: composite index (CustId, OrderDate) INCLUDE (Status).', tables: [vt('After', ['Symptom', 'Value'], [{ id: '1', cells: ['Logical reads', '12'], state: 'hit' }, { id: '2', cells: ['Plan', 'Index Seek 99%'], state: 'hit' }, { id: '3', cells: ['Time', '40 s → 5 ms'], state: 'new' }])] },
], `WHERE CustId = @c\n  AND OrderDate >= '2024-01-01' AND OrderDate < '2025-01-01'\n\nCREATE INDEX IX_Orders_Cust_Date ON shop.Orders (CustId, OrderDate) INCLUDE (Status);`)

const designBig: Scene = flowScene(
  ['OLTP database', 'Read replica / AG secondary', 'ETL / CDC', 'Star schema + columnstore', 'Reports'],
  ['Orders are written to the normalized OLTP database (fast, small transactions).', 'Heavy reads move to a readable secondary so reporting never blocks orders.', 'Incremental loads (Change Tracking, CDC or rowversion) feed the warehouse.', 'A star schema with clustered columnstore compresses 500M rows ~10× and scans them fast with batch mode.', 'Dashboards query pre-aggregated or columnstore data in seconds.'],
)

const expandContract: Scene = flowScene(
  ['Expand', 'Backfill', 'Dual write / read', 'Switch', 'Contract'],
  ['Add the new column/table (nullable, no locks, no downtime).', 'Backfill existing data in small batches.', 'App writes both old and new; reads new with fallback.', 'Flip all reads to the new structure.', 'Remove the old column in a later release once nothing uses it.'],
)

/* ---------- expected ---------- */
const sal = emps.filter((e) => e.Salary !== null).map((e) => num(e.Salary))
const distinctDesc = [...new Set(sal)].sort((a, b) => b - a)
const sortedAsc = [...sal].sort((a, b) => a - b)
const cityGroups = groupBy(custs, 'City').filter(([, g]) => g.length > 1).map(([k, g]) => [k as string, g.map((c) => c.Name as string).sort(cmpS).join(', ')]).sort((a, b) => cmpS(a[0], b[0]))
const byStatus = groupBy(orders, 'Status').map(([k, g]) => ({ s: k as string, n: g.length })).sort((a, b) => b.n - a.n || cmpS(a.s, b.s))

const ex12 = [
  E('12-1', 'Medium', 'Islands of consecutive numbers', 'From the values 1, 2, 3, 7, 8, 10 return each run of consecutive numbers as StartN and EndN, ordered by StartN. (Gaps-and-islands trick: n − ROW_NUMBER().)', [],
    ['Use VALUES to build the list in a CTE.', 'Compute grp = n - ROW_NUMBER() OVER (ORDER BY n).', 'GROUP BY grp and take MIN(n), MAX(n).'],
    islandsCode, islands, grid(['StartN', 'EndN'], [[1, 3], [7, 8], [10, 10]])),
  E('12-2', 'Medium', 'Find the missing numbers', 'For the same values 1, 2, 3, 7, 8, 10 list the gaps (ranges of missing numbers) as GapStart and GapEnd.', [],
    ['LEAD(n) OVER (ORDER BY n) gives the next value on the same row.', 'A gap exists where next − current > 1.', 'GapStart = n + 1, GapEnd = next − 1.'],
    gapsCode, gaps, grid(['GapStart', 'GapEnd'], [[4, 6], [9, 9]])),
  E('12-3', 'Medium', 'Third highest salary', 'Return the 3rd highest DISTINCT salary in the company as Salary.', ['hr.Employees'],
    ['Distinct + ranking without gaps = DENSE_RANK.', 'Compute rank in a CTE, filter rk = 3.', 'Ignore NULL salaries.'],
    `WITH r AS (\n  SELECT DISTINCT Salary,\n         DENSE_RANK() OVER (ORDER BY Salary DESC) AS rk\n  FROM   hr.Employees\n  WHERE  Salary IS NOT NULL\n)\nSELECT Salary FROM r WHERE rk = 3;`, nth,
    grid(['Salary'], [[d2(distinctDesc[2])]]), 'Alternative: SELECT … ORDER BY Salary DESC OFFSET 2 ROWS FETCH NEXT 1 ROWS ONLY on a DISTINCT list.'),
  E('12-4', 'Hard', 'Median salary', 'Return the median of the known salaries as MedianSalary (DECIMAL(10,2)), as a single row.', ['hr.Employees'],
    ['PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY Salary) OVER ()', 'It is a window function — it repeats on every row.', 'Use SELECT DISTINCT to collapse to one row; NULL salaries are ignored.'],
    `SELECT DISTINCT\n       CAST(PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY Salary) OVER () AS DECIMAL(10,2)) AS MedianSalary\nFROM   hr.Employees;`, medianScene,
    grid(['MedianSalary'], [[d2(sortedAsc.length % 2 ? sortedAsc[(sortedAsc.length - 1) / 2] : (sortedAsc[sortedAsc.length / 2 - 1] + sortedAsc[sortedAsc.length / 2]) / 2)]])),
  E('12-5', 'Medium', 'Who shares a city?', 'For cities with more than one customer show City and Customers = their names joined with ", " (A→Z inside). Order by City.', ['shop.Customers'],
    ['GROUP BY City HAVING COUNT(*) > 1.', 'STRING_AGG(Name, \', \') WITHIN GROUP (ORDER BY Name).', 'Order by City.'],
    `SELECT City,\n       STRING_AGG(Name, ', ') WITHIN GROUP (ORDER BY Name) AS Customers\nFROM   shop.Customers\nGROUP BY City\nHAVING COUNT(*) > 1\nORDER BY City;`, nth,
    grid(['City', 'Customers'], cityGroups), 'The animation shows the nth-salary idea, not this query — the logic is covered in Module 7.'),
  E('12-6', 'Hard', 'Share of orders per status', 'For each order Status show Cnt and Pct = 100 * count / total orders as DECIMAL(5,1). Order by Cnt DESC, Status. (Combine GROUP BY with a window function over the aggregate.)', ['shop.Orders'],
    ['COUNT(*) per status via GROUP BY.', 'Total of the counts: SUM(COUNT(*)) OVER ().', 'CAST(100.0 * COUNT(*) / SUM(COUNT(*)) OVER () AS DECIMAL(5,1)).'],
    `SELECT Status,\n       COUNT(*) AS Cnt,\n       CAST(100.0 * COUNT(*) / SUM(COUNT(*)) OVER () AS DECIMAL(5,1)) AS Pct\nFROM   shop.Orders\nGROUP BY Status\nORDER BY Cnt DESC, Status;`, tuning,
    grid(['Status', 'Cnt', 'Pct'], byStatus.map((x) => [x.s, x.n, d1((100 * x.n) / orders.length)])), 'Window functions run AFTER GROUP BY, so they can wrap aggregates.'),
  E('12-7', 'Hard', 'Slowly changing dimension (Type 2)', 'Create temp table #DimProduct(ProdId, Price DECIMAL(10,2), ValidFrom DATE, ValidTo DATE NULL, IsCurrent BIT) with one current row (1, 1200.00, 2024-01-01). The price changes to 1100.00 on 2024-06-01: close the old row and insert the new current row. Return all rows ordered by ValidFrom.', [],
    ['Step 1: UPDATE the current row: ValidTo = change date, IsCurrent = 0.', 'Step 2: INSERT the new version with ValidTo NULL and IsCurrent = 1.', 'Do both in one transaction in real life.'],
    `CREATE TABLE #DimProduct (ProdId INT, Price DECIMAL(10,2), ValidFrom DATE, ValidTo DATE NULL, IsCurrent BIT);\nINSERT #DimProduct VALUES (1, 1200.00, '2024-01-01', NULL, 1);\n\nBEGIN TRAN;\n  UPDATE #DimProduct SET ValidTo = '2024-06-01', IsCurrent = 0\n  WHERE  ProdId = 1 AND IsCurrent = 1;\n  INSERT #DimProduct VALUES (1, 1100.00, '2024-06-01', NULL, 1);\nCOMMIT;\n\nSELECT ProdId, Price, ValidFrom, ValidTo, IsCurrent\nFROM   #DimProduct\nORDER BY ValidFrom;`, scd2,
    grid(['ProdId', 'Price', 'ValidFrom', 'ValidTo', 'IsCurrent'], [[1, '1200.00', '2024-01-01', '2024-06-01', 0], [1, '1100.00', '2024-06-01', null, 1]])),
]

const interview12 = [
  Q('12-1', 'Senior', 'A report query is slow. Walk me through your tuning approach.',
    'Measure first (actual plan, STATISTICS IO/TIME), find the most expensive operator, identify the root cause (non-SARGable predicate, missing or wrong index, stale statistics, sniffing, implicit conversion, blocking), apply the smallest targeted fix, then re-measure and check side effects on writes and other queries.',
    ['Always compare estimated vs actual rows.', 'Query Store gives regressions and plan history.', 'Prefer rewriting/indexing over hints; hints are a last resort.', 'Ask whether the query should exist at all (can it be cached or pre-aggregated?).'],
    tuning, ['Adding random indexes without reading the plan.'], ['What would you do if the fix needs a code change you cannot make?']),
  Q('12-2', 'Senior', 'Show me a real tuning example end-to-end.',
    'Example: 40 s report with 1.85M logical reads, Clustered Index Scan, and WHERE YEAR(OrderDate) = 2024. Rewrite to a date range and add IX (CustId, OrderDate) INCLUDE (Status): reads drop to ~12, an Index Seek replaces the scan, and time drops to milliseconds.',
    ['Quote numbers before and after — it proves the impact.', 'Check the index does not hurt insert speed noticeably.', 'Document the change and monitor with Query Store.'],
    caseStudy, ['Describing the fix without evidence.'], ['How do you prove the index was worth it?']),
  Q('12-3', 'Mid', 'Why is set-based better than a cursor, and when is a cursor acceptable?',
    'Set-based statements let the optimizer process all rows together with indexes, parallelism and bulk logging; cursors process one row at a time with high per-row overhead (RBAR). Cursors are acceptable for admin tasks over a few objects (e.g. looping over databases or tables), or inherently sequential procedural logic.',
    ['Window functions, recursive CTEs and APPLY replace most cursor patterns.', 'If you must loop, use a fast-forward read-only cursor or batches.', 'Row-by-row logic hidden in scalar UDFs is the same problem.'],
    rbar, ['Using a cursor for running totals.'], ['Rewrite a running-total cursor with a window function.']),
  Q('12-4', 'Senior', 'Explain the gaps-and-islands technique.',
    'For islands (consecutive runs): number rows with ROW_NUMBER() and subtract from the value (or from a date index); inside one run the difference is constant, so GROUP BY it and take MIN/MAX. For gaps: LEAD/LAG the next value and report where the difference is greater than the step.',
    ['Works with dates too: DATEADD(DAY, -ROW_NUMBER() OVER (ORDER BY d), d).', 'Typical uses: login streaks, downtime windows, missing invoice numbers.', 'LAG with a flag + running SUM is the alternative "start of group" method.'],
    islands, ['Using self-joins when a window function suffices.'], ['Find users with 5+ consecutive login days.']),
  Q('12-5', 'Mid', 'Several ways to get the Nth highest salary?',
    'DENSE_RANK() = N in a CTE (handles ties and distinct values); DISTINCT … ORDER BY … OFFSET N-1 ROWS FETCH 1; or a correlated subquery counting distinct higher salaries. Mention ties and NULLs and that RANK/ROW_NUMBER give different answers with duplicates.',
    ['For "per department" add PARTITION BY.', 'OFFSET/FETCH is concise but needs DISTINCT to be about distinct values.', 'TOP 1 over a subquery of TOP N is the old-school approach.'],
    nth, ['Using ROW_NUMBER and ignoring ties.'], ['Nth highest salary per department?']),
  Q('12-6', 'Senior', 'How would you implement Slowly Changing Dimension Type 2 in T-SQL?',
    'Keep one row per version with ValidFrom, ValidTo (NULL or 9999-12-31) and IsCurrent. On change: in one transaction close the current row and insert the new version (MERGE or UPDATE + INSERT, with HOLDLOCK/serializable for safety). Use surrogate keys in the dimension so facts point at the right version.',
    ['Type 1 overwrites (no history); Type 2 versions rows; Type 3 stores the previous value in a column.', 'Detect changes with a hash of the tracked columns.', 'SQL Server temporal tables give Type-2-like history automatically for the source table.'],
    scd2, ['Updating the existing row (that is Type 1).'], ['How do facts reference the right dimension version?']),
  Q('12-7', 'Senior', 'How do you paginate a 500-million-row table?',
    'Use keyset (seek) pagination — WHERE key > @last ORDER BY key with TOP — backed by an index on the sort key (include the tiebreaker). OFFSET/FETCH re-reads and discards all skipped rows, getting slower with each page.',
    ['For multi-column sorts use a row-value style predicate: (a > @a) OR (a = @a AND id > @id).', 'Pass the last key back to the client as an opaque cursor token.', 'Offer "jump to page N" only with OFFSET and limit the depth.'],
    keyset, ['Exposing deep OFFSET paging in an API.'], ['How do you page by a non-unique column?']),
  Q('12-8', 'Senior', 'Design: reports on a 500M-row orders table are killing the OLTP system. What do you do?',
    'Separate workloads: offload reads to a readable secondary or a warehouse; feed it with incremental loads (CDC/Change Tracking); model a star schema with clustered columnstore for compression and batch-mode scans; pre-aggregate hot metrics; partition by date for maintenance. Keep OLTP lean with proper indexes and RCSI.',
    ['Quantify requirements: freshness, concurrency, data volume, retention.', 'Consider indexed views or summary tables for fixed dashboards.', 'Plan monitoring (Query Store, wait stats) and capacity.'],
    designBig, ['Throwing hardware at it before understanding the workload.'], ['How do you keep the warehouse in sync?']),
  Q('12-9', 'Senior', 'How do you change a huge table\'s schema without downtime?',
    'Use the expand/contract pattern: add the new nullable column/table (metadata-only), backfill in small batches, deploy code that dual-writes and then reads the new structure, finally remove the old one in a later release. Use online operations (ONLINE = ON, resumable index builds) and test on a copy.',
    ['Adding a NOT NULL column with a default is metadata-only in modern versions, but verify.', 'Batch updates to avoid lock escalation and log growth.', 'Always have a rollback plan and feature flags.'],
    expandContract, ['Running ALTER TABLE on a busy 500M-row table during business hours without testing.'], ['What is a resumable index rebuild?']),
] as Module['interview']

export const m12: Module = {
  id: 'm12', title: 'Senior Scenarios', emoji: '🏆', color: '#f97316',
  blurb: 'Gaps & islands, Nth/median, SCD Type 2, set-based vs RBAR, keyset paging and tuning case studies.',
  lessons: [
    { id: '12-1', title: 'Gaps & islands', emoji: '🏝️',
      analogy: { title: 'Islands in the sea', text: 'Numbers 1,2,3 form an island, 7,8 another, 10 a tiny one. The sea between them is a gap. The trick: subtract a counter — numbers on the same island all give the same answer.' },
      sections: [{ heading: 'Find the islands', text: 'ROW_NUMBER minus value.', scene: islands }, { heading: 'Find the gaps', text: 'LEAD to look ahead.', scene: gaps }],
      remember: ['Islands: n − ROW_NUMBER() is constant within a run.', 'Gaps: LEAD(n) − n > 1.', 'Works for dates too.'],
      quiz: [{ q: 'Inside one island, n − ROW_NUMBER() is…', options: ['Constant', 'Increasing'], answer: 0, why: 'Both grow by 1 together, so their difference never changes.' }] },
    { id: '12-2', title: 'Nth highest, median & percentages', emoji: '📊',
      analogy: { title: 'A podium with ties', text: 'DENSE_RANK keeps the podium tidy: three people tie for silver, the next is bronze. That makes "3rd highest" simple.' },
      sections: [{ heading: 'Nth highest with DENSE_RANK', text: 'Distinct values ranked.', scene: nth }, { heading: 'The median', text: 'The middle of sorted values.', scene: medianScene }],
      remember: ['DENSE_RANK for Nth distinct value.', 'PERCENTILE_CONT(0.5) = median.', 'Window functions can wrap aggregates (SUM(COUNT(*)) OVER ()).'],
      quiz: [{ q: 'Best ranking for "3rd highest distinct salary"?', options: ['ROW_NUMBER', 'DENSE_RANK'], answer: 1, why: 'DENSE_RANK has no gaps and treats ties as one rank.' }] },
    { id: '12-3', title: 'History, paging & set-based thinking', emoji: '🧠',
      analogy: { title: 'A new page in the ledger', text: 'SCD Type 2 never erases: it closes the old line and writes a new one. Keyset paging bookmarks the last line you read instead of counting from page 1.' },
      sections: [{ heading: 'SCD Type 2', text: 'Close and insert.', scene: scd2 }, { heading: 'Keyset vs OFFSET paging', text: 'Deep pages stay fast.', scene: keyset }, { heading: 'RBAR vs set-based', text: 'One row at a time is the enemy.', scene: rbar }],
      remember: ['SCD2 = close old row + insert new row.', 'Keyset paging seeks; OFFSET reads and discards.', 'Think in sets, not loops.'],
      quiz: [{ q: 'Why is deep OFFSET paging slow?', options: ['It reads and discards skipped rows', 'It locks the table'], answer: 0, why: 'SQL Server must still read all skipped rows.' }] },
    { id: '12-4', title: 'Tuning playbook & design cases', emoji: '🔧',
      analogy: { title: 'A doctor, not a guesser', text: 'Measure symptoms, diagnose, treat, then re-test. Never prescribe indexes blindly.' },
      sections: [{ heading: 'The 5-step playbook', text: 'Measure → find → why → fix → verify.', scene: tuning }, { heading: 'A real before/after', text: 'From 40 s to 5 ms.', scene: caseStudy }, { heading: 'Offloading reports', text: 'A common design question.', scene: designBig }, { heading: 'Zero-downtime changes', text: 'Expand / contract.', scene: expandContract }],
      remember: ['Measure before and after.', 'Smallest fix addressing the root cause.', 'Separate reporting from OLTP when volume grows.'],
      quiz: [{ q: 'First tuning step?', options: ['Add an index', 'Measure (actual plan, IO, time)'], answer: 1, why: 'You cannot improve what you have not measured.' }] },
  ],
  exercises: ex12,
  interview: interview12,
  cheat: [
    { title: 'Islands', code: 'SELECT MIN(n), MAX(n)\nFROM (SELECT n, n - ROW_NUMBER() OVER (ORDER BY n) AS grp FROM t) x\nGROUP BY grp;' },
    { title: 'Gaps', code: 'SELECT n + 1 AS GapStart, nxt - 1 AS GapEnd\nFROM (SELECT n, LEAD(n) OVER (ORDER BY n) AS nxt FROM t) x\nWHERE nxt - n > 1;' },
    { title: 'Nth highest', code: 'WITH r AS (SELECT DISTINCT v, DENSE_RANK() OVER (ORDER BY v DESC) rk FROM t)\nSELECT v FROM r WHERE rk = @N;' },
    { title: 'Keyset paging', code: 'SELECT TOP (20) * FROM t WHERE Id > @last ORDER BY Id;' },
    { title: 'Tuning playbook', code: '1 Measure (plan, STATISTICS IO/TIME)\n2 Find the costly operator\n3 Root cause (SARGable? index? stats? sniffing?)\n4 Smallest fix\n5 Verify + check side effects' },
  ],
}
