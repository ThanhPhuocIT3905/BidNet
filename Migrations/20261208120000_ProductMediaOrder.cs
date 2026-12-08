using BidNet.Data;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
namespace BidNet.Migrations;

[DbContext(typeof(AppDbContext))]
[Migration("20261208120000_ProductMediaOrder")]
public class ProductMediaOrder : Migration
{
    protected override void Up(MigrationBuilder b)
    {
        b.AddColumn<int>("SortOrder","ProductImages",nullable:false,defaultValue:0);
        b.Sql("""
WITH ranked AS (SELECT i.Id, ROW_NUMBER() OVER(PARTITION BY i.ProductId ORDER BY CASE WHEN i.CloudinaryUrl=p.ImageUrl THEN 0 ELSE 1 END,i.UploadedAt,i.Id)-1 AS pos FROM dbo.ProductImages i LEFT JOIN dbo.Products p ON p.Id=i.ProductId)
UPDATE i SET SortOrder=r.pos FROM dbo.ProductImages i JOIN ranked r ON i.Id=r.Id;
""");
    }
    protected override void Down(MigrationBuilder b) => b.DropColumn("SortOrder","ProductImages");
}
