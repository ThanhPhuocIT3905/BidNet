USE [BidNetDb];
SET XACT_ABORT ON;
BEGIN TRANSACTION;
IF COL_LENGTH('dbo.ProductImages','SortOrder') IS NULL
BEGIN
 ALTER TABLE dbo.ProductImages ADD SortOrder int NOT NULL DEFAULT 0;
 EXEC(N'WITH ranked AS (SELECT i.Id, ROW_NUMBER() OVER(PARTITION BY i.ProductId ORDER BY CASE WHEN i.CloudinaryUrl=p.ImageUrl THEN 0 ELSE 1 END,i.UploadedAt,i.Id)-1 AS pos FROM dbo.ProductImages i LEFT JOIN dbo.Products p ON p.Id=i.ProductId)
UPDATE i SET SortOrder=r.pos FROM dbo.ProductImages i JOIN ranked r ON i.Id=r.Id;');
END;
IF NOT EXISTS(SELECT 1 FROM dbo.__EFMigrationsHistory WHERE MigrationId=N'20261208120000_ProductMediaOrder')
 INSERT dbo.__EFMigrationsHistory VALUES(N'20261208120000_ProductMediaOrder',N'10.0.11');
COMMIT;
