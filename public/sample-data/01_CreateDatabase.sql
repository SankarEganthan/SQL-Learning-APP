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
