using BidNet.Models;
using CloudinaryDotNet;
using CloudinaryDotNet.Actions;
using Microsoft.EntityFrameworkCore;

namespace BidNet.Services;

public class MediaForm
{
    public List<int> Order { get; set; } = [];
    public List<IFormFile> Photos { get; set; } = [];
    public IFormFile? Video { get; set; }
    public bool KeepVideo { get; set; }
    public string Version { get; set; } = "";
}

public partial class ProductImageService
{
    public async Task SaveMediaAsync(int productId, MediaForm input, CancellationToken ct)
    {
        var user = await currentUser.RequireMemberAsync(ct);
        var p = await db.Products.Include(x => x.Images).SingleOrDefaultAsync(x => x.Id == productId && x.SellerId == user.Id, ct)
            ?? throw new ApiException(404,"missing","Không tìm thấy sản phẩm của bạn.");
        await RequireEditableAsync(p, ct);
        if (Convert.ToBase64String(p.RowVersion) != input.Version)
            throw new ApiException(409,"stale","Sản phẩm đã thay đổi. Vui lòng mở lại để chỉnh sửa.");
        var old = p.Images.ToList();
        var photos = old.Where(x => !x.ContentType.StartsWith("video/")).ToDictionary(x => x.Id);
        if (!string.IsNullOrEmpty(p.ImageUrl) && !photos.Values.Any(x => x.CloudinaryUrl == p.ImageUrl))
            photos[0] = new ProductImage { FileName="Ảnh gốc", CloudinaryUrl=p.ImageUrl, ContentType="image/jpeg", ProductId=p.Id };
        var order = input.Order;
        if (order.Count > 10 || order.Distinct().Count()!=order.Count ||
            order.Count(i=>i<0)!=input.Photos.Count || order.Any(i=>i<0 ? i < -input.Photos.Count : !photos.ContainsKey(i)) ||
            input.Photos.Any(f=>!AllowedMimeTypes.Contains(f.ContentType) || f.Length is <=0 or > MaxFileSizeBytes) ||
            (input.Video is {} v && (v.Length is <=0 or > 52428800 || v.ContentType is not ("video/mp4" or "video/webm"))) ||
            (order.Count==0 && p.Status!=ProductStatus.Draft))
            throw new ApiException(400,"invalid_media","Kiểm tra thứ tự, số lượng, dung lượng và định dạng tệp.");
        var keep = new List<ProductImage>();
        var uploaded = new List<ProductImage>();
        try
        {
            async Task<ProductImage> Upload(IFormFile file, bool video)
            {
                await using var stream = file.OpenReadStream();
                var source = new FileDescription(Path.GetFileName(file.FileName), stream);
                var folder = $"bidnet/products/{p.Id}";
                var row = new ProductImage { ProductId=p.Id, FileName=Path.GetFileName(file.FileName), ContentType=file.ContentType, Length=file.Length };
                if (video)
                {
                    var result = await cloudinary.UploadAsync(new VideoUploadParams { File=source, Folder=folder },ct);
                    if (result.Error!=null || result.SecureUrl==null) throw new ApiException(502,"upload","Không tải được video.");
                    row.CloudinaryPublicId=result.PublicId;
                    uploaded.Add(row);
                    if (!(result.Duration is >0 and <=60) || result.Format is not ("mp4" or "webm") || result.Video == null)
                        throw new ApiException(400,"video","Cần video MP4 hoặc WebM dài tối đa 60 giây.");
                    row.CloudinaryUrl=result.SecureUrl.ToString();
                }
                else
                {
                    var result = await cloudinary.UploadAsync(new ImageUploadParams { File=source, Folder=folder },ct);
                    if (result.Error!=null || result.SecureUrl==null) throw new ApiException(502,"upload","Không tải được ảnh.");
                    row.CloudinaryPublicId=result.PublicId;
                    uploaded.Add(row);
                    row.CloudinaryUrl=result.SecureUrl.ToString();
                }
                return row;
            }
            foreach(var i in order) keep.Add(i<0 ? await Upload(input.Photos[-i-1],false) : photos[i]);
            p.ImageUrl=keep.FirstOrDefault()?.CloudinaryUrl;
            if(input.Video!=null) keep.Add(await Upload(input.Video,true));
            else if(input.KeepVideo && old.FirstOrDefault(x=>x.ContentType.StartsWith("video/")) is {} clip) keep.Add(clip);
            for(int i=0;i<keep.Count;i++)
            {
                keep[i].SortOrder=i;
                if(keep[i].Id==0) db.ProductImages.Add(keep[i]);
            }
            db.ProductImages.RemoveRange(old.Except(keep));
            p.UpdatedAt=DateTime.UtcNow;
            await RequireEditableAsync(p,ct);
            await db.SaveChangesAsync(ct);
        }
        catch
        {
            foreach(var row in uploaded) await CleanupAsync(row.CloudinaryPublicId,row.ContentType.StartsWith("video/"));
            throw;
        }
        foreach(var row in old.Except(keep)) await CleanupAsync(row.CloudinaryPublicId,row.ContentType.StartsWith("video/"));
    }
}
