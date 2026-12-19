import { queueRentalPdfs } from "./rental-pdf-queue";
import { Prisma } from "@prisma/client";
import { prisma } from "../../config/prisma";
import { emitRentalUpdate } from "../../realtime/socket";
import { ApiError } from "../../utils/api-error";
import type { RoleName } from "../../utils/roles";
import { documentHash, documentNotice, type DocumentSection } from "./rental-documents.format";

const contact = { id: true, fullName: true, phone: true } as const;
const include = {
  customer: { select: contact },
  owner: { include: { user: { select: contact } } },
  driver: { include: { user: { select: contact } } },
  vehicle: true,
  contract: true
} satisfies Prisma.RentalBookingInclude;
type Rental = Prisma.RentalBookingGetPayload<{ include: typeof include }>;
type Actor = { userId: string; roles: RoleName[] };
const allowedStatuses = new Set([
  "CONFIRMED",
  "DRIVER_ASSIGNED",
  "READY_FOR_HANDOVER",
  "IN_RENTAL",
  "OVERDUE",
  "RETURN_INSPECTION",
  "DISPUTED",
  "COMPLETED"
]);
const money = (value: unknown) =>
  `${Number(value ?? 0).toLocaleString("vi-VN", { maximumFractionDigits: 2 })} VND`;
const time = (value: Date | null) =>
  value
    ? value.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour12: false }) + " (UTC+7)"
    : "Chưa có";
const section = (title: string, rows: Record<string, string>): DocumentSection => ({
  title,
  rows: Object.entries(rows).map(([label, value]) => ({ label, value }))
});

function authorize(rental: Rental | null, actor: Actor): asserts rental is Rental {
  if (!rental) throw new ApiError(404, "RENTAL_NOT_FOUND", "Không tìm thấy đơn thuê");
  if (
    !actor.roles.includes("ADMIN") &&
    rental.customerId !== actor.userId &&
    rental.owner?.userId !== actor.userId &&
    rental.driver?.userId !== actor.userId
  )
    throw new ApiError(403, "RENTAL_ACCESS_DENIED", "Không có quyền xem chứng từ của đơn này");
}
const canIssue = (rental: Rental, actor: Actor) =>
  actor.roles.includes("ADMIN") ||
  rental.customerId === actor.userId ||
  rental.owner?.userId === actor.userId;
function publish(rental: Rental) {
  emitRentalUpdate(rental, "rental.documents.updated", { rentalId: rental.id });
}
function contractSections(rental: Rental): DocumentSection[] {
  const ownCar = rental.customerVehicleInfo as { modelName?: string; licensePlate?: string } | null;
  const pricing = rental.pricingSnapshot as Record<string, unknown> | null;
  const storedPrice = (key: string) => (pricing?.[key] == null ? "Chưa lưu trong đơn" : money(pricing[key]));
  return [
    section("Thông tin hợp đồng theo đơn tại thời điểm lập", {
      "Mã đơn": rental.bookingCode,
      "Loại dịch vụ":
        rental.rentalMode === "SELF_DRIVE"
          ? "Thuê xe tự lái"
          : rental.rentalMode === "WITH_DRIVER"
            ? "Thuê xe có tài xế"
            : "Thuê tài xế riêng",
      "Khách thuê": `${rental.customer.fullName} – ${rental.customer.phone}`,
      "Đơn vị/cá nhân cung cấp": rental.owner
        ? `${rental.owner.businessName || rental.owner.user.fullName} – ${rental.owner.user.phone}`
        : "GoRent – đơn do nền tảng điều phối",
      "Tài xế được phân công": rental.driver
        ? `${rental.driver.user.fullName} – ${rental.driver.user.phone}`
        : "Chưa phân công / không áp dụng",
      "Phương tiện": rental.vehicle
        ? `${rental.vehicle.brand} ${rental.vehicle.model} – ${rental.vehicle.plateNumber}`
        : `${ownCar?.modelName ?? "Xe của khách"} – ${ownCar?.licensePlate ?? "Chưa có biển số"}`,
      "Giờ nhận": time(rental.pickupAt),
      "Giờ trả": time(rental.returnAt),
      "Điểm nhận": rental.pickupAddress,
      "Điểm trả": rental.returnAddress,
      "Trạng thái khi lập": rental.status
    }),
    section("Giá và tiền bảo đảm đã ghi nhận trong đơn", {
      "Tiền thuê cơ bản": money(rental.baseRentalFee),
      "Phụ phí": money(rental.surchargeAmount),
      "Phí tài xế": money(rental.driverFee),
      "Phí giao xe": money(rental.deliveryFee),
      "Phí dịch vụ": money(rental.platformServiceFee),
      "Phí bảo hiểm": money(rental.tripInsuranceFee),
      "Giảm giá": money(rental.discountAmount),
      "Thuế suất VAT": `${Number(rental.vatRate) * 100}%`,
      "Tiền VAT": money(rental.vatAmount),
      "Tổng tiền thuê dự kiến": money(rental.estimatedRentalTotal),
      "Cọc đặt chỗ": money(rental.bookingDepositAmount),
      "Cọc bảo đảm": money(rental.securityDepositAmount),
      "Phương thức thanh toán": rental.paymentMethod,
      "Cách đọc số tiền":
        "Cọc được trình bày riêng, không cộng thêm vào tổng tiền thuê. Tổng quyết toán có thể thay đổi theo gia hạn và phát sinh được xử lý trong đơn."
    }),
    section("Đơn giá và giới hạn đã lưu khi đặt", {
      "Thuê xe theo giờ": storedPrice("hourlyRate"),
      "Thuê xe theo ngày": storedPrice("dailyRate"),
      "Tài xế theo giờ": storedPrice("driverHourlyRate"),
      "Tài xế theo ngày": storedPrice("driverDailyRate"),
      "Giới hạn quãng đường/ngày":
        pricing && "dailyKmLimit" in pricing
          ? pricing.dailyKmLimit == null
            ? "Không giới hạn"
            : `${pricing.dailyKmLimit} km`
          : "Chưa lưu trong đơn",
      "Phí vượt km": storedPrice("overageFeePerKm"),
      "Phí trễ trả/giờ": storedPrice("lateFeePerHour"),
      "Thời gian miễn phí trễ trả":
        pricing?.lateGraceMinutes == null ? "Chưa lưu trong đơn" : `${pricing.lateGraceMinutes} phút`,
      "Gia hạn":
        "Số tiền gia hạn được báo riêng trước khi khách gửi yêu cầu. Chỉ phụ lục đã duyệt được đưa vào hồ sơ."
    }),
    section("Phạm vi bản lưu", {
      "Nội dung":
        "Bản này lưu thông tin đơn tại thời điểm lập. Gia hạn, biên bản giao/nhận và thanh toán cập nhật ở các chứng từ đính kèm và không ghi đè nội dung hợp đồng đã lưu.",
      "Xác nhận": "Khách xác nhận đã đọc đúng bản lưu này. Đây chưa phải chữ ký số hoặc xác nhận thanh toán.",
      "Lưu ý": documentNotice
    })
  ];
}

async function saveContract(tx: Prisma.TransactionClient, rental: Rental, issuedById: string | null) {
  const issuedAt = new Date();
  const snapshot = {
    templateVersion: 1,
    bookingCode: rental.bookingCode,
    issuedAt: issuedAt.toISOString(),
    sections: contractSections(rental)
  };
  const contract = await tx.rentalContract.create({
    data: {
      rentalId: rental.id,
      issuedById,
      issuedAt,
      snapshot: snapshot as Prisma.InputJsonValue,
      contentHash: documentHash(snapshot)
    }
  });
  await queueRentalPdfs(tx, rental.id, "contract", "bundle");
  return contract;
}

// Call only after the booking has been created or locked for confirmation.
export async function issueConfirmedContractTx(tx: Prisma.TransactionClient, rentalId: string) {
  const rental = await tx.rentalBooking.findUniqueOrThrow({ where: { id: rentalId }, include });
  if (!rental.contract && allowedStatuses.has(rental.status)) await saveContract(tx, rental, null);
}

export async function issueContract(rentalId: string, actor: Actor) {
  const result = await prisma.$transaction(
    async (tx) => {
      const accessible = await tx.rentalBooking.findUnique({ where: { id: rentalId }, include });
      authorize(accessible, actor);
      if (!canIssue(accessible, actor))
        throw new ApiError(
          403,
          "CONTRACT_ISSUE_DENIED",
          "Chỉ khách thuê, chủ xe hoặc quản trị viên được lập hợp đồng"
        );
      await tx.rentalBooking.update({ where: { id: rentalId }, data: { updatedAt: new Date() } });
      const rental = await tx.rentalBooking.findUniqueOrThrow({ where: { id: rentalId }, include });
      if (rental.contract) return { rental, contract: rental.contract, changed: false };
      if (!allowedStatuses.has(rental.status))
        throw new ApiError(
          409,
          "CONTRACT_INVALID_STATUS",
          "Chỉ lập hợp đồng cho đơn đã được xác nhận và chưa hủy"
        );
      const contract = await saveContract(tx, rental, actor.userId);
      return { rental, contract, changed: true };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted }
  );
  if (result.changed) publish(result.rental);
  return result.contract;
}

export async function acknowledgeContract(rentalId: string, actor: Actor, contentHash: string) {
  const result = await prisma.$transaction(
    async (tx) => {
      const accessible = await tx.rentalBooking.findUnique({ where: { id: rentalId }, include });
      authorize(accessible, actor);
      if (accessible.customerId !== actor.userId)
        throw new ApiError(403, "CONTRACT_ACK_DENIED", "Chỉ khách thuê của đơn được xác nhận đã đọc");
      await tx.rentalBooking.update({ where: { id: rentalId }, data: { updatedAt: new Date() } });
      const rental = await tx.rentalBooking.findUniqueOrThrow({ where: { id: rentalId }, include });
      const contract = rental.contract;
      if (!contract) throw new ApiError(409, "CONTRACT_NOT_ISSUED", "Chưa lập hợp đồng");
      if (contract.contentHash !== contentHash || documentHash(contract.snapshot) !== contentHash)
        throw new ApiError(
          409,
          "CONTRACT_VERSION_MISMATCH",
          "Nội dung không khớp. Vui lòng tải lại hợp đồng"
        );
      if (contract.acknowledgedAt) return { rental, contract, changed: false };
      if (!allowedStatuses.has(rental.status))
        throw new ApiError(
          409,
          "CONTRACT_INVALID_STATUS",
          "Đơn đã hủy hoặc hết hạn, không thể xác nhận hợp đồng"
        );
      const updated = await tx.rentalContract.update({
        where: { id: contract.id },
        data: { acknowledgedAt: new Date(), acknowledgedById: actor.userId }
      });
      await queueRentalPdfs(tx, rentalId, "contract", "bundle");
      return { rental, contract: updated, changed: true };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted }
  );
  if (result.changed) publish(result.rental);
  return result.contract;
}

export async function rentalDocuments(rentalId: string, actor: Actor) {
  return prisma.$transaction(
    async (tx) => {
      const rental = await tx.rentalBooking.findUnique({ where: { id: rentalId }, include });
      authorize(rental, actor);
      const [inspections, extensions, payments, invoice, charges, operations] = await Promise.all([
        tx.rentalInspection.findMany({
          where: { rentalId },
          include: { photos: { orderBy: { id: "asc" } }, inspector: { select: contact } },
          orderBy: { createdAt: "asc" }
        }),
        tx.rentalExtension.findMany({
          where: { rentalId, status: "APPROVED" },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }]
        }),
        tx.payment.findMany({ where: { rentalId }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] }),
        tx.invoice.findUnique({ where: { rentalId } }),
        tx.rentalExtraCharge.findMany({ where: { rentalId }, orderBy: { createdAt: "asc" } }),
        tx.rentalOperation.findMany({ where: { rentalId }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] })
      ]);
      const sections: DocumentSection[] = [
        section("Tình trạng hồ sơ hiện tại", {
          "Mã đơn": rental.bookingCode,
          "Trạng thái đơn": rental.status,
          "Giờ trả hiện tại": time(rental.returnAt),
          "Thời điểm hoàn tất": time(rental.completedAt)
        })
      ];
      const legs = await tx.rentalLeg.findMany({ where: { rentalId }, orderBy: { sequence: "asc" } });
      for (const leg of legs)
        sections.push(
          section("Chặng " + leg.sequence + " · " + leg.vehicleLabel, {
            "Bắt đầu": time(leg.startAt),
            "Kết thúc": leg.endAt ? time(leg.endAt) : "Đang sử dụng",
            "Đồng hồ": leg.startKm + " km" + (leg.endKm == null ? "" : " → " + leg.endKm + " km"),
            "Nhiên liệu hoặc pin":
              leg.startFuel + "%" + (leg.endFuel == null ? "" : " → " + leg.endFuel + "%"),
            "Tiền thuê": leg.rentalAmount == null ? "Chờ quyết toán" : money(leg.rentalAmount),
            "Phát sinh": leg.extraAmount == null ? "Chờ quyết toán" : money(leg.extraAmount),
            "Tổng chặng":
              leg.rentalAmount == null
                ? "Chờ quyết toán"
                : money(Number(leg.rentalAmount) + Number(leg.extraAmount))
          })
        );
      for (const operation of operations) {
        const payload = operation.payload as {
          oldVehicle?: string;
          newVehicle?: string;
          handover?: { location: string };
        };
        sections.push(
          section(
            operation.kind === "VEHICLE_CHANGE" ? "Phụ lục đề nghị đổi xe" : "Xử lý ngoại lệ vận hành",
            {
              "Mã xử lý": operation.id,
              Loại: operation.kind,
              "Trạng thái": operation.status,
              "Lý do": operation.reason,
              "Lập lúc": time(operation.createdAt),
              "Xử lý lúc": time(operation.resolvedAt),
              "Kết quả": operation.resolution ?? "Chưa có ghi chú",
              ...(operation.kind === "VEHICLE_CHANGE"
                ? {
                    ...(payload.handover ? { "Điểm đổi xe": payload.handover.location } : {}),
                    "Xe cũ": payload.oldVehicle ?? "",
                    "Xe đề nghị": payload.newVehicle ?? "",
                    "Chính sách":
                      "Giữ nguyên tổng giá thuê, tiền cọc và hợp đồng gốc. Chỉ đổi xe khi khách đồng ý."
                  }
                : {})
            }
          )
        );
      }
      if (rental.contract) {
        if (documentHash(rental.contract.snapshot) !== rental.contract.contentHash) {
          throw new ApiError(
            409,
            "CONTRACT_VERSION_MISMATCH",
            "Bản hợp đồng không khớp mã kiểm tra. Vui lòng liên hệ điều hành."
          );
        }
        const snapshot = rental.contract.snapshot as { sections: DocumentSection[] };
        sections.push(
          {
            ...section("Bản hợp đồng đã lưu", {
              "Cách lập": rental.contract.issuedById ? "Lập theo yêu cầu" : "Tự động khi xác nhận đơn",
              "Mã bản lưu": rental.contract.id,
              "Phiên bản mẫu": String(rental.contract.version),
              "Lập lúc": time(rental.contract.issuedAt),
              "SHA-256": rental.contract.contentHash,
              "Khách xác nhận đã đọc": time(rental.contract.acknowledgedAt)
            }),
            kind: "contract"
          },
          ...snapshot.sections.map((item) => ({ ...item, kind: "contract" as const }))
        );
      } else sections.push(section("Hợp đồng", { "Tình trạng": "Chưa lập bản hợp đồng" }));
      const ownCar = rental.customerVehicleInfo as { modelName?: string; licensePlate?: string } | null;
      const vehicle = rental.vehicle
        ? [rental.vehicle.brand, rental.vehicle.model, "–", rental.vehicle.plateNumber].join(" ")
        : [ownCar?.modelName, ownCar?.licensePlate].filter(Boolean).join(" – ") || "Chưa ghi nhận";
      for (const inspection of inspections) {
        const pickup = inspection.type === "CHECK_IN";
        sections.push({
          kind: pickup ? "handover" : "return",
          ...section(inspection.type === "CHECK_IN" ? "Biên bản giao xe" : "Biên bản nhận lại xe", {
            "Mã biên bản": inspection.id,
            "Khách thuê": rental.customer.fullName,
            "Xe bàn giao": legs.length ? (pickup ? legs[0] : legs[legs.length - 1]).vehicleLabel : vehicle,
            "Địa điểm theo đơn": pickup ? rental.pickupAddress : rental.returnAddress,
            "Thời điểm thực tế": time(pickup ? rental.actualStartAt : rental.actualReturnAt),
            "Người lập": inspection.inspector.fullName,
            ...(rental.driver ? { "Tài xế": rental.driver.user.fullName } : {}),
            "Lập lúc": time(inspection.createdAt),
            "Khách xác nhận": time(inspection.customerConfirmedAt),
            "Công-tơ-mét": `${inspection.odometerKm} km`,
            "Nhiên liệu hoặc pin": `${inspection.fuelLevelPct}%`,
            "Hiện trạng": inspection.conditionNotes ?? "Không ghi chú",
            "Ảnh đính kèm":
              inspection.photos
                .map(
                  (photo, index) => "Ảnh " + (index + 1) + " · mã " + photo.id + " (xem trong chi tiết đơn)"
                )
                .join("\n") || "Chưa có ảnh"
          })
        });
      }
      if (!inspections.some((item) => item.type === "CHECK_IN"))
        sections.push(section("Biên bản giao xe", { "Tình trạng": "Chưa có biên bản" }));
      if (!inspections.some((item) => item.type === "CHECK_OUT"))
        sections.push(section("Biên bản nhận lại xe", { "Tình trạng": "Chưa có biên bản" }));
      for (const extension of extensions)
        sections.push(
          section("Phụ lục gia hạn đã duyệt", {
            "Mã phụ lục": extension.id,
            "Giờ trả cũ": time(extension.previousReturnAt),
            "Giờ trả mới": time(extension.newReturnAt),
            "Tiền gia hạn": money(extension.totalAmount),
            "VAT trong gia hạn": money(extension.vatAmount),
            "Cập nhật lúc": time(extension.updatedAt)
          })
        );
      if (!extensions.length)
        sections.push(section("Phụ lục gia hạn", { "Tình trạng": "Chưa có gia hạn được duyệt" }));
      for (const payment of payments)
        sections.push(
          section("Chứng từ thanh toán", {
            "Mã thanh toán": payment.id,
            "Mục đích": payment.purpose,
            "Trạng thái": payment.status,
            "Phương thức": payment.method,
            "Số tiền yêu cầu": money(payment.amount),
            "Đã thu ghi nhận": money(payment.capturedAmount),
            "Đã hoàn ghi nhận": money(payment.refundedAmount),
            "Thanh toán lúc": time(payment.paidAt)
          })
        );
      if (!payments.length)
        sections.push(section("Thanh toán", { "Tình trạng": "Chưa có chứng từ thanh toán" }));
      for (const charge of charges)
        sections.push(
          section("Khoản phát sinh", {
            "Mã khoản": charge.id,
            Loại: charge.category,
            "Trạng thái": charge.status,
            "Số tiền": money(charge.amount),
            "Nội dung": charge.description
          })
        );
      const fines = await tx.trafficFine.findMany({
        where: { rentalId, status: { not: "VERIFY" } },
        orderBy: { createdAt: "asc" }
      });
      const stages = {
        NOTIFIED: "Chờ xác nhận",
        APPEALED: "Đang khiếu nại",
        ACCEPTED: "Chờ nộp",
        PAYMENT_REVIEW: "Chờ đối soát",
        SETTLED: "Đã đối soát",
        DISMISSED: "Không truy thu",
        VERIFY: "Chờ xác minh"
      };
      const parties: Record<string, string> = {
        CUSTOMER: "Khách thuê",
        OWNER: "Chủ xe",
        DRIVER: "Tài xế",
        PLATFORM: "GoRent",
        AUTHORITY: "Đơn vị xử phạt"
      };
      for (const f of fines)
        sections.push(
          section("Phạt nguội sau chuyến · " + f.noticeNo, {
            "Đơn vị phát hành": f.issuer,
            "Biển số": f.plateNumber,
            "Thời điểm": time(f.occurredAt),
            "Địa điểm": f.location,
            "Hành vi": f.violation,
            "Trạng thái": stages[f.status],
            "Bên chịu trách nhiệm": parties[f.responsible ?? ""] ?? "Không truy thu",
            "Bên nhận": parties[f.payee ?? ""] ?? "Không áp dụng",
            "Số tiền theo thông báo": money(f.amount),
            "Số tiền theo kết luận": money(f.dueAmount),
            "Đã đối soát": f.settledAt ? time(f.settledAt) : "Chưa ghi nhận",
            "Phương thức":
              f.paymentMethod === "WALLET"
                ? "Ví GoRent"
                : f.paymentMethod === "EXTERNAL"
                  ? "Biên lai ngoài ví"
                  : "Chưa thanh toán",
            "Ghi chú": "Khoản riêng sau chuyến, không cộng vào hóa đơn thuê xe."
          })
        );
      if (invoice)
        sections.push({
          kind: "invoice",
          ...section("Hóa đơn quyết toán nội bộ", {
            "Khách thuê": rental.customer.fullName,
            "Phương tiện": legs.length ? legs.map((leg) => leg.vehicleLabel).join("\n") : vehicle,
            "Số chứng từ": invoice.invoiceNumber,
            "Ngày lập": time(invoice.issuedAt),
            "Tiền thuê đã gồm thuế": money(
              invoice.total.minus(invoice.extraTaxableAmount).minus(invoice.extraPassthroughAmount)
            ),
            "Phát sinh đã gồm thuế": money(invoice.extraTaxableAmount),
            "Khoản thu hộ": money(invoice.extraPassthroughAmount),
            "Tổng quyết toán": money(invoice.total),
            "Thuế suất": Number(invoice.vatRate) * 100 + "%",
            "Thuế đã gồm trong tổng (VAT)": money(invoice.vatAmount),
            "Tiền thuê trước thuế": money(invoice.subtotalBeforeTax),
            "Cọc đã giữ": money(invoice.depositHeld),
            "Cọc khấu trừ": money(invoice.depositDeducted),
            "Cọc hoàn": money(invoice.depositRefunded)
          })
        });
      else sections.push(section("Quyết toán", { "Tình trạng": "Chưa phát hành chứng từ quyết toán" }));
      return {
        bookingCode: rental.bookingCode,
        generatedAt: new Date().toISOString(),
        notice: documentNotice,
        availablePdfs: [...new Set(["bundle", ...sections.flatMap((x) => (x.kind ? [x.kind] : []))])],
        contract: rental.contract,
        canIssue: !rental.contract && canIssue(rental, actor) && allowedStatuses.has(rental.status),
        canAcknowledge:
          !!rental.contract &&
          !rental.contract.acknowledgedAt &&
          rental.customerId === actor.userId &&
          allowedStatuses.has(rental.status),
        sections
      };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead }
  );
}
