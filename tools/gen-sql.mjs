// Generates the downloadable SQL Server scripts from src/data/db.ts
// Run: npm run gen:sql
import { writeFileSync, mkdirSync } from 'node:fs'
import * as d from '../src/data/db.ts'

const out = new URL('../public/sample-data/', import.meta.url)
mkdirSync(out, { recursive: true })

const lit = (v) =>
  v === null ? 'NULL' : typeof v === 'number' ? String(v) : `N'${String(v).replaceAll("'", "''")}'`
const insert = (table, cols, rows, identity) => {
  const lines = rows.map((r) => '  (' + cols.map((c) => lit(r[c])).join(', ') + ')')
  const head = `INSERT INTO ${table} (${cols.join(', ')}) VALUES\n`
  const body = head + lines.join(',\n') + ';\n'
  return identity
    ? `SET IDENTITY_INSERT ${table} ON;\n${body}SET IDENTITY_INSERT ${table} OFF;\n`
    : body
}

const create = `/* =====================================================================
   SQL Training - 01_CreateDatabase.sql
   Creates database [SQLTraining] with schemas hr and shop.
   Safe to re-run: it DROPS and re-creates the database.
   Works on SQL Server 2017+ / Azure SQL (run on a dev/learning server only!)
   ===================================================================== */
USE master;
GO
IF DB_ID(N'SQLTraining') IS NOT NULL
BEGIN
    ALTER DATABASE SQLTraining SET SINGLE_USER WITH ROLLBACK IMMEDIATE;
    DROP DATABASE SQLTraining;
END
GO
CREATE DATABASE SQLTraining;
GO
USE SQLTraining;
GO
CREATE SCHEMA hr;
GO
CREATE SCHEMA shop;
GO

CREATE TABLE hr.Departments (
    DeptId   INT           NOT NULL IDENTITY(1,1) CONSTRAINT PK_Departments PRIMARY KEY,
    DeptName NVARCHAR(50)  NOT NULL CONSTRAINT UQ_Departments_Name UNIQUE
);

CREATE TABLE hr.Employees (
    EmpId     INT            NOT NULL IDENTITY(1,1) CONSTRAINT PK_Employees PRIMARY KEY,
    Name      NVARCHAR(100)  NOT NULL,
    DeptId    INT            NOT NULL CONSTRAINT FK_Employees_Dept REFERENCES hr.Departments(DeptId),
    ManagerId INT            NULL     CONSTRAINT FK_Employees_Manager REFERENCES hr.Employees(EmpId),
    Salary    DECIMAL(10,2)  NULL     CONSTRAINT CK_Employees_Salary CHECK (Salary >= 0),
    HireDate  DATE           NOT NULL
);

CREATE TABLE shop.Customers (
    CustId    INT            NOT NULL IDENTITY(1,1) CONSTRAINT PK_Customers PRIMARY KEY,
    Name      NVARCHAR(100)  NOT NULL,
    City      NVARCHAR(50)   NOT NULL,
    Country   NVARCHAR(50)   NOT NULL,
    Email     NVARCHAR(150)  NULL,
    CreatedAt DATE           NOT NULL
);

CREATE TABLE shop.Categories (
    CatId   INT           NOT NULL IDENTITY(1,1) CONSTRAINT PK_Categories PRIMARY KEY,
    CatName NVARCHAR(50)  NOT NULL
);

CREATE TABLE shop.Products (
    ProdId INT            NOT NULL IDENTITY(1,1) CONSTRAINT PK_Products PRIMARY KEY,
    Name   NVARCHAR(100)  NOT NULL,
    CatId  INT            NOT NULL CONSTRAINT FK_Products_Cat REFERENCES shop.Categories(CatId),
    Price  DECIMAL(10,2)  NOT NULL CONSTRAINT CK_Products_Price CHECK (Price >= 0),
    Stock  INT            NOT NULL CONSTRAINT DF_Products_Stock DEFAULT 0
);

CREATE TABLE shop.Orders (
    OrderId   INT           NOT NULL IDENTITY(1,1) CONSTRAINT PK_Orders PRIMARY KEY,
    CustId    INT           NOT NULL CONSTRAINT FK_Orders_Cust REFERENCES shop.Customers(CustId),
    OrderDate DATE          NOT NULL,
    Status    NVARCHAR(20)  NOT NULL CONSTRAINT CK_Orders_Status
              CHECK (Status IN (N'Pending', N'Shipped', N'Delivered', N'Cancelled')),
    ShipDate  DATE          NULL
);
CREATE NONCLUSTERED INDEX IX_Orders_CustId ON shop.Orders (CustId);
CREATE NONCLUSTERED INDEX IX_Orders_OrderDate ON shop.Orders (OrderDate);

CREATE TABLE shop.OrderLines (
    OrderId   INT           NOT NULL CONSTRAINT FK_OrderLines_Order REFERENCES shop.Orders(OrderId),
    LineNo    INT           NOT NULL,
    ProdId    INT           NOT NULL CONSTRAINT FK_OrderLines_Prod REFERENCES shop.Products(ProdId),
    Qty       INT           NOT NULL CONSTRAINT CK_OrderLines_Qty CHECK (Qty > 0),
    UnitPrice DECIMAL(10,2) NOT NULL,
    Discount  DECIMAL(4,2)  NOT NULL CONSTRAINT DF_OrderLines_Disc DEFAULT 0,
    CONSTRAINT PK_OrderLines PRIMARY KEY (OrderId, LineNo)
);

CREATE TABLE shop.Payments (
    PaymentId INT            NOT NULL IDENTITY(1,1) CONSTRAINT PK_Payments PRIMARY KEY,
    OrderId   INT            NOT NULL CONSTRAINT FK_Payments_Order REFERENCES shop.Orders(OrderId),
    Amount    DECIMAL(12,2)  NOT NULL,
    Method    NVARCHAR(20)   NOT NULL,
    PaidAt    DATE           NOT NULL
);

CREATE TABLE dbo.AuditLog (
    LogId     INT            NOT NULL IDENTITY(1,1) CONSTRAINT PK_AuditLog PRIMARY KEY,
    TableName NVARCHAR(128)  NOT NULL,
    Action    NVARCHAR(10)   NOT NULL,
    ChangedAt DATETIME2      NOT NULL CONSTRAINT DF_AuditLog_At DEFAULT SYSDATETIME(),
    ChangedBy SYSNAME        NOT NULL CONSTRAINT DF_AuditLog_By DEFAULT SUSER_SNAME()
);

CREATE TABLE dbo.Numbers (Number INT NOT NULL CONSTRAINT PK_Numbers PRIMARY KEY);
GO
`

const seedBody = `USE SQLTraining;
GO
SET NOCOUNT ON;

${insert('hr.Departments', ['DeptId', 'DeptName'], d.departments, true)}
${insert('hr.Employees', ['EmpId', 'Name', 'DeptId', 'ManagerId', 'Salary', 'HireDate'], d.employees, true)}
${insert('shop.Customers', ['CustId', 'Name', 'City', 'Country', 'Email', 'CreatedAt'], d.customers, true)}
${insert('shop.Categories', ['CatId', 'CatName'], d.categories, true)}
${insert('shop.Products', ['ProdId', 'Name', 'CatId', 'Price', 'Stock'], d.products, true)}
${insert('shop.Orders', ['OrderId', 'CustId', 'OrderDate', 'Status', 'ShipDate'], d.orders, true)}
${insert('shop.OrderLines', ['OrderId', 'LineNo', 'ProdId', 'Qty', 'UnitPrice', 'Discount'], d.orderLines, false)}
${insert('shop.Payments', ['PaymentId', 'OrderId', 'Amount', 'Method', 'PaidAt'], d.payments, true)}
-- Helper numbers table (1..1000)
INSERT INTO dbo.Numbers (Number)
SELECT TOP (1000) ROW_NUMBER() OVER (ORDER BY (SELECT NULL))
FROM sys.all_objects a CROSS JOIN sys.all_objects b;
GO

-- Quick check: expected row counts are in the comments
SELECT 'Departments' AS TableName, COUNT(*) AS TotalRows FROM hr.Departments   -- 6
UNION ALL SELECT 'Employees',  COUNT(*) FROM hr.Employees                      -- 20
UNION ALL SELECT 'Customers',  COUNT(*) FROM shop.Customers                    -- 20
UNION ALL SELECT 'Categories', COUNT(*) FROM shop.Categories                   -- 5
UNION ALL SELECT 'Products',   COUNT(*) FROM shop.Products                     -- 12
UNION ALL SELECT 'Orders',     COUNT(*) FROM shop.Orders                       -- 30
UNION ALL SELECT 'OrderLines', COUNT(*) FROM shop.OrderLines                   -- 60
UNION ALL SELECT 'Payments',   COUNT(*) FROM shop.Payments;                    -- ${d.payments.length}
GO
`
const seed = `/* =====================================================================
   SQL Training - 02_SeedData.sql
   Fills the SQLTraining database with small, easy-to-trace data.
   Run AFTER 01_CreateDatabase.sql
   ===================================================================== */
${seedBody}`

const big = `/* =====================================================================
   SQL Training - 03_BigData.sql   (OPTIONAL - for Module 8: Indexing & Performance)
   Creates dbo.BigOrderLines with 1,000,000 rows and NO helpful index,
   so you can see real scans vs seeks. Takes ~10-60 seconds.
   ===================================================================== */
USE SQLTraining;
GO
SET NOCOUNT ON;
IF OBJECT_ID(N'dbo.BigOrderLines') IS NOT NULL DROP TABLE dbo.BigOrderLines;
CREATE TABLE dbo.BigOrderLines (
    Id        INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_BigOrderLines PRIMARY KEY,
    OrderId   INT           NOT NULL,
    CustId    INT           NOT NULL,
    ProdId    INT           NOT NULL,
    Qty       INT           NOT NULL,
    UnitPrice DECIMAL(10,2) NOT NULL,
    OrderDate DATE          NOT NULL,
    Note      NVARCHAR(100) NULL
);
GO
INSERT INTO dbo.BigOrderLines (OrderId, CustId, ProdId, Qty, UnitPrice, OrderDate, Note)
SELECT (m.Number - 1) * 1000 + n.Number,
       (n.Number * 7 + m.Number) % 16 + 1,
       (n.Number * 7 + m.Number) % 12 + 1,
       n.Number % 5 + 1,
       10 + (n.Number * m.Number) % 490,
       DATEADD(DAY, (n.Number + m.Number) % 730, '2023-01-01'),
       CASE WHEN n.Number % 10 = 0 THEN N'gift' END
FROM dbo.Numbers n CROSS JOIN dbo.Numbers m;
GO
SELECT COUNT(*) AS BigRows FROM dbo.BigOrderLines;  -- 1000000
GO
`

const cmd = `@echo off
REM Runs all setup scripts with sqlcmd.  Usage: 00_RunAll.cmd [server]   e.g. 00_RunAll.cmd .\\SQLEXPRESS
set SRV=%1
if "%SRV%"=="" set SRV=localhost
sqlcmd -S %SRV% -E -C -b -i 01_CreateDatabase.sql || goto :err
sqlcmd -S %SRV% -E -C -b -i 02_SeedData.sql || goto :err
echo.
echo Done. Optional big table for the indexing module: sqlcmd -S %SRV% -E -C -i 03_BigData.sql
goto :eof
:err
echo FAILED - see the error above.
exit /b 1
`

const files = {
  '01_CreateDatabase.sql': create,
  '02_SeedData.sql': seed,
  '03_BigData.sql': big,
  '00_RunAll.cmd': cmd,
  'SQLTraining_Setup_All.sql': create + '\n' + seedBody,
}
for (const [n, c] of Object.entries(files)) writeFileSync(new URL(n, out), c.replace(/\r?\n/g, '\r\n'))
console.log('Generated:', Object.keys(files).join(', '))
