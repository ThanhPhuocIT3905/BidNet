using System.Net;
using System.Security.Claims;
using System.Text;
using BidNet.Data;
using BidNet.Models;
using BidNet.Services;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using Xunit;

namespace BidNet.Tests;

public class SupportDraftTests
{
    private static AppDbContext NewDatabase()
    {
        var db = new AppDbContext(new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString()).Options);
        var admin = new User { Id = 1, Username = "operator_admin", Email = "admin@example.test", Role = "Admin" };
        var member = new User { Id = 2, Username = "seller_demo", Email = "member@example.test", Role = "User" };
        db.Users.AddRange(admin, member);
        db.SupportTickets.Add(new SupportTicket
        {
            Id = 7, Requester = member, Subject = "Không thể đặt giá", PageContext = "home",
            Messages = [new SupportMessage { Author = member, Body = "Tôi không thể đặt giá." }]
        });
        db.SaveChanges();
        return db;
    }

    private static CurrentUser Current(AppDbContext db, int id) => new(
        new HttpContextAccessor
        {
            HttpContext = new DefaultHttpContext
            {
                User = new ClaimsPrincipal(new ClaimsIdentity(
                    [new Claim(ClaimTypes.NameIdentifier, id.ToString())], "Test"))
            }
        }, db);

    [Fact]
    public async Task Draft_UsesTicketRequester_InsteadOfAdminOperator()
    {
        await using var db = NewDatabase();
        var handler = new CaptureHandler();
        var factory = new Mock<IHttpClientFactory>();
        factory.Setup(f => f.CreateClient(It.IsAny<string>())).Returns(new HttpClient(handler));
        var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Gemini:ApiKey"] = "test-key", ["Gemini:Model"] = "test-model"
        }).Build();
        var service = new GeminiSupportService(config, factory.Object, db, Current(db, 1),
            NullLogger<GeminiSupportService>.Instance);

        var result = await service.SuggestTicketReplyAsync(7, default);

        Assert.Contains("seller_demo; vai trò: User", handler.Payload);
        Assert.DoesNotContain("Người dùng đang đăng nhập: operator_admin", handler.Payload);
        Assert.Contains("Không lấy quyền Admin", handler.Payload);
        Assert.DoesNotContain("Admin", result.Answer);
        Assert.Empty(await db.SupportMessages.Where(m => m.AuthorId == 1).ToListAsync());
    }

    [Fact]
    public async Task Draft_WithoutModel_ReturnsUncertainReplyWithoutInventingAccountRole()
    {
        await using var db = NewDatabase();
        var service = new GeminiSupportService(new ConfigurationBuilder().Build(),
            Mock.Of<IHttpClientFactory>(), db, Current(db, 1), NullLogger<GeminiSupportService>.Instance);
        var result = await service.SuggestTicketReplyAsync(7, default);
        Assert.Contains("chưa có đủ dữ liệu", result.Answer);
        Assert.DoesNotContain("bạn đang đăng nhập bằng tài khoản Admin", result.Answer);
        Assert.DoesNotContain("đăng xuất", result.Answer);
    }

    [Fact]
    public async Task Draft_RejectsMemberAccess()
    {
        await using var db = NewDatabase();
        var service = new GeminiSupportService(new ConfigurationBuilder().Build(),
            Mock.Of<IHttpClientFactory>(), db, Current(db, 2), NullLogger<GeminiSupportService>.Instance);
        await Assert.ThrowsAsync<ApiException>(() => service.SuggestTicketReplyAsync(7, default));
    }

    [Theory]
    [InlineData("tôi muốn yêu cầu live về sản phẩm không biết tôi cần làm gì có thể hướng dẫn về vấn đề này được không?")]
    [InlineData("Cách gửi sản phẩm vào đấu giá trực tiếp?")]
    public async Task Draft_LiveGuidance_ReturnsWorkflowWithoutRequestingErrorDetails(string message)
    {
        await using var db = NewDatabase();
        var ticket = await db.SupportTickets.SingleAsync();
        ticket.Subject = "YÊU CẦU LIVE";
        (await db.SupportMessages.SingleAsync()).Body = message;
        await db.SaveChangesAsync();
        var service = new GeminiSupportService(new ConfigurationBuilder().Build(),
            Mock.Of<IHttpClientFactory>(), db, Current(db, 1), NullLogger<GeminiSupportService>.Instance);

        var result = await service.SuggestTicketReplyAsync(7, default);

        Assert.Equal("#/my-live-requests", result.Source);
        Assert.Contains("+ Gửi yêu cầu", result.Answer);
        Assert.Contains("bản nháp", result.Answer);
        Assert.Contains("bước giá đề xuất", result.Answer);
        Assert.Contains("xác nhận đồng ý", result.Answer);
        Assert.DoesNotContain("thông báo lỗi", result.Answer);
        Assert.DoesNotContain("chưa có đủ dữ liệu", result.Answer);
    }

    [Fact]
    public async Task Draft_LiveFailure_RequestsEvidenceInsteadOfPretendingItIsOnlyGuidance()
    {
        await using var db = NewDatabase();
        (await db.SupportMessages.SingleAsync()).Body = "Hướng dẫn giúp tôi, gửi yêu cầu live báo lỗi không gửi được.";
        await db.SaveChangesAsync();
        var service = new GeminiSupportService(new ConfigurationBuilder().Build(),
            Mock.Of<IHttpClientFactory>(), db, Current(db, 1), NullLogger<GeminiSupportService>.Instance);
        var result = await service.SuggestTicketReplyAsync(7, default);
        Assert.Contains("thông báo lỗi", result.Answer);
        Assert.DoesNotContain("+ Gửi yêu cầu", result.Answer);
    }

    [Theory]
    [InlineData("Cách gửi yêu cầu Live?")]
    [InlineData("Điều kiện đăng bán sản phẩm?")]
    [InlineData("Cách thanh toán demo?")]
    [InlineData("Cách cập nhật địa chỉ nhận hàng?")]
    [InlineData("Cách đổi mật khẩu?")]
    [InlineData("Phí sự kiện live bao nhiêu?")]
    public async Task CustomerChatAndStaffDraft_UseSameVerifiedWorkflow(string message)
    {
        await using var db = NewDatabase();
        (await db.SupportMessages.SingleAsync()).Body = message;
        await db.SaveChangesAsync();
        var service = new GeminiSupportService(new ConfigurationBuilder().Build(),
            Mock.Of<IHttpClientFactory>(), db, Current(db, 1), NullLogger<GeminiSupportService>.Instance);
        var chat = await service.SuggestAsync(new BidNet.DTOs.AiSuggestDto("home", null, message), default);
        var draft = await service.SuggestTicketReplyAsync(7, default);
        Assert.Equal(chat.Answer, draft.Answer);
        Assert.Equal(chat.Source, draft.Source);
    }

    [Theory]
    [InlineData("tôi có những sản phẩm nào có thể live trực tiếp được?")]
    [InlineData("Cách gửi yêu cầu Live?")]
    [InlineData("Có thể giới thiệu chức năng tổ chức bán theo lô cho mình không?")]
    public async Task ConfiguredModel_IsCalledEvenWhenQuestionIsGuidanceOrUnknown(string message)
    {
        await using var db = NewDatabase();
        var handler = new CaptureHandler();
        var factory = new Mock<IHttpClientFactory>();
        factory.Setup(f => f.CreateClient(It.IsAny<string>())).Returns(new HttpClient(handler));
        var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Gemini:ApiKey"] = "test-key", ["Gemini:Model"] = "test-model", ["Auction:MinBidIncrement"] = "1000"
        }).Build();
        var service = new GeminiSupportService(config, factory.Object, db, Current(db, 2), NullLogger<GeminiSupportService>.Instance);
        var result = await service.SuggestAsync(new("home", null, message), default);
        Assert.Equal("gemini", result.Provider);
        Assert.Contains(message, handler.Payload);
        Assert.Null(result.Notice);
    }

    [Fact]
    public async Task Inventory_IsScopedToCustomer_AndStaffUsesSameCustomersInventory()
    {
        await using var db = NewDatabase();
        db.Products.AddRange(
            new Product { Id = 101, Name = "Eligible watch", SellerId = 2, Status = ProductStatus.Draft },
            new Product { Id = 102, Name = "Other sellers private item", SellerId = 1, Status = ProductStatus.Draft },
            new Product { Id = 103, Name = "Already bidding", SellerId = 2, Status = ProductStatus.Draft },
            new Product { Id = 104, Name = "Already requested", SellerId = 2, Status = ProductStatus.Draft });
        db.Bids.Add(new Bid { ProductId = 103, UserId = 1, Amount = 1000 });
        db.LiveAuctionRequests.Add(new LiveAuctionRequest { ProductId = 104, SellerId = 2 });
        const string message = "tôi có những sản phẩm nào có thể live trực tiếp được?";
        (await db.SupportMessages.SingleAsync()).Body = message;
        await db.SaveChangesAsync();
        var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        { ["Auction:MinBidIncrement"] = "1000" }).Build();
        GeminiSupportService Service(int id) => new(config, Mock.Of<IHttpClientFactory>(), db, Current(db, id), NullLogger<GeminiSupportService>.Instance);
        var customer = await Service(2).SuggestAsync(new("home", null, message), default);
        var staff = await Service(1).SuggestTicketReplyAsync(7, default);
        var guest = await Service(999).SuggestAsync(new("home", null, message), default);
        Assert.Equal(customer.Answer, staff.Answer);
        Assert.Contains("#101: Eligible watch", customer.Answer);
        Assert.DoesNotContain("Other sellers", customer.Answer);
        Assert.DoesNotContain("Already", customer.Answer);
        Assert.DoesNotContain("Eligible watch", guest.Answer);
        Assert.Contains("đăng nhập", guest.Answer);
        Assert.Equal("database", customer.Provider);
        Assert.NotNull(customer.Notice);
    }

    [Fact]
    public async Task ProviderFailure_IsReportedInsteadOfSilentlyMasqueradingAsAi()
    {
        await using var db = NewDatabase();
        var factory = new Mock<IHttpClientFactory>();
        factory.Setup(f => f.CreateClient(It.IsAny<string>())).Returns(() => new HttpClient(new FailureHandler()));
        var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        { ["Gemini:ApiKey"] = "test-key" }).Build();
        var service = new GeminiSupportService(config, factory.Object, db, Current(db, 2), NullLogger<GeminiSupportService>.Instance);
        var result = await service.SuggestAsync(new("home", null, "Cách gửi yêu cầu Live?"), default);
        Assert.NotEqual("gemini", result.Provider);
        Assert.Contains("tạm thời không phản hồi", result.Notice);
        Assert.Contains("+ Gửi yêu cầu", result.Answer);
    }

    private sealed class FailureHandler : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct) =>
            Task.FromResult(new HttpResponseMessage(HttpStatusCode.ServiceUnavailable));
    }

    private sealed class CaptureHandler : HttpMessageHandler
    {
        public string Payload { get; private set; } = "";
        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
        {
            // Decode JSON to inspect the actual Vietnamese prompt text.
            var payload = await request.Content!.ReadAsStringAsync(ct);
            using var json = System.Text.Json.JsonDocument.Parse(payload);
            Payload = json.RootElement.GetProperty("contents")[0].GetProperty("parts")[0].GetProperty("text").GetString()
                + json.RootElement.GetProperty("system_instruction").GetProperty("parts")[0].GetProperty("text").GetString();
            return new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent("""{"candidates":[{"content":{"parts":[{"text":"Chào bạn, chúng tôi cần thêm thông báo lỗi để kiểm tra."}]}}]}""",
                    Encoding.UTF8, "application/json")
            };
        }
    }
}

