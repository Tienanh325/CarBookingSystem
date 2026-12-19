import { ratingText } from "../../types";
import { useState, type FormEvent } from "react";
import { Lock, Pencil, Plus, RefreshCw, Unlock } from "lucide-react";

import { ConfirmReasonModal, Feedback, Modal, Pager, SearchControl } from "../LiveUI";

import { StatusBadge, statusTone } from "../StatusBadge";
import { mutate } from "../../services/api";
import { useResource } from "../../services/live";

import {
  date,
  labels,
  money,
  type Driver,
  type Page,
  type Payment,
  type RentalBooking,
  type User
} from "../../types";

function Badge({ status }: { status: string }) {
  return <StatusBadge tone={statusTone(status)}>{labels[status] ?? status}</StatusBadge>;
}

function readDriverFormPayload(f: FormData) {
  return {
    fullName: String(f.get("fullName")).trim(),
    phone: String(f.get("phone")).trim(),
    email: String(f.get("email") || "").trim() || null,
    licenseNumber: String(f.get("licenseNumber")).trim(),
    licenseClass: String(f.get("licenseClass")).trim().toUpperCase(),
    identityNumber: String(f.get("identityNumber")).trim(),
    employmentType: String(f.get("employmentType")),
    experienceYears: Number(f.get("experienceYears") || 0),
    languages: String(f.get("languages") || "").trim() || null,
    transmissionSupported: String(f.get("transmissionSupported") || "BOTH"),
    supportsPrivateDriver: f.get("supportsPrivateDriver") === "on",
    privateHourlyRate: Number(f.get("privateHourlyRate") || 0),
    privateDailyRate: Number(f.get("privateDailyRate") || 0),
    privateIntercityRate: Number(f.get("privateIntercityRate") || 0),
    bio: String(f.get("bio") || "").trim() || null
  };
}

export function DriverFormFields({
  driver,
  disabled,
  isCreate
}: {
  driver?: Driver | null;
  disabled: boolean;
  isCreate?: boolean;
}) {
  const [identityVal, setIdentityVal] = useState(() =>
    String(driver?.identityNumber ?? "")
      .replace(/\D/g, "")
      .slice(0, 12)
  );

  return (
    <>
      <div className="coordinate-fields">
        <label>
          Họ và tên
          <input
            name="fullName"
            required
            minLength={2}
            autoComplete="off"
            defaultValue={driver?.user.fullName ?? ""}
            disabled={disabled}
          />
        </label>
        <label>
          Số điện thoại
          <input
            name="phone"
            required
            minLength={9}
            maxLength={15}
            autoComplete="off"
            defaultValue={driver?.user.phone ?? ""}
            disabled={disabled}
          />
        </label>
      </div>
      <div className="coordinate-fields">
        <label>
          Email
          <input
            name="email"
            type="email"
            autoComplete="off"
            defaultValue={driver?.user.email ?? ""}
            placeholder="taixe@gorent.local"
            disabled={disabled}
          />
        </label>
        <label>
          Hình thức hợp tác
          <select
            name="employmentType"
            defaultValue={driver?.employmentType ?? "FREELANCE_PARTNER"}
            disabled={disabled}
          >
            <option value="COMPANY_STAFF">Tài xế công ty</option>
            <option value="FREELANCE_PARTNER">Tài xế đối tác</option>
          </select>
        </label>
      </div>
      <div className="coordinate-fields">
        <label>
          Số GPLX
          <input
            name="licenseNumber"
            required
            minLength={4}
            autoComplete="off"
            defaultValue={driver?.licenseNumber ?? ""}
            disabled={disabled}
          />
        </label>
        <label>
          Hạng bằng lái
          <select name="licenseClass" defaultValue={driver?.licenseClass ?? "B2"} disabled={disabled}>
            {["B1", "B2", "C", "D", "E", "A1", "A2"].map((cls) => (
              <option key={cls} value={cls}>
                {cls}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="coordinate-fields">
        <label>
          Số CCCD (12 chữ số)
          <input
            name="identityNumber"
            required
            inputMode="numeric"
            autoComplete="off"
            minLength={12}
            maxLength={12}
            pattern="[0-9]{12}"
            title="Số CCCD gồm đúng 12 chữ số"
            placeholder="12 chữ số CCCD"
            value={identityVal}
            onChange={(e) => {
              setIdentityVal(e.target.value.replace(/\D/g, "").slice(0, 12));
            }}
            disabled={disabled}
          />
        </label>
        <label>
          Kinh nghiệm (năm)
          <input
            name="experienceYears"
            type="number"
            min={0}
            max={60}
            defaultValue={driver?.experienceYears ?? 5}
            disabled={disabled}
          />
        </label>
      </div>
      <div className="coordinate-fields">
        <label>
          Ngôn ngữ giao tiếp
          <input name="languages" defaultValue={driver?.languages ?? "Tiếng Việt"} disabled={disabled} />
        </label>
        <label>
          Hộp số hỗ trợ
          <select
            name="transmissionSupported"
            defaultValue={driver?.transmissionSupported ?? "BOTH"}
            disabled={disabled}
          >
            <option value="BOTH">Số tự động & Số sàn</option>
            <option value="AUTO">Chỉ số tự động</option>
            <option value="MANUAL">Chỉ số sàn</option>
          </select>
        </label>
      </div>
      <div className="coordinate-fields">
        <label>
          Giá lái riêng / giờ (đ)
          <input
            name="privateHourlyRate"
            type="number"
            min={0}
            defaultValue={Number(driver?.privateHourlyRate ?? 150000)}
            disabled={disabled}
          />
        </label>
        <label>
          Giá lái riêng / ngày (đ)
          <input
            name="privateDailyRate"
            type="number"
            min={0}
            defaultValue={Number(driver?.privateDailyRate ?? 1200000)}
            disabled={disabled}
          />
        </label>
        <label>
          Giá đi tỉnh / ngày (đ)
          <input
            name="privateIntercityRate"
            type="number"
            min={0}
            defaultValue={Number(driver?.privateIntercityRate ?? 1500000)}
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
      <label className="check-label">
        <input
          name="supportsPrivateDriver"
          type="checkbox"
          defaultChecked={driver?.supportsPrivateDriver ?? true}
          disabled={disabled}
        />
        <span>Nhận dịch vụ Tài xế riêng lái xe khách hàng</span>
      </label>
      <label>
        Giới thiệu ngắn
        <textarea
          name="bio"
          rows={2}
          defaultValue={driver?.bio ?? ""}
          placeholder="Kinh nghiệm phục vụ khách VIP, tuyến đường quen thuộc..."
          disabled={disabled}
        />
      </label>
    </>
  );
}

export function RecordsView({
  section,
  canManageDrivers,
  canManageUsers
}: {
  section: "drivers" | "users" | "payments";
  canManageDrivers: boolean;
  canManageUsers: boolean;
}) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [addingDriver, setAddingDriver] = useState(false);
  const [addingUser, setAddingUser] = useState(false);
  const [selected, setSelected] = useState<Driver | (User & { status: string }) | null>(null);
  const [rejectDriverId, setRejectDriverId] = useState<string | null>(null);
  const resource = useResource<
    Page<Driver | (User & { status: string }) | (Payment & { customer: User; rental: RentalBooking })>
  >(`/admin/${section}?${new URLSearchParams({ search, status, page: String(page), limit: "10" })}`);

  async function action(path: string, body: unknown = {}, method = "POST") {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await mutate(path, body, method);
      setSelected(null);
      await resource.reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function saveDriverProfile(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selected || section !== "drivers") return;
    const driver = selected as Driver;
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const updated = await mutate<Driver>(`/admin/drivers/${driver.id}`, readDriverFormPayload(f), "PATCH");
      setSelected(updated);
      setNotice(`Đã cập nhật thông tin tài xế ${updated.user.fullName}.`);
      await resource.reload();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function createDriverProfile(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const password = String(f.get("password") || "").trim();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const created = await mutate<Driver>("/admin/drivers", {
        ...readDriverFormPayload(f),
        ...(password ? { password } : {}),
        verificationStatus: String(f.get("verificationStatus") || "APPROVED") as "PENDING" | "APPROVED"
      });
      setAddingDriver(false);
      setPage(1);
      setNotice(`Đã thêm tài xế ${created.user.fullName}.`);
      await resource.reload();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function createUserAccount(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const created = await mutate<User>("/admin/users", {
        username: String(f.get("username")).trim(),
        fullName: String(f.get("fullName")).trim(),
        phone: String(f.get("phone")).trim(),
        email: String(f.get("email") || "").trim() || null,
        password: String(f.get("password")),
        roleName: String(f.get("roleName") || "CUSTOMER") as "CUSTOMER" | "ADMIN"
      });
      setAddingUser(false);
      setPage(1);
      setNotice(`Đã tạo tài khoản ${created.username ?? created.phone} (${created.fullName}).`);
      await resource.reload();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="data-panel">
      {section === "users" && (
        <div className="data-panel-heading">
          <div>
            <h2>Quản lý tài khoản người dùng và quản trị viên</h2>
            <p className="muted-copy">
              Quản lý tài khoản đăng nhập (username / SĐT) cho Khách hàng và Quản trị viên.
            </p>
          </div>
          {canManageUsers && (
            <button
              type="button"
              className="primary-button compact"
              onClick={() => {
                setError("");
                setNotice("");
                setAddingUser(true);
              }}
            >
              <Plus size={15} /> Tạo tài khoản
            </button>
          )}
        </div>
      )}
      {section === "drivers" && (
        <div className="data-panel-heading">
          <div>
            <h2>Quản lý Hồ sơ Tài xế</h2>
            <p className="muted-copy">
              Tiếp nhận, phê duyệt và quản lý đội ngũ tài xế công ty hoặc tài xế riêng.
            </p>
          </div>
          {canManageDrivers && (
            <button
              type="button"
              className="primary-button compact"
              onClick={() => {
                setError("");
                setNotice("");
                setAddingDriver(true);
              }}
            >
              <Plus size={15} /> Thêm tài xế
            </button>
          )}
        </div>
      )}
      <div className="filter-bar">
        <SearchControl
          value={search}
          onChange={(next) => {
            setSearch(next);
            setPage(1);
          }}
          placeholder={section === "payments" ? "Tìm khách hàng, SĐT hoặc mã đơn..." : "Tìm tên hoặc SĐT..."}
        />
        <select
          className="select-control"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Tất cả trạng thái</option>
          {(section === "drivers"
            ? ["PENDING", "APPROVED", "REJECTED"]
            : section === "users"
              ? ["ACTIVE", "LOCKED"]
              : [
                  "PENDING",
                  "AUTHORIZED",
                  "PAID",
                  "PARTIALLY_PAID",
                  "REFUND_PENDING",
                  "REFUNDED",
                  "FAILED",
                  "VOIDED"
                ]
          ).map((s) => (
            <option key={s} value={s}>
              {labels[s] ?? s}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="icon-button"
          title="Làm mới"
          aria-label="Làm mới"
          onClick={() => void resource.reload()}
        >
          <RefreshCw size={16} />
        </button>
      </div>
      {notice && <p className="inline-success">{notice}</p>}
      <Feedback error={error || resource.error} loading={resource.loading} />
      <div className="table-scroll">
        <table className="data-table live-records">
          <thead>
            <tr>
              <th>{section === "drivers" ? "Tài xế" : section === "users" ? "Người dùng" : "Thanh toán"}</th>
              <th>Thông tin</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {resource.data?.items.map((item) => {
              if (section === "drivers") {
                const d = item as Driver;
                return (
                  <tr key={d.id}>
                    <td>
                      <strong>{d.user.fullName}</strong>
                      <small className="record-id">{d.user.phone}</small>
                    </td>
                    <td>
                      {labels[d.employmentType]} · Bằng {d.licenseClass ?? "B2"} · {d.totalRentals} chuyến
                    </td>
                    <td>
                      <Badge status={d.verificationStatus} />
                    </td>
                    <td>
                      <button
                        type="button"
                        className="icon-button"
                        title="Sửa thông tin tài xế"
                        aria-label="Sửa thông tin tài xế"
                        data-tooltip="Sửa thông tin tài xế"
                        onClick={() => {
                          setError("");
                          setNotice("");
                          setSelected(d);
                        }}
                      >
                        <Pencil size={16} />
                      </button>
                    </td>
                  </tr>
                );
              }
              if (section === "users") {
                const u = item as User & { status: string };
                return (
                  <tr key={u.id}>
                    <td>
                      <strong>{u.fullName}</strong>
                      <small className="record-id">
                        {u.username ? (
                          <span className="mono">@{u.username}</span>
                        ) : (
                          <span>Chưa đặt username</span>
                        )}
                      </small>
                    </td>
                    <td className="mono">{u.phone}</td>
                    <td>
                      <Badge status={u.status} />
                    </td>
                    <td>
                      {canManageUsers && (
                        <button
                          type="button"
                          className="icon-button"
                          title={u.status === "LOCKED" ? "Mở khóa tài khoản" : "Khóa tài khoản"}
                          aria-label={u.status === "LOCKED" ? "Mở khóa tài khoản" : "Khóa tài khoản"}
                          data-tooltip={u.status === "LOCKED" ? "Mở khóa tài khoản" : "Khóa tài khoản"}
                          onClick={() => setSelected(u)}
                        >
                          {u.status === "LOCKED" ? <Unlock size={16} /> : <Lock size={16} />}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              }
              const p = item as Payment & { customer: User; rental: RentalBooking };
              return (
                <tr key={p.id}>
                  <td>
                    <strong>{p.customer.fullName}</strong>
                    <small className="record-id mono">{p.rental?.bookingCode ?? p.rentalId}</small>
                  </td>
                  <td className="tabular">
                    <strong>{money(p.amount)}</strong> · {labels[p.method] ?? p.method} (
                    {labels[p.purpose] ?? p.purpose})
                    <small className="record-id">Cọc giữ: {money(p.depositHoldAmount)}</small>
                  </td>
                  <td>
                    <Badge status={p.status} />
                  </td>
                  <td>{p.createdAt ? date(p.createdAt) : "—"}</td>
                </tr>
              );
            })}
            {resource.data && resource.data.items.length === 0 && (
              <tr className="empty-table-row">
                <td colSpan={4}>Không tìm thấy dữ liệu phù hợp.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pager page={page} total={resource.data?.total ?? 0} change={setPage} />
      {selected && (
        <Modal
          title={section === "drivers" ? "Hồ sơ tài xế" : "Quản lý trạng thái tài khoản"}
          close={() => setSelected(null)}
        >
          {section === "drivers" ? (
            (() => {
              const driver = selected as Driver;
              return (
                <div style={{ display: "grid", gap: 12 }}>
                  <div className="history-list">
                    <div className="history-row">
                      <div className="history-row-top">
                        <strong>{driver.user.fullName}</strong>
                        <div className="dual-actions">
                          <Badge status={driver.verificationStatus} />
                          <Badge status={driver.onlineStatus} />
                        </div>
                      </div>
                      <span>
                        SĐT: <span className="mono">{driver.user.phone}</span> · {ratingText(driver)} ·{" "}
                        {driver.totalRentals} chuyến
                      </span>
                    </div>
                  </div>
                  <form
                    key={driver.id}
                    autoComplete="off"
                    className="live-form"
                    style={{ gap: 10 }}
                    onSubmit={saveDriverProfile}
                  >
                    <DriverFormFields driver={driver} disabled={!canManageDrivers || busy} />
                    {notice && <p className="inline-success">{notice}</p>}
                    <Feedback error={error} />
                    {canManageDrivers && (
                      <div className="dual-actions">
                        <button type="submit" className="primary-button" disabled={busy}>
                          Lưu thông tin tài xế
                        </button>
                        {driver.verificationStatus !== "APPROVED" && (
                          <button
                            type="button"
                            className="secondary-button"
                            disabled={busy}
                            onClick={() => void action(`/admin/drivers/${driver.id}/approve`)}
                          >
                            Duyệt tài xế
                          </button>
                        )}
                        {driver.verificationStatus !== "REJECTED" && (
                          <button
                            type="button"
                            className="danger-button"
                            disabled={busy}
                            onClick={() => setRejectDriverId(driver.id)}
                          >
                            {driver.verificationStatus === "APPROVED" ? "Thu hồi / Từ chối" : "Từ chối"}
                          </button>
                        )}
                      </div>
                    )}
                  </form>
                </div>
              );
            })()
          ) : section === "users" && canManageUsers ? (
            <div className="dual-actions">
              <button
                className="primary-button"
                disabled={busy}
                onClick={() =>
                  void action(
                    `/admin/users/${selected.id}/status`,
                    {
                      status:
                        (selected as User & { status: string }).status === "LOCKED" ? "ACTIVE" : "LOCKED"
                    },
                    "PATCH"
                  )
                }
              >
                {(selected as User & { status: string }).status === "LOCKED"
                  ? "Mở khóa tài khoản"
                  : "Khóa tài khoản"}
              </button>
            </div>
          ) : null}
        </Modal>
      )}
      {addingUser && section === "users" && (
        <Modal title="Tạo tài khoản khách hàng hoặc quản trị viên" close={() => setAddingUser(false)}>
          <form
            key="create-user-form"
            autoComplete="off"
            className="live-form"
            style={{ gap: 10 }}
            onSubmit={createUserAccount}
          >
            <div className="coordinate-fields">
              <label>
                Tên tài khoản (username)
                <input
                  name="username"
                  required
                  minLength={3}
                  maxLength={60}
                  pattern="[a-zA-Z0-9._-]+"
                  placeholder="vd: admin_hcm hoặc khach01"
                />
              </label>
              <label>
                Loại tài khoản
                <select name="roleName" defaultValue="CUSTOMER">
                  <option value="CUSTOMER">Khách hàng</option>
                  <option value="ADMIN">Quản trị viên</option>
                </select>
              </label>
            </div>
            <div className="coordinate-fields">
              <label>
                Họ và tên
                <input name="fullName" required minLength={2} placeholder="Nguyễn Văn A" />
              </label>
              <label>
                Số điện thoại
                <input name="phone" required minLength={9} maxLength={15} placeholder="0901234567" />
              </label>
            </div>
            <div className="coordinate-fields">
              <label>
                Email (tùy chọn)
                <input name="email" type="email" placeholder="user@gorent.local" />
              </label>
              <label>
                Mật khẩu đăng nhập
                <input name="password" type="password" required minLength={6} placeholder="••••••" />
              </label>
            </div>
            <Feedback error={error} />
            <div className="dual-actions">
              <button type="submit" className="primary-button" disabled={busy}>
                Tạo tài khoản
              </button>
              <button
                type="button"
                className="secondary-button"
                disabled={busy}
                onClick={() => setAddingUser(false)}
              >
                Hủy bỏ
              </button>
            </div>
          </form>
        </Modal>
      )}
      {addingDriver && section === "drivers" && (
        <Modal title="Thêm tài xế mới" close={() => setAddingDriver(false)}>
          <form
            key="create-driver-form"
            autoComplete="off"
            className="live-form"
            style={{ gap: 10 }}
            onSubmit={createDriverProfile}
          >
            <DriverFormFields disabled={busy} isCreate />
            <Feedback error={error} />
            <div className="dual-actions">
              <button type="submit" className="primary-button" disabled={busy}>
                Tạo hồ sơ tài xế
              </button>
              <button
                type="button"
                className="secondary-button"
                disabled={busy}
                onClick={() => setAddingDriver(false)}
              >
                Hủy bỏ
              </button>
            </div>
          </form>
        </Modal>
      )}
      {rejectDriverId && (
        <ConfirmReasonModal
          title="Từ chối hồ sơ tài xế"
          label="Lý do từ chối"
          confirmLabel="Xác nhận từ chối"
          danger
          busy={busy}
          close={() => setRejectDriverId(null)}
          onConfirm={async (reason) => {
            await action(`/admin/drivers/${rejectDriverId}/reject`, { reason });
            setRejectDriverId(null);
          }}
        />
      )}
    </section>
  );
}
