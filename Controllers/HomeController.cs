using BidNet.Data;
using BidNet.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace BidNet.Controllers;

[ApiController]
[Route("api/home")]
public class HomeController(AppDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> Summary(CancellationToken ct)
    {
        var publicProducts = db.Products.AsNoTracking()
            .Where(p => p.Status != ProductStatus.Draft && p.AuctionType == ProductAuctionType.Timed &&
                !db.LiveLots.Any(l => l.ProductId == p.Id &&
                    l.Status != LiveLotStatus.Unsold && l.Status != LiveLotStatus.Skipped &&
                    l.Status != LiveLotStatus.Withdrawn));
        var available = publicProducts.Where(p => p.Status == ProductStatus.Active || p.Status == ProductStatus.Scheduled);
        var categories = await db.Categories.AsNoTracking().OrderBy(c => c.Id)
            .Select(c => new
            {
                c.Id, c.Name,
                ProductCount = available.Count(p => p.CategoryId == c.Id),
                ImageUrl = publicProducts.Where(p => p.CategoryId == c.Id && p.ImageUrl != null)
                    .OrderByDescending(p => p.CreatedAt).Select(p => p.ImageUrl).FirstOrDefault()
            }).ToListAsync(ct);
        var sellers = await db.Users.AsNoTracking()
            .Where(u => u.IsActive && available.Any(p => p.SellerId == u.Id))
            .OrderByDescending(u => available.Count(p => p.SellerId == u.Id)).ThenBy(u => u.Id)
            .Take(4).Select(u => new
            {
                u.Id, Name = u.FullName ?? u.Username, u.AvatarUrl,
                ActiveListings = available.Count(p => p.SellerId == u.Id),
                ProductId = available.Where(p => p.SellerId == u.Id).OrderByDescending(p => p.CreatedAt)
                    .Select(p => p.Id).First()
            }).ToListAsync(ct);
        var results = await db.Orders.AsNoTracking()
            .Where(o => o.Status != OrderStatus.Cancelled && o.Product.AuctionType == ProductAuctionType.Timed &&
                o.Product.Status == ProductStatus.Completed && o.Product.WinnerId != null)
            .OrderByDescending(o => o.CreatedAt).ThenByDescending(o => o.Id).Take(4)
            .Select(o => new
            {
                Id = o.ProductId, Name = o.ProductNameSnapshot ?? o.Product.Name,
                o.Product.ImageUrl, o.FinalPrice, ClosedAt = o.Product.EndTime
            }).ToListAsync(ct);
        var newlyListed = await available.OrderByDescending(p => p.CreatedAt).ThenByDescending(p => p.Id)
            .Take(4).Select(p => new
            {
                p.Id, p.Name, p.ImageUrl, Category = p.CategoryRef == null ? null : p.CategoryRef.Name, p.CurrentPrice, p.StartingPrice,
                Status = p.Status.ToString(), p.StartTime, p.EndTime, BidCount = p.Bids.Count
            }).ToListAsync(ct);
        return Ok(new
        {
            Stats = new
            {
                Members = await db.Users.CountAsync(u => u.IsActive && u.Role == "User", ct),
                PublishedAuctions = await db.Products.CountAsync(p => p.Status != ProductStatus.Draft, ct),
                DeliveredOrders = await db.Orders.CountAsync(o => o.Status == OrderStatus.Delivered, ct)
            },
            Categories = categories, Sellers = sellers, Results = results, NewlyListed = newlyListed
        });
    }
}
