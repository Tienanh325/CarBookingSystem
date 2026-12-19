import type { Prisma, RentalLeg, Vehicle } from "@prisma/client";
import { ApiError } from "../../utils/api-error";
import { verifyEvidence, uploadProofSchema } from "../../integrations/evidence";
import { z } from "zod";

const reading = z.object({
  km: z.number().int().min(0).max(2000000),
  fuel: z.number().int().min(0).max(100),
  photo: uploadProofSchema
});
export const handoverSchema = z.object({
  outgoing: reading,
  incoming: reading,
  location: z.string().trim().min(3).max(255)
});
export type Handover = z.infer<typeof handoverSchema>;
type Recorded = { km: number; fuel: number; photoKey: string };
export type Transfer = { outgoing: Recorded; incoming: Recorded; location: string };
export function recordTransfer(id: string, actor: string, input: Handover): Transfer {
  const read = (value: Handover["incoming"], stage: string) => ({
    km: value.km,
    fuel: value.fuel,
    photoKey: verifyEvidence("rentals/" + id + "/" + stage + "/" + actor, value.photo).objectKey
  });
  return {
    location: input.location,
    outgoing: read(input.outgoing, "SWAP_OUT"),
    incoming: read(input.incoming, "SWAP_IN")
  };
}
export async function fuelRate(tx: Prisma.TransactionClient, vehicle: Vehicle) {
  const price = await tx.fuelPrice.findFirst({ where: { fuelType: vehicle.fuelType, isActive: true } });
  const type = await tx.vehicleType.findUniqueOrThrow({ where: { id: vehicle.vehicleTypeId } });
  return type.category === "MOTORBIKE"
    ? Number(price?.shortageFeePerPctMotorbike ?? 3000)
    : Number(price?.shortageFeePerPctCar ?? 15000);
}
export function checkEnd(start: Date, km: number, end: Date, endKm: number) {
  if (end <= start)
    throw new ApiError(409, "LEG_TIME", "Thời điểm kết thúc phải sau thời điểm bắt đầu chặng.");
  if (endKm < km)
    throw new ApiError(422, "LEG_DISTANCE", "Số km trên đồng hồ không được giảm trong cùng một chặng.");
}
export async function currentLeg(tx: Prisma.TransactionClient, id: string, vehicleId: string, start: Date) {
  const leg = await tx.rentalLeg.findFirst({ where: { rentalId: id }, orderBy: { sequence: "desc" } });
  if (leg) {
    if (leg.vehicleId !== vehicleId || leg.endAt)
      throw new ApiError(409, "LEG_STALE", "Chặng hiện tại đã thay đổi. Vui lòng kiểm tra lại.");
    return leg;
  }
  const inspection = await tx.rentalInspection.findFirst({ where: { rentalId: id, type: "CHECK_IN" } });
  if (!inspection) throw new ApiError(409, "LEG_CHECK_IN", "Thiếu biên bản nhận xe ban đầu.");
  return { sequence: 1, startAt: start, startKm: inspection.odometerKm, startFuel: inspection.fuelLevelPct };
}
export async function swapLeg(
  tx: Prisma.TransactionClient,
  id: string,
  vehicle: Vehicle,
  start: Date,
  now: Date,
  payload: { oldVehicle: string; newVehicle: string; newVehicleId: string; handover: Transfer }
) {
  const { incoming, outgoing } = payload.handover;
  const leg = await currentLeg(tx, id, vehicle.id, start);
  checkEnd(leg.startAt, leg.startKm, now, outgoing.km);
  const close = {
    endAt: now,
    endKm: outgoing.km,
    endFuel: outgoing.fuel,
    fuelUnitPrice: await fuelRate(tx, vehicle)
  };
  if ("id" in leg) await tx.rentalLeg.update({ where: { id: leg.id }, data: close });
  else
    await tx.rentalLeg.create({
      data: { ...leg, ...close, rentalId: id, vehicleId: vehicle.id, vehicleLabel: payload.oldVehicle }
    });
  await tx.rentalLeg.create({
    data: {
      rentalId: id,
      sequence: leg.sequence + 1,
      vehicleId: payload.newVehicleId,
      vehicleLabel: payload.newVehicle,
      startAt: now,
      startKm: incoming.km,
      startFuel: incoming.fuel
    }
  });
}

// Round cumulative shares, so no đồng is lost across any number of transfers.
export function allocate(total: number, durations: number[]) {
  if (
    !Number.isSafeInteger(total) ||
    !durations.length ||
    durations.some((d) => !Number.isSafeInteger(d) || d <= 0)
  )
    throw new ApiError(409, "LEG_INVALID", "Số tiền hoặc thời lượng chặng không hợp lệ.");
  const duration = durations.reduce((s, d) => s + BigInt(d), 0n);
  let elapsed = 0n,
    previous = 0;
  return durations.map((d) => {
    elapsed += BigInt(d);
    const through = Math.sign(total) * Number((BigInt(Math.abs(total)) * elapsed + duration / 2n) / duration);
    const share = through - previous;
    previous = through;
    return share;
  });
}
export function splitSettlement(
  legs: RentalLeg[],
  amounts: { base: number; revenue: number; subsidy: number; total: number },
  charges: { legSequence: number | null; amount: unknown }[]
) {
  if (
    legs.some(
      (leg, i) =>
        leg.sequence !== i + 1 ||
        leg.endKm == null ||
        leg.endKm < leg.startKm ||
        leg.endFuel == null ||
        !leg.endAt ||
        (i > 0 && legs[i - 1].endAt?.getTime() !== leg.startAt.getTime())
    )
  )
    throw new ApiError(
      409,
      "LEG_INCOMPLETE",
      "Chuỗi biên bản bàn giao chưa đầy đủ hoặc thời gian giữa các chặng không khớp."
    );
  const durations = legs.map((l) => (l.endAt?.getTime() ?? 0) - l.startAt.getTime());
  const base = allocate(amounts.base, durations),
    revenue = allocate(amounts.revenue, durations),
    subsidy = allocate(amounts.subsidy, durations);
  const result = legs.map((leg, index) => ({
    sequence: leg.sequence,
    vehicleId: leg.vehicleId,
    vehicleLabel: leg.vehicleLabel,
    startAt: leg.startAt.toISOString(),
    endAt: leg.endAt!.toISOString(),
    distance: leg.endKm! - leg.startKm,
    rentalAmount: base[index],
    revenue: revenue[index],
    subsidy: subsidy[index],
    extraAmount: charges
      .filter((c) => (c.legSequence ?? legs.length) === leg.sequence)
      .reduce((sum, c) => sum + Number(c.amount), 0)
  }));
  if (result.reduce((sum, l) => sum + l.rentalAmount + l.extraAmount, 0) !== amounts.total)
    throw new ApiError(409, "LEG_TOTAL", "Tổng tiền các chặng không khớp với đơn.");
  return result;
}
