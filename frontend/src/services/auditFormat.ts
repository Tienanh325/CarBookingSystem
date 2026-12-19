import { actions as fineActions, stages as fineStages } from "./fineLabels";
import { date, labels, money } from "../types";
import type { BadgeTone } from "../components/StatusBadge";

type JsonRecord = Record<string, unknown>;

export type AuditActionMeta = {
  label: string;
  category: string;
  tone: BadgeTone;
};

export const AUDIT_ACTION_MAP: Record<string, AuditActionMeta> = {
  ...Object.fromEntries(
    Object.entries(fineActions).map(([action, label]) => [
      "FINE_" + action,
      { label: "Phạt nguội · " + label, category: "Phạt nguội", tone: "info" as const }
    ])
  ),
  ROLE_PERMISSIONS_UPDATED: {
    label: "Cập nhật quyền hạn của vai trò",
    category: "Phân quyền",
    tone: "info"
  },
  USER_ROLES_UPDATED: {
    label: "Cập nhật vai trò tài khoản",
    category: "Phân quyền",
    tone: "info"
  },
  USER_STATUS_UPDATED: {
    label: "Cập nhật trạng thái tài khoản",
    category: "Tài khoản",
    tone: "warning"
  },
  OWNER_CREATED: {
    label: "Tạo mới hồ sơ chủ xe đối tác",
    category: "Tạo mới",
    tone: "success"
  },
  OWNER_APPROVED: {
    label: "Duyệt hồ sơ chủ xe đối tác",
    category: "Phê duyệt",
    tone: "success"
  },
  OWNER_UPDATED: {
    label: "Cập nhật thông tin chủ xe",
    category: "Cập nhật",
    tone: "info"
  },
  OWNER_REJECTED: {
    label: "Từ chối hồ sơ chủ xe đối tác",
    category: "Từ chối",
    tone: "danger"
  },
  DRIVER_CREATED: {
    label: "Tạo mới hồ sơ tài xế",
    category: "Tạo mới",
    tone: "success"
  },
  DRIVER_APPROVED: {
    label: "Duyệt hồ sơ tài xế",
    category: "Phê duyệt",
    tone: "success"
  },
  DRIVER_UPDATED: {
    label: "Cập nhật thông tin tài xế",
    category: "Cập nhật",
    tone: "info"
  },
  DRIVER_REJECTED: {
    label: "Từ chối hồ sơ tài xế",
    category: "Từ chối",
    tone: "danger"
  },
  VEHICLE_TYPE_CREATED: {
    label: "Tạo loại phương tiện mới",
    category: "Đội xe",
    tone: "info"
  },
  VEHICLE_TYPE_UPDATED: {
    label: "Cập nhật loại phương tiện",
    category: "Đội xe",
    tone: "neutral"
  },
  PLATFORM_VEHICLE_CREATED: {
    label: "Thêm xe đội công ty (B2C)",
    category: "Đội xe",
    tone: "info"
  },
  PARTNER_VEHICLE_CREATED: {
    label: "Thêm xe đối tác (P2P)",
    category: "Đội xe",
    tone: "info"
  },
  VEHICLE_UPDATED: {
    label: "Cập nhật thông tin phương tiện",
    category: "Đội xe",
    tone: "neutral"
  },
  RENTAL_DRIVER_ASSIGNED: {
    label: "Điều phối tài xế cho đơn thuê",
    category: "Điều phối",
    tone: "info"
  },
  RENTAL_DISPUTE_RESOLVED: {
    label: "Phân xử tranh chấp đơn thuê",
    category: "Phân xử",
    tone: "warning"
  },
  RENTAL_CANCELLED_BY_ADMIN: {
    label: "Quản trị viên hủy đơn thuê",
    category: "Hủy đơn",
    tone: "danger"
  },
  OPERATING_EXPENSE_RECORDED: {
    label: "Ghi nhận chi phí vận hành",
    category: "Tài chính",
    tone: "info"
  },
  OPERATING_EXPENSE_DELETED: {
    label: "Xóa khoản chi phí vận hành",
    category: "Tài chính",
    tone: "danger"
  },
  FINANCE_REPORT_EXPORTED: {
    label: "Xuất báo cáo tài chính CSV",
    category: "Báo cáo",
    tone: "neutral"
  },
  KYC_APPROVED: {
    label: "Duyệt hồ sơ xác minh (KYC) khách thuê",
    category: "Phê duyệt",
    tone: "success"
  },
  KYC_REJECTED: {
    label: "Từ chối hồ sơ xác minh (KYC) khách thuê",
    category: "Từ chối",
    tone: "danger"
  },
  SUPPORT_TICKET_UPDATED: {
    label: "Cập nhật phiếu hỗ trợ khách hàng",
    category: "CSKH",
    tone: "info"
  },
  PROVIDER_TRANSACTION_MATCHED: {
    label: "Khớp giao dịch thanh toán VietQR",
    category: "Thanh toán",
    tone: "success"
  },
  PROVIDER_TRANSACTION_EXCEPTION: {
    label: "Phát hiện giao dịch VietQR bất thường",
    category: "Cảnh báo",
    tone: "warning"
  },
  PROVIDER_TRANSACTION_DUPLICATE: {
    label: "Phát hiện giao dịch VietQR bị trùng",
    category: "Cảnh báo",
    tone: "warning"
  },
  PROVIDER_RECONCILIATION_COMPLETED: {
    label: "Hoàn tất đối soát thanh toán hệ thống",
    category: "Đối soát",
    tone: "success"
  },
  PROVIDER_RECONCILIATION_FAILED: {
    label: "Đối soát thanh toán gặp lỗi",
    category: "Lỗi đối soát",
    tone: "danger"
  },
  RECONCILIATION_EXCEPTION_ACCEPTED: {
    label: "Chấp nhận khớp tay sai lệch đối soát",
    category: "Đối soát",
    tone: "success"
  },
  RECONCILIATION_EXCEPTION_IGNORED: {
    label: "Bỏ qua sai lệch đối soát",
    category: "Đối soát",
    tone: "neutral"
  },
  WALLET_TOP_UP_CREATED: {
    label: "Tạo yêu cầu nạp tiền vào ví",
    category: "Ví GoRent",
    tone: "info"
  },
  WALLET_FUNDS_HELD: {
    label: "Tạm giữ tiền cọc/thanh toán trong ví",
    category: "Ví GoRent",
    tone: "warning"
  },
  WALLET_PAYMENT_AUTHORIZED: {
    label: "Giữ tiền thanh toán từ ví GoRent",
    category: "Thanh toán",
    tone: "info"
  },
  VIETQR_PAYMENT_CREATED: {
    label: "Tạo mã thanh toán VietQR",
    category: "Thanh toán",
    tone: "info"
  },
  RENTAL_CANCEL_PAYMENT_SETTLED: {
    label: "Tất toán phí hủy đơn thuê",
    category: "Tài chính",
    tone: "neutral"
  },
  WALLET_RENTAL_SETTLED: {
    label: "Quyết toán thanh toán ví cho đơn thuê",
    category: "Tài chính",
    tone: "success"
  },
  OWNER_RENTAL_SETTLED: {
    label: "Quyết toán doanh thu cho chủ xe",
    category: "Tài chính",
    tone: "success"
  },
  WITHDRAWAL_REQUESTED: {
    label: "Gửi yêu cầu rút tiền về ngân hàng",
    category: "Rút tiền",
    tone: "warning"
  },
  WITHDRAWAL_APPROVED: {
    label: "Duyệt yêu cầu rút tiền",
    category: "Phê duyệt",
    tone: "success"
  },
  WITHDRAWAL_REJECTED: {
    label: "Từ chối yêu cầu rút tiền",
    category: "Từ chối",
    tone: "danger"
  },
  REFUND_REQUESTED: {
    label: "Tạo yêu cầu hoàn tiền / hoàn cọc",
    category: "Hoàn tiền",
    tone: "warning"
  },
  REFUND_APPROVED: {
    label: "Duyệt yêu cầu hoàn tiền / hoàn cọc",
    category: "Phê duyệt",
    tone: "success"
  },
  REFUND_REJECTED: {
    label: "Từ chối yêu cầu hoàn tiền / hoàn cọc",
    category: "Từ chối",
    tone: "danger"
  }
};

export const AUDIT_ENTITY_LABELS: Record<string, string> = {
  RECONCILIATION_RUN: "Phiên đối soát hệ thống",
  PAYMENT_WEBHOOK_EVENT: "Giao dịch Webhook VietQR",
  PAYMENT: "Giao dịch thanh toán",
  RENTAL: "Đơn thuê xe",
  WALLET_TOP_UP: "Lệnh nạp tiền ví",
  WITHDRAWAL: "Yêu cầu rút tiền",
  REFUND_REQUEST: "Yêu cầu hoàn tiền",
  USER: "Tài khoản người dùng",
  ROLE: "Vai trò hệ thống",
  OWNER: "Chủ xe đối tác",
  DRIVER: "Tài xế",
  VEHICLE: "Phương tiện",
  VEHICLE_TYPE: "Loại phương tiện",
  CUSTOMER_DOCUMENT: "Giấy tờ xác minh (KYC) khách thuê",
  OPERATING_EXPENSE: "Chi phí vận hành",
  SUPPORT_TICKET: "Phiếu hỗ trợ khách hàng",
  FINANCE_REPORT: "Báo cáo tài chính"
};

const TICKET_STATUS_LABELS: Record<string, string> = {
  OPEN: "Đang mở",
  IN_PROGRESS: "Đang xử lý",
  RESOLVED: "Đã giải quyết",
  CLOSED: "Đã đóng"
};

const PRIORITY_LABELS: Record<string, string> = {
  LOW: "Thấp",
  MEDIUM: "Trung bình",
  HIGH: "Cao",
  URGENT: "Khẩn cấp"
};

const SOURCE_LABELS: Record<string, string> = {
  WEBHOOK: "Webhook ngân hàng",
  PROVIDER_POLL: "Quét sao kê tự động"
};

const PAYEE_LABELS: Record<string, string> = {
  OWNER: "Chủ xe đối tác",
  DRIVER: "Tài xế"
};

const FALLBACK_KEY_LABELS: Record<string, string> = {
  amount: "Số tiền",
  reason: "Lý do",
  note: "Ghi chú",
  status: "Trạng thái",
  priority: "Độ ưu tiên",
  resolution: "Hướng xử lý",
  plateNumber: "Biển số xe",
  reference: "Mã tham chiếu",
  transactionId: "Mã giao dịch ngân hàng",
  category: "Hạng mục",
  type: "Loại",
  period: "Kỳ báo cáo",
  error: "Thông báo lỗi",
  cancellationFee: "Phí hủy đơn",
  totalCollected: "Đã thu hồi",
  grossAmount: "Doanh thu gộp",
  commissionAmount: "Hoa hồng sàn",
  withholdingTaxAmount: "Thuế khấu trừ hộ",
  netCredit: "Thực nhận"
};

function asRecord(value: unknown): JsonRecord | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as JsonRecord;
}

function asNumber(value: unknown): number {
  const num = Number(value ?? 0);
  return Number.isFinite(num) ? num : 0;
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : value == null ? "" : String(value);
}

function shortId(id: string): string {
  return id.length > 14 ? `#${id.slice(0, 8)}` : id;
}

export function formatAuditAction(action: string): AuditActionMeta {
  return (
    AUDIT_ACTION_MAP[action] ?? {
      label: action.replaceAll("_", " ").toLowerCase(),
      category: "Hệ thống",
      tone: "neutral"
    }
  );
}

export function formatAuditEntity(entityType: string, entityId?: string | null) {
  const typeLabel = AUDIT_ENTITY_LABELS[entityType] ?? entityType;
  if (!entityId) {
    return { typeLabel, idLabel: "Không có mã tham chiếu", fullId: "" };
  }
  if (entityType === "FINANCE_REPORT") {
    const [period, key] = entityId.split(":");
    const periodText = period === "day" ? "Ngày" : period === "month" ? "Tháng" : period;
    return {
      typeLabel,
      idLabel: key ? `Kỳ: ${periodText} ${key}` : `Mã: ${entityId}`,
      fullId: entityId
    };
  }
  return {
    typeLabel,
    idLabel: `Mã tham chiếu: ${shortId(entityId)}`,
    fullId: entityId
  };
}

export function formatAuditMetadata(action: string, rawMetadata: unknown): string[] {
  const meta = asRecord(rawMetadata);
  if (!meta || Object.keys(meta).length === 0) {
    return ["Không có thông tin bổ sung"];
  }

  if (action.startsWith("FINE_")) {
    const result = [
      "Hồ sơ phạt nguội · " + shortId(asString(meta.fineId)),
      "Lần cập nhật " + asNumber(meta.version) + " · " + (fineStages[asString(meta.status)] ?? "Đã cập nhật"),
      "Số tiền · " + money(asNumber(meta.amount))
    ];
    if (meta.customerLedgerId) result.push("Giao dịch ví khách thuê · " + asString(meta.customerLedgerId));
    if (meta.ownerLedgerId) result.push("Giao dịch ví chủ xe · " + asString(meta.ownerLedgerId));
    return result;
  }

  switch (action) {
    case "PROVIDER_RECONCILIATION_COMPLETED": {
      const expired = asRecord(meta.expired);
      const driver = asRecord(meta.driverSettlement);
      const owner = asRecord(meta.ownerSettlement);
      return [
        `Nguồn đối soát: ${meta.providerConfigured ? "Cổng ngân hàng đã kết nối" : "Nội bộ (chưa gắn API ngân hàng)"}`,
        `Giao dịch quét: ${asNumber(meta.fetchedCount)} · Khớp đúng: ${asNumber(meta.exactCount)} · Bất thường: ${asNumber(meta.exceptionCount)} · Trùng: ${asNumber(meta.duplicateCount)}`,
        `Tự đóng quá hạn: ${asNumber(expired?.topUps)} lệnh nạp ví, ${asNumber(expired?.payments)} giao dịch thuê xe`,
        `Kết chuyển ví: ${asNumber(driver?.settled)} tài xế (${money(asNumber(driver?.amount))}), ${asNumber(owner?.settled)} chủ xe (${money(asNumber(owner?.amount))})`
      ];
    }
    case "PROVIDER_RECONCILIATION_FAILED":
      return [`Lỗi đối soát: ${asString(meta.error) || "Không xác định"}`];
    case "PROVIDER_TRANSACTION_MATCHED":
    case "PROVIDER_TRANSACTION_EXCEPTION":
    case "PROVIDER_TRANSACTION_DUPLICATE": {
      const lines = [
        `Mã GD ngân hàng: ${asString(meta.transactionId) || "—"} · Nội dung CK: ${asString(meta.reference) || "—"}`
      ];
      if (meta.receivedAmount !== undefined) {
        const expected = meta.expectedAmount != null ? money(asNumber(meta.expectedAmount)) : "Chưa xác định";
        lines.push(`Số tiền nhận: ${money(asNumber(meta.receivedAmount))} (Kỳ vọng: ${expected})`);
      }
      if (meta.classification) {
        const cls = asString(meta.classification);
        const src = meta.source
          ? ` · Nguồn: ${SOURCE_LABELS[asString(meta.source)] ?? asString(meta.source)}`
          : "";
        lines.push(`Phân loại: ${labels[cls] ?? cls}${src}`);
      }
      if (meta.duplicateCount !== undefined) {
        lines.push(`Số lần ghi nhận trùng lặp: ${asNumber(meta.duplicateCount)}`);
      }
      return lines;
    }
    case "RECONCILIATION_EXCEPTION_ACCEPTED":
    case "RECONCILIATION_EXCEPTION_IGNORED": {
      const cls = asString(meta.classification);
      return [
        `Phân loại: ${labels[cls] ?? cls} · Số tiền: ${money(asNumber(meta.amount))}`,
        `Ghi chú xử lý: ${asString(meta.note) || "Không có ghi chú"}`
      ];
    }
    case "ROLE_PERMISSIONS_UPDATED": {
      const count = Array.isArray(meta.permissionIds) ? meta.permissionIds.length : 0;
      return [`Đã cấu hình lại danh sách quyền cho vai trò (${count} quyền được bật)`];
    }
    case "USER_ROLES_UPDATED": {
      const count = Array.isArray(meta.roleIds) ? meta.roleIds.length : 0;
      return [`Đã gán lại vai trò cho tài khoản (${count} vai trò đang giữ) và đăng xuất phiên cũ`];
    }
    case "USER_STATUS_UPDATED": {
      const status = asString(meta.status);
      return [`Trạng thái tài khoản mới: ${labels[status] ?? status}`];
    }
    case "OWNER_REJECTED":
    case "DRIVER_REJECTED":
    case "RENTAL_CANCELLED_BY_ADMIN":
      return [`Lý do: ${asString(meta.reason) || "Không ghi rõ lý do"}`];
    case "RENTAL_DISPUTE_RESOLVED":
      return [`Kết luận phân xử: ${asString(meta.note) || "Không có ghi chú"}`];
    case "RENTAL_DRIVER_ASSIGNED":
      return [`Đã phân công tài xế có mã hồ sơ ${shortId(asString(meta.driverId))}`];
    case "PLATFORM_VEHICLE_CREATED":
      return [`Biển số xe mới: ${asString(meta.plateNumber) || "—"}`];
    case "OWNER_UPDATED": {
      const fields = Array.isArray(meta.updatedFields) ? meta.updatedFields.length : 0;
      return [`Đã cập nhật ${fields > 0 ? `${fields} trường` : ""} thông tin hồ sơ chủ xe`];
    }
    case "DRIVER_UPDATED": {
      const fields = Array.isArray(meta.updatedFields) ? meta.updatedFields.length : 0;
      return [`Đã cập nhật ${fields > 0 ? `${fields} trường` : ""} thông tin hồ sơ tài xế`];
    }
    case "OPERATING_EXPENSE_RECORDED": {
      const category = asString(meta.category);
      const scope = meta.vehicleId
        ? `Gắn với xe ${shortId(asString(meta.vehicleId))}`
        : "Chi phí vận hành chung";
      return [
        `Hạng mục: ${labels[category] ?? category} · Số tiền: ${money(asNumber(meta.amount))}`,
        `Phạm vi: ${scope}`
      ];
    }
    case "KYC_APPROVED":
    case "KYC_REJECTED": {
      const docType = asString(meta.type);
      const lines = [`Loại giấy tờ: ${labels[docType] ?? docType}`];
      if (meta.reason) lines.push(`Lý do từ chối: ${asString(meta.reason)}`);
      return lines;
    }
    case "SUPPORT_TICKET_UPDATED": {
      const lines: string[] = [];
      if (meta.status) {
        const status = asString(meta.status);
        lines.push(`Trạng thái mới: ${TICKET_STATUS_LABELS[status] ?? labels[status] ?? status}`);
      }
      if (meta.priority) {
        const priority = asString(meta.priority);
        lines.push(`Độ ưu tiên: ${PRIORITY_LABELS[priority] ?? priority}`);
      }
      if (meta.assignedToId !== undefined) {
        lines.push(
          meta.assignedToId
            ? `Người phụ trách: ${shortId(asString(meta.assignedToId))}`
            : "Bỏ gán người phụ trách"
        );
      }
      if (meta.resolution) {
        lines.push(`Nội dung xử lý: ${asString(meta.resolution)}`);
      }
      return lines.length ? lines : ["Đã cập nhật thông tin phiếu hỗ trợ"];
    }
    case "FINANCE_REPORT_EXPORTED": {
      const period =
        meta.period === "day" ? "Theo ngày" : meta.period === "month" ? "Theo tháng" : asString(meta.period);
      return [
        `Kỳ báo cáo: ${period}`,
        `Khoảng thời gian: ${meta.start ? date(asString(meta.start)) : "—"} → ${meta.end ? date(asString(meta.end)) : "—"}`
      ];
    }
    case "WALLET_TOP_UP_CREATED":
      return [
        `Số tiền nạp: ${money(asNumber(meta.amount))} · Nội dung CK: ${asString(meta.reference) || "—"}`,
        `Hạn thanh toán: ${meta.expiresAt ? date(asString(meta.expiresAt)) : "—"}`
      ];
    case "WALLET_FUNDS_HELD":
      return [`Số tiền tạm giữ trong ví: ${money(asNumber(meta.amount))}`];
    case "WALLET_PAYMENT_AUTHORIZED":
      return [
        `Tổng tiền tạm giữ từ ví: ${money(asNumber(meta.totalAmount))}`,
        `Trong đó tiền cọc thế chấp: ${money(asNumber(meta.depositHoldAmount))}`
      ];
    case "VIETQR_PAYMENT_CREATED":
      return [
        `Số tiền thanh toán: ${money(asNumber(meta.totalAmount))}`,
        `Nội dung chuyển khoản: ${asString(meta.reference) || "—"}`
      ];
    case "RENTAL_CANCEL_PAYMENT_SETTLED":
      return [
        `Phí hủy áp dụng: ${money(asNumber(meta.cancellationFee))} · Đã thu hồi: ${money(asNumber(meta.totalCollected))}`
      ];
    case "WALLET_RENTAL_SETTLED": {
      const lines = [
        `Tổng đã giữ: ${money(asNumber(meta.totalAuthorized))} · Khấu trừ cọc: ${money(asNumber(meta.heldCapture))} · Hoàn cọc: ${money(asNumber(meta.released))}`
      ];
      if (asNumber(meta.availableCapture) > 0 || asNumber(meta.receivable) > 0) {
        lines.push(
          `Thu thêm từ ví khả dụng: ${money(asNumber(meta.availableCapture))} · Công nợ phải thu: ${money(asNumber(meta.receivable))}`
        );
      }
      return lines;
    }
    case "OWNER_RENTAL_SETTLED":
      return [
        `Doanh thu gộp: ${money(asNumber(meta.grossAmount))} · Hoa hồng sàn: ${money(asNumber(meta.commissionAmount))}`,
        `Thuế khấu trừ hộ: ${money(asNumber(meta.withholdingTaxAmount))} · Chủ xe thực nhận: ${money(asNumber(meta.netCredit))}`
      ];
    case "WITHDRAWAL_REQUESTED": {
      const payee = PAYEE_LABELS[asString(meta.payeeType)] ?? asString(meta.payeeType);
      return [`Đối tượng rút tiền: ${payee} · Số tiền: ${money(asNumber(meta.amount))}`];
    }
    case "WITHDRAWAL_APPROVED":
    case "WITHDRAWAL_REJECTED": {
      const lines = [`Số tiền rút: ${money(asNumber(meta.amount))}`];
      if (meta.reason) lines.push(`Lý do từ chối: ${asString(meta.reason)}`);
      return lines;
    }
    case "REFUND_REQUESTED":
    case "REFUND_APPROVED":
    case "REFUND_REJECTED": {
      const lines = [`Số tiền hoàn: ${money(asNumber(meta.amount))}`];
      if (meta.reason) lines.push(`Lý do từ chối: ${asString(meta.reason)}`);
      return lines;
    }
    default: {
      return Object.entries(meta)
        .filter(([, val]) => val !== undefined && val !== null && val !== "")
        .map(([key, val]) => {
          const label = FALLBACK_KEY_LABELS[key] ?? key;
          if (typeof val === "number" && /amount|fee|credit|tax|collected/i.test(key)) {
            return `${label}: ${money(val)}`;
          }
          if (typeof val === "string") {
            return `${label}: ${labels[val] ?? val}`;
          }
          if (Array.isArray(val)) {
            return `${label}: ${val.length} mục`;
          }
          return `${label}: ${String(val)}`;
        });
    }
  }
}
