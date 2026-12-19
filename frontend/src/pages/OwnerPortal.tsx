import { DisputePanel, hasDispute } from "../components/DisputePanel";
import { ratingText } from "../types";
import { VehicleDossier } from "../components/VehicleDossier";
import { InspectionFields, readPhotos } from "../components/Evidence";
import { VehiclePickupFields, pickupPayload } from "../components/VehiclePickupFields";
import { PortalDock } from "../components/PortalDock";
import { currentTrips } from "../services/tripPriority";
import { House, ClipboardList, CalendarDays, Car, Wallet } from "lucide-react";
import { RentalHistory, WalletHistory } from "../components/HistoryPanels";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { ConfirmReasonModal, Feedback, Modal, RentalDetails } from "../components/LiveUI";
import { PortalUserMenu } from "../components/PortalUserMenu";
import { StatusBadge, statusTone } from "../components/StatusBadge";
import { mutate } from "../services/api";
import { useLive, useResource } from "../services/live";
import { resolveVehicleImage } from "../services/vehicleMedia";
import {
  date,
  labels,
  money,
  rentalVehiclePlate,
  rentalVehicleTitle,
  type OwnerProfile,
  type OwnerWallet,
  type RentalBooking,
  type Vehicle,
  type VehicleAvailabilityBlock,
  type VehicleType
} from "../types";

type OwnerTab = "dashboard" | "vehicles" | "schedule" | "rentals" | "wallet" | "tax";
type ExtraDraft = { category: string; amount: string; description: string };

function initialsFromName(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "GR";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

export function OwnerPortal() {
  const { auth } = useLive();
  const [tab, setTab] = useState<OwnerTab>("dashboard");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const profile = useResource<OwnerProfile>("/owners/me");
  const vehicles = useResource<Vehicle[]>("/owners/me/vehicles");
  const vehicleTypes = useResource<VehicleType[]>("/vehicle-types");
  const rentals = useResource<RentalBooking[]>("/rentals?as=owner");
  const wallet = useResource<OwnerWallet>("/owners/me/wallet");

  const [selectedRentalId, setSelectedRentalId] = useState("");
  const [rentalFilter, setRentalFilter] = useState("ALL");
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);
  const [showAddVehicleModal, setShowAddVehicleModal] = useState(false);
  const [selectedVehicleForBlocks, setSelectedVehicleForBlocks] = useState<string>("");
  const [showBlocksModal, setShowBlocksModal] = useState(false);
  const [rejectingRentalId, setRejectingRentalId] = useState<string | null>(null);
  const [calAnchor, setCalAnchor] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });

  const blocks = useResource<VehicleAvailabilityBlock[]>(
    selectedVehicleForBlocks ? `/owners/me/vehicles/${selectedVehicleForBlocks}/blocks` : null
  );

  const [extraDrafts, setExtraDrafts] = useState<ExtraDraft[]>([
    { category: "CLEANING_FEE", amount: "", description: "" }
  ]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!selectedVehicleForBlocks && vehicles.data?.length) {
      setSelectedVehicleForBlocks(vehicles.data[0].id);
    }
  }, [vehicles.data, selectedVehicleForBlocks]);

  const filteredRentals = useMemo(() => {
    const items = rentals.data ?? [];
    if (rentalFilter === "PENDING") return items.filter((r) => r.status === "PENDING_CONFIRMATION");
    if (rentalFilter === "START")
      return items.filter((r) => ["CONFIRMED", "DRIVER_ASSIGNED", "READY_FOR_HANDOVER"].includes(r.status));
    if (rentalFilter === "ACTIVE") return items.filter((r) => ["IN_RENTAL", "OVERDUE"].includes(r.status));
    if (rentalFilter === "DISPUTED") return items.filter((r) => r.status === "DISPUTED");
    if (rentalFilter === "COMPLETED") return items.filter((r) => r.status === "COMPLETED");
    return items;
  }, [rentals.data, rentalFilter]);

  const selectedRental = filteredRentals.find((r) => r.id === selectedRentalId) ?? filteredRentals[0] ?? null;
  const pendingExtensions = (rentals.data ?? []).flatMap((r) =>
    (r.extensions ?? []).filter((e) => e.status === "PENDING").map((extension) => ({ rental: r, extension }))
  );
  const work = currentTrips(rentals.data ?? []).filter((r) =>
    [
      "CONFIRMED",
      "DRIVER_ASSIGNED",
      "READY_FOR_HANDOVER",
      "IN_RENTAL",
      "OVERDUE",
      "RETURN_INSPECTION",
      "DISPUTED"
    ].includes(r.status)
  );
  function openOrder(id: string) {
    setSelectedRentalId(id);
    setRentalFilter("ALL");
    setTab("rentals");
    if (window.innerWidth < 1024) {
      requestAnimationFrame(() => document.getElementById("owner-detail")?.scrollIntoView());
    }
  }

  const pendingRentals = useMemo(
    () => (rentals.data ?? []).filter((r) => r.status === "PENDING_CONFIRMATION"),
    [rentals.data]
  );

  async function run(action: () => Promise<unknown>, okMsg: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
      setNotice(okMsg);
      await Promise.all([
        profile.reload(),
        vehicles.reload(),
        rentals.reload(),
        wallet.reload(),
        blocks.reload()
      ]);
      return true;
    } catch (err) {
      setError((err as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  const [dossier, setDossier] = useState<Vehicle | null>(null);
  async function addVehicle(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    await run(
      () =>
        mutate<Vehicle>("/owners/me/vehicles", {
          vehicleTypeId: String(f.get("vehicleTypeId")),
          plateNumber: String(f.get("plateNumber")).trim().toUpperCase(),
          brand: String(f.get("brand")).trim(),
          model: String(f.get("model")).trim(),
          year: Number(f.get("year")),
          seats: Number(f.get("seats")),
          transmission: String(f.get("transmission")),
          fuelType: String(f.get("fuelType")),
          hourlyRate: Number(f.get("hourlyRate")),
          dailyRate: Number(f.get("dailyRate")),
          securityDepositAmount: Number(f.get("securityDepositAmount")),
          supportedModes: String(f.get("supportedModes") || "BOTH"),
          supportsDelivery: f.get("supportsDelivery") === "on",
          ...pickupPayload(f)
        }).then((vehicle) => {
          if (vehicle.id) setDossier(vehicle);
        }),
      "Đã đăng ký xe. Hãy nộp ảnh và giấy tờ để được xét duyệt."
    ).then((saved) => {
      if (!saved) return;
      form.reset();
      setShowAddVehicleModal(false);
    });
  }

  async function updateVehicle(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editingVehicle) return;
    const f = new FormData(e.currentTarget);
    await run(
      () =>
        mutate(
          `/owners/me/vehicles/${editingVehicle.id}`,
          {
            hourlyRate: Number(f.get("hourlyRate")),
            dailyRate: Number(f.get("dailyRate")),
            securityDepositAmount: Number(f.get("securityDepositAmount")),
            supportedModes: String(f.get("supportedModes")),
            ...pickupPayload(f),
            supportsDelivery: f.get("supportsDelivery") === "on"
          },
          "PATCH"
        ),
      "Đã cập nhật thông tin xe đối tác!"
    ).then((saved) => {
      if (saved) setEditingVehicle(null);
    });
  }

  async function addBlock(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selectedVehicleForBlocks) return;
    const form = e.currentTarget;
    const f = new FormData(form);
    await run(
      () =>
        mutate(`/owners/me/vehicles/${selectedVehicleForBlocks}/blocks`, {
          startAt: new Date(String(f.get("startAt"))).toISOString(),
          endAt: new Date(String(f.get("endAt"))).toISOString(),
          reason: String(f.get("reason")),
          note: String(f.get("note") || "")
        }),
      "Đã khóa lịch bận của xe."
    ).then((saved) => {
      if (saved) form.reset();
    });
  }

  async function handleCheckIn(e: FormEvent<HTMLFormElement>, rentalId: string) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    await run(
      () =>
        mutate(`/owners/rentals/${rentalId}/check-in`, {
          odometerKm: Number(f.get("odometerKm")),
          fuelLevelPct: Number(f.get("fuelLevelPct")),
          conditionNotes: String(f.get("conditionNotes") || ""),
          ...(f.get("pin") ? { pin: String(f.get("pin")) } : {}),
          photos: readPhotos(f)
        }),
      "Đã lập biên bản bàn giao xe!"
    );
  }

  async function handleCheckOut(e: FormEvent<HTMLFormElement>, rentalId: string) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const extraCharges = extraDrafts
      .filter((item) => Number(item.amount) > 0)
      .map((item) => ({
        category: item.category,
        description: item.description.trim() || labels[item.category] || item.category,
        quantity: 1,
        unitPrice: Number(item.amount),
        taxable: item.category !== "TOLL_AND_FINE",
        beneficiary: "OWNER"
      }));

    const saved = await run(
      () =>
        mutate(`/owners/rentals/${rentalId}/check-out`, {
          legSequence: selectedRental?.legs?.at(-1)?.sequence,
          photos: readPhotos(f),
          odometerKm: Number(f.get("odometerKm")),
          fuelLevelPct: Number(f.get("fuelLevelPct")),
          conditionNotes: String(f.get("conditionNotes") || ""),
          extraCharges
        }),
      "Đã lập biên bản nhận lại xe và gửi khách xác nhận."
    );
    if (saved) setExtraDrafts([{ category: "CLEANING_FEE", amount: "", description: "" }]);
  }

  async function withdraw(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    await run(
      () =>
        mutate("/owners/me/withdrawals", {
          amount: Number(f.get("amount")),
          bankCode: String(f.get("bankCode")),
          accountNumber: String(f.get("accountNumber")),
          accountName: String(f.get("accountName"))
        }),
      "Đã gửi yêu cầu rút tiền."
    ).then((saved) => {
      if (saved) form.reset();
    });
  }

  const blockVehicle = vehicles.data?.find((v) => v.id === selectedVehicleForBlocks);
  const partnerName = profile.data?.businessName ?? auth?.user.fullName ?? "Chủ xe đối tác";

  const navItems: { id: OwnerTab; label: string; icon: string; badge?: number }[] = [
    { id: "dashboard", label: "Tổng quan", icon: "dashboard" },
    {
      id: "rentals",
      label: "Đơn thuê xe",
      icon: "assignment_turned_in",
      badge: pendingRentals.length
    },
    { id: "schedule", label: "Lịch bận xe", icon: "calendar_month" },
    { id: "vehicles", label: "Đội xe của tôi", icon: "commute" },
    { id: "wallet", label: "Ví & Đối soát", icon: "account_balance_wallet" },
    { id: "tax", label: "Hồ sơ thuế", icon: "receipt_long" }
  ];

  const activeProtectedCount = (rentals.data ?? []).filter((r) =>
    ["CONFIRMED", "DRIVER_ASSIGNED", "READY_FOR_HANDOVER", "IN_RENTAL"].includes(r.status)
  ).length;
  const calDays = useMemo(() => {
    const first = new Date(calAnchor.year, calAnchor.month, 1);
    const startDow = (first.getDay() + 6) % 7;
    const totalDays = new Date(calAnchor.year, calAnchor.month + 1, 0).getDate();
    const prevTotal = new Date(calAnchor.year, calAnchor.month, 0).getDate();
    const today = new Date();
    const vehicleBookings = (rentals.data ?? []).filter(
      (r) => !selectedVehicleForBlocks || r.vehicleId === selectedVehicleForBlocks
    );
    const vehicleBlocks = blocks.data ?? [];

    const cells: {
      key: string;
      day: number;
      inMonth: boolean;
      isToday: boolean;
      tag?: string;
      kind?: "CONFIRMED" | "PENDING" | "BLOCKED";
    }[] = [];

    for (let i = startDow - 1; i >= 0; i -= 1) {
      cells.push({
        key: `p-${i}`,
        day: prevTotal - i,
        inMonth: false,
        isToday: false
      });
    }

    for (let d = 1; d <= totalDays; d += 1) {
      const ds = new Date(calAnchor.year, calAnchor.month, d, 0, 0, 0).getTime();
      const de = new Date(calAnchor.year, calAnchor.month, d, 23, 59, 59).getTime();
      const isToday =
        today.getFullYear() === calAnchor.year &&
        today.getMonth() === calAnchor.month &&
        today.getDate() === d;

      const blk = vehicleBlocks.find(
        (b) => new Date(b.startAt).getTime() <= de && new Date(b.endAt).getTime() >= ds
      );
      const bk = vehicleBookings.find(
        (r) =>
          !["CANCELLED", "REJECTED"].includes(r.status) &&
          new Date(r.pickupAt).getTime() <= de &&
          new Date(r.returnAt).getTime() >= ds
      );

      let kind: "CONFIRMED" | "PENDING" | "BLOCKED" | undefined;
      let tag: string | undefined;
      if (blk) {
        kind = "BLOCKED";
        tag = blk.reason || "Bảo dưỡng";
      } else if (bk) {
        if (bk.status === "PENDING_CONFIRMATION" || bk.status === "PENDING_PAYMENT") {
          kind = "PENDING";
          tag = "Chờ duyệt";
        } else {
          kind = "CONFIRMED";
          tag = `Đơn #${bk.bookingCode}`;
        }
      }

      cells.push({ key: `d-${d}`, day: d, inMonth: true, isToday, tag, kind });
    }

    let nd = 1;
    while (cells.length % 7 !== 0) {
      cells.push({ key: `n-${nd}`, day: nd, inMonth: false, isToday: false });
      nd += 1;
    }
    return cells;
  }, [calAnchor, rentals.data, blocks.data, selectedVehicleForBlocks]);

  return (
    <div className="min-h-screen pb-20 lg:pb-0 bg-surface font-body-md text-body-md text-on-surface overflow-x-hidden">
      <PortalDock
        tab={tab}
        items={[
          { label: "Tổng quan", icon: House, active: tab === "dashboard", open: () => setTab("dashboard") },
          {
            label: "Đơn thuê",
            icon: ClipboardList,
            active: tab === "rentals",
            count: pendingRentals.length,
            open: () => {
              setRentalFilter("ALL");
              setTab("rentals");
            }
          },
          {
            label: "Lịch xe",
            icon: CalendarDays,
            active: tab === "schedule",
            open: () => setTab("schedule")
          },
          { label: "Đội xe", icon: Car, active: tab === "vehicles", open: () => setTab("vehicles") },
          { label: "Ví", icon: Wallet, active: tab === "wallet", open: () => setTab("wallet") }
        ]}
      />
      {mobileNavOpen && (
        <button
          aria-label="Đóng danh mục chủ xe"
          className="fixed inset-0 bg-black/40 z-50 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
        />
      )}
      <aside
        className={`fixed left-0 top-0 h-screen overflow-y-auto w-64 bg-primary-container text-white z-50 flex flex-col pt-6 pb-8 shadow-2xl transition-transform lg:translate-x-0 ${
          mobileNavOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="px-6 mb-8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="material-symbols-outlined text-secondary-fixed-dim text-[26px]">
              directions_car
            </span>
            <span className="font-title-lg text-title-lg tracking-tight text-secondary-fixed-dim">
              GoRent Partner
            </span>
          </div>
          <button type="button" onClick={() => setMobileNavOpen(false)} className="lg:hidden text-white/70">
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        <nav className="flex-1 px-4 space-y-1" aria-label="Cổng chủ xe">
          {navItems.map((item) => {
            const activeNav = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setMobileNavOpen(false);
                }}
                className={`w-full flex items-center justify-between px-4 py-3 rounded-xl font-label-md text-label-md transition-all text-left cursor-pointer ${
                  activeNav
                    ? "bg-secondary-container text-on-secondary-container font-semibold"
                    : "text-inverse-on-surface hover:bg-inverse-surface hover:text-inverse-on-surface"
                }`}
              >
                <span className="flex items-center">
                  <span className="material-symbols-outlined mr-3 text-[20px]">{item.icon}</span>
                  <span>{item.label}</span>
                </span>
                {typeof item.badge === "number" && (
                  <span className="px-2 py-0.5 rounded-full bg-secondary-fixed-dim text-on-secondary-fixed font-label-sm text-label-sm">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="px-4 mt-auto pt-4">
          <div className="p-3.5 rounded-xl bg-surface-container-high/10 border border-outline-variant/20 flex flex-col gap-2">
            <div className="flex items-center gap-2 text-secondary-fixed-dim">
              <span className="material-symbols-outlined text-[18px]">support_agent</span>
              <span className="font-label-md text-label-md font-semibold">Hỗ trợ chủ xe</span>
            </div>
            <p className="font-body-sm text-[12px] text-primary-fixed-dim">Hotline ưu tiên 24/7:</p>
            <a
              href="tel:1900888999"
              className="font-label-md text-label-md text-secondary-fixed hover:underline"
            >
              1900 888 999
            </a>
          </div>
        </div>
      </aside>

      {/* MAIN CONTENT */}
      <div className="lg:pl-64 flex flex-col min-h-screen">
        <header className="sticky top-0 z-40 h-16 bg-surface/80 backdrop-blur-xl px-4 sm:px-8 flex items-center justify-between lg:justify-end gap-4 shadow-[0_1px_8px_rgba(0,0,0,0.04)]">
          <button
            type="button"
            aria-label="Mở danh mục chủ xe"
            onClick={() => setMobileNavOpen(true)}
            className="lg:hidden p-2 rounded-xl bg-surface-container shrink-0"
          >
            <span className="material-symbols-outlined">menu</span>
          </button>

          <div className="flex items-center gap-1 sm:gap-4">
            <button
              type="button"
              aria-label="Thêm xe mới"
              onClick={() => {
                setError("");
                setShowAddVehicleModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-on-primary font-label-md text-label-md hover:bg-primary-container transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">add</span>
              <span className="whitespace-nowrap">
                Thêm xe<span className="hidden sm:inline"> mới</span>
              </span>
            </button>
            <div className="hidden sm:flex items-center gap-3 pl-2">
              <div className="text-right">
                <div className="font-label-md text-label-md text-on-surface leading-tight">{partnerName}</div>
                <div className="font-label-sm text-[11px] text-secondary font-semibold">
                  Chủ xe đối tác · {ratingText(profile.data)}
                </div>
              </div>
              <div className="w-9 h-9 rounded-full bg-primary flex items-center justify-center shadow-sm">
                <span className="material-symbols-outlined text-secondary-fixed-dim text-[20px]">person</span>
              </div>
            </div>
            <PortalUserMenu variant="compact" />
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-8 pb-16 pt-6 max-w-[1440px] w-full mx-auto space-y-6">
          {notice && <p className="inline-success">{notice}</p>}
          <Feedback
            error={
              (!showAddVehicleModal && !editingVehicle && !showBlocksModal && !rejectingRentalId && error) ||
              profile.error ||
              rentals.error
            }
            loading={rentals.loading && !rentals.data}
          />

          {/* TAB 1: DASHBOARD & CALENDAR (Matches Stitch Partner CX-02/03/04 100%) */}
          {(tab === "dashboard" || tab === "schedule") && (
            <div className="flex flex-col w-full space-y-6">
              {tab === "dashboard" && (
                <>
                  <section className="grid grid-cols-3 gap-2">
                    {[
                      { label: "Chờ duyệt", n: pendingRentals.length, filter: "PENDING" },
                      {
                        label: "Chờ giao xe",
                        n: work.filter((r) =>
                          ["CONFIRMED", "DRIVER_ASSIGNED", "READY_FOR_HANDOVER"].includes(r.status)
                        ).length,
                        filter: "START"
                      },
                      {
                        label: "Đang thuê",
                        n: work.filter((r) => ["IN_RENTAL", "OVERDUE"].includes(r.status)).length,
                        filter: "ACTIVE"
                      }
                    ].map((item) => (
                      <button
                        key={item.filter}
                        className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3 rounded-2xl bg-primary-container text-white px-3 py-3 text-left text-xs sm:text-base"
                        onClick={() => {
                          setSelectedRentalId("");
                          setRentalFilter(item.filter);
                          setTab("rentals");
                        }}
                      >
                        <strong className="text-2xl text-amber-200">{item.n}</strong>
                        <span className="flex-1">{item.label}</span>
                        <span className="hidden sm:block">→</span>
                      </button>
                    ))}
                  </section>
                  {pendingExtensions.length > 0 && (
                    <section className="bg-white rounded-2xl p-5 space-y-3">
                      <h2 className="font-bold">Gia hạn chờ duyệt ({pendingExtensions.length})</h2>
                      {pendingExtensions.map(({ rental, extension }) => (
                        <button
                          key={extension.id}
                          className="w-full rounded-xl bg-amber-50 p-3 text-left"
                          onClick={() => openOrder(rental.id)}
                        >
                          <strong>{rental.bookingCode}</strong> · Đến {date(extension.newReturnAt)} ·{" "}
                          {money(extension.totalAmount)}
                        </button>
                      ))}
                    </section>
                  )}
                  {work.length > 0 && (
                    <section className="bg-white p-5 rounded-2xl shadow-sm">
                      <h2 className="font-bold mb-2">Giao nhận và xử lý đơn</h2>
                      {work.slice(0, 4).map((r) => (
                        <button
                          key={r.id}
                          className="w-full border-t border-slate-100 flex items-center justify-between gap-3 py-3 text-left"
                          onClick={() => openOrder(r.id)}
                        >
                          <span>
                            <strong>
                              {rentalVehicleTitle(r)} · {r.bookingCode}
                            </strong>
                            <br />
                            {["IN_RENTAL", "OVERDUE", "RETURN_INSPECTION", "DISPUTED"].includes(r.status)
                              ? "Trả xe " + date(r.returnAt)
                              : "Giao xe " + date(r.pickupAt)}
                          </span>
                          <span className="text-sm font-semibold">{labels[r.status]} →</span>
                        </button>
                      ))}
                    </section>
                  )}
                  {/* PENDING APPROVAL TABLE matching Stitch CX-03 */}
                  <section className="bg-surface-container-lowest rounded-xl shadow-sm p-6 md:p-8">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                      <div className="flex items-center gap-3">
                        <h2 className="font-headline-sm text-headline-sm text-on-surface">
                          Đơn thuê mới cần duyệt ({pendingRentals.length})
                        </h2>
                      </div>

                      <button
                        className="secondary-button compact"
                        onClick={() => {
                          setRentalFilter("PENDING");
                          setTab("rentals");
                        }}
                      >
                        Xem đơn chờ duyệt
                      </button>
                    </div>

                    <div className="md:hidden">
                      {pendingRentals.map((r) => (
                        <button
                          key={r.id}
                          className="w-full py-3 text-left border-t border-slate-100"
                          onClick={() => openOrder(r.id)}
                        >
                          <strong>
                            {rentalVehicleTitle(r)} · {r.bookingCode}
                          </strong>
                          <br />
                          {date(r.pickupAt)} · Xem và duyệt →
                        </button>
                      ))}
                      {!pendingRentals.length && <p>Không có đơn chờ duyệt.</p>}
                    </div>
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-surface-container-low text-on-surface-variant font-label-sm text-label-sm uppercase tracking-wider">
                            <th className="py-3.5 px-4 rounded-l-lg">Khách hàng</th>
                            <th className="py-3.5 px-4">Xe thuê</th>
                            <th className="py-3.5 px-4">Thời gian thuê</th>
                            <th className="py-3.5 px-4 text-right">Doanh thu dự kiến</th>
                            <th className="py-3.5 px-4 text-right rounded-r-lg">Thao tác</th>
                          </tr>
                        </thead>
                        <tbody className="font-body-md text-body-md text-on-surface">
                          {pendingRentals.map((r) => {
                            const custName = r.customer?.fullName ?? "Khách hàng";
                            const days = Math.max(
                              1,
                              Math.ceil(
                                (new Date(r.returnAt).getTime() - new Date(r.pickupAt).getTime()) / 86_400_000
                              )
                            );
                            return (
                              <tr
                                key={r.id}
                                className="hover:bg-surface-container-low/50 transition-colors group"
                              >
                                <td className="py-4 px-4">
                                  <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 rounded-full bg-primary-fixed flex items-center justify-center font-label-md text-label-md text-on-primary-fixed shrink-0">
                                      {initialsFromName(custName)}
                                    </div>
                                    <div className="min-w-0">
                                      <div className="font-label-md text-label-md text-on-surface truncate">
                                        {custName}
                                      </div>
                                    </div>
                                  </div>
                                </td>
                                <td className="py-4 px-4">
                                  <div className="font-label-md text-label-md text-on-surface">
                                    {rentalVehicleTitle(r)}
                                  </div>
                                  <div className="font-body-sm text-body-sm text-on-surface-variant">
                                    {rentalVehiclePlate(r)} • {labels[r.rentalMode] ?? r.rentalMode}
                                  </div>
                                </td>
                                <td className="py-4 px-4">
                                  <div className="font-label-md text-label-md text-on-surface">
                                    {date(r.pickupAt)} → {date(r.returnAt)}
                                  </div>
                                  <div className="font-body-sm text-body-sm text-on-surface-variant">
                                    {days} ngày • {labels[r.rentalMode] ?? r.rentalMode}
                                  </div>
                                </td>
                                <td className="py-4 px-4 text-right">
                                  <div className="font-title-md text-title-md text-on-surface">
                                    {money(r.partnerNetAmount || r.estimatedRentalTotal)}
                                  </div>
                                  <div className="font-body-sm text-body-sm text-on-surface-variant">
                                    {r.vehicle ? `${money(r.vehicle.dailyRate)}/ngày` : "Gói hợp đồng"}
                                  </div>
                                </td>
                                <td className="py-4 px-4 text-right">
                                  <div className="inline-flex items-center justify-end gap-2">
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => {
                                        setError("");
                                        setRejectingRentalId(r.id);
                                      }}
                                      className="px-3.5 py-2 rounded-xl bg-surface-container-low text-on-surface-variant font-label-md text-label-md hover:bg-error-container hover:text-on-error-container transition-colors cursor-pointer"
                                    >
                                      Từ chối
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() =>
                                        void run(
                                          () =>
                                            mutate(`/owners/rentals/${r.id}/confirm`, {
                                              approve: true
                                            }),
                                          `Đã chấp nhận đơn #${r.bookingCode}!`
                                        )
                                      }
                                      className="px-4 py-2 rounded-xl bg-primary text-secondary-fixed-dim font-label-md text-label-md hover:bg-primary-container transition-colors shadow-sm cursor-pointer"
                                    >
                                      Chấp nhận
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                          {!pendingRentals.length && (
                            <tr>
                              <td colSpan={5} className="py-8 text-center text-on-surface-variant">
                                Không có đơn nào đang chờ duyệt. Chuyển sang mục Đơn thuê để xử lý giao / nhận
                                xe!
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </section>
                  <section>
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6">
                      {/* Card 1: Available Balance + Withdraw Button */}
                      <div className="bg-surface-container-lowest rounded-xl p-6 shadow-sm hover:shadow-md transition-all duration-300 flex flex-col justify-between relative overflow-hidden group">
                        <div className="absolute -right-6 -top-6 w-28 h-28 rounded-full bg-secondary-container/25 blur-2xl group-hover:bg-secondary-container/40 transition-colors pointer-events-none" />
                        <div className="relative z-10">
                          <div className="flex items-center justify-between mb-4">
                            <span className="font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant">
                              Số dư khả dụng
                            </span>
                            <span className="w-9 h-9 rounded-full bg-secondary-container/40 flex items-center justify-center text-on-secondary-container">
                              <span className="material-symbols-outlined text-[20px]">
                                account_balance_wallet
                              </span>
                            </span>
                          </div>
                          <div className="font-headline-md text-headline-md text-on-surface tracking-tight mb-1">
                            {wallet.data ? money(wallet.data.availableBalance) : "0đ"}
                          </div>
                          <p className="font-body-sm text-body-sm text-on-surface-variant">
                            Sẵn sàng thanh toán về ngân hàng
                          </p>
                        </div>
                        <div className="mt-6 pt-4 relative z-10">
                          <button
                            type="button"
                            onClick={() => setTab("wallet")}
                            className="w-full py-2.5 px-4 rounded-xl bg-primary text-secondary-fixed-dim font-label-md text-label-md hover:bg-primary-container transition-all duration-200 flex items-center justify-center gap-2 shadow-sm hover:shadow-md cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[18px]">payments</span>
                            <span>Yêu cầu rút tiền</span>
                          </button>
                        </div>
                      </div>

                      {/* Card 2: Held Deposit */}
                      <div className="bg-surface-container-lowest rounded-xl p-6 shadow-sm hover:shadow-md transition-all duration-300 flex flex-col justify-between">
                        <div>
                          <div className="flex items-center justify-between mb-4">
                            <span className="font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant">
                              Tiền cọc đang giữ
                            </span>
                            <span className="w-9 h-9 rounded-full bg-tertiary-fixed/60 flex items-center justify-center text-on-tertiary-fixed-variant">
                              <span className="material-symbols-outlined text-[20px]">shield</span>
                            </span>
                          </div>
                          <div className="font-headline-md text-headline-md text-on-surface tracking-tight mb-2">
                            {wallet.data ? money(wallet.data.heldBalance) : "0đ"}
                          </div>
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-tertiary-fixed text-on-tertiary-fixed-variant font-label-sm text-label-sm">
                            <span className="w-1.5 h-1.5 rounded-full bg-on-tertiary-container animate-pulse" />
                            <span>Đang bảo vệ {activeProtectedCount} đơn</span>
                          </div>
                        </div>
                        <div className="mt-6 pt-4 flex items-center justify-between text-on-surface-variant font-body-sm text-body-sm">
                          <span>Giải tỏa khi trả xe</span>
                          <span className="font-label-md text-label-md text-on-surface">Ký quỹ 100%</span>
                        </div>
                      </div>

                      {/* Card 3: Pending Reconciliation */}
                      <div className="bg-surface-container-lowest rounded-xl p-6 shadow-sm hover:shadow-md transition-all duration-300 flex flex-col justify-between">
                        <div>
                          <div className="flex items-center justify-between mb-4">
                            <span className="font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant">
                              Chờ đối soát
                            </span>
                            <span className="w-9 h-9 rounded-full bg-surface-container-high flex items-center justify-center text-on-primary-fixed-variant">
                              <span className="material-symbols-outlined text-[20px]">schedule</span>
                            </span>
                          </div>
                          <div className="font-headline-md text-headline-md text-on-surface tracking-tight mb-2">
                            {wallet.data ? money(wallet.data.pendingSettlement) : "0đ"}
                          </div>
                          <p className="font-body-sm text-body-sm text-on-surface-variant">
                            Từ {activeProtectedCount} chuyến đi đang diễn ra
                          </p>
                        </div>
                        <div className="mt-6 pt-4">
                          <div className="flex items-center justify-between font-label-sm text-label-sm text-on-surface-variant mb-1.5">
                            <span>Tiến độ đối soát kỳ này</span>
                            <span className="text-on-surface">68%</span>
                          </div>
                          <div className="w-full h-1.5 bg-surface-container-high rounded-full overflow-hidden">
                            <div className="h-full bg-primary-container rounded-full w-[68%]" />
                          </div>
                        </div>
                      </div>

                      {/* Card 4: Platform Debt */}
                      <div className="bg-surface-container-lowest rounded-xl p-6 shadow-sm hover:shadow-md transition-all duration-300 flex flex-col justify-between">
                        <div>
                          <div className="flex items-center justify-between mb-4">
                            <span className="font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant">
                              Công nợ sàn
                            </span>
                            <span className="w-9 h-9 rounded-full bg-error-container/50 flex items-center justify-center text-error">
                              <span className="material-symbols-outlined text-[20px]">receipt_long</span>
                            </span>
                          </div>
                          <div className="font-headline-md text-headline-md text-on-surface tracking-tight mb-2">
                            {wallet.data ? money(wallet.data.platformReceivable) : "0đ"}
                          </div>
                          <p className="font-body-sm text-body-sm text-on-surface-variant">
                            Phí nền tảng &amp; bảo hiểm chuyến
                          </p>
                        </div>
                        <div className="mt-6 pt-4 flex items-center justify-between font-body-sm text-body-sm">
                          <span className="text-on-surface-variant">Tự động khấu trừ</span>
                          <span className="font-label-sm text-label-sm text-on-secondary-container bg-secondary-fixed/60 px-2.5 py-0.5 rounded-full">
                            Kỳ đối soát
                          </span>
                        </div>
                      </div>
                    </div>
                  </section>
                </>
              )}

              {tab === "schedule" && (
                <section className="bg-surface-container-lowest rounded-xl shadow-sm p-6 md:p-8">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                      <h2 className="font-headline-sm text-headline-sm text-on-surface">Lịch quản lý xe</h2>
                      {vehicles.data?.length ? (
                        <div className="relative inline-block">
                          <select
                            value={selectedVehicleForBlocks}
                            onChange={(e) => setSelectedVehicleForBlocks(e.target.value)}
                            className="appearance-none bg-surface-container-low text-on-surface font-label-md text-label-md rounded-xl pl-4 pr-10 py-2.5 focus:outline-none cursor-pointer"
                          >
                            {vehicles.data.map((v) => (
                              <option key={v.id} value={v.id}>
                                {v.brand} {v.model} ({v.plateNumber})
                              </option>
                            ))}
                          </select>
                          <span className="material-symbols-outlined text-[20px] text-on-surface-variant absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
                            expand_more
                          </span>
                        </div>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center justify-between sm:justify-end gap-4">
                      <div className="flex items-center gap-4 font-body-sm text-body-sm text-on-surface-variant">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-3 h-3 rounded-sm bg-tertiary-fixed" />
                          <span>Đơn đã xác nhận</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-3 h-3 rounded-sm bg-secondary-container" />
                          <span>Đơn chờ duyệt</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-3 h-3 rounded-sm bg-surface-dim" />
                          <span>Chủ xe khóa lịch</span>
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setError("");
                          setShowBlocksModal(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-primary text-on-primary font-label-md text-label-md hover:bg-primary-container transition-colors shadow-sm cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[18px]">add</span>
                        <span>Khóa lịch bận</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between mb-4">
                    <div className="font-title-lg text-title-lg text-on-surface">
                      Tháng {String(calAnchor.month + 1).padStart(2, "0")} / {calAnchor.year}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-label="Tháng trước"
                        onClick={() =>
                          setCalAnchor((c) =>
                            c.month === 0
                              ? { year: c.year - 1, month: 11 }
                              : { year: c.year, month: c.month - 1 }
                          )
                        }
                        className="p-2 rounded-lg bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface transition-colors cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[20px]">chevron_left</span>
                      </button>
                      <button
                        type="button"
                        aria-label="Tháng sau"
                        onClick={() =>
                          setCalAnchor((c) =>
                            c.month === 11
                              ? { year: c.year + 1, month: 0 }
                              : { year: c.year, month: c.month + 1 }
                          )
                        }
                        className="p-2 rounded-lg bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface transition-colors cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[20px]">chevron_right</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-7 gap-2 mb-2 text-center font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
                    <div className="py-2">Thứ 2</div>
                    <div className="py-2">Thứ 3</div>
                    <div className="py-2">Thứ 4</div>
                    <div className="py-2">Thứ 5</div>
                    <div className="py-2">Thứ 6</div>
                    <div className="py-2">Thứ 7</div>
                    <div className="py-2">Chủ nhật</div>
                  </div>

                  <div className="grid grid-cols-7 gap-2">
                    {calDays.map((cell) => {
                      if (!cell.inMonth) {
                        return (
                          <div
                            key={cell.key}
                            className="min-h-[72px] sm:min-h-[84px] p-2 rounded-xl bg-surface-container-low/40 text-outline font-label-md text-label-md"
                          >
                            {cell.day}
                          </div>
                        );
                      }
                      if (cell.kind === "CONFIRMED") {
                        return (
                          <div
                            key={cell.key}
                            className="min-h-[72px] sm:min-h-[84px] p-2 rounded-xl bg-tertiary-fixed/70 flex flex-col justify-between"
                          >
                            <span className="font-label-md text-label-md text-on-tertiary-fixed">
                              {cell.day}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-tertiary-fixed text-on-tertiary-fixed-variant font-label-sm text-[11px] truncate">
                              {cell.tag}
                            </span>
                          </div>
                        );
                      }
                      if (cell.kind === "PENDING") {
                        return (
                          <div
                            key={cell.key}
                            className="min-h-[72px] sm:min-h-[84px] p-2 rounded-xl bg-secondary-container/60 flex flex-col justify-between"
                          >
                            <span className="font-label-md text-label-md text-on-secondary-fixed">
                              {cell.day}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-secondary-container text-on-secondary-container font-label-sm text-[11px] truncate">
                              {cell.tag}
                            </span>
                          </div>
                        );
                      }
                      if (cell.kind === "BLOCKED") {
                        return (
                          <div
                            key={cell.key}
                            className="min-h-[72px] sm:min-h-[84px] p-2 rounded-xl bg-surface-dim/80 flex flex-col justify-between"
                          >
                            <span className="font-label-md text-label-md text-on-surface-variant">
                              {cell.day}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-surface-container-high text-on-surface-variant font-label-sm text-[11px] truncate">
                              {cell.tag}
                            </span>
                          </div>
                        );
                      }
                      if (cell.isToday) {
                        return (
                          <div
                            key={cell.key}
                            className="min-h-[72px] sm:min-h-[84px] p-2 rounded-xl bg-primary/5 flex flex-col justify-between"
                          >
                            <span className="w-6 h-6 rounded-full bg-primary text-on-primary flex items-center justify-center font-label-sm text-label-sm">
                              {cell.day}
                            </span>
                            <span className="font-label-sm text-[11px] text-primary">Hôm nay</span>
                          </div>
                        );
                      }
                      return (
                        <button
                          key={cell.key}
                          type="button"
                          onClick={() => {
                            setError("");
                            setShowBlocksModal(true);
                          }}
                          className="min-h-[72px] sm:min-h-[84px] p-2 rounded-xl bg-surface-container-low hover:bg-surface-container transition-colors flex flex-col justify-between text-left cursor-pointer"
                        >
                          <span className="font-label-md text-label-md text-on-surface">{cell.day}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Quick unlock strip for active maintenance blocks */}
                  {(blocks.data ?? []).length > 0 && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-5 mt-5 border-t border-surface-container">
                      {(blocks.data ?? []).map((b) => (
                        <div
                          key={b.id}
                          className="p-3.5 rounded-xl bg-surface-container-low flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <strong className="text-xs text-on-surface block truncate">
                              {date(b.startAt)} → {date(b.endAt)}
                            </strong>
                            <span className="text-[11px] text-on-surface-variant">{b.reason}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              void run(
                                () =>
                                  mutate(
                                    `/owners/me/vehicles/${selectedVehicleForBlocks}/blocks/${b.id}`,
                                    {},
                                    "DELETE"
                                  ),
                                "Đã mở khóa lịch!"
                              )
                            }
                            className="text-xs font-bold text-error hover:underline shrink-0 cursor-pointer"
                          >
                            Mở khóa
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}
            </div>
          )}

          {/* TAB 2: RENTALS MANAGEMENT + CHECK-IN / CHECK-OUT */}
          {tab === "rentals" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <section className="lg:col-span-5 bg-surface-container-lowest rounded-2xl p-5 shadow-sm space-y-4">
                <div className="flex flex-wrap gap-1.5">
                  {[
                    ["ALL", "Tất cả"],
                    ["PENDING", "Chờ duyệt"],
                    ["START", "Chờ giao xe"],
                    ["ACTIVE", "Đang thuê và quá hạn"],
                    ["DISPUTED", "Tranh chấp"],
                    ["COMPLETED", "Hoàn tất"]
                  ].map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setRentalFilter(id);
                        setSelectedRentalId("");
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                        rentalFilter === id
                          ? "bg-primary text-secondary-fixed"
                          : "bg-surface-container-low text-on-surface-variant"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="space-y-2.5">
                  {filteredRentals.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => {
                        setSelectedRentalId(r.id);
                        if (window.innerWidth < 1024)
                          requestAnimationFrame(() =>
                            document.getElementById("owner-detail")?.scrollIntoView()
                          );
                      }}
                      className={`w-full text-left p-4 rounded-xl transition-all cursor-pointer ${
                        selectedRental?.id === r.id
                          ? "bg-surface-container ring-1 ring-secondary"
                          : "bg-surface-container-low hover:bg-surface-container"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <strong className="mono text-xs text-secondary">#{r.bookingCode}</strong>
                        <StatusBadge tone={statusTone(r.status)}>{labels[r.status] ?? r.status}</StatusBadge>
                      </div>
                      <div className="font-bold text-sm text-on-surface mt-1">{rentalVehicleTitle(r)}</div>
                      <div className="text-xs text-on-surface-variant mt-0.5">
                        Khách: {r.customer?.fullName} • {date(r.pickupAt)}
                      </div>
                    </button>
                  ))}
                  {!filteredRentals.length && (
                    <p className="text-sm text-on-surface-variant py-6 text-center">
                      Không có đơn thuê nào ở trạng thái này.
                    </p>
                  )}
                </div>
              </section>

              <section
                id="owner-detail"
                className="scroll-mt-20 lg:col-span-7 bg-surface-container-lowest rounded-2xl p-6 shadow-sm space-y-5"
              >
                {selectedRental ? (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-surface-container">
                      <div>
                        <span className="eyebrow">Chi tiết đơn thuê đối tác</span>
                        <h2 className="font-headline-sm text-lg font-bold text-on-surface">
                          #{selectedRental.bookingCode} · {rentalVehicleTitle(selectedRental)}
                        </h2>
                      </div>
                      <StatusBadge tone={statusTone(selectedRental.status)}>
                        {labels[selectedRental.status] ?? selectedRental.status}
                      </StatusBadge>
                    </div>

                    {pendingExtensions
                      .filter(({ rental }) => rental.id === selectedRental.id)
                      .map(({ extension }) => (
                        <section key={extension.id} className="bg-amber-50 rounded-xl p-4 space-y-3">
                          <h3 className="font-bold">Yêu cầu gia hạn</h3>
                          <p>
                            Đổi giờ trả từ {date(extension.previousReturnAt)} đến{" "}
                            {date(extension.newReturnAt)}
                          </p>
                          <p>Phí gia hạn {money(extension.totalAmount)}</p>
                          <div className="flex flex-wrap gap-3">
                            {["IN_RENTAL", "OVERDUE"].includes(selectedRental.status) && (
                              <button
                                className="rounded-xl bg-primary text-white p-3"
                                disabled={busy}
                                onClick={() =>
                                  void run(
                                    () =>
                                      mutate(`/owners/extensions/${extension.id}/review`, { approve: true }),
                                    "Đã duyệt gia hạn."
                                  )
                                }
                              >
                                Duyệt gia hạn
                              </button>
                            )}
                            <button
                              className="rounded-xl border p-3"
                              disabled={busy}
                              onClick={() =>
                                void run(
                                  () =>
                                    mutate(`/owners/extensions/${extension.id}/review`, { approve: false }),
                                  "Đã từ chối gia hạn."
                                )
                              }
                            >
                              Từ chối gia hạn
                            </button>
                          </div>
                        </section>
                      ))}
                    {selectedRental.partnerNetAmount && (
                      <div className="p-4 rounded-xl bg-surface-container-low space-y-2 text-sm">
                        <div className="flex justify-between">
                          <span>Hoa hồng sàn</span>
                          <strong>{money(selectedRental.platformCommissionAmount)}</strong>
                        </div>
                        <div className="flex justify-between">
                          <span>Thuế khấu trừ hộ (GTGT + TNCN)</span>
                          <strong>{money(selectedRental.withholdingTaxAmount)}</strong>
                        </div>
                        <div className="flex justify-between pt-2 border-t border-surface-container font-bold text-secondary">
                          <span>Thực nhận Chủ xe</span>
                          <strong>{money(selectedRental.partnerNetAmount)}</strong>
                        </div>
                      </div>
                    )}

                    {selectedRental.status === "PENDING_CONFIRMATION" && (
                      <div className="flex flex-wrap gap-3">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void run(
                              () => mutate(`/owners/rentals/${selectedRental.id}/confirm`, { approve: true }),
                              "Đã xác nhận đơn thuê!"
                            )
                          }
                          className="primary-button"
                        >
                          Chấp nhận đơn thuê
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setError("");
                            setRejectingRentalId(selectedRental.id);
                          }}
                          className="secondary-button danger-text"
                        >
                          Từ chối đơn
                        </button>
                      </div>
                    )}

                    {!(
                      selectedRental.status === "READY_FOR_HANDOVER" &&
                      selectedRental.inspections?.some(
                        (i) => i.type === "CHECK_IN" && i.photos?.some((p) => p.objectKey)
                      )
                    ) &&
                      ["CONFIRMED", "DRIVER_ASSIGNED", "READY_FOR_HANDOVER"].includes(
                        selectedRental.status
                      ) && (
                        <form
                          key={selectedRental.id + "In"}
                          className="live-form surface-card bg-surface-container-low"
                          onSubmit={(e) => void handleCheckIn(e, selectedRental.id)}
                        >
                          <InspectionFields path={`/owners/rentals/${selectedRental.id}/photos/CHECK_IN`} />
                          <h3 className="font-title-md text-base font-bold text-on-surface">
                            Biên bản bàn giao xe
                          </h3>
                          <div className="coordinate-fields">
                            <label>
                              Số công tơ mét khi giao (km)
                              <input name="odometerKm" type="number" required min={0} />
                            </label>
                            <label>
                              Mức nhiên liệu/pin (%)
                              <input
                                name="fuelLevelPct"
                                type="number"

                                required
                                min={0}
                                max={100}
                              />
                            </label>
                          </div>
                          <div className="coordinate-fields">
                            <label>
                              Tình trạng xe
                              <input name="conditionNotes" placeholder="Nguyên vẹn, sạch sẽ..." />
                            </label>
                            <label>
                              Mã bàn giao 4 số từ khách (nếu có)
                              <input
                                name="pin"
                                inputMode="numeric"
                                pattern="[0-9]{4}"
                                maxLength={4}
                                placeholder="Mã bàn giao (nếu có)"
                              />
                            </label>
                          </div>
                          <button type="submit" disabled={busy} className="primary-button">
                            Xác nhận bàn giao
                          </button>
                        </form>
                      )}

                    {["IN_RENTAL", "OVERDUE"].includes(selectedRental.status) && (
                      <form
                        key={selectedRental.id + "Out" + (selectedRental.legs?.length ?? 0)}
                        className="live-form surface-card bg-surface-container-low"
                        onSubmit={(e) => void handleCheckOut(e, selectedRental.id)}
                      >
                        <InspectionFields path={`/owners/rentals/${selectedRental.id}/photos/CHECK_OUT`} />
                        <h3 className="font-title-md text-base font-bold text-on-surface">
                          Biên bản trả xe và chi phí phát sinh
                        </h3>
                        <div className="coordinate-fields">
                          <label>
                            Số công tơ mét khi trả (km)
                            <input name="odometerKm" type="number" required min={0} />
                          </label>
                          <label>
                            Mức nhiên liệu/pin (%)
                            <input
                              name="fuelLevelPct"
                              type="number"

                              required
                              min={0}
                              max={100}
                            />
                          </label>
                        </div>
                        <label>
                          Ghi chú khi nhận lại xe
                          <input name="conditionNotes" placeholder="Ghi chú khi nhận lại xe..." />
                        </label>
                        <div className="space-y-2">
                          <span className="text-xs font-bold uppercase text-on-surface-variant">
                            Khoản phát sinh (nếu có)
                          </span>
                          {extraDrafts.map((row, idx) => (
                            <div key={idx} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                              <select
                                value={row.category}
                                onChange={(e) =>
                                  setExtraDrafts((prev) =>
                                    prev.map((it, i) =>
                                      i === idx ? { ...it, category: e.target.value } : it
                                    )
                                  )
                                }
                              >
                                <option value="CLEANING_FEE">Phí vệ sinh</option>
                                <option value="DAMAGE_FEE">Phí hư hỏng</option>
                                <option value="TOLL_AND_FINE">VETC / Phạt nguội</option>
                              </select>
                              <input
                                type="number"
                                min={0}
                                placeholder="Số tiền (đ)"
                                value={row.amount}
                                onChange={(e) =>
                                  setExtraDrafts((prev) =>
                                    prev.map((it, i) => (i === idx ? { ...it, amount: e.target.value } : it))
                                  )
                                }
                              />
                              <input
                                placeholder="Mô tả chi tiết..."
                                value={row.description}
                                onChange={(e) =>
                                  setExtraDrafts((prev) =>
                                    prev.map((it, i) =>
                                      i === idx ? { ...it, description: e.target.value } : it
                                    )
                                  )
                                }
                              />
                            </div>
                          ))}
                          <button
                            type="button"
                            onClick={() =>
                              setExtraDrafts((p) => [
                                ...p,
                                { category: "CLEANING_FEE", amount: "", description: "" }
                              ])
                            }
                            className="text-button"
                          >
                            + Thêm dòng phát sinh
                          </button>
                        </div>
                        <button type="submit" disabled={busy} className="primary-button">
                          Hoàn tất trả xe
                        </button>
                      </form>
                    )}

                    <>
                      <RentalDetails rental={selectedRental} />
                      {hasDispute(selectedRental) && (
                        <DisputePanel key={selectedRental.id} rental={selectedRental} />
                      )}
                    </>
                  </>
                ) : (
                  <p className="empty-copy">Chọn một đơn thuê bên trái để xử lý.</p>
                )}
              </section>
            </div>
          )}

          {/* TAB 3: VEHICLES CRUD & SCHEDULE */}
          {tab === "vehicles" && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                <p className="col-span-full text-sm">Đánh giá chủ xe · {ratingText(profile.data)}</p>
                {(vehicles.data ?? []).map((v) => (
                  <article
                    key={v.id}
                    className="bg-surface-container-lowest rounded-2xl overflow-hidden shadow-sm flex flex-col"
                  >
                    <div className="relative h-44 bg-surface-container">
                      <img
                        src={resolveVehicleImage(v)}
                        alt={`${v.brand} ${v.model}`}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute top-3 right-3">
                        <StatusBadge tone={statusTone(v.registrationStatus)}>
                          {labels[v.registrationStatus] ?? v.registrationStatus}
                        </StatusBadge>
                      </div>
                    </div>
                    <div className="p-5 space-y-3 flex-1 flex flex-col justify-between">
                      <div>
                        <span className="text-xs text-secondary font-bold uppercase">
                          {v.vehicleType.name}
                        </span>
                        <h3 className="font-title-lg text-base font-bold text-on-surface">
                          {v.brand} {v.model} ({v.plateNumber})
                        </h3>
                        <p className="text-xs text-on-surface-variant mt-1">{v.pickupAddress}</p>
                      </div>
                      <div className="pt-3 border-t border-surface-container flex items-center justify-between">
                        <div>
                          <strong className="font-title-md text-base text-on-surface block">
                            {money(v.dailyRate)}/ngày
                          </strong>
                          <span className="text-xs text-on-surface-variant">{money(v.hourlyRate)}/giờ</span>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button type="button" onClick={() => setDossier(v)} className="secondary-button">
                            Hồ sơ xe
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setError("");
                              setEditingVehicle(v);
                            }}
                            className="px-3 py-1.5 rounded-xl bg-surface-container text-xs font-bold cursor-pointer"
                          >
                            Sửa giá
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedVehicleForBlocks(v.id);
                              setError("");
                              setShowBlocksModal(true);
                            }}
                            className="px-3 py-1.5 rounded-xl bg-primary text-secondary-fixed text-xs font-bold cursor-pointer"
                          >
                            Khóa lịch
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          )}

          {/* TAB 4: WALLET */}
          {tab === "wallet" && wallet.data && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-5 bg-surface-container-lowest rounded-2xl p-6 shadow-sm space-y-4">
                <h2 className="font-title-lg text-lg font-bold text-on-surface">Rút tiền doanh thu Chủ xe</h2>
                <form className="live-form" onSubmit={withdraw}>
                  <label>
                    Số tiền (đ)
                    <input name="amount" type="number" min={50000} step={10000} required />
                  </label>
                  <div className="coordinate-fields">
                    <label>
                      Ngân hàng
                      <input name="bankCode" required placeholder="VCB / TCB / MB" />
                    </label>
                    <label>
                      Số tài khoản
                      <input name="accountNumber" required placeholder="0123456789" />
                    </label>
                  </div>
                  <label>
                    Chủ tài khoản
                    <input name="accountName" required placeholder="NGUYEN VAN A" />
                  </label>
                  <button type="submit" disabled={busy} className="primary-button">
                    Gửi yêu cầu rút tiền
                  </button>
                </form>
              </div>

              <div className="lg:col-span-7 bg-surface-container-lowest rounded-2xl p-6 shadow-sm space-y-4">
                <h2 className="font-title-lg text-lg font-bold text-on-surface">Lịch sử dòng tiền ví</h2>
                <div className="space-y-2.5">
                  {wallet.data.transactions.slice(0, 15).map((tx) => (
                    <div
                      key={tx.id}
                      className="p-4 rounded-xl bg-surface-container-low flex items-center justify-between gap-4 text-sm"
                    >
                      <div>
                        <strong className="text-on-surface block">{labels[tx.type] ?? tx.type}</strong>
                        <span className="text-xs text-on-surface-variant">{tx.description}</span>
                      </div>
                      <strong className="font-mono text-on-surface">{money(tx.amount)}</strong>
                    </div>
                  ))}
                  {!wallet.data.transactions.length && <p className="empty-copy">Chưa có giao dịch ví.</p>}
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: TAX PROFILE */}
          {tab === "tax" && (
            <div className="bg-surface-container-lowest rounded-2xl p-6 md:p-8 shadow-sm space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-headline-sm text-headline-sm text-on-surface font-bold">
                    Hồ sơ thuế &amp; Chứng từ khấu trừ tại nguồn
                  </h2>
                  <p className="text-sm text-on-surface-variant">
                    Thông tin theo hồ sơ chủ xe và các đơn thuê đã ghi nhận.
                  </p>
                </div>
                <span className="px-3 py-1.5 rounded-full bg-tertiary-fixed text-on-tertiary-fixed-variant text-xs font-bold">
                  {profile.data?.taxProfileType === "BUSINESS" ? "Doanh nghiệp" : "Cá nhân kinh doanh"}
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="p-5 rounded-xl bg-surface-container-low">
                  <span className="text-xs text-on-surface-variant uppercase font-bold">Mã số thuế</span>
                  <div className="font-title-lg text-lg font-bold text-on-surface mt-1">
                    {profile.data?.taxCode || "Chưa cập nhật"}
                  </div>
                </div>
                <div className="p-5 rounded-xl bg-surface-container-low">
                  <span className="text-xs text-on-surface-variant uppercase font-bold">
                    Hoa hồng nền tảng
                  </span>
                  <div className="font-title-lg text-lg font-bold text-on-surface mt-1">
                    {profile.data?.commissionRate == null
                      ? "Theo cấu hình nền tảng"
                      : Number(profile.data.commissionRate).toLocaleString("vi-VN", {
                          style: "percent",
                          maximumFractionDigits: 2
                        })}
                  </div>
                </div>
                <div className="p-5 rounded-xl bg-surface-container-low">
                  <span className="text-xs text-on-surface-variant uppercase font-bold">
                    Tổng thuế đã khấu trừ
                  </span>
                  <div className="font-title-lg text-lg font-bold text-secondary mt-1">
                    {money((rentals.data ?? []).reduce((s, r) => s + Number(r.withholdingTaxAmount || 0), 0))}
                  </div>
                </div>
              </div>
            </div>
          )}
          {tab === "rentals" && <RentalHistory scope="owner" />}
          {tab === "wallet" && <WalletHistory scope="owner" />}
        </main>
      </div>

      {dossier && (
        <Modal title={"Hồ sơ xe " + dossier.plateNumber} close={() => setDossier(null)}>
          {dossier.vehicleRejectionReason && (
            <p className="error-line">Lý do từ chối xe — {dossier.vehicleRejectionReason}</p>
          )}
          <VehicleDossier
            key={dossier.id}
            owner
            vehicle={vehicles.data?.find((v) => v.id === dossier.id) ?? dossier}
            reload={vehicles.reload}
          />
        </Modal>
      )}
      {/* Add Vehicle Modal */}
      {showAddVehicleModal && (
        <Modal title="Đăng ký xe cho thuê mới" close={() => setShowAddVehicleModal(false)}>
          <form className="live-form" onSubmit={addVehicle}>
            <label>
              Loại xe
              <select name="vehicleTypeId" required>
                {vehicleTypes.data?.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="coordinate-fields">
              <label>
                Biển số
                <input name="plateNumber" minLength={5} required placeholder="51H-888.99" />
              </label>
              <label>
                Năm sản xuất
                <input name="year" type="number" min={2000} max={2030} required />
              </label>
            </div>
            <div className="coordinate-fields">
              <label>
                Hãng xe
                <input name="brand" minLength={2} required placeholder="Toyota" />
              </label>
              <label>
                Dòng xe
                <input name="model" required placeholder="Corolla Cross" />
              </label>
            </div>
            <div className="coordinate-fields">
              <label>
                Giá giờ (đ)
                <input name="hourlyRate" type="number" min={10000} required />
              </label>
              <label>
                Giá ngày (đ)
                <input name="dailyRate" type="number" min={50000} required />
              </label>
            </div>
            <div className="coordinate-fields">
              <label>
                Cọc thế chấp (đ)
                <input name="securityDepositAmount" type="number" min={0} required />
              </label>
              <label>
                Chế độ hỗ trợ
                <select name="supportedModes" defaultValue="BOTH">
                  <option value="BOTH">Cả tự lái & có tài xế</option>
                  <option value="SELF_DRIVE">Chỉ tự lái</option>
                  <option value="WITH_DRIVER">Chỉ có tài xế</option>
                </select>
              </label>
            </div>
            <label>
              Số chỗ
              <input type="number" name="seats" required min={1} max={45} />
            </label>
            <div className="coordinate-fields">
              <label>
                Hộp số
                <select name="transmission" required defaultValue={""}>
                  <option value="">Chọn hộp số</option>
                  <option value="AUTO">Tự động</option>
                  <option value="MANUAL">Số sàn</option>
                </select>
              </label>
              <label>
                Nhiên liệu
                <select name="fuelType" required defaultValue="">
                  <option value="">Chọn nhiên liệu</option>
                  <option value="GASOLINE">Xăng</option>
                  <option value="DIESEL">Dầu</option>
                  <option value="ELECTRIC">Điện</option>
                  <option value="HYBRID">Xăng và điện</option>
                </select>
              </label>
            </div>
            <VehiclePickupFields disabled={busy} />
            <label className="check-label">
              <input type="checkbox" name="supportsDelivery" defaultChecked />
              Giao xe tận nơi
            </label>
            <Feedback error={error} />
            <button type="submit" disabled={busy} className="primary-button">
              Đăng xe đối tác
            </button>
          </form>
        </Modal>
      )}

      {/* Vehicle Blocks Modal */}
      {showBlocksModal && selectedVehicleForBlocks && blockVehicle && (
        <Modal
          title={`Lịch bận · ${blockVehicle.brand} ${blockVehicle.model} (${blockVehicle.plateNumber})`}
          close={() => setShowBlocksModal(false)}
        >
          <div className="space-y-4">
            <div className="space-y-2">
              {blocks.data?.map((b) => (
                <div
                  key={b.id}
                  className="p-3 rounded-xl bg-surface-container-low flex justify-between text-xs"
                >
                  <span>
                    {date(b.startAt)} → {date(b.endAt)} ({b.reason})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      void run(
                        () =>
                          mutate(
                            `/owners/me/vehicles/${selectedVehicleForBlocks}/blocks/${b.id}`,
                            {},
                            "DELETE"
                          ),
                        "Đã mở khóa lịch xe."
                      )
                    }
                    className="text-error font-bold cursor-pointer"
                  >
                    Mở khóa
                  </button>
                </div>
              ))}
            </div>
            <form className="live-form" onSubmit={addBlock}>
              <Feedback error={error} />
              <div className="coordinate-fields">
                <label>
                  Từ ngày giờ
                  <input name="startAt" type="datetime-local" required />
                </label>
                <label>
                  Đến ngày giờ
                  <input name="endAt" type="datetime-local" required />
                </label>
              </div>
              <label>
                Lý do
                <select name="reason" defaultValue="OWNER_USE">
                  <option value="OWNER_USE">Chủ xe sử dụng</option>
                  <option value="MAINTENANCE">Bảo dưỡng định kỳ</option>
                  <option value="REPAIR">Sửa chữa</option>
                </select>
              </label>
              <input name="note" placeholder="Ghi chú thêm (nếu có)" />
              <button type="submit" disabled={busy} className="primary-button">
                Khóa khung giờ
              </button>
            </form>
          </div>
        </Modal>
      )}

      {editingVehicle && (
        <Modal
          title={`Chỉnh sửa ${editingVehicle.brand} ${editingVehicle.model}`}
          close={() => setEditingVehicle(null)}
        >
          <form className="live-form" onSubmit={updateVehicle}>
            <div className="coordinate-fields">
              <label>
                Giá giờ (đ)
                <input
                  name="hourlyRate"
                  type="number"
                  defaultValue={Number(editingVehicle.hourlyRate)}
                  required
                />
              </label>
              <label>
                Giá ngày (đ)
                <input
                  name="dailyRate"
                  type="number"
                  defaultValue={Number(editingVehicle.dailyRate)}
                  required
                />
              </label>
            </div>
            <div className="coordinate-fields">
              <label>
                Cọc thế chấp (đ)
                <input
                  name="securityDepositAmount"
                  type="number"
                  defaultValue={Number(editingVehicle.securityDepositAmount)}
                  required
                />
              </label>
              <label>
                Chế độ hỗ trợ
                <select name="supportedModes" defaultValue={editingVehicle.supportedModes}>
                  <option value="BOTH">Cả tự lái & có tài xế</option>
                  <option value="SELF_DRIVE">Chỉ tự lái</option>
                  <option value="WITH_DRIVER">Chỉ có tài xế</option>
                </select>
              </label>
            </div>
            <VehiclePickupFields vehicle={editingVehicle} disabled={busy} />
            <label className="check-label">
              <input
                name="supportsDelivery"
                type="checkbox"
                defaultChecked={editingVehicle.supportsDelivery}
              />
              Giao xe tận nơi
            </label>
            <Feedback error={error} />
            <button type="submit" disabled={busy} className="primary-button">
              Lưu thay đổi
            </button>
          </form>
        </Modal>
      )}

      {rejectingRentalId && (
        <ConfirmReasonModal
          error={error}
          title="Từ chối đơn thuê đối tác"
          description="Hệ thống sẽ hoàn toàn bộ tiền thuê và tiền cọc cho khách hàng."
          label="Lý do từ chối"
          confirmLabel="Xác nhận từ chối"
          danger
          busy={busy}
          close={() => setRejectingRentalId(null)}
          onConfirm={async (reason) => {
            const saved = await run(
              () => mutate(`/owners/rentals/${rejectingRentalId}/confirm`, { approve: false, reason }),
              "Đã từ chối đơn thuê & hoàn cọc khách."
            );
            if (saved) setRejectingRentalId(null);
          }}
        />
      )}
    </div>
  );
}
