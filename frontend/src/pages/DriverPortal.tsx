import { DisputePanel, hasDispute } from "../components/DisputePanel";
import { ratingText } from "../types";
import { InspectionFields, readPhotos, DamageClaim, readDamageClaim } from "../components/Evidence";
import { currentPosition } from "../services/currentPosition";
import { PortalDock } from "../components/PortalDock";
import { currentTrips } from "../services/tripPriority";
import { House, CalendarDays, ClipboardList, Wallet, BadgeCheck } from "lucide-react";

import { RentalHistory, WalletHistory } from "../components/HistoryPanels";
import { useMemo, useState, type FormEvent } from "react";
import { DriverAssets } from "../components/DriverAssets";
import { Feedback, RentalDetails } from "../components/LiveUI";
import { PortalUserMenu } from "../components/PortalUserMenu";
import { StatusBadge, statusTone } from "../components/StatusBadge";
import { mutate } from "../services/api";
import { useLive, useResource } from "../services/live";
import {
  date,
  labels,
  money,
  rentalVehiclePlate,
  rentalVehicleTitle,
  type Driver,
  type DriverWallet,
  type RentalBooking
} from "../types";

type DriverTab = "dashboard" | "assignments" | "handover" | "assets" | "wallet";

export function DriverPortal() {
  const { auth } = useLive();
  const [tab, setTab] = useState<DriverTab>("dashboard");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const profile = useResource<Driver>("/drivers/me");
  const assignments = useResource<RentalBooking[]>("/drivers/me/assignments");
  const rentals = useResource<RentalBooking[]>("/rentals?as=driver");
  const wallet = useResource<DriverWallet>("/drivers/me/wallet");

  const [selectedId, setSelectedId] = useState("");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [locationBusy, setLocationBusy] = useState(false);
  const [showGuideModal, setShowGuideModal] = useState(false);

  const allTrips = useMemo(() => {
    const merged = new Map<string, RentalBooking>();
    for (const r of assignments.data ?? []) merged.set(r.id, r);
    for (const r of rentals.data ?? []) merged.set(r.id, r);
    return Array.from(merged.values());
  }, [assignments.data, rentals.data]);

  const jobs = useMemo(() => currentTrips(allTrips), [allTrips]);
  const active = jobs.find((r) => r.id === selectedId) ?? jobs[0];
  const returning = active && ["IN_RENTAL", "OVERDUE"].includes(active.status);
  const handover =
    active &&
    !(
      active.status === "READY_FOR_HANDOVER" &&
      active.inspections?.some((i) => i.type === "CHECK_IN" && i.photos?.some((p) => p.objectKey))
    ) &&
    ["CONFIRMED", "DRIVER_ASSIGNED", "READY_FOR_HANDOVER"].includes(active.status);
  function selectTrip(id: string) {
    setSelectedId(id);
    setNotice("");
    setError("");
    setTab("assignments");
    window.scrollTo(0, 0);
  }

  const activeCoords = useMemo(() => {
    const loc = profile.data?.location;
    if (!loc) return null;
    return { lat: Number(loc.lat), lng: Number(loc.lng) };
  }, [profile.data]);

  async function run(action: () => Promise<unknown>, okMsg: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
      setNotice(okMsg);
      await Promise.all([profile.reload(), assignments.reload(), rentals.reload(), wallet.reload()]);
      return true;
    } catch (err) {
      setError((err as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function toggleOnline() {
    const online = profile.data?.onlineStatus === "ONLINE";
    await run(
      () => mutate(online ? "/drivers/me/offline" : "/drivers/me/online"),
      online ? "Đã chuyển sang Ngoại tuyến (Tạm nghỉ)." : "Đã bật Trực tuyến — Sẵn sàng nhận chuyến!"
    );
  }

  async function pushGpsLocation() {
    setLocationBusy(true);
    setError("");
    setNotice("");
    try {
      const coords = await currentPosition();
      await mutate("/drivers/me/location", coords);
      setNotice("Đã cập nhật vị trí tài xế.");
      await Promise.all([profile.reload(), rentals.reload()]);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLocationBusy(false);
    }
  }

  async function submitCheckIn(e: FormEvent<HTMLFormElement>, rentalId: string) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    await run(
      () =>
        mutate(`/drivers/rentals/${rentalId}/check-in`, {
          odometerKm: Number(f.get("odometerKm")),
          fuelLevelPct: Number(f.get("fuelLevelPct")),
          conditionNotes: String(f.get("conditionNotes") || ""),
          ...(f.get("pin") ? { pin: String(f.get("pin")) } : {}),
          photos: readPhotos(f)
        }),
      "Đã lập biên bản bàn giao xe!"
    );
  }

  async function submitCheckOut(e: FormEvent<HTMLFormElement>, rentalId: string) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    await run(
      () =>
        mutate(`/drivers/rentals/${rentalId}/check-out`, {
          legSequence: active?.legs?.at(-1)?.sequence,
          photos: readPhotos(f),
          odometerKm: Number(f.get("odometerKm")),
          fuelLevelPct: Number(f.get("fuelLevelPct")),
          conditionNotes: String(f.get("conditionNotes") || ""),
          extraCharges: readDamageClaim(f)
        }),
      "Đã hoàn tất nhận lại xe!"
    );
  }

  async function requestWithdrawal(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    await run(
      () =>
        mutate("/drivers/me/withdrawals", {
          amount: Number(f.get("amount")),
          bankCode: String(f.get("bankCode")),
          accountNumber: String(f.get("accountNumber")),
          accountName: String(f.get("accountName"))
        }),
      "Đã gửi yêu cầu rút tiền thu nhập tài xế!"
    ).then((saved) => {
      if (saved) form.reset();
    });
  }

  const isOnline = profile.data?.onlineStatus === "ONLINE";
  const driverName = auth?.user.fullName ?? "Chuyên viên Tài xế";

  const navItems: { id: DriverTab; label: string; icon: string }[] = [
    { id: "dashboard", label: "Tổng quan ca trực", icon: "dashboard" },
    { id: "assignments", label: `Lịch điều phối (${jobs.length})`, icon: "event_available" },
    { id: "handover", label: "Biên bản giao nhận xe", icon: "checklist_rtl" },
    { id: "assets", label: "Hồ sơ và bằng lái", icon: "badge" },
    { id: "wallet", label: "Thu nhập & Ví tài xế", icon: "monetization_on" }
  ];

  return (
    <div className="min-h-screen pb-20 lg:pb-0 bg-[#f8fafc] text-slate-900 overflow-x-hidden">
      <PortalDock
        tab={tab}
        items={[
          { label: "Ca trực", icon: House, active: tab === "dashboard", open: () => setTab("dashboard") },
          {
            label: "Lịch chạy",
            icon: CalendarDays,
            count: jobs.length,
            active: tab === "assignments",
            open: () => setTab("assignments")
          },
          {
            label: "Giao nhận",
            icon: ClipboardList,
            active: tab === "handover",
            open: () => setTab("handover")
          },
          { label: "Thu nhập", icon: Wallet, active: tab === "wallet", open: () => setTab("wallet") },
          { label: "Hồ sơ", icon: BadgeCheck, active: tab === "assets", open: () => setTab("assets") }
        ]}
      />
      {mobileNavOpen && (
        <button
          aria-label="Đóng danh mục tài xế"
          className="fixed inset-0 bg-black/40 z-50 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
        />
      )}
      <aside
        className={`fixed left-0 top-0 h-screen overflow-y-auto w-64 bg-[#0b1329] text-white z-50 flex flex-col justify-between shadow-2xl border-r border-slate-800 transition-transform lg:translate-x-0 ${
          mobileNavOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex flex-col">
          <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800/80 bg-[#070c1b]">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-[#b8871b] via-[#e6b042] to-[#ffd778] flex items-center justify-center shadow-lg">
                <span className="material-symbols-outlined text-slate-950 font-bold text-[20px]">
                  directions_car
                </span>
              </div>
              <div className="flex flex-col">
                <span className="font-extrabold text-[17px] tracking-tight leading-none text-white">
                  GoRent
                </span>
                <span className="text-[10px] text-amber-300/85 font-bold uppercase tracking-widest mt-1">
                  Fleet & Concierge
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              className="lg:hidden text-slate-400 hover:text-white"
            >
              <span className="material-symbols-outlined">close</span>
            </button>
          </div>

          <div className="px-5 pt-5 pb-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Nghiệp vụ tài xế & Giao nhận
            </span>
          </div>

          <nav className="flex flex-col gap-1 px-3" aria-label="Điều hướng tài xế">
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
                  className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl transition-all text-sm text-left cursor-pointer ${
                    activeNav
                      ? "bg-gradient-to-r from-amber-400 via-amber-300 to-amber-400 text-slate-950 font-bold shadow-md"
                      : "text-slate-300 hover:text-white hover:bg-slate-800/60 font-medium"
                  }`}
                >
                  <span
                    className={`material-symbols-outlined text-[20px] ${
                      activeNav ? "text-slate-950 font-bold" : "text-slate-400"
                    }`}
                  >
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Hotline Card */}
        <div className="p-3 m-3 rounded-2xl bg-gradient-to-b from-[#131f3e] to-[#0c162f] border border-amber-500/20 shadow-lg">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-400/10 border border-amber-400/30 flex items-center justify-center text-amber-300">
              <span className="material-symbols-outlined text-[20px]">support_agent</span>
            </div>
            <div className="flex flex-col">
              <span className="text-xs font-semibold text-white">Điều phối Hotline</span>
              <span className="text-[13px] font-bold text-amber-300">1900 8866 (24/7)</span>
            </div>
          </div>
          <div className="mt-2.5 pt-2 border-t border-slate-700/60 flex items-center justify-between text-[11px] text-slate-400">
            <span>Trạng thái</span>
            <span className={`font-semibold ${isOnline ? "text-emerald-400" : "text-slate-400"}`}>
              ● {isOnline ? "Online" : "Offline"}
            </span>
          </div>
        </div>
      </aside>

      {/* MAIN CONTENT WRAPPER */}
      <div className="lg:pl-64 flex flex-col min-h-screen">
        {/* TOPBAR */}
        <header className="sticky top-0 z-40 h-16 bg-white/95 backdrop-blur-md border-b border-slate-200/80 px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2 shadow-sm">
          <div className="flex items-center gap-2 sm:gap-4 min-w-0">
            <button
              type="button"
              aria-label="Mở danh mục tài xế"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 rounded-xl bg-slate-100 text-slate-700 shrink-0"
            >
              <span className="material-symbols-outlined">menu</span>
            </button>
            <div className="hidden sm:flex items-center gap-2 text-sm text-slate-500 font-medium min-w-0">
              <span className="material-symbols-outlined text-[18px] text-slate-400">home</span>
              <span>/</span>
              <span className="text-slate-900 font-semibold font-heading truncate">Cổng tài xế</span>
              <span className="hidden md:inline">/</span>
              <span className="text-slate-600 hidden md:inline truncate">
                {navItems.find((n) => n.id === tab)?.label}
              </span>
            </div>
            <div
              className={`hidden md:flex items-center gap-2 px-3 py-1 rounded-full border text-xs font-medium shrink-0 ${
                isOnline
                  ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                  : "bg-slate-100 border-slate-200 text-slate-600"
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${isOnline ? "bg-emerald-500 animate-pulse" : "bg-slate-400"}`}
              />
              <span>{isOnline ? "Sẵn sàng nhận chuyến" : "Đang tạm nghỉ"}</span>
            </div>
          </div>

          <PortalUserMenu variant="compact" />
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1600px] w-full mx-auto space-y-6">
          {notice && <p className="inline-success">{notice}</p>}
          <Feedback
            error={error || profile.error || assignments.error || rentals.error}
            loading={profile.loading && !profile.data}
          />

          {/* DRIVER PROFILE RIBBON + 4 KPI CARDS */}
          {tab === "dashboard" && (
            <section className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm space-y-6">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex items-center gap-5">
                  <div className="relative shrink-0">
                    {auth?.user.avatarUrl ? (
                      <img
                        src={auth.user.avatarUrl}
                        alt={driverName}
                        className="w-16 h-16 rounded-2xl object-cover"
                      />
                    ) : (
                      <span
                        className="w-16 h-16 rounded-2xl bg-slate-100 flex items-center justify-center font-bold"
                        aria-hidden
                      >
                        {driverName.trim().split(/\s+/).at(-1)?.[0]}
                      </span>
                    )}
                  </div>
                  <div>
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h1 className="font-heading text-xl font-bold text-slate-900">{driverName}</h1>

                      {profile.data && (
                        <StatusBadge tone={statusTone(profile.data.verificationStatus)}>
                          {labels[profile.data.verificationStatus] ?? profile.data.verificationStatus}
                        </StatusBadge>
                      )}
                    </div>
                    <div className="flex items-center gap-3 text-xs text-slate-500 mt-2 flex-wrap">
                      <span className="flex items-center gap-1 font-bold text-[#b48625]">
                        <span className="material-symbols-outlined ms-fill text-[17px]">star</span>
                        <span>{ratingText(profile.data)}</span>
                      </span>
                      <span>•</span>
                      <span>
                        {profile.data?.licenseClass
                          ? "Bằng " + profile.data.licenseClass
                          : "Chưa có hạng bằng"}
                      </span>
                      <span>•</span>
                      <span>{profile.data?.licenseNumber ?? "—"}</span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="bg-slate-50 border border-slate-200/90 px-4 py-2 rounded-xl flex items-center gap-3">
                    <span className="text-xs font-semibold text-slate-800">
                      {isOnline ? "Đang trực tuyến • Sẵn sàng" : "Ngoại tuyến • Tạm nghỉ"}
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={isOnline}
                      disabled={busy}
                      onClick={() => void toggleOnline()}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full p-0.5 transition-colors ${
                        isOnline ? "bg-slate-900" : "bg-slate-400"
                      }`}
                    >
                      <span
                        className={`inline-block h-5 w-5 rounded-full bg-white shadow-md transition ${
                          isOnline ? "translate-x-5" : "translate-x-0"
                        }`}
                      />
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={locationBusy}
                    onClick={() => void pushGpsLocation()}
                    className="flex items-center gap-1.5 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl font-heading text-xs font-semibold cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px]">my_location</span>
                    <span>{locationBusy ? "Đang gửi..." : "Cập nhật vị trí (GPS)"}</span>
                  </button>
                  <p className="text-xs text-slate-600">
                    {activeCoords && profile.data?.location
                      ? "Vị trí gần nhất lúc " +
                        date(profile.data.location.updatedAt) +
                        " · " +
                        activeCoords.lat.toFixed(5) +
                        ", " +
                        activeCoords.lng.toFixed(5)
                      : "Chưa có vị trí. Cập nhật GPS trước khi bật trực tuyến."}
                  </p>
                </div>
              </div>
            </section>
          )}

          {(tab === "dashboard" || tab === "wallet") && wallet.data && (
            <button
              className="w-full rounded-2xl bg-slate-900 text-white text-left p-4 flex flex-wrap gap-4 justify-between items-center"
              onClick={() => setTab("wallet")}
            >
              <span>
                <span className="block text-xs text-slate-300">Số dư khả dụng</span>
                <strong className="text-lg text-amber-200">{money(wallet.data.availableBalance)}</strong>
              </span>
              <span className="text-xs">
                Chờ đối soát
                <br />
                {money(wallet.data.pendingSettlement)}
              </span>
              <span className="text-xs">
                Phải trả nền tảng
                <br />
                {money(wallet.data.platformReceivable)}
              </span>
              {tab === "dashboard" && <span>Ví →</span>}
            </button>
          )}
          {/* TAB 1 & 2: DASHBOARD / ASSIGNMENTS (Matches Stitch Driver Desktop 2) */}
          {(tab === "dashboard" || tab === "assignments") && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* LEFT 7 COLS: DARK ACTIVE MISSION CARD */}
              <div className="lg:col-span-7 flex flex-col gap-6">
                {active ? (
                  <div className="relative bg-gradient-to-br from-[#0f172a] via-[#132034] to-[#1e293b] text-white rounded-2xl p-6 shadow-xl border border-slate-700/60 space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
                      <div className="flex items-center gap-2.5">
                        <span className="px-3 py-1 rounded-full bg-gradient-to-r from-[#cca550] to-[#e5b95f] text-slate-950 font-heading text-xs font-extrabold uppercase">
                          {active.rentalMode === "DRIVER_ONLY"
                            ? "Lái xe riêng cho khách"
                            : (labels[active.rentalMode] ?? active.rentalMode)}
                        </span>
                        <span className="font-mono text-sm font-bold text-[#fde599]">
                          #{active.bookingCode}
                        </span>
                      </div>
                      <StatusBadge tone={statusTone(active.status)}>
                        {labels[active.status] ?? active.status}
                      </StatusBadge>
                    </div>

                    {/* Customer Box */}
                    <div className="bg-slate-800/80 border border-slate-700/60 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <span className="text-[11px] font-bold uppercase tracking-wider text-[#e5b95f]">
                          Khách thuê · {active.customer?.phone}
                        </span>
                        <div className="font-heading text-base font-bold text-white mt-0.5">
                          {active.customer?.fullName ?? "Khách hàng GoRent"}
                        </div>
                        <div className="text-xs text-slate-300 mt-1 flex items-center gap-1">
                          <span className="material-symbols-outlined text-[15px]">location_on</span>
                          <span>
                            {active.pickupAddress} → {active.returnAddress}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {active.customer?.phone && (
                          <a
                            className="rounded-xl px-3 py-2 bg-white/10 font-semibold"
                            href={"tel:" + active.customer.phone}
                          >
                            Gọi khách
                          </a>
                        )}
                      </div>
                    </div>

                    {/* Vehicle Bar */}
                    <div className="bg-slate-900/60 border border-slate-800 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-amber-500/10 text-[#e5b95f] flex items-center justify-center">
                          <span className="material-symbols-outlined text-[18px]">directions_car</span>
                        </div>
                        <div>
                          <span className="font-bold text-white text-sm">{rentalVehicleTitle(active)}</span>
                          <span className="text-slate-400"> • Biển số: </span>
                          <span className="font-mono font-bold text-[#fde599]">
                            {rentalVehiclePlate(active)}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-mono text-[11px]">
                          Nhận: {date(active.pickupAt)}
                        </span>
                      </div>
                    </div>

                    {/* Pickup & Return Address Summary */}
                    <div className="rounded-xl border border-slate-700/80 bg-slate-900/70 p-4 space-y-3">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3">
                          <span className="text-[10px] text-slate-400 uppercase font-bold block">
                            Địa điểm giao / đón khách
                          </span>
                          <p className="text-sm font-semibold text-white mt-1">{active.pickupAddress}</p>
                        </div>
                        <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3">
                          <span className="text-[10px] text-slate-400 uppercase font-bold block">
                            Địa điểm trả xe
                          </span>
                          <p className="text-sm font-semibold text-white mt-1">{active.returnAddress}</p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
                        <span className="font-mono">
                          Vị trí ghi nhận gần nhất:{" "}
                          {activeCoords
                            ? `${activeCoords.lat.toFixed(4)}, ${activeCoords.lng.toFixed(4)}`
                            : "Chưa cập nhật vị trí (GPS)"}
                        </span>
                      </div>
                    </div>

                    {/* Mission Actions */}
                    <div className="flex flex-wrap gap-3">
                      {["CONFIRMED", "DRIVER_ASSIGNED"].includes(active.status) && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void run(
                              () => mutate(`/drivers/rentals/${active.id}/accept`),
                              "Đã chấp nhận chuyến điều phối!"
                            )
                          }
                          className="py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#cca550] to-[#e5b95f] text-slate-950 font-heading text-xs font-bold cursor-pointer"
                        >
                          Chấp nhận chuyến
                        </button>
                      )}
                      {["CONFIRMED", "DRIVER_ASSIGNED"].includes(active.status) && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void run(
                              () => mutate(`/drivers/rentals/${active.id}/heading`),
                              "Đã cập nhật trạng thái sẵn sàng bàn giao."
                            )
                          }
                          className="py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-white border border-slate-600 font-heading text-xs font-bold cursor-pointer"
                        >
                          Báo đang đến điểm hẹn
                        </button>
                      )}
                      {(handover || returning) && (
                        <button
                          type="button"
                          onClick={() => setTab("handover")}
                          className="py-2.5 px-4 rounded-xl bg-amber-300 text-slate-950 font-heading text-xs font-bold cursor-pointer"
                        >
                          Mở biên bản giao nhận xe →
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowGuideModal(true)}
                        className="py-2.5 px-4 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-200 border border-slate-600/70 font-heading text-xs font-semibold cursor-pointer"
                      >
                        Xem hướng dẫn bàn giao
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="bg-white rounded-2xl p-10 text-center border border-slate-200/80 shadow-sm">
                    <p className="text-slate-600 font-medium">
                      {isOnline
                        ? "Bạn đang sẵn sàng nhận chuyến. Chưa có chuyến mới."
                        : "Chưa có chuyến đang chạy. Bật trực tuyến khi bạn sẵn sàng nhận chuyến."}
                    </p>
                  </div>
                )}
              </div>
              <div className="lg:col-span-5">
                <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                    <h2 className="font-heading text-base font-bold text-slate-900">
                      Lịch chạy ({jobs.length})
                    </h2>
                  </div>

                  <div className="space-y-3">
                    {jobs.length === 0 && (
                      <button
                        className="secondary-button"
                        onClick={() => setTab(tab === "assignments" ? "dashboard" : "assignments")}
                      >
                        {tab === "assignments" ? "Trở về ca trực" : "Xem lịch sử chuyến"}
                      </button>
                    )}
                    {jobs.map((trip) => (
                      <button
                        key={trip.id}
                        type="button"
                        onClick={() => selectTrip(trip.id)}
                        className={`w-full text-left p-4 rounded-xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer ${
                          active?.id === trip.id
                            ? "border-[#cca550] bg-amber-50/40"
                            : "border-slate-200/80 bg-slate-50/50 hover:bg-white"
                        }`}
                      >
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono text-xs font-bold text-[#775a19]">
                              #{trip.bookingCode}
                            </span>
                            <span className="font-heading text-sm font-bold text-slate-900">
                              {rentalVehicleTitle(trip)}
                            </span>
                            <StatusBadge tone={statusTone(trip.status)}>
                              {labels[trip.status] ?? trip.status}
                            </StatusBadge>
                          </div>
                          <div className="text-xs text-slate-500 mt-1">
                            {date(trip.pickupAt)} · {trip.pickupAddress}
                          </div>
                        </div>
                        <span className="font-heading text-sm font-bold text-[#cca550]">
                          {money(trip.driverFee)}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: CHECK-IN / CHECK-OUT HANDOVER (Matches Stitch Desktop 2 100%) */}
          {tab === "handover" && (
            <div className="space-y-6">
              {!active ? (
                <div className="bg-white rounded-2xl p-10 text-center border border-slate-200">
                  <p className="text-slate-600">Chọn một chuyến điều phối để lập biên bản bàn giao.</p>
                </div>
              ) : (
                <>
                  {/* Top Order Header with 4-digit PIN boxes + Segmented Switch */}
                  <div className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-col xl:flex-row xl:items-center justify-between gap-4 shadow-sm">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="px-2.5 py-0.5 rounded bg-slate-900 text-amber-300 text-xs font-bold font-mono">
                          MÃ ĐƠN: #{active.bookingCode}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold">
                          {labels[active.status] ?? active.status}
                        </span>
                      </div>
                      <h2 className="text-xl font-extrabold text-slate-900 mt-1">
                        Biên bản giao nhận • {rentalVehicleTitle(active)} ({rentalVehiclePlate(active)})
                      </h2>
                      <p className="text-xs text-slate-500">
                        Khách hàng: <strong className="text-slate-800">{active.customer?.fullName}</strong> (
                        {active.customer?.phone})
                      </p>
                    </div>
                  </div>
                  <div className="grid lg:grid-cols-5 gap-5 items-start">
                    <section className="bg-white rounded-2xl p-5 border border-slate-200 lg:col-span-3 space-y-4">
                      <label className="block font-semibold">
                        Chuyến cần xử lý
                        <select
                          disabled={busy}
                          className="select-control w-full mt-2"
                          value={active.id}
                          onChange={(e) => {
                            setSelectedId(e.target.value);
                            setError("");
                            setNotice("");
                          }}
                        >
                          {jobs.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.bookingCode} · {rentalVehiclePlate(t)} · {labels[t.status]}
                            </option>
                          ))}
                        </select>
                      </label>
                      <p>
                        {returning
                          ? "Trả xe: " + date(active.returnAt) + " · " + active.returnAddress
                          : "Nhận xe: " + date(active.pickupAt) + " · " + active.pickupAddress}
                      </p>
                      {handover || returning ? (
                        <form
                          key={active.id + active.status + (active.legs?.length ?? 0)}
                          className="live-form"
                          onSubmit={(e) => void (returning ? submitCheckOut : submitCheckIn)(e, active.id)}
                        >
                          <h3 className="font-bold text-lg">{returning ? "Nhận lại xe" : "Bàn giao xe"}</h3>
                          <div className="coordinate-fields">
                            <label>
                              Số công tơ mét (km)
                              <input
                                name="odometerKm"
                                type="number"
                                min={0}
                                required
                                placeholder="Nhập chỉ số thực tế"
                              />
                            </label>
                            <label>
                              Nhiên liệu hoặc pin (%)
                              <input
                                name="fuelLevelPct"
                                type="number"
                                min={0}
                                max={100}
                                required
                                placeholder="0 – 100"
                              />
                            </label>
                          </div>
                          <label>
                            Tình trạng xe
                            <textarea
                              name="conditionNotes"
                              placeholder="Ghi nhận hiện trạng và các điểm cần lưu ý"
                            />
                          </label>
                          <InspectionFields
                            path={`/drivers/rentals/${active.id}/photos/${returning ? "CHECK_OUT" : "CHECK_IN"}`}
                          />
                          {returning && active.vehicleId && <DamageClaim />}
                          {!returning && (
                            <label>
                              Mã bàn giao của khách (nếu có)
                              <input
                                name="pin"
                                inputMode="numeric"
                                pattern="[0-9]{4}"
                                maxLength={4}
                                placeholder="Nhập 4 chữ số"
                              />
                            </label>
                          )}
                          <button type="submit" className="primary-button" disabled={busy}>
                            {busy ? "Đang lưu…" : returning ? "Xác nhận nhận lại xe" : "Gửi biên bản giao xe"}
                          </button>
                        </form>
                      ) : (
                        <p>
                          Đơn đang ở bước {labels[active.status]}. Chưa có thao tác giao nhận cần thực hiện.
                        </p>
                      )}
                    </section>
                    <aside className="lg:col-span-2 bg-white rounded-2xl p-5 min-w-0">
                      <>
                        <RentalDetails rental={active} />
                        {hasDispute(active) && <DisputePanel key={active.id} rental={active} />}
                      </>
                    </aside>
                  </div>
                </>
              )}
            </div>
          )}

          {/* Handover Guide Modal */}
          {showGuideModal && (
            <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
              <div className="bg-white max-w-lg w-full rounded-2xl p-6 shadow-2xl space-y-4 border border-slate-200">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2 text-slate-900">
                    <span className="material-symbols-outlined text-[#cca550] text-[24px]">verified</span>
                    <h3 className="font-heading text-base font-bold">Sổ tay nghiệp vụ giao xe VIP</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowGuideModal(false)}
                    className="w-8 h-8 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[20px]">close</span>
                  </button>
                </div>
                <div className="space-y-2 text-xs text-slate-600 leading-relaxed">
                  <p className="font-medium text-slate-800">
                    Vui lòng tuân thủ quy trình chuẩn hóa trước khi ký biên bản với khách hàng VIP:
                  </p>
                  <ul className="space-y-1.5 list-disc pl-5">
                    <li>Kiểm tra mức xăng/pin hiện tại và chụp ảnh đồng hồ taplo lưu trữ.</li>
                    <li>
                      Hướng dẫn nhanh khách VIP cách sử dụng phanh tay điện tử và kết nối Apple CarPlay /
                      Android Auto.
                    </li>
                    <li>Xác nhận tình trạng vali và hành lý trong khoang cốp xe.</li>
                    <li>Chào tạm biệt bằng nụ cười chuẩn mực và lời chúc thượng lộ bình an.</li>
                  </ul>
                </div>
                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    onClick={() => setShowGuideModal(false)}
                    className="px-5 py-2.5 rounded-xl bg-slate-900 text-white font-heading text-xs font-bold hover:bg-slate-800 cursor-pointer"
                  >
                    Tôi đã hiểu và nắm rõ
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: ASSETS */}
          {tab === "assets" && <DriverAssets />}

          {/* TAB 5: WALLET */}
          {tab === "wallet" && wallet.data && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-5 bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
                <h2 className="font-heading text-lg font-bold text-slate-900">Rút tiền thu nhập tài xế</h2>
                <form className="live-form" onSubmit={requestWithdrawal}>
                  <label>
                    Số tiền (đ)
                    <input
                      name="amount"
                      type="number"
                      min={50000}
                      step={10000}
                      required
                      placeholder="Tối thiểu 50.000đ"
                    />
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

              <div className="lg:col-span-7 bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
                <h2 className="font-heading text-lg font-bold text-slate-900">Lịch sử giao dịch ví</h2>
                <div className="space-y-2.5">
                  {wallet.data.transactions.slice(0, 15).map((tx) => (
                    <div
                      key={tx.id}
                      className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/70 flex items-center justify-between gap-3 text-sm"
                    >
                      <div>
                        <strong className="block text-slate-900">{labels[tx.type] ?? tx.type}</strong>
                        <span className="text-xs text-slate-500">{tx.description}</span>
                      </div>
                      <strong className="font-mono text-slate-900">{money(tx.amount)}</strong>
                    </div>
                  ))}
                  {!wallet.data.transactions.length && (
                    <p className="text-sm text-slate-500">Chưa phát sinh giao dịch ví.</p>
                  )}
                </div>
              </div>
            </div>
          )}
          {tab === "assignments" && <RentalHistory scope="driver" />}
          {tab === "wallet" && <WalletHistory scope="driver" />}
        </main>
      </div>
    </div>
  );
}
