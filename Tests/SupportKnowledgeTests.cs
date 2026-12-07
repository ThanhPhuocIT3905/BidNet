using BidNet.DTOs;
using BidNet.Services;
using Xunit;

namespace BidNet.Tests;

public class SupportKnowledgeTests
{
    [Theory]
    [InlineData("Tôi cần làm gì để gửi yêu cầu live về sản phẩm?", "guidance", "live-request")]
    [InlineData("tôi có những sản phẩm nào có thể live trực tiếp được?", "eligible-products", "live-request")]
    [InlineData("san pham cua minh co the live duoc khong", "eligible-products", "live-request")]
    [InlineData("toi muon yeu cau live huong dan giup toi", "guidance", "live-request")]
    [InlineData("Điều kiện gửi yêu cầu Live?", "eligibility", "live-request")]
    [InlineData("Gửi yêu cầu live báo lỗi không gửi được", "incident", "live-request")]
    [InlineData("Yêu cầu live của tôi đang đến đâu?", "status", "live-request")]
    [InlineData("Cách tham gia phòng Live?", "guidance", "live-room")]
    [InlineData("Cách thanh toán demo?", "guidance", "payment")]
    [InlineData("Tôi không thanh toán được đơn hàng", "incident", "payment")]
    [InlineData("Chính sách giao hàng?", "policy", "shipping")]
    [InlineData("Phí sự kiện live bao nhiêu?", "guidance", "fees")]
    [InlineData("Phiên không đặt được giá", "incident", "bidding")]
    [InlineData("Làm sao để đăng bán?", "guidance", "product")]
    [InlineData("Cách tải ảnh sản phẩm?", "guidance", "images")]
    [InlineData("Cách đổi mật khẩu?", "guidance", "password")]
    [InlineData("Tài khoản bị hack", "security", "security")]
    [InlineData("Tôi không đăng nhập được", "incident", "account")]
    [InlineData("Đơn hàng của tôi đang ở trạng thái nào?", "status", "orders")]
    [InlineData("Khiếu nại hàng giả trong đơn hàng", "complaint", "orders")]
    [InlineData("Giúp tôi hủy phiên", "action", "cancel")]
    [InlineData("Tại sao chưa nhận được thông báo?", "incident", "notifications")]
    [InlineData("Làm sao xem lịch sử xem?", "guidance", "favorites")]
    [InlineData("Gặp nhân viên hỗ trợ", "handoff", "support")]
    [InlineData("Nhân viên có phản hồi trong bao lâu?", "guidance", "support")]
    [InlineData("Auctora hoạt động thế nào?", "guidance", "platform")]
    [InlineData("Tôi muốn góp ý một tính năng", "feedback", "support")]
    [InlineData("Hôm nay nấu món gì?", "clarification", "unknown")]
    public void RoutesQuestionToSupportedIntentAndTopic(string message, string intent, string topic)
    {
        var plan = SupportKnowledge.Resolve(message);
        Assert.Equal(intent, plan.Intent);
        Assert.Equal(topic, plan.Topic);
        Assert.InRange(plan.Answer.Length, 1, 2000);
    }

    [Fact]
    public void FollowUp_UsesPreviousCustomerTopic()
    {
        var dto = new AiSuggestDto("home", null, "Vậy điều kiện được phép là gì?",
            History: [new("user", "Cách gửi yêu cầu Live?")]);
        var reply = SupportAiEngine.Respond(dto);
        Assert.Equal("#/my-live-requests", reply.Source);
        Assert.Contains("chưa có lượt đặt", reply.Answer);
    }

    [Fact]
    public void FaqAndChat_DoNotInventApprovalDelaysOrUniversalFreeFees()
    {
        var faq = SupportAiEngine.GetFaq(null);
        Assert.True(faq.Items.Length > 0);
        var answer = string.Join(" ", faq.Items.Select(i => i.Body)).ToLowerInvariant();
        Assert.DoesNotContain("24 giờ", answer);
        Assert.DoesNotContain("không thu phí", answer);
        Assert.DoesNotContain("sản phẩm sẽ chờ admin duyệt", answer);
    }
}

