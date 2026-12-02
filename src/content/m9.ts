import type { Module, Scene } from '../types'
import { T, custom, flowScene, vt } from './helpers'
import { timelineScene } from './builders2'
import { E, Q, d2, grid, num } from './kit'

const prods = T('shop.Products')
const maxPrice = Math.max(...prods.map((p) => num(p.Price)))
const L = ['Session A', 'Session B']

/* ---------- scenes ---------- */
const acid: Scene = flowScene(
  ['Atomic', 'Consistent', 'Isolated', 'Durable'],
  ['ATOMIC — all or nothing. Moving 5 units from Laptop to Phone is TWO updates; either both happen or neither.', 'CONSISTENT — rules (constraints, keys) hold before and after; the database never ends in an invalid state.', 'ISOLATED — concurrent transactions do not see each other\'s half-finished work (to the degree the isolation level promises).', 'DURABLE — once COMMIT returns, the change survives a crash (the transaction log is flushed to disk first: write-ahead logging).'],
)

const transfer: Scene = (() => {
  const row = (n: string, s: number, st?: 'warn' | 'new' | 'hit') => ({ id: n, cells: [n, s], state: st })
  return custom([
    { caption: 'Start: Laptop 15, Phone 40 (total 55).', tables: [vt('shop.Products', ['Name', 'Stock'], [row('Laptop', 15), row('Phone', 40)])], code: [0, 4] },
    { caption: 'BEGIN TRAN, then the first UPDATE: Laptop −5. Right now the data is "in flight": total is 50!', tables: [vt('shop.Products', ['Name', 'Stock'], [row('Laptop', 10, 'warn'), row('Phone', 40)])], code: [1, 2] },
    { caption: 'Crash or error BEFORE the second UPDATE? ROLLBACK restores Laptop to 15 — nothing half-done survives.', tables: [vt('shop.Products', ['Name', 'Stock'], [row('Laptop', 15, 'hit'), row('Phone', 40)])], code: [1, 2] },
    { caption: 'Happy path: second UPDATE Phone +5, then COMMIT. Both changes become permanent together. Total still 55.', tables: [vt('shop.Products', ['Name', 'Stock'], [row('Laptop', 10, 'new'), row('Phone', 45, 'new')])], code: [3, 4] },
  ], `BEGIN TRAN;\n  UPDATE shop.Products SET Stock = Stock - 5 WHERE Name = N'Laptop';\n  UPDATE shop.Products SET Stock = Stock + 5 WHERE Name = N'Phone';\nCOMMIT;`)
})()

const lockMatrix: Scene = custom([
  { caption: 'Two basic lock modes. S (shared) is taken to READ, X (exclusive) is taken to WRITE. Can the second request get the lock?', tables: [vt('Lock compatibility', ['Held ↓ / Requested →', 'S (read)', 'X (write)'], [
    { id: '1', cells: ['S (someone is reading)', '✅ yes', '⏳ must wait'], state: 'hit' },
    { id: '2', cells: ['X (someone is writing)', '⏳ must wait', '⏳ must wait'], state: 'warn' }])] },
  { caption: 'Rule of thumb: many readers can share, but a writer needs to be alone. That waiting is called BLOCKING. Locks are held to the end of the transaction (for X), so keep transactions SHORT.', tables: [], flow: { nodes: ['readers + readers ✅', 'reader + writer ⏳', 'writer + writer ⏳'], active: 1 } },
])

const blocking = timelineScene(L, [
  { lane: 0, t: 0, text: 'BEGIN TRAN', kind: 'ok' }, { lane: 0, t: 1, text: 'UPDATE row 1 (X lock)', kind: 'lock' },
  { lane: 1, t: 2, text: 'SELECT row 1', kind: 'read' }, { lane: 1, t: 3, text: 'waiting for the lock…', kind: 'wait' },
  { lane: 0, t: 4, text: 'COMMIT (lock released)', kind: 'ok' }, { lane: 1, t: 5, text: 'gets the result', kind: 'ok' },
], ['A opens a transaction.', 'A updates a row and holds an exclusive (X) lock on it until the transaction ends.', 'B tries to read the same row under READ COMMITTED: it needs an S lock…', '…but the X lock is in the way, so B just WAITS. This is BLOCKING (not an error).', 'A commits and releases the lock.', 'B finally gets the (new) value. The longer A\'s transaction, the longer B waits.'],
`-- Session A\nBEGIN TRAN;\nUPDATE shop.Products SET Price = 1 WHERE ProdId = 1;\n-- (no commit yet)\n\n-- Session B\nSELECT Price FROM shop.Products WHERE ProdId = 1;  -- waits`)

const dirty = timelineScene(L, [
  { lane: 0, t: 0, text: 'BEGIN TRAN', kind: 'ok' }, { lane: 0, t: 1, text: 'UPDATE Price = 1', kind: 'write' },
  { lane: 1, t: 2, text: 'READ UNCOMMITTED: SELECT → 1.00', kind: 'bad' }, { lane: 0, t: 3, text: 'ROLLBACK', kind: 'ok' },
  { lane: 1, t: 4, text: 'acted on a value that never existed!', kind: 'bad' },
], ['A starts a transaction.', 'A changes the price to 1 (not committed).', 'B, using READ UNCOMMITTED (NOLOCK), reads the uncommitted 1.00 — a DIRTY READ.', 'A rolls back: the price is again 1200.', 'B already used a value that officially never existed. Dirty reads = wrong reports.'])

const nonRepeatable = timelineScene(L, [
  { lane: 1, t: 0, text: 'BEGIN TRAN', kind: 'ok' }, { lane: 1, t: 1, text: 'SELECT Price → 1200', kind: 'read' },
  { lane: 0, t: 2, text: 'UPDATE Price = 1300 + COMMIT', kind: 'write' }, { lane: 1, t: 3, text: 'SELECT Price again → 1300', kind: 'bad' },
], ['B starts a transaction.', 'B reads the price: 1200.', 'A updates the same row and commits (allowed under READ COMMITTED: B released its S lock after reading).', 'B reads again in the SAME transaction and gets a DIFFERENT value: a NON-REPEATABLE read. REPEATABLE READ would have kept B\'s lock and blocked A.'])

const phantom = timelineScene(L, [
  { lane: 1, t: 0, text: 'BEGIN TRAN (REPEATABLE READ)', kind: 'ok' }, { lane: 1, t: 1, text: 'COUNT(*) WHERE Price > 500 → 2', kind: 'read' },
  { lane: 0, t: 2, text: 'INSERT new product 900 + COMMIT', kind: 'write' }, { lane: 1, t: 3, text: 'COUNT(*) again → 3', kind: 'bad' },
], ['B counts expensive products under REPEATABLE READ — rows it read are locked.', 'B sees 2.', 'A INSERTS a new matching row. There was no existing row to lock, so nothing blocks A.', 'B counts again: a new "phantom" row appeared. Only SERIALIZABLE (key-range locks) or SNAPSHOT prevents phantoms.'])

const isoTable: Scene = custom([
  { caption: 'Isolation levels trade correctness for concurrency. ✅ = anomaly prevented, ❌ = can happen.', tables: [vt('Isolation levels', ['Level', 'Dirty read', 'Non-repeatable', 'Phantom', 'How'], [
    { id: '1', cells: ['READ UNCOMMITTED', '❌', '❌', '❌', 'no read locks (NOLOCK)'], state: 'warn' },
    { id: '2', cells: ['READ COMMITTED (default)', '✅', '❌', '❌', 'short S locks'], state: 'normal' },
    { id: '3', cells: ['READ COMMITTED SNAPSHOT (RCSI)', '✅', '❌', '❌', 'row versions, readers never block'], state: 'hit' },
    { id: '4', cells: ['REPEATABLE READ', '✅', '✅', '❌', 'S locks held to the end'], state: 'normal' },
    { id: '5', cells: ['SNAPSHOT', '✅', '✅', '✅', 'row versions, tran-wide snapshot'], state: 'hit' },
    { id: '6', cells: ['SERIALIZABLE', '✅', '✅', '✅', 'key-range locks'], state: 'new' }])] },
])

const rcsi = timelineScene(L, [
  { lane: 0, t: 0, text: 'BEGIN TRAN', kind: 'ok' }, { lane: 0, t: 1, text: 'UPDATE row (X lock)', kind: 'lock' },
  { lane: 1, t: 2, text: 'SELECT row (RCSI)', kind: 'read' }, { lane: 1, t: 3, text: 'reads last COMMITTED version ✔ no wait', kind: 'ok' },
  { lane: 0, t: 4, text: 'COMMIT', kind: 'ok' },
], ['A starts a transaction.', 'A updates a row, taking an X lock — the OLD committed version is copied to the version store (tempdb).', 'B reads the same row with READ_COMMITTED_SNAPSHOT ON.', 'Instead of waiting, B reads the previous committed version from the version store. Readers do not block writers, writers do not block readers.', 'A commits. B\'s next read sees the new value.'])

const deadlock = timelineScene(L, [
  { lane: 0, t: 0, text: 'BEGIN TRAN', kind: 'ok' }, { lane: 1, t: 0, text: 'BEGIN TRAN', kind: 'ok' },
  { lane: 0, t: 1, text: 'UPDATE Product 1 (X lock)', kind: 'lock' }, { lane: 1, t: 2, text: 'UPDATE Product 2 (X lock)', kind: 'lock' },
  { lane: 0, t: 3, text: 'UPDATE Product 2 → wait for B', kind: 'wait' }, { lane: 1, t: 4, text: 'UPDATE Product 1 → wait for A', kind: 'wait' },
  { lane: 1, t: 5, text: 'Error 1205: chosen as DEADLOCK VICTIM, rolled back', kind: 'bad' }, { lane: 0, t: 6, text: 'continues & COMMITs', kind: 'ok' },
], ['Both sessions start a transaction.', 'A locks Product 1.', 'B locks Product 2.', 'A now needs Product 2 (held by B) and waits.', 'B now needs Product 1 (held by A) and waits. Each waits for the other forever — a DEADLOCK cycle.', 'SQL Server\'s deadlock monitor (checks every ~5s) picks the cheaper-to-rollback session as victim and raises error 1205.', 'The survivor proceeds. Application code must catch 1205 and RETRY.'],
`-- A: UPDATE ProdId 1 ... then ProdId 2\n-- B: UPDATE ProdId 2 ... then ProdId 1\n-- Fix: always touch tables/rows in the SAME order`)

const retry: Scene = flowScene(
  ['TRY', 'error 1205?', 'WAIT 100ms', 'RETRY (max 3)', 'give up / log'],
  ['Run the transaction inside TRY…CATCH.', 'If ERROR_NUMBER() = 1205 (deadlock victim) or 1222 (lock timeout)…', 'back off briefly (a little randomness helps).', 'run the whole transaction again, up to a few times.', 'Still failing? Surface the error — do not loop forever.'],
  `DECLARE @try INT = 1;\nWHILE @try <= 3\nBEGIN\n  BEGIN TRY\n    BEGIN TRAN;\n      -- work\n    COMMIT;  BREAK;\n  END TRY\n  BEGIN CATCH\n    IF @@TRANCOUNT > 0 ROLLBACK;\n    IF ERROR_NUMBER() <> 1205 OR @try = 3 THROW;\n    SET @try += 1;  WAITFOR DELAY '00:00:00.100';\n  END CATCH\nEND`)

const nolock: Scene = custom([
  { caption: 'WITH (NOLOCK) = READ UNCOMMITTED for that table. It is NOT "free speed":', tables: [vt('Risks of NOLOCK', ['Problem', 'Effect'], [
    { id: '1', cells: ['Dirty reads', 'see data that is later rolled back'], state: 'warn' },
    { id: '2', cells: ['Missing rows', 'page splits during a scan skip rows'], state: 'warn' },
    { id: '3', cells: ['Duplicate rows', 'same row read twice during a split'], state: 'warn' },
    { id: '4', cells: ['Better fix', 'READ_COMMITTED_SNAPSHOT or SNAPSHOT isolation'], state: 'hit' }])] },
])

const escalation: Scene = flowScene(
  ['Row locks', '~5,000 locks', 'Escalate', 'TABLE lock', 'Everyone waits'],
  ['A big UPDATE starts taking one lock per row.', 'Around 5,000 locks on one object (or memory pressure)…', 'SQL Server escalates to save memory…', '…replacing thousands of row locks with ONE table lock.', 'Other sessions needing that table are blocked. Fix: batch large changes, tune indexes, or ALTER TABLE … SET (LOCK_ESCALATION = DISABLE).'],
)

/* ---------- exercises ---------- */
const ex9 = [
  E('9-1', 'Easy', 'Atomic stock transfer', 'In ONE transaction move 5 units of stock from Laptop to Phone (Laptop −5, Phone +5) and commit. Then SELECT Name, Stock for those two products ordered by Name.', ['shop.Products'],
    ['BEGIN TRAN; … COMMIT;', 'Two UPDATE statements, each with WHERE Name = …', 'Finish with the SELECT.'],
    `BEGIN TRAN;\n  UPDATE shop.Products SET Stock = Stock - 5 WHERE Name = N'Laptop';\n  UPDATE shop.Products SET Stock = Stock + 5 WHERE Name = N'Phone';\nCOMMIT;\n\nSELECT Name, Stock\nFROM   shop.Products\nWHERE  Name IN (N'Laptop', N'Phone')\nORDER BY Name;`, transfer,
    grid(['Name', 'Stock'], [['Laptop', 10], ['Phone', 45]]), 'Data-changing. Re-run the setup script to reset.'),
  E('9-2', 'Easy', 'Rollback proves atomicity', 'Inside a transaction double every product price, capture MAX(Price) into a variable, ROLLBACK, then return InsideTran (the captured value) and AfterRollback (MAX(Price) now) in one row.', ['shop.Products'],
    ['DECLARE @inside DECIMAL(10,2);', 'SELECT @inside = MAX(Price) while the transaction is open.', 'After ROLLBACK, query MAX(Price) again.'],
    `DECLARE @inside DECIMAL(10,2);\n\nBEGIN TRAN;\n  UPDATE shop.Products SET Price = Price * 2;\n  SELECT @inside = MAX(Price) FROM shop.Products;\nROLLBACK;\n\nSELECT @inside AS InsideTran,\n       (SELECT MAX(Price) FROM shop.Products) AS AfterRollback;`, transfer,
    grid(['InsideTran', 'AfterRollback'], [[d2(maxPrice * 2), d2(maxPrice)]])),
  E('9-3', 'Medium', 'TRY…CATCH with a transaction', 'Try to set the price of ProdId 1 to -1 (violates the CHECK constraint) inside a transaction. In the CATCH block roll back and return ERROR_NUMBER() as ErrorNumber.', ['shop.Products'],
    ['BEGIN TRY BEGIN TRAN … COMMIT END TRY', 'BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SELECT ERROR_NUMBER() … END CATCH', 'Constraint violations raise error 547.'],
    `BEGIN TRY\n  BEGIN TRAN;\n    UPDATE shop.Products SET Price = -1 WHERE ProdId = 1;\n  COMMIT;\nEND TRY\nBEGIN CATCH\n  IF @@TRANCOUNT > 0 ROLLBACK;\n  SELECT ERROR_NUMBER() AS ErrorNumber;\nEND CATCH;`, retry,
    grid(['ErrorNumber'], [[547]])),
  E('9-4', 'Medium', 'Nested transactions are an illusion', 'Run BEGIN TRAN twice, store @@TRANCOUNT as AfterTwoBegins, COMMIT once and store @@TRANCOUNT as AfterInnerCommit, then ROLLBACK and return the three values: AfterTwoBegins, AfterInnerCommit, AfterRollback (@@TRANCOUNT at the end).', [],
    ['Each BEGIN TRAN increments @@TRANCOUNT; each COMMIT decrements it.', 'Real commit happens only when it reaches 0.', 'ROLLBACK always undoes EVERYTHING and sets @@TRANCOUNT to 0.'],
    `DECLARE @a INT, @b INT;\nBEGIN TRAN;\nBEGIN TRAN;\n  SET @a = @@TRANCOUNT;\nCOMMIT;               -- only decrements\n  SET @b = @@TRANCOUNT;\nROLLBACK;             -- undoes all\n\nSELECT @a AS AfterTwoBegins, @b AS AfterInnerCommit, @@TRANCOUNT AS AfterRollback;`, acid,
    grid(['AfterTwoBegins', 'AfterInnerCommit', 'AfterRollback'], [[2, 1, 0]])),
  E('9-5', 'Medium', 'Which isolation level am I in?', 'Set the isolation level to SERIALIZABLE and return transaction_isolation_level for your own session from sys.dm_exec_sessions (WHERE session_id = @@SPID).', [],
    ['SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;', 'sys.dm_exec_sessions has transaction_isolation_level.', 'Codes: 1 = READ UNCOMMITTED, 2 = READ COMMITTED, 3 = REPEATABLE READ, 4 = SERIALIZABLE, 5 = SNAPSHOT.'],
    `SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;\n\nSELECT transaction_isolation_level\nFROM   sys.dm_exec_sessions\nWHERE  session_id = @@SPID;\n\nSET TRANSACTION ISOLATION LEVEL READ COMMITTED;  -- put it back`, isoTable,
    grid(['transaction_isolation_level'], [[4]])),
  E('9-6', 'Hard', 'LAB: cause and see a dirty read', 'Use TWO query windows. Window A: BEGIN TRAN; UPDATE shop.Products SET Price = 1 WHERE ProdId = 1; (do NOT commit). Window B: SET TRANSACTION ISOLATION LEVEL READ UNCOMMITTED; SELECT Price for ProdId 1. What does B return? Finally ROLLBACK in A.', ['shop.Products'],
    ['Window B with default READ COMMITTED would be BLOCKED instead.', 'READ UNCOMMITTED ignores the X lock.', 'Always ROLLBACK in Window A afterwards!'],
    `-- Window A\nBEGIN TRAN;\nUPDATE shop.Products SET Price = 1 WHERE ProdId = 1;\n\n-- Window B\nSET TRANSACTION ISOLATION LEVEL READ UNCOMMITTED;\nSELECT Price FROM shop.Products WHERE ProdId = 1;   -- 1.00  (dirty!)\n\n-- Window A\nROLLBACK;\n\n-- Window B again → 1200.00`, dirty,
    grid(['Price'], [[d2(1)]]), 'Two-window lab: results come from watching two sessions interact.'),
  E('9-7', 'Hard', 'LAB: create a deadlock', 'In two windows, run these in order: A: BEGIN TRAN; update ProdId 1. B: BEGIN TRAN; update ProdId 2. A: update ProdId 2 (waits). B: update ProdId 1. One window fails — which error number does the victim get?', ['shop.Products'],
    ['Each session holds one row and needs the other\'s row.', 'SQL Server resolves the cycle within seconds.', 'The victim gets "Transaction was deadlocked… rerun the transaction".'],
    `-- A: BEGIN TRAN; UPDATE shop.Products SET Stock = Stock WHERE ProdId = 1;\n-- B: BEGIN TRAN; UPDATE shop.Products SET Stock = Stock WHERE ProdId = 2;\n-- A: UPDATE shop.Products SET Stock = Stock WHERE ProdId = 2;   -- waits\n-- B: UPDATE shop.Products SET Stock = Stock WHERE ProdId = 1;   -- deadlock!\n-- victim: Msg 1205\n-- Finish: ROLLBACK in both windows.`, deadlock,
    grid(['ErrorNumber'], [[1205]]), 'Two-window lab. Remember to ROLLBACK in both windows.'),
]

const interview9 = [
  Q('9-1', 'Junior', 'Explain ACID with an example.',
    'Atomicity: all statements succeed or none do. Consistency: constraints hold before and after. Isolation: concurrent transactions do not interfere beyond what the isolation level allows. Durability: committed data survives a crash. Example: a bank transfer debits and credits as one unit.',
    ['SQL Server achieves atomicity/durability with write-ahead logging: log records are hardened before COMMIT returns.', 'Isolation is implemented by locking or row versioning.', 'Consistency also depends on you defining constraints.'],
    acid, ['Describing ACID without a concrete example.'], ['How does write-ahead logging work?']),
  Q('9-2', 'Mid', 'Describe the isolation levels and the anomalies each prevents.',
    'READ UNCOMMITTED allows dirty reads. READ COMMITTED (default) prevents dirty reads. REPEATABLE READ also prevents non-repeatable reads. SERIALIZABLE (and SNAPSHOT) also prevent phantoms. RCSI and SNAPSHOT use row versioning so readers do not block writers.',
    ['Dirty read: reading uncommitted data. Non-repeatable: re-reading a row gives a different value. Phantom: re-running a range query returns new rows.', 'Higher isolation under locking = more blocking and deadlocks.', 'SNAPSHOT can raise update conflicts (error 3960) that need retry.'],
    isoTable, ['Confusing non-repeatable reads with phantoms.'], ['Why is READ COMMITTED not enough for "check then insert" logic?']),
  Q('9-3', 'Senior', 'RCSI vs SNAPSHOT isolation — what is the difference and the cost?',
    'Both use row versions stored in tempdb. READ_COMMITTED_SNAPSHOT (RCSI) makes each STATEMENT see data as of its start and changes the default READ COMMITTED behaviour database-wide with no code change. SNAPSHOT isolation gives a consistent view for the whole TRANSACTION and must be requested explicitly. Costs: tempdb version store, 14 bytes per row versioned, and update conflicts under SNAPSHOT.',
    ['Enabling RCSI removes most reader/writer blocking — often the single best fix for blocking in OLTP.', 'Code relying on blocking reads for correctness may change behaviour.', 'Long-running transactions bloat the version store.'],
    rcsi, ['Turning on RCSI without checking tempdb capacity.'], ['What is the version store?']),
  Q('9-4', 'Mid', 'What is a deadlock, how does SQL Server resolve it and how do you prevent it?',
    'A deadlock is a cycle of sessions each holding a lock another needs. The deadlock monitor picks a victim (cheapest to roll back), rolls it back and raises error 1205. Prevent by accessing objects in a consistent order, keeping transactions short, using appropriate indexes and RCSI; code should retry on 1205.',
    ['Capture details via the system_health Extended Events session (xml_deadlock_report).', 'Update-lock (UPDLOCK) hints avoid the classic read-then-write conversion deadlock.', 'Missing indexes cause scans that lock more rows and create deadlocks.'],
    deadlock, ['Not retrying after 1205.', 'Using SET DEADLOCK_PRIORITY as the only fix.'], ['How do you read a deadlock graph?']),
  Q('9-5', 'Mid', 'Blocking vs deadlock — what is the difference and how do you find a blocker?',
    'Blocking is one session waiting for another to release a lock; it ends when the blocker commits. A deadlock is a circular wait that never resolves by itself. Find blockers with sys.dm_exec_requests (blocking_session_id), sys.dm_tran_locks or sp_whoisactive and look at the head blocker\'s SQL and open transaction.',
    ['Typical causes: long transactions, missing indexes (scans lock more), user interaction inside a transaction.', 'KILL <spid> is a last resort — it rolls back the work.', 'Set LOCK_TIMEOUT in client code so waits are bounded.'],
    blocking, ['Confusing the two terms.'], ['How do you stop an application from leaving transactions open?']),
  Q('9-6', 'Mid', 'Is WITH (NOLOCK) acceptable?',
    'It is READ UNCOMMITTED and can return dirty, missing or duplicated rows; it is only acceptable for rough, non-critical estimates. Prefer READ_COMMITTED_SNAPSHOT or proper indexes to avoid blocking.',
    ['NOLOCK still takes Sch-S schema stability locks and can still be blocked by schema changes.', 'Row-count estimates and monitoring queries are the usual safe use cases.', 'Never use it for financial or decision-critical reports.'],
    nolock, ['Sprinkling NOLOCK everywhere to "fix" slowness.'], ['What would you use instead?']),
  Q('9-7', 'Senior', 'What is lock escalation and how do you deal with it?',
    'When a statement takes about 5,000 row/page locks on one object, SQL Server may escalate to a single table (or partition) lock to save memory, which can block everyone else. Mitigate by batching big modifications, indexing so fewer rows are touched, using partitions, or changing LOCK_ESCALATION on the table.',
    ['Escalation never goes row → page; it goes straight to table (or partition if configured).', 'Memory pressure can also trigger it.', 'Disabling escalation increases lock memory usage — measure first.'],
    escalation, ['One giant UPDATE/DELETE in business hours.'], ['What does LOCK_ESCALATION = AUTO do on partitioned tables?']),
] as Module['interview']

export const m9: Module = {
  id: 'm9', title: 'Transactions & Locking', emoji: '🔒', color: '#14b8a6',
  blurb: 'ACID, locks and blocking, isolation levels, row versioning, deadlocks and retry.',
  lessons: [
    { id: '9-1', title: 'ACID & transactions', emoji: '🏦',
      analogy: { title: 'A bank transfer', text: 'Moving money = take from one account AND add to another. If the power dies between the two, the bank must undo the first step. A transaction wraps both steps so they succeed together or not at all.' },
      sections: [{ heading: 'The four ACID promises', text: 'Step through each letter.', scene: acid }, { heading: 'BEGIN TRAN … COMMIT / ROLLBACK', text: 'See the data move or snap back.', scene: transfer }],
      remember: ['Transaction = all-or-nothing.', 'COMMIT makes changes permanent, ROLLBACK undoes them.', 'Keep transactions SHORT.'],
      quiz: [{ q: 'The "A" in ACID means…', options: ['All or nothing', 'Always fast', 'Automatic index'], answer: 0, why: 'Atomicity: every statement succeeds or none does.' }] },
    { id: '9-2', title: 'Locks & blocking', emoji: '🚧',
      analogy: { title: 'A toilet door lock 😄', text: 'Readers can peek together (shared), but someone writing locks the door (exclusive). Everyone else waits outside until it is free — that waiting is BLOCKING.' },
      sections: [{ heading: 'Who can share?', text: 'Compatibility of S and X locks.', scene: lockMatrix }, { heading: 'Watch B get blocked by A', text: 'Two sessions on a timeline.', scene: blocking }],
      remember: ['S lock to read, X lock to write.', 'Writer blocks reader (under READ COMMITTED).', 'Locks last until the transaction ends — short transactions = less blocking.'],
      quiz: [{ q: 'Two sessions both only READ a row. Do they block each other?', options: ['Yes', 'No'], answer: 1, why: 'Shared locks are compatible with each other.' }] },
    { id: '9-3', title: 'Isolation levels & anomalies', emoji: '🔬',
      analogy: { title: 'How much privacy do two people editing a shared document get?', text: 'Low isolation: you see their half-typed sentences (dirty read). High isolation: you see a frozen copy until you finish.' },
      sections: [{ heading: 'Dirty read', text: 'Reading data that gets rolled back.', scene: dirty }, { heading: 'Non-repeatable read', text: 'Same row, different value.', scene: nonRepeatable }, { heading: 'Phantom read', text: 'New rows appear in a re-run range query.', scene: phantom }, { heading: 'The isolation level table', text: 'Which level stops which problem.', scene: isoTable }, { heading: 'Row versioning (RCSI)', text: 'Readers do not wait.', scene: rcsi }],
      remember: ['Dirty < non-repeatable < phantom in strictness.', 'READ COMMITTED is the default.', 'RCSI/SNAPSHOT: readers do not block writers.'],
      quiz: [{ q: 'Which level uses row versions so readers never wait?', options: ['SERIALIZABLE', 'READ COMMITTED SNAPSHOT'], answer: 1, why: 'RCSI reads the last committed version instead of waiting for locks.' }] },
    { id: '9-4', title: 'Deadlocks & retry', emoji: '💥',
      analogy: { title: 'Two cars in a one-lane bridge', text: 'Each car waits for the other to back up. Nobody moves. A traffic officer (the deadlock monitor) makes one car reverse. You should retry that car.' },
      sections: [{ heading: 'The classic deadlock', text: 'Opposite order = trouble.', scene: deadlock }, { heading: 'Retry pattern', text: 'Catch 1205 and try again.', scene: retry }, { heading: 'Lock escalation & NOLOCK', text: 'Two more things interviewers ask.', scene: escalation }],
      remember: ['Deadlock = circular wait; victim gets error 1205.', 'Same access order + short transactions prevent most.', 'Always code a retry for 1205.'],
      quiz: [{ q: 'Error number of a deadlock victim?', options: ['547', '1205', '8134'], answer: 1, why: '1205 = chosen as deadlock victim.' }] },
  ],
  exercises: ex9,
  interview: interview9,
  cheat: [
    { title: 'Transaction template', code: 'SET XACT_ABORT ON;\nBEGIN TRY\n  BEGIN TRAN;\n    -- work\n  COMMIT;\nEND TRY\nBEGIN CATCH\n  IF @@TRANCOUNT > 0 ROLLBACK;\n  THROW;\nEND CATCH;' },
    { title: 'Isolation levels', code: 'SET TRANSACTION ISOLATION LEVEL READ COMMITTED | REPEATABLE READ | SERIALIZABLE | SNAPSHOT;\nALTER DATABASE db SET READ_COMMITTED_SNAPSHOT ON;' },
    { title: 'Find blocking', code: 'SELECT session_id, blocking_session_id, wait_type, wait_time\nFROM sys.dm_exec_requests WHERE blocking_session_id <> 0;' },
    { title: 'Anomalies', code: 'Dirty read        : read uncommitted data\nNon-repeatable    : same row, new value\nPhantom           : new rows in a range' },
    { title: 'Deadlock retry', code: 'IF ERROR_NUMBER() = 1205 AND @try < 3 -- wait & retry\n  SET @try += 1;' },
  ],
}
