import { useState, type FormEvent } from "react";
import { apiRequest, mutate } from "../services/api";
import { uploadFile } from "./Evidence";
import { Feedback } from "./LiveUI";
import type { VehicleDocument } from "../types";

const names = {
  IMAGE: "Ảnh xe",
  VEHICLE_REGISTRATION: "Giấy đăng ký xe",
  INSPECTION: "Giấy chứng nhận đăng kiểm",
  INSURANCE: "Bảo hiểm xe"
};
type Kind = keyof typeof names;
type Dossier = {
  id: string;
  images?: { imageUrl: string; objectKey?: string | null }[];
  documents?: VehicleDocument[];
};
export function VehicleDossier({
  vehicle,
  owner = false,
  canReview = false,
  reload
}: {
  vehicle: Dossier;
  owner?: boolean;
  canReview?: boolean;
  reload: () => Promise<unknown>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [changes, setChanges] = useState<Record<string, VehicleDocument>>({});
  const [imageAdded, setImageAdded] = useState(false);
  const [reject, setReject] = useState("");
  const [reason, setReason] = useState("");
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function submit(event: FormEvent<HTMLFormElement>, kind: Kind) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const file = data.get("file");
    if (!(file instanceof File)) return;
    const path = "/owners/me/vehicles/" + vehicle.id;
    void run(async () => {
      const upload = await uploadFile(path + "/files/" + kind, file, kind !== "IMAGE");
      if (kind === "IMAGE") {
        await mutate(path + "/images", { upload });
        setImageAdded(true);
      } else {
        const date = String(data.get("expiresAt") || "");
        const doc = await mutate<VehicleDocument>(path + "/documents", {
          type: kind,
          upload,
          fileName: file.name,
          ...(date ? { expiresAt: date + "T23:59:59.999+07:00" } : {})
        });
        setChanges((prev) => ({ ...prev, [kind]: doc }));
      }
      form.reset();
      setNotice("Đã nộp " + names[kind].toLowerCase() + ".");
      await reload();
    });
  }
  function review(doc: VehicleDocument, status: "APPROVED" | "REJECTED") {
    void run(async () => {
      const updated = await mutate<VehicleDocument>(
        "/admin/vehicle-documents/" + doc.id + "/review",
        { status, ...(status === "REJECTED" ? { reason: reason.trim() } : {}) },
        "PATCH"
      );
      setChanges((prev) => ({ ...prev, [doc.type]: updated }));
      setReject("");
      setReason("");
      setNotice(status === "APPROVED" ? "Đã duyệt giấy tờ." : "Đã gửi lý do từ chối cho chủ xe.");
      await reload();
    });
  }
  return (
    <section className="space-y-3 min-w-0">
      <h3 className="font-bold">Ảnh và giấy tờ xe</h3>
      {owner && (
        <p className="text-sm">
          Ảnh xe hiển thị công khai. Giấy tờ chỉ dùng để xét duyệt. Mỗi tệp tối đa 5 MB.
        </p>
      )}
      <Feedback error={error} />
      {notice && (
        <p role="status" className="inline-success">
          {notice}
        </p>
      )}
      {(Object.keys(names) as Kind[]).map((kind) => {
        const photo = kind === "IMAGE";
        const hasPhoto = imageAdded || vehicle.images?.some((i) => i.objectKey?.includes("/IMAGE/"));
        const doc =
          changes[kind] ??
          vehicle.documents
            ?.filter((d) => d.type === kind)
            .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0];
        const expired = Boolean(doc?.expiresAt && Date.parse(doc.expiresAt) <= Date.now());
        const status = expired ? "EXPIRED" : doc?.status;
        const missing = photo ? !hasPhoto : !doc?.objectKey;
        const state = missing
          ? "Chưa có tệp"
          : photo
            ? "Đã có ảnh"
            : status === "APPROVED"
              ? "Đã duyệt"
              : status === "REJECTED"
                ? "Bị từ chối"
                : status === "EXPIRED"
                  ? "Đã hết hạn"
                  : "Chờ duyệt";
        return (
          <div key={kind} className="rounded-xl border border-slate-200 p-3 space-y-2 min-w-0">
            <div className="flex flex-wrap gap-2 justify-between">
              <strong>{names[kind]}</strong>
              <span
                className={missing || expired || status === "REJECTED" ? "text-red-700" : "text-slate-600"}
              >
                {state}
              </span>
            </div>
            {doc?.originalName && <p className="text-xs break-all">{doc.originalName}</p>}
            {doc?.expiresAt && (
              <p className="text-xs">
                Hạn đến{" "}
                {new Date(doc.expiresAt).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}
              </p>
            )}
            {doc?.rejectionReason && (
              <p className="error-line break-words">Lý do từ chối — {doc.rejectionReason}</p>
            )}
            {owner && (photo || missing || status !== "PENDING") && (
              <form className="live-form" onSubmit={(e) => submit(e, kind)}>
                <label>
                  Chọn {names[kind].toLowerCase()}
                  <input
                    type="file"
                    accept={photo ? "image/jpeg,image/png" : "image/jpeg,image/png,application/pdf"}
                    required
                    name="file"
                    disabled={busy}
                  />
                </label>
                {!photo && (
                  <label>
                    Ngày hết hạn {kind === "VEHICLE_REGISTRATION" ? "(nếu có)" : ""}
                    <input
                      type="date"
                      name="expiresAt"
                      required={kind !== "VEHICLE_REGISTRATION"}
                      min={new Date(Date.now() + 25200000).toISOString().slice(0, 10)}
                      disabled={busy}
                    />
                  </label>
                )}
                <button className="secondary-button" disabled={busy}>
                  {photo ? "Tải ảnh xe" : doc ? "Nộp lại" : "Nộp giấy tờ"}
                </button>
              </form>
            )}
            {!owner && doc && (
              <div className="flex gap-2 flex-wrap">
                {doc.objectKey && (
                  <button
                    type="button"
                    className="secondary-button"
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        const { url } = await apiRequest<{ url: string }>(
                          "/admin/vehicle-documents/" + doc.id + "/download-url"
                        );
                        window.open(url, "_blank", "noopener,noreferrer");
                      })
                    }
                  >
                    Xem tệp
                  </button>
                )}
                {canReview && doc.status === "PENDING" && (
                  <>
                    <button
                      type="button"
                      className="primary-button"
                      disabled={busy || expired || missing}
                      onClick={() => review(doc, "APPROVED")}
                    >
                      Duyệt giấy tờ
                    </button>
                    <button
                      type="button"
                      className="secondary-button"
                      disabled={busy}
                      onClick={() => {
                        setReject(doc.id);
                        setReason("");
                      }}
                    >
                      Từ chối
                    </button>
                    {reject === doc.id && (
                      <form
                        className="live-form w-full"
                        onSubmit={(e) => {
                          e.preventDefault();
                          review(doc, "REJECTED");
                        }}
                      >
                        <label>
                          Lý do từ chối
                          <textarea
                            required
                            minLength={3}
                            maxLength={500}
                            value={reason}
                            onChange={(e) => setReason(e.target.value)}
                          />
                        </label>
                        <button disabled={busy || reason.trim().length < 3}>Gửi lý do</button>
                      </form>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
}
