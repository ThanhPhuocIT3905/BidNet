using BidNet.DTOs;

namespace BidNet.Services;

/// <summary>Uses the same verified answers for customer chat and staff drafts without a model dependency.</summary>
public static class SupportAiEngine
{
    public static AiSuggestResponse Respond(AiSuggestDto dto)
    {
        var plan = SupportKnowledge.Resolve(dto.Message, dto.PageContext,
            dto.History?.Where(t => t.Role.Equals("user", StringComparison.OrdinalIgnoreCase)).Select(t => t.Text));
        return FromPlan(plan, dto.PageContext);
    }

    public static AiSuggestResponse FromPlan(SupportAnswerPlan plan, string? context = null)
    {
        var quickReplies = plan.Topic switch
        {
            "live-request" => new[] { "Điều kiện gửi yêu cầu Live?", "Cách xác nhận điều kiện Live?", "Gặp nhân viên hỗ trợ" },
            "payment" or "orders" or "shipping" => ["Cách thanh toán demo?", "Cách cập nhật địa chỉ nhận hàng?", "Gặp nhân viên hỗ trợ"],
            "product" or "images" => ["Cách đăng sản phẩm?", "Điều kiện sửa sản phẩm?", "Cách gửi yêu cầu Live?"],
            "account" or "password" or "security" => ["Cách đổi mật khẩu?", "Tài khoản bị khóa", "Gặp nhân viên hỗ trợ"],
            _ when context?.Contains("live", StringComparison.OrdinalIgnoreCase) == true =>
                ["Cách gửi yêu cầu Live?", "Cách tham gia phòng Live?", "Gặp nhân viên hỗ trợ"],
            _ => ["Auctora hoạt động thế nào?", "Làm sao để tham gia đấu giá?", "Cách gửi yêu cầu Live?"]
        };
        return new AiSuggestResponse(plan.Answer, plan.Source, quickReplies,
            plan.NeedsCaseData || plan.Topic == "unknown" ? 0.5 : 1, true);
    }

    public static FaqTopicResponse GetFaq(string? topic) => new(SupportKnowledge.Faq(topic).Take(8).ToArray());
}

public record AiSuggestResponse(string Answer, string? Source, string[] QuickReplies, double Confidence, bool CanEscalate,
    string Provider = "knowledge", string? Notice = null);
public record FaqItem(string Title, string Body, string? Link);
public record FaqTopicResponse(FaqItem[] Items);
