/* =====================================================================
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

USE SQLTraining;
GO
SET NOCOUNT ON;

SET IDENTITY_INSERT hr.Departments ON;
INSERT INTO hr.Departments (DeptId, DeptName) VALUES
  (1, N'Engineering'),
  (2, N'Sales'),
  (3, N'HR'),
  (4, N'Finance'),
  (5, N'Support'),
  (6, N'Legal');
SET IDENTITY_INSERT hr.Departments OFF;

SET IDENTITY_INSERT hr.Employees ON;
INSERT INTO hr.Employees (EmpId, Name, DeptId, ManagerId, Salary, HireDate) VALUES
  (1, N'Asha Rao', 1, NULL, 150000, N'2015-03-01'),
  (2, N'Ben Carter', 1, 1, 120000, N'2016-06-15'),
  (3, N'Chloe Diaz', 1, 2, 95000, N'2018-01-10'),
  (4, N'Dev Patel', 1, 2, 95000, N'2019-09-01'),
  (5, N'Elena Petrova', 1, 3, 70000, N'2021-04-12'),
  (6, N'Farid Khan', 2, 1, 110000, N'2016-02-20'),
  (7, N'Grace Lee', 2, 6, 80000, N'2018-07-07'),
  (8, N'Hiro Tanaka', 2, 6, 80000, N'2019-03-03'),
  (9, N'Isla Murphy', 2, 7, 60000, N'2022-01-17'),
  (10, N'Jack Wilson', 2, 7, 55000, N'2020-10-05'),
  (11, N'Kavya Nair', 3, 1, 90000, N'2017-11-11'),
  (12, N'Liam O''Brien', 3, 11, 58000, N'2020-05-25'),
  (13, N'Mona Saleh', 4, 1, 105000, N'2017-08-08'),
  (14, N'Nate Brooks', 4, 13, 72000, N'2019-12-02'),
  (15, N'Olivia Chen', 4, 13, NULL, N'2023-02-14'),
  (16, N'Pablo Ruiz', 5, 1, 85000, N'2018-10-30'),
  (17, N'Quinn Davis', 5, 16, 52000, N'2021-08-19'),
  (18, N'Rita Gomez', 5, 16, 52000, N'2022-06-06'),
  (19, N'Sam Okoye', 1, 5, 65000, N'2023-07-01'),
  (20, N'Tara Singh', 2, 6, 62000, N'2024-01-15');
SET IDENTITY_INSERT hr.Employees OFF;

SET IDENTITY_INSERT shop.Customers ON;
INSERT INTO shop.Customers (CustId, Name, City, Country, Email, CreatedAt) VALUES
  (1, N'Alpha Traders', N'Mumbai', N'India', N'alpha@example.com', N'2022-01-05'),
  (2, N'Bright Mart', N'Delhi', N'India', NULL, N'2022-02-11'),
  (3, N'City Foods', N'London', N'UK', N'city@example.com', N'2022-03-02'),
  (4, N'Delta Retail', N'Manchester', N'UK', N'delta@example.com', N'2022-04-19'),
  (5, N'Eco Goods', N'Berlin', N'Germany', N'eco@example.com', N'2022-05-23'),
  (6, N'Fresh Basket', N'Munich', N'Germany', N'fresh@example.com', N'2022-06-30'),
  (7, N'Global Hub', N'New York', N'USA', N'global@example.com', N'2022-07-14'),
  (8, N'Harbor Co', N'Boston', N'USA', N'harbor@example.com', N'2022-08-08'),
  (9, N'Indigo Ltd', N'Toronto', N'Canada', N'indigo@example.com', N'2022-09-12'),
  (10, N'Jade Stores', N'Vancouver', N'Canada', NULL, N'2022-10-21'),
  (11, N'Kite Supplies', N'Sydney', N'Australia', N'kite@example.com', N'2022-11-03'),
  (12, N'Lotus Shop', N'Mumbai', N'India', N'lotus@example.com', N'2022-12-15'),
  (13, N'Metro Market', N'New York', N'USA', NULL, N'2023-01-09'),
  (14, N'Nova Mart', N'London', N'UK', N'nova@example.com', N'2023-02-27'),
  (15, N'Orbit Retail', N'Paris', N'France', N'orbit@example.com', N'2023-03-18'),
  (16, N'Pearl Traders', N'Paris', N'France', NULL, N'2023-04-04'),
  (17, N'Quick Buy', N'Delhi', N'India', N'quick@example.com', N'2023-05-29'),
  (18, N'River Goods', N'Boston', N'USA', N'river@example.com', N'2023-06-16'),
  (19, N'Sunrise Co', N'Tokyo', N'Japan', N'sunrise@example.com', N'2023-07-22'),
  (20, N'Titan Stores', N'Tokyo', N'Japan', N'titan@example.com', N'2023-08-30');
SET IDENTITY_INSERT shop.Customers OFF;

SET IDENTITY_INSERT shop.Categories ON;
INSERT INTO shop.Categories (CatId, CatName) VALUES
  (1, N'Electronics'),
  (2, N'Books'),
  (3, N'Home'),
  (4, N'Toys'),
  (5, N'Garden');
SET IDENTITY_INSERT shop.Categories OFF;

SET IDENTITY_INSERT shop.Products ON;
INSERT INTO shop.Products (ProdId, Name, CatId, Price, Stock) VALUES
  (1, N'Laptop', 1, 1200, 15),
  (2, N'Phone', 1, 800, 40),
  (3, N'Headphones', 1, 150, 100),
  (4, N'Monitor', 1, 300, 25),
  (5, N'SQL Handbook', 2, 45, 200),
  (6, N'Novel', 2, 20, 300),
  (7, N'Cookbook', 2, 30, 0),
  (8, N'Desk Lamp', 3, 40, 60),
  (9, N'Chair', 3, 180, 20),
  (10, N'Blender', 3, 90, 35),
  (11, N'Puzzle', 4, 25, 80),
  (12, N'Robot Kit', 4, 110, 10);
SET IDENTITY_INSERT shop.Products OFF;

SET IDENTITY_INSERT shop.Orders ON;
INSERT INTO shop.Orders (OrderId, CustId, OrderDate, Status, ShipDate) VALUES
  (1, 8, N'2024-01-10', N'Delivered', N'2024-01-12'),
  (2, 15, N'2024-01-19', N'Shipped', N'2024-01-21'),
  (3, 6, N'2024-01-28', N'Pending', NULL),
  (4, 13, N'2024-02-06', N'Cancelled', NULL),
  (5, 4, N'2024-02-15', N'Delivered', N'2024-02-17'),
  (6, 11, N'2024-02-24', N'Delivered', N'2024-02-26'),
  (7, 2, N'2024-03-04', N'Shipped', N'2024-03-06'),
  (8, 9, N'2024-03-13', N'Pending', NULL),
  (9, 16, N'2024-03-22', N'Cancelled', NULL),
  (10, 7, N'2024-03-31', N'Delivered', N'2024-04-02'),
  (11, 14, N'2024-04-09', N'Delivered', N'2024-04-11'),
  (12, 5, N'2024-04-18', N'Shipped', N'2024-04-20'),
  (13, 12, N'2024-04-27', N'Pending', NULL),
  (14, 3, N'2024-05-06', N'Cancelled', NULL),
  (15, 10, N'2024-05-15', N'Delivered', N'2024-05-17'),
  (16, 1, N'2024-05-24', N'Delivered', N'2024-05-26'),
  (17, 8, N'2024-06-02', N'Shipped', N'2024-06-04'),
  (18, 15, N'2024-06-11', N'Pending', NULL),
  (19, 6, N'2024-06-20', N'Cancelled', NULL),
  (20, 13, N'2024-06-29', N'Delivered', N'2024-07-01'),
  (21, 4, N'2024-07-08', N'Delivered', N'2024-07-10'),
  (22, 11, N'2024-07-17', N'Shipped', N'2024-07-19'),
  (23, 2, N'2024-07-26', N'Pending', NULL),
  (24, 9, N'2024-08-04', N'Cancelled', NULL),
  (25, 16, N'2024-08-13', N'Delivered', N'2024-08-15'),
  (26, 7, N'2024-08-22', N'Delivered', N'2024-08-24'),
  (27, 14, N'2024-08-31', N'Shipped', N'2024-09-02'),
  (28, 5, N'2024-09-09', N'Pending', NULL),
  (29, 12, N'2024-09-18', N'Cancelled', NULL),
  (30, 3, N'2024-09-27', N'Delivered', N'2024-09-29');
SET IDENTITY_INSERT shop.Orders OFF;

INSERT INTO shop.OrderLines (OrderId, LineNo, ProdId, Qty, UnitPrice, Discount) VALUES
  (1, 1, 4, 2, 300, 0),
  (1, 2, 10, 3, 90, 0),
  (2, 1, 7, 3, 30, 0),
  (2, 2, 3, 1, 150, 0),
  (3, 1, 10, 4, 90, 0),
  (3, 2, 8, 2, 40, 0),
  (4, 1, 1, 1, 1200, 0),
  (4, 2, 2, 3, 800, 0),
  (5, 1, 4, 2, 300, 0),
  (5, 2, 6, 1, 20, 0),
  (6, 1, 7, 3, 30, 0.1),
  (6, 2, 11, 2, 25, 0.1),
  (7, 1, 10, 4, 90, 0),
  (7, 2, 4, 3, 300, 0),
  (8, 1, 1, 1, 1200, 0),
  (8, 2, 9, 1, 180, 0),
  (9, 1, 4, 2, 300, 0),
  (9, 2, 2, 2, 800, 0),
  (10, 1, 7, 3, 30, 0),
  (10, 2, 8, 3, 40, 0),
  (11, 1, 10, 4, 90, 0),
  (11, 2, 12, 1, 110, 0),
  (12, 1, 1, 1, 1200, 0.1),
  (12, 2, 5, 2, 45, 0.1),
  (13, 1, 4, 2, 300, 0),
  (13, 2, 10, 3, 90, 0),
  (14, 1, 7, 3, 30, 0),
  (14, 2, 3, 1, 150, 0),
  (15, 1, 10, 4, 90, 0),
  (15, 2, 8, 2, 40, 0),
  (16, 1, 1, 1, 1200, 0),
  (16, 2, 2, 3, 800, 0),
  (17, 1, 4, 2, 300, 0),
  (17, 2, 6, 1, 20, 0),
  (18, 1, 7, 3, 30, 0.1),
  (18, 2, 11, 2, 25, 0.1),
  (19, 1, 10, 4, 90, 0),
  (19, 2, 4, 3, 300, 0),
  (20, 1, 1, 1, 1200, 0),
  (20, 2, 9, 1, 180, 0),
  (21, 1, 4, 2, 300, 0),
  (21, 2, 2, 2, 800, 0),
  (22, 1, 7, 3, 30, 0),
  (22, 2, 8, 3, 40, 0),
  (23, 1, 10, 4, 90, 0),
  (23, 2, 12, 1, 110, 0),
  (24, 1, 1, 1, 1200, 0.1),
  (24, 2, 5, 2, 45, 0.1),
  (25, 1, 4, 2, 300, 0),
  (25, 2, 10, 3, 90, 0),
  (26, 1, 7, 3, 30, 0),
  (26, 2, 3, 1, 150, 0),
  (27, 1, 10, 4, 90, 0),
  (27, 2, 8, 2, 40, 0),
  (28, 1, 1, 1, 1200, 0),
  (28, 2, 2, 3, 800, 0),
  (29, 1, 4, 2, 300, 0),
  (29, 2, 6, 1, 20, 0),
  (30, 1, 7, 3, 30, 0.1),
  (30, 2, 11, 2, 25, 0.1);

SET IDENTITY_INSERT shop.Payments ON;
INSERT INTO shop.Payments (PaymentId, OrderId, Amount, Method, PaidAt) VALUES
  (1, 1, 870, N'UPI', N'2024-01-11'),
  (2, 2, 240, N'Cash', N'2024-01-20'),
  (3, 5, 620, N'UPI', N'2024-02-16'),
  (4, 6, 126, N'Cash', N'2024-02-25'),
  (5, 7, 1260, N'Card', N'2024-03-05'),
  (6, 10, 210, N'Cash', N'2024-04-01'),
  (7, 11, 470, N'Card', N'2024-04-10'),
  (8, 12, 1161, N'Card', N'2024-04-19'),
  (9, 15, 440, N'Card', N'2024-05-16'),
  (10, 16, 3600, N'Card', N'2024-05-25'),
  (11, 17, 620, N'UPI', N'2024-06-03'),
  (12, 20, 1380, N'Card', N'2024-06-30'),
  (13, 21, 2200, N'UPI', N'2024-07-09'),
  (14, 22, 210, N'Cash', N'2024-07-18'),
  (15, 25, 870, N'UPI', N'2024-08-14'),
  (16, 26, 240, N'Cash', N'2024-08-23'),
  (17, 27, 440, N'Card', N'2024-09-01'),
  (18, 30, 126, N'Cash', N'2024-09-28');
SET IDENTITY_INSERT shop.Payments OFF;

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
UNION ALL SELECT 'Payments',   COUNT(*) FROM shop.Payments;                    -- 18
GO
