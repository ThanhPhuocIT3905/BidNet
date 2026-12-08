import React, { useEffect, useRef, useState } from "react";
import { api } from "./api";
import { news } from "./content.js";

const asObject = (form) => Object.fromEntries(new FormData(form).entries());

function AuctoraEmblem({ size = 34 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className="auth-emblem"
    >
      <rect width="40" height="40" rx="11" fill="url(#auctoraEmblemBg)" />
      <path
        d="M22.2 11.4 28.6 17.8a1.4 1.4 0 0 1 0 2l-2.4 2.4a1.4 1.4 0 0 1-2 0l-6.4-6.4a1.4 1.4 0 0 1 0-2l2.4-2.4a1.4 1.4 0 0 1 2 0Z"
        fill="#f0b37e"
      />
      <path
        d="M19.8 18.8 11.6 27a1.7 1.7 0 0 0 2.4 2.4l8.2-8.2"
        stroke="#fff"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <rect x="20" y="28" width="11" height="3" rx="1.5" fill="#fff" opacity="0.92" />
      <defs>
        <linearGradient id="auctoraEmblemBg" x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
          <stop stopColor="#1b7a68" />
          <stop offset="1" stopColor="#0d4d42" />
        </linearGradient>
      </defs>
    </svg>
  );
}

function InputIcon({ kind }) {
  const props = {
    width: 17,
    height: 17,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "1.9",
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": true,
    className: "auth-input-icon",
  };
  if (kind === "lock") {
    return (
      <svg {...props}>
        <rect x="4" y="11" width="16" height="10" rx="2.5" />
        <path d="M8 11V7a4 4 0 0 1 8 0v4" />
      </svg>
    );
  }
  if (kind === "mail") {
    return (
      <svg {...props}>
        <rect x="3" y="5" width="18" height="14" rx="2.5" />
        <path d="m4 7 8 6 8-6" />
      </svg>
    );
  }
  if (kind === "phone") {
    return (
      <svg {...props}>
        <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.8 19.8 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.12.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.58 2.81.7A2 2 0 0 1 22 16.92Z" />
      </svg>
    );
  }
  if (kind === "badge") {
    return (
      <svg {...props}>
        <circle cx="12" cy="8" r="4" />
        <path d="M5 20a7 7 0 0 1 14 0" />
      </svg>
    );
  }
  return (
    <svg {...props}>
      <circle cx="12" cy="8" r="4" />
      <path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
    </svg>
  );
}

function EyeIcon({ open }) {
  return open ? (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M17.94 17.94A10.94 10.94 0 0 1 12 20C5 20 1 12 1 12a21.8 21.8 0 0 1 5.06-6.94" />
      <path d="M9.9 4.24A10.94 10.94 0 0 1 12 4c7 0 11 8 11 8a21.8 21.8 0 0 1-2.16 3.19" />
      <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
      <line x1="2" y1="2" x2="22" y2="22" />
    </svg>
  ) : (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2 12s4-8 10-8 10 8 10 8-4 8-10 8-10-8-10-8Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function PasswordField({
  label,
  id,
  name,
  placeholder = "Nhập mật khẩu",
  autoComplete,
  minLength,
  disabled,
  className = "field",
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className={className}>
      <label htmlFor={id}>{label}</label>
      <div className="auth-input-shell auth-password">
        <InputIcon kind="lock" />
        <input
          id={id}
          name={name}
          type={visible ? "text" : "password"}
          placeholder={placeholder}
          autoComplete={autoComplete}
          minLength={minLength}
          maxLength={128}
          required
          disabled={disabled}
        />
        <button
          type="button"
          className="auth-eye-btn"
          aria-pressed={visible}
          aria-label={visible ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
          aria-controls={id}
          onClick={() => setVisible((value) => !value)}
        >
          <EyeIcon open={visible} />
        </button>
      </div>
    </div>
  );
}

// Modal chia 2 cột theo phong cách cổng hiện đại, giữ nguyên trang đấu giá đang xem.
export function AuthModal({ tab, onTab, onClose, onLogin }) {
  const ref = useRef(null);
  const items = news.slice(0, 5);
  const [newsIdx, setNewsIdx] = useState(0);

  const close = () => {
    if (ref.current?.open) ref.current.close();
    onClose();
  };

  useEffect(() => {
    const dialog = ref.current;
    const previous = document.activeElement;
    if (!dialog.open) dialog.showModal();
    dialog.querySelector("input")?.focus({ preventScroll: true });
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      if (dialog.open) dialog.close();
      document.body.style.overflow = overflow;
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    const pane = ref.current?.querySelector(".auth-form-pane");
    if (pane) pane.scrollTop = 0;
    const grid = ref.current?.querySelector(".auth-portal-grid");
    if (grid) grid.scrollTop = 0;
  }, [tab]);

  const register = tab === "register";
  const currentNews = items[newsIdx % Math.max(items.length, 1)];

  return (
    <dialog
      ref={ref}
      className="auth-dialog auth-portal-dialog"
      aria-labelledby="auth-title"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(event) => {
        if (event.target === ref.current) close();
      }}
    >
      <div className="auth-portal-grid">
        {/* CỘT TRÁI: Ảnh nền nghệ thuật Auctora + thông điệp + thẻ tin tức */}
        <aside className="auth-hero-pane">
          <div className="auth-hero-top">
            <div className="auth-hero-brand">
              <AuctoraEmblem size={38} />
              <div>
                <strong>AUCTORA</strong>
                <span>ONLINE AUCTION HOUSE</span>
              </div>
            </div>
            <span className="auth-hero-pill">SÀN ĐẤU GIÁ</span>
          </div>

          <div className="auth-hero-copy">
            <div className="auth-hero-kicker">
              <i aria-hidden="true" />
              CHÀO MỪNG ĐẾN VỚI AUCTORA
            </div>
            {register ? (
              <h1>
                Cơ hội sở hữu,
                <br />
                <span>bắt đầu tại đây.</span>
              </h1>
            ) : (
              <h1>
                Hành trình của bạn,
                <br />
                <span>bắt đầu tại đây.</span>
              </h1>
            )}
            <p>
              Phiên đấu giá trực tiếp, lịch sử đặt giá minh bạch và quản lý đơn hàng
              trong một không gian thuận tiện.
            </p>
          </div>

          {currentNews && (
            <div className="auth-news-widget">
              <div className="auth-news-head">
                <span>TIN TỨC &amp; SỰ KIỆN</span>
                <a href="#/news" onClick={close} aria-label="Xem tất cả tin tức">
                  ↗
                </a>
              </div>
              <div className="auth-news-card">
                <a
                  href={`#/news/${currentNews.slug}`}
                  onClick={close}
                  className="auth-news-slide"
                  key={currentNews.slug}
                >
                  <small>{currentNews.category}</small>
                  <strong>{currentNews.title}</strong>
                  <span>{currentNews.excerpt}</span>
                </a>
                {items.length > 1 && (
                  <div className="auth-news-dots" role="tablist" aria-label="Chọn tin nổi bật">
                    {items.map((article, idx) => (
                      <button
                        key={article.slug}
                        type="button"
                        className={idx === newsIdx ? "active" : ""}
                        aria-label={`Tin ${idx + 1}: ${article.title}`}
                        aria-selected={idx === newsIdx}
                        onClick={() => setNewsIdx(idx)}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </aside>

        {/* CỘT PHẢI: Form Đăng nhập / Đăng ký */}
        <section className="auth-form-pane">
          <div className="auth-pane-top">
            <div className="auth-pane-brand">
              <AuctoraEmblem size={28} />
              <span className="brand auth-brand">
                Auc<span>tora</span>
              </span>
            </div>
            <div className="auth-pane-top-right">
              <span className="auth-portal-tag">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
                  <path d="m9 12 2 2 4-4" />
                </svg>
                Cổng thành viên
              </span>
              <button
                className="icon-button auth-close-inline"
                type="button"
                aria-label="Đóng cửa sổ đăng nhập"
                onClick={close}
              >
                ×
              </button>
            </div>
          </div>

          <div className="auth-pane-body">
            <span className="auth-pane-eyebrow">TÀI KHOẢN THÀNH VIÊN</span>
            <h2 id="auth-title">
              {register ? "Tạo tài khoản mới!" : "Chào mừng trở lại!"}
            </h2>
            <p className="auth-sub">
              {register
                ? "Đăng ký để tham gia đặt giá và đưa sản phẩm lên sàn Auctora."
                : "Đăng nhập để tiếp tục hành trình săn tìm & đấu giá của bạn."}
            </p>

            <div className="auth-tabs" role="tablist" aria-label="Đăng nhập hoặc đăng ký">
              {[
                ["login", "Đăng nhập"],
                ["register", "Đăng ký"],
              ].map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  aria-selected={tab === value}
                  onClick={() => onTab(value)}
                >
                  {label}
                </button>
              ))}
            </div>

            {register ? (
              <RegisterForm onLogin={onLogin} onTab={onTab} onClose={close} />
            ) : (
              <LoginForm onLogin={onLogin} onTab={onTab} onClose={close} />
            )}
          </div>
        </section>
      </div>
    </dialog>
  );
}

function LoginForm({ onLogin, onTab, onClose }) {
  const [error, setError] = useState("");
  const [hint, setHint] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setHint("");
    const value = asObject(event.currentTarget);
    try {
      onLogin(
        await api("/api/auth/login", {
          method: "POST",
          body: JSON.stringify({
            usernameOrEmail: value.usernameOrEmail,
            password: value.password,
          }),
        }),
      );
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="auth-form" onSubmit={submit}>
      <div className="field">
        <label htmlFor="auth-username">Email hoặc tên đăng nhập</label>
        <div className="auth-input-shell">
          <InputIcon kind="user" />
          <input
            id="auth-username"
            name="usernameOrEmail"
            placeholder="Nhập email hoặc tên đăng nhập"
            autoComplete="username"
            maxLength={100}
            required
            disabled={busy}
          />
        </div>
      </div>

      <PasswordField
        label="Mật khẩu"
        id="auth-password"
        name="password"
        placeholder="Nhập mật khẩu"
        autoComplete="current-password"
        disabled={busy}
      />

      <button
        type="button"
        className="auth-forgot"
        onClick={() => {
          setError("");
          setHint(
            "Hệ thống chưa hỗ trợ đặt lại mật khẩu tự động. Vui lòng liên hệ quản trị viên qua trang Liên hệ.",
          );
        }}
      >
        Quên mật khẩu?
      </button>

      {error && (
        <div className="notice error" role="alert">
          {error}
        </div>
      )}
      {hint && (
        <div className="notice" role="status">
          {hint}
        </div>
      )}

      <button className="btn dark auth-submit" disabled={busy}>
        {busy ? "Đang đăng nhập…" : <>Đăng nhập <span aria-hidden="true">→</span></>}
      </button>

      <div className="auth-info-box">
        <span className="auth-info-icon" aria-hidden="true">i</span>
        <div>
          <strong>Lần đầu tham gia Auctora?</strong>{" "}
          Chuyển sang{" "}
          <button type="button" onClick={() => onTab("register")}>
            Đăng ký tài khoản
          </button>{" "}
          để tham gia đấu giá và đăng bán miễn phí.
        </div>
      </div>

      <div className="auth-support-block">
        <h3>Hỗ trợ thành viên</h3>
        <ul>
          <li>
            <span aria-hidden="true">🔔</span>
            <span>Theo dõi phiên realtime và nhận cảnh báo khi có người trả giá cao hơn.</span>
          </li>
          <li>
            <span aria-hidden="true">🛡</span>
            <span>Không chia sẻ mật khẩu và thông tin phiên đăng nhập cho người khác.</span>
          </li>
          <li>
            <span aria-hidden="true">🎧</span>
            <span>
              Cần hỗ trợ? Mở mục{" "}
              <a href="#/contact" onClick={onClose}>
                Liên hệ &amp; khiếu nại
              </a>{" "}
              hoặc dùng <strong>Auctora AI</strong> ở góc phải.
            </span>
          </li>
        </ul>
      </div>
    </form>
  );
}

function RegisterForm({ onLogin, onTab, onClose }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const value = asObject(form);
    setError("");
    if (value.password !== value.confirmPassword) {
      setError("Mật khẩu xác nhận không khớp.");
      return;
    }
    if (!form.elements.agree.checked) {
      setError("Bạn cần đồng ý với Điều khoản sử dụng và Chính sách bảo mật.");
      return;
    }
    setBusy(true);
    try {
      await api("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({
          username: value.username,
          email: value.email,
          password: value.password,
          fullName: value.fullName,
          phoneNumber: value.phoneNumber || null,
        }),
      });
      onLogin(
        await api("/api/auth/login", {
          method: "POST",
          body: JSON.stringify({
            usernameOrEmail: value.username,
            password: value.password,
          }),
        }),
      );
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="auth-form auth-register-form" onSubmit={submit}>
      <div className="field">
        <label htmlFor="auth-fullname">Họ và tên *</label>
        <div className="auth-input-shell">
          <InputIcon kind="badge" />
          <input
            id="auth-fullname"
            name="fullName"
            placeholder="Nguyễn Văn A"
            autoComplete="name"
            maxLength={200}
            required
            disabled={busy}
          />
        </div>
      </div>

      <div className="field">
        <label htmlFor="auth-email">Email *</label>
        <div className="auth-input-shell">
          <InputIcon kind="mail" />
          <input
            id="auth-email"
            name="email"
            type="email"
            placeholder="ten@email.com"
            autoComplete="email"
            maxLength={100}
            required
            disabled={busy}
          />
        </div>
      </div>

      <div className="field">
        <label htmlFor="auth-register-username">Tên đăng nhập *</label>
        <div className="auth-input-shell">
          <InputIcon kind="user" />
          <input
            id="auth-register-username"
            name="username"
            placeholder="nguyenvana"
            autoComplete="username"
            maxLength={50}
            minLength={3}
            pattern="[a-zA-Z0-9_.\-]{3,50}"
            title="3–50 chữ cái, chữ số, dấu chấm, gạch ngang hoặc gạch dưới"
            required
            disabled={busy}
          />
        </div>
      </div>

      <div className="field">
        <label htmlFor="auth-phone">Số điện thoại</label>
        <div className="auth-input-shell">
          <InputIcon kind="phone" />
          <input
            id="auth-phone"
            name="phoneNumber"
            type="tel"
            placeholder="0901 234 567"
            autoComplete="tel"
            maxLength={20}
            disabled={busy}
          />
        </div>
      </div>

      <PasswordField
        label="Mật khẩu *"
        id="auth-register-password"
        name="password"
        placeholder="Tối thiểu 8 ký tự"
        autoComplete="new-password"
        minLength={8}
        disabled={busy}
        className="field"
      />

      <PasswordField
        label="Xác nhận mật khẩu *"
        id="auth-confirm-password"
        name="confirmPassword"
        placeholder="Nhập lại mật khẩu"
        autoComplete="new-password"
        minLength={8}
        disabled={busy}
        className="field"
      />

      <label className="auth-terms">
        <input type="checkbox" name="agree" disabled={busy} />
        <span>
          Tôi đồng ý với{" "}
          <a href="#/policies/dieu-khoan-su-dung" onClick={onClose}>
            Điều khoản sử dụng
          </a>{" "}
          và{" "}
          <a href="#/policies/chinh-sach-bao-mat" onClick={onClose}>
            Chính sách bảo mật
          </a>
          .
        </span>
      </label>

      {error && (
        <div className="notice error" role="alert">
          {error}
        </div>
      )}

      <button className="btn dark auth-submit" disabled={busy}>
        {busy ? "Đang tạo tài khoản…" : <>Tạo tài khoản <span aria-hidden="true">→</span></>}
      </button>

      <p className="auth-switch">
        Đã có tài khoản?{" "}
        <button type="button" onClick={() => onTab("login")}>
          Đăng nhập ngay
        </button>
      </p>
    </form>
  );
}
