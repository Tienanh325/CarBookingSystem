import { VehicleDossier } from "./VehicleDossier";
import type { VehicleDocument } from "../types";
import { VehiclePickupFields, pickupPayload } from "./VehiclePickupFields";
import { useEffect, useState, type FormEvent } from "react";
import { Check, Eye, PauseCircle, Pencil, Plus, RefreshCw, X } from "lucide-react";
import { apiRequest, mutate } from "../services/api";
import { useResource } from "../services/live";
import { resolveVehicleImage } from "../services/vehicleMedia";
import {
  date,
  labels,
  type CustomerDocument,
  type OwnerProfile,
  type Page,
  type VehicleType
} from "../types";
import {
  AUDIT_ACTION_MAP,
  AUDIT_ENTITY_LABELS,
  formatAuditAction,
  formatAuditEntity,
  formatAuditMetadata
} from "../services/auditFormat";
import { ConfirmReasonModal, Feedback, Modal, Pager, SearchControl } from "./LiveUI";
import { StatusBadge, statusTone } from "./StatusBadge";

type DocumentItem = {
  id: string;
  type: string;
  originalName?: string;
  status: string;
  expiresAt?: string;
  driver: { user: { fullName: string; phone?: string } };
};

type VehicleReviewItem = {
  id: string;
  ownershipType: string;
  plateNumber: string;
  brand: string;
  model: string;
  year?: number;
  color?: string | null;
  transmission?: string;
  fuelType?: string;
  seats?: number;
  supportedModes?: string;
  hourlyRate?: string | number;
  dailyRate?: string | number;
  securityDepositAmount?: string | number;
  pickupAddress?: string;
  pickupLat?: number | string;
  pickupLng?: number | string;
  registrationStatus: string;
  owner?: { id?: string; businessName?: string | null; user?: { fullName: string; phone?: string } } | null;
  vehicleType: { id?: string; name: string };
  images?: { id: string; angle: string; imageUrl: string; objectKey?: string | null }[];
  documents?: VehicleDocument[];
};

function AdminVehicleModal({
  canReviewDocuments,
  vehicle,
  canReview,
  busy,
  error,
  notice,
  close,
  onSaved,
  onReview,
  onRequestReject
}: {
  vehicle: VehicleReviewItem | null;
  canReviewDocuments: boolean;
  canReview: boolean;
  busy: boolean;
  error: string;
  notice: string;
  close: () => void;
  onSaved: (message: string, updated?: VehicleReviewItem) => Promise<void>;
  onReview: (id: string, status: "APPROVED" | "SUSPENDED") => Promise<void>;
  onRequestReject: (id: string) => void;
}) {
  const types = useResource<VehicleType[]>("/admin/vehicle-types");
  const owners = useResource<Page<OwnerProfile>>("/admin/owners?limit=100");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const isCreate = !vehicle;
  const disabled = saving || busy || (!isCreate && !canReview);

  async function submitVehicle(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setFormError("");
    const f = new FormData(e.currentTarget);
    const ownerId = String(f.get("ownerId") || "").trim();
    const payload = {
      vehicleTypeId: String(f.get("vehicleTypeId")),
      plateNumber: String(f.get("plateNumber")).trim().toUpperCase(),
      brand: String(f.get("brand")).trim(),
      model: String(f.get("model")).trim(),
      year: Number(f.get("year")),
      color: String(f.get("color") || "").trim() || undefined,
      transmission: String(f.get("transmission") || "AUTO"),
      fuelType: String(f.get("fuelType") || "GASOLINE"),
      seats: Number(f.get("seats")),
      supportedModes: String(f.get("supportedModes") || "BOTH"),
      hourlyRate: Number(f.get("hourlyRate")),
      dailyRate: Number(f.get("dailyRate")),
      securityDepositAmount: Number(f.get("securityDepositAmount")),
      ...pickupPayload(f)
    };

    try {
      if (isCreate) {
        const created = await mutate<VehicleReviewItem>("/admin/vehicles", {
          ...payload,
          ownershipType: ownerId ? "PARTNER" : "PLATFORM",
          ownerId: ownerId || null,
          registrationStatus: String(f.get("registrationStatus") || "APPROVED")
        });
        await onSaved(`Đã thêm xe ${created.plateNumber}.`);
      } else {
        const updated = await mutate<VehicleReviewItem>(`/admin/vehicles/${vehicle.id}`, payload, "PATCH");
        await onSaved(`Đã cập nhật thông tin xe ${updated.plateNumber}.`, { ...vehicle, ...updated });
      }
    } catch (caught) {
      setFormError((caught as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      title={isCreate ? "Thêm xe đối tác / đội xe" : `Sửa & duyệt xe ${vehicle.plateNumber}`}
      close={close}
    >
      <div style={{ display: "grid", gap: 12 }}>
        {vehicle && (
          <div className="history-list">
            <div className="history-row">
              <div className="history-row-top">
                <strong>
                  {vehicle.brand} {vehicle.model}
                  {vehicle.year ? ` (${vehicle.year})` : ""}
                </strong>
                <StatusBadge tone={statusTone(vehicle.registrationStatus)}>
                  {labels[vehicle.registrationStatus] ?? vehicle.registrationStatus}
                </StatusBadge>
              </div>
              <span>
                Chủ sở hữu:{" "}
                {vehicle.ownershipType === "PLATFORM"
                  ? "Đội xe GoRent"
                  : (vehicle.owner?.businessName ?? vehicle.owner?.user?.fullName ?? "Chủ xe đối tác")}
                {vehicle.owner?.user?.phone ? ` · ${vehicle.owner.user.phone}` : ""}
              </span>
            </div>
          </div>
        )}
        {vehicle?.ownershipType === "PARTNER" && (
          <VehicleDossier
            key={`dossier-${vehicle.id}`}
            vehicle={vehicle}
            canReview={canReviewDocuments}
            reload={() => onSaved("Đã cập nhật hồ sơ.", vehicle)}
          />
        )}
        {vehicle?.images && vehicle.images.length > 0 && (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
              gap: 8
            }}
          >
            {vehicle.images.slice(0, 4).map((img) => (
              <img
                key={img.id}
                src={resolveVehicleImage({ ...vehicle, images: [img] })}
                alt={`${vehicle.plateNumber} - ${img.angle}`}
                style={{
                  width: "100%",
                  height: 96,
                  objectFit: "cover",
                  borderRadius: "0.75rem",
                  border: "1px solid #e5eeff"
                }}
              />
            ))}
          </div>
        )}
        <form
          key={vehicle?.id ?? "create-vehicle"}
          autoComplete="off"
          className="live-form"
          style={{ gap: 10 }}
          onSubmit={submitVehicle}
        >
          {isCreate && (
            <div className="coordinate-fields">
              <label>
                Chủ sở hữu xe
                <select
                  key={owners.data?.items.length ?? 0}
                  name="ownerId"
                  defaultValue={owners.data?.items[0]?.id ?? ""}
                  disabled={disabled}
                >
                  <option value="">Đội xe GoRent</option>
                  {owners.data?.items.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.businessName ?? o.user?.fullName ?? "Chủ xe"}
                      {o.user?.phone ? ` (${o.user.phone})` : ""}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Trạng thái xe công ty (xe đối tác luôn chờ duyệt)
                <select name="registrationStatus" defaultValue="APPROVED" disabled={disabled}>
                  <option value="APPROVED">Đã duyệt</option>
                  <option value="PENDING">Chờ duyệt</option>
                </select>
              </label>
            </div>
          )}
          <div className="coordinate-fields">
            <label>
              Loại xe
              <select
                key={`${vehicle?.id ?? "create"}-${types.data?.length ?? 0}`}
                name="vehicleTypeId"
                required
                defaultValue={vehicle?.vehicleType.id ?? types.data?.[0]?.id ?? ""}
                disabled={disabled}
              >
                {types.data?.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Biển số xe
              <input
                name="plateNumber"
                required
                minLength={5}
                maxLength={20}
                defaultValue={vehicle?.plateNumber ?? ""}
                placeholder="51K-999.88"
                disabled={disabled}
              />
            </label>
          </div>
          <div className="coordinate-fields">
            <label>
              Hãng xe
              <input
                name="brand"
                required
                minLength={2}
                defaultValue={vehicle?.brand ?? ""}
                placeholder="Toyota"
                disabled={disabled}
              />
            </label>
            <label>
              Mẫu xe
              <input
                name="model"
                required
                defaultValue={vehicle?.model ?? ""}
                placeholder="Vios 1.5G"
                disabled={disabled}
              />
            </label>
          </div>
          <div className="coordinate-fields">
            <label>
              Năm SX
              <input
                name="year"
                type="number"
                min={2000}
                max={2030}
                required
                defaultValue={vehicle?.year ?? ""}
                disabled={disabled}
              />
            </label>
            <label>
              Số chỗ
              <input
                name="seats"
                type="number"
                min={1}
                max={45}
                required
                defaultValue={vehicle?.seats ?? ""}
                disabled={disabled}
              />
            </label>
            <label>
              Màu sắc
              <input
                name="color"
                maxLength={40}
                defaultValue={vehicle?.color ?? ""}
                placeholder="Trắng"
                disabled={disabled}
              />
            </label>
          </div>
          <div className="coordinate-fields">
            <label>
              Hộp số
              <select name="transmission" defaultValue={vehicle?.transmission ?? "AUTO"} disabled={disabled}>
                <option value="AUTO">Số tự động</option>
                <option value="MANUAL">Số sàn</option>
              </select>
            </label>
            <label>
              Nhiên liệu
              <select name="fuelType" defaultValue={vehicle?.fuelType ?? "GASOLINE"} disabled={disabled}>
                <option value="GASOLINE">Xăng</option>
                <option value="ELECTRIC">Xe điện</option>
                <option value="DIESEL">Dầu</option>
                <option value="HYBRID">Xe lai xăng điện</option>
              </select>
            </label>
            <label>
              Chế độ thuê
              <select
                name="supportedModes"
                defaultValue={vehicle?.supportedModes ?? "BOTH"}
                disabled={disabled}
              >
                <option value="BOTH">Tự lái & Có tài xế</option>
                <option value="SELF_DRIVE">Chỉ tự lái</option>
                <option value="WITH_DRIVER">Chỉ có tài xế</option>
              </select>
            </label>
          </div>
          <div className="coordinate-fields">
            <label>
              Giá giờ (đ)
              <input
                name="hourlyRate"
                type="number"
                min={10000}
                required
                defaultValue={vehicle?.hourlyRate ?? ""}
                disabled={disabled}
              />
            </label>
            <label>
              Giá ngày (đ)
              <input
                name="dailyRate"
                type="number"
                min={50000}
                required
                defaultValue={vehicle?.dailyRate ?? ""}
                disabled={disabled}
              />
            </label>
            <label>
              Cọc thế chấp (đ)
              <input
                name="securityDepositAmount"
                type="number"
                min={0}
                required
                defaultValue={vehicle?.securityDepositAmount ?? ""}
                disabled={disabled}
              />
            </label>
          </div>
          <VehiclePickupFields key={vehicle?.id ?? "new"} vehicle={vehicle} disabled={disabled} />
          {notice && <p className="inline-success">{notice}</p>}
          <Feedback error={formError || error} />
          <div className="dual-actions">
            {isCreate ? (
              <>
                <button type="submit" className="primary-button" disabled={disabled}>
                  Tạo phương tiện
                </button>
                <button type="button" className="secondary-button" disabled={disabled} onClick={close}>
                  Hủy bỏ
                </button>
              </>
            ) : (
              canReview && (
                <>
                  <button type="submit" className="primary-button" disabled={disabled}>
                    Lưu thông tin xe
                  </button>
                  {vehicle.registrationStatus !== "APPROVED" && (
                    <button
                      type="button"
                      className="secondary-button"
                      disabled={disabled}
                      onClick={() => void onReview(vehicle.id, "APPROVED")}
                    >
                      {vehicle.registrationStatus === "PENDING" ? "Duyệt xe lên sàn" : "Duyệt lại xe"}
                    </button>
                  )}
                  {vehicle.registrationStatus === "APPROVED" && (
                    <button
                      type="button"
                      className="danger-button"
                      disabled={disabled}
                      onClick={() => void onReview(vehicle.id, "SUSPENDED")}
                    >
                      Tạm ngưng hoạt động
                    </button>
                  )}
                  {vehicle.registrationStatus === "PENDING" && (
                    <button
                      type="button"
                      className="danger-button"
                      disabled={disabled}
                      onClick={() => onRequestReject(vehicle.id)}
                    >
                      Từ chối xe
                    </button>
                  )}
                </>
              )
            )}
          </div>
        </form>
      </div>
    </Modal>
  );
}

const REVIEW_PAGE_SIZE = 10;

export function KycReviewView({ canReview }: { canReview: boolean }) {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const params = new URLSearchParams({ page: String(page), limit: String(REVIEW_PAGE_SIZE) });
  if (search.trim()) params.set("search", search.trim());
  if (statusFilter) params.set("status", statusFilter);

  const resource = useResource<Page<CustomerDocument>>(`/admin/kyc?${params}`);
  const [error, setError] = useState("");
  const [rejectId, setRejectId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const total = resource.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / REVIEW_PAGE_SIZE));

  useEffect(() => {
    if (resource.data && page > pages) {
      setPage(pages);
    }
  }, [resource.data, page, pages]);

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

  async function viewKycFile(id: string) {
    setError("");
    try {
      const result = await apiRequest<{ url: string }>(`/admin/kyc/${id}/download-url`);
      window.open(result.url, "_blank", "noopener,noreferrer");
    } catch (caught) {
      setError((caught as Error).message);
    }
  }

  return (
    <section className="data-panel">
      <div className="data-panel-heading">
        <div>
          <h2>Xác minh căn cước và giấy phép lái xe của khách thuê</h2>
          <p className="muted-copy">
            Kiểm tra đối chiếu thông tin cá nhân & hạng bằng lái trước khi mở quyền tự lái.
          </p>
        </div>
      </div>
      <div className="filter-bar">
        <SearchControl
          value={search}
          onChange={(next) => {
            setSearch(next);
            setPage(1);
          }}
          placeholder="Tìm khách hàng, SĐT hoặc số giấy tờ..."
        />
        <select
          className="select-control"
          aria-label="Lọc trạng thái xác minh"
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
          <option value="EXPIRED">Hết hạn</option>
        </select>
        <button
          type="button"
          className="icon-button"
          title="Làm mới"
          aria-label="Làm mới danh sách xác minh"
          onClick={() => void resource.reload()}
        >
          <RefreshCw size={16} />
        </button>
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
                  <div className="dual-actions">
                    <button
                      type="button"
                      className="secondary-button compact"
                      onClick={() => void viewKycFile(doc.id)}
                    >
                      Xem giấy tờ
                    </button>
                    {canReview && doc.status !== "APPROVED" && (
                      <button
                        type="button"
                        className="primary-button compact"
                        disabled={busy}
                        onClick={() => void review(doc.id, "APPROVED")}
                      >
                        {doc.status === "PENDING" ? "Duyệt" : "Duyệt lại"}
                      </button>
                    )}
                    {canReview && doc.status !== "REJECTED" && (
                      <button
                        type="button"
                        className="secondary-button compact danger-text"
                        disabled={busy}
                        onClick={() => setRejectId(doc.id)}
                      >
                        {doc.status === "APPROVED" ? "Thu hồi" : "Từ chối"}
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {resource.data && resource.data.items.length === 0 && (
              <tr className="empty-table-row">
                <td colSpan={6}>Không có hồ sơ xác minh phù hợp.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pager
        page={page}
        total={total}
        pageSize={REVIEW_PAGE_SIZE}
        itemLabel="hồ sơ xác minh"
        change={setPage}
      />
      {rejectId && (
        <ConfirmReasonModal
          title="Từ chối hồ sơ xác minh"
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

export function AssetReviewView({
  kind,
  canReview,
  canReviewDocuments = false
}: {
  canReviewDocuments?: boolean;
  kind: "documents" | "vehicles";
  canReview: boolean;
}) {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const params = new URLSearchParams({ page: String(page), limit: String(REVIEW_PAGE_SIZE) });
  if (search.trim()) params.set("search", search.trim());
  if (statusFilter) params.set("status", statusFilter);

  const path = kind === "documents" ? `/admin/driver-documents?${params}` : `/admin/vehicles?${params}`;
  const resource = useResource<Page<DocumentItem | VehicleReviewItem>>(path);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [rejectId, setRejectId] = useState<string | null>(null);
  const [detailVehicle, setDetailVehicle] = useState<VehicleReviewItem | null>(null);
  const [addingVehicle, setAddingVehicle] = useState(false);
  const [busy, setBusy] = useState(false);

  const total = resource.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / REVIEW_PAGE_SIZE));

  useEffect(() => {
    setPage(1);
    setSearch("");
    setStatusFilter("");
    setDetailVehicle(null);
    setAddingVehicle(false);
    setNotice("");
    setError("");
  }, [kind]);

  useEffect(() => {
    if (resource.data && page > pages) {
      setPage(pages);
    }
  }, [resource.data, page, pages]);

  async function review(id: string, status: "APPROVED" | "REJECTED" | "SUSPENDED", reason?: string) {
    setError("");
    setBusy(true);
    try {
      await mutate(
        kind === "documents" ? `/admin/driver-documents/${id}/review` : `/admin/vehicles/${id}/review`,
        {
          status,
          ...(status === "REJECTED" ? { reason: reason?.trim() } : {})
        },
        "PATCH"
      );
      setDetailVehicle(null);
      await resource.reload();
    } catch (caught) {
      setError((caught as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function viewDocument(id: string) {
    setError("");
    try {
      const result = await apiRequest<{ url: string }>(`/admin/driver-documents/${id}/download-url`);
      window.open(result.url, "_blank", "noopener,noreferrer");
    } catch (caught) {
      setError((caught as Error).message);
    }
  }

  return (
    <section className="data-panel">
      <div className="data-panel-heading">
        <div>
          <h2>{kind === "documents" ? "Kiểm duyệt giấy tờ tài xế" : "Duyệt xe đối tác & đội xe"}</h2>
          <p className="muted-copy">
            {kind === "documents"
              ? "Xác minh bằng lái, CCCD và lý lịch tư pháp của tài xế."
              : "Kiểm tra thông số và phê duyệt xe đối tác lên sàn GoRent."}
          </p>
        </div>
        {kind === "vehicles" && canReview && (
          <button
            type="button"
            className="primary-button compact"
            onClick={() => {
              setError("");
              setNotice("");
              setAddingVehicle(true);
            }}
          >
            <Plus size={15} /> Thêm xe đối tác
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
          placeholder={
            kind === "documents"
              ? "Tìm tên tài xế, SĐT hoặc tên giấy tờ..."
              : "Tìm biển số, hãng xe hoặc chủ sở hữu..."
          }
        />
        <select
          className="select-control"
          aria-label="Lọc trạng thái kiểm duyệt"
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
          {kind === "vehicles" ? (
            <option value="SUSPENDED">Tạm ngưng</option>
          ) : (
            <option value="EXPIRED">Hết hạn</option>
          )}
        </select>
        <button
          type="button"
          className="icon-button"
          title="Làm mới"
          aria-label="Làm mới danh sách"
          data-tooltip="Làm mới"
          onClick={() => void resource.reload()}
        >
          <RefreshCw size={16} />
        </button>
      </div>
      {notice && !detailVehicle && !addingVehicle && <p className="inline-success">{notice}</p>}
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
                    {kind === "documents" ? (
                      <>
                        <strong>{doc.driver.user.fullName}</strong>
                        {doc.driver.user.phone && (
                          <small className="record-id">{doc.driver.user.phone}</small>
                        )}
                      </>
                    ) : vehicle.ownershipType === "PLATFORM" ? (
                      "Đội xe GoRent"
                    ) : (
                      (vehicle.owner?.businessName ?? vehicle.owner?.user?.fullName ?? "Đối tác")
                    )}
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
                      {kind === "documents" ? (
                        <button
                          type="button"
                          className="icon-button"
                          title="Xem tệp giấy tờ"
                          aria-label="Xem tệp giấy tờ"
                          data-tooltip="Xem tệp giấy tờ"
                          onClick={() => void viewDocument(raw.id)}
                        >
                          <Eye size={16} />
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="icon-button"
                          title="Sửa & chi tiết xe"
                          aria-label="Sửa & chi tiết xe"
                          data-tooltip="Sửa & chi tiết xe"
                          onClick={() => {
                            setError("");
                            setNotice("");
                            setDetailVehicle(vehicle);
                          }}
                        >
                          <Pencil size={16} />
                        </button>
                      )}
                      {canReview && status !== "APPROVED" && (
                        <button
                          type="button"
                          className="icon-button icon-primary"
                          title={
                            kind === "documents"
                              ? status === "PENDING"
                                ? "Duyệt giấy tờ"
                                : "Duyệt lại giấy tờ"
                              : status === "PENDING"
                                ? "Duyệt xe lên sàn"
                                : "Duyệt lại xe"
                          }
                          aria-label={
                            kind === "documents"
                              ? status === "PENDING"
                                ? "Duyệt giấy tờ"
                                : "Duyệt lại giấy tờ"
                              : status === "PENDING"
                                ? "Duyệt xe lên sàn"
                                : "Duyệt lại xe"
                          }
                          data-tooltip={
                            kind === "documents"
                              ? status === "PENDING"
                                ? "Duyệt giấy tờ"
                                : "Duyệt lại giấy tờ"
                              : status === "PENDING"
                                ? "Duyệt xe lên sàn"
                                : "Duyệt lại xe"
                          }
                          disabled={busy}
                          onClick={() => void review(raw.id, "APPROVED")}
                        >
                          <Check size={16} />
                        </button>
                      )}
                      {canReview && kind === "vehicles" && status === "APPROVED" && (
                        <button
                          type="button"
                          className="icon-button icon-danger"
                          title="Tạm ngưng xe"
                          aria-label="Tạm ngưng xe"
                          data-tooltip="Tạm ngưng xe"
                          disabled={busy}
                          onClick={() => void review(raw.id, "SUSPENDED")}
                        >
                          <PauseCircle size={16} />
                        </button>
                      )}
                      {canReview &&
                        ((kind === "documents" && status !== "REJECTED") ||
                          (kind === "vehicles" && status === "PENDING")) && (
                          <button
                            type="button"
                            className="icon-button icon-danger"
                            title={
                              kind === "documents"
                                ? status === "APPROVED"
                                  ? "Thu hồi duyệt"
                                  : "Từ chối giấy tờ"
                                : "Từ chối xe"
                            }
                            aria-label={
                              kind === "documents"
                                ? status === "APPROVED"
                                  ? "Thu hồi duyệt"
                                  : "Từ chối giấy tờ"
                                : "Từ chối xe"
                            }
                            data-tooltip={
                              kind === "documents"
                                ? status === "APPROVED"
                                  ? "Thu hồi duyệt"
                                  : "Từ chối giấy tờ"
                                : "Từ chối xe"
                            }
                            disabled={busy}
                            onClick={() => setRejectId(raw.id)}
                          >
                            <X size={16} />
                          </button>
                        )}
                    </div>
                  </td>
                </tr>
              );
            })}
            {resource.data && resource.data.items.length === 0 && (
              <tr className="empty-table-row">
                <td colSpan={5}>
                  {kind === "documents"
                    ? "Không có giấy tờ tài xế phù hợp."
                    : "Không có phương tiện phù hợp."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pager
        page={page}
        total={total}
        pageSize={REVIEW_PAGE_SIZE}
        itemLabel={kind === "documents" ? "giấy tờ" : "phương tiện"}
        change={setPage}
      />
      {(detailVehicle || addingVehicle) && kind === "vehicles" && (
        <AdminVehicleModal
          canReviewDocuments={canReviewDocuments}
          vehicle={addingVehicle ? null : detailVehicle}
          canReview={canReview}
          busy={busy}
          error={error}
          notice={notice}
          close={() => {
            setDetailVehicle(null);
            setAddingVehicle(false);
          }}
          onSaved={async (message, updated) => {
            if (updated) {
              setDetailVehicle(updated);
            } else {
              setAddingVehicle(false);
              setPage(1);
            }
            setNotice(message);
            await resource.reload();
          }}
          onReview={review}
          onRequestReject={(id) => setRejectId(id)}
        />
      )}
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

const ACCESS_USERS_PAGE_SIZE = 6;

export function AccessView() {
  const [userSearch, setUserSearch] = useState("");
  const [userPage, setUserPage] = useState(1);
  const resource = useResource<AccessData>("/admin/access");
  const users = useResource<Page<AccessUser>>(
    `/admin/users?${new URLSearchParams({
      search: userSearch.trim(),
      page: String(userPage),
      limit: String(ACCESS_USERS_PAGE_SIZE)
    })}`
  );
  const [error, setError] = useState("");
  const userTotal = users.data?.total ?? 0;
  const userPages = Math.max(1, Math.ceil(userTotal / ACCESS_USERS_PAGE_SIZE));

  useEffect(() => {
    if (users.data && userPage > userPages) {
      setUserPage(userPages);
    }
  }, [users.data, userPage, userPages]);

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
            <h2>Quyền của từng vai trò</h2>
            <p className="muted-copy">Bật/tắt quyền chi tiết cho từng vai trò trên hệ thống.</p>
          </div>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Permission</th>
                {resource.data?.roles.map((role) => (
                  <th key={role.id}>{labels[role.name] ?? role.name}</th>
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
        <div className="filter-bar">
          <SearchControl
            value={userSearch}
            onChange={(next) => {
              setUserSearch(next);
              setUserPage(1);
            }}
            placeholder="Tìm tên, email hoặc SĐT..."
            ariaLabel="Tìm kiếm người dùng để gán vai trò"
          />
          <button
            type="button"
            className="icon-button"
            title="Làm mới danh sách người dùng"
            aria-label="Làm mới danh sách người dùng"
            onClick={() => void users.reload()}
          >
            <RefreshCw size={16} />
          </button>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Người dùng</th>
                {resource.data?.roles.map((role) => (
                  <th key={role.id}>{labels[role.name] ?? role.name}</th>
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
              {users.data && users.data.items.length === 0 && (
                <tr className="empty-table-row">
                  <td colSpan={1 + (resource.data?.roles.length ?? 0)}>Không tìm thấy người dùng phù hợp.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <Pager
          page={userPage}
          total={userTotal}
          pageSize={ACCESS_USERS_PAGE_SIZE}
          itemLabel="người dùng"
          change={setUserPage}
        />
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

const AUDIT_PAGE_SIZE = 10;

export function AuditView() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [entityType, setEntityType] = useState("");
  const [action, setAction] = useState("");
  const params = new URLSearchParams({
    page: String(page),
    limit: String(AUDIT_PAGE_SIZE)
  });
  if (search.trim()) params.set("search", search.trim());
  if (entityType) params.set("entityType", entityType);
  if (action) params.set("action", action);

  const resource = useResource<Page<AuditItem>>(`/admin/audit-logs?${params}`);
  const total = resource.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / AUDIT_PAGE_SIZE));

  useEffect(() => {
    if (resource.data && page > pages) {
      setPage(pages);
    }
  }, [resource.data, page, pages]);

  return (
    <section className="data-panel">
      <div className="data-panel-heading">
        <div>
          <h2>Lịch sử thao tác quản trị</h2>
          <p className="muted-copy">
            Lưu vết bất biến mọi thao tác duyệt, phán quyết, đối soát tài chính và phân quyền.
          </p>
        </div>
      </div>
      <div className="filter-bar">
        <SearchControl
          value={search}
          onChange={(next) => {
            setSearch(next);
            setPage(1);
          }}
          placeholder="Tìm người thực hiện, hành động hoặc mã ID..."
        />
        <select
          className="select-control"
          aria-label="Lọc theo hành động"
          value={action}
          onChange={(e) => {
            setAction(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Tất cả hành động</option>
          {Object.entries(AUDIT_ACTION_MAP).map(([key, meta]) => (
            <option key={key} value={key}>
              {meta.label}
            </option>
          ))}
        </select>
        <select
          className="select-control"
          aria-label="Lọc theo đối tượng"
          value={entityType}
          onChange={(e) => {
            setEntityType(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Tất cả đối tượng</option>
          {Object.entries(AUDIT_ENTITY_LABELS).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="icon-button"
          title="Làm mới nhật ký"
          aria-label="Làm mới nhật ký"
          onClick={() => void resource.reload()}
        >
          <RefreshCw size={16} />
        </button>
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
              <th>Chi tiết nội dung</th>
            </tr>
          </thead>
          <tbody>
            {resource.data?.items.map((item) => {
              const actionMeta = formatAuditAction(item.action);
              const entityMeta = formatAuditEntity(item.entityType, item.entityId);
              const detailLines = formatAuditMetadata(item.action, item.metadata);
              return (
                <tr key={item.id}>
                  <td style={{ whiteSpace: "nowrap" }}>{date(item.createdAt)}</td>
                  <td>
                    <strong>{item.actor?.fullName ?? "Hệ thống tự động"}</strong>
                    <small className="record-id">{item.actor?.phone ?? "Tác vụ nền / Cổng thanh toán"}</small>
                  </td>
                  <td>
                    <div className="audit-action-cell">
                      <StatusBadge tone={actionMeta.tone}>{actionMeta.category}</StatusBadge>
                      <strong>{actionMeta.label}</strong>
                    </div>
                  </td>
                  <td>
                    <strong>{entityMeta.typeLabel}</strong>
                    <small className="record-id" title={entityMeta.fullId || undefined}>
                      {entityMeta.idLabel}
                    </small>
                  </td>
                  <td>
                    <ul className="audit-detail-list">
                      {detailLines.map((line, index) => (
                        <li key={index}>{line}</li>
                      ))}
                    </ul>
                  </td>
                </tr>
              );
            })}
            {resource.data && resource.data.items.length === 0 && (
              <tr className="empty-table-row">
                <td colSpan={5}>Không có nhật ký kiểm toán phù hợp với bộ lọc.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pager page={page} total={total} pageSize={AUDIT_PAGE_SIZE} itemLabel="nhật ký" change={setPage} />
    </section>
  );
}
