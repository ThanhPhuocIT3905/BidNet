using System.Globalization;
using System.Text;

namespace BidNet.Services;

public record SupportAnswerPlan(string Intent, string Topic, string Answer, string? Source, bool NeedsCaseData);

/// <summary>Verified workflow facts shared by customer chat, staff drafts and FAQ.</summary>
public static class SupportKnowledge
{
    private record Topic(string Key, string Title, string Link, string[] Terms, string Guide, string Rules, string Evidence);
    private static readonly Topic[] Topics =
    [
        new("security", "Bảo mật và quyền riêng tư", "#/policies/chinh-sach-bao-mat",
            ["bảo mật", "bị hack", "bị lộ", "lừa đảo", "otp", "token", "quyền riêng tư", "dữ liệu cá nhân"],
            "Không chia sẻ mật khẩu, OTP hoặc token trong hội thoại. Nếu nghi tài khoản bị xâm nhập, đổi mật khẩu trong Hồ sơ khi còn truy cập được và liên hệ nhân viên hỗ trợ. Nếu mất quyền truy cập, dùng trang Liên hệ để yêu cầu xác minh.",
            "Nhân viên cần xác minh yêu cầu trước khi xử lý tài khoản. Trợ lý không thay đổi quyền, khóa/mở tài khoản hoặc xóa dữ liệu cá nhân.",
            "Thời điểm xảy ra sự việc và mô tả hành vi bất thường; không gửi mật khẩu, OTP hay token."),
        new("password", "Mật khẩu", "#/profile",
            ["mật khẩu", "password"],
            "Mở Hồ sơ, chọn chức năng đổi mật khẩu, nhập mật khẩu hiện tại và mật khẩu mới theo yêu cầu hiển thị. Nếu quên mật khẩu hiện tại hoặc không đăng nhập được, liên hệ nhân viên để được xác minh và hướng dẫn.",
            "Không nhập mật khẩu vào chat. Trợ lý không thể đọc hoặc đặt lại mật khẩu thay bạn.",
            "Bạn còn đăng nhập được không và thông báo lỗi đã che thông tin nhạy cảm."),
        new("fees", "Phí và số tiền thanh toán", "#/policies",
            ["phí", "hoa hồng", "phụ phí", "chi phí", "số tiền phải trả"],
            "Kiểm tra điều kiện và các khoản phí hiển thị trong chi tiết sự kiện hoặc đơn hàng trước khi xác nhận. Sự kiện Live có cấu hình phí người mua riêng.",
            "Không có một mức phí cố định cho mọi sự kiện. Khi chưa có mã sự kiện hoặc đơn hàng, trợ lý chưa thể xác nhận số tiền cụ thể.",
            "Mã sự kiện hoặc mã đơn cần đối chiếu cùng khoản phí bạn muốn hỏi."),
        new("live-request", "Gửi sản phẩm đấu giá trực tiếp", "#/my-live-requests",
            ["yêu cầu live", "gửi sản phẩm vào", "đề xuất live", "yêu cầu đấu giá trực tiếp", "live về sản phẩm", "live sản phẩm"],
            "1. Mở **Yêu cầu đấu giá trực tiếp** và bấm **+ Gửi yêu cầu**.\n2. Chọn sản phẩm đủ điều kiện của bạn. Nếu chưa có, vào **Sản phẩm của tôi**, đăng thông tin và lưu **bản nháp** rồi quay lại.\n3. Điền **giá khởi điểm đề xuất**, **bước giá đề xuất**; có thể thêm giá dự trữ, sự kiện mong muốn và ghi chú.\n4. Đọc điều kiện, tích **xác nhận đồng ý** rồi gửi.\n5. Theo dõi tại mục này; bổ sung hồ sơ hoặc xác nhận điều kiện mới khi được yêu cầu trước khi bộ phận tổ chức xếp lô.",
            "Có thể chọn bản nháp, phiên đã hủy hoặc phiên chưa bắt đầu đủ điều kiện. Sản phẩm phải thuộc bạn, chưa có lượt đặt/đơn hàng và không nằm trong luồng Live đang xử lý. Gửi yêu cầu không có nghĩa là đã được duyệt hoặc đã lên lịch.",
            "Mã sản phẩm hoặc mã yêu cầu Live và trạng thái đang hiển thị."),
        new("live-room", "Tham gia phòng đấu giá trực tiếp", "#/live-auctions",
            ["phòng live", "phòng đấu giá", "vào live", "tham gia live", "đấu giá trực tiếp", "livestream", "lô đấu giá", "sự kiện live", "lịch đấu giá", "lịch live"],
            "Mở **Đấu giá trực tiếp**, chọn sự kiện, xem lịch và danh sách lô. Đăng nhập tài khoản thành viên, đăng ký tham gia khi sự kiện còn mở đăng ký và xem trạng thái đăng ký. Vào phòng LIVE, chọn lô đang nhận giá và dùng mức tối thiểu/bước giá đang hiển thị.",
            "Chỉ đặt giá khi sự kiện và lô đang cho phép. Khi tạm dừng, đóng lô hoặc mất kết nối, chờ trạng thái cập nhật. Người bán không tự đặt giá cho lô của mình.",
            "Mã sự kiện, mã lô, trạng thái đăng ký và thông báo hiển thị."),
        new("payment", "Thanh toán đơn hàng", "#/orders",
            ["thanh toán", "momo", "chuyển khoản", "đã trả tiền", "payment"],
            "Mở **Đơn hàng**, chọn đơn bạn thắng, xem thông tin người nhận và chức năng thanh toán. Hệ thống hỗ trợ **BANK_TRANSFER_DEMO** và **MOMO_DEMO**. Sau khi xác nhận, kiểm tra trạng thái thanh toán và lịch sử đơn.",
            "Đây là thanh toán mô phỏng của đồ án. Chỉ người mua của đơn được thanh toán qua chức năng này. Không gửi thông tin thẻ, OTP hoặc chuyển tiền thật theo lời nhắn trong chat.",
            "Mã đơn, phương thức demo đã chọn và thông báo kết quả. Không thử thanh toán lặp lại khi chưa kiểm tra trạng thái."),
        new("shipping", "Giao nhận và địa chỉ", "#/orders",
            ["giao hàng", "vận chuyển", "địa chỉ", "nhận hàng", "người nhận"],
            "Mở **Đơn hàng**, chọn đơn và cập nhật thông tin người nhận qua biểu mẫu của đơn. Người bán xác nhận đã giao theo các thao tác được hệ thống cho phép.",
            "Chỉ người mua được đổi địa chỉ nhận hàng. Đơn đã giao hoặc đã hủy không sửa địa chỉ được. Chưa có dữ liệu theo dõi vận chuyển thì trợ lý không thể hứa ngày giao hoặc xác nhận hàng đang ở đâu.",
            "Mã đơn và nội dung cần kiểm tra; nhập địa chỉ/số điện thoại trong biểu mẫu của đơn thay vì chat."),
        new("cancel", "Hủy, xóa và hoàn tiền", "#/my-products",
            ["hủy", "xoá", "xóa", "hoàn tiền", "refund"],
            "Vào **Sản phẩm của tôi** hoặc **Đơn hàng**, mở mục cần xử lý và xem các thao tác đang được phép. Khi hủy, nhập lý do. Phiên đang diễn ra đã có lượt đặt cần nhân viên xem xét. Yêu cầu Live đang xử lý cần được xử lý hoặc rút đúng luồng.",
            "Không xóa sản phẩm đã có lịch sử đặt giá hoặc yêu cầu Live. Đơn chỉ chuyển trạng thái theo quy tắc hệ thống. Trợ lý không tự hủy, xóa hay hoàn tiền và không cam kết khoản hoàn khi chưa kiểm tra.",
            "Mã phiên, đơn hoặc yêu cầu Live, trạng thái hiện tại và lý do đề nghị."),
        new("images", "Ảnh sản phẩm", "#/my-products",
            ["ảnh", "hình ảnh", "upload", "tải hình"],
            "Mở đăng mới hoặc chỉnh sửa sản phẩm, vào bước **Hình ảnh**, chọn ảnh từ thiết bị và kiểm tra ảnh xem trước. Dùng JPEG, PNG, WebP hoặc GIF, mỗi ảnh tối đa **5 MB**.",
            "Chỉ chủ sản phẩm được quản lý ảnh. Hệ thống hạn chế đổi ảnh khi phiên đã bắt đầu hoặc đã có lượt giá. Ảnh rỗng, sai định dạng hoặc quá lớn sẽ bị từ chối.",
            "Mã sản phẩm, loại ảnh, dung lượng và thông báo lỗi; không gửi giấy tờ hoặc ảnh chứa thông tin bí mật."),
        new("results", "Kết quả và người thắng", "#/my-bids",
            ["kết quả", "người thắng", "giá chốt", "trúng đấu giá", "tôi thắng", "ai thắng"],
            "Mở chi tiết phiên để xem trạng thái kết thúc, giá và người thắng nếu có. Trong **Đấu giá của tôi**, xem kết quả các phiên bạn đã tham gia. Khi có đơn được tạo, xem tiếp ở **Đơn hàng**.",
            "Phiên kết thúc chưa chắc có người thắng. Với Live, kết quả có thể còn chờ người điều hành xác nhận. Trợ lý không công bố người thắng khi chưa có dữ liệu đã xác minh.",
            "Mã phiên hoặc mã sự kiện/lô bạn muốn tra cứu."),
        new("bidding", "Đặt giá và bước giá", "#/auctions",
            ["đặt giá", "bước giá", "giá khởi điểm", "giá tối thiểu", "không đặt được giá", "ra giá", "trả giá", "tham gia đấu giá", "đấu giá kết thúc"],
            "Đăng nhập tài khoản thành viên, mở phiên đang nhận giá và xem **giá tối thiểu**, **bước giá**, thời gian kết thúc. Nhập mức giá hợp lệ rồi xác nhận. Theo dõi lịch sử đặt giá để biết lượt của bạn đã được ghi nhận chưa.",
            "Lượt đầu có thể bằng giá khởi điểm; sau đó giá tối thiểu bằng giá hiện tại cộng bước giá. Giá phải là số nguyên VND và tăng đúng bội số bước giá tính từ mức tối thiểu. Người bán không tự đặt cho sản phẩm của mình; Admin không tham gia đặt giá. Khi báo tranh chấp giá, tải mức giá mới trước khi đặt lại.",
            "Mã phiên, mức tối thiểu/bước giá đang hiển thị và thông báo lỗi."),
        new("product", "Đăng bán và quản lý sản phẩm", "#/my-products",
            ["đăng bán", "đăng sản phẩm", "sửa sản phẩm", "chỉnh sửa sản phẩm", "bản nháp", "niêm yết", "kiểm duyệt", "chưa được duyệt", "chưa duyệt"],
            "Bấm **Đăng sản phẩm** để mở biểu mẫu 4 bước: **Thông tin → Hình ảnh → Đấu giá → Xác nhận**. Chuẩn bị mô tả, ảnh, giá khởi điểm và thời gian. Bạn có thể lưu bản nháp hoặc xác nhận đăng; theo dõi ở **Sản phẩm của tôi**.",
            "Chỉ chủ sản phẩm được sửa. Bản nháp hoặc phiên chưa bắt đầu, chưa có lượt giá mới sửa được theo điều kiện backend. Phiên thường không có bước duyệt Admin chung; xét duyệt được áp dụng cho yêu cầu Live.",
            "Mã sản phẩm, bước đang thực hiện và thông báo hiển thị."),
        new("orders", "Đơn hàng", "#/orders",
            ["đơn hàng", "mã đơn", "đơn mua", "đơn bán", "đơn của tôi"],
            "Mở **Đơn hàng**, chọn đơn mua hoặc đơn bán để xem trạng thái, thông tin nhận hàng, thanh toán và lịch sử xử lý.",
            "Chỉ người mua, người bán hoặc Admin có quyền được xem đơn. Trạng thái gồm Chờ xử lý, Đã thanh toán, Đã giao và Đã hủy. Trợ lý cần dữ liệu của đúng đơn để xác nhận trạng thái cá nhân.",
            "Mã đơn cần kiểm tra và thao tác bạn muốn thực hiện."),
        new("notifications", "Thông báo", "#/notifications",
            ["thông báo", "bị vượt giá", "notification"],
            "Mở **Thông báo** trong tài khoản để xem cập nhật lượt đặt giá, kết quả phiên, đơn hàng và hỗ trợ. Có thể đánh dấu từng thông báo hoặc tất cả là đã đọc.",
            "Thông báo phản ánh sự kiện tại thời điểm gửi. Hãy mở phiên hoặc đơn để xem trạng thái hiện tại. Nếu realtime gián đoạn, tải lại trang để lấy dữ liệu mới.",
            "Loại thông báo, thời điểm và mã phiên/đơn liên quan nếu có."),
        new("favorites", "Yêu thích và lịch sử xem", "#/favorites",
            ["yêu thích", "theo dõi", "đã xem", "lịch sử xem", "đề xuất"],
            "Bấm biểu tượng trái tim trên sản phẩm để thêm hoặc bỏ yêu thích. Mở **Yêu thích** để xem lại. Lịch sử xem nằm ở trang chủ và có nút xóa.",
            "Yêu thích và lịch sử xem được lưu trên thiết bị/trình duyệt hiện tại. Đổi thiết bị hoặc xóa dữ liệu trình duyệt có thể làm danh sách khác đi. Thêm yêu thích không phải là đặt giá.",
            "Trang đang dùng và sản phẩm bạn muốn theo dõi."),
        new("account", "Đăng nhập và hồ sơ", "#/profile",
            ["tài khoản", "đăng nhập", "đăng ký", "hồ sơ", "avatar", "ảnh đại diện", "email", "quyền admin", "vai trò"],
            "Dùng nút **Đăng ký** để tạo tài khoản thành viên hoặc **Đăng nhập** bằng tên đăng nhập/email. Trong **Hồ sơ**, cập nhật những trường và ảnh đại diện được biểu mẫu cho phép.",
            "Vai trò và trạng thái hoạt động do Admin quản lý. Hồ sơ hiện không hỗ trợ tự đổi tên đăng nhập/email. Tài khoản bị khóa cần xác minh; trợ lý không tự kết luận lý do khóa.",
            "Thao tác đang thực hiện và thông báo đã che thông tin nhạy cảm; không cung cấp mật khẩu."),
        new("support", "Liên hệ và tiến độ hỗ trợ", "#/support",
            ["hỗ trợ", "liên hệ", "yêu cầu", "phản hồi", "bao lâu", "nhân viên"],
            "Trong hộp hỗ trợ, chọn **Nhân viên hỗ trợ** hoặc **Gặp nhân viên**, đăng nhập và tạo yêu cầu với chủ đề, mô tả. Xem phản hồi và tiến độ ở lịch sử yêu cầu hoặc **Liên hệ**.",
            "Gửi câu hỏi không đồng nghĩa đã xử lý xong. Không có thời hạn phản hồi cố định được xác nhận để trợ lý hứa. Tiếp tục gửi thông tin trong cùng yêu cầu giúp nhân viên đối chiếu.",
            "Mã yêu cầu và nội dung bạn đang chờ phản hồi."),
        new("platform", "Auctora hoạt động thế nào?", "#/guides",
            ["hoạt động thế nào", "auctora là gì", "có chức năng", "khác nhau", "tổng quan"],
            "Auctora có phiên đấu giá thường theo thời gian và sự kiện Live gồm nhiều lô do người điều hành tổ chức. Thành viên đăng bán, tham gia đặt giá và theo dõi đơn hàng. Admin quản lý phiên, yêu cầu Live, tài khoản và hỗ trợ.",
            "Chọn đúng loại phiên trước khi tham gia. Phiên thường dùng trang sản phẩm, còn Live dùng phòng đấu giá và trạng thái lô.",
            "Bạn muốn tìm hiểu việc mua, bán hay tham gia Live?")
    ];

    private static string Normalize(string value)
    {
        var text = value.ToLowerInvariant().Replace('đ', 'd').Normalize(NormalizationForm.FormD);
        var plain = new string(text.Where(c => CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark).ToArray());
        return System.Text.RegularExpressions.Regex.Replace(
            new string(plain.Select(c => char.IsLetterOrDigit(c) ? c : ' ').ToArray()), @"\s+", " ").Trim();
    }

    private static bool Has(string text, params string[] values) => values.Any(v => (" " + text + " ").Contains(" " + Normalize(v) + " "));
    private static Topic? FindTopic(string text) =>
        Has(text, "sản phẩm", "san pham") && Has(text, "live", "trực tiếp")
            ? Topics.First(t => t.Key == "live-request")
            : Topics.FirstOrDefault(t => Has(text, t.Terms));

    public static SupportAnswerPlan Resolve(string? message, string? context = null, IEnumerable<string>? previousQuestions = null)
    {
        var text = Normalize(message?.Trim() ?? "");
        if (text.Length == 0 || text is "chao" or "xin chao" or "hello" or "hi")
            return new("greeting", "support", "Xin chào! Auctora có thể hỗ trợ bạn về đấu giá thường, Live, đăng bán, tài khoản, đơn hàng và chính sách. Bạn muốn tìm hiểu chức năng hay cần kiểm tra sự cố nào?", null, false);
        if (text is "cam on" or "thank you" or "thanks")
            return new("feedback", "support", "Cảm ơn bạn. Nếu cần trao đổi thêm, bạn có thể tiếp tục ngay trong cuộc trò chuyện này.", null, false);
        if (Has(text, "góp ý", "đề xuất tính năng"))
            return new("feedback", "support", "Bạn có thể mô tả góp ý trong mục Liên hệ để đội ngũ Auctora tiếp nhận. Hãy nêu tính năng, tình huống sử dụng và thay đổi bạn mong muốn.", "#/contact", false);
        if (Has(text, "gặp nhân viên", "người thật", "chuyển nhân viên"))
            return new("handoff", "support", Topics.First(t => t.Key == "support").Guide, "#/support", false);
        var topic = FindTopic(text);
        if (topic == null && Has(text, "còn", "vậy", "bao lâu", "được không", "sau đó"))
            topic = (previousQuestions ?? []).Reverse().Select(q => FindTopic(Normalize(q))).FirstOrDefault(t => t != null);
        if (topic == null && Has(text, "khiếu nại", "tranh chấp", "hàng giả")) topic = Topics.First(t => t.Key == "orders");
        if (topic == null)
            return new("clarification", "unknown", "Bạn cho biết tính năng hoặc việc muốn thực hiện cụ thể hơn nhé, ví dụ gửi yêu cầu Live, đăng sản phẩm, đặt giá, tài khoản hay đơn hàng. Nếu đang gặp sự cố, gửi thông báo hiển thị đã che thông tin nhạy cảm.", "#/guides", false);

        if (topic.Key == "live-request" && Has(text, "tôi", "mình", "của em") &&
            Has(text, "sản phẩm nào", "những sản phẩm", "danh sách", "sản phẩm của tôi", "sản phẩm của mình"))
            return new("eligible-products", topic.Key,
                "Cần đăng nhập để kiểm tra sản phẩm của bạn đủ điều kiện gửi yêu cầu Live.\n" + topic.Rules,
                topic.Link, true);

        var incident = Has(text, "bị lỗi", "báo lỗi", "gặp lỗi", "thất bại", "không đặt được", "không thể đặt", "không gửi được", "không thể gửi",
            "không đăng nhập được", "không đăng ký được", "không tải được", "không thấy", "chưa thấy", "chưa nhận được", "bị khóa", "bị từ chối", "không thể thanh toán", "không thanh toán được", "không hoạt động", "mất kết nối", "error");
        var intent = Has(text, "gặp nhân viên", "người thật", "chuyển nhân viên") ? "handoff"
            : Has(text, "khiếu nại", "tranh chấp", "hàng giả", "bồi thường") ? "complaint"
            : topic.Key == "security" ? "security"
            : incident ? "incident"
            : Has(text, "trạng thái", "đến đâu", "của tôi đang", "duyệt chưa", "bao giờ duyệt", "đã nhận chưa", "xử lý chưa", "thanh toán chưa", "ai thắng", "bao giờ giao") ? "status"
            : Has(text, "điều kiện", "đủ điều kiện", "được phép", "có được", "tại sao không") ? "eligibility"
            : Has(text, "quy định", "chính sách", "quy tắc", "bắt buộc") ? "policy"
            : Has(text, "giúp tôi hủy", "hủy giúp", "xóa giúp", "đổi giúp", "hoàn tiền cho") ? "action"
            : "guidance";
        var needsData = intent is "incident" or "status" or "complaint";
        var answer = intent switch
        {
            "handoff" => Topics.First(t => t.Key == "support").Guide,
            "complaint" => "Auctora cần nhân viên xem xét nội dung khiếu nại. Vui lòng cung cấp mã đơn hoặc phiên, mô tả điểm chưa đúng và bằng chứng liên quan đã che thông tin cá nhân. Chưa thể kết luận trách nhiệm hoặc cam kết bồi thường trước khi xác minh.",
            "incident" => "Auctora chưa có đủ dữ liệu để xác định nguyên nhân cụ thể. Bạn có thể kiểm tra các điều kiện sau:\n" + topic.Rules + "\n\nĐể đối chiếu, vui lòng cho biết: " + topic.Evidence + "\nNếu có, gửi thông báo lỗi đã che thông tin nhạy cảm.",
            "status" => "Để xem trạng thái cá nhân, mở mục liên quan trong tài khoản. Trợ lý cần dữ liệu của đúng yêu cầu trước khi xác nhận.\n" + topic.Evidence,
            "eligibility" or "policy" => topic.Rules + "\n\n" + topic.Guide,
            "action" => "Bạn có thể thực hiện qua thao tác của hệ thống theo hướng dẫn dưới đây. Trợ lý chưa thực hiện thay đổi nào.\n" + topic.Guide + "\n\n" + topic.Rules,
            _ => topic.Guide + "\n\n" + topic.Rules
        };
        return new(intent, topic.Key, answer, intent == "complaint" ? "#/support" : topic.Link, needsData);
    }

    public static string Prompt(SupportAnswerPlan plan)
    {
        var topic = Topics.FirstOrDefault(t => t.Key == plan.Topic);
        return $"Loại yêu cầu: {plan.Intent}. Chủ đề: {plan.Topic}.\n" +
            (topic == null
                ? "Bộ từ khóa chưa xác định được chủ đề; hãy tự hiểu ý định từ câu hỏi và lịch sử, không lặp lại câu mẫu yêu cầu nói rõ. Kiến thức hệ thống:\n" +
                  string.Join("\n", Topics.Select(t => $"{t.Title}: {t.Guide} {t.Rules}"))
                : $"Hướng dẫn đã kiểm chứng: {topic.Guide}\nĐiều kiện và quy định: {topic.Rules}\nChỉ hỏi nếu cần đối chiếu: {topic.Evidence}") +
            "\nPhần phân loại và chỉ dẫn trên chỉ dùng nội bộ, không trích ra câu trả lời. Hướng dẫn chung không cần mã lỗi. " +
            (plan.Intent == "eligible-products" ? "Câu hỏi này cần danh sách sản phẩm. Dùng kết quả truy vấn đã cung cấp; nếu không có sản phẩm thì nêu rõ, nếu chưa đăng nhập thì yêu cầu đăng nhập. Không hỏi mã sản phẩm hay thông báo lỗi. " : "") +
            "Tra cứu cá nhân chỉ kết luận từ dữ liệu đã xác minh. Thiếu dữ liệu thì nêu rõ phần cần kiểm tra, không tự suy ra người hỏi là Admin.";
    }

    public static IEnumerable<FaqItem> Faq(string? topic) =>
        Topics.Where(t => string.IsNullOrWhiteSpace(topic) || t.Terms.Any(term => Normalize(term).Contains(Normalize(topic)) || Normalize(topic).Contains(Normalize(term))))
            .Select(t => new FaqItem(t.Title, t.Guide + "\n\n" + t.Rules, t.Link));
}

