import "dotenv/config";
import { prisma } from "../src/config/prisma";
import { createRefundRequestTx, createWithdrawalForPayee } from "../src/modules/wallets/wallet.service";
import {
  signedUploadUrl,
  storageReference,
  verifyUploadedDocument
} from "../src/integrations/object-storage.service";

// One-page test document. No personal data or scans.
function samplePdf() {
  const content =
    "BT /F1 18 Tf 40 720 Td (DEMO - Ho so kiem thu GoRent) Tj 0 -40 Td (Khong co gia tri xac minh danh tinh.) Tj ET";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Length " + content.length + " >>\nstream\n" + content + "\nendstream"
  ];
  let pdf = "%PDF-1.4\n",
    xref = "xref\n0 6\n0000000000 65535 f \n";
  objects.forEach((obj, i) => {
    xref += String(pdf.length).padStart(10, "0") + " 00000 n \n";
    pdf += i + 1 + " 0 obj\n" + obj + "\nendobj\n";
  });
  return Buffer.from(pdf + xref + "trailer\n<< /Root 1 0 R /Size 6 >>\nstartxref\n" + pdf.length + "\n%%EOF");
}
async function main() {
  const db = new URL(process.env.DATABASE_URL!);
  if (
    process.env.NODE_ENV === "production" ||
    db.host !== "127.0.0.1:3307" ||
    db.pathname !== "/ride_booking" ||
    process.env.OBJECT_STORAGE_ENDPOINT !== "http://127.0.0.1:9044"
  )
    throw Error("Chỉ chạy trên máy phát triển.");
  const payment = await prisma.payment.findUniqueOrThrow({
    where: { paymentReference: "DEMO-TC-1" },
    include: { customer: { select: { username: true, passwordHash: true } } }
  });
  if (payment.customer.username !== "demo_tc_0" || payment.customer.passwordHash)
    throw Error("Không đúng khách mẫu");
  const ticketNo = "DEMO-HT-01";
  if (!(await prisma.supportTicket.findUnique({ where: { ticketNo } }))) {
    const body = samplePdf();
    const docs = await Promise.all(
      ["khach", "tai-xe"].map(async (name) => {
        const objectKey = "demo/admin/" + name + ".pdf",
          mimeType = "application/pdf";
        const resp = await fetch(await signedUploadUrl(objectKey, mimeType, body.length), {
          method: "PUT",
          headers: { "If-None-Match": "*", "Content-Type": mimeType },
          body
        });
        if (!resp.ok && resp.status !== 412) throw Error("Lỗi tải tệp mẫu " + resp.status);
        const doc = {
          objectKey,
          mimeType,
          fileSize: body.length,
          fileUrl: storageReference(objectKey),
          originalName: name + ".pdf"
        };
        await verifyUploadedDocument(doc);
        return doc;
      })
    );
    await prisma.$transaction(async (tx) => {
      const customerId = payment.customerId;
      const createUser = (n: number, fullName: string, role: string) =>
        tx.user.create({
          data: {
            username: "demo_qt_" + n,
            phone: "000045000" + n,
            fullName,
            roles: { create: { role: { connect: { name: role } } } }
          }
        });
      const owner = await tx.ownerProfile.create({
        data: {
          userId: (await createUser(1, "Chủ xe mẫu An", "OWNER")).id,
          identityNumber: "DEMO-QT-01",
          verificationStatus: "APPROVED"
        }
      });
      await tx.ownerWallet.create({ data: { ownerId: owner.id, availableBalance: 500000 } });
      const driver = await tx.driverProfile.create({
        data: {
          userId: (await createUser(2, "Tài xế mẫu Bình", "DRIVER")).id,
          licenseClass: "B",
          licenseNumber: "DEMO-B-02"
        }
      });
      await tx.driverDocument.create({ data: { ...docs[1], driverId: driver.id, type: "DRIVER_LICENSE" } });
      await tx.customerDocument.create({
        data: { ...docs[0], userId: customerId, type: "IDENTITY", documentNumber: "DEMO-CC-01" }
      });
      const address = "Điểm thử nghiệm, Quận 1, TP. Hồ Chí Minh";
      const base = { pickupAddress: address, pickupLat: 10.77, pickupLng: 106.7 };
      const vehicleType = await tx.vehicle.findFirstOrThrow({
        where: { ownershipType: "PLATFORM", seats: 5 }
      });
      const vehicle = await tx.vehicle.create({
        data: {
          ...base,
          vehicleTypeId: vehicleType.vehicleTypeId,
          plateNumber: "DEMO-QT-01",
          brand: "Toyota",
          model: "Vios (xe mẫu)",
          seats: 5,
          hourlyRate: 100000,
          dailyRate: 900000,
          ownerId: owner.id,
          ownershipType: "PARTNER",
          registrationStatus: "PENDING"
        }
      });
      const sampleCar = await tx.vehicle.create({
        data: {
          ...base,
          vehicleTypeId: vehicleType.vehicleTypeId,
          plateNumber: "DEMO-QT-02",
          brand: "Toyota",
          model: "Vios (điều phối mẫu)",
          seats: 5,
          hourlyRate: 100000,
          dailyRate: 900000,
          ownershipType: "PLATFORM",
          registrationStatus: "APPROVED",
          isActive: false
        }
      });
      const hour = (n: number) => new Date(Date.now() + 3600000 * n);
      await tx.vehicleAvailabilityBlock.create({
        data: {
          vehicleId: sampleCar.id,
          startAt: hour(48),
          endAt: hour(52),
          reason: "MAINTENANCE",
          note: "[DEMO] Bảo dưỡng định kỳ"
        }
      });
      const rental = {
        ...base,
        customerId,
        vehicleId: sampleCar.id,
        ownerId: null,
        returnAddress: address,
        returnLat: 10.77,
        returnLng: 106.7,
        baseRentalFee: 600000,
        estimatedRentalTotal: 660000,
        subtotalBeforeTax: 600000,
        vatAmount: 60000,
        paymentMethod: "CASH" as const
      };
      const dispute = await tx.rentalBooking.create({
        data: {
          ...rental,
          bookingCode: "DEMO-TC-08",
          rentalMode: "SELF_DRIVE",
          status: "DISPUTED",
          pickupAt: hour(-30),
          returnAt: hour(-24),
          actualStartAt: hour(-30),
          actualReturnAt: hour(-24),
          createdAt: hour(-32),
          extraCharges: {
            create: {
              description: "[DEMO] Khách đề nghị xem lại phí vệ sinh",
              category: "CLEANING_FEE",
              amount: 100000,
              unitPrice: 100000,
              status: "DISPUTED",
              beneficiary: "PLATFORM"
            }
          }
        }
      });
      await tx.rentalBooking.create({
        data: {
          ...rental,
          ownerId: null,
          vehicleId: sampleCar.id,
          bookingCode: "DEMO-DP-01",
          rentalMode: "WITH_DRIVER",
          status: "CONFIRMED",
          confirmedAt: new Date(),
          pickupAt: hour(20),
          returnAt: hour(26)
        }
      });
      await tx.supportTicket.create({
        data: {
          ticketNo,
          customerId,
          rentalId: dispute.id,
          subject: "[DEMO] Kiểm tra phí vệ sinh",
          description: "Đề nghị đối chiếu tình trạng xe khi trả."
        }
      });
      await tx.sosAlert.create({
        data: {
          userId: customerId,
          rentalId: dispute.id,
          status: "ACKNOWLEDGED",
          message: "[DEMO] Diễn tập hỗ trợ xe hỏng, không cần cứu hộ thực tế.",
          lat: 10.77,
          lng: 106.7
        }
      });
      if (!(await tx.fuelPrice.count()))
        await tx.fuelPrice.create({
          data: {
            fuelType: "GASOLINE",
            label: "[DEMO] Xăng thử nghiệm",
            unit: "lít",
            marketUnitPrice: 22000,
            isActive: false
          }
        });
      if (!(await tx.supplyEntry.count()))
        await tx.supplyEntry.create({
          data: {
            vehicleId: vehicle.id,
            category: "CLEANING_SUPPLY",
            itemName: "[DEMO] Dung dịch rửa xe",
            quantity: 2,
            unit: "chai",
            unitPrice: 50000,
            totalCost: 100000,
            supplier: "Kho mẫu"
          }
        });
      await createRefundRequestTx(tx, {
        payment,
        requestedById: customerId,
        amount: 50000,
        reason: "[DEMO] Hoàn phí dịch vụ"
      });
    });
  }
  const owner = await prisma.ownerProfile.findFirstOrThrow({
    where: {
      user: { username: "demo_qt_1", phone: "0000450001", passwordHash: null },
      identityNumber: "DEMO-QT-01"
    }
  });
  if (!(await prisma.withdrawalRequest.count({ where: { ownerId: owner.id } })))
    await createWithdrawalForPayee(owner.userId, "OWNER", {
      amount: 100000,
      accountName: "DEMO KHONG CHUYEN TIEN",
      bankCode: "DEMO",
      accountNumber: "0000000000"
    });
  console.log("Đã kiểm tra bộ dữ liệu quản trị DEMO.");
}
main().finally(() => prisma.$disconnect());
