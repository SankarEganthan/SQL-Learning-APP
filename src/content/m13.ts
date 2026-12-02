import type { Module, Scene } from '../types'
import { T, custom, flowScene, vrows, vt, windowScene } from './helpers'
import { timelineScene } from './builders2'
import { E, Q, cmpS, d2, grid, groupBy, num } from './kit'
import type { Row } from '../data/db'

const emps = T('hr.Employees')
const custs = T('shop.Customers')
const orders = T('shop.Orders')

/* ---------- join algorithms ---------- */
const outer = custs.filter((c) => [1, 2, 3].includes(num(c.CustId)))
const inner = orders.filter((o) => outer.some((c) => c.CustId === o.CustId)).slice(0, 5)
const nlCode = `SELECT c.Name, o.OrderId\nFROM   shop.Customers c\nINNER LOOP JOIN shop.Orders o ON o.CustId = c.CustId;`
const nestedLoops: Scene = {
  code: nlCode,
  steps: [
    { caption: 'NESTED LOOPS: take the OUTER table one row at a time…', tables: [vt('Outer: Customers', ['CustId', 'Name'], vrows(outer, ['CustId', 'Name'], 'CustId', 'C')), vt('Inner: Orders', ['OrderId', 'CustId'], vrows(inner, ['OrderId', 'CustId'], 'OrderId', 'O'))], code: [0, 2] },
    ...outer.map((c, i) => {
      const matches = inner.filter((o) => o.CustId === c.CustId)
      return {
        caption: `…for outer row ${i + 1} it searches the inner table (best with an index seek) and finds ${matches.length} match(es). Then the next outer row.`,
        tables: [
          vt('Outer: Customers', ['CustId', 'Name'], vrows(outer, ['CustId', 'Name'], 'CustId', 'C').map((r) => ({ ...r, state: r.id === 'C' + c.CustId ? ('hit' as const) : ('dim' as const) }))),
          vt('Inner: Orders', ['OrderId', 'CustId'], vrows(inner, ['OrderId', 'CustId'], 'OrderId', 'O').map((r, k) => ({ ...r, state: inner[k].CustId === c.CustId ? ('hit' as const) : ('dim' as const) }))),
        ],
        links: matches.map((o) => ['C' + c.CustId, 'O' + o.OrderId] as [string, string]),
        code: [0, 2] as [number, number],
      }
    }),
    { caption: 'Cost ≈ outer rows × cost of one inner seek. Great when the outer side is SMALL and the inner side has an index. Terrible for two big unindexed tables.', tables: [] , flow: { nodes: ['small outer', 'index seek per row', 'cheap'], active: 2 } },
  ],
}

const hashJoin: Scene = (() => {
  const build = custs.slice(0, 5)
  const bucket = (id: unknown) => num(id) % 3
  const probe = orders.slice(0, 5)
  const code = `SELECT c.Name, o.OrderId\nFROM   shop.Customers c\nINNER HASH JOIN shop.Orders o ON o.CustId = c.CustId;`
  return {
    code,
    steps: [
      { caption: 'HASH JOIN, phase 1 — BUILD: read the smaller input and put each row into a hash table (a bucket chosen by hashing the join key).', tables: [vt('Build input: Customers', ['CustId', 'Name'], vrows(build, ['CustId', 'Name'], 'CustId'))], code: [0, 2] },
      { caption: 'The hash table lives in memory (needs a memory grant). Each bucket holds the rows whose key hashes to it.', tables: [vt('Hash table (in memory)', ['Bucket', 'Keys inside'], [0, 1, 2].map((b) => ({ id: 'b' + b, cells: [b, build.filter((c) => bucket(c.CustId) === b).map((c) => c.CustId).join(', ') || '—'], state: 'new' as const })))], code: [0, 2] },
      { caption: 'Phase 2 — PROBE: stream the other input; hash each order\'s CustId and look in just ONE bucket. No sorting, no index needed.', tables: [vt('Probe input: Orders', ['OrderId', 'CustId'], vrows(probe, ['OrderId', 'CustId'], 'OrderId').map((r, i) => ({ ...r, state: i % 2 ? ('hit' as const) : ('normal' as const) }))), vt('Hash table (in memory)', ['Bucket', 'Keys inside'], [0, 1, 2].map((b) => ({ id: 'b' + b, cells: [b, build.filter((c) => bucket(c.CustId) === b).map((c) => c.CustId).join(', ') || '—'] })))], code: [0, 2] },
      { caption: 'Cost ≈ read both inputs once. Best for LARGE, unsorted, unindexed inputs (warehouse queries). Weakness: big memory grant — if too small it SPILLS to tempdb.', tables: [], flow: { nodes: ['build small side', 'hash in memory', 'probe big side', 'spill risk'], active: 3 } },
    ],
  }
})()

const mergeJoin: Scene = (() => {
  const a = [1, 3, 4, 7, 9], b = [1, 2, 4, 4, 9]
  const rowsA = (cur: number) => a.map((x, i) => ({ id: 'a' + i, cells: [x], state: i === cur ? ('hit' as const) : i < cur ? ('dim' as const) : undefined }))
  const rowsB = (cur: number) => b.map((x, i) => ({ id: 'b' + i, cells: [x], state: i === cur ? ('hit' as const) : i < cur ? ('dim' as const) : undefined }))
  const mk = (ai: number, bi: number, caption: string) => ({ caption, tables: [vt('Left (sorted by key)', ['key'], rowsA(ai)), vt('Right (sorted by key)', ['key'], rowsB(bi))], links: ai < a.length && bi < b.length && a[ai] === b[bi] ? ([['a' + ai, 'b' + bi]] as [string, string][]) : undefined })
  return {
    code: `-- both inputs already sorted on the join key\nSELECT * FROM A INNER MERGE JOIN B ON B.key = A.key;`,
    steps: [
      mk(0, 0, 'MERGE JOIN needs BOTH inputs sorted on the join key (an index gives that for free). Two pointers walk down together.'),
      mk(0, 0, '1 = 1 → match! Output the pair, move forward.'),
      mk(1, 1, '3 vs 2: right is smaller → advance the RIGHT pointer only.'),
      mk(1, 2, '3 vs 4: left is smaller → advance the LEFT pointer.'),
      mk(2, 2, '4 = 4 → match (and the next right 4 matches too — duplicates are handled by remembering the start).'),
      mk(4, 4, '… each input is read ONCE, in order. Cost ≈ rows(A) + rows(B). Unbeatable when both sides are already sorted; otherwise a Sort operator is added first.'),
    ],
  }
})()

const joinCompare: Scene = custom([
  { caption: 'Three physical ways to execute one logical JOIN. The optimizer picks by estimated cost.', tables: [vt('Join algorithms', ['', 'Nested Loops', 'Hash Match', 'Merge Join'], [
    { id: '1', cells: ['Best when', 'small outer + indexed inner', 'big, unsorted inputs', 'both inputs sorted'], state: 'hit' },
    { id: '2', cells: ['Needs', 'index on inner (else slow)', 'memory grant', 'sorted input / index'], state: 'new' },
    { id: '3', cells: ['Cost grows like', 'outer × inner seek', 'A + B', 'A + B (+ sort)'], state: 'normal' },
    { id: '4', cells: ['Typical in', 'OLTP lookups', 'reporting / warehouse', 'sorted range joins'], state: 'hit' },
    { id: '5', cells: ['Danger', 'millions of inner seeks', 'spill to tempdb', 'extra Sort, many-to-many'], state: 'warn' }])] },
])

const joinHints: Scene = flowScene(
  ['Estimate rows', 'Pick cheapest join', 'Bad estimate?', 'Wrong algorithm', 'Fix stats / index'],
  ['The optimizer estimates how many rows each side returns.', 'It costs Nested Loops, Hash and Merge and chooses the cheapest.', 'If the estimate is wrong (stale statistics, skew)…', '…it may pick Nested Loops for millions of rows (slow) or a Hash with too little memory (spill).', 'Fix the CAUSE: update statistics, add the missing index, simplify the query. Join hints (LOOP/HASH/MERGE) are a last resort that removes the optimizer\'s freedom.'],
  `SELECT ... FROM A INNER HASH JOIN B ON ...   -- hint: forces the algorithm\nOPTION (HASH JOIN)                           -- query-level hint`)

/* ---------- reporting totals ---------- */
const deptSum = groupBy(emps, 'DeptId').map(([k, g]) => ({ DeptId: k as number, S: g.reduce((a, e) => a + (e.Salary === null ? 0 : num(e.Salary)), 0) })).sort((a, b) => a.DeptId - b.DeptId)
const grand = deptSum.reduce((a, x) => a + x.S, 0)
const rollupScene: Scene = custom([
  { caption: 'A normal GROUP BY gives ONE level: totals per department.', tables: [vt('GROUP BY DeptId', ['DeptId', 'TotalSalary'], deptSum.map((x) => ({ id: String(x.DeptId), cells: [x.DeptId, d2(x.S)] })))], code: [0, 2] },
  { caption: 'GROUP BY ROLLUP adds a SUBTOTAL row above the detail: here the grand total (DeptId = NULL). GROUPING(DeptId) = 1 tells you the NULL is a subtotal, not real data.', tables: [vt('GROUP BY ROLLUP (DeptId)', ['DeptId', 'TotalSalary', 'GROUPING'], [...deptSum.map((x) => ({ id: String(x.DeptId), cells: [x.DeptId, d2(x.S), 0] as (string | number | null)[] })), { id: 'g', state: 'new' as const, cells: [null, d2(grand), 1] as (string | number | null)[] }])], code: [0, 2] },
], `SELECT DeptId, SUM(Salary) AS TotalSalary\nFROM   hr.Employees\nGROUP BY ROLLUP (DeptId);`)

const groupingFamily: Scene = custom([
  { caption: 'Three siblings — all produce several grouping levels in ONE pass over the data.', tables: [vt('GROUP BY extensions', ['Syntax', 'Levels produced', 'Use for'], [
    { id: '1', cells: ['ROLLUP (a, b)', '(a,b) (a) ()', 'hierarchies: year → month → total'], state: 'hit' },
    { id: '2', cells: ['CUBE (a, b)', '(a,b) (a) (b) ()', 'every combination (cross-tab)'], state: 'new' },
    { id: '3', cells: ['GROUPING SETS ((a),(b),())', 'exactly the sets you list', 'custom report layouts'], state: 'hit' }])] },
  { caption: 'Always use GROUPING(col) to tell a real NULL from a subtotal NULL.', tables: [], flow: { nodes: ['detail rows', 'subtotals', 'grand total', 'GROUPING() = 1'], active: 3 } },
], `SELECT Status, COUNT(*) AS OrderCount\nFROM   shop.Orders\nGROUP BY GROUPING SETS ((Status), ());`)

const sample = emps.filter((e) => [4, 5].includes(num(e.DeptId)) && e.Salary !== null)
const firstValue = windowScene({ title: 'hr.Employees', cols: ['EmpId', 'Name', 'DeptId', 'Salary'], rows: sample, idKey: 'EmpId', partitionBy: 'DeptId', order: (a, b) => num(b.Salary) - num(a.Salary) || num(a.EmpId) - num(b.EmpId), name: 'TopEarner', fn: (g) => g[0].Name as string, frame: () => [0, 0], frameLabel: 'FIRST_VALUE reads the first row of the ordered window (purple)',
  code: `SELECT Name, DeptId, Salary,\n       FIRST_VALUE(Name) OVER (PARTITION BY DeptId\n                               ORDER BY Salary DESC, EmpId) AS TopEarner\nFROM   hr.Employees;`, line: [1, 3] })
const d1emps = emps.filter((e) => num(e.DeptId) === 1)
const pr = (g: Row[], i: number) => { const s = g[i].Salary; const rank = 1 + g.filter((r) => num(r.Salary) < num(s)).length; return g.length === 1 ? '0.00' : ((rank - 1) / (g.length - 1)).toFixed(2) }
const pctRank = windowScene({ title: 'hr.Employees (dept 1)', cols: ['EmpId', 'Name', 'Salary'], rows: d1emps, idKey: 'EmpId', order: (a, b) => num(a.Salary) - num(b.Salary) || num(a.EmpId) - num(b.EmpId), name: 'PctRank', fn: pr, frameLabel: 'PERCENT_RANK = (rank − 1) ÷ (rows − 1)',
  code: `SELECT Name, Salary,\n       PERCENT_RANK() OVER (ORDER BY Salary) AS PctRank\nFROM   hr.Employees WHERE DeptId = 1;`, line: [1, 1] })

const distFns: Scene = custom([
  { caption: 'More window functions worth knowing:', tables: [vt('Window function cheat table', ['Function', 'Returns', 'Example use'], [
    { id: '1', cells: ['FIRST_VALUE / LAST_VALUE', 'first/last value in the frame', 'top earner next to every employee'], state: 'hit' },
    { id: '2', cells: ['NTILE(n)', 'bucket number 1..n', 'quartiles, deciles'], state: 'normal' },
    { id: '3', cells: ['PERCENT_RANK', '(rank−1)/(rows−1) → 0..1', 'relative standing'], state: 'normal' },
    { id: '4', cells: ['CUME_DIST', 'share of rows ≤ this row', '"top 20%" cut-offs'], state: 'normal' },
    { id: '5', cells: ['PERCENTILE_CONT / _DISC', 'interpolated / actual value at a percentile', 'median, p95'], state: 'new' }])] },
])

/* ---------- data types, collation, split, bulk ---------- */
const floatTrap: Scene = custom([
  { caption: 'FLOAT is approximate. Some decimal fractions have no exact binary form, so arithmetic leaves tiny errors.', tables: [vt('0.1 + 0.2 = 0.3 ?', ['Type', '0.1 + 0.2', 'equals 0.3?'], [
    { id: '1', cells: ['FLOAT', '0.30000000000000004', 'NO ❌'], state: 'warn' },
    { id: '2', cells: ['DECIMAL(5,2)', '0.30', 'YES ✅'], state: 'hit' }])], code: [0, 4] },
  { caption: 'Rule: money and anything that must add up exactly → DECIMAL (e.g. DECIMAL(19,4)). FLOAT is for science/measurements where tiny error is fine.', tables: [vt('Pick the right type', ['Data', 'Use', 'Avoid'], [
    { id: 'a', cells: ['Money', 'DECIMAL(19,4)', 'FLOAT, MONEY (rounding in division)'], state: 'hit' },
    { id: 'b', cells: ['Date + time', 'DATETIME2(0-7)', 'DATETIME (3 ms rounding, wider)'], state: 'hit' },
    { id: 'c', cells: ['Date only', 'DATE', 'DATETIME'], state: 'hit' },
    { id: 'd', cells: ['Text, any language', 'NVARCHAR(n)', 'NVARCHAR(MAX) everywhere'], state: 'hit' },
    { id: 'e', cells: ['IDs', 'INT / BIGINT IDENTITY', 'random GUID clustered'], state: 'hit' }])] },
], `SELECT CASE WHEN CAST(0.1 AS FLOAT) + CAST(0.2 AS FLOAT) = CAST(0.3 AS FLOAT)\n            THEN 'equal' ELSE 'not equal' END AS FloatEqual,\n       CASE WHEN CAST(0.1 AS DECIMAL(5,2)) + CAST(0.2 AS DECIMAL(5,2)) = CAST(0.3 AS DECIMAL(5,2))\n            THEN 'equal' ELSE 'not equal' END AS DecimalEqual;`)

const collation: Scene = custom([
  { caption: 'A COLLATION decides how text is compared and sorted: case, accents, language. Names read like Latin1_General_CI_AS: CI = case-INsensitive, CS = case-sensitive, AS = accent-sensitive.', tables: [vt('N\'a\' = N\'A\' ?', ['Collation', 'Result'], [
    { id: '1', cells: ['Latin1_General_CI_AS', 'same ✅'], state: 'hit' },
    { id: '2', cells: ['Latin1_General_CS_AS', 'different ❌'], state: 'warn' }])] },
  { caption: 'Danger: joining or comparing columns with DIFFERENT collations raises "Cannot resolve the collation conflict". Fix with COLLATE on one side (it can hurt index seeks).', tables: [], flow: { nodes: ['server', 'database', 'column', 'expression (COLLATE)'], active: 3 } },
], `SELECT CASE WHEN N'a' = N'A' COLLATE Latin1_General_CS_AS THEN 'same' ELSE 'different' END;`)

const splitScene: Scene = custom([
  { caption: 'STRING_SPLIT (2016+) turns one delimited string into ROWS — handy for passing a list of IDs.', tables: [vt('Input', ['text'], [{ id: 't', cells: ['SQL,Index,Join'] }])], code: [0, 0] },
  { caption: 'One row per item in a column called value. Order is not guaranteed unless you use the ordinal (2022+) or ORDER BY.', tables: [vt('Result', ['value'], ['SQL', 'Index', 'Join'].map((v) => ({ id: v, cells: [v], state: 'new' as const })))], code: [0, 0] },
], `SELECT value FROM STRING_SPLIT('SQL,Index,Join', ',');`)

const bulkFlow: Scene = flowScene(
  ['Source file', 'BULK INSERT / bcp', 'Minimal logging', 'Staging table', 'MERGE / INSERT…SELECT'],
  ['Millions of rows arrive as a CSV file.', 'BULK INSERT or bcp streams them in big batches (not row by row).', 'Under SIMPLE/BULK_LOGGED recovery with a TABLOCK, SQL Server logs only page allocations — much faster.', 'Load into a STAGING table first so bad rows never touch live data.', 'Validate, then move to the real table with a set-based statement.'],
  `BULK INSERT dbo.Staging\nFROM 'C:\\data\\orders.csv'\nWITH (FIRSTROW = 2, FIELDTERMINATOR = ',', ROWTERMINATOR = '\\n', TABLOCK, BATCHSIZE = 100000);`)

const queue = timelineScene(['Worker A', 'Worker B'], [
  { lane: 0, t: 0, text: 'BEGIN TRAN', kind: 'ok' }, { lane: 0, t: 1, text: 'SELECT TOP 1 … WITH (UPDLOCK, READPAST) → job 1', kind: 'lock' },
  { lane: 1, t: 2, text: 'BEGIN TRAN; same SELECT', kind: 'read' }, { lane: 1, t: 3, text: 'READPAST skips locked job 1 → takes job 2', kind: 'ok' },
  { lane: 0, t: 4, text: 'process job 1, COMMIT', kind: 'ok' }, { lane: 1, t: 5, text: 'process job 2, COMMIT', kind: 'ok' },
], ['Worker A starts a transaction.', 'A takes the first pending job with UPDLOCK so nobody else can take it, and READPAST so it never waits.', 'Worker B runs the same query at the same time.', 'READPAST makes B SKIP the locked row and grab the next job. No blocking, no duplicate work.', 'A finishes job 1.', 'B finishes job 2. Many workers can drain one queue table in parallel.'],
`WITH next AS (\n  SELECT TOP (1) * FROM dbo.Jobs WITH (UPDLOCK, READPAST, ROWLOCK)\n  WHERE Status = 'Pending' ORDER BY JobId)\nUPDATE next SET Status = 'Running';`)

/* ---------- operations ---------- */
const backupChain: Scene = flowScene(
  ['FULL backup (Sun)', 'DIFFERENTIAL (Mon–Fri)', 'LOG backups (every 15 min)', 'Disaster!', 'RESTORE chain'],
  ['A FULL backup is the base copy of the whole database.', 'A DIFFERENTIAL holds only what changed since the last full — smaller and faster to take.', 'Transaction LOG backups capture every change since the last log backup, enabling point-in-time recovery. They also let the log file be reused.', 'The server dies at 14:07 on Wednesday.', 'Restore: latest FULL → latest DIFF → every LOG backup in order, stopping at 14:06 (STOPAT). Data loss ≤ the log-backup interval = your RPO.'],
  `RESTORE DATABASE Sales FROM DISK='full.bak' WITH NORECOVERY;\nRESTORE DATABASE Sales FROM DISK='diff.bak' WITH NORECOVERY;\nRESTORE LOG Sales FROM DISK='log1.trn' WITH NORECOVERY;\nRESTORE LOG Sales FROM DISK='log2.trn' WITH STOPAT='2025-01-08 14:06', RECOVERY;`)

const recoveryModels: Scene = custom([
  { caption: 'The RECOVERY MODEL decides what stays in the transaction log.', tables: [vt('Recovery models', ['Model', 'Log behaviour', 'Point-in-time restore', 'Use for'], [
    { id: '1', cells: ['FULL', 'kept until a LOG backup', 'YES', 'production OLTP'], state: 'hit' },
    { id: '2', cells: ['BULK_LOGGED', 'like FULL but bulk ops minimally logged', 'mostly', 'big loads/index rebuilds'], state: 'normal' },
    { id: '3', cells: ['SIMPLE', 'log reused after checkpoint', 'NO (restore to backup time)', 'dev, test, rebuildable data'], state: 'warn' }])] },
  { caption: 'Classic incident: a FULL-recovery database with NO log backups → the log file grows until the disk is full. Fix: schedule log backups (or switch to SIMPLE if loss is acceptable).', tables: [], flow: { nodes: ['FULL model', 'no log backups', 'log never truncates', 'disk full'], active: 3 } },
])

const rpoRto: Scene = custom([
  { caption: 'Two numbers every operations discussion starts with:', tables: [vt('RPO vs RTO', ['Term', 'Question', 'Driven by'], [
    { id: '1', cells: ['RPO (recovery POINT objective)', 'How much DATA can we lose?', 'log-backup frequency, sync replication'], state: 'hit' },
    { id: '2', cells: ['RTO (recovery TIME objective)', 'How long can we be DOWN?', 'automatic failover, restore speed'], state: 'new' }])] },
])

const haOptions: Scene = custom([
  { caption: 'High availability (HA) keeps you running; disaster recovery (DR) gets you back after a site is lost.', tables: [vt('SQL Server HA / DR options', ['Option', 'Failover', 'Data loss', 'Notes'], [
    { id: '1', cells: ['Always On availability group', 'automatic (sync) or manual', 'none (sync) / small (async)', 'readable secondaries, per-database'], state: 'hit' },
    { id: '2', cells: ['Failover cluster instance (FCI)', 'automatic', 'none (shared storage)', 'whole instance, needs shared disk'], state: 'normal' },
    { id: '3', cells: ['Log shipping', 'manual', 'minutes', 'simple, cheap DR'], state: 'normal' },
    { id: '4', cells: ['Replication', 'n/a (data distribution)', 'n/a', 'publish subsets to other servers'], state: 'warn' },
    { id: '5', cells: ['Backup + restore', 'manual', 'since last log backup', 'always have this first'], state: 'new' }])] },
])

const queryStore: Scene = flowScene(
  ['Query runs', 'Query Store records plan + stats', 'Regression: slower plan', 'Compare plans', 'Force the good plan'],
  ['Every execution is captured automatically (enable it per database).', 'Query Store keeps each query\'s plans and runtime statistics (duration, reads) per time interval — it survives restarts.', 'After a statistics update or upgrade the optimizer picks a worse plan: duration jumps.', 'Reports show the old fast plan next to the new slow one.', 'sp_query_store_force_plan pins the good plan while you fix the root cause.'],
  `ALTER DATABASE SQLTraining SET QUERY_STORE = ON;\nEXEC sp_query_store_force_plan @query_id = 42, @plan_id = 7;`)

const waitStats: Scene = custom([
  { caption: 'WAIT STATS answer "what is SQL Server waiting for?" — the fastest way to find the bottleneck type.', tables: [vt('Common waits', ['Wait type', 'Means', 'Look at'], [
    { id: '1', cells: ['PAGEIOLATCH_SH', 'reading data pages from disk', 'missing index, slow storage, memory pressure'], state: 'warn' },
    { id: '2', cells: ['LCK_M_X / LCK_M_S', 'blocked by a lock', 'long transactions, RCSI'], state: 'warn' },
    { id: '3', cells: ['WRITELOG', 'waiting to harden the log', 'log disk, tiny transactions'], state: 'normal' },
    { id: '4', cells: ['CXPACKET / CXCONSUMER', 'parallelism coordination', 'MAXDOP, bad estimates'], state: 'normal' },
    { id: '5', cells: ['SOS_SCHEDULER_YIELD', 'CPU pressure', 'expensive queries'], state: 'normal' },
    { id: '6', cells: ['RESOURCE_SEMAPHORE', 'waiting for a memory grant', 'huge sorts/hashes'], state: 'warn' }])] },
], `SELECT TOP (10) wait_type, wait_time_ms, waiting_tasks_count\nFROM   sys.dm_os_wait_stats\nORDER BY wait_time_ms DESC;`)

const dmvs: Scene = custom([
  { caption: 'Dynamic Management Views (DMVs) are SQL Server\'s built-in dashboards — query them like tables.', tables: [vt('Handy DMVs', ['DMV', 'Tells you'], [
    { id: '1', cells: ['sys.dm_exec_requests', 'what is running now, blocking_session_id'], state: 'hit' },
    { id: '2', cells: ['sys.dm_exec_query_stats', 'top queries by CPU / reads / duration'], state: 'hit' },
    { id: '3', cells: ['sys.dm_db_index_usage_stats', 'which indexes are used or never used'], state: 'hit' },
    { id: '4', cells: ['sys.dm_os_wait_stats', 'cumulative waits since restart'], state: 'hit' },
    { id: '5', cells: ['sys.dm_tran_locks', 'who holds / waits for which locks'], state: 'hit' }])] },
])

/* ---------- exercises ---------- */
const rollupRows = [...deptSum.map((x) => [x.DeptId, d2(x.S)] as (string | number | null)[]), [null, d2(grand)] as (string | number | null)[]]
const statusCount = groupBy(orders, 'Status').map(([k, g]) => [k as string, g.length] as (string | number | null)[]).sort((a, b) => cmpS(a[0], b[0]))
const fvRows = sample.sort((a, b) => num(a.DeptId) - num(b.DeptId) || num(b.Salary) - num(a.Salary) || num(a.EmpId) - num(b.EmpId))
const fvOut = fvRows.map((e) => { const top = fvRows.find((x) => x.DeptId === e.DeptId)!; return [e.Name as string, num(e.DeptId), d2(num(e.Salary)), top.Name as string] as (string | number | null)[] })
const sortedD1 = [...d1emps].sort((a, b) => num(a.Salary) - num(b.Salary) || cmpS(a.Name, b.Name))
const prRows = sortedD1.map((e) => { const g = sortedD1; const rank = 1 + g.filter((r) => num(r.Salary) < num(e.Salary)).length; return [e.Name as string, d2(num(e.Salary)), ((rank - 1) / (g.length - 1)).toFixed(2)] as (string | number | null)[] })

const ex13 = [
  E('13-1', 'Medium', 'Department totals with a grand total (ROLLUP)', 'Show DeptId and TotalSalary (sum of known salaries, 2 decimals) per department PLUS one extra row for the grand total (DeptId NULL). Detail rows first by DeptId, the grand total last.', ['hr.Employees'],
    ['GROUP BY ROLLUP (DeptId) adds the subtotal row.', 'GROUPING(DeptId) = 1 only on the grand-total row.', 'ORDER BY GROUPING(DeptId), DeptId puts it last.'],
    `SELECT DeptId, CAST(SUM(Salary) AS DECIMAL(12,2)) AS TotalSalary\nFROM   hr.Employees\nGROUP BY ROLLUP (DeptId)\nORDER BY GROUPING(DeptId), DeptId;`, rollupScene,
    grid(['DeptId', 'TotalSalary'], rollupRows)),
  E('13-2', 'Medium', 'Orders per status plus overall (GROUPING SETS)', 'In ONE query return OrderCount per Status and one extra row for ALL orders (Status NULL). Order: statuses A→Z, overall row last.', ['shop.Orders'],
    ['GROUP BY GROUPING SETS ((Status), ()) — () is the grand total.', 'COUNT(*) AS OrderCount.', 'ORDER BY GROUPING(Status), Status.'],
    `SELECT Status, COUNT(*) AS OrderCount\nFROM   shop.Orders\nGROUP BY GROUPING SETS ((Status), ())\nORDER BY GROUPING(Status), Status;`, groupingFamily,
    grid(['Status', 'OrderCount'], [...statusCount, [null, orders.length]])),
  E('13-3', 'Medium', 'Show the top earner next to everyone (FIRST_VALUE)', 'For departments 4 and 5, employees with a KNOWN salary: Name, DeptId, Salary and TopEarner = name of the highest-paid person in that department (ties: lower EmpId). Order by DeptId, Salary DESC, Name.', ['hr.Employees'],
    ['FIRST_VALUE(Name) OVER (PARTITION BY DeptId ORDER BY Salary DESC, EmpId)', 'WHERE DeptId IN (4, 5) AND Salary IS NOT NULL.', 'Final ORDER BY DeptId, Salary DESC, Name.'],
    `SELECT Name, DeptId, Salary,\n       FIRST_VALUE(Name) OVER (PARTITION BY DeptId\n                               ORDER BY Salary DESC, EmpId) AS TopEarner\nFROM   hr.Employees\nWHERE  DeptId IN (4, 5) AND Salary IS NOT NULL\nORDER BY DeptId, Salary DESC, Name;`, firstValue,
    grid(['Name', 'DeptId', 'Salary', 'TopEarner'], fvOut)),
  E('13-4', 'Hard', 'Relative standing (PERCENT_RANK)', 'For department 1 show Name, Salary and PctRank = PERCENT_RANK ordered by Salary ascending, as DECIMAL(5,2). Order by Salary, Name.', ['hr.Employees'],
    ['PERCENT_RANK() OVER (ORDER BY Salary) returns 0 for the lowest and 1 for the highest.', 'Ties share the same value.', 'CAST(… AS DECIMAL(5,2)).'],
    `SELECT Name, Salary,\n       CAST(PERCENT_RANK() OVER (ORDER BY Salary) AS DECIMAL(5,2)) AS PctRank\nFROM   hr.Employees\nWHERE  DeptId = 1\nORDER BY Salary, Name;`, pctRank,
    grid(['Name', 'Salary', 'PctRank'], prRows)),
  E('13-5', 'Medium', 'FLOAT vs DECIMAL', 'Return two columns: FloatEqual and DecimalEqual. Each says equal or not equal depending on whether 0.1 + 0.2 = 0.3 when computed as FLOAT and as DECIMAL(5,2).', [],
    ['CAST each literal to the type before adding.', 'FLOAT stores binary approximations.', 'CASE WHEN … THEN \'equal\' ELSE \'not equal\' END.'],
    `SELECT CASE WHEN CAST(0.1 AS FLOAT) + CAST(0.2 AS FLOAT) = CAST(0.3 AS FLOAT)\n            THEN 'equal' ELSE 'not equal' END AS FloatEqual,\n       CASE WHEN CAST(0.1 AS DECIMAL(5,2)) + CAST(0.2 AS DECIMAL(5,2)) = CAST(0.3 AS DECIMAL(5,2))\n            THEN 'equal' ELSE 'not equal' END AS DecimalEqual;`, floatTrap,
    grid(['FloatEqual', 'DecimalEqual'], [['not equal', 'equal']])),
  E('13-6', 'Medium', 'Case-sensitive comparison (COLLATE)', 'Compare N\'a\' and N\'A\' using a case-SENSITIVE collation (Latin1_General_CS_AS) and a case-INSENSITIVE one (Latin1_General_CI_AS). Return CaseSensitive and CaseInsensitive, each showing same or different.', [],
    ['Put COLLATE after one side of the comparison.', 'CS = case-sensitive, CI = case-insensitive.', 'Use CASE WHEN … THEN \'same\' ELSE \'different\' END.'],
    `SELECT CASE WHEN N'a' = N'A' COLLATE Latin1_General_CS_AS THEN 'same' ELSE 'different' END AS CaseSensitive,\n       CASE WHEN N'a' = N'A' COLLATE Latin1_General_CI_AS THEN 'same' ELSE 'different' END AS CaseInsensitive;`, collation,
    grid(['CaseSensitive', 'CaseInsensitive'], [['different', 'same']])),
  E('13-7', 'Easy', 'Split a list into rows', 'Turn the text \'SQL,Index,Join\' into rows with STRING_SPLIT (comma delimiter). Return the column value, ordered A→Z.', [],
    ['STRING_SPLIT(text, separator) is a table-valued function: use it in FROM.', 'The output column is called value.', 'Add ORDER BY value because the split order is not guaranteed.'],
    `SELECT value\nFROM   STRING_SPLIT('SQL,Index,Join', ',')\nORDER BY value;`, splitScene,
    grid(['value'], [['Index'], ['Join'], ['SQL']]), 'Needs SQL Server 2016+ and database compatibility level 130 or higher.'),
  E('13-8', 'Hard', 'Force a hash join and read the plan', 'Count the orders joined to their customers, forcing a HASH join with a join hint. Return Cnt. Then look at the actual execution plan: which operator did you get?', ['shop.Orders', 'shop.Customers'],
    ['INNER HASH JOIN forces the algorithm (a hint — use sparingly).', 'COUNT(*) AS Cnt.', 'Plan check: you should see a Hash Match operator.'],
    `SELECT COUNT(*) AS Cnt\nFROM   shop.Orders AS o\nINNER HASH JOIN shop.Customers AS c ON c.CustId = o.CustId;`, hashJoin,
    grid(['Cnt'], [[orders.length]]), 'Result is the same with any join type — the plan operator is what changes. Try it with LOOP and MERGE too.'),
  E('13-9', 'Medium', 'Change the recovery model', 'Switch database SQLTraining to the SIMPLE recovery model, then return recovery_model_desc from sys.databases for it. (Afterwards you may set it back to FULL.)', [],
    ['ALTER DATABASE name SET RECOVERY SIMPLE;', 'sys.databases has recovery_model_desc.', 'WHERE name = N\'SQLTraining\'.'],
    `ALTER DATABASE SQLTraining SET RECOVERY SIMPLE;\n\nSELECT recovery_model_desc\nFROM   sys.databases\nWHERE  name = N'SQLTraining';\n\n-- optional: ALTER DATABASE SQLTraining SET RECOVERY FULL;`, recoveryModels,
    grid(['recovery_model_desc'], [['SIMPLE']]), 'Changes a database setting. Not available on Azure SQL Database (it manages recovery for you).'),
]

const interview13 = [
  Q('13-1', 'Mid', 'Explain the three physical join algorithms and when each wins.',
    'Nested Loops: for each outer row seek the inner side — best for a small outer input and an indexed inner. Hash Match: build a hash table from the smaller input, probe with the other — best for large unsorted inputs, needs memory. Merge Join: walk two sorted inputs in step — best when both are already sorted (e.g. by indexes).',
    ['Nested Loops cost grows with outer rows × inner seek; millions of outer rows = disaster.', 'Hash Match needs a memory grant; a bad estimate causes a spill to tempdb.', 'Merge Join needs sorted input; the optimizer may add a Sort, which can make it lose.', 'Check estimated vs actual rows to see why a bad algorithm was chosen.'],
    joinCompare, ['Forcing join hints instead of fixing statistics/indexes.', 'Believing hash joins are always slower than loops.'], ['What is a memory grant and a spill?']),
  Q('13-2', 'Mid', 'Why did SQL Server choose Nested Loops for a query returning millions of rows, and what do you do?',
    'Almost always a bad cardinality estimate (stale statistics, parameter sniffing, a table variable, non-SARGable predicate) made it believe only a few rows qualify. Fix the root cause — update statistics, fix the predicate, add a covering index, avoid table variables — and only then consider a hint or OPTION (RECOMPILE).',
    ['Compare estimated vs actual rows on the operator.', 'Check if the cached plan was compiled for a very different parameter (sniffing).', 'Join hints remove the optimizer\'s ability to adapt as data changes.'],
    joinHints, ['Adding OPTION (HASH JOIN) everywhere.'], ['How do adaptive joins (2017+) help?']),
  Q('13-3', 'Mid', 'ROLLUP vs CUBE vs GROUPING SETS?',
    'All compute several GROUP BY levels in one pass. ROLLUP(a,b) = (a,b),(a),() for hierarchies; CUBE(a,b) = every combination; GROUPING SETS lists exactly the sets you want. Use GROUPING()/GROUPING_ID() to distinguish subtotal NULLs from real NULLs.',
    ['Much cheaper than several UNION ALL queries (one scan).', 'GROUPING_ID builds a bitmask for many columns.', 'Report layers (year → month → grand total) are the classic use of ROLLUP.'],
    groupingFamily, ['Treating subtotal NULLs as data.', 'Using UNION ALL of several GROUP BYs.'], ['Write a sales report with a subtotal per region and a grand total.']),
  Q('13-4', 'Junior', 'FLOAT vs DECIMAL vs MONEY — which for currency and why?',
    'Use DECIMAL(p,s), e.g. DECIMAL(19,4). It is exact. FLOAT is approximate binary and gives errors like 0.1 + 0.2 ≠ 0.3. MONEY is fixed 4 decimals but intermediate calculations and division can lose precision.',
    ['Choose precision/scale deliberately; DECIMAL arithmetic changes scale in expressions.', 'Never compare FLOAT with = — use a tolerance.', 'Store currency code in a separate column.'],
    floatTrap, ['Using FLOAT for prices.'], ['What scale does DECIMAL(10,2) * DECIMAL(10,2) return?']),
  Q('13-5', 'Mid', 'What is a collation and what problems does it cause?',
    'A collation defines comparison and sort rules (case, accent, language) and code page. Problems: results differ between CI and CS databases, "Cannot resolve the collation conflict" when comparing columns with different collations (e.g. tempdb vs user database), and slower or non-seekable predicates when you force COLLATE on an indexed column.',
    ['Collation exists at server, database, column and expression level.', 'Temp tables use tempdb\'s collation — a common conflict source (CREATE TABLE #t with COLLATE DATABASE_DEFAULT fixes it).', 'Windows vs SQL collations sort and compare differently.'],
    collation, ['Ignoring collation until a migration breaks.'], ['How do you fix a collation conflict with a temp table?']),
  Q('13-6', 'Mid', 'Describe the backup types and a restore sequence. What are RPO and RTO?',
    'FULL = whole database; DIFFERENTIAL = changes since the last full; LOG = transactions since the last log backup (FULL/BULK_LOGGED models). Restore: FULL, then latest DIFF, then every LOG in order, with NORECOVERY until the last step, optionally STOPAT a time. RPO = how much data you can lose (set by backup frequency); RTO = how long you can be down (set by restore speed and failover).',
    ['A backup is only real once you have tested a restore.', 'Log backups both enable point-in-time recovery and let the log be truncated.', 'COPY_ONLY backups do not break the differential chain.', 'Run DBCC CHECKDB regularly and RESTORE VERIFYONLY is not a substitute for a real restore test.'],
    backupChain, ['Never testing restores.', 'FULL recovery with no log backups.'], ['How do you do a point-in-time restore?']),
  Q('13-7', 'Senior', 'Compare Always On availability groups, failover cluster instances, log shipping and replication.',
    'AG: per-database HA/DR with readable secondaries and automatic failover (sync). FCI: instance-level HA on shared storage. Log shipping: simple asynchronous DR by restoring log backups on a standby. Replication: copies data subsets to other servers — not an HA/DR feature. Backups remain the foundation of all of them.',
    ['Synchronous commit = zero data loss but adds commit latency; asynchronous = possible data loss.', 'AGs do not replicate logins/jobs — script them.', 'Basic AGs (Standard edition) support one database and no readable secondary.'],
    haOptions, ['Treating replication as a failover solution.'], ['What happens to commit latency with synchronous replicas?']),
  Q('13-8', 'Senior', 'A query was fast yesterday and slow today. How does Query Store help?',
    'Query Store keeps each query\'s plans and runtime stats over time. Open Regressed Queries, compare the old fast plan with the new slow one, and force the good plan (sp_query_store_force_plan) as an immediate fix while you find the root cause (statistics, parameter sniffing, a new index, compatibility level change).',
    ['Enabled per database; data survives restarts.', 'Automatic Plan Correction (2017+) can revert regressions automatically.', 'Watch the storage size and capture mode.'],
    queryStore, ['Forcing a plan and never fixing the cause.'], ['What does the compatibility level change?']),
  Q('13-9', 'Senior', 'How do you find the bottleneck on a slow server? (wait stats approach)',
    'Look at wait stats (sys.dm_os_wait_stats) to learn what SQL Server mostly waits for — I/O (PAGEIOLATCH), locks (LCK_M_*), log writes (WRITELOG), CPU (SOS_SCHEDULER_YIELD), memory grants (RESOURCE_SEMAPHORE) — then drill into the right DMV or Query Store view for the responsible queries and fix them.',
    ['Filter out benign waits (sleep, idle) when reading the list.', 'Waits are cumulative since restart: compare two snapshots.', 'sp_whoisactive / sys.dm_exec_requests show waits for running queries right now.'],
    waitStats, ['Adding hardware before reading the waits.'], ['What does a high WRITELOG wait suggest?']),
  Q('13-10', 'Senior', 'How do you implement a safe job-queue table with many concurrent workers?',
    'Each worker takes the next pending row with WITH (UPDLOCK, READPAST, ROWLOCK) inside a transaction (or UPDATE TOP(1) … OUTPUT). UPDLOCK stops others claiming the same row, READPAST makes them skip locked rows instead of waiting, so workers never block or double-process.',
    ['Index the status/ordering columns so each claim is a seek.', 'Keep the transaction short; mark the job Running/Done explicitly.', 'Add retry counts and a dead-letter state for failures.'],
    queue, ['Plain SELECT then UPDATE (two workers claim the same job).', 'Workers blocking each other on the first locked row.'], ['How would you handle a worker that crashes mid-job?']),
  Q('13-11', 'Mid', 'How do you load millions of rows quickly and safely?',
    'Stream with BULK INSERT, bcp or SSIS/BCP APIs into a staging table in large batches, using minimal logging (SIMPLE/BULK_LOGGED recovery, TABLOCK, empty or heap target), then validate and move data with set-based statements. Drop/disable non-essential indexes during the load and rebuild afterwards.',
    ['Row-by-row inserts from an app are the slowest option; use batching or table-valued parameters.', 'Check constraints and triggers can disable minimal logging.', 'Sort the data by the clustered key to avoid extra sorts.'],
    bulkFlow, ['Loading directly into the live table row by row.'], ['What is minimal logging and when does it apply?']),
] as Module['interview']

export const m13: Module = {
  id: 'm13', title: 'Internals & Operations', emoji: '🧪', color: '#22d3ee',
  blurb: 'Join algorithms, ROLLUP/GROUPING SETS, more window functions, data types, collation, backups, HA/DR, Query Store and wait stats.',
  lessons: [
    { id: '13-1', title: 'How joins really run', emoji: '⚙️',
      analogy: { title: 'Three ways to match two stacks of name cards', text: 'Nested Loops: take a card from stack A and flip through stack B each time (fast if B is indexed). Hash: write stack B into a lookup board, then check each A card on the board. Merge: sort both stacks and walk down them together.' },
      sections: [{ heading: 'Nested Loops', text: 'One outer row at a time, looking inside.', scene: nestedLoops }, { heading: 'Hash Match', text: 'Build a hash table, then probe it.', scene: hashJoin }, { heading: 'Merge Join', text: 'Two sorted lists, two pointers.', scene: mergeJoin }, { heading: 'Which one wins?', text: 'Compare, and see why bad estimates hurt.', scene: joinCompare }, { heading: 'When the optimizer chooses wrongly', text: 'Fix the cause before using hints.', scene: joinHints }],
      remember: ['Nested Loops = small outer + indexed inner.', 'Hash = big unsorted inputs, needs memory (can spill).', 'Merge = both inputs sorted.'],
      quiz: [{ q: 'Which join algorithm needs a memory grant?', options: ['Nested Loops', 'Hash Match', 'Merge Join'], answer: 1, why: 'The hash table is built in memory; too little memory spills to tempdb.' }] },
    { id: '13-2', title: 'Subtotals & more window functions', emoji: '🧮',
      analogy: { title: 'A report with subtotal lines', text: 'A normal GROUP BY is a list of totals. ROLLUP, CUBE and GROUPING SETS are the same report with subtotal and grand-total lines printed in the same pass.' },
      sections: [{ heading: 'ROLLUP adds a grand total', text: 'Watch the subtotal row appear.', scene: rollupScene }, { heading: 'ROLLUP, CUBE, GROUPING SETS', text: 'Pick the right sibling.', scene: groupingFamily }, { heading: 'FIRST_VALUE', text: 'Bring the top earner next to everyone.', scene: firstValue }, { heading: 'PERCENT_RANK', text: 'Relative standing from 0 to 1.', scene: pctRank }, { heading: 'More window functions', text: 'A quick reference.', scene: distFns }],
      remember: ['ROLLUP = hierarchy subtotals; CUBE = all combinations; GROUPING SETS = exactly what you list.', 'GROUPING(col) = 1 marks a subtotal NULL.', 'FIRST_VALUE / PERCENT_RANK / NTILE / CUME_DIST complete the window toolbox.'],
      quiz: [{ q: 'A NULL in a ROLLUP result: how do you know it is a subtotal?', options: ['GROUPING(col) = 1', 'It is always a subtotal'], answer: 0, why: 'GROUPING() returns 1 for subtotal rows; real NULL data returns 0.' }] },
    { id: '13-3', title: 'Data types, collation & loading data', emoji: '🔤',
      analogy: { title: 'The right container for the right thing', text: 'Money goes in an exact jar (DECIMAL), not a jar that rounds a little (FLOAT). Text comparison follows a rulebook (collation) that decides if "a" and "A" are the same.' },
      sections: [{ heading: 'FLOAT vs DECIMAL', text: 'Why 0.1 + 0.2 is not 0.3.', scene: floatTrap }, { heading: 'Collation', text: 'Same letters, different rules.', scene: collation }, { heading: 'STRING_SPLIT', text: 'One string to many rows.', scene: splitScene }, { heading: 'Loading millions of rows', text: 'Staging + minimal logging.', scene: bulkFlow }, { heading: 'A safe job queue', text: 'UPDLOCK + READPAST.', scene: queue }],
      remember: ['Money = DECIMAL, never FLOAT.', 'Collation controls case/accent comparison; mismatches cause errors.', 'Bulk load into a staging table, then move set-based.'],
      quiz: [{ q: 'Best type for currency amounts?', options: ['FLOAT', 'DECIMAL(19,4)'], answer: 1, why: 'DECIMAL is exact; FLOAT is approximate.' }] },
    { id: '13-4', title: 'Operations: backup, HA/DR & troubleshooting', emoji: '🛟',
      analogy: { title: 'A fire drill for your data', text: 'Backups are the insurance, HA is the spare engine, wait stats are the dashboard warning light. You practice the restore BEFORE the fire.' },
      sections: [{ heading: 'Backup chain and restore', text: 'FULL → DIFF → LOG.', scene: backupChain }, { heading: 'Recovery models', text: 'What the log keeps.', scene: recoveryModels }, { heading: 'RPO and RTO', text: 'The two numbers that drive everything.', scene: rpoRto }, { heading: 'HA and DR options', text: 'Pick the right tool.', scene: haOptions }, { heading: 'Query Store', text: 'Find and force the good plan.', scene: queryStore }, { heading: 'Wait stats & DMVs', text: 'What is the server waiting for?', scene: waitStats }, { heading: 'Handy DMVs', text: 'Built-in dashboards.', scene: dmvs }],
      remember: ['FULL + DIFF + LOG backups; test the restore.', 'RPO = data you can lose, RTO = downtime you can accept.', 'Wait stats first, then drill into the guilty queries.'],
      quiz: [{ q: 'FULL recovery model but no log backups. What happens?', options: ['The log grows until the disk is full', 'Nothing'], answer: 0, why: 'The log cannot be truncated without log backups.' }] },
  ],
  exercises: ex13,
  interview: interview13,
  cheat: [
    { title: 'Join hints', code: 'FROM A INNER LOOP JOIN B ON ...\nFROM A INNER HASH JOIN B ON ...\nFROM A INNER MERGE JOIN B ON ...\nOPTION (HASH JOIN)   -- last resort' },
    { title: 'ROLLUP / GROUPING SETS', code: 'GROUP BY ROLLUP (a, b)\nGROUP BY CUBE (a, b)\nGROUP BY GROUPING SETS ((a), (b), ())\nSELECT GROUPING(a) ...  -- 1 = subtotal row' },
    { title: 'More window functions', code: 'FIRST_VALUE(x) OVER (PARTITION BY g ORDER BY d)\nNTILE(4) OVER (ORDER BY v)\nPERCENT_RANK() OVER (ORDER BY v)   CUME_DIST() OVER (ORDER BY v)' },
    { title: 'Types & collation', code: 'DECIMAL(19,4)   DATETIME2(3)   NVARCHAR(100)\ncol = x COLLATE Latin1_General_CI_AS\nSELECT value FROM STRING_SPLIT(@list, \',\')' },
    { title: 'Backup & restore', code: 'BACKUP DATABASE db TO DISK=\'db.bak\' WITH CHECKSUM;\nBACKUP LOG db TO DISK=\'db.trn\';\nRESTORE DATABASE db FROM DISK=\'db.bak\' WITH NORECOVERY;\nRESTORE LOG db FROM DISK=\'db.trn\' WITH STOPAT=\'2025-01-08 14:06\', RECOVERY;' },
    { title: 'Troubleshoot', code: 'SELECT TOP 10 * FROM sys.dm_os_wait_stats ORDER BY wait_time_ms DESC;\nSELECT * FROM sys.dm_exec_requests WHERE blocking_session_id <> 0;\nALTER DATABASE db SET QUERY_STORE = ON;' },
  ],
}
