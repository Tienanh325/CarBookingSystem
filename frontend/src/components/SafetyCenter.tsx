import {
  LifeBuoy,
  MessageCircle,
  PhoneCall,
  Send,
  Share2,
  ShieldAlert,
  Trash2,
  UserRoundPlus,
  X
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { apiRequest, mutate } from "../services/api";
import { useLive, useResource } from "../services/live";
import { labels, terminal, type RentalBooking } from "../types";

type Contact = { id: string; name: string; relationship?: string; phone: string; isPrimary: boolean };
type Ticket = {
  resolution?: string | null;
  id: string;
  ticketNo: string;
  subject: string;
  status: string;
  priority: string;
};
type Message = { id: string; body: string; createdAt: string; sender: { id: string; fullName: string } };

export function SafetyCenter() {
  const { auth } = useLive();
  const roles = auth?.user.roles ?? [];
  const scope = roles.includes("CUSTOMER")
    ? "customer"
    : roles.includes("OWNER")
      ? "owner"
      : roles.includes("DRIVER")
        ? "driver"
        : null;
  const rentals = useResource<RentalBooking[]>(scope ? `/rentals?as=${scope}` : null);
  const activeRental = rentals.data?.find((r) => !terminal(r.status)) ?? rentals.data?.[0] ?? null;
  const contacts = useResource<Contact[]>(scope ? "/safety/emergency-contacts" : null);
  const tickets = useResource<{ items: Ticket[] }>(scope ? "/support/tickets?limit=10" : null);
  const messages = useResource<Message[]>(
    activeRental?.id ? `/safety/rentals/${activeRental.id}/messages` : null
  );
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");

  if (!scope) return null;

  async function run(action: () => Promise<unknown>, success: string) {
    setBusy(true);
    setFeedback("");
    try {
      await action();
      if (success) setFeedback(success);
      await Promise.all([contacts.reload(), tickets.reload(), messages.reload()]);
    } catch (error) {
      setFeedback((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function sos() {
    const position = await new Promise<GeolocationPosition | null>((resolve) => {
      if (!navigator.geolocation) return resolve(null);
      navigator.geolocation.getCurrentPosition(resolve, () => resolve(null), { timeout: 8000 });
    });
    await run(
      () =>
        mutate("/safety/sos", {
          rentalId: activeRental?.id,
          lat: position?.coords.latitude,
          lng: position?.coords.longitude,
          message: "Yêu cầu hỗ trợ khẩn cấp từ GoRent"
        }),
      "Đã gửi cảnh báo khẩn cấp (SOS) đến đội vận hành."
    );
  }

  async function shareRental() {
    if (!activeRental) return;
    setBusy(true);
    try {
      const result = await mutate<{ token: string }>(`/safety/rentals/${activeRental.id}/share`, {
        expiresInHours: 12
      });
      const url = `${window.location.origin}/share/${result.token}`;
      await navigator.clipboard?.writeText(url).catch(() => {});
      setFeedback(`Đã tạo link theo dõi (${activeRental.bookingCode}): ${url}`);
    } catch (error) {
      setFeedback((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function showMaskedContact() {
    if (!activeRental) return;
    await run(async () => {
      const contact = await apiRequest<{ displayName: string; maskedNumber: string }>(
        `/safety/rentals/${activeRental.id}/contact`
      );
      setFeedback(`${contact.displayName}: ${contact.maskedNumber} (số tổng đài bảo mật)`);
    }, "");
  }

  function addContact(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    void run(
      () => mutate("/safety/emergency-contacts", { ...values, isPrimary: Boolean(values.isPrimary) }),
      "Đã thêm liên hệ khẩn cấp."
    ).then(() => form.reset());
  }

  function createTicket(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    void run(
      () =>
        mutate("/support/tickets", { ...values, rentalId: activeRental?.id || undefined, priority: "HIGH" }),
      "Đã tạo ticket hỗ trợ."
    ).then(() => form.reset());
  }

  function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeRental) return;
    const form = event.currentTarget;
    const body = String(new FormData(form).get("body") ?? "");
    void run(() => mutate(`/safety/rentals/${activeRental.id}/messages`, { body }), "").then(() =>
      form.reset()
    );
  }

  return (
    <div className="safety-center">
      <button
        className="icon-button safety-trigger"
        type="button"
        onClick={() => setOpen(true)}
        title="An toàn và hỗ trợ"
        aria-label="An toàn và hỗ trợ"
      >
        <ShieldAlert size={19} />
      </button>
      {open && (
        <div
          className="safety-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="An toàn và hỗ trợ"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <section className="safety-panel">
            <header>
              <div>
                <ShieldAlert size={22} color="var(--danger)" />
                <strong>Trung tâm An toàn & Hỗ trợ</strong>
              </div>
              <button className="icon-button" type="button" aria-label="Đóng" onClick={() => setOpen(false)}>
                <X size={18} />
              </button>
            </header>
            <div className="safety-actions">
              <button
                className="danger-button compact"
                type="button"
                disabled={busy}
                onClick={() => void sos()}
              >
                <ShieldAlert size={16} /> Gửi cảnh báo khẩn cấp (SOS)
              </button>
              <button
                className="secondary-button compact"
                type="button"
                disabled={!activeRental || busy}
                onClick={() => void shareRental()}
              >
                <Share2 size={16} /> Chia sẻ hành trình
              </button>
              <button
                className="secondary-button compact"
                type="button"
                disabled={!activeRental || busy}
                onClick={() => void showMaskedContact()}
              >
                <PhoneCall size={16} /> Liên hệ che số
              </button>
            </div>
            {feedback && <p className="safety-feedback">{feedback}</p>}
            <details open>
              <summary>
                <UserRoundPlus size={17} /> Liên hệ khẩn cấp ({contacts.data?.length ?? 0})
              </summary>
              <div className="compact-list">
                {contacts.data?.map((contact) => (
                  <div key={contact.id}>
                    <span>
                      <strong>{contact.name}</strong>
                      <small>
                        {contact.relationship || "Người thân"} · {contact.phone}
                      </small>
                    </span>
                    <button
                      className="icon-button"
                      type="button"
                      aria-label={`Xóa ${contact.name}`}
                      onClick={() =>
                        void run(
                          () => mutate(`/safety/emergency-contacts/${contact.id}`, {}, "DELETE"),
                          "Đã xóa liên hệ."
                        )
                      }
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
                {!contacts.data?.length && <p className="empty-copy">Chưa có liên hệ khẩn cấp.</p>}
              </div>
              <form className="compact-form" onSubmit={addContact}>
                <input name="name" placeholder="Tên liên hệ" required minLength={2} />
                <div className="coordinate-fields">
                  <input name="relationship" placeholder="Quan hệ (Gia đình/Bạn)" />
                  <input name="phone" placeholder="Số điện thoại" required minLength={9} />
                </div>
                <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
                  <input name="isPrimary" type="checkbox" style={{ width: 16, height: 16 }} /> Đặt làm liên hệ
                  chính
                </label>
                <button className="primary-button compact" disabled={busy}>
                  Thêm liên hệ
                </button>
              </form>
            </details>
            {activeRental && (
              <details open>
                <summary>
                  <MessageCircle size={17} /> Trao đổi đơn {activeRental.bookingCode}
                </summary>
                <div className="chat-list">
                  {messages.data?.map((message) => (
                    <div key={message.id}>
                      <strong>{message.sender.fullName}</strong>
                      <span>{message.body}</span>
                    </div>
                  ))}
                  {!messages.data?.length && <p className="empty-copy">Chưa có tin nhắn trao đổi.</p>}
                </div>
                <form className="chat-compose" onSubmit={sendMessage}>
                  <input
                    name="body"
                    placeholder="Nhắn cho đối tác / tài xế / khách..."
                    required
                    maxLength={1000}
                  />
                  <button className="primary-button compact" aria-label="Gửi tin nhắn" disabled={busy}>
                    <Send size={16} />
                  </button>
                </form>
              </details>
            )}
            <details>
              <summary>
                <LifeBuoy size={17} /> Yêu cầu hỗ trợ ({tickets.data?.items.length ?? 0})
              </summary>
              <div className="compact-list">
                {tickets.data?.items.map((ticket) => (
                  <div key={ticket.id}>
                    <span>
                      <strong>
                        {ticket.ticketNo} · {ticket.subject}
                      </strong>
                      <small>
                        {labels[ticket.status] ?? ticket.status} · Ưu tiên{" "}
                        {
                          (
                            { HIGH: "cao", LOW: "thấp", URGENT: "khẩn cấp", MEDIUM: "trung bình" } as Record<
                              string,
                              string
                            >
                          )[ticket.priority]
                        }
                        {ticket.resolution && (
                          <span className="block break-words whitespace-pre-wrap">
                            Kết quả xử lý — {ticket.resolution}
                          </span>
                        )}
                      </small>
                    </span>
                  </div>
                ))}
              </div>
              <form className="compact-form" onSubmit={createTicket}>
                <input name="subject" placeholder="Chủ đề cần hỗ trợ" required minLength={3} />
                <textarea name="description" placeholder="Mô tả chi tiết vấn đề..." required minLength={5} />
                <button className="primary-button compact" disabled={busy}>
                  Gửi ticket hỗ trợ
                </button>
              </form>
            </details>
          </section>
        </div>
      )}
    </div>
  );
}
