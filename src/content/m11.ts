import type { Module, Scene } from '../types'
import { T, custom, flowScene, vrows, vt } from './helpers'
import { E, Q, cmpS, d2, grid, groupBy, num } from './kit'

const custs = T('shop.Customers')
const prods = T('shop.Products')
const cats = T('shop.Categories')
const orders = T('shop.Orders')
const lines = T('shop.OrderLines')

/* ---------- scenes ---------- */
const norm1: Scene = custom([
  { caption: 'NOT in 1NF: the Phones cell holds a LIST. You cannot search, index or constrain individual phone numbers.', tables: [vt('Customers (messy)', ['CustId', 'Name', 'Phones'], [{ id: '1', cells: [1, 'Alpha Traders', '555-1, 555-2'], state: 'warn' }, { id: '2', cells: [2, 'Bright Mart', '555-3'] }])] },
  { caption: '1NF: every cell holds ONE atomic value. Move the list into rows of a child table.', tables: [vt('Customers', ['CustId', 'Name'], [{ id: '1', cells: [1, 'Alpha Traders'], state: 'new' }, { id: '2', cells: [2, 'Bright Mart'], state: 'new' }]), vt('CustomerPhones', ['CustId', 'Phone'], [{ id: 'a', cells: [1, '555-1'], state: 'new' }, { id: 'b', cells: [1, '555-2'], state: 'new' }, { id: 'c', cells: [2, '555-3'], state: 'new' }])], links: [] },
])

const sampleC = custs.slice(0, 8)
const cities = [...new Map(sampleC.map((c) => [c.City, c.Country])).entries()]
const norm3: Scene = custom([
  { caption: 'Look at Country: it depends on City, not on the customer. "Mumbai" is always India. That is a TRANSITIVE dependency (CustId → City → Country).', tables: [vt('Customers (not 3NF)', ['CustId', 'Name', 'City', 'Country'], vrows(sampleC, ['CustId', 'Name', 'City', 'Country'], 'CustId').map((r, i) => ({ ...r, group: cities.findIndex(([c]) => c === sampleC[i].City) })))] },
  { caption: 'Problem (update anomaly): if a country were renamed, you would fix it in many rows and could miss one.', tables: [vt('Customers (not 3NF)', ['CustId', 'Name', 'City', 'Country'], vrows(sampleC, ['CustId', 'Name', 'City', 'Country'], 'CustId').map((r, i) => ({ ...r, state: sampleC[i].Country === 'India' ? ('warn' as const) : ('dim' as const) })))] },
  { caption: '3NF: store each fact ONCE. Cities hold City→Country; Customers keep only the city.', tables: [vt('Customers', ['CustId', 'Name', 'City'], vrows(sampleC, ['CustId', 'Name', 'City'], 'CustId').map((r) => ({ ...r, state: 'new' as const }))), vt('Cities', ['City', 'Country'], cities.map(([c, k], i) => ({ id: String(c), group: i, state: 'new' as const, cells: [c as string, k as string] })))] },
])

const rel: Scene = (() => {
  const o = orders.slice(0, 3)
  const ls = lines.filter((l) => o.some((x) => x.OrderId === l.OrderId))
  const ps = [...new Set(ls.map((l) => num(l.ProdId)))].map((id) => prods.find((p) => num(p.ProdId) === id)!)
  return custom([
    { caption: 'One-to-many (1:N) is the common case: a department has many employees; the FK lives on the MANY side.', tables: [vt('Relationship types', ['Type', 'Example', 'Where does the FK go?'], [{ id: '1', cells: ['1 : N', 'Department → Employees', 'Employees.DeptId'], state: 'hit' }, { id: '2', cells: ['1 : 1', 'Employee → Badge', 'either side + UNIQUE'], state: 'normal' }, { id: '3', cells: ['M : N', 'Orders ↔ Products', 'a JUNCTION table (OrderLines)'], state: 'new' }])] },
    { caption: 'Many-to-many: an order has many products and a product is in many orders. The line items connect them.', tables: [vt('shop.Orders', ['OrderId', 'Status'], vrows(o, ['OrderId', 'Status'], 'OrderId', 'O')), vt('shop.Products', ['ProdId', 'Name'], vrows(ps, ['ProdId', 'Name'], 'ProdId', 'P'))], links: ls.map((l) => ['O' + l.OrderId, 'P' + l.ProdId] as [string, string]) },
    { caption: 'In SQL the junction table OrderLines holds BOTH foreign keys (and its own facts like Qty, Price). Its primary key is the pair (OrderId, LineNo).', tables: [vt('shop.OrderLines (junction)', ['OrderId', 'LineNo', 'ProdId', 'Qty'], vrows(ls, ['OrderId', 'LineNo', 'ProdId', 'Qty'], 'LineNo').map((r, i) => ({ ...r, id: 'j' + i, state: 'new' as const })))] },
  ])
})()

const star: Scene = custom([
  { caption: 'Analytics schema = STAR: a central FACT table (events, numbers) surrounded by DIMENSION tables (who/what/when).', tables: [], flow: { nodes: ['DimDate', 'DimCustomer', 'FactSales', 'DimProduct', 'DimStore'], active: 2 } },
  { caption: 'Fact rows are narrow and numeric (Qty, Amount) with foreign keys; dimensions are wide and descriptive (Name, Category, City). Queries join the fact to a few dimensions and aggregate.', tables: [vt('FactSales', ['DateKey', 'CustKey', 'ProdKey', 'Qty', 'Amount'], [{ id: '1', cells: [20240115, 1, 3, 2, 300], state: 'hit' }, { id: '2', cells: [20240115, 2, 1, 1, 1200], state: 'hit' }]), vt('DimProduct', ['ProdKey', 'Name', 'Category'], [{ id: 'p1', cells: [1, 'Laptop', 'Electronics'], state: 'new' }, { id: 'p3', cells: [3, 'Headphones', 'Electronics'], state: 'new' }])], links: [['1', 'p3'], ['2', 'p1']] },
], `SELECT d.Category, SUM(f.Amount) AS Revenue\nFROM   FactSales f JOIN DimProduct d ON d.ProdKey = f.ProdKey\nGROUP BY d.Category;`)

const oltpOlap: Scene = custom([
  { caption: 'Two worlds, two designs.', tables: [vt('OLTP vs OLAP', ['', 'OLTP (operational)', 'OLAP (analytics)'], [
    { id: '1', cells: ['Goal', 'run the business', 'analyze the business'] },
    { id: '2', cells: ['Queries', 'many tiny reads/writes', 'few huge scans/aggregates'], state: 'hit' },
    { id: '3', cells: ['Schema', 'normalized (3NF)', 'star/snowflake, denormalized'], state: 'new' },
    { id: '4', cells: ['Indexes', 'b-tree rowstore', 'columnstore'], state: 'hit' },
    { id: '5', cells: ['Freshness', 'real time', 'loaded in batches (ETL)'] }])] },
])

const keys: Scene = custom([
  { caption: 'Choosing a primary key:', tables: [vt('Key choices', ['Key', 'Size', 'Fragmentation', 'Notes'], [
    { id: '1', cells: ['INT IDENTITY', '4 bytes', 'none (ever-increasing)', 'default choice'], state: 'hit' },
    { id: '2', cells: ['BIGINT IDENTITY', '8 bytes', 'none', 'for > 2 billion rows'], state: 'hit' },
    { id: '3', cells: ['GUID (NEWID)', '16 bytes', 'HEAVY page splits', 'unique everywhere, not sequential'], state: 'warn' },
    { id: '4', cells: ['GUID (NEWSEQUENTIALID)', '16 bytes', 'low', 'sequential GUID'], state: 'normal' },
    { id: '5', cells: ['Natural (email, SSN)', 'varies', 'random', 'can change, wide, privacy risk'], state: 'warn' }])] },
])

const partition: Scene = flowScene(
  ['Orders table', 'Partition function (by month)', 'Jan | Feb | Mar | …', 'Query WHERE Mar → partition elimination', 'SWITCH OUT old month'],
  ['One huge table of 500M rows.', 'A partition function maps each row to a partition by OrderDate.', 'Physically separate ranges (still one logical table).', 'A filter on the partition column lets SQL Server read ONLY the relevant partition (elimination).', 'Maintenance wins: archive or delete a month instantly with SWITCH / TRUNCATE partition — no big DELETE.'],
  `CREATE PARTITION FUNCTION pfMonth (DATE)\n  AS RANGE RIGHT FOR VALUES ('2024-02-01', '2024-03-01');\n-- ... partition scheme + table ON scheme(OrderDate)`)

const security: Scene = flowScene(
  ['LOGIN', 'USER', 'ROLE', 'PERMISSION', 'Row-level security / masking'],
  ['A LOGIN authenticates to the server (or use Windows/Entra identity).', 'It maps to a USER inside a database.', 'Put users into ROLES (db_datareader, custom roles).', 'GRANT/DENY the least permission needed — on schemas, not tables one by one.', 'Row-Level Security filters rows per user; Dynamic Data Masking hides values; Always Encrypted/TDE protect data at rest.'],
  `CREATE ROLE report_reader;\nGRANT SELECT ON SCHEMA::shop TO report_reader;\nALTER ROLE report_reader ADD MEMBER [report_user];`)

const temporal: Scene = custom([
  { caption: 'A system-versioned TEMPORAL table keeps the full history automatically. Update a price…', tables: [vt('shop.Products (current)', ['ProdId', 'Price', 'ValidFrom', 'ValidTo'], [{ id: 'c', cells: [1, '1100.00', '2024-06-01', '9999-12-31'], state: 'new' }])] },
  { caption: '…and the OLD row moves to the history table with its validity period. You can query "as of" any moment.', tables: [vt('Products_History', ['ProdId', 'Price', 'ValidFrom', 'ValidTo'], [{ id: 'h', cells: [1, '1200.00', '2024-01-01', '2024-06-01'], state: 'warn' }])] },
], `SELECT * FROM shop.Products FOR SYSTEM_TIME AS OF '2024-03-01' WHERE ProdId = 1;   -- 1200.00`)

const designFlow: Scene = flowScene(
  ['Entities', 'Relationships', 'Normalize (3NF)', 'Keys & types', 'Constraints', 'Indexes', 'Review with real queries'],
  ['List the nouns: Customer, Order, Product, Payment.', 'Decide 1:N and M:N links (draw an ERD).', 'Remove redundancy until each fact is stored once.', 'Pick surrogate keys and the narrowest correct data types.', 'Add PK, FK, UNIQUE, CHECK, NOT NULL.', 'Add indexes for the real access paths (FKs, filters, joins).', 'Test with realistic data volume; denormalize only where measured.'],
)

/* ---------- expected ---------- */
const cityDup = groupBy(custs, 'City').filter(([, g]) => g.length > 1).map(([k, g]) => [k as string, g.length]).sort((a, b) => cmpS(a[0], b[0]))
const catOf = (pid: unknown) => cats.find((c) => c.CatId === prods.find((p) => p.ProdId === pid)!.CatId)!.CatName as string
const revCat = new Map<string, number>()
lines.forEach((l) => { const c = catOf(l.ProdId); revCat.set(c, (revCat.get(c) ?? 0) + num(l.Qty) * num(l.UnitPrice) * (1 - num(l.Discount))) })
const ordCat = new Map<string, Set<number>>()
lines.forEach((l) => { const c = catOf(l.ProdId); ordCat.set(c, (ordCat.get(c) ?? new Set()).add(num(l.OrderId))) })
const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(Date.UTC(2025, 0, 1 + i)); return [d.toISOString().slice(0, 10), dayNames[d.getUTCDay()]] })

const ex11 = [
  E('11-1', 'Easy', 'Spot the redundancy', 'Which cities appear for more than one customer? Show City and Customers (how many), ordered by City. (Hint for later: each city implies one country — that repeated fact is a 3NF smell.)', ['shop.Customers'],
    ['GROUP BY City.', 'HAVING COUNT(*) > 1.', 'Order by City.'],
    `SELECT City, COUNT(*) AS Customers\nFROM   shop.Customers\nGROUP BY City\nHAVING COUNT(*) > 1\nORDER BY City;`, norm3,
    grid(['City', 'Customers'], cityDup)),
  E('11-2', 'Easy', 'Revenue by category (star query)', 'Treat OrderLines as the fact table. Show CatName and Revenue = SUM(Qty*UnitPrice*(1-Discount)) as DECIMAL(12,2), highest first.', ['shop.OrderLines', 'shop.Products', 'shop.Categories'],
    ['Join OrderLines → Products → Categories.', 'GROUP BY CatName.', 'CAST(SUM(…) AS DECIMAL(12,2)), ORDER BY Revenue DESC.'],
    `SELECT c.CatName,\n       CAST(SUM(l.Qty * l.UnitPrice * (1 - l.Discount)) AS DECIMAL(12,2)) AS Revenue\nFROM   shop.OrderLines AS l\nJOIN   shop.Products   AS p ON p.ProdId = l.ProdId\nJOIN   shop.Categories AS c ON c.CatId  = p.CatId\nGROUP BY c.CatName\nORDER BY Revenue DESC;`, star,
    grid(['CatName', 'Revenue'], [...revCat.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, d2(v)]))),
  E('11-3', 'Medium', 'Orders per category (many-to-many)', 'How many DISTINCT orders contain at least one product of each category? Show CatName and Orders, most first, ties by CatName.', ['shop.OrderLines', 'shop.Products', 'shop.Categories'],
    ['An order can have several products of the same category — do not double count.', 'COUNT(DISTINCT l.OrderId).', 'This is the M:N relationship through the junction table.'],
    `SELECT c.CatName, COUNT(DISTINCT l.OrderId) AS Orders\nFROM   shop.OrderLines AS l\nJOIN   shop.Products   AS p ON p.ProdId = l.ProdId\nJOIN   shop.Categories AS c ON c.CatId  = p.CatId\nGROUP BY c.CatName\nORDER BY Orders DESC, c.CatName;`, rel,
    grid(['CatName', 'Orders'], [...ordCat.entries()].map(([k, s]) => [k, s.size] as [string, number]).sort((a, b) => b[1] - a[1] || cmpS(a[0], b[0])))),
  E('11-4', 'Medium', 'A date dimension from numbers', 'Using dbo.Numbers, list the 7 days starting 2025-01-01: DayDate and DayName (English weekday name). Order by DayDate.', ['dbo.Numbers'],
    ['CAST(DATEADD(DAY, Number - 1, \'2025-01-01\') AS DATE)', 'DATENAME(WEEKDAY, date) gives the weekday name (language dependent).', 'WHERE Number <= 7.'],
    `SELECT CAST(DATEADD(DAY, Number - 1, '2025-01-01') AS DATE) AS DayDate,\n       DATENAME(WEEKDAY, DATEADD(DAY, Number - 1, '2025-01-01')) AS DayName\nFROM   dbo.Numbers\nWHERE  Number <= 7\nORDER BY Number;`, star,
    grid(['DayDate', 'DayName'], days), 'Weekday names assume English language settings.'),
  E('11-5', 'Hard', 'Unique emails, NULLs allowed', 'Customers.Email may be NULL for several customers, so a plain UNIQUE constraint would fail. Create a UNIQUE filtered index UX_Customers_Email on Email WHERE Email IS NOT NULL, then return name, is_unique, has_filter from sys.indexes for that index.', ['shop.Customers'],
    ['SQL Server allows only ONE NULL in a UNIQUE constraint/index.', 'CREATE UNIQUE INDEX … ON shop.Customers (Email) WHERE Email IS NOT NULL;', 'sys.indexes has is_unique and has_filter.'],
    `CREATE UNIQUE NONCLUSTERED INDEX UX_Customers_Email\n  ON shop.Customers (Email)\n  WHERE Email IS NOT NULL;\n\nSELECT name, is_unique, has_filter\nFROM   sys.indexes\nWHERE  object_id = OBJECT_ID(N'shop.Customers')\n  AND  name = N'UX_Customers_Email';`, keys,
    grid(['name', 'is_unique', 'has_filter'], [['UX_Customers_Email', 1, 1]])),
  E('11-6', 'Medium', 'Data type sizes', 'Return the number of BYTES stored for: N\'SQL\' (NvarcharBytes), \'SQL\' (VarcharBytes), a TINYINT 1 (TinyBytes) and an INT 1 (IntBytes) using DATALENGTH.', [],
    ['DATALENGTH returns bytes, LEN returns characters.', 'NVARCHAR uses 2 bytes per character.', 'CAST(1 AS TINYINT) is 1 byte, INT is 4.'],
    `SELECT DATALENGTH(N'SQL')           AS NvarcharBytes,\n       DATALENGTH('SQL')            AS VarcharBytes,\n       DATALENGTH(CAST(1 AS TINYINT)) AS TinyBytes,\n       DATALENGTH(CAST(1 AS INT))     AS IntBytes;`, keys,
    grid(['NvarcharBytes', 'VarcharBytes', 'TinyBytes', 'IntBytes'], [[6, 3, 1, 4]])),
]

const interview11 = [
  Q('11-1', 'Junior', 'Explain 1NF, 2NF and 3NF in simple words.',
    '1NF: every cell holds one atomic value, no repeating groups. 2NF: 1NF and every non-key column depends on the WHOLE key (matters for composite keys). 3NF: 2NF and no non-key column depends on another non-key column (no transitive dependencies). Memory trick: "the key, the whole key and nothing but the key".',
    ['Normalization removes update, insert and delete anomalies.', 'BCNF is a stricter 3NF; 4NF/5NF deal with multi-valued dependencies (rare in practice).', 'OLTP systems are normally designed to 3NF.'],
    norm3, ['Memorizing the names without being able to give an example.'], ['Give an example of a transitive dependency.']),
  Q('11-2', 'Mid', 'When would you denormalize?',
    'When measured read performance matters more than write simplicity: reporting/OLAP schemas, expensive aggregates stored as summary columns, or hot read paths where joins dominate. Do it deliberately, keep the source of truth, and protect consistency with constraints, triggers or computed columns.',
    ['Prefer indexed views, computed columns or caching first.', 'Star schemas are intentionally denormalized.', 'Document every denormalization — it is technical debt.'],
    oltpOlap, ['Denormalizing "for speed" without measuring.'], ['How do you keep denormalized data consistent?']),
  Q('11-3', 'Mid', 'INT identity vs GUID primary key — which and why?',
    'INT/BIGINT IDENTITY is narrow, ever-increasing and gives compact, fragmentation-free clustered indexes. A random GUID (NEWID) is 16 bytes and causes page splits and bigger indexes, but is globally unique and can be generated client-side. NEWSEQUENTIALID or a separate non-clustered GUID key are compromises.',
    ['The clustering key is copied into every non-clustered index, so width matters twice.', 'Natural keys can change and leak information — prefer a surrogate and add a UNIQUE constraint on the natural key.', 'Use SEQUENCE when you need IDs before insert or shared across tables.'],
    keys, ['Clustering on a random GUID without knowing the cost.'], ['How do you generate IDs in a distributed system?']),
  Q('11-4', 'Mid', 'Star schema vs snowflake; OLTP vs OLAP?',
    'OLTP is normalized for many small transactions. OLAP uses a star schema: one fact table (measures + foreign keys) and denormalized dimension tables for fast aggregation. A snowflake normalizes the dimensions further (less redundancy, more joins).',
    ['Use columnstore indexes on large fact tables.', 'Slowly changing dimensions (SCD) track dimension history.', 'Conformed dimensions (shared Date, Customer) let several fact tables be analyzed together.'],
    star, ['Running heavy reports directly on the OLTP database.'], ['What is a slowly changing dimension?']),
  Q('11-5', 'Senior', 'What is table partitioning and does it make queries faster?',
    'Partitioning splits a table into ranges (e.g. by month) while remaining one logical table. It mostly helps MANAGEABILITY (fast archive/load via SWITCH, per-partition maintenance) and can help queries via partition elimination — but it does not automatically speed up queries and can even hurt if filters don\'t use the partition column.',
    ['Align indexes with the partition scheme for SWITCH to work.', 'Partitioning is available in all editions since SQL Server 2016 SP1.', 'Sliding-window pattern: add the new month, switch out the oldest.'],
    partition, ['Partitioning a table "for performance" without a partition-aligned filter.'], ['What is partition elimination?']),
  Q('11-6', 'Senior', 'How do you secure a SQL Server database?',
    'Least privilege through roles and schema-level permissions, no shared admin logins, separate application and admin accounts, parameterized queries, encryption in transit (TLS) and at rest (TDE), Always Encrypted for secrets, Row-Level Security and Dynamic Data Masking for fine-grained access, auditing, patching and backups tested by restore.',
    ['Prefer Windows/Entra authentication over SQL logins.', 'Use Contained users in Azure SQL where appropriate.', 'Audit with SQL Server Audit or Extended Events; monitor failed logins.'],
    security, ['Giving the application db_owner.'], ['Difference between TDE and Always Encrypted?']),
  Q('11-7', 'Senior', 'Design a schema for an e-commerce orders system.',
    'Entities: Customer, Address, Product, Category, Order, OrderLine (junction), Payment, Shipment. Orders 1:N OrderLines; Products M:N Orders via OrderLines; store price AT ORDER TIME on the line; surrogate INT/BIGINT keys; FKs with indexes; CHECK constraints for statuses and quantities; indexes on (CustId, OrderDate) and status queues; archive or partition old orders; temporal tables or audit for history.',
    ['Capture the price/tax/address snapshot on the order — master data changes later.', 'Money = DECIMAL(19,4) never FLOAT.', 'Plan for idempotent order placement (unique request key) and retries.', 'Separate reporting (replica/columnstore/star) from OLTP.'],
    designFlow, ['Floating-point money.', 'Joining current product prices into historical orders.'], ['How would you store order status history?']),
  Q('11-8', 'Mid', 'Temporal tables vs triggers for auditing?',
    'System-versioned temporal tables automatically keep every old row version with its validity period and support point-in-time queries (FOR SYSTEM_TIME) with no custom code. Triggers are flexible (who/what changed, custom format) but are code you maintain, add write overhead and can be bypassed or forgotten.',
    ['Temporal history lives in a paired history table, can be page-compressed and retention-limited.', 'Temporal does not record WHO changed unless you add a column.', 'Change Data Capture or Change Tracking suit data-sync pipelines.'],
    temporal, ['Building custom audit triggers where temporal tables suffice.'], ['How do you purge old history?']),
] as Module['interview']

export const m11: Module = {
  id: 'm11', title: 'Design & Modeling', emoji: '📐', color: '#0ea5e9',
  blurb: 'Normalization, relationships, key choices, star schemas, partitioning and security basics.',
  lessons: [
    { id: '11-1', title: 'Normalization (1NF → 3NF)', emoji: '✂️',
      analogy: { title: 'Keep one copy of every fact', text: 'Imagine writing a customer\'s country on every order slip. If it changes, you must fix a hundred slips. Normalization = write each fact ONCE and point to it.' },
      sections: [{ heading: '1NF: one value per cell', text: 'Split the list into rows.', scene: norm1 }, { heading: '3NF: facts depend on the key', text: 'City → Country moves to its own table.', scene: norm3 }],
      remember: ['1NF atomic cells, 2NF whole key, 3NF nothing but the key.', 'Normalize to remove update anomalies.', 'Denormalize only for measured reasons.'],
      quiz: [{ q: 'Country depends on City, not on CustId. This violates…', options: ['1NF', '2NF', '3NF'], answer: 2, why: 'A non-key column depending on another non-key column is a transitive dependency (3NF).' }] },
    { id: '11-2', title: 'Relationships & keys', emoji: '🔗',
      analogy: { title: 'Who points to whom?', text: 'In a 1:N link the "many" side keeps a pointer to the "one". For many-to-many you need a middle table holding both pointers — like a guest list connecting people and events.' },
      sections: [{ heading: '1:1, 1:N and M:N', text: 'Lines show the M:N through order lines.', scene: rel }, { heading: 'Choosing keys', text: 'INT identity vs GUID.', scene: keys }],
      remember: ['FK sits on the MANY side.', 'M:N = junction table with two FKs.', 'Prefer narrow, ever-increasing surrogate keys.'],
      quiz: [{ q: 'How do you model many-to-many?', options: ['Two foreign keys in a junction table', 'A comma-separated column'], answer: 0, why: 'A junction table keeps each link as one row.' }] },
    { id: '11-3', title: 'OLTP vs OLAP & star schemas', emoji: '⭐',
      analogy: { title: 'A cash register vs a business report', text: 'The register (OLTP) records each sale instantly. The report (OLAP) summarizes thousands of sales. Different jobs, different table designs.' },
      sections: [{ heading: 'Two worlds', text: 'Compare them.', scene: oltpOlap }, { heading: 'The star', text: 'Fact in the middle, dimensions around.', scene: star }],
      remember: ['OLTP = normalized, many tiny transactions.', 'OLAP = star schema, big aggregations.', 'Fact = numbers + keys; dimension = descriptions.'],
      quiz: [{ q: 'Which holds measures like Amount?', options: ['Dimension table', 'Fact table'], answer: 1, why: 'Facts hold measurable events; dimensions describe them.' }] },
    { id: '11-4', title: 'Partitioning, history & security', emoji: '🛡️',
      analogy: { title: 'A filing cabinet with labelled drawers, a diary and a lock', text: 'Partitions = drawers per month. Temporal tables = a diary of every past value. Roles and permissions = who holds which key.' },
      sections: [{ heading: 'Partitioning', text: 'Elimination and SWITCH.', scene: partition }, { heading: 'Temporal tables', text: 'History for free.', scene: temporal }, { heading: 'Security layers', text: 'Least privilege.', scene: security }],
      remember: ['Partitioning = manageability first, speed sometimes.', 'Temporal tables keep row history automatically.', 'Grant the least permission through roles.'],
      quiz: [{ q: 'Main benefit of partitioning?', options: ['Always faster queries', 'Easier maintenance (switch/archive)'], answer: 1, why: 'Queries only improve when partition elimination applies.' }] },
  ],
  exercises: ex11,
  interview: interview11,
  cheat: [
    { title: 'Normal forms', code: '1NF  atomic values, no repeating groups\n2NF  whole key (no partial dependency)\n3NF  nothing but the key (no transitive dependency)' },
    { title: 'Many-to-many', code: 'CREATE TABLE OrderLines (\n  OrderId INT REFERENCES Orders(OrderId),\n  ProdId  INT REFERENCES Products(ProdId),\n  Qty INT NOT NULL,\n  PRIMARY KEY (OrderId, ProdId));' },
    { title: 'Filtered unique index', code: 'CREATE UNIQUE INDEX UX_Email ON Customers (Email) WHERE Email IS NOT NULL;' },
    { title: 'Temporal table', code: 'CREATE TABLE T (Id INT PRIMARY KEY, V INT,\n  ValidFrom DATETIME2 GENERATED ALWAYS AS ROW START,\n  ValidTo   DATETIME2 GENERATED ALWAYS AS ROW END,\n  PERIOD FOR SYSTEM_TIME (ValidFrom, ValidTo))\nWITH (SYSTEM_VERSIONING = ON);' },
    { title: 'Permissions', code: 'CREATE ROLE r;\nGRANT SELECT ON SCHEMA::shop TO r;\nALTER ROLE r ADD MEMBER u;' },
  ],
}
