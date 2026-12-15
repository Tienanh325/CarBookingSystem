import { useState, type FormEvent } from "react";
import { Ban, Check, Pencil, Plus, RefreshCw, X } from "lucide-react";

import { ConfirmReasonModal, Feedback, Modal, Pager, SearchControl } from "../LiveUI";

import { StatusBadge, statusTone } from "../StatusBadge";
import { mutate } from "../../services/api";
import { useResource } from "../../services/live";

import { labels, type OwnerProfile, type Page } from "../../types";

function Badge({ status }: { status: string }) {
  return <StatusBadge tone={statusTone(status)}>{labels[status] ?? status}</StatusBadge>;
}

function readOwnerFormPayload(f: FormData) {
  const commissionPctRaw = String(f.get("commissionPercent") ?? "").trim();
  return {
    businessName: String(f.get("businessName") || "").trim() || null,
    fullName: String(f.get("fullName")).trim(),
    phone: String(f.get("phone")).trim(),
    email: String(f.get("email") || "").trim() || null,
    identityNumber: String(f.get("identityNumber")).trim(),
    taxCode: String(f.get("taxCode") || "").trim() || null,
    taxProfileType: String(f.get("taxProfileType")) as "INDIVIDUAL" | "BUSINESS",
    commissionRate: commissionPctRaw === "" ? null : Number(commissionPctRaw) / 100
  };
}

export function OwnerFormFields({
  owner,
  disabled,
  isCreate
}: {
  owner?: OwnerProfile | null;
  disabled: boolean;
  isCreate?: boolean;
}) {
  const [taxType, setTaxType] = useState<"INDIVIDUAL" | "BUSINESS">(owner?.taxProfileType ?? "INDIVIDUAL");
  const maxIdentityDigits = taxType === "BUSINESS" ? 10 : 12;
  const [identityVal, setIdentityVal] = useState(() =>
    String(owner?.identityNumber ?? "")
      .replace(/\D/g, "")
      .slice(0, maxIdentityDigits)
  );

  return (
    <>
      <div className="coordinate-fields">
        <label>
          Tên gara / doanh nghiệp
          <input
            name="businessName"
            maxLength={150}
            autoComplete="off"
            defaultValue={owner?.businessName ?? ""}
            placeholder="Để trống nếu cá nhân cho thuê"
            disabled={disabled}
          />
        </label>
        <label>
          Chủ tài khoản
          <input
            name="fullName"
            required
            minLength={2}
            maxLength={120}
            autoComplete="off"
            defaultValue={owner?.user?.fullName ?? ""}
            disabled={disabled}
          />
        </label>
      </div>
      <div className="coordinate-fields">
        <label>
          Số điện thoại
          <input
            name="phone"
            required
            minLength={9}
            maxLength={15}
            autoComplete="off"
            defaultValue={owner?.user?.phone ?? ""}
            disabled={disabled}
          />
        </label>
        <label>
          Email
          <input
            name="email"
            type="email"
            maxLength={150}
            autoComplete="off"
            defaultValue={owner?.user?.email ?? ""}
            placeholder="owner@gorent.vn"
            disabled={disabled}
          />
        </label>
      </div>
      <div className="coordinate-fields">
        <label>
          {taxType === "BUSINESS" ? "Số ĐKKD (10 chữ số)" : "Số CCCD (12 chữ số)"}
          <input
            name="identityNumber"
            required
            inputMode="numeric"
            autoComplete="off"
            minLength={maxIdentityDigits}
            maxLength={maxIdentityDigits}
            pattern={taxType === "BUSINESS" ? "[0-9]{10}" : "[0-9]{12}"}
            title={taxType === "BUSINESS" ? "Số ĐKKD gồm đúng 10 chữ số" : "Số CCCD gồm đúng 12 chữ số"}
            placeholder={taxType === "BUSINESS" ? "10 chữ số ĐKKD" : "12 chữ số CCCD"}
            value={identityVal}
            onChange={(e) => {
              setIdentityVal(e.target.value.replace(/\D/g, "").slice(0, maxIdentityDigits));
            }}
            disabled={disabled}
          />
        </label>
        <label>
          Mã số thuế (MST)
          <input
            name="taxCode"
            maxLength={40}
            autoComplete="off"
            defaultValue={owner?.taxCode ?? ""}
            placeholder="Nhập MST nếu có"
            disabled={disabled}
          />
        </label>
      </div>
      <div className="coordinate-fields">
        <label>
          Loại hình thuế
          <select
            name="taxProfileType"
            value={taxType}
            onChange={(e) => {
              const next = e.target.value as "INDIVIDUAL" | "BUSINESS";
              setTaxType(next);
              setIdentityVal((prev) => prev.slice(0, next === "BUSINESS" ? 10 : 12));
            }}
            disabled={disabled}
          >
            <option value="INDIVIDUAL">Cá nhân</option>
            <option value="BUSINESS">Doanh nghiệp</option>
          </select>
        </label>
        <label>
          Hoa hồng sàn (%)
          <input
            name="commissionPercent"
            type="number"
            min={0}
            max={100}
            step={0.1}
            defaultValue={Math.round(Number(owner?.commissionRate ?? 0.15) * 1000) / 10}
            disabled={disabled}
          />
        </label>
      </div>
      {isCreate && (
        <div className="coordinate-fields">
          <label>
            Mật khẩu khởi tạo (tùy chọn)
            <input
              name="password"
              type="text"
              autoComplete="off"
              minLength={6}
              maxLength={100}
              placeholder="Mặc định: GoRent@1234"
              disabled={disabled}
            />
          </label>
          <label>
            Trạng thái duyệt
            <select name="verificationStatus" defaultValue="APPROVED" disabled={disabled}>
              <option value="APPROVED">Đã duyệt</option>
              <option value="PENDING">Chờ duyệt</option>
            </select>
          </label>
        </div>
      )}
    </>
  );
}

export function OwnersAdminView({ canApprove }: { canApprove: boolean }) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [adding, setAdding] = useState(false);
  const [rejectOwnerId, setRejectOwnerId] = useState<string | null>(null);
  const [detailOwner, setDetailOwner] = useState<OwnerProfile | null>(null);
  const params = new URLSearchParams({
    page: String(page),
    limit: "10"
  });
  if (search.trim()) params.set("search", search.trim());
  if (statusFilter) params.set("status", statusFilter);
  const resource = useResource<Page<OwnerProfile>>(`/admin/owners?${params}`);

  async function decide(id: string, approve: boolean, reason?: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await mutate(`/admin/owners/${id}/${approve ? "approve" : "reject"}`, approve ? {} : { reason });
      setDetailOwner(null);
      await resource.reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function saveOwnerProfile(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!detailOwner) return;
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const updated = await mutate<OwnerProfile>(
        `/admin/owners/${detailOwner.id}`,
        readOwnerFormPayload(f),
        "PATCH"
      );
      setDetailOwner(updated);
      setNotice(`Đã cập nhật thông tin chủ xe ${updated.businessName ?? updated.user?.fullName ?? ""}.`);
      await resource.reload();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function createOwnerProfile(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const password = String(f.get("password") || "").trim();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const created = await mutate<OwnerProfile>("/admin/owners", {
        ...readOwnerFormPayload(f),
        ...(password ? { password } : {}),
        verificationStatus: String(f.get("verificationStatus") || "APPROVED") as "PENDING" | "APPROVED"
      });
      setAdding(false);
      setPage(1);
      setNotice(`Đã thêm chủ xe ${created.businessName ?? created.user?.fullName ?? ""}.`);
      await resource.reload();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="data-panel">
      <div className="data-panel-heading">
        <div>
          <h2>Quản lý Chủ xe Đối tác (Model A — P2P)</h2>
          <p className="muted-copy">Kiểm duyệt hồ sơ pháp lý, mã số thuế và chính sách khấu trừ hộ.</p>
        </div>
        {canApprove && (
          <button
            type="button"
            className="primary-button compact"
            onClick={() => {
              setError("");
              setNotice("");
              setAdding(true);
            }}
          >
            <Plus size={15} /> Thêm chủ xe
          </button>
        )}
      </div>
      <div className="filter-bar">
        <SearchControl
          value={search}
          onChange={(next) => {
            setSearch(next);
            setPage(1);
          }}
          placeholder="Tìm tên gara, chủ xe hoặc SĐT..."
        />
        <select
          className="select-control"
          aria-label="Lọc trạng thái chủ xe"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Tất cả trạng thái</option>
          <option value="PENDING">Chờ duyệt</option>
          <option value="APPROVED">Đã duyệt</option>
          <option value="REJECTED">Từ chối</option>
        </select>
        <button
          type="button"
          className="icon-button"
          title="Làm mới"
          aria-label="Làm mới"
          data-tooltip="Làm mới"
          onClick={() => void resource.reload()}
        >
          <RefreshCw size={16} />
        </button>
      </div>
      {notice && !detailOwner && <p className="inline-success">{notice}</p>}
      <Feedback error={error || resource.error} loading={resource.loading} />
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th>Chủ xe / Gara</th>
              <th>CCCD & MST</th>
              <th>Loại thuế</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {resource.data?.items.map((o) => {
              const approveLabel = o.verificationStatus === "PENDING" ? "Duyệt chủ xe" : "Duyệt lại chủ xe";
              const rejectLabel = o.verificationStatus === "APPROVED" ? "Thu hồi duyệt" : "Từ chối hồ sơ";
              return (
                <tr key={o.id}>
                  <td>
                    <strong>{o.businessName ?? o.user?.fullName}</strong>
                    <small className="record-id">
                      {o.user?.fullName} · {o.user?.phone}
                    </small>
                  </td>
                  <td>
                    CCCD: <span className="mono">{o.identityNumber}</span>{" "}
                    {o.taxCode ? `· MST: ${o.taxCode}` : ""}
                  </td>
                  <td>{labels[o.taxProfileType] ?? o.taxProfileType}</td>
                  <td>
                    <Badge status={o.verificationStatus} />
                  </td>
                  <td>
                    <div className="dual-actions">
                      <button
                        type="button"
                        className="icon-button"
                        title="Sửa thông tin chủ xe"
                        aria-label="Sửa thông tin chủ xe"
                        data-tooltip="Sửa thông tin chủ xe"
                        onClick={() => {
                          setError("");
                          setNotice("");
                          setDetailOwner(o);
                        }}
                      >
                        <Pencil size={16} />
                      </button>
                      {canApprove && o.verificationStatus !== "APPROVED" && (
                        <button
                          type="button"
                          className="icon-button icon-primary"
                          title={approveLabel}
                          aria-label={approveLabel}
                          data-tooltip={approveLabel}
                          disabled={busy}
                          onClick={() => void decide(o.id, true)}
                        >
                          <Check size={16} />
                        </button>
                      )}
                      {canApprove && o.verificationStatus !== "REJECTED" && (
                        <button
                          type="button"
                          className="icon-button icon-danger"
                          title={rejectLabel}
                          aria-label={rejectLabel}
                          data-tooltip={rejectLabel}
                          disabled={busy}
                          onClick={() => setRejectOwnerId(o.id)}
                        >
                          {o.verificationStatus === "APPROVED" ? <Ban size={16} /> : <X size={16} />}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
            {resource.data && resource.data.items.length === 0 && (
              <tr className="empty-table-row">
                <td colSpan={5}>Không tìm thấy dữ liệu phù hợp.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pager page={page} total={resource.data?.total ?? 0} itemLabel="chủ xe" change={setPage} />
      {detailOwner && (
        <Modal
          title={`Sửa thông tin chủ xe: ${detailOwner.businessName ?? detailOwner.user?.fullName ?? ""}`}
          close={() => setDetailOwner(null)}
        >
          <div style={{ display: "grid", gap: 12 }}>
            <div className="history-list">
              <div className="history-row">
                <div className="history-row-top">
                  <strong>{detailOwner.businessName ?? detailOwner.user?.fullName}</strong>
                  <Badge status={detailOwner.verificationStatus} />
                </div>
                <span>
                  Tổng chuyến: {detailOwner.totalRentals} · Đánh giá: ★{" "}
                  {Number(detailOwner.ratingAvg ?? 5).toFixed(1)}
                </span>
              </div>
            </div>
            <form
              key={detailOwner.id}
              autoComplete="off"
              className="live-form"
              style={{ gap: 10 }}
              onSubmit={saveOwnerProfile}
            >
              <OwnerFormFields owner={detailOwner} disabled={!canApprove || busy} />
              {notice && <p className="inline-success">{notice}</p>}
              <Feedback error={error} />
              {canApprove && (
                <div className="dual-actions">
                  <button type="submit" className="primary-button" disabled={busy}>
                    Lưu thông tin chủ xe
                  </button>
                  {detailOwner.verificationStatus !== "APPROVED" && (
                    <button
                      type="button"
                      className="secondary-button"
                      disabled={busy}
                      onClick={() => void decide(detailOwner.id, true)}
                    >
                      Duyệt chủ xe
                    </button>
                  )}
                  {detailOwner.verificationStatus !== "REJECTED" && (
                    <button
                      type="button"
                      className="danger-button"
                      disabled={busy}
                      onClick={() => setRejectOwnerId(detailOwner.id)}
                    >
                      {detailOwner.verificationStatus === "APPROVED" ? "Thu hồi duyệt" : "Từ chối hồ sơ"}
                    </button>
                  )}
                </div>
              )}
            </form>
          </div>
        </Modal>
      )}
      {adding && (
        <Modal title="Thêm chủ xe đối tác" close={() => setAdding(false)}>
          <form
            key="create-owner-form"
            autoComplete="off"
            className="live-form"
            style={{ gap: 10 }}
            onSubmit={createOwnerProfile}
          >
            <OwnerFormFields disabled={busy} isCreate />
            <Feedback error={error} />
            <div className="dual-actions">
              <button type="submit" className="primary-button" disabled={busy}>
                Tạo hồ sơ chủ xe
              </button>
              <button
                type="button"
                className="secondary-button"
                disabled={busy}
                onClick={() => setAdding(false)}
              >
                Hủy bỏ
              </button>
            </div>
          </form>
        </Modal>
      )}
      {rejectOwnerId && (
        <ConfirmReasonModal
          title="Từ chối hồ sơ chủ xe đối tác"
          label="Lý do từ chối"
          confirmLabel="Xác nhận từ chối"
          danger
          busy={busy}
          close={() => setRejectOwnerId(null)}
          onConfirm={async (reason) => {
            await decide(rejectOwnerId, false, reason);
            setRejectOwnerId(null);
          }}
        />
      )}
    </section>
  );
}
