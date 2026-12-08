using System.Security.Claims;
using System.Text;
using CloudinaryDotNet;
using System.Threading.RateLimiting;
using BidNet.Data;
using BidNet.Hubs;
using BidNet.Middleware;
using BidNet.Repositories;
using BidNet.Services;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi;
using Scalar.AspNetCore;
using Serilog;

Log.Logger = new LoggerConfiguration()
    .WriteTo.Console()
    .CreateBootstrapLogger();

try
{
    // Program.cs là điểm khởi động: nạp cấu hình, đăng ký dịch vụ rồi ghép HTTP pipeline.
    var builder = WebApplication.CreateBuilder(args);

    builder.Host.UseSerilog((context, services, configuration) =>
    {
        configuration
            .ReadFrom.Configuration(context.Configuration)
            .ReadFrom.Services(services)
            .Enrich.FromLogContext();
    });

    // Controller xử lý request; OpenAPI tạo tài liệu cho Swagger/Scalar.
    builder.Services.AddControllers().AddJsonOptions(options =>
        options.JsonSerializerOptions.Converters.Add(new BidNet.DTOs.UtcDateTimeConverter()));
    builder.Services.AddHttpClient();
    builder.Services.AddScoped<BidNet.Services.GeminiSupportService>();
    builder.Services.AddOpenApi(options =>
    {
        // Khai báo Bearer để Swagger hiện nút Authorize. Chỉ route có [Authorize]
        // mới được đánh dấu cần token; đăng ký/đăng nhập vẫn gọi được công khai.
        options.AddDocumentTransformer((document, context, _) =>
        {
            document.Components ??= new OpenApiComponents();
            document.Components.SecuritySchemes ??= new Dictionary<string, IOpenApiSecurityScheme>();
            document.Components.SecuritySchemes["Bearer"] = new OpenApiSecurityScheme
            {
                Description = "Nhập JWT token (Swagger sẽ tự thêm tiền tố Bearer).",
                Type = SecuritySchemeType.Http,
                Scheme = "bearer",
                BearerFormat = "JWT"
            };
            // Duyệt mô tả endpoint sau khi tài liệu đã tạo. Khi đó tham chiếu
            // security scheme có document gốc nên không bị xuất thành object rỗng.
            foreach (var description in context.DescriptionGroups.SelectMany(group => group.Items))
            {
                if (!description.ActionDescriptor.EndpointMetadata.OfType<IAuthorizeData>().Any())
                    continue;
                var route = "/" + System.Text.RegularExpressions.Regex.Replace(
                    description.RelativePath?.Split('?')[0] ?? "",
                    @"\{([^}:]+):[^}]+\}", "{$1}");
                // OpenAPI dùng {id}, còn route ASP.NET có thể là {id:int}.
                if (!document.Paths.TryGetValue(route, out var path) || path.Operations is null)
                    continue;
                foreach (var (method, operation) in path.Operations)
                {
                    if (!method.ToString().Equals(description.HttpMethod, StringComparison.OrdinalIgnoreCase))
                        continue;
                    operation.Security ??= [];
                    operation.Security.Add(new OpenApiSecurityRequirement
                    {
                        [new OpenApiSecuritySchemeReference("Bearer", document)] = []
                    });
                }
            }
            return Task.CompletedTask;
        });
    });
    builder.Services.AddHttpContextAccessor();

    // Không lưu kết nối SQL của một thành viên trong Git: mỗi máy đặt User Secrets
    // hoặc biến môi trường riêng. DI tạo AppDbContext cho từng request khi cần.
    var connectionString = builder.Configuration.GetConnectionString("DefaultConnection")
        ?? throw new InvalidOperationException(
            "Thiếu ConnectionStrings:DefaultConnection. Hãy cấu hình qua User Secrets hoặc biến môi trường.");
    builder.Services.AddDbContext<AppDbContext>(options => options.UseSqlServer(connectionString));

    // Khóa ký JWT là bí mật; thiếu khóa hoặc khóa quá ngắn thì dừng ngay lúc khởi động.
    // Nhờ vậy ứng dụng không chạy với token được ký bằng giá trị mặc định yếu.
    var jwtKey = builder.Configuration["JwtSettings:SecretKey"] ?? builder.Configuration["Jwt:Key"];
    if (string.IsNullOrWhiteSpace(jwtKey) || Encoding.UTF8.GetByteCount(jwtKey) < 32)
        throw new InvalidOperationException("Cần cấu hình Jwt:Key hoặc JwtSettings:SecretKey có ít nhất 32 byte.");
    // Token hợp lệ phải đúng chữ ký, issuer, audience và thời hạn.
    // ClockSkew 30 giây cho phép lệch đồng hồ nhỏ giữa các máy trong nhóm.
    builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
        .AddJwtBearer(options =>
        {
            options.TokenValidationParameters = new TokenValidationParameters
            {
                ValidateIssuer = true,
                ValidIssuer = builder.Configuration["JwtSettings:Issuer"] ?? builder.Configuration["Jwt:Issuer"],
                ValidateAudience = true,
                ValidAudience = builder.Configuration["JwtSettings:Audience"] ?? builder.Configuration["Jwt:Audience"],
                ValidateIssuerSigningKey = true,
                IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtKey)),
                ValidateLifetime = true,
                ClockSkew = TimeSpan.FromSeconds(30)
            };
            options.Events = new JwtBearerEvents
            {
                // WebSocket trong trình duyệt khó gửi Authorization header. Chỉ hub
                // đấu giá mới đọc access_token trên query; các API REST dùng header.
                OnMessageReceived = context =>
                {
                    if ((context.Request.Path.StartsWithSegments("/hubs/auction") ||
                         context.Request.Path.StartsWithSegments("/hubs/live") ||
                         context.Request.Path.StartsWithSegments("/hubs/support")) &&
                        context.Request.Query.TryGetValue("access_token", out var token))
                        context.Token = token;
                    return Task.CompletedTask;
                }
            };
        });
    builder.Services.AddAuthorization();
    builder.Services.AddSignalR();

    // Cấu hình CORS: Cho phép Frontend (React/Vue/Angular) truy cập theo chuẩn Buổi 13
    var frontendUrl = builder.Configuration["FrontendUrl"] ?? "http://localhost:3000";
    var allowedOrigins = builder.Environment.IsDevelopment()
        ? new[] { frontendUrl, "http://localhost:3000", "http://127.0.0.1:3000", "http://localhost:5173", "http://127.0.0.1:5173" }
            .Where(o => !string.IsNullOrWhiteSpace(o))
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToArray()
        : new[] { frontendUrl };
    builder.Services.AddCors(options =>
    {
        options.AddPolicy("AllowFrontend", policy =>
        {
            policy.WithOrigins(allowedOrigins)
                  .AllowAnyHeader()
                  .AllowAnyMethod()
                  .AllowCredentials();
        });
        options.AddPolicy("FrontendOnly", policy =>
        {
            policy.WithOrigins(allowedOrigins)
                  .AllowAnyHeader()
                  .AllowAnyMethod()
                  .AllowCredentials();
        });
    });

    // Chặn thử mật khẩu liên tục theo IP và spam đặt giá theo người dùng/IP.
    // Hết quota trả 429 ngay, không xếp hàng chờ để tránh dồn request.
    builder.Services.AddRateLimiter(options =>
    {
        options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
        options.AddPolicy("support", context => RateLimitPartition.GetFixedWindowLimiter(
            context.User.Identity?.Name ?? context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            _ => new FixedWindowRateLimiterOptions { PermitLimit = 5, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 }));
        options.AddPolicy("auth", context => RateLimitPartition.GetFixedWindowLimiter(
            context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 10, Window = TimeSpan.FromMinutes(1), QueueLimit = 0
            }));
        options.AddPolicy("bid", context => RateLimitPartition.GetFixedWindowLimiter(
            context.User.Identity?.Name ?? context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 30, Window = TimeSpan.FromMinutes(1), QueueLimit = 0
            }));
    });

    // Scoped service dùng chung DbContext của một request; worker là singleton
    // chạy nền nên tự tạo scope mới mỗi lần truy cập database.
    builder.Services.AddScoped<IAuthRepository, AuthRepository>();
    builder.Services.AddScoped<IAuthService>(sp => new AuthService(
        sp.GetRequiredService<IAuthRepository>(),
        sp.GetRequiredService<IConfiguration>()));
    builder.Services.AddScoped<IProductService, ProductService>();
    builder.Services.AddScoped<IBidService, BidService>();
    builder.Services.AddScoped<LiveAuctionService>();
    builder.Services.AddScoped<LiveAuctionRequestService>();
    builder.Services.AddSingleton<LiveViewerTracker>();
    builder.Services.AddScoped<CurrentUser>();
    builder.Services.AddScoped<IUserRepository, UserRepository>();
    builder.Services.AddScoped<IUserService, UserService>();
    builder.Services.AddScoped<IBidRepository, BidRepository>();
    // Cloudinary singleton: đọc credentials từ User Secrets / biến môi trường.
    var cloudName = builder.Configuration["Cloudinary:CloudName"];
    var cloudApiKey = builder.Configuration["Cloudinary:ApiKey"];
    var cloudApiSecret = builder.Configuration["Cloudinary:ApiSecret"];
    var hasCloudinary =
        !string.IsNullOrWhiteSpace(cloudName) &&
        !string.IsNullOrWhiteSpace(cloudApiKey) &&
        !string.IsNullOrWhiteSpace(cloudApiSecret);

    if (!hasCloudinary && !builder.Environment.IsDevelopment())
    {
        throw new InvalidOperationException(
            "Thiếu cấu hình Cloudinary (Cloudinary:CloudName, Cloudinary:ApiKey, Cloudinary:ApiSecret).");
    }

    if (!hasCloudinary)
    {
        Log.Warning(
            "Chưa cấu hình Cloudinary (CloudName/ApiKey/ApiSecret) trong User Secrets hoặc biến môi trường. " +
            "Ứng dụng vẫn chạy ở môi trường Development, nhưng chức năng upload ảnh lên Cloudinary sẽ không hoạt động cho tới khi bạn cấu hình.");
    }

    var cloudinaryAccount = hasCloudinary
        ? new Account(cloudName!, cloudApiKey!, cloudApiSecret!)
        : new Account("unconfigured", "unconfigured", "unconfigured");
    builder.Services.AddSingleton(new Cloudinary(cloudinaryAccount) { Api = { Secure = true } });
    builder.Services.AddScoped<IProductImageService, ProductImageService>();
    builder.Services.AddHostedService<AuctionClosingService>();
    builder.Services.AddHostedService<LiveAuctionAutomationWorker>();

    var app = builder.Build();

    // Global Exception Handling & Request Logging (theo mẫu chuẩn của thầy)
    app.UseRequestLogging();
    app.UseExceptionHandling();

    // StatusCodePages bổ sung JSON cho 401/403/404/429 phát sinh ngoài controller.
    app.UseStatusCodePages(async context =>
    {
        var response = context.HttpContext.Response;
        response.ContentType = "application/problem+json";
        await response.WriteAsJsonAsync(new ProblemDetails
        {
            Status = response.StatusCode,
            Title = response.StatusCode switch
            {
                401 => "Cần đăng nhập.",
                403 => "Không có quyền truy cập.",
                404 => "Không tìm thấy tài nguyên.",
                429 => "Thao tác quá thường xuyên.",
                _ => "Yêu cầu không thành công."
            }
        });
    });
    // Chỉ tự động chuyển hướng HTTPS ngoài môi trường Development.
    // Ở Development, frontend gọi http://localhost:5014; nếu 307 redirect trước UseCors
    // thì trình duyệt sẽ chặn mọi yêu cầu CORS preflight (OPTIONS) và SignalR negotiate.
    if (!app.Environment.IsDevelopment())
    {
        app.UseHttpsRedirection();
    }
    if (app.Environment.IsDevelopment())
    {
        app.MapOpenApi();
        app.MapScalarApiReference();
        // Swagger UI đọc cùng tài liệu OpenAPI; chỉ mở trong môi trường Development.
        app.UseSwaggerUI(options => options.SwaggerEndpoint("/openapi/v1.json", "Auctora API v1"));
    }
    app.UseRouting();
    // Bật CORS ngay sau UseRouting và trước Authentication theo đúng chuẩn Buổi 13
    app.UseCors("AllowFrontend");
    // Thứ tự quan trọng: đọc JWT trước để rate limit biết tài khoản nào đang gọi,
    // sau đó Authorization mới kiểm tra [Authorize]/vai trò Admin.
    app.UseAuthentication();
    app.UseRateLimiter();
    app.UseAuthorization();
    app.MapControllers();
    app.MapHub<AuctionHub>("/hubs/auction");
    app.MapHub<LiveAuctionHub>("/hubs/live");
    app.MapHub<SupportHub>("/hubs/support");
    app.Run();
}
catch (HostAbortedException) { throw; }
catch (Exception ex)
{
    Log.Fatal(ex, "Ứng dụng dừng bất thường khi khởi động.");
}
finally
{
    Log.CloseAndFlush();
}
