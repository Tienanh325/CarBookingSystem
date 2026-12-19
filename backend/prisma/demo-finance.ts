import "dotenv/config";
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();
async function main() {
  const url = new URL(process.env.DATABASE_URL!);
  if (
    process.env.NODE_ENV === "production" ||
    url.host !== "127.0.0.1:3307" ||
    url.pathname !== "/ride_booking"
  )
    throw Error("Chỉ dùng cho cơ sở dữ liệu phát triển của dự án.");
  const rates = [750000, 1050000, 850000, 1350000, 950000, 1600000, 1200000];
  const types = ["VEHICLE_CLEANING", "PARKING_FEE", "FUEL_AND_ENERGY"] as const;
  const labels = ["Vệ sinh xe", "Phí đỗ xe", "Nhiên liệu"];
  const today = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
  const end = Math.min(Date.now() - 60000, Date.parse(today + "T17:00:00+07:00"));
  await db.$transaction(async (tx) => {
    const vehicles = await tx.vehicle.findMany({
      where: { ownershipType: "PLATFORM", isActive: true, supportedModes: { in: ["BOTH", "SELF_DRIVE"] } },
      orderBy: { plateNumber: "asc" },
      take: 3
    });
    if (vehicles.length < 3) throw Error("Cần ít nhất ba xe công ty.");
    for (let i = 0; i < rates.length; i++) {
      const bookingCode = "DEMO-TC-" + (i + 1);
      if (await tx.rentalBooking.findUnique({ where: { bookingCode } })) continue;
      const customer = await tx.user.upsert({
        where: { username: "demo_tc_" + i },
        update: {},
        create: {
          username: "demo_tc_" + i,
          phone: "000044000" + i,
          fullName: "Khách mẫu " + (i + 1),
          roles: { create: { role: { connect: { name: "CUSTOMER" } } } },
          customerProfile: { create: {} }
        }
      });
      if (customer.phone !== "000044000" + i || customer.passwordHash) throw Error("Trùng tài khoản mẫu.");
      const vehicleId = vehicles[i % 3].id;
      const completedAt = new Date(end - (6 - i) * 86400000);
      const pickupAt = new Date(completedAt.getTime() - 6 * 3600000);
      const createdAt = new Date(pickupAt.getTime() - 3600000);
      const net = rates[i],
        vat = net / 10,
        total = net + vat;
      const address = "Điểm nhận xe mẫu, Quận 1, TP. Hồ Chí Minh";
      const rental = await tx.rentalBooking.create({
        data: {
          bookingCode,
          customerId: customer.id,
          vehicleId,
          rentalMode: "SELF_DRIVE",
          status: "COMPLETED",
          pickupAddress: address,
          returnAddress: address,
          pickupLat: 10.77,
          pickupLng: 106.7,
          returnLat: 10.77,
          returnLng: 106.7,
          createdAt,
          confirmedAt: createdAt,
          pickupAt,
          actualStartAt: pickupAt,
          returnAt: completedAt,
          actualReturnAt: completedAt,
          completedAt,
          baseRentalFee: net,
          subtotalBeforeTax: net,
          vatAmount: vat,
          estimatedRentalTotal: total,
          finalTotal: total,
          platformGrossRevenue: total,
          platformNetRevenue: net,
          commissionRate: 0,
          paymentMethod: "CASH",
          payments: {
            create: {
              customerId: customer.id,
              method: "CASH",
              status: "PAID",
              paymentReference: bookingCode,
              amount: total,
              capturedAmount: total,
              rentalComponentAmount: total,
              paidAt: completedAt,
              createdAt: completedAt
            }
          }
        }
      });
      await tx.operatingExpense.create({
        data: {
          rentalId: rental.id,
          vehicleId,
          category: types[i % 3],
          amount: [80000, 50000, 180000][i % 3],
          description: "[" + bookingCode + "] " + labels[i % 3],
          incurredAt: completedAt,
          createdAt: completedAt
        }
      });
    }
  });
  console.log(
    await db.rentalBooking.aggregate({
      where: { bookingCode: { startsWith: "DEMO-TC-" }, status: "COMPLETED" },
      _count: true,
      _sum: { finalTotal: true, platformNetRevenue: true }
    })
  );
}
main().finally(() => db.$disconnect());
