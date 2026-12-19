import { useState, type FormEvent } from "react";
import { Star } from "lucide-react";
import { labels, type RentalBooking, type TripRating } from "../../types";
import { mutate } from "../../services/api";

export function TripRatingPanel({
  booking,
  onRefresh
}: {
  booking: RentalBooking;
  onRefresh: () => Promise<void>;
}) {
  const [scores, setScores] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<TripRating | null>(null);
  const targets = [
    {
      active: booking.vehicleId,
      label: "Xe",
      name: booking.vehicle ? [booking.vehicle.brand, booking.vehicle.model].join(" ") : "",
      score: "vehicleScore",
      note: "comment"
    },
    {
      active: booking.ownerId,
      label: "Chủ xe",
      name: booking.owner?.businessName || booking.owner?.user?.fullName,
      score: "ownerScore",
      note: "ownerComment"
    },
    {
      active: booking.driverId,
      label: "Tài xế",
      name: booking.driver?.user?.fullName,
      score: "driverScore",
      note: "driverComment"
    }
  ] as const;
  const rows = targets.filter((row) => row.active);
  if (!rows.length) return null;
  const rating = booking.rating ? { ...saved, ...booking.rating } : saved;
  const ready = rows.every((r) => scores[r.score]);
  const low = rows.some((r) => scores[r.score] <= 3);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || rating || !ready) return;
    const data = new FormData(e.currentTarget);
    const payload: Record<string, number | string> = { ...scores };
    for (const row of rows) {
      const value = String(data.get(row.note) || "").trim();
      if (value) payload[row.note] = value;
    }
    setBusy(true);
    setError("");
    try {
      setSaved(await mutate<TripRating>("/rentals/" + booking.id + "/rating", payload));
      await onRefresh();
    } catch (err) {
      setError((err as Error).message);
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      aria-label="Đánh giá sau chuyến"
      className="rounded-2xl border border-slate-200 p-4 sm:p-6 space-y-4 bg-white"
    >
      <h2 className="font-bold text-lg">{rating ? "Đánh giá đã gửi" : "Đánh giá chuyến đi"}</h2>
      {!rating && <p className="text-sm">Chọn từ 1 đến 5 sao cho từng mục. Bạn chỉ có thể gửi một lần.</p>}
      <form className="space-y-4" onSubmit={submit}>
        <div className="grid gap-3 md:grid-cols-[repeat(auto-fit,minmax(220px,1fr))]">
          {rows.map((row) => (
            <fieldset
              className="min-w-0 rounded-xl bg-slate-50 px-4 pb-4 pt-2 space-y-2"
              key={row.score}
              disabled={busy}
            >
              <legend className="font-semibold">{row.label}</legend>
              {row.name && <p className="text-sm break-words">{row.name}</p>}
              {rating ? (
                <>
                  <strong>{rating[row.score] ? rating[row.score] + "/5 sao" : "Chưa có điểm riêng"}</strong>
                  <p className="text-sm whitespace-pre-wrap break-words">{rating[row.note]}</p>
                </>
              ) : (
                <>
                  <div className="flex flex-wrap">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        aria-label={row.label + " " + n + " sao"}
                        aria-pressed={scores[row.score] === n}
                        className="p-1.5 text-amber-600 rounded-lg focus-visible:outline-2"
                        onClick={() => setScores((prev) => ({ ...prev, [row.score]: n }))}
                      >
                        <Star size={22} fill={n <= scores[row.score] ? "currentColor" : "none"} />
                      </button>
                    ))}
                  </div>
                  <label className="block text-sm">
                    Nhận xét về {row.label.toLowerCase()}
                    <textarea
                      name={row.note}
                      maxLength={500}
                      rows={2}
                      className="block w-full mt-1 bg-white border rounded-lg p-2"
                      placeholder="Không bắt buộc"
                    />
                  </label>
                  <small>
                    {row.note === "comment"
                      ? "Nhận xét này được đăng công khai trên trang xe."
                      : "Chỉ gửi cho " + row.label.toLowerCase() + " và bộ phận quản trị."}
                  </small>
                </>
              )}
            </fieldset>
          ))}
        </div>
        {!rating && (
          <>
            {low && (
              <p className="text-sm text-amber-900">
                Điểm từ 3 sao trở xuống sẽ được chuyển cho bộ phận hỗ trợ. Bạn có thể mô tả vấn đề trong ô
                nhận xét.
              </p>
            )}
            {error && (
              <p role="alert" className="error-line">
                {error}
              </p>
            )}
            <button disabled={busy || !ready} type="submit" className="primary-button disabled:opacity-50">
              {busy ? "Đang gửi…" : "Gửi đánh giá"}
            </button>
          </>
        )}
        {rating?.feedback && (
          <div role="status" className="p-3 rounded-xl bg-slate-50 break-words">
            <strong>Phản hồi của bạn · {labels[rating.feedback.status] ?? rating.feedback.status}</strong>
            <p className="text-xs">{rating.feedback.ticketNo}</p>
            {rating.feedback.resolution && (
              <p className="whitespace-pre-wrap">{rating.feedback.resolution}</p>
            )}
          </div>
        )}
      </form>
    </section>
  );
}
