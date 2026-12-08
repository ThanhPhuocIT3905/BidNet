import React, { useEffect, useState, useRef } from "react";
import { api, json, money, date, getSession, parseApiDate, query } from "./api";
import useRemote from "./useRemote";
import { OrderHistory } from "./Workflows.jsx";
import ProfilePage from "./ProfilePage.jsx";
import { LoadingState, ErrorState, Modal } from "./UI.jsx";
import { numberToVietnameseWords } from "./product.jsx";
import useAuctionUpdates from "./useAuctionUpdates.js";
import { Countdown } from "./widgets.jsx";

function Feedback({ loading, error, reload }) {
  return (
    <>
      {error && <ErrorState message={error} onRetry={reload} />}
      {loading && <LoadingState />}
    </>
  );
}
function Field({ label, name, value, type = "text", ...props }) {
  return (
    <div className="field">
      <label htmlFor={name}>{label}</label>
      <input
        id={name}
        name={name}
        type={type}
        defaultValue={value ?? ""}
        {...props}
      />
    </div>
  );
}
const values = (e) =>
  Object.fromEntries(new FormData(e.currentTarget).entries());
const Badge = ({ value }) => (
  <span className={`badge ${value}`}>
    {{
      Draft: "Bản nháp",
      Scheduled: "Sắp diễn ra",
      Active: "Đang diễn ra",
      Completed: "Đã kết thúc",
      Cancelled: "Đã hủy",
      Pending: "Chờ thanh toán",
      Paid: "Đã thanh toán",
      Delivered: "Đã giao",
    }[value] || value}
  </span>
);
function Pager({ data, page, onPage }) {
  const total = Math.ceil((data?.totalCount || 0) / (data?.pageSize || 20));
  return total > 1 ? (
    <div className="pagination">
      <button
        className="btn secondary"
        disabled={page === 1}
        onClick={() => onPage(page - 1)}
      >
        Trước
      </button>
      <span>
        Trang {page}/{total}
      </span>
      <button
        className="btn secondary"
        disabled={page === total}
        onClick={() => onPage(page + 1)}
      >
        Sau
      </button>
    </div>
  ) : null;
}

export function MyProducts({ go, notify }) {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [sortBy, setSortBy] = useState("newest");
  const [cancelingItem, setCancelingItem] = useState(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelPreset, setCancelPreset] = useState("Sản phẩm không còn khả dụng");
  const [deletingItem, setDeletingItem] = useState(null);
  const [busy, setBusy] = useState(false);

  const r = useRemote(
    () => api("/api/products/me?page=1&pageSize=100"),
    [],
  );
  useEffect(() => {
    const refresh = () => r.reload();
    window.addEventListener("Auctora:products-changed", refresh);
    return () => window.removeEventListener("Auctora:products-changed", refresh);
  }, [r.reload]);

  const allItems = r.data?.items || [];
  const liveError = useAuctionUpdates(
    allItems.filter((item) => item.status === "Active").map((item) => item.id),
    () => r.reload(),
  );

  const total = allItems.length;
  const draftCount = allItems.filter((x) => x.status === "Draft").length;
  const scheduledCount = allItems.filter((x) => x.status === "Scheduled").length;
  const activeCount = allItems.filter((x) => x.status === "Active").length;
  const completedCount = allItems.filter((x) => x.status === "Completed").length;
  const cancelledCount = allItems.filter((x) => x.status === "Cancelled").length;

  const filtered = allItems.filter((x) => {
    if (statusFilter !== "All" && x.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const matchName = (x.name || "").toLowerCase().includes(q);
      const matchCat = (x.category || "").toLowerCase().includes(q);
      const matchDesc = (x.description || "").toLowerCase().includes(q);
      if (!matchName && !matchCat && !matchDesc) return false;
    }
    return true;
  });

  filtered.sort((a, b) => {
    if (sortBy === "newest") return new Date(b.createdAt) - new Date(a.createdAt);
    if (sortBy === "oldest") return new Date(a.createdAt) - new Date(b.createdAt);
    if (sortBy === "price_desc") return b.currentPrice - a.currentPrice;
    if (sortBy === "price_asc") return a.currentPrice - b.currentPrice;
    if (sortBy === "ending_soon") return new Date(a.endTime) - new Date(b.endTime);
    return 0;
  });

  const pageSize = 12;
  const totalPages = Math.ceil(filtered.length / pageSize) || 1;
  const pagedItems = filtered.slice((page - 1) * pageSize, page * pageSize);

  const handleCancelProduct = async () => {
    if (!cancelingItem || busy) return;
    setBusy(true);
    const finalReason = cancelPreset === "Khác"
      ? (cancelReason.trim() || "Người bán hủy phiên đấu giá.")
      : (cancelReason.trim() ? `${cancelPreset}: ${cancelReason.trim()}` : cancelPreset);
    try {
      await json("PATCH", `/api/products/${cancelingItem.id}/cancel`, {
        reason: finalReason
      });
      notify ? notify("Đã hủy phiên đấu giá thành công.") : alert("Đã hủy phiên đấu giá.");
      setCancelingItem(null);
      setCancelReason("");
      r.reload();
    } catch (err) {
      alert(err.message || "Không thể hủy phiên đấu giá.");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteProduct = async () => {
    if (!deletingItem || busy) return;
    setBusy(true);
    try {
      await api(`/api/products/${deletingItem.id}`, { method: "DELETE" });
      notify ? notify("Đã xóa sản phẩm khỏi danh sách.") : alert("Đã xóa sản phẩm.");
      setDeletingItem(null);
      r.reload();
    } catch (err) {
      alert(err.message || "Không thể xóa sản phẩm.");
    } finally {
      setBusy(false);
    }
  };

  const renderPriceInfo = (item) => {
    if (item.status === "Scheduled" || item.status === "Draft") {
      return (
        <div className="seller-price-info">
          <small>Giá khởi điểm</small>
          <strong>{money(item.startingPrice)}</strong>
        </div>
      );
    }
    if (item.status === "Active") {
      return (
        <div className="seller-price-info active">
          <small>Giá hiện tại</small>
          <strong>{money(item.currentPrice)}</strong>
        </div>
      );
    }
    if (item.status === "Completed") {
      return (
        <div className="seller-price-info completed">
          <small>{item.winnerName ? "Giá thắng cuộc" : "Giá chốt"}</small>
          <strong>{money(item.currentPrice)}</strong>
          {item.winnerName && <span className="winner-tag">Thắng: {item.winnerName}</span>}
        </div>
      );
    }
    return (
      <div className="seller-price-info cancelled">
        <small>Giá khởi điểm</small>
        <strong>{money(item.startingPrice)}</strong>
        {item.cancellationReason && (
          <span className="reason-tag" title={item.cancellationReason}>
            Lý do: {item.cancellationReason}
          </span>
        )}
      </div>
    );
  };

  return (
    <div className="seller-dashboard">
      <div className="seller-header">
        <div>
          <h1>Sản phẩm của tôi</h1>
          <p className="muted">Quản lý sản phẩm và phiên đấu giá của bạn.</p>
        </div>
        <div className="seller-header-actions">
          <button className="btn secondary" onClick={() => go("/my-live-requests")}>
            Yêu cầu đấu giá trực tiếp
          </button>
          <button className="btn" onClick={() => go("/product/new")}>
            + Đăng sản phẩm
          </button>
        </div>
      </div>

      <div className="seller-toolbar">
        <div className="seller-search-box">
          <span className="search-icon" aria-hidden="true">⌕</span>
          <input
            type="text"
            placeholder="Tìm kiếm sản phẩm theo tên, danh mục..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          />
          {search && (
            <button type="button" className="clear-search" onClick={() => setSearch("")}>
              ✕
            </button>
          )}
        </div>
        <div className="seller-toolbar-tools">
          <select
            aria-label="Lọc theo trạng thái"
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
          >
            <option value="All">Tất cả trạng thái ({total})</option>
            <option value="Draft">Bản nháp ({draftCount})</option>
            <option value="Scheduled">Sắp diễn ra ({scheduledCount})</option>
            <option value="Active">Đang đấu giá ({activeCount})</option>
            <option value="Completed">Đã kết thúc ({completedCount})</option>
            <option value="Cancelled">Đã hủy ({cancelledCount})</option>
          </select>
          <select
            aria-label="Sắp xếp sản phẩm"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
          >
            <option value="newest">Mới nhất</option>
            <option value="oldest">Cũ nhất</option>
            <option value="price_desc">Giá cao nhất</option>
            <option value="price_asc">Giá thấp nhất</option>
            <option value="ending_soon">Sắp kết thúc</option>
          </select>
        </div>
      </div>

      <Feedback {...r} />
      {liveError && <p className="muted small" role="status">Cập nhật giá trực tiếp tạm thời không khả dụng.</p>}

      {!r.loading && !r.error && filtered.length === 0 && (
        <div className="empty seller-empty">
          <h2>Không tìm thấy sản phẩm nào</h2>
          <p className="muted">
              {search
                ? "Không có sản phẩm nào khớp với từ khóa tìm kiếm."
                : statusFilter !== "All"
                  ? "Bạn chưa có sản phẩm ở trạng thái này."
                  : "Bạn chưa đăng sản phẩm nào."}
          </p>
          <button className="btn" onClick={() => go("/product/new")}>
            Đăng sản phẩm mới
          </button>
        </div>
      )}

      {!r.loading && !r.error && pagedItems.length > 0 && (
        <div className="table-wrap seller-products-table-wrap">
          <table className="table seller-products-table">
            <thead>
              <tr>
                <th>Sản phẩm</th>
                <th>Trạng thái</th>
                <th>Giá và lượt đặt</th>
                <th>Thời gian</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {pagedItems.map((x) => (
                <tr key={x.id}>
                  <td>
                    <div className="seller-product-cell">
                      <img
                        src={x.imageUrl || "/images/products/fujifilm-xt30-ii.webp"}
                        alt={x.name}
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = "/images/products/fujifilm-xt30-ii.webp";
                        }}
                      />
                      <div>
                        <strong>{x.name}</strong>
                        <small>{x.category || "Chưa phân loại"} · #{x.id}</small>
                      </div>
                    </div>
                  </td>
                  <td>
                    <Badge value={x.status} />
                    {x.auctionType === "Live" && <span className="seller-live-type-tag">Đấu giá trực tiếp</span>}
                  </td>
                  <td>
                    {renderPriceInfo(x)}
                    <small className="seller-bid-count">{x.bidCount || 0} lượt đặt</small>
                  </td>
                  <td>
                    <small className="seller-date-label">
                      {x.status === "Draft" ? "Dự kiến mở" : x.auctionType === "Live" ? "Ngày mong muốn" : x.status === "Scheduled" ? "Mở phiên" : "Kết thúc"}
                    </small>
                    <span>{date(x.status === "Scheduled" || x.status === "Draft" ? x.startTime : x.endTime)}</span>
                  </td>
                  <td>
                    <div className="seller-row-actions">
                      <button className="btn sm secondary" onClick={() => go(`/product/${x.id}`)}>
                        Chi tiết
                      </button>
                      {(x.status === "Scheduled" || x.status === "Draft") && x.auctionType !== "Live" && (
                        <button className="btn sm secondary" onClick={() => go(`/product/${x.id}/edit`)}>
                          Sửa
                        </button>
                      )}
                      {x.auctionType !== "Live" && !x.bidCount &&
                        (x.status === "Draft" ||
                          (x.status === "Scheduled" && new Date(x.startTime) > new Date()) ||
                          x.status === "Cancelled") && (
                        <button className="btn sm dark" onClick={() => go(`/my-live-requests?productId=${x.id}`)}>
                          Yêu cầu Live
                        </button>
                      )}
                      {x.auctionType !== "Live" && (x.status === "Scheduled" || (x.status === "Active" && !x.bidCount)) && (
                        <button
                          className="btn sm danger"
                          onClick={() => { setCancelingItem(x); setCancelReason(""); }}
                        >
                          Hủy
                        </button>
                      )}
                      {(x.status === "Scheduled" || x.status === "Draft") && !x.bidCount && x.auctionType !== "Live" && (
                        <button className="btn sm ghost" onClick={() => setDeletingItem(x)}>
                          Xóa
                        </button>
                      )}
                      {x.auctionType === "Live" && (
                        <button className="btn sm secondary" onClick={() => go("/my-live-requests")}>
                          Theo dõi yêu cầu
                        </button>
                      )}
                      {(x.status === "Completed" || x.status === "Cancelled") && (
                        <button className="btn sm ghost" onClick={() => go(`/product/new?clone=${x.id}`)}>
                          Đăng lại
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {totalPages > 1 && (
        <div className="pagination seller-pagination">
          <button
            className="btn secondary"
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
          >
            Trước
          </button>
          <span>
            Trang {page} / {totalPages} (Hiển thị {filtered.length} sản phẩm)
          </span>
          <button
            className="btn secondary"
            disabled={page === totalPages}
            onClick={() => setPage(page + 1)}
          >
            Sau
          </button>
        </div>
      )}

      {cancelingItem && (
        <Modal title="Hủy phiên đấu giá" onClose={() => setCancelingItem(null)}>
          <div className="cancel-modal-content">
            <p className="modal-desc">
              Vui lòng chọn hoặc cung cấp lý do hủy phiên cho sản phẩm:
            </p>
            <div className="modal-product-summary">
              <img
                src={cancelingItem.imageUrl || "/images/products/fujifilm-xt30-ii.webp"}
                alt={cancelingItem.name}
              />
              <div>
                <strong>{cancelingItem.name}</strong>
                <div className="muted small">
                  Trạng thái: <Badge value={cancelingItem.status} /> · Số lượt đặt: {cancelingItem.bidCount || 0} lượt
                </div>
              </div>
            </div>

            <div className="field" style={{ marginTop: 14 }}>
              <label htmlFor="cancelPreset">Lý do hủy phổ biến</label>
              <select
                id="cancelPreset"
                value={cancelPreset}
                onChange={(e) => setCancelPreset(e.target.value)}
              >
                <option value="Sản phẩm không còn khả dụng">Sản phẩm không còn khả dụng</option>
                <option value="Sai thông tin sản phẩm hoặc giá">Sai thông tin sản phẩm hoặc giá</option>
                <option value="Lý do cá nhân của người bán">Lý do cá nhân của người bán</option>
                <option value="Khác">Lý do khác (tự nhập bên dưới)</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="cancelReason">Chi tiết lý do hủy *</label>
              <textarea
                id="cancelReason"
                rows={3}
                placeholder="Nhập lý do cụ thể gửi tới người tham gia..."
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
              />
            </div>

            <div className="modal-warning-box">
              ⚠️ <strong>Lưu ý quan trọng:</strong> Phiên đấu giá sẽ bị đóng vĩnh viễn và không thể mở lại hoặc tiếp nhận lượt đặt giá mới.
            </div>
          </div>
          <div className="dialog-actions">
            <button
              className="btn secondary"
              disabled={busy}
              onClick={() => setCancelingItem(null)}
            >
              Quay lại
            </button>
            <button
              className="btn danger"
              disabled={busy}
              onClick={handleCancelProduct}
            >
              {busy ? "Đang hủy…" : "Xác nhận hủy phiên"}
            </button>
          </div>
        </Modal>
      )}

      {deletingItem && (
        <Modal title="Xóa sản phẩm?" onClose={() => setDeletingItem(null)}>
          <div className="delete-modal-content">
            <p className="modal-desc">
              Bạn có chắc chắn muốn xóa sản phẩm này khỏi danh sách quản lý của mình không?
            </p>
            <div className="modal-product-summary">
              <img
                src={deletingItem.imageUrl || "/images/products/fujifilm-xt30-ii.webp"}
                alt={deletingItem.name}
              />
              <div>
                <strong>{deletingItem.name}</strong>
                <div className="muted small">
                  Giá khởi điểm: <b>{money(deletingItem.startingPrice)}</b>
                </div>
                <div className="muted small">
                  Trạng thái: <Badge value={deletingItem.status} />
                </div>
              </div>
            </div>
            <div className="modal-warning-box" style={{ marginTop: 14 }}>
              ⚠️ Sản phẩm chưa có lượt đặt giá sẽ được xóa khỏi hệ thống và không thể phục hồi.
            </div>
          </div>
          <div className="dialog-actions">
            <button
              className="btn secondary"
              disabled={busy}
              onClick={() => setDeletingItem(null)}
            >
              Quay lại
            </button>
            <button
              className="btn danger"
              disabled={busy}
              onClick={handleDeleteProduct}
            >
              {busy ? "Đang xóa…" : "Xác nhận xóa"}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

export function ProductForm({ id, go, notify, user, modal = false, onClose, onSaved, onBusyChange }) {
  const [step, setStep] = useState(1);
  const product = useRemote(
    () => (id ? api(`/api/products/${id}`) : Promise.resolve({})),
    [id],
  );
  const categories = useRemote(() => api("/api/Categories"), []);

  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [condition, setCondition] = useState("Đã qua sử dụng (đẹp 99%)");
  const [description, setDescription] = useState("");
  const [imageFiles, setImageFiles] = useState([]);
  const imageFilesRef = useRef([]);
  const [clip,setClip] = useState(null);
  const [checking,setChecking] = useState(false);
  const [loaded,setLoaded] = useState(!id);
  const version = useRef(null);
  useEffect(()=>()=>{ if(clip?.file) URL.revokeObjectURL(clip.url); },[clip]);
  function hydrate(p, media) {
    const photos=media.filter(x=>!x.contentType.startsWith("video/"));
    if(p.imageUrl && !photos.some(x=>x.url===p.imageUrl)) photos.unshift({id:0,url:p.imageUrl});
    setImageFiles(photos.map(x=>({key:String(x.id),id:x.id,previewUrl:x.url})));
    setClip(media.find(x=>x.contentType.startsWith("video/")) || null);
    version.current=p.version;
    setLoaded(true);
  }
  useEffect(()=>{
    if(!id || !product.data?.id) return;
    let active=true;
    api('/api/products/'+id+'/images').then(rows=>{if(active) hydrate(product.data,rows)})
      .catch(e=>{if(active)setError(e.message)});
    return ()=>{active=false};
  },[id,product.data]);
  function move(from,to){
    if(from<0 || from>=imageFiles.length || to<0 || to>=imageFiles.length) return;
    const next=[...imageFiles];
    next.splice(to,0,next.splice(from,1)[0]);
    setImageFiles(next);
  }
  function chooseClip(e){
    const file=e.target.files[0];
    e.target.value="";
    if(!file)return;
    if(!["video/mp4","video/webm"].includes(file.type)||!file.size||file.size>52428800)
      return setError("Chọn video MP4 hoặc WebM tối đa 50 MB.");
    setChecking(true);
    const url=URL.createObjectURL(file), probe=document.createElement("video");
    probe.preload="metadata";
    probe.onloadedmetadata=probe.onerror=()=>{
      setChecking(false);
      if(probe.videoWidth && probe.duration>0 && probe.duration<=60){
        setClip({file,url});setError("");
      }else{
        URL.revokeObjectURL(url);setError("Không đọc được video hoặc video dài hơn 60 giây.");
      }
    };
    probe.src=url;
  }
  const [persistedProductId, setPersistedProductId] = useState(null);
  const [startingPrice, setStartingPrice] = useState("1000000");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { onBusyChange?.(busy); }, [busy, onBusyChange]);

  useEffect(() => {
    imageFilesRef.current = imageFiles;
  }, [imageFiles]);

  useEffect(
    () => () => imageFilesRef.current.forEach(({ previewUrl }) => URL.revokeObjectURL(previewUrl)),
    [],
  );

  const local = (x) =>
    x
      ? new Date(
          parseApiDate(x).getTime() -
            parseApiDate(x).getTimezoneOffset() * 60000,
        )
          .toISOString()
          .slice(0, 16)
      : "";

  useEffect(() => {
    if (id && product.data?.id) {
      const p = product.data;
      setName(p.name || "");
      setCategoryId(p.categoryId ? String(p.categoryId) : "");
      setDescription(p.description || "");

      setStartingPrice(String(p.startingPrice || 1000000));
      setStartTime(local(p.startTime));
      setEndTime(local(p.endTime));
    } else if (!id) {
      const now = new Date();
      const s = new Date(now.getTime() + 10 * 60000);
      const e = new Date(now.getTime() + 3 * 86400000);
      const formatIso = (d) =>
        new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
      setStartTime(formatIso(s));
      setEndTime(formatIso(e));
    }
  }, [id, product.data]);

  const setDurationDays = (days) => {
    const base = startTime ? new Date(startTime) : new Date();
    const newEnd = new Date(base.getTime() + days * 86400000);
    const formatIso = (d) =>
      new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    setEndTime(formatIso(newEnd));
  };

  const handleNext = (e) => {
    e.preventDefault();
    setError("");
    if (step === 1) {
      if (!name.trim()) {
        setError("Vui lòng nhập tên sản phẩm.");
        return;
      }
      setStep(2);
    } else if (step === 2) {
      setStep(3);
    } else if (step === 3) {
      const price = Number(startingPrice);
      if (!price || price < 1000) {
        setError("Giá khởi điểm tối thiểu phải từ 1.000 ₫.");
        return;
      }
      const s = new Date(startTime);
      const en = new Date(endTime);
      if (s <= new Date()) {
        setError("Thời gian bắt đầu phải ở tương lai.");
        return;
      }
      if (en <= s) {
        setError("Thời gian kết thúc phải sau thời gian bắt đầu.");
        return;
      }
      setStep(4);
    }
  };

  const handleImageSelection = (e) => {
    const selected = Array.from(e.currentTarget.files || []);
    e.currentTarget.value = "";
    if(imageFiles.length+selected.length>10)return setError("Tối đa 10 ảnh. Vui lòng chọn ít ảnh hơn.");
    const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"];
    const valid = [];
    const rejected = [];

    selected.forEach((file, index) => {
      if (!allowedTypes.includes(file.type)) {
        rejected.push(`${file.name}: chỉ chấp nhận JPEG, PNG, WebP hoặc GIF`);
      } else if (file.size === 0) {
        rejected.push(`${file.name}: tệp ảnh rỗng`);
      } else if (file.size > 5 * 1024 * 1024) {
        rejected.push(`${file.name}: dung lượng vượt quá 5 MB`);
      } else {
        valid.push({
          key: `${Date.now()}-${index}-${Math.random().toString(36).slice(2)}`,
          file,
          previewUrl: URL.createObjectURL(file),
        });
      }
    });

    if (rejected.length) setError(rejected.join(". "));
    else setError("");
    if (valid.length) setImageFiles((current) => [...current, ...valid]);
  };

  const removeSelectedImage = (key) => {
    setImageFiles((current) => {
      const selected = current.find((image) => image.key === key);
      if (selected) URL.revokeObjectURL(selected.previewUrl);
      return current.filter((image) => image.key !== key);
    });
  };

  const submit = async (e, publish = true) => {
    e?.preventDefault();
    setBusy(true);
    setError("");
    try {
      const start = new Date(startTime);
      const end = new Date(endTime);
      if (start <= new Date() || end <= start) {
        throw new Error("Thời gian bắt đầu phải ở tương lai và thời gian kết thúc phải sau thời gian bắt đầu.");
      }
      const fullDesc = description.trim()
        ? `[Tình trạng: ${condition}]\n${description.trim()}`
        : `[Tình trạng: ${condition}]`;
      let targetId = id || persistedProductId;
      let currentProduct = targetId ? await api(`/api/products/${targetId}`) : null;
      if(!loaded || checking) throw new Error("Chờ tải xong ảnh và kiểm tra video.");
      if (publish && imageFiles.length === 0) {
        throw new Error("Vui lòng tải ít nhất một ảnh từ thiết bị trước khi đăng sản phẩm.");
      }
      const body = {
        name: name.trim(),
        description: fullDesc,
        startingPrice: Number(startingPrice),
        startTime: start.toISOString(),
        endTime: end.toISOString(),
        categoryId: categoryId ? Number(categoryId) : null,
        publish,
      };

      const creating = !targetId;
      if (creating) {
        currentProduct = await json("POST", "/api/products", {
          ...body,
          imageUrl: null,
          publish: false,
        });
        targetId = currentProduct.id;
        setPersistedProductId(targetId);
      }

      const media=new FormData();
      let n=0;
      for(const x of imageFiles){
        if(x.file) media.append("photos",x.file);
        media.append("order",String(x.file ? -(++n) : x.id));
      }
      if(clip?.file) media.append("video",clip.file);
      media.append("keepVideo",String(Boolean(clip && !clip.file)));
      media.append("version",version.current ?? currentProduct.version);
      await api('/api/products/'+targetId+'/media',{method:"PUT",body:media});
      currentProduct=await api('/api/products/'+targetId);
      hydrate(currentProduct,await api('/api/products/'+targetId+'/images'));
      imageFiles.filter(x=>x.file).forEach(x=>URL.revokeObjectURL(x.previewUrl));
      let saved = currentProduct;
      if (id || !creating || publish) {
        saved = await json("PUT", `/api/products/${targetId}`, {
          ...body,
          version: currentProduct.version,
          imageUrl: currentProduct.imageUrl,
        });
      }
      const notice = publish
        ? id ? "Đã lưu và công bố phiên đấu giá." : "Đã đăng sản phẩm lên sàn."
        : "Đã lưu sản phẩm ở trạng thái bản nháp.";
      notify ? notify(notice) : alert(notice);
      if (onSaved) onSaved(saved);
      else go(`/product/${saved.id}`);
    } catch (x) {
      setError(x.message || "Không thể lưu sản phẩm.");
    } finally {
      setBusy(false);
    }
  };

  if (product.loading || product.error) return <Feedback {...product} />;
  if (categories.loading || categories.error) return <Feedback {...categories} />;
  const x = product.data || {};
  if (
    id &&
    (x.sellerId !== user.id ||
      !["Scheduled", "Draft"].includes(x.status) ||
      parseApiDate(x.startTime) <= new Date())
  )
    return <p className="empty">Bạn không thể sửa phiên này vì đã bắt đầu hoặc không thuộc quyền sở hữu.</p>;

  const selectedCategoryObj = categories.data?.find((c) => String(c.id) === String(categoryId));

  return (
    <div className="product-wizard-wrap">
      <div className="wizard-header">
        {!modal && <div className="breadcrumb" style={{ marginBottom: 8 }}>
          <a href="#/my-products">Sản phẩm của tôi</a>
          <span>/</span>
          <b>{id ? "Chỉnh sửa sản phẩm" : "Đăng sản phẩm mới"}</b>
        </div>}
        {!modal && <h1>{id ? "Chỉnh sửa phiên đấu giá" : "Đăng sản phẩm lên sàn đấu giá"}</h1>}
        <p className="muted">
          Hoàn thành 4 bước bên dưới để niêm yết sản phẩm và thiết lập phiên đấu giá minh bạch trên Auctora.
        </p>

        <div className="wizard-progress">
          {[
            { num: 1, title: "Thông tin" },
            { num: 2, title: "Ảnh & Video" },
            { num: 3, title: "Đấu giá" },
            { num: 4, title: "Xác nhận" },
          ].map((s) => (
            <div
              key={s.num}
              className={`wizard-step-node ${step === s.num ? "active" : step > s.num ? "completed" : ""}`}
              onClick={() => step > s.num && setStep(s.num)}
            >
              <div className="step-circle">{step > s.num ? "✓" : s.num}</div>
              <div className="step-label">{s.title}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="panel wizard-card">
        {error && <div className="notice error" style={{ marginBottom: 18 }}>{error}</div>}

        {step === 1 && (
          <form onSubmit={handleNext}>
            <h2>Bước 1: Thông tin cơ bản</h2>
            <p className="muted small">
              Cung cấp thông tin chi tiết, trung thực để người mua an tâm tham gia trả giá.
            </p>

            <div className="field">
              <div className="field-header-flex">
                <label htmlFor="pname">Tên sản phẩm *</label>
                <small className="muted">{name.length}/200 ký tự</small>
              </div>
              <input
                id="pname"
                type="text"
                required
                maxLength={200}
                placeholder="Ví dụ: Xe đạp Trek FX 2 Disc Gen 3 - Size M"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div className="form-grid">
              <div className="field">
                <label htmlFor="pcat">Danh mục sản phẩm *</label>
                <select
                  id="pcat"
                  required
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                >
                  <option value="">-- Chọn danh mục --</option>
                  {categories.data?.map((c) => (
                    <option value={c.id} key={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="pcond">Tình trạng sản phẩm *</label>
                <select
                  id="pcond"
                  value={condition}
                  onChange={(e) => setCondition(e.target.value)}
                >
                  <option value="Mới 100% nguyên hộp">Mới 100% nguyên hộp</option>
                  <option value="Đã qua sử dụng (đẹp 99%)">Đã qua sử dụng (đẹp 99%)</option>
                  <option value="Đã qua sử dụng còn tốt">Đã qua sử dụng còn tốt</option>
                  <option value="Đồ cổ / Sưu tầm vintage">Đồ cổ / Sưu tầm vintage</option>
                  <option value="Có vết xước nhẹ">Có vết xước nhẹ</option>
                </select>
              </div>
            </div>

            <div className="field">
              <label htmlFor="pdesc">Mô tả sản phẩm</label>
              <textarea
                id="pdesc"
                rows={5}
                maxLength={2000}
                placeholder="Mô tả chi tiết nguồn gốc, tình trạng thực tế, bảo hành, phụ kiện đi kèm..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <div className="wizard-actions">
              <button type="button" className="btn ghost" onClick={() => onClose ? onClose() : go("/my-products")}>
                Hủy bỏ
              </button>
              <button type="submit" className="btn dark">
                Tiếp tục: Thêm ảnh & video →
              </button>
            </div>
          </form>
        )}

        {step === 2 && (
          <form onSubmit={handleNext}>
            <h2>Bước 2 · Hình ảnh &amp; Video</h2>
            <fieldset className="media-picker" disabled={busy || !loaded}>
              <legend>Ảnh sản phẩm · {imageFiles.length}/10</legend>
              <p>JPEG, PNG, WebP hoặc GIF · tối đa 5 MB mỗi ảnh</p>
              <input type="file" multiple accept="image/jpeg,image/png,image/webp,image/gif" aria-label="Thêm ảnh" onChange={handleImageSelection}/>
              <h3>Xem trước sản phẩm</h3>
              <p>Ảnh đầu tiên là ảnh đại diện. Kéo thả hoặc dùng mũi tên để đổi vị trí.</p>
              <div className="media-grid">
                {imageFiles.map((x,i)=><div key={x.key} draggable={!busy}
                  onDragStart={e=>e.dataTransfer.setData("text/plain",x.key)}
                  onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(!busy)move(imageFiles.findIndex(a=>a.key===e.dataTransfer.getData("text/plain")),i)}}>
                  <img draggable={false} src={x.previewUrl} alt={"Ảnh "+(i+1)}/>
                  {i===0?<strong>Ảnh đại diện</strong>:<button type="button" onClick={()=>move(i,0)}>Làm ảnh đại diện</button>}
                  <div><button type="button" aria-label={"Chuyển ảnh "+(i+1)+" về trước"} disabled={!i} onClick={()=>move(i,i-1)}>←</button>
                  <button type="button" onClick={()=>removeSelectedImage(x.key)}>Bỏ ảnh</button>
                  <button type="button" aria-label={"Chuyển ảnh "+(i+1)+" ra sau"} disabled={i===imageFiles.length-1} onClick={()=>move(i,i+1)}>→</button></div>
                </div>)}
              </div>
              <h3>Video sản phẩm · Không bắt buộc</h3>
              <p>1 video MP4 hoặc WebM · tối đa 50 MB và 60 giây</p>
              {clip && <><video controls playsInline preload="metadata" src={clip.url}/><button type="button" onClick={()=>setClip(null)}>Bỏ video</button></>}
              <label>{clip?"Thay video":"Chọn video"}<input type="file" disabled={checking} accept="video/mp4,video/webm" onChange={chooseClip}/></label>
              {checking && <p role="status">Đang kiểm tra video…</p>}
            </fieldset>

            <div className="wizard-actions">
              <button type="button" className="btn secondary" disabled={busy} onClick={() => setStep(1)}>
                ← Quay lại bước 1
              </button>
              <button type="submit" className="btn dark" disabled={busy}>
                Tiếp tục: Thiết lập đấu giá →
              </button>
            </div>
          </form>
        )}

        {step === 3 && (
          <form onSubmit={handleNext}>
            <h2>Bước 3: Thiết lập đấu giá & Thời gian</h2>
            <p className="muted small">
              Quy định mức giá khởi điểm và thời gian mở/đóng phiên đấu giá tự động.
            </p>

            <div className="field">
              <label htmlFor="pprice">Giá khởi điểm (VND) *</label>
              <div className="bid-input-wrap">
                <input
                  id="pprice"
                  type="text"
                  inputMode="numeric"
                  required
                  value={startingPrice ? Number(startingPrice.replace(/\D/g, "")).toLocaleString("vi-VN") : ""}
                  onChange={(e) => setStartingPrice(e.target.value.replace(/\D/g, ""))}
                  className="bid-input-currency"
                />
                <span className="bid-currency-symbol">₫</span>
              </div>
              {startingPrice && Number(startingPrice) > 0 && (
                <div className="bid-amount-preview">
                  <div className="bid-preview-words">
                    Bằng chữ: <em>{numberToVietnameseWords(Number(startingPrice))}</em>
                  </div>
                </div>
              )}
            </div>

            <div className="form-grid">
              <div className="field">
                <label htmlFor="pstart">Thời gian bắt đầu *</label>
                <input
                  id="pstart"
                  type="datetime-local"
                  required
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                />
                <small className="muted">Khuyến nghị: để cách hiện tại ít nhất 5-10 phút.</small>
              </div>

              <div className="field">
                <label htmlFor="pend">Thời gian kết thúc *</label>
                <input
                  id="pend"
                  type="datetime-local"
                  required
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                />
                <div className="duration-shortcuts">
                  <span className="small muted">Chọn nhanh:</span>
                  {[1, 3, 5, 7].map((days) => (
                    <button
                      type="button"
                      key={days}
                      className="duration-pill"
                      onClick={() => setDurationDays(days)}
                    >
                      {days} ngày
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="wizard-actions">
              <button type="button" className="btn secondary" onClick={() => setStep(2)}>
                ← Quay lại bước 2
              </button>
              <button type="submit" className="btn dark">
                Tiếp tục: Xác nhận thông tin →
              </button>
            </div>
          </form>
        )}

        {step === 4 && (
          <div>
            <h2>Bước 4: Xác nhận & Đăng bán</h2>
            <p className="muted small">
              Kiểm tra lại toàn bộ thông tin trước khi chính thức niêm yết sản phẩm lên sàn Auctora.
            </p>

            <div className="wizard-confirmation-grid">
              <div className="wizard-preview-col">
                {clip && <video style={{width:"100%",maxHeight:240}} controls playsInline src={clip.url}/>}
                <div className="card preview-card-box">
                  <div className="card-image">
                    {imageFiles[0]?.previewUrl ? (
                      <img
                        src={imageFiles[0]?.previewUrl}
                        alt={name}
                      />
                    ) : (
                      <div className="preview-placeholder">Chưa chọn ảnh sản phẩm</div>
                    )}
                    <span className="seller-badge-pos">
                      <Badge value="Scheduled" />
                    </span>
                  </div>
                  <div className="card-body">
                    <div className="seller-category-tag">{selectedCategoryObj?.name || "Chưa phân loại"}</div>
                    <h3>{name || "Tên sản phẩm"}</h3>
                    <div className="seller-price-info">
                      <small>Giá khởi điểm</small>
                      <strong>{money(Number(startingPrice) || 0)}</strong>
                    </div>
                    <div className="muted small">
                      Bằng chữ: <em>{numberToVietnameseWords(Number(startingPrice) || 0)}</em>
                    </div>
                  </div>
                </div>
              </div>

              <div className="wizard-summary-col">
                <table className="spec-table wizard-summary-table">
                  <tbody>
                    <tr>
                      <th>Tên sản phẩm</th>
                      <td><strong>{name}</strong></td>
                    </tr>
                    <tr>
                      <th>Danh mục</th>
                      <td>{selectedCategoryObj?.name || "Chưa chọn"}</td>
                    </tr>
                    <tr>
                      <th>Tình trạng</th>
                      <td>{condition}</td>
                    </tr>
                    <tr>
                      <th>Giá khởi điểm</th>
                      <td><strong style={{ color: "var(--green-dark)" }}>{money(Number(startingPrice) || 0)}</strong></td>
                    </tr>
                    <tr>
                      <th>Bắt đầu</th>
                      <td>{date(startTime)}</td>
                    </tr>
                    <tr>
                      <th>Kết thúc</th>
                      <td>{date(endTime)}</td>
                    </tr>
                    <tr>
                      <th>Mô tả</th>
                      <td style={{ whiteSpace: "pre-wrap" }}>{description || "Chưa có mô tả"}</td>
                    </tr>
                  </tbody>
                </table>

                <div className="wizard-policy-box">
                  <h4>📋 Cam kết người bán</h4>
                  <ul className="small muted" style={{ paddingLeft: 18, margin: "6px 0 0" }}>
                    <li>Tôi cam kết sản phẩm đúng với hình ảnh và mô tả tình trạng thực tế.</li>
                    <li>Tôi hiểu rằng phiên đấu giá khi đã có người đặt giá sẽ không thể tự ý hủy bỏ.</li>
                    <li>Sẵn sàng hỗ trợ vận chuyển và xác nhận giao dịch khi có người thắng phiên.</li>
                  </ul>
                </div>
              </div>
            </div>

            <div className="wizard-actions" style={{ marginTop: 24 }}>
              <button type="button" className="btn secondary" disabled={busy} onClick={() => setStep(3)}>
                ← Quay lại bước 3
              </button>
              {(!id || x.status === "Draft") && (
                <button type="button" className="btn secondary" disabled={busy} onClick={(e) => submit(e, false)}>
                  {busy ? "Đang xử lý…" : "Lưu bản nháp"}
                </button>
              )}
              <button type="button" className="btn dark" disabled={busy} onClick={submit}>
                {busy ? "Đang xử lý…" : id ? x.status === "Draft" ? "Đăng đấu giá" : "Lưu thay đổi sản phẩm" : "🚀 Xác nhận & Đăng sản phẩm"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}


export function Orders({ user, notify }) {
  const [selected,setSelected] = useState(null);
  const [saving,setSaving] = useState(false);
  const r = useRemote(() => api("/api/Orders/me"), []);
  return (
    <>
      <div className="section-head">
        <h1>Đơn hàng của tôi</h1>
      </div>
      <Feedback {...r} />
      <div className="panel table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Mã</th>
              <th>Sản phẩm</th>
              <th>Giá chốt</th>
              <th>Vai trò</th>
              <th>Trạng thái</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {r.data?.map((o) => (
              <tr key={o.id}>
                <td>#{o.id}</td>
                <td>{o.productName}</td>
                <td>{money(o.finalPrice)}</td>
                <td>
                  {o.buyerId === getSession()?.user.id
                    ? "Người mua"
                    : "Người bán"}
                </td>
                <td>
                  <Badge value={o.status} />
                </td>
                <td>
                  <button
                    className="btn secondary"
                    aria-haspopup="dialog" aria-label={`Chi tiết đơn hàng #${o.id}`}
                    onClick={() => setSelected(o.id)}
                  >
                    Chi tiết
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!r.loading && !r.error && !r.data?.length && (
          <div className="empty">Chưa có đơn hàng liên quan.</div>
        )}
      </div>
      {selected && (
        <Modal title={`Đơn hàng #${selected}`} className="order-dialog" busy={saving} onClose={() => setSelected(null)}>
          <OrderDetail key={selected} id={selected} user={user} notify={notify} onBusy={setSaving} onChanged={r.reload} />
        </Modal>
      )}
    </>
  );
}
export function OrderDetail({ id, user, notify, onBusy, onChanged }) {
  const [section,setSection] = useState("info");
  const r = useRemote(() => api(`/api/Orders/${id}`), [id]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState("BANK_TRANSFER_DEMO");
  const mutate = async (method, path, body, successMessage = "Đã cập nhật đơn hàng.") => {
    if (busy) return;
    setBusy(true);
    onBusy?.(true);
    setError("");
    try {
      await json(method, path, { ...body, version: r.data.version });
      notify(successMessage);
      setSection("info");
      await r.reload();
    } catch (e) {
      setError(e.message);
      await r.reload();
    } finally {
      setBusy(false);
      onBusy?.(false);
      onChanged?.();
    }
  };
  const o = r.data;
  const canPay = o && user.id === o.buyerId && user.role === "User" &&
    o.status === "Pending" && o.paymentStatus === "UNPAID";
  return (
    <>
      <Feedback {...r} />
      {o && (
        <div className={onBusy ? "order-body" : "panel form-wrap order-body"}>
          {!onBusy && <h1>Đơn hàng #{id}</h1>}
          <div className="order-summary">
            <div><h2>{o.productName}</h2><small>{date(o.createdAt)}</small></div>
            <div><strong>{money(o.finalPrice)}</strong><Badge value={o.status} /></div>
          </div>
          <nav className="order-switch" aria-label="Nội dung đơn hàng">
            {[["info","Thông tin"],["shipping","Giao nhận"],["pay","Thanh toán"],["history","Lịch sử"]].map(([key,label]) =>
              <button type="button" key={key} disabled={busy} aria-pressed={section===key} onClick={()=>{setSection(key);setError("")}}>{label}</button>)}
          </nav>
          {error && <div role="alert" className="notice error">{error}</div>}
          {section==="info" && <>
            <dl className="order-facts">
              <div><dt>Người mua</dt><dd>{o.buyerName}</dd></div>
              <div><dt>Người bán</dt><dd>{o.sellerName}</dd></div>
              <div><dt>Người nhận</dt><dd>{[o.recipientName,o.recipientPhone].filter(Boolean).join(" · ") || "Chưa cập nhật"}</dd></div>
              <div><dt>Địa chỉ giao hàng</dt><dd>{o.shippingAddress || "Chưa cập nhật"}</dd></div>
              {o.completedAt && <div><dt>Hoàn tất</dt><dd>{date(o.completedAt)}</dd></div>}
            </dl>
            {o.cancellationReason && <p>Lý do hủy: {o.cancellationReason}</p>}
            {user.id===o.buyerId && ["Pending","Paid"].includes(o.status) && <div className="order-buttons">
              <button className="btn secondary" onClick={()=>setSection("shipping")}>Cập nhật giao nhận</button>
              {canPay && <button className="btn dark" onClick={()=>setSection("pay")}>Thanh toán demo</button>}
            </div>}
          </>}
          {section==="pay" && <>
          {!canPay && <p>{o.paymentStatus==="PAID" ? "Đã thanh toán" : "Chưa thanh toán"}{o.paidAt && " · "+date(o.paidAt)}</p>}
          {canPay && (
            <section className="demo-payment" aria-labelledby="demo-payment-title">
              <div className="demo-payment-heading">
                <div>
                  <span className="demo-payment-kicker">DEMO PAYMENT</span>
                  <h2 id="demo-payment-title">Chọn phương thức thanh toán</h2>
                </div>
                <span className="demo-payment-notice">Không dùng tiền thật</span>
              </div>
              <div className="demo-payment-methods" role="radiogroup" aria-label="Phương thức thanh toán demo">
                {[
                  ["BANK_TRANSFER_DEMO", "Chuyển khoản ngân hàng", "VietQR minh họa · Demo"],
                  ["MOMO_DEMO", "Ví MoMo", "Mô phỏng ví điện tử · Demo"],
                ].map(([method, label, description]) => (
                  <button
                    key={method}
                    type="button"
                    role="radio"
                    aria-checked={paymentMethod === method}
                    className={`demo-payment-method${paymentMethod === method ? " selected" : ""}`}
                    onClick={() => setPaymentMethod(method)}
                  >
                    <span className={`demo-payment-mark ${method === "MOMO_DEMO" ? "momo" : "bank"}`}>
                      {method === "MOMO_DEMO" ? "M" : "QR"}
                    </span>
                    <span><strong>{label}</strong><small>{description}</small></span>
                    <span className="demo-payment-radio" aria-hidden="true" />
                  </button>
                ))}
              </div>
              <div className="demo-payment-instructions">
                {paymentMethod === "BANK_TRANSFER_DEMO" ? (
                  <>
                    <div className="demo-qr" aria-hidden="true">
                      <svg viewBox="0 0 96 96">
                        <rect width="96" height="96" rx="4" fill="white" />
                        <path d="M8 8h28v28H8zm6 6v16h16V14zm42-6h28v28H56zm6 6v16h16V14zM8 56h28v28H8zm6 6v16h16V62zm34-52h6v6h-6zm0 12h6v6h-6zm-8 8h6v6h-6zm8 8h6v6h-6zm12 8h6v6h-6zm12 0h6v6h-6zm-36 8h6v6h-6zm12 0h6v6h-6zm24 0h6v6h-6zm-36 8h6v6h-6zm12 0h6v6h-6zm12 0h6v6h-6zm12 0h6v6h-6zm-24 8h6v6h-6zm12 0h6v6h-6zm12 0h6v6h-6zm-36 8h6v6h-6zm12 0h6v6h-6zm24 0h6v6h-6z" fill="#172b25" />
                        <text x="48" y="52" textAnchor="middle" fill="#146657" fontSize="10" fontWeight="700">DEMO</text>
                      </svg>
                    </div>
                    <p><strong>QR minh họa</strong><br />Không thể dùng để chuyển khoản. Bấm nút bên dưới để hoàn tất thanh toán giả lập.</p>
                  </>
                ) : (
                  <p><strong>Ví MoMo Demo</strong><br />Giao dịch chỉ mô phỏng trong Auctora, không mở ứng dụng ví và không trừ tiền.</p>
                )}
              </div>
              <div className="demo-payment-total">
                <span>Số tiền cần thanh toán</span>
                <strong>{money(o.finalPrice)}</strong>
              </div>
              <button
                type="button"
                className="btn dark demo-payment-submit"
                disabled={busy}
                onClick={() => mutate("POST", `/api/Orders/${id}/payment`, { paymentMethod }, "Thanh toán demo thành công.")}
              >
                {busy ? "Đang xử lý demo…" : "Thanh toán Demo"}
              </button>
            </section>
          )}
          {o.paymentStatus === "PAID" && o.paymentMethod && (
            <section className="demo-payment-success" role="status">
              <span className="demo-success-icon" aria-hidden="true">✓</span>
              <div>
                <span className="demo-payment-kicker">DEMO PAYMENT</span>
                <h2>Thanh toán thành công!</h2>
                <strong className="demo-success-amount">{money(o.finalPrice)}</strong>
                {o.paymentTransactionId && <p>Mã giao dịch: <code>{o.paymentTransactionId}</code></p>}
                <p>Không phát sinh giao dịch tiền thật.</p>
              </div>
            </section>
          )}
          </>}
          <div hidden={section!=="shipping"}>
          {!(user.id===o.buyerId && ["Pending","Paid"].includes(o.status)) && <p>{[o.recipientName,o.recipientPhone,o.shippingAddress].filter(Boolean).join(" · ") || "Chưa cập nhật thông tin giao nhận."}</p>}
          {user.id === o.buyerId && ["Pending", "Paid"].includes(o.status) && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                mutate("PATCH", `/api/Orders/${id}/shipping-address`, {
                  shippingAddress: values(e).shippingAddress,
                  recipientName: values(e).recipientName,
                  recipientPhone: values(e).recipientPhone,
                });
              }}
            >
              <Field
                label="Địa chỉ giao hàng"
                name="shippingAddress"
                value={o.shippingAddress}
                maxLength={500}
                required
              />
               <Field label="Tên người nhận" name="recipientName" value={o.recipientName} maxLength={200} required />
               <Field label="Điện thoại người nhận" name="recipientPhone" value={o.recipientPhone} maxLength={20} required />
               <button className="btn dark" disabled={busy}>Lưu địa chỉ</button>
            </form>
          )}
          </div>
          {section==="info" && (user.id === o.sellerId || user.role === "Admin") &&
            ["Pending", "Paid"].includes(o.status) && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  mutate("PATCH", `/api/Orders/${id}/status`, {
                    status: values(e).status,
                    note: values(e).note,
                  });
                }}
              >
                <div className="field">
                  <label htmlFor="orderStatus">Chuyển trạng thái</label>
                  <select id="orderStatus" name="status">
                    {(o.status === "Pending"
                      ? ["Cancelled"]
                      : ["Delivered"]
                    ).map((s) => (
                      <option key={s} value={s}>
                        {
                          {
                            Delivered: "Xác nhận đã giao hàng",
                            Cancelled: "Đã hủy",
                          }[s]
                        }
                      </option>
                    ))}
                  </select>
                </div>
                <p className="muted small">Chỉ người mua mới có thể hoàn tất thanh toán demo; người bán xác nhận giao hàng sau khi thanh toán.</p>
                <Field label="Ghi chú (bắt buộc khi hủy)" name="note" maxLength={500} />
                <button className="btn secondary" disabled={busy}>Cập nhật trạng thái</button>
              </form>
            )}
          {section==="history" && <OrderHistory id={id} version={o.version} />}
          {user.role !== "Admin" && !busy && <a className="order-help" href={`#/contact?orderId=${id}`}>Yêu cầu hỗ trợ đơn hàng →</a>}
        </div>
      )}
    </>
  );
}
export function Notifications({ notify }) {
  const [busy, setBusy] = useState(false);
  const r = useRemote(() => api("/api/Notifications/me"), []);
  const myBids = useRemote(
    () => api("/api/users/me/bids?page=1&pageSize=100"),
    [],
  );
  const liveError = useAuctionUpdates(
    [
      ...(r.data || []).map((notification) => notification.productId),
      ...(myBids.data?.items || []).map((bid) => bid.productId),
    ].filter(Boolean),
    () => r.reload(),
  );
  const update = async (path) => {
    if (busy) return;
    setBusy(true);
    try {
      await api(path, { method: "PATCH" });
      await r.reload();
    } catch (e) {
      notify(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <div className="section-head">
        <h1>Thông báo</h1>
        <button
          className="btn secondary"
          disabled={busy || !r.data?.some((n) => !n.isRead)}
          onClick={() => update("/api/Notifications/read-all")}
        >
          Đọc tất cả
        </button>
      </div>
      <Feedback {...r} />
      {liveError && <p className="muted small" role="status">Thông báo mới có thể chưa hiện cho đến khi tải lại trang.</p>}
      <div className="panel">
        {r.data?.map((n) => (
          <div
            className={`notification ${n.isRead ? "" : "unread"}`}
            key={n.id}
          >
            <div className="meta-row">
              <h3>{n.title}</h3>
              <span className="small muted">{date(n.createdAt)}</span>
            </div>
            <p>{n.message}</p>
            {(n.ticketId || n.orderId || n.productId) && <a className="btn secondary" href={n.ticketId ? `#/support/${n.ticketId}` : n.orderId ? `#/order/${n.orderId}` : `#/product/${n.productId}`}>Xem chi tiết</a>}
            {!n.isRead && (
              <button
                className="btn secondary"
                onClick={() => update(`/api/Notifications/${n.id}/read`)}
                disabled={busy}
              >
                Đánh dấu đã đọc
              </button>
            )}
          </div>
        ))}
        {!r.loading && !r.error && !r.data?.length && (
          <div className="empty">Chưa có thông báo.</div>
        )}
      </div>
    </>
  );
}
export function Profile(props) { return <ProfilePage {...props} />; }
const myAuctionStatusLabel = {
  Scheduled: "Sắp diễn ra",
  Active: "Đang diễn ra",
  Completed: "Đã kết thúc",
  Cancelled: "Đã hủy",
};
const participantStatusLabel = {
  Scheduled: "Đã tham gia",
  Leading: "Đang dẫn đầu",
  Outbid: "Bị vượt giá",
  Won: "Đã thắng",
  Lost: "Không thắng",
  Unsold: "Không bán được",
  Cancelled: "Phiên đã hủy",
};

function ParticipantBadge({ status }) {
  return (
    <span className={`my-auction-status ${status.toLowerCase()}`}>
      {participantStatusLabel[status] || status}
    </span>
  );
}

export function MyBids({ go }) {
  const [tab, setTab] = useState("auctions");
  const [page, setPage] = useState(1);
  const [historyPage, setHistoryPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [sort, setSort] = useState("recent");
  const [historyItem, setHistoryItem] = useState(null);
  const [detailPage, setDetailPage] = useState(1);

  const auctions = useRemote(
    () => api(`/api/users/me/auctions?${query({
      page,
      pageSize: 20,
      status: statusFilter,
      q: search.trim(),
      from: from || undefined,
      to: to || undefined,
      sort,
    })}`),
    [page, statusFilter, search, from, to, sort],
  );
  const bids = useRemote(
    () => api(`/api/users/me/bids?page=${historyPage}&pageSize=20`),
    [historyPage],
  );
  const detailHistory = useRemote(
    () => historyItem
      ? api(`/api/users/me/auctions/${historyItem.productId}/bids?page=${detailPage}&pageSize=50`)
      : Promise.resolve({ items: [], page: 1, pageSize: 50, totalCount: 0 }),
    [historyItem?.productId, detailPage],
  );
  const liveError = useAuctionUpdates(
    (auctions.data?.items || [])
      .filter((item) => item.auctionStatus === "Active")
      .map((item) => item.productId),
    () => {
      auctions.reload();
      bids.reload();
      detailHistory.reload();
    },
  );
  const summary = auctions.data?.summary || {};
  const currentUserId = Number(getSession()?.user?.id);

  const setAuctionFilter = (value) => {
    setStatusFilter(value);
    setPage(1);
  };
  const resetFilters = () => {
    setStatusFilter("all");
    setSearch("");
    setFrom("");
    setTo("");
    setSort("recent");
    setPage(1);
  };
  const openHistory = (item) => {
    setHistoryItem(item);
    setDetailPage(1);
  };
  const closeHistory = () => setHistoryItem(null);

  const getBidStatus = (bid) => {
    if (bid.isWinner) return "Đã thắng";
    if (bid.isLeading) return "Đang dẫn đầu";
    if (bid.productStatus === "Cancelled") return "Phiên đã hủy";
    if (bid.productStatus === "Completed") {
      if (bid.winnerId == null) return "Không bán được";
      return bid.winnerId === currentUserId ? "Đã thắng" : "Không thắng";
    }
    if (bid.productStatus === "Scheduled") return "Sắp diễn ra";
    return "Lượt trước";
  };

  return (
    <section className="my-auctions-page">
      <header className="my-auctions-heading">
        <div>
          <span className="eyebrow">TÀI KHOẢN CỦA TÔI</span>
          <h1>Đấu giá của tôi</h1>
          <p>Theo dõi các phiên đã tham gia và toàn bộ lượt đặt giá của bạn.</p>
        </div>
      </header>

      <div className="my-auction-metrics" aria-label="Thống kê phiên đấu giá">
        {[
          ["all", "Tổng phiên", summary.total],
          ["Leading", "Đang dẫn đầu", summary.leading],
          ["Outbid", "Bị vượt giá", summary.outbid],
          ["Won", "Đã thắng", summary.won],
          ["Lost", "Không thắng", summary.lost],
          ["Cancelled", "Đã hủy", summary.cancelled],
        ].map(([filter, label, value]) => (
          <button
            type="button"
            className={`my-auction-metric ${statusFilter === filter ? "selected" : ""}`}
            key={filter}
            onClick={() => { setTab("auctions"); setAuctionFilter(filter); }}
          >
            <strong>{value ?? 0}</strong>
            <span>{label}</span>
          </button>
        ))}
      </div>

      <div className="my-auction-tabs" role="tablist" aria-label="Nội dung đấu giá">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "auctions"}
          className={tab === "auctions" ? "active" : ""}
          onClick={() => setTab("auctions")}
        >
          Phiên đã tham gia
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "bids"}
          className={tab === "bids" ? "active" : ""}
          onClick={() => setTab("bids")}
        >
          Lịch sử đặt giá
        </button>
      </div>

      {tab === "auctions" ? (
        <>
          <div className="my-auction-filters">
            <label className="my-auction-search">
              <span className="sr-only">Tìm sản phẩm hoặc mã phiên</span>
              <input
                type="search"
                placeholder="Tìm sản phẩm hoặc mã phiên..."
                value={search}
                onChange={(event) => { setSearch(event.target.value); setPage(1); }}
              />
            </label>
            <select
              aria-label="Lọc theo trạng thái tham gia"
              value={statusFilter}
              onChange={(event) => setAuctionFilter(event.target.value)}
            >
              <option value="all">Tất cả trạng thái</option>
              <option value="Scheduled">Sắp diễn ra</option>
              <option value="Leading">Đang dẫn đầu</option>
              <option value="Outbid">Bị vượt giá</option>
              <option value="Won">Đã thắng</option>
              <option value="Lost">Không thắng</option>
              <option value="Unsold">Không bán được</option>
              <option value="Cancelled">Đã hủy</option>
            </select>
            <label className="my-auction-date">
              <span className="sr-only">Từ ngày</span>
              <input type="date" value={from} onChange={(event) => { setFrom(event.target.value); setPage(1); }} />
            </label>
            <label className="my-auction-date">
              <span className="sr-only">Đến ngày</span>
              <input type="date" value={to} onChange={(event) => { setTo(event.target.value); setPage(1); }} />
            </label>
            <select
              aria-label="Sắp xếp phiên đấu giá"
              value={sort}
              onChange={(event) => { setSort(event.target.value); setPage(1); }}
            >
              <option value="recent">Tham gia gần nhất</option>
              <option value="ending_soon">Sắp kết thúc</option>
              <option value="price_high">Giá cao nhất</option>
              <option value="price_low">Giá thấp nhất</option>
            </select>
            <button type="button" className="btn secondary" onClick={resetFilters}>
              Đặt lại
            </button>
          </div>

          <Feedback {...auctions} />
          {liveError && (
            <p className="my-auction-live-error" role="status">
              Mất kết nối cập nhật trực tiếp. Dữ liệu có thể chưa mới nhất.
            </p>
          )}
          {!auctions.loading && !auctions.error && auctions.data?.items?.length > 0 && (
            <div className="table-wrap my-auctions-table-wrap">
              <table className="table my-auctions-table">
                <thead>
                  <tr>
                    <th>Sản phẩm</th>
                    <th>Mã phiên</th>
                    <th>Hình thức</th>
                    <th>Giá</th>
                    <th>Lượt đặt</th>
                    <th>Thời gian</th>
                    <th>Trạng thái phiên</th>
                    <th>Kết quả của bạn</th>
                    <th>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {auctions.data.items.map((item) => (
                    <tr key={item.auctionId}>
                      <td data-label="Sản phẩm">
                        <div className="my-auction-product">
                          <img
                            src={item.productImageUrl || "/images/products/fujifilm-xt30-ii.webp"}
                            alt=""
                            onError={(event) => {
                              event.currentTarget.onerror = null;
                              event.currentTarget.src = "/images/products/fujifilm-xt30-ii.webp";
                            }}
                          />
                          <button type="button" className="my-auction-product-link" onClick={() => go(`/product/${item.productId}`)}>
                            {item.productName}
                          </button>
                        </div>
                      </td>
                      <td data-label="Mã phiên">#{item.auctionId}</td>
                      <td data-label="Hình thức">Đấu giá thường</td>
                      <td data-label="Giá">
                        <div className="my-auction-prices">
                          <span><small>Giá hiện tại</small><strong>{money(item.currentPrice)}</strong></span>
                          <span><small>Giá cao nhất của bạn</small><strong>{money(item.myHighestBid)}</strong></span>
                          {item.winningPrice != null && <span><small>Giá chốt</small><strong>{money(item.winningPrice)}</strong></span>}
                        </div>
                      </td>
                      <td data-label="Lượt đặt">
                        <strong>{item.myBidCount}</strong> của bạn
                        <small className="my-auction-total-bids">{item.totalBidCount} lượt toàn phiên</small>
                      </td>
                      <td data-label="Thời gian">
                        <Countdown
                          compact
                          item={{ status: item.auctionStatus, startTime: item.startTime, endTime: item.endTime }}
                        />
                        <small className="my-auction-last-bid">Tham gia: {date(item.lastBidAt)}</small>
                      </td>
                      <td data-label="Trạng thái phiên">
                        <span className={`badge ${item.auctionStatus}`}>
                          {myAuctionStatusLabel[item.auctionStatus] || item.auctionStatus}
                        </span>
                        {item.cancellationReason && <small className="my-auction-cancel-reason">{item.cancellationReason}</small>}
                      </td>
                      <td data-label="Kết quả của bạn"><ParticipantBadge status={item.participantStatus} /></td>
                      <td data-label="Thao tác">
                        <div className="my-auction-actions">
                          <button type="button" className="btn sm secondary" onClick={() => go(`/product/${item.productId}`)}>
                            Xem phiên
                          </button>
                          <button type="button" className="btn sm secondary" onClick={() => openHistory(item)}>
                            Lịch sử
                          </button>
                          {item.isWinner && item.orderId && (
                            <button type="button" className="btn sm" onClick={() => go(`/order/${item.orderId}`)}>
                              Xem đơn hàng
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {!auctions.loading && !auctions.error && !auctions.data?.items?.length && (
            <div className="empty my-auction-empty">
              <h2>Chưa có phiên đấu giá nào</h2>
              <p>Phiên bạn tham gia sẽ xuất hiện tại đây.</p>
              <button type="button" className="btn" onClick={() => go("/auctions")}>Khám phá đấu giá</button>
            </div>
          )}
          <Pager data={auctions.data} page={page} onPage={setPage} />
        </>
      ) : (
        <>
          <Feedback {...bids} />
          {liveError && (
            <p className="my-auction-live-error" role="status">
              Mất kết nối cập nhật trực tiếp. Dữ liệu có thể chưa mới nhất.
            </p>
          )}
          {!bids.loading && !bids.error && bids.data?.items?.length > 0 && (
            <div className="table-wrap my-auctions-table-wrap">
              <table className="table my-auctions-history-table">
                <thead>
                  <tr>
                    <th>Mã lượt</th>
                    <th>Sản phẩm</th>
                    <th>Giá đặt</th>
                    <th>Giá hiện tại</th>
                    <th>Trạng thái</th>
                    <th>Thời điểm</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {bids.data.items.map((bid) => (
                    <tr key={bid.id}>
                      <td data-label="Mã lượt">#{bid.id}</td>
                      <td data-label="Sản phẩm">
                        <button type="button" className="my-auction-product-link" onClick={() => go(`/product/${bid.productId}`)}>
                          {bid.productName || `Sản phẩm #${bid.productId}`}
                        </button>
                      </td>
                      <td data-label="Giá đặt">{money(bid.amount)}</td>
                      <td data-label="Giá hiện tại">{money(bid.currentPrice)}</td>
                      <td data-label="Trạng thái">
                        <span className={`my-auction-history-status ${bid.isLeading ? "leading" : bid.isWinner ? "won" : ""}`}>
                          {getBidStatus(bid)}
                        </span>
                      </td>
                      <td data-label="Thời điểm">{date(bid.bidTime)}</td>
                      <td data-label="Thao tác">
                        <button type="button" className="btn sm secondary" onClick={() => go(`/product/${bid.productId}`)}>
                          Xem phiên
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {!bids.loading && !bids.error && !bids.data?.items?.length && (
            <div className="empty my-auction-empty">
              <h2>Chưa có lượt đặt giá</h2>
              <p>Lịch sử các lượt đặt giá được ghi nhận tại đây.</p>
            </div>
          )}
          <Pager data={bids.data} page={historyPage} onPage={setHistoryPage} />
        </>
      )}

      {historyItem && (
        <Modal title={`Lịch sử đặt giá · ${historyItem.productName}`} onClose={closeHistory}>
          <div className="my-auction-history-summary">
            <img src={historyItem.productImageUrl || "/images/products/fujifilm-xt30-ii.webp"} alt="" />
            <div>
              <strong>{historyItem.productName}</strong>
              <span>Giá hiện tại: {money(historyItem.currentPrice)}</span>
              <span>{participantStatusLabel[historyItem.participantStatus] || historyItem.participantStatus}</span>
            </div>
          </div>
          <Feedback {...detailHistory} />
          {!detailHistory.loading && !detailHistory.error && detailHistory.data?.items?.length > 0 && (
            <div className="table-wrap my-auction-modal-table-wrap">
              <table className="table">
                <thead><tr><th>Mã lượt</th><th>Giá đặt</th><th>Trạng thái</th><th>Thời gian</th></tr></thead>
                <tbody>
                  {detailHistory.data.items.map((bid) => (
                    <tr key={bid.id}>
                      <td>#{bid.id}</td>
                      <td>{money(bid.amount)}</td>
                      <td>
                        <span className={`my-auction-history-status ${bid.isLeading ? "leading" : bid.isWinner ? "won" : ""}`}>
                          {bid.isWinner ? "Lượt thắng" : bid.isLeading ? "Đang dẫn đầu" : "Lượt trước"}
                        </span>
                      </td>
                      <td>{date(bid.bidTime)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {!detailHistory.loading && !detailHistory.error && !detailHistory.data?.items?.length && (
            <div className="empty">Không tìm thấy lịch sử đặt giá của phiên này.</div>
          )}
          <Pager data={detailHistory.data} page={detailPage} onPage={setDetailPage} />
          <div className="dialog-actions">
            <button type="button" className="btn secondary" onClick={closeHistory}>Đóng</button>
          </div>
        </Modal>
      )}
    </section>
  );
}
