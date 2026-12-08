SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
SET NOCOUNT ON;

DECLARE @now DATETIME2 = GETUTCDATE();
DECLARE @adminId INT = (SELECT TOP 1 Id FROM Users WHERE Role = 'Admin' ORDER BY Id);
DECLARE @sellerId INT = COALESCE(
    (SELECT TOP 1 Id FROM Users WHERE Username = 'swagger_seller'),
    (SELECT TOP 1 Id FROM Users WHERE Role = 'User' ORDER BY Id)
);
DECLARE @techCatId INT = (SELECT TOP 1 Id FROM Categories WHERE Name LIKE N'%Công nghệ%' OR Name LIKE N'%Điện tử%');
DECLARE @watchCatId INT = (SELECT TOP 1 Id FROM Categories WHERE Name LIKE N'%Đồng hồ%');

IF @adminId IS NULL OR @sellerId IS NULL
BEGIN
    RAISERROR(N'Thiếu tài khoản Admin hoặc Seller để seed Live Auction.', 16, 1);
    RETURN;
END

/* 1. Tạo 4 sản phẩm dành riêng cho Live Auction (nếu chưa có) */
DECLARE @p1 INT = (SELECT TOP 1 Id FROM Products WHERE Name = N'MacBook Air M3 15" 16GB/512GB — Live Lot');
IF @p1 IS NULL
BEGIN
    INSERT INTO Products (Name, Description, StartingPrice, CurrentPrice, StartTime, EndTime, Status, AuctionType, SellerId, ImageUrl, Category, CategoryId, CreatedAt, UpdatedAt)
    VALUES (
        N'MacBook Air M3 15" 16GB/512GB — Live Lot',
        N'Máy nguyên seal chính hãng Apple VN, bảo hành 12 tháng. Đấu giá trực tiếp có điều hành viên.',
        24000000, 24000000, @now, DATEADD(DAY, 7, @now),
        0, 1, @sellerId, N'/images/products/macbook-air-m3.webp', N'Đồ điện tử & Công nghệ', @techCatId, @now, @now
    );
    SET @p1 = SCOPE_IDENTITY();
END

DECLARE @p2 INT = (SELECT TOP 1 Id FROM Products WHERE Name = N'Đồng hồ Seiko Presage Cocktail SRPB43 — Live Lot');
IF @p2 IS NULL
BEGIN
    INSERT INTO Products (Name, Description, StartingPrice, CurrentPrice, StartTime, EndTime, Status, AuctionType, SellerId, ImageUrl, Category, CategoryId, CreatedAt, UpdatedAt)
    VALUES (
        N'Đồng hồ Seiko Presage Cocktail SRPB43 — Live Lot',
        N'Seiko Presage mặt xanh băng cơ tự động 4R35, đầy đủ hộp sổ thẻ.',
        7500000, 7500000, @now, DATEADD(DAY, 7, @now),
        3, 1, @sellerId, N'/images/products/seiko-srpb43.webp', N'Đồng hồ & Trang sức', @watchCatId, @now, @now
    );
    SET @p2 = SCOPE_IDENTITY();
END

DECLARE @p3 INT = (SELECT TOP 1 Id FROM Products WHERE Name = N'Máy ảnh Fujifilm X-T30 II Kit 15-45mm — Live Lot');
IF @p3 IS NULL
BEGIN
    INSERT INTO Products (Name, Description, StartingPrice, CurrentPrice, StartTime, EndTime, Status, AuctionType, SellerId, ImageUrl, Category, CategoryId, CreatedAt, UpdatedAt)
    VALUES (
        N'Máy ảnh Fujifilm X-T30 II Kit 15-45mm — Live Lot',
        N'Fujifilm X-T30 II màu bạc kèm ống kính XC 15-45mm, dưới 1.500 shot.',
        18500000, 18500000, DATEADD(DAY, 2, @now), DATEADD(DAY, 5, @now),
        3, 1, @sellerId, N'/images/products/fujifilm-xt30-ii.webp', N'Đồ điện tử & Công nghệ', @techCatId, @now, @now
    );
    SET @p3 = SCOPE_IDENTITY();
END

DECLARE @p4 INT = (SELECT TOP 1 Id FROM Products WHERE Name = N'Tai nghe Sony WH-1000XM5 Chính Hãng — Live Lot');
IF @p4 IS NULL
BEGIN
    INSERT INTO Products (Name, Description, StartingPrice, CurrentPrice, StartTime, EndTime, Status, AuctionType, SellerId, ImageUrl, Category, CategoryId, CreatedAt, UpdatedAt)
    VALUES (
        N'Tai nghe Sony WH-1000XM5 Chính Hãng — Live Lot',
        N'Tai nghe chống ồn chủ động đầu bảng của Sony, fullbox kèm hộp đựng zin.',
        5200000, 5200000, DATEADD(DAY, 2, @now), DATEADD(DAY, 5, @now),
        3, 1, @sellerId, N'/images/products/sony-wh-1000xm5.webp', N'Đồ điện tử & Công nghệ', @techCatId, @now, @now
    );
    SET @p4 = SCOPE_IDENTITY();
END

/* 2. Sự kiện 1: ĐANG LIVE (Status = 2) */
DECLARE @ev1 INT = (SELECT TOP 1 Id FROM LiveEvents WHERE Code = N'LIVE-2026-01');
IF @ev1 IS NULL
BEGIN
    INSERT INTO LiveEvents (
        Code, Title, Description, BannerUrl, Status,
        ScheduledStartAt, ScheduledEndAt, StartedAt, EndedAt,
        RegistrationOpen, BuyerPremiumRate, CurrentLotId, CreatedById,
        CreatedAt, UpdatedAt,
        AllowLateLotAddition, AutoCloseLots, AutoCompleteEvent, AutoExtensionEnabled,
        AutoOpenFirstLot, AutoOpenNextLot, AutoStartEvent,
        DefaultLotDurationSeconds, ExtensionSeconds, ExtensionTriggerSeconds,
        InterLotDelaySeconds, MaxExtensions, NextLotOpenAt, OperationMode, PausedAt
    )
    VALUES (
        N'LIVE-2026-01',
        N'Phiên Đấu Giá Công Nghệ & Đồng Hồ Đặc Biệt',
        N'Sự kiện đấu giá trực tiếp cuối năm với các lô công nghệ & đồng hồ tuyển chọn, đặt giá theo thời gian thực cùng điều hành viên Auctora.',
        N'/images/products/macbook-air-m3.webp',
        2, /* Live */
        DATEADD(MINUTE, -30, @now),
        DATEADD(HOUR, 6, @now),
        DATEADD(MINUTE, -30, @now),
        NULL,
        1, 0.00, NULL, @adminId,
        @now, @now,
        1, 0, 0, 1,
        0, 0, 0,
        300, 30, 15,
        10, 5, NULL, 0 /* Manual */, NULL
    );
    SET @ev1 = SCOPE_IDENTITY();

    INSERT INTO LiveLots (
        EventId, ProductId, SellerId, SequenceNumber, LotNumber,
        Title, Description, ImageUrl,
        StartingPrice, CurrentPrice, ReservePrice, BidIncrement,
        Status, CallingStage, LeadingBidderId, WinnerId, HammerPrice, BidCount,
        OpenedAt, ClosedAt, WithdrawReason, CreatedAt,
        LastWarningAt, AddedById, LiveAuctionRequestId, CloseMethod, ClosedById,
        CurrentEndAt, DurationSeconds, ExtensionCount, OperationModeOverride,
        OriginalEndAt, RemainingSecondsOnPause
    )
    VALUES (
        @ev1, @p1, @sellerId, 1, 1,
        N'MacBook Air M3 15" 16GB/512GB Chính Hãng',
        N'Máy nguyên seal chính hãng Apple VN, bảo hành 12 tháng.',
        N'/images/products/macbook-air-m3.webp',
        24000000, 24000000, NULL, 500000,
        1 /* Open */, 0, NULL, NULL, NULL, 0,
        DATEADD(MINUTE, -15, @now), NULL, NULL, @now,
        NULL, @adminId, NULL, NULL, NULL,
        NULL, 600, 0, NULL,
        NULL, NULL
    );
    DECLARE @lot1 INT = SCOPE_IDENTITY();

    INSERT INTO LiveLots (
        EventId, ProductId, SellerId, SequenceNumber, LotNumber,
        Title, Description, ImageUrl,
        StartingPrice, CurrentPrice, ReservePrice, BidIncrement,
        Status, CallingStage, LeadingBidderId, WinnerId, HammerPrice, BidCount,
        OpenedAt, ClosedAt, WithdrawReason, CreatedAt,
        LastWarningAt, AddedById, LiveAuctionRequestId, CloseMethod, ClosedById,
        CurrentEndAt, DurationSeconds, ExtensionCount, OperationModeOverride,
        OriginalEndAt, RemainingSecondsOnPause
    )
    VALUES (
        @ev1, @p2, @sellerId, 2, 2,
        N'Đồng hồ Seiko Presage Cocktail SRPB43',
        N'Seiko Presage mặt xanh băng cơ tự động 4R35, đầy đủ hộp sổ thẻ.',
        N'/images/products/seiko-srpb43.webp',
        7500000, 7500000, NULL, 200000,
        0 /* Pending */, 0, NULL, NULL, NULL, 0,
        NULL, NULL, NULL, @now,
        NULL, @adminId, NULL, NULL, NULL,
        NULL, 600, 0, NULL,
        NULL, NULL
    );

    UPDATE LiveEvents SET CurrentLotId = @lot1, UpdatedAt = @now WHERE Id = @ev1;
END

/* 3. Sự kiện 2: SẮP DIỄN RA (Status = 1 / Published) */
DECLARE @ev2 INT = (SELECT TOP 1 Id FROM LiveEvents WHERE Code = N'LIVE-2026-02');
IF @ev2 IS NULL
BEGIN
    INSERT INTO LiveEvents (
        Code, Title, Description, BannerUrl, Status,
        ScheduledStartAt, ScheduledEndAt, StartedAt, EndedAt,
        RegistrationOpen, BuyerPremiumRate, CurrentLotId, CreatedById,
        CreatedAt, UpdatedAt,
        AllowLateLotAddition, AutoCloseLots, AutoCompleteEvent, AutoExtensionEnabled,
        AutoOpenFirstLot, AutoOpenNextLot, AutoStartEvent,
        DefaultLotDurationSeconds, ExtensionSeconds, ExtensionTriggerSeconds,
        InterLotDelaySeconds, MaxExtensions, NextLotOpenAt, OperationMode, PausedAt
    )
    VALUES (
        N'LIVE-2026-02',
        N'Đấu Giá Máy Ảnh & Âm Thanh Cao Cấp',
        N'Quy tụ các thiết bị nhiếp ảnh và âm thanh Hi-Res được kiểm định kỹ trước phiên. Mở đăng ký tham gia ngay từ hôm nay.',
        N'/images/products/fujifilm-xt30-ii.webp',
        1, /* Published */
        DATEADD(DAY, 2, @now),
        DATEADD(HOUR, 4, DATEADD(DAY, 2, @now)),
        NULL,
        NULL,
        1, 0.00, NULL, @adminId,
        @now, @now,
        1, 0, 0, 1,
        0, 0, 0,
        300, 30, 15,
        10, 5, NULL, 0 /* Manual */, NULL
    );
    SET @ev2 = SCOPE_IDENTITY();

    INSERT INTO LiveLots (
        EventId, ProductId, SellerId, SequenceNumber, LotNumber,
        Title, Description, ImageUrl,
        StartingPrice, CurrentPrice, ReservePrice, BidIncrement,
        Status, CallingStage, LeadingBidderId, WinnerId, HammerPrice, BidCount,
        OpenedAt, ClosedAt, WithdrawReason, CreatedAt,
        LastWarningAt, AddedById, LiveAuctionRequestId, CloseMethod, ClosedById,
        CurrentEndAt, DurationSeconds, ExtensionCount, OperationModeOverride,
        OriginalEndAt, RemainingSecondsOnPause
    )
    VALUES
    (
        @ev2, @p3, @sellerId, 1, 1,
        N'Máy ảnh Fujifilm X-T30 II Kit 15-45mm',
        N'Fujifilm X-T30 II màu bạc kèm ống kính XC 15-45mm, dưới 1.500 shot.',
        N'/images/products/fujifilm-xt30-ii.webp',
        18500000, 18500000, NULL, 500000,
        0 /* Pending */, 0, NULL, NULL, NULL, 0,
        NULL, NULL, NULL, @now,
        NULL, @adminId, NULL, NULL, NULL,
        NULL, 300, 0, NULL,
        NULL, NULL
    ),
    (
        @ev2, @p4, @sellerId, 2, 2,
        N'Tai nghe Sony WH-1000XM5 Chính Hãng',
        N'Tai nghe chống ồn chủ động đầu bảng của Sony, fullbox kèm hộp đựng zin.',
        N'/images/products/sony-wh-1000xm5.webp',
        5200000, 5200000, NULL, 100000,
        0 /* Pending */, 0, NULL, NULL, NULL, 0,
        NULL, NULL, NULL, @now,
        NULL, @adminId, NULL, NULL, NULL,
        NULL, 300, 0, NULL,
        NULL, NULL
    );
END

/* 4. Đăng ký sẵn cho tài khoản Haya (515) & swagger_bidder1 (513) vào sự kiện LIVE-2026-01 để vào đặt giá được ngay */
INSERT INTO LiveRegistrations (EventId, UserId, Status, CreatedAt, UpdatedAt)
SELECT @ev1, u.Id, 1 /* Approved */, @now, @now
FROM Users u
WHERE u.Id IN (513, 514, 515)
  AND NOT EXISTS (SELECT 1 FROM LiveRegistrations r WHERE r.EventId = @ev1 AND r.UserId = u.Id);

SELECT e.Id, e.Code, e.Title, e.Status, e.CurrentLotId,
       (SELECT COUNT(*) FROM LiveLots l WHERE l.EventId = e.Id) AS LotCount
FROM LiveEvents e
ORDER BY e.Id;
