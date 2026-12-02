/* =====================================================================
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
