import { money, date } from "../types";
export type Leg = {
  sequence: number;
  vehicleLabel: string;
  startAt: string;
  endAt?: string | null;
  startKm: number;
  endKm: number | null;
  startFuel: number;
  endFuel: number | null;
  rentalAmount: string | number | null;
  extraAmount: string | number | null;
};
export function RentalLegs({ legs }: { legs?: Leg[] }) {
  if (!legs?.length) return null;
  const settled = legs.every((l) => l.rentalAmount != null);
  return (
    <section className="space-y-3 rounded-xl bg-slate-50 p-4 text-slate-900" aria-label="Chi tiết các chặng">
      <h3 className="font-bold">{settled ? "Quyết toán theo chặng" : "Hành trình đổi xe"}</h3>
      <p className="text-sm">
        Tiền thuê chia theo thời gian sử dụng. Hạn mức km và tiền cọc áp dụng một lần cho cả đơn. Nhiên liệu
        tính riêng từng xe.
      </p>
      {legs.map((l) => (
        <article className="border-t pt-2 text-sm space-y-1" key={l.sequence}>
          <strong>
            Chặng {l.sequence} · {l.vehicleLabel}
          </strong>
          <p>
            {date(l.startAt)} → {l.endAt ? date(l.endAt) : "Đang sử dụng"}
          </p>
          <p>
            Đồng hồ {l.startKm} km{" "}
            {l.endKm != null && (
              <>
                → {l.endKm} km · Đã đi {l.endKm - l.startKm} km
              </>
            )}
          </p>
          <p>
            Nhiên liệu hoặc pin {l.startFuel}% {l.endFuel != null && <>→ {l.endFuel}%</>}
          </p>
          {settled && (
            <>
              <p>
                Tiền thuê {money(l.rentalAmount)} · Phát sinh {money(l.extraAmount)}
              </p>
              <strong>Tổng chặng {money(Number(l.rentalAmount) + Number(l.extraAmount))}</strong>
            </>
          )}
        </article>
      ))}
      {settled && (
        <p className="font-bold">
          Tổng các chặng{" "}
          {money(legs.reduce((sum, l) => sum + Number(l.rentalAmount) + Number(l.extraAmount), 0))}
        </p>
      )}
    </section>
  );
}
