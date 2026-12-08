USE [BidNetDb];
SET XACT_ABORT ON;
BEGIN TRANSACTION;
IF NOT EXISTS (SELECT 1 FROM dbo.__EFMigrationsHistory WHERE MigrationId=N'20261126122508_LiveAuctionAutomation')
 THROW 51001, N'Apply LiveAuctionAutomation first.', 1;
IF COL_LENGTH('dbo.Products','Category') IS NOT NULL
BEGIN
 EXEC sys.sp_executesql N'IF EXISTS (SELECT 1 FROM dbo.Products p WITH (TABLOCKX,HOLDLOCK)
 LEFT JOIN dbo.Categories c ON c.Id=p.CategoryId
 WHERE (p.CategoryId IS NOT NULL AND c.Id IS NULL)
 OR (NULLIF(TRIM(p.Category),N'''') IS NOT NULL AND (c.Id IS NULL OR c.Name<>p.Category)))
 THROW 51000, N''Category and CategoryId disagree. Review Products before migration.'', 1;
 ALTER TABLE dbo.Products DROP COLUMN Category;';
END;
IF NOT EXISTS (SELECT 1 FROM dbo.__EFMigrationsHistory WHERE MigrationId=N'20261208090000_NormalizeProductCategory')
 INSERT dbo.__EFMigrationsHistory(MigrationId,ProductVersion) VALUES(N'20261208090000_NormalizeProductCategory',N'10.0.11');
COMMIT TRANSACTION;
