import { useState } from "react";
import { apiRequest, mutate } from "../services/api";
import { useResource } from "../services/live";
import { date, labels, type CustomerDocument, type Page } from "../types";
import { ConfirmReasonModal, Feedback } from "./LiveUI";
import { StatusBadge, statusTone } from "./StatusBadge";

type DocumentItem = {
  id: string;
  type: string;
  originalName?: string;
  status: string;
  expiresAt?: string;
  driver: { user: { fullName: string } };
};

type VehicleReviewItem = {
  id: string;
  ownershipType: string;
  plateNumber: string;
  brand: string;
  model: string;
  registrationStatus: string;
  owner?: { businessName?: string | null; user?: { fullName: string } } | null;
  vehicleType: { name: string };
};

export function KycReviewView({ canReview }: { canReview: boolean }) {
  const resource = useResource<Page<CustomerDocument>>("/admin/kyc?limit=100");
  const [error, setError] = useState("");
  const [rejectId, setRejectId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function review(id: string, status: "APPROVED" | "REJECTED", reason?: string) {
    setError("");
    setBusy(true);
    try {
      await mutate(`/admin/kyc/${id}/review`, { status, ...(reason ? { reason } : {}) }, "PATCH");
      await resource.reload();
    } catch (caught) {
      setError((caught as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="data-panel">
      <div className="data-panel-heading">
        <div>
          <h2>Duyệt hồ sơ KYC Khách thuê (CCCD & GPLX)</h2>
          <p className="muted-copy">
            Kiểm tra đối chiếu thông tin cá nhân & hạng bằng lái trước khi mở quyền tự lái.
          </p>
        </div>
      </div>
      <Feedback error={error || resource.error} loading={resource.loading} />
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th>Khách thuê</th>
              <th>Loại giấy tờ</th>
              <th>Số giấy tờ / Hạng GPLX</th>
              <th>Hết hạn</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {resource.data?.items.map((doc) => (
              <tr key={doc.id}>
                <td>
                  <strong>{doc.user?.fullName ?? doc.userId}</strong>
                  <small className="record-id">{doc.user?.phone}</small>
                </td>
                <td>{labels[doc.type] ?? doc.type}</td>
                <td>
                  <span className="mono">{doc.documentNumber}</span>{" "}
                  {doc.licenseClass ? `· Hạng ${doc.licenseClass}` : ""}
                </td>
                <td>{doc.expiresAt ? new Date(doc.expiresAt).toLocaleDateString("vi-VN") : "—"}</td>
                <td>
                  <StatusBadge tone={statusTone(doc.status)}>{labels[doc.status] ?? doc.status}</StatusBadge>
                </td>
                <td>
                  {canReview && doc.status === "PENDING" && (
                    <div className="dual-actions">
                      <button
                        className="primary-button compact"
                        disabled={busy}
                        onClick={() => void review(doc.id, "APPROVED")}
                      >
                        Duyệt
                      </button>
                      <button
                        className="secondary-button compact danger-text"
                        disabled={busy}
                        onClick={() => setRejectId(doc.id)}
                      >
                        Từ chối
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rejectId && (
        <ConfirmReasonModal
          title="Từ chối hồ sơ KYC"
          label="Lý do từ chối"
          placeholder="VD: Ảnh mờ hoặc số GPLX không khớp..."
          confirmLabel="Xác nhận từ chối"
          danger
          busy={busy}
          close={() => setRejectId(null)}
          onConfirm={async (reason) => {
            await review(rejectId, "REJECTED", reason);
            setRejectId(null);
          }}
        />
      )}
    </section>
  );
}

export function AssetReviewView({ kind, canReview }: { kind: "documents" | "vehicles"; canReview: boolean }) {
  const path = kind === "documents" ? "/admin/driver-documents?limit=100" : "/admin/vehicles?limit=100";
  const resource = useResource<Page<DocumentItem | VehicleReviewItem>>(path);
  const [error, setError] = useState("");
  const [rejectId, setRejectId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function review(id: string, status: "APPROVED" | "REJECTED", reason?: string) {
    setError("");
    setBusy(true);
    try {
      await mutate(
        kind === "documents" ? `/admin/driver-documents/${id}/review` : `/admin/vehicles/${id}/review`,
        {
          status,
          ...(status === "REJECTED" ? { reason: reason || "Tài liệu/xe không đạt yêu cầu" } : {})
        },
        "PATCH"
      );
      await resource.reload();
    } catch (caught) {
      setError((caught as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function viewDocument(id: string) {
    const result = await apiRequest<{ url: string }>(`/admin/driver-documents/${id}/download-url`);
    window.open(result.url, "_blank", "noopener,noreferrer");
  }

  return (
    <section className="data-panel">
      <div className="data-panel-heading">
        <div>
          <h2>{kind === "documents" ? "Kiểm duyệt giấy tờ tài xế" : "Duyệt xe đối tác & đội xe"}</h2>
          <p className="muted-copy">
            {kind === "documents"
              ? "Xác minh bằng lái, CCCD và lý lịch tư pháp của tài xế."
              : "Kiểm tra thông số và phê duyệt xe đối tác P2P lên sàn GoRent."}
          </p>
        </div>
      </div>
      <Feedback error={error || resource.error} loading={resource.loading} />
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th>{kind === "documents" ? "Tài xế" : "Chủ sở hữu"}</th>
              <th>{kind === "documents" ? "Tài liệu" : "Xe & Biển số"}</th>
              <th>{kind === "documents" ? "Hết hạn" : "Loại xe"}</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {resource.data?.items.map((raw) => {
              const doc = raw as DocumentItem;
              const vehicle = raw as VehicleReviewItem;
              const status = kind === "documents" ? doc.status : vehicle.registrationStatus;
              return (
                <tr key={raw.id}>
                  <td>
                    {kind === "documents"
                      ? doc.driver.user.fullName
                      : vehicle.ownershipType === "PLATFORM"
                        ? "Đội xe GoRent (B2C)"
                        : (vehicle.owner?.businessName ?? vehicle.owner?.user?.fullName ?? "Đối tác")}
                  </td>
                  <td>
                    {kind === "documents"
                      ? `${labels[doc.type] ?? doc.type} · ${doc.originalName ?? ""}`
                      : `${vehicle.plateNumber} · ${vehicle.brand} ${vehicle.model}`}
                  </td>
                  <td>
                    {kind === "documents"
                      ? doc.expiresAt
                        ? new Date(doc.expiresAt).toLocaleDateString("vi-VN")
                        : "—"
                      : vehicle.vehicleType.name}
                  </td>
                  <td>
                    <StatusBadge tone={statusTone(status)}>{labels[status] ?? status}</StatusBadge>
                  </td>
                  <td>
                    <div className="dual-actions">
                      {kind === "documents" && (
                        <button
                          className="secondary-button compact"
                          onClick={() => void viewDocument(raw.id)}
                        >
                          Xem file
                        </button>
                      )}
                      {canReview && status === "PENDING" && (
                        <>
                          <button
                            className="primary-button compact"
                            disabled={busy}
                            onClick={() => void review(raw.id, "APPROVED")}
                          >
                            Duyệt
                          </button>
                          <button
                            className="secondary-button compact danger-text"
                            disabled={busy}
                            onClick={() => setRejectId(raw.id)}
                          >
                            Từ chối
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {rejectId && (
        <ConfirmReasonModal
          title={kind === "documents" ? "Từ chối giấy tờ tài xế" : "Từ chối xe đối tác"}
          label="Lý do từ chối"
          confirmLabel="Xác nhận từ chối"
          danger
          busy={busy}
          close={() => setRejectId(null)}
          onConfirm={async (reason) => {
            await review(rejectId, "REJECTED", reason);
            setRejectId(null);
          }}
        />
      )}
    </section>
  );
}

type AccessData = {
  permissions: { id: string; key: string; label: string }[];
  roles: { id: string; name: string; label: string; permissions: { permission: { id: string } }[] }[];
};

type AccessUser = {
  id: string;
  fullName: string;
  phone: string;
  roles: { role: { id: string; name: string } }[];
};

export function AccessView() {
  const resource = useResource<AccessData>("/admin/access");
  const users = useResource<Page<AccessUser>>("/admin/users?limit=100");
  const [error, setError] = useState("");

  async function toggle(roleId: string, permissionId: string, checked: boolean) {
    const role = resource.data?.roles.find((item) => item.id === roleId);
    if (!role) return;
    const current = role.permissions.map((item) => item.permission.id);
    const permissionIds = checked
      ? [...new Set([...current, permissionId])]
      : current.filter((id) => id !== permissionId);
    try {
      await mutate(`/admin/access/roles/${roleId}/permissions`, { permissionIds }, "PUT");
      await resource.reload();
    } catch (caught) {
      setError((caught as Error).message);
    }
  }

  async function toggleUserRole(userId: string, roleId: string, checked: boolean) {
    const user = users.data?.items.find((item) => item.id === userId);
    if (!user) return;
    const current = user.roles.map((item) => item.role.id);
    const roleIds = checked ? [...new Set([...current, roleId])] : current.filter((id) => id !== roleId);
    if (!roleIds.length) {
      setError("Mỗi tài khoản phải có ít nhất một vai trò");
      return;
    }
    try {
      await mutate(`/admin/users/${userId}/roles`, { roleIds }, "PUT");
      await users.reload();
    } catch (caught) {
      setError((caught as Error).message);
    }
  }

  return (
    <div style={{ display: "grid", gap: 18 }}>
      <Feedback error={error || resource.error || users.error} loading={resource.loading || users.loading} />
      <section className="data-panel">
        <div className="data-panel-heading">
          <div>
            <h2>Ma trận Quyền theo Vai trò (RBAC)</h2>
            <p className="muted-copy">
              Bật/tắt quyền chi tiết cho từng vai trò quản trị, vận hành và hỗ trợ.
            </p>
          </div>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Permission</th>
                {resource.data?.roles.map((role) => (
                  <th key={role.id}>{role.name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {resource.data?.permissions.map((permission) => (
                <tr key={permission.id}>
                  <td>
                    <strong>{permission.label}</strong>
                    <small className="record-id mono">{permission.key}</small>
                  </td>
                  {resource.data?.roles.map((role) => (
                    <td key={role.id}>
                      <input
                        type="checkbox"
                        checked={role.permissions.some((item) => item.permission.id === permission.id)}
                        onChange={(event) => void toggle(role.id, permission.id, event.target.checked)}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="data-panel">
        <div className="data-panel-heading">
          <div>
            <h2>Gán vai trò người dùng</h2>
            <p className="muted-copy">
              Thay đổi vai trò sẽ thu hồi toàn bộ phiên đăng nhập hiện tại của người dùng.
            </p>
          </div>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Người dùng</th>
                {resource.data?.roles.map((role) => (
                  <th key={role.id}>{role.name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {users.data?.items.map((user) => (
                <tr key={user.id}>
                  <td>
                    <strong>{user.fullName}</strong>
                    <small className="record-id">{user.phone}</small>
                  </td>
                  {resource.data?.roles.map((role) => {
                    const checked = user.roles.some((item) => item.role.id === role.id);
                    return (
                      <td key={role.id}>
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={checked && user.roles.length === 1}
                          onChange={(event) => void toggleUserRole(user.id, role.id, event.target.checked)}
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

type AuditItem = {
  id: string;
  action: string;
  entityType: string;
  entityId?: string;
  metadata?: unknown;
  createdAt: string;
  actor?: { fullName: string; phone: string } | null;
};

export function AuditView() {
  const resource = useResource<Page<AuditItem>>("/admin/audit-logs?limit=100");
  return (
    <section className="data-panel">
      <div className="data-panel-heading">
        <div>
          <h2>Nhật ký Kiểm toán Hệ thống (Audit Log)</h2>
          <p className="muted-copy">
            Lưu vết bất biến mọi thao tác duyệt, phán quyết, tài chính và phân quyền.
          </p>
        </div>
      </div>
      <Feedback error={resource.error} loading={resource.loading} />
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th>Thời gian</th>
              <th>Người thực hiện</th>
              <th>Hành động</th>
              <th>Đối tượng</th>
              <th>Metadata</th>
            </tr>
          </thead>
          <tbody>
            {resource.data?.items.map((item) => (
              <tr key={item.id}>
                <td>{date(item.createdAt)}</td>
                <td>
                  <strong>{item.actor?.fullName ?? "Hệ thống"}</strong>
                  <small className="record-id">{item.actor?.phone}</small>
                </td>
                <td>
                  <code className="mono">{item.action}</code>
                </td>
                <td>
                  {item.entityType} · <span className="mono">{item.entityId ?? "—"}</span>
                </td>
                <td>
                  <code style={{ fontSize: 11.5 }}>{JSON.stringify(item.metadata ?? {})}</code>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
