import React, { useEffect, useState } from "react";
import { api, date, parseApiDate, money } from "./api";
import { AuctionCard, useApi } from "./widgets";
import { LotPhoto, isPlaceholderImage } from "./Lot";
import { news } from "./content";
import "./home.css";

export function readViewed() {
  try {
    const ids = JSON.parse(localStorage.getItem("Auctora.viewed") || "[]");
    return Array.isArray(ids)
      ? [...new Set(ids.filter(Number.isSafeInteger))].slice(0, 12)
      : [];
  } catch {
    return [];
  }
}
export function rememberViewed(id) {
  try {
    localStorage.setItem(
      "Auctora.viewed",
      JSON.stringify(
        [id, ...readViewed().filter((x) => x !== id)].slice(0, 12),
      ),
    );
  } catch {
    /* Browsing remains available when local storage is disabled. */
  }
}
export function HomeState({ result, children }) {
  if (result.loading)
    return (
      <p className="market-skeleton" role="status">
        Đang tải dữ liệu…
      </p>
    );
  if (result.error)
    return (
      <p className="notice error" role="alert">
        {result.error}
      </p>
    );
  return children(result.data);
}
const categoryLink = (name) =>
  "#/auctions?category=" + encodeURIComponent(name);
function categoryMark(name) {
  if (/công nghệ|điện tử/i.test(name)) return "⌘";
  if (/đồng hồ|trang sức/i.test(name)) return "◷";
  if (/nghệ thuật|đồ cổ/i.test(name)) return "▧";
  if (/xe|phụ tùng/i.test(name)) return "⚙";
  return "◇";
}
function CategoryCover({ category }) {
  const [failed, setFailed] = useState(null);
  if (category.imageUrl && !isPlaceholderImage(category.imageUrl) && failed !== category.imageUrl)
    return <img src={category.imageUrl} alt={category.name} loading="lazy" onError={() => setFailed(category.imageUrl)} />;
  return <span className="home-category-symbol" aria-hidden="true">{categoryMark(category.name)}</span>;
}
export function CategoryGallery({ result }) {
  return (
    <section className="market-section">
      <header>
        <h2>Danh mục nổi bật</h2>
        <a href="#/auctions">Tất cả danh mục →</a>
      </header>
      <HomeState result={result}>
        {(data) => (
          <div className="home-categories">
            {data?.categories?.map((c) => (
              <a href={categoryLink(c.name)} key={c.id}>
                <div className="home-category-image">
                  <CategoryCover category={c}/>
                </div>
                <div>
                  <span aria-hidden="true">{categoryMark(c.name)}</span>
                  <h3>{c.name}</h3>
                  <small>{c.productCount} phiên đang mở hoặc sắp mở</small>
                </div>
              </a>
            ))}
          </div>
        )}
      </HomeState>
    </section>
  );
}
export function Stats({ result }) {
  return (
    <section className="home-stats" aria-label="Thống kê Auctora">
      <HomeState result={result}>
        {(data) =>
          [
            [data?.stats.members, "Thành viên đang hoạt động"],
            [data?.stats.publishedAuctions, "Sản phẩm đã công bố"],
            [data?.stats.deliveredOrders, "Đơn hàng đã giao"],
          ].map(([value, label]) => (
            <div key={label}>
              <strong>{Number(value || 0).toLocaleString("vi-VN")}</strong>
              <span>{label}</span>
            </div>
          ))
        }
      </HomeState>
    </section>
  );
}
export function NewListings({ result, ids, toggle }) {
  return (
    <section className="market-section">
      <header>
        <h2>Sản phẩm mới đăng</h2>
        <a href="#/auctions?sort=newest">Khám phá →</a>
      </header>
      <HomeState result={result}>
        {(data) =>
          data?.newlyListed?.length ? (
            <div className="auction-grid">
              {data.newlyListed.map((item, idx) => (
                <AuctionCard
                  key={item.id}
                  item={item}
                  index={idx}
                  favorite={ids.includes(item.id)}
                  onFavorite={toggle}
                />
              ))}
            </div>
          ) : (
            <p className="empty">
              Chưa có sản phẩm mới đang nhận giá hoặc chờ mở phiên.
            </p>
          )
        }
      </HomeState>
    </section>
  );
}
export function RecentResults({ result }) {
  return (
    <section className="market-section">
      <header>
        <h2>Kết quả đấu giá gần đây</h2>
        <a href="#/auctions?status=Completed">Các phiên đã kết thúc →</a>
      </header>
      <HomeState result={result}>
        {(data) =>
          data?.results?.length ? (
            <div className="home-results">
              {data.results.map((p) => (
                <a href={"#/product/" + p.id} key={p.id}>
                  <div className="home-result-image">
                    <LotPhoto item={p} />
                  </div>
                  <h3>{p.name}</h3>
                  <small>Giá trúng đấu giá</small>
                  <strong>{money(p.finalPrice)}</strong>
                  <time>{date(p.closedAt)}</time>
                </a>
              ))}
            </div>
          ) : (
            <p className="empty">Chưa có kết quả đấu giá.</p>
          )
        }
      </HomeState>
    </section>
  );
}
function localDay(value) {
  const d = typeof value === "string" ? parseApiDate(value) : value;
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
export function AuctionCalendar({ events, loading, error }) {
  const [day, setDay] = useState(() => localDay(new Date())),
    [view, setView] = useState("week");
  const start = new Date(day + "T00:00:00"),
    end = new Date(start);
  if (view === "week") {
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    end.setTime(start.getTime());
    end.setDate(end.getDate() + 7);
  } else if (view === "month") {
    start.setDate(1);
    end.setTime(start.getTime());
    end.setMonth(end.getMonth() + 1);
  } else end.setDate(end.getDate() + 1);
  const selected = events
    .filter((e) => {
      const at = parseApiDate(e.scheduledStartAt);
      return at >= start && at < end;
    })
    .sort(
      (a, b) =>
        parseApiDate(a.scheduledStartAt) - parseApiDate(b.scheduledStartAt),
    );
  return (
    <section className="market-section home-calendar" id="auction-calendar">
      <header>
        <h2>Lịch đấu giá trực tiếp</h2>
        <a href="#/live-auctions">Danh sách sự kiện →</a>
      </header>
      <div className="home-calendar-toolbar">
        <label>
          Ngày xem lịch
          <input
            type="date"
            value={day}
            onChange={(e) => e.target.value && setDay(e.target.value)}
          />
        </label>
        <div role="group" aria-label="Phạm vi lịch">
          {[
            ["day", "Ngày"],
            ["week", "Tuần"],
            ["month", "Tháng"],
          ].map(([key, label]) => (
            <button
              type="button"
              key={key}
              aria-pressed={view === key}
              onClick={() => setView(key)}
            >
              {label}
            </button>
          ))}
        </div>
        <button type="button" onClick={() => setDay(localDay(new Date()))}>
          Hôm nay
        </button>
      </div>
      <p className="muted">
        Từ {start.toLocaleDateString("vi-VN")} đến{" "}
        {new Date(end.getTime() - 1).toLocaleDateString("vi-VN")} · Giờ địa
        phương
      </p>
      {error ? (
        <p className="notice error">{error}</p>
      ) : loading ? (
        <p role="status">Đang tải lịch…</p>
      ) : selected.length ? (
        <div className="home-agenda">
          {selected.map((e) => (
            <a key={e.id} href={"#/live-auctions/" + e.id}>
              <time>{date(e.scheduledStartAt)}</time>
              <b>{e.title}</b>
              <span>
                {e.lotCount} lô ·{" "}
                {e.status === "Live"
                  ? "Đang LIVE"
                  : e.status === "Paused"
                    ? "Tạm dừng"
                    : "Đã công bố"}
              </span>
              <span>Xem lô →</span>
            </a>
          ))}
        </div>
      ) : (
        <p className="empty">
          Chưa có sự kiện được công bố trong khoảng thời gian này.
        </p>
      )}
    </section>
  );
}
export function PersonalPicks({ favorites, toggle }) {
  const [recentIds, setRecentIds] = useState(readViewed);
  const [state, setState] = useState({ loading: true, items: [] });
  useEffect(() => {
    let alive = true;
    const ids = [...new Set([...recentIds, ...favorites])].slice(0, 24);
    if (!ids.length) {
      setState({ loading: false, items: [] });
      return;
    }
    Promise.allSettled(ids.map((id) => api("/api/products/" + id))).then(
      (results) => {
        if (alive)
          setState({
            loading: false,
            items: results
              .filter((x) => x.status === "fulfilled")
              .map((x) => x.value),
            error: results.every((x) => x.status === "rejected")
              ? "Chưa tải được các sản phẩm đã lưu."
              : "",
          });
      },
    );
    return () => {
      alive = false;
    };
  }, [recentIds, JSON.stringify(favorites)]);
  const recent = recentIds
    .map((id) => state.items.find((x) => x.id === id))
    .filter(Boolean)
    .slice(0, 4);
  const category = state.items.find((x) => x.category)?.category;
  const picks = useApi(
    category
      ? "/api/products?status=Active&pageSize=8&category=" +
          encodeURIComponent(category)
      : "/api/products?status=Active&sort=most_bids&pageSize=4",
  );
  const suggested =
    picks.data?.items
      ?.filter((x) => !recentIds.includes(x.id) && !favorites.includes(x.id))
      .slice(0, 4) || [];
  return (
    <>
      <section className="market-section">
        <header>
          <h2>Đề xuất dành cho bạn</h2>
          <a
            href={
              category ? categoryLink(category) : "#/auctions?sort=most_bids"
            }
          >
            Xem thêm →
          </a>
        </header>
        <p className="muted">
          {category
            ? "Dựa trên danh mục bạn đã xem hoặc theo dõi · " + category
            : "Khám phá các phiên đang được quan tâm."}
        </p>
        <HomeState result={picks}>
          {() =>
            suggested.length ? (
              <div className="auction-grid">
                {suggested.map((item, idx) => (
                  <AuctionCard
                    key={item.id}
                    item={item}
                    index={idx}
                    favorite={favorites.includes(item.id)}
                    onFavorite={toggle}
                  />
                ))}
              </div>
            ) : (
              <p className="empty">Chưa có đề xuất mới phù hợp.</p>
            )
          }
        </HomeState>
      </section>
      <section className="market-section">
        <header>
          <h2>Đã xem gần đây</h2>
          {recentIds.length > 0 && (
            <button
              className="btn secondary"
              onClick={() => {
                try {
                  localStorage.removeItem("Auctora.viewed");
                } catch {}
                setRecentIds([]);
              }}
            >
              Xóa lịch sử
            </button>
          )}
        </header>
        {state.loading ? (
          <p role="status">Đang tải lịch sử…</p>
        ) : state.error ? (
          <p className="notice error">{state.error}</p>
        ) : recent.length ? (
          <div className="auction-grid">
            {recent.map((item, idx) => (
              <AuctionCard
                key={item.id}
                item={item}
                index={idx}
                favorite={favorites.includes(item.id)}
                onFavorite={toggle}
              />
            ))}
          </div>
        ) : (
          <p className="empty">
            Sản phẩm bạn mở xem sẽ xuất hiện tại đây trên thiết bị này.
          </p>
        )}
      </section>
    </>
  );
}
export function CollectionsAndSellers({ result }) {
  return (
    <HomeState result={result}>
      {(data) => (
        <>
          <section className="market-section">
            <header>
              <h2>Bộ sưu tập theo sở thích</h2>
            </header>
            <div className="home-collections">
              {data?.categories
                ?.filter((c) => c.productCount > 0)
                .slice(0, 3)
                .map((c) => (
                  <a key={c.id} href={categoryLink(c.name)}>
                    <span>{categoryMark(c.name)}</span>
                    <h3>{c.name}</h3>
                    <p>Khám phá {c.productCount} phiên →</p>
                  </a>
                ))}
            </div>
            {!data?.categories?.some((c) => c.productCount > 0) && (
              <p className="empty">Chưa có bộ sưu tập đang mở.</p>
            )}
          </section>
          <section className="market-section">
            <header>
              <h2>Người bán nổi bật</h2>
            </header>
            <p className="muted">Xếp theo số phiên đang mở hoặc sắp mở.</p>
            <div className="home-sellers">
              {data?.sellers?.map((s) => (
                <a key={s.id} href={"#/product/" + s.productId}>
                  <span className="home-seller-avatar" aria-hidden="true">
                    {s.name.slice(0, 1)}
                  </span>
                  <div>
                    <h3>{s.name}</h3>
                    <p>{s.activeListings} phiên · Xem sản phẩm →</p>
                  </div>
                </a>
              ))}
            </div>
            {!data?.sellers?.length && (
              <p className="empty">Chưa có người bán với phiên đang mở.</p>
            )}
          </section>
        </>
      )}
    </HomeState>
  );
}
export function HomeEditorial() {
  const questions = [
    [
      "Làm thế nào để tham gia đấu giá?",
      "Đăng nhập, mở sản phẩm và xem thời gian nhận giá. Nhập số tiền đáp ứng giá tối thiểu đang hiển thị rồi xác nhận đặt giá.",
      "#/guides",
    ],
    [
      "Giá tối thiểu và bước giá được tính thế nào?",
      "Giá tối thiểu được máy chủ tính cho từng phiên. Kiểm tra mức giá và bước giá trên trang sản phẩm trước khi gửi, vì giá có thể thay đổi khi có lượt đặt mới.",
      "#/guides",
    ],
    [
      "Sau khi thắng đấu giá tôi cần làm gì?",
      "Mở mục Đơn hàng để xem giá chốt, cập nhật thông tin nhận hàng và thực hiện các bước xử lý được hiển thị cho đơn của bạn.",
      "#/orders",
    ],
    [
      "Tôi có thể gửi sản phẩm vào sự kiện trực tiếp không?",
      "Vào Yêu cầu đấu giá trực tiếp, chọn sản phẩm đủ điều kiện, điền mức giá đề xuất và gửi bộ phận tổ chức xem xét.",
      "#/my-live-requests",
    ],
    [
      "Lịch sử xem được lưu ở đâu?",
      "Các mã sản phẩm đã xem được lưu trên thiết bị hiện tại. Bạn có thể xóa chúng bằng nút Xóa lịch sử ở khu vực Đã xem gần đây.",
      null,
    ],
  ];
  return (
    <>
      <section className="market-section">
        <header>
          <h2>Tin tức & kiến thức đấu giá</h2>
          <a href="#/news">Tất cả bài viết →</a>
        </header>
        <div className="home-news">
          {news.slice(0, 3).map((n) => (
            <a key={n.slug} href={"#/news/" + n.slug}>
              <small>
                {n.category} · {new Date(n.date).toLocaleDateString("vi-VN")}
              </small>
              <h3>{n.title}</h3>
              <p>{n.excerpt}</p>
              <b>Đọc bài →</b>
            </a>
          ))}
        </div>
      </section>
      <section className="market-section home-faq">
        <header>
          <h2>Câu hỏi thường gặp</h2>
          <a href="#/guides">Trung tâm hướng dẫn →</a>
        </header>
        {questions.map(([question, answer, link]) => (
          <details key={question}>
            <summary>{question}</summary>
            <p>{answer}</p>
            {link && <a href={link}>Mở trang liên quan →</a>}
          </details>
        ))}
      </section>
      <section className="home-ai">
        <div>
          <h2>Auctora AI Support</h2>
          <p>Hỏi về cách đặt giá, đăng bán, đơn hàng và sự kiện trực tiếp.</p>
        </div>
        <button
          className="btn dark"
          onClick={() =>
            window.dispatchEvent(new Event("Auctora:open-support"))
          }
        >
          Mở trợ lý hỗ trợ →
        </button>
      </section>
    </>
  );
}
