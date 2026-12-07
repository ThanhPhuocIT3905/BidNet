import React, { useCallback, useEffect, useRef, useState } from "react";
import * as signalR from "@microsoft/signalr";
import { API_BASE, api, json, query, date, getSession } from "./api";
import {
  Modal,
  PageHeader,
  EmptyState,
  LoadingState,
  ErrorState,
} from "./UI.jsx";
import "./admin-support.css";

const STATUS_LABELS = {
  Open: "Mới tiếp nhận",
  InProgress: "Đang xử lý",
  Resolved: "Đã giải quyết",
};
const TEMPLATES = [
  [
    "Tiếp nhận",
    "Xin chào, Auctora đã tiếp nhận yêu cầu của bạn và đang tiến hành kiểm tra.",
  ],
  [
    "Đang kiểm tra",
    "Chúng tôi đang kiểm tra thông tin phiên đấu giá hoặc đơn hàng của bạn và sẽ phản hồi khi có kết quả.",
  ],
  [
    "Đã xử lý",
    "Vấn đề đã được xử lý xong. Nếu cần hỗ trợ thêm, bạn có thể phản hồi ngay tại đây.",
  ],
];

function MessageBody({ body }) {
  return (
    <div className="support-message-text">
      {(body || "").split("\n").map((line, index) => (
        <p key={index}>
          {line
            .split(/(\*\*[^*]+\*\*)/g)
            .map((part, i) =>
              part.startsWith("**") && part.endsWith("**") ? (
                <strong key={i}>{part.slice(2, -2)}</strong>
              ) : (
                part
              ),
            )}
        </p>
      ))}
    </div>
  );
}

export default function AdminSupportCenter({ user, notify }) {
  const [inbox, setInbox] = useState({
    items: [],
    totalCount: 0,
    loading: true,
    error: "",
  });
  const [statusFilter, setStatusFilter] = useState("");
  const [searchQ, setSearchQ] = useState("");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [olderLoading, setOlderLoading] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [busy, setBusy] = useState(false);
  const [hubConnected, setHubConnected] = useState(false);
  const [userTyping, setUserTyping] = useState("");
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [copilot, setCopilot] = useState({
    loading: false,
    answer: "",
    error: "",
  });

  const inboxSequence = useRef(0);
  const detailSequence = useRef(0);
  const aiSequence = useRef(0);
  const activeId = useRef(null);
  const drafts = useRef({});
  const callbacks = useRef({});
  const threadRef = useRef(null);
  const composerRef = useRef(null);
  const atBottom = useRef(true);
  const hubRef = useRef(null);
  const typingTimer = useRef(null);
  const incomingTypingTimer = useRef(null);

  const loadInbox = useCallback(async () => {
    const request = ++inboxSequence.current;
    setInbox((s) => ({ ...s, loading: true, error: "" }));
    try {
      const data = await api(
        "/api/support?" +
          query({ page, status: statusFilter, q: searchQ.trim() }),
      );
      if (request === inboxSequence.current)
        setInbox({ ...data, loading: false, error: "" });
    } catch (e) {
      if (request === inboxSequence.current)
        setInbox((s) => ({ ...s, loading: false, error: e.message }));
    }
  }, [page, statusFilter, searchQ]);

  const loadDetail = useCallback(async (id, initial = false) => {
    if (!id) return;
    const request = ++detailSequence.current;
    if (initial) setDetailLoading(true);
    setDetailError("");
    try {
      const data = await api("/api/support/" + id + "?messagePage=1");
      if (activeId.current !== id || request !== detailSequence.current) return;
      setDetail((previous) => {
        // Keep already loaded history when realtime refreshes the latest page.
        const older = previous?.id === id ? previous.messages || [] : [];
        const messages = [
          ...new Map(
            [...older, ...(data.messages || [])].map((m) => [m.id, m]),
          ).values(),
        ].sort((a, b) => a.id - b.id);
        return {
          ...data,
          messages,
          loadedPage: previous?.id === id ? previous.loadedPage || 1 : 1,
        };
      });
    } catch (e) {
      if (activeId.current === id && request === detailSequence.current)
        setDetailError(e.message);
    } finally {
      if (activeId.current === id && request === detailSequence.current)
        setDetailLoading(false);
    }
  }, []);

  callbacks.current = { loadInbox, loadDetail };
  useEffect(() => {
    const timer = setTimeout(loadInbox, 200);
    return () => {
      clearTimeout(timer);
      inboxSequence.current++;
    };
  }, [loadInbox]);
  useEffect(() => {
    if (!selectedId) return;
    loadDetail(selectedId, true);
  }, [selectedId, loadDetail]);
  useEffect(() => {
    if (threadRef.current && atBottom.current)
      threadRef.current.scrollTop = threadRef.current.scrollHeight;
  }, [detail?.messages, userTyping]);
  useEffect(
    () => () => {
      detailSequence.current++;
      aiSequence.current++;
      clearTimeout(typingTimer.current);
      clearTimeout(incomingTypingTimer.current);
    },
    [],
  );

  useEffect(() => {
    if (!getSession()?.accessToken) return;
    let live = true;
    const connection = new signalR.HubConnectionBuilder()
      .withUrl(API_BASE + "/hubs/support", {
        accessTokenFactory: () => getSession()?.accessToken || "",
      })
      .withAutomaticReconnect()
      .build();
    hubRef.current = connection;
    connection.on("TicketCreated", () => callbacks.current.loadInbox());
    connection.on("TicketUpdated", () => callbacks.current.loadInbox());
    // The message payload has no ticket ID. Fetch the selected ticket instead of appending it blindly.
    connection.on("MessageReceived", () => {
      callbacks.current.loadDetail(activeId.current);
      callbacks.current.loadInbox();
    });
    connection.on("TicketStatusChanged", (info) => {
      if (info.ticketId === activeId.current)
        callbacks.current.loadDetail(activeId.current);
      callbacks.current.loadInbox();
    });
    connection.on("TypingStarted", (info) => {
      if (!info?.name || info.userId === user?.id) return;
      setUserTyping(info.name + " đang nhập…");
      clearTimeout(incomingTypingTimer.current);
      incomingTypingTimer.current = setTimeout(() => setUserTyping(""), 3000);
    });
    connection.on("TypingStopped", () => setUserTyping(""));
    connection.onreconnecting(() => live && setHubConnected(false));
    connection.onclose(() => live && setHubConnected(false));
    const connected = async () => {
      if (!live) return;
      if (activeId.current)
        await connection.invoke("JoinTicket", activeId.current);
      if (!live) return;
      setHubConnected(true);
      callbacks.current.loadInbox();
      callbacks.current.loadDetail(activeId.current);
    };
    connection.onreconnected(() =>
      connected().catch(() => setHubConnected(false)),
    );
    connection
      .start()
      .then(connected)
      .catch(() => live && setHubConnected(false));
    return () => {
      live = false;
      connection.stop().catch(() => {});
      hubRef.current = null;
    };
  }, [user?.id]);

  useEffect(() => {
    if (!hubConnected || !selectedId) return;
    const connection = hubRef.current;
    connection?.invoke("JoinTicket", selectedId).catch(() => {});
    return () => {
      connection?.invoke("LeaveTicket", selectedId).catch(() => {});
    };
  }, [selectedId, hubConnected]);

  function selectTicket(id) {
    if (busy || id === selectedId) return;
    if (selectedId) drafts.current[selectedId] = replyText;
    activeId.current = id;
    detailSequence.current++;
    aiSequence.current++;
    clearTimeout(typingTimer.current);
    clearTimeout(incomingTypingTimer.current);
    setSelectedId(id);
    setDetail(null);
    setDetailLoading(true);
    setDetailError("");
    setUserTyping("");
    setReplyText(drafts.current[id] || "");
    setCopilot({ loading: false, answer: "", error: "" });
    atBottom.current = true;
  }

  async function loadOlder() {
    if (!detail || olderLoading) return;
    const id = detail.id,
      nextPage = (detail.loadedPage || 1) + 1;
    const viewport = threadRef.current;
    const oldHeight = viewport?.scrollHeight || 0;
    setOlderLoading(true);
    atBottom.current = false;
    try {
      const data = await api("/api/support/" + id + "?messagePage=" + nextPage);
      if (activeId.current !== id) return;
      setDetail((previous) =>
        previous?.id === id
          ? {
              ...previous,
              loadedPage: nextPage,
              messages: [
                ...new Map(
                  [...(data.messages || []), ...previous.messages].map((m) => [
                    m.id,
                    m,
                  ]),
                ).values(),
              ].sort((a, b) => a.id - b.id),
            }
          : previous,
      );
      requestAnimationFrame(() => {
        if (activeId.current === id && viewport)
          viewport.scrollTop += viewport.scrollHeight - oldHeight;
      });
    } catch (e) {
      notify?.(e.message);
    } finally {
      setOlderLoading(false);
    }
  }

  async function suggestReply() {
    const lastMessage = [...(detail?.messages || [])]
      .reverse()
      .find((m) => !m.isAdmin);
    if (!lastMessage) return;
    const id = detail.id,
      request = ++aiSequence.current;
    setCopilot({ loading: true, answer: "", error: "" });
    try {
      const result = await json("POST", "/api/support/" + id + "/ai-draft", {});
      if (id === activeId.current && request === aiSequence.current)
        setCopilot({ loading: false, answer: result.answer || "", error: "", notice: result.notice });
    } catch (e) {
      if (id === activeId.current && request === aiSequence.current)
        setCopilot({ loading: false, answer: "", error: e.message });
    }
  }

  function useReply(value) {
    const plain = value.replace(/\*\*/g, "");
    if (plain.length > 2000) {
      notify?.(
        "Gợi ý dài hơn 2.000 ký tự. Hãy chọn và sao chép phần phù hợp vào phản hồi.",
      );
      return;
    }
    setReplyText(plain);
    setAssistantOpen(false);
    requestAnimationFrame(() => composerRef.current?.focus());
  }

  async function sendReply(e) {
    e.preventDefault();
    if (!detail || busy || !replyText.trim() || replyText.length > 2000) return;
    const id = detail.id;
    setBusy(true);
    try {
      await json("POST", "/api/support/" + id + "/messages", {
        message: replyText.trim(),
        version: detail.version,
      });
      setReplyText("");
      delete drafts.current[id];
      atBottom.current = true;
      await loadDetail(id);
      await loadInbox();
      notify?.("Đã gửi phản hồi.");
    } catch (e) {
      notify?.(e.message || "Không gửi được phản hồi.");
      loadDetail(id);
    } finally {
      setBusy(false);
    }
  }

  async function changeStatus(status) {
    if (!detail || busy || status === detail.status) return;
    setBusy(true);
    try {
      await json("PATCH", "/api/support/" + detail.id + "/status", {
        status,
        version: detail.version,
      });
      await loadDetail(detail.id);
      await loadInbox();
      notify?.("Đã cập nhật trạng thái yêu cầu.");
    } catch (e) {
      notify?.(e.message);
      loadDetail(detail.id);
    } finally {
      setBusy(false);
    }
  }

  function typeReply(value) {
    setReplyText(value);
    if (!hubConnected || !selectedId) return;
    const id = selectedId;
    hubRef.current?.invoke("TypingStarted", id).catch(() => {});
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(
      () => hubRef.current?.invoke("TypingStopped", id).catch(() => {}),
      1500,
    );
  }

  const pages = Math.max(1, Math.ceil(inbox.totalCount / 20));
  return (
    <div className="admin-support-center support-desk">
      <PageHeader
        eyebrow="Chăm sóc khách hàng"
        title="Trung tâm hỗ trợ"
        description="Tiếp nhận yêu cầu và trao đổi với khách hàng."
      >
        <span className={"bn-realtime-pill " + (hubConnected ? "online" : "")}>
          <span className="bn-status-dot" />
          {hubConnected ? "Đã kết nối trực tiếp" : "Đang kết nối lại"}
        </span>
      </PageHeader>
      <div className="support-desk-grid">
        <section className="support-inbox-col" aria-label="Hộp thư hỗ trợ">
          <div className="support-inbox-filters">
            <div className="support-inbox-title">
              <h2>Hộp thư</h2>
              <span>{inbox.totalCount} yêu cầu</span>
            </div>
            <input
              type="search"
              aria-label="Tìm yêu cầu hỗ trợ"
              placeholder="Tìm mã # hoặc tiêu đề…"
              value={searchQ}
              onChange={(e) => {
                setSearchQ(e.target.value);
                setPage(1);
              }}
            />
            <div
              className="support-filter-tabs"
              role="group"
              aria-label="Lọc yêu cầu"
            >
              {[
                ["", "Tất cả"],
                ["Open", "Mới"],
                ["InProgress", "Đang xử lý"],
                ["Resolved", "Đã xong"],
              ].map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={statusFilter === value}
                  onClick={() => {
                    setStatusFilter(value);
                    setPage(1);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="support-inbox-list">
            {inbox.error ? (
              <ErrorState message={inbox.error} onRetry={loadInbox} />
            ) : inbox.loading ? (
              <LoadingState />
            ) : !inbox.items.length ? (
              <EmptyState
                title="Hộp thư trống"
                description="Chưa có yêu cầu phù hợp."
              />
            ) : (
              inbox.items.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  disabled={busy}
                  aria-pressed={selectedId === t.id}
                  className={
                    "support-inbox-item " +
                    (selectedId === t.id ? "active" : "")
                  }
                  onClick={() => selectTicket(t.id)}
                >
                  <div className="support-inbox-row">
                    <span>#{t.id}</span>
                    <span className={"bn-ticket-badge " + t.status}>
                      {STATUS_LABELS[t.status]}
                    </span>
                  </div>
                  <strong>{t.subject}</strong>
                  <div className="support-inbox-meta">
                    <span>{t.requesterName}</span>
                    <time>{date(t.updatedAt)}</time>
                  </div>
                </button>
              ))
            )}
          </div>
          <nav className="support-inbox-pages" aria-label="Phân trang yêu cầu">
            <button
              type="button"
              disabled={page <= 1 || inbox.loading}
              onClick={() => setPage((p) => p - 1)}
            >
              ← Trước
            </button>
            <span>
              {page}/{pages}
            </span>
            <button
              type="button"
              disabled={page >= pages || inbox.loading}
              onClick={() => setPage((p) => p + 1)}
            >
              Sau →
            </button>
          </nav>
        </section>
        <section className="support-conversation" aria-label="Cuộc trò chuyện">
          {!selectedId ? (
            <EmptyState
              title="Chọn một yêu cầu"
              description="Mở yêu cầu trong hộp thư để xem lịch sử và phản hồi khách hàng."
            />
          ) : detailLoading ? (
            <LoadingState />
          ) : !detail ? (
            <ErrorState
              message={detailError || "Chưa tải được cuộc trò chuyện."}
              onRetry={() => loadDetail(selectedId, true)}
            />
          ) : (
            <>
              <header className="support-conversation-head">
                <div>
                  <span className="support-ticket-number">
                    Yêu cầu #{detail.id}
                  </span>
                  <h2>{detail.subject}</h2>
                  <p>
                    {detail.requesterName}
                    {detail.productId && (
                      <>
                        {" "}
                        ·{" "}
                        <a href={"#/product/" + detail.productId}>
                          Phiên #{detail.productId}
                        </a>
                      </>
                    )}
                    {detail.orderId && (
                      <>
                        {" "}
                        ·{" "}
                        <a href={"#/admin/orders/" + detail.orderId}>
                          Đơn #{detail.orderId}
                        </a>
                      </>
                    )}
                  </p>
                </div>
                <div className="support-conversation-actions">
                  <label>
                    Trạng thái
                    <select
                      value={detail.status}
                      disabled={busy}
                      onChange={(e) => changeStatus(e.target.value)}
                    >
                      {Object.entries(STATUS_LABELS).map(([key, label]) => (
                        <option key={key} value={key}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    className="btn secondary"
                    aria-expanded={assistantOpen}
                    aria-controls="support-assistant"
                    onClick={() => setAssistantOpen((v) => !v)}
                  >
                    {assistantOpen ? "Ẩn trợ lý AI" : "Trợ lý AI"}
                  </button>
                </div>
              </header>
              <div
                className="support-thread-box"
                ref={threadRef}
                tabIndex={0}
                aria-label="Lịch sử tin nhắn"
                onScroll={(e) => {
                  const el = e.currentTarget;
                  atBottom.current =
                    el.scrollHeight - el.scrollTop - el.clientHeight < 64;
                }}
              >
                {detailError && (
                  <ErrorState
                    message={detailError}
                    onRetry={() => loadDetail(selectedId)}
                  />
                )}
                {(detail.loadedPage || 1) < detail.messagePages && (
                  <button
                    type="button"
                    className="support-history-button"
                    disabled={olderLoading}
                    onClick={loadOlder}
                  >
                    {olderLoading ? "Đang tải…" : "Xem tin nhắn cũ hơn"}
                  </button>
                )}
                {(detail.messages || []).map((m) => (
                  <article
                    key={m.id}
                    className={
                      "support-thread-msg " +
                      (m.isAdmin ? "from-agent" : "from-user")
                    }
                  >
                    <div className="support-thread-meta">
                      <strong>
                        {m.isAdmin ? "Auctora · " + m.authorName : m.authorName}
                      </strong>
                      <time>{date(m.createdAt)}</time>
                    </div>
                    <MessageBody body={m.body} />
                  </article>
                ))}
                {userTyping && (
                  <p className="bn-typing-line" role="status">
                    {userTyping}
                  </p>
                )}
              </div>
              <form className="support-reply-form" onSubmit={sendReply}>
                <div className="support-compose-heading">
                  <label htmlFor="support-reply">Phản hồi khách hàng</label>
                  <details className="support-template-menu">
                    <summary>Mẫu trả lời</summary>
                    <div>
                      {TEMPLATES.map(([label, text]) => (
                        <button
                          key={label}
                          type="button"
                          disabled={busy}
                          onClick={(e) => {
                            useReply(text);
                            e.currentTarget.closest("details").open = false;
                          }}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </details>
                </div>
                <textarea
                  id="support-reply"
                  ref={composerRef}
                  rows={3}
                  maxLength={2000}
                  value={replyText}
                  disabled={busy}
                  onChange={(e) => typeReply(e.target.value)}
                  placeholder="Nhập nội dung phản hồi…"
                />
                <div className="support-reply-actions">
                  <span>
                    {replyText.length.toLocaleString("vi-VN")} / 2.000 ký tự
                  </span>
                  <button
                    type="submit"
                    className="btn dark"
                    disabled={busy || !replyText.trim()}
                  >
                    {busy ? "Đang xử lý…" : "Gửi phản hồi →"}
                  </button>
                </div>
              </form>
            </>
          )}
        </section>
        {assistantOpen && selectedId && (
          <Modal
            title={"Trợ lý AI · Yêu cầu #" + selectedId}
            className="support-ai-drawer"
            onClose={() => setAssistantOpen(false)}
          >
            <div id="support-assistant" className="support-assistant">
              <p className="support-assistant-note">
                Gợi ý cho yêu cầu #{selectedId}. Kiểm tra nội dung trước khi gửi
                khách hàng.
              </p>
              <button
                className="btn secondary"
                type="button"
                disabled={
                  copilot.loading || !detail?.messages?.some((m) => !m.isAdmin)
                }
                onClick={suggestReply}
              >
                {copilot.loading
                  ? "Đang tạo gợi ý…"
                  : copilot.answer
                    ? "Tạo lại gợi ý"
                    : "Tạo gợi ý phản hồi"}
              </button>
              <div
                className="support-assistant-body"
                role="region"
                aria-label="Nội dung gợi ý"
                tabIndex={0}
              >
                {copilot.notice && !copilot.loading && <p className="notice" role="status">{copilot.notice}</p>}
                {copilot.error ? (
                  <p className="notice error" role="alert">
                    {copilot.error}
                  </p>
                ) : copilot.loading ? (
                  <p role="status">Đang phân tích yêu cầu…</p>
                ) : copilot.answer ? (
                  <MessageBody body={copilot.answer} />
                ) : (
                  <p className="muted">
                    Tạo gợi ý dựa trên tin nhắn gần nhất của khách hàng.
                  </p>
                )}
              </div>
              <button
                type="button"
                className="btn dark"
                disabled={busy || !copilot.answer || copilot.loading}
                onClick={() => useReply(copilot.answer)}
              >
                Dùng làm bản nháp
              </button>
            </div>
          </Modal>
        )}
      </div>
    </div>
  );
}
