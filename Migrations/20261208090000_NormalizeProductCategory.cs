using BidNet.Data;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace BidNet.Migrations;

[DbContext(typeof(AppDbContext))]
[Migration("20261208090000_NormalizeProductCategory")]
public class NormalizeProductCategory : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.Sql("""
IF EXISTS (SELECT 1 FROM dbo.Products p WITH (TABLOCKX,HOLDLOCK)
 LEFT JOIN dbo.Categories c ON c.Id=p.CategoryId
 WHERE (p.CategoryId IS NOT NULL AND c.Id IS NULL)
 OR (NULLIF(TRIM(p.Category),N'') IS NOT NULL AND (c.Id IS NULL OR c.Name<>p.Category)))
 THROW 51000, N'Category and CategoryId disagree. Review Products before migration.', 1;
""");
        migrationBuilder.DropColumn("Category", "Products");
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<string>("Category", "Products", type: "nvarchar(100)", maxLength: 100, nullable: true);
        migrationBuilder.Sql("UPDATE p SET Category=c.Name FROM dbo.Products p JOIN dbo.Categories c ON c.Id=p.CategoryId");
    }
}
