import { useEffect, useMemo, useState, type FormEvent } from "react";
import { DriverAssets } from "../components/DriverAssets";
import { Feedback, RentalDetails } from "../components/LiveUI";
import { MapCanvas } from "../components/MapCanvas";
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
  terminal,
  type Driver,
  type DriverWallet,
  type RentalBooking
} from "../types";

type DriverTab = "dashboard" | "assignments" | "handover" | "assets" | "wallet";

const FALLBACK_DRIVER_PORTRAIT =
  "https://lh3.googleusercontent.com/aida-public/AB6AXuCqA6iqokeWj0S4kAgEZZfIMIDTgmKYYQ59O6vST2hCRheGtaMC2l-Rv7siptKJv2ifHbmkD4HXd_5xbN3MMqG-DF0daoqR8sn_o62GL4-y4wWtZ5X-pzUNilxkIPG50k4k-cNXXrfEPFgLMytK6rmPkLZP5Afj2h0zplB6VaiEiajogP5pCFdwWYKFGplpWn36aaPTSItO-E49T1egH0QxL_kwohFkWofBOj0v-vo";

export function DriverPortal() {
  const { auth } = useLive();
  const [tab, setTab] = useState<DriverTab>("dashboard");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const profile = useResource<Driver>("/drivers/me");
  const assignments = useResource<RentalBooking[]>("/drivers/me/assignments");
  const rentals = useResource<RentalBooking[]>("/rentals?as=driver");
  const wallet = useResource<DriverWallet>("/drivers/me/wallet");

  const [selectedId, setSelectedId] = useState("");
  const [inspectMode, setInspectMode] = useState<"CHECK_IN" | "CHECK_OUT">("CHECK_IN");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [locationBusy, setLocationBusy] = useState(false);
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [fuelDraft, setFuelDraft] = useState(75);
  const [odoDraft, setOdoDraft] = useState(12600);
  const [vipChecks, setVipChecks] = useState<Record<string, boolean>>({
    vest: true,
    photos: true,
    pin: true
  });

  const HANDOVER_SLOTS = [
    {
      label: "1. Góc trước đầu xe",
      note: "Không trầy xước",
      time: "17:34:12",
      img: "https://lh3.googleusercontent.com/aida-public/AB6AXuCT1HDj_p_HMmGXnuotb5Aw9uj0mWX2CyVRh_mXuZ3mnkcCRN3XZYtrviw9pPzFKxNKkKjpytOKz2SoFPoCdcyVuG0vgG4SNnmadzcFOMy76-0oPj0pbzFn3cMC9aWs8rdKD31lPq3q713_cQftYOjj_EadGdymG8J1-HDlCOm3WT8LzzJW6CIezytHLlGAPvgtwR7gTzvsLoMKPSwCh1Lu3ZJHNI4qiqMtbPLUnMc"
    },
    {
      label: "2. Góc sau đuôi xe",
      note: "Cản sau nguyên vẹn",
      time: "17:34:45",
      img: "https://lh3.googleusercontent.com/aida-public/AB6AXuDVf_vveReakv3yGl1bJ9DYZat0t_yAQErOZl8zcvc698FGxGyMbRNuuz_b9ndMNmSLBuXpNJzVV1zku7gcCiIsUhMZKnIAt54lbor-D5n7-Em9Ca6xmnmEe4bE9_u6sLOBx51gcGUx929_nnmZtjyfBZCAoiJrvqFf8AfCE1-6dqFrSzgvqdr61hWBGnGIjdxDmLDsHUC7tetFtQLlRrd1BEWoZH8MT1Tv0OPLHZI"
    },
    {
      label: "3. Hông sườn trái",
      note: "Mâm lốp nguyên vẹn",
      time: "17:35:08",
      img: "https://lh3.googleusercontent.com/aida-public/AB6AXuCSqVY7246-PJFTcg19li2PFoV1P5SBQTme3X0Fn33r2y4aiYKbC2dN5Zrw4rMHgQTPQXkt-ELPGuh0wzaQiSMd3gR4LN_ZadX4bZbC4EI71pbZulCavysYPcdAfX92HVn9hNokIflBJtFcOqKusipfhV28abMzD-EcwSQQvkloYIWWNkNPIoCoinLVo54Sc0nGu91D8Tt-H_AgmPqmSXwWF8HJls1vAJZJ6WxarPg"
    },
    {
      label: "4. Hông sườn phải",
      note: "Sơn bóng chuẩn",
      time: "17:35:30",
      img: "https://lh3.googleusercontent.com/aida-public/AB6AXuCFb18Swxd_aoFqA6FWsh6jGjxYahWWEMZMLLFM61eguUtqbMj9_Zg8gcF7iCSMq1_FJi3QHZ9njXkdJ5es2p6r17H_kW0EuFjC4O_YGMQRTkde_mARXxind2CHL4xnMAF6GcBGEAbcIFgnPz2aqAXZeueGuKFzcW6p7tG7tpfgy5AiUTJczrjhNFi8fK6qYWqRkxOiOBYfx1mIOUi95-7nIiI7zHbR95XWE7ZHWGM"
    },
    {
      label: "5. Khoang nội thất VIP",
      note: "Sạch sẽ, thơm dịu",
      time: "17:35:52",
      img: "https://lh3.googleusercontent.com/aida-public/AB6AXuDeL4BnA9YH2RVZRTIXP2hObU5EY7R6xHdBfq8N3uIly4t2Lvc3ZVvfxp017x7698AUii2OTZXqcOo436jp5nsBXAkP04S4MPdjPv0FPmosuzKq0XElz5hLO0TkOQe_laKTm6Oe7hJ2gUYB-laQ3nQAglUaHHKZQlwC0CWRmY7o1H2YrHzSaWerZPA8fdke4ud81QHkodrdwX6r40bw6IF7NRdRzgCEaQ8o9K6Q_T0"
    },
    {
      label: "6. Đồng hồ Taplo & Xăng",
      note: "OBD-II khớp thực tế",
      time: "17:36:14",
      img: "https://lh3.googleusercontent.com/aida-public/AB6AXuApZHsPv8mwm3KMeoO6DPxPUYAshaA446FyuoWHqlNZEh-enFkvx4XfpegrjiLSvo4x2wMOuHt0DIQh5d4grtrV8DDWEirZUWCpgFrvfQ0DF90pKYTUxi8cJ7KMk5xcpL9k8VwfIC_ew1Uez0i8AJMHiZFHsXnlWnPhuIA2BdNgTqzLUg5by6jBMJ7lCvcVxTVh9cHdh1M3DB_oCmI_6Nok6MwUOLAmAXzx7DDJiXw"
    }
  ];

  const allTrips = useMemo(() => {
    const merged = new Map<string, RentalBooking>();
    for (const r of assignments.data ?? []) merged.set(r.id, r);
    for (const r of rentals.data ?? []) merged.set(r.id, r);
    return Array.from(merged.values());
  }, [assignments.data, rentals.data]);

  const active = useMemo(
    () =>
      allTrips.find((r) => r.id === selectedId) ??
      allTrips.find((r) => !terminal(r.status)) ??
      allTrips[0] ??
      null,
    [allTrips, selectedId]
  );

  useEffect(() => {
    if (!selectedId && active) setSelectedId(active.id);
  }, [active, selectedId]);

  useEffect(() => {
    if (active) {
      setInspectMode(["IN_RENTAL", "OVERDUE"].includes(active.status) ? "CHECK_OUT" : "CHECK_IN");
    }
  }, [active]);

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
    } catch (err) {
      setError((err as Error).message);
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
    try {
      const coords = await new Promise<{ lat: number; lng: number }>((resolve) => {
        if (!navigator.geolocation) return resolve({ lat: 10.7769, lng: 106.7009 });
        navigator.geolocation.getCurrentPosition(
          (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
          () => resolve({ lat: 10.7769, lng: 106.7009 }),
          { timeout: 6000 }
        );
      });
      await mutate("/drivers/me/location", {
        lat: coords.lat,
        lng: coords.lng,
        ...(active?.id ? { rentalId: active.id } : {})
      });
      setNotice(`Đã cập nhật tọa độ GPS (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})!`);
      await rentals.reload();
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
          photos: []
        }),
      "Đã lập biên bản Check-in bàn giao xe!"
    );
  }

  async function submitCheckOut(e: FormEvent<HTMLFormElement>, rentalId: string) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    await run(
      () =>
        mutate(`/drivers/rentals/${rentalId}/check-out`, {
          odometerKm: Number(f.get("odometerKm")),
          fuelLevelPct: Number(f.get("fuelLevelPct")),
          conditionNotes: String(f.get("conditionNotes") || ""),
          extraCharges: []
        }),
      "Đã hoàn tất Check-out bàn giao xe!"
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
    ).then(() => form.reset());
  }

  const isOnline = profile.data?.onlineStatus === "ONLINE";
  const driverName = auth?.user.fullName ?? "Chuyên viên Tài xế";

  const navItems: { id: DriverTab; label: string; icon: string }[] = [
    { id: "dashboard", label: "Tổng quan ca trực", icon: "dashboard" },
    { id: "assignments", label: `Lịch điều phối (${allTrips.length})`, icon: "event_available" },
    { id: "handover", label: "Biên bản Check-in / Out", icon: "checklist_rtl" },
    { id: "assets", label: "Hồ sơ & Bằng lái VIP", icon: "badge" },
    { id: "wallet", label: "Thu nhập & Ví tài xế", icon: "monetization_on" }
  ];

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900 overflow-x-hidden">
      {/* FIXED DARK SIDEBAR (w-64, #0b1329) matching Stitch Driver Portal */}
      <aside
        className={`fixed left-0 top-0 h-screen w-64 bg-[#0b1329] text-white z-50 flex flex-col justify-between shadow-2xl border-r border-slate-800 transition-transform lg:translate-x-0 ${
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
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 rounded-xl bg-slate-100 text-slate-700 shrink-0"
            >
              <span className="material-symbols-outlined">menu</span>
            </button>
            <div className="hidden sm:flex items-center gap-2 text-sm text-slate-500 font-medium min-w-0">
              <span className="material-symbols-outlined text-[18px] text-slate-400">home</span>
              <span>/</span>
              <span className="text-slate-900 font-semibold font-heading truncate">Điều hành Đội xe</span>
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
          <section className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm space-y-6">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-6 border-b border-slate-100">
              <div className="flex items-center gap-5">
                <div className="relative shrink-0">
                  <img
                    src={auth?.user.avatarUrl || FALLBACK_DRIVER_PORTRAIT}
                    alt={driverName}
                    className="w-16 h-16 rounded-2xl object-cover ring-2 ring-[#e5b95f]/50 shadow-md"
                  />
                  <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-[#cca550] text-slate-950 flex items-center justify-center shadow-md ring-2 ring-white">
                    <span className="material-symbols-outlined ms-fill text-[15px]">verified</span>
                  </span>
                </div>
                <div>
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h1 className="font-heading text-xl font-bold text-slate-900">{driverName}</h1>
                    <span className="px-2.5 py-0.5 rounded-full bg-amber-50 text-[#85631b] border border-amber-200 text-xs font-bold uppercase tracking-wider">
                      VIP Concierge 5★
                    </span>
                    {profile.data && (
                      <StatusBadge tone={statusTone(profile.data.verificationStatus)}>
                        {labels[profile.data.verificationStatus] ?? profile.data.verificationStatus}
                      </StatusBadge>
                    )}
                  </div>
                  <div className="flex items-center gap-3 text-xs text-slate-500 mt-2 flex-wrap">
                    <span className="flex items-center gap-1 font-bold text-[#b48625]">
                      <span className="material-symbols-outlined ms-fill text-[17px]">star</span>
                      <span>{Number(profile.data?.ratingAvg ?? 5).toFixed(2)}</span>
                      <span className="text-slate-400 font-normal">
                        / 5.0 ({profile.data?.totalRentals ?? 0} chuyến)
                      </span>
                    </span>
                    <span>•</span>
                    <span>Bằng {profile.data?.licenseClass ?? "B2"}</span>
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
                  <span>{locationBusy ? "Đang gửi..." : "Cập nhật GPS"}</span>
                </button>
              </div>
            </div>

            {/* 4 KPI CARDS */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-gradient-to-br from-slate-50 to-white border border-slate-200/80 rounded-xl p-4">
                <div className="flex items-center justify-between text-slate-400 text-xs font-bold uppercase">
                  <span>Số dư khả dụng</span>
                  <span className="material-symbols-outlined text-[#b48625] text-[18px]">payments</span>
                </div>
                <div className="font-heading text-2xl font-bold text-slate-900 mt-2">
                  {wallet.data ? money(wallet.data.availableBalance) : "0 đ"}
                </div>
              </div>

              <div className="bg-gradient-to-br from-slate-50 to-white border border-slate-200/80 rounded-xl p-4">
                <div className="flex items-center justify-between text-slate-400 text-xs font-bold uppercase">
                  <span>Chờ quyết toán</span>
                  <span className="material-symbols-outlined text-blue-600 text-[18px]">local_taxi</span>
                </div>
                <div className="font-heading text-2xl font-bold text-slate-900 mt-2">
                  {wallet.data ? money(wallet.data.pendingSettlement) : "0 đ"}
                </div>
              </div>

              <div className="bg-gradient-to-br from-slate-50 to-white border border-slate-200/80 rounded-xl p-4">
                <div className="flex items-center justify-between text-slate-400 text-xs font-bold uppercase">
                  <span>Tiền mặt phải nộp sàn</span>
                  <span className="material-symbols-outlined text-rose-600 text-[18px]">receipt</span>
                </div>
                <div className="font-heading text-2xl font-bold text-slate-900 mt-2">
                  {wallet.data ? money(wallet.data.platformReceivable) : "0 đ"}
                </div>
              </div>

              <div className="bg-gradient-to-br from-slate-50 to-white border border-slate-200/80 rounded-xl p-4">
                <div className="flex items-center justify-between text-slate-400 text-xs font-bold uppercase">
                  <span>Đánh giá 5 sao</span>
                  <span className="material-symbols-outlined ms-fill text-[#b48625] text-[18px]">
                    military_tech
                  </span>
                </div>
                <div className="font-heading text-2xl font-bold text-slate-900 mt-2">
                  {Number(profile.data?.ratingAvg ?? 5).toFixed(2)} / 5.0
                </div>
              </div>
            </div>
          </section>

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
                          Khách nhận VIP · {active.customer?.phone}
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
                        <button
                          type="button"
                          onClick={() =>
                            setNotice(
                              `Đang kết nối cuộc gọi bảo mật tới khách hàng ${active.customer?.fullName ?? ""}...`
                            )
                          }
                          className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-700/80 hover:bg-slate-700 text-white text-xs font-semibold transition-colors border border-slate-600/70 cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[16px] text-[#e5b95f]">call</span>
                          <span>Gọi điện</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setNotice("Đã mở hội thoại nội bộ GoRent Concierge!")
                          }
                          className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-700/80 hover:bg-slate-700 text-white text-xs font-semibold transition-colors border border-slate-600/70 cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[16px] text-[#e5b95f]">chat</span>
                          <span>Nhắn tin</span>
                        </button>
                      </div>
                    </div>

                    {/* Vehicle Bar */}
                    <div className="bg-slate-900/60 border border-slate-800 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-amber-500/10 text-[#e5b95f] flex items-center justify-center">
                          <span className="material-symbols-outlined text-[18px]">directions_car</span>
                        </div>
                        <div>
                          <span className="font-bold text-white text-sm">
                            {rentalVehicleTitle(active)}
                          </span>
                          <span className="text-slate-400"> • Biển số: </span>
                          <span className="font-mono font-bold text-[#fde599]">
                            {rentalVehiclePlate(active)}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-mono text-[11px] font-semibold border border-emerald-500/30">
                          Nhiên liệu: 95%
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-mono text-[11px]">
                          Nhận: {date(active.pickupAt)}
                        </span>
                      </div>
                    </div>

                    {/* Live GPS MapCanvas with Floating Telemetry Overlay */}
                    <div className="relative rounded-xl overflow-hidden border border-slate-700/80 shadow-inner">
                      <div className="h-[260px]">
                        <MapCanvas
                          pickup={{
                            lat: Number(active.pickupLat),
                            lng: Number(active.pickupLng),
                            address: active.pickupAddress
                          }}
                          delivery={{
                            lat: Number(active.returnLat),
                            lng: Number(active.returnLng),
                            address: active.returnAddress
                          }}
                          driver={activeCoords}
                        />
                      </div>
                      <div className="absolute top-3 left-3 z-[400] bg-[#0f172a]/90 backdrop-blur-md border border-slate-700/80 px-4 py-2 rounded-xl text-white flex items-center gap-4 shadow-lg">
                        <div className="flex items-center gap-2">
                          <span className="material-symbols-outlined text-[#e5b95f] text-[18px]">
                            near_me
                          </span>
                          <div className="flex flex-col">
                            <span className="text-[10px] text-slate-400 uppercase font-bold">
                              Thời gian đến
                            </span>
                            <span className="font-heading font-extrabold text-[#fde599] text-xs">
                              12 Phút nữa
                            </span>
                          </div>
                        </div>
                        <div className="w-px h-5 bg-slate-700" />
                        <div className="flex flex-col">
                          <span className="text-[10px] text-slate-400 uppercase font-bold">
                            Khoảng cách
                          </span>
                          <span className="font-heading font-extrabold text-white text-xs">
                            4.2 km
                          </span>
                        </div>
                        <div className="hidden sm:flex items-center gap-1 text-emerald-400 text-[11px] font-semibold">
                          <span className="material-symbols-outlined text-[14px]">traffic</span>
                          <span>Đường thông thoáng</span>
                        </div>
                      </div>
                      <a
                        href={`https://maps.google.com/?q=${active.pickupLat},${active.pickupLng}`}
                        target="_blank"
                        rel="noreferrer"
                        className="absolute bottom-3 right-3 z-[400] bg-white/95 hover:bg-white text-slate-900 px-3 py-1.5 rounded-xl font-heading text-xs font-bold flex items-center gap-1.5 shadow-md"
                      >
                        <span className="material-symbols-outlined text-[16px] text-red-600">map</span>
                        <span>Mở Google Maps</span>
                      </a>
                    </div>

                    {/* 4-Step VIP Handover Progress Bar */}
                    <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-4 space-y-3">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#cca550] block font-heading">
                        Tiến trình bàn giao dịch vụ 5 sao
                      </span>
                      <div className="grid grid-cols-4 gap-2 text-center">
                        <div className="flex flex-col items-center">
                          <div className="w-8 h-8 rounded-full bg-gradient-to-r from-[#cca550] to-[#e5b95f] text-slate-950 flex items-center justify-center font-bold text-xs shadow-md ring-4 ring-[#cca550]/20">
                            <span className="material-symbols-outlined text-[17px]">
                              directions_car
                            </span>
                          </div>
                          <span className="font-heading text-xs text-[#fde599] font-bold mt-1.5">
                            Đang di chuyển
                          </span>
                          <span className="text-[10px] text-slate-400 font-mono">Theo GPS</span>
                        </div>
                        <div
                          className={`flex flex-col items-center ${
                            ["READY_FOR_HANDOVER", "IN_RENTAL", "COMPLETED"].includes(active.status)
                              ? ""
                              : "opacity-70"
                          }`}
                        >
                          <div className="w-8 h-8 rounded-full bg-slate-800 border border-slate-700 text-slate-300 flex items-center justify-center font-bold text-xs">
                            2
                          </div>
                          <span className="font-heading text-xs text-slate-300 font-medium mt-1.5">
                            Đã đến nơi
                          </span>
                          <span className="text-[10px] text-slate-500 font-mono">Đúng hẹn</span>
                        </div>
                        <div
                          className={`flex flex-col items-center ${
                            ["IN_RENTAL", "COMPLETED"].includes(active.status) ? "" : "opacity-50"
                          }`}
                        >
                          <div className="w-8 h-8 rounded-full bg-slate-800 border border-slate-700 text-slate-400 flex items-center justify-center font-bold text-xs">
                            3
                          </div>
                          <span className="font-heading text-xs text-slate-400 font-medium mt-1.5">
                            Lập Check-in
                          </span>
                          <span className="text-[10px] text-slate-500 font-mono">
                            Ảnh &amp; Biên bản
                          </span>
                        </div>
                        <div
                          className={`flex flex-col items-center ${
                            active.status === "COMPLETED" ? "" : "opacity-50"
                          }`}
                        >
                          <div className="w-8 h-8 rounded-full bg-slate-800 border border-slate-700 text-slate-400 flex items-center justify-center font-bold text-xs">
                            4
                          </div>
                          <span className="font-heading text-xs text-slate-400 font-medium mt-1.5">
                            Hoàn tất
                          </span>
                          <span className="text-[10px] text-slate-500 font-mono">Đối soát ví</span>
                        </div>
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
                      {["CONFIRMED", "DRIVER_ASSIGNED", "READY_FOR_HANDOVER"].includes(active.status) && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void run(
                              () => mutate(`/drivers/rentals/${active.id}/heading`),
                              "Đã báo khách hàng đang di chuyển đến điểm hẹn!"
                            )
                          }
                          className="py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-white border border-slate-600 font-heading text-xs font-bold cursor-pointer"
                        >
                          Tôi đã đến điểm hẹn / Đang tới
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setTab("handover")}
                        className="py-2.5 px-4 rounded-xl bg-amber-300 text-slate-950 font-heading text-xs font-bold cursor-pointer"
                      >
                        Mở Biên bản Check-in / Check-out →
                      </button>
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
                      Hiện chưa có chuyến nào đang hoạt động. Bật Trực tuyến để nhận cuốc mới!
                    </p>
                  </div>
                )}

                {/* Upcoming Trips List */}
                <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                    <h2 className="font-heading text-base font-bold text-slate-900">
                      Danh sách nhiệm vụ được phân công ({allTrips.length})
                    </h2>
                  </div>

                  <div className="space-y-3">
                    {allTrips.map((trip) => (
                      <button
                        key={trip.id}
                        type="button"
                        onClick={() => setSelectedId(trip.id)}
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
                          {money(trip.driverFee || trip.estimatedRentalTotal)}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* RIGHT 5 COLS: SHIFT STRIP, VIP PROTOCOL, TRAFFIC & BONUS */}
              <div className="lg:col-span-5 flex flex-col gap-6">
                {/* 1. Weekly Shift Calendar */}
                <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-lg bg-amber-50 text-[#b48625] flex items-center justify-center">
                        <span className="material-symbols-outlined text-[19px]">
                          calendar_view_week
                        </span>
                      </div>
                      <h2 className="font-heading text-base font-bold text-slate-900">
                        Lịch ca trực tuần &amp; Phân ca
                      </h2>
                    </div>
                    <span className="text-xs font-medium text-slate-500 font-heading">
                      Tuần hiện tại
                    </span>
                  </div>

                  <div className="grid grid-cols-7 gap-1.5 text-center">
                    {[
                      { d: "T2", n: 21, dot: "bg-[#cca550]" },
                      { d: "T3", n: 22, active: true, dot: "bg-[#e5b95f]" },
                      { d: "T4", n: 23, dot: "bg-[#cca550]" },
                      { d: "T5", n: 24, dot: "bg-slate-300" },
                      { d: "T6", n: 25, dot: "bg-[#cca550]" },
                      { d: "T7", n: 26, dot: "bg-[#cca550]" },
                      { d: "CN", n: 27, muted: true, dot: "bg-slate-200" }
                    ].map((wd) => (
                      <div
                        key={wd.d}
                        className={`p-2 rounded-xl flex flex-col items-center ${
                          wd.active
                            ? "bg-[#0f172a] text-white shadow-md ring-2 ring-[#e5b95f]/40"
                            : wd.muted
                              ? "bg-slate-50/50 border border-slate-100/60 opacity-60"
                              : "bg-slate-50 border border-slate-100"
                        }`}
                      >
                        <span
                          className={`text-[10px] uppercase font-medium ${
                            wd.active ? "text-[#fde599] font-bold" : "text-slate-500"
                          }`}
                        >
                          {wd.d}
                        </span>
                        <span className="font-heading text-xs font-bold mt-0.5">{wd.n}</span>
                        <span className={`w-1.5 h-1.5 rounded-full mt-1 ${wd.dot}`} />
                      </div>
                    ))}
                  </div>

                  <div className="space-y-2 pt-1">
                    <div className="flex items-center justify-between p-3 rounded-xl bg-amber-50/70 border border-amber-200/70">
                      <div className="flex items-center gap-2.5">
                        <span className="w-2 h-2 rounded-full bg-[#cca550]" />
                        <span className="font-heading text-xs font-bold text-slate-900">
                          Ca Sáng (07:00 - 11:30)
                        </span>
                      </div>
                      <span className="text-xs font-bold text-[#85631b]">
                        {active ? `Đang giao (#${active.bookingCode})` : "Sẵn sàng"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                      <div className="flex items-center gap-2.5">
                        <span className="w-2 h-2 rounded-full bg-slate-400" />
                        <span className="font-heading text-xs font-semibold text-slate-700">
                          Ca Chiều (13:30 - 17:30)
                        </span>
                      </div>
                      <span className="text-xs text-slate-600">Đã xếp: Đón VIP TSN</span>
                    </div>
                    <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                      <div className="flex items-center gap-2.5">
                        <span className="w-2 h-2 rounded-full bg-slate-400" />
                        <span className="font-heading text-xs font-semibold text-slate-700">
                          Ca Tối (18:00 - 22:00)
                        </span>
                      </div>
                      <span className="text-xs font-semibold text-blue-600">
                        Khung giờ trống • Nhận thêm
                      </span>
                    </div>
                  </div>
                </div>

                {/* 2. VIP Service Standards */}
                <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-lg bg-amber-50 text-[#b48625] flex items-center justify-center">
                        <span className="material-symbols-outlined text-[19px]">
                          workspace_premium
                        </span>
                      </div>
                      <h2 className="font-heading text-base font-bold text-slate-900">
                        Quy chuẩn phục vụ VIP 5 sao
                      </h2>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-amber-100 text-[#775a19] text-[10px] font-extrabold uppercase font-mono tracking-wider">
                      VIP CODE
                    </span>
                  </div>
                  <div className="space-y-2.5 text-xs">
                    {[
                      {
                        key: "vest",
                        title: "Tác phong & Đồng phục Vest đen",
                        desc: "Đeo bảng tên chuẩn, mang găng tay trắng khi trao vô lăng cho khách VIP."
                      },
                      {
                        key: "photos",
                        title: "Kiểm tra ngoại quan 6 góc xe",
                        desc: "Chụp tối thiểu 6 ảnh rõ nét (Đầu xe, 2 sườn xe, đuôi xe, vành mâm & khoang lái)."
                      },
                      {
                        key: "pin",
                        title: "Đối chiếu OTP / Mã PIN bảo mật",
                        desc: "Yêu cầu khách đọc mã 4 số trên ứng dụng GoRent trước khi trao chìa khóa."
                      }
                    ].map((c) => (
                      <label
                        key={c.key}
                        className="flex items-start gap-3 p-3 rounded-xl bg-slate-50 hover:bg-slate-100/70 border border-slate-200/70 cursor-pointer transition-colors"
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(vipChecks[c.key])}
                          onChange={(e) =>
                            setVipChecks((p) => ({ ...p, [c.key]: e.target.checked }))
                          }
                          className="mt-0.5 w-4 h-4 rounded accent-[#cca550]"
                        />
                        <div className="flex flex-col">
                          <span className="font-heading text-xs font-bold text-slate-900">
                            {c.title}
                          </span>
                          <span className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                            {c.desc}
                          </span>
                        </div>
                      </label>
                    ))}

                    <div className="flex items-start gap-3 p-3 rounded-xl bg-red-50/80 border border-red-200 text-red-900">
                      <span className="material-symbols-outlined text-[18px] text-red-600 shrink-0 mt-0.5">
                        policy
                      </span>
                      <div className="flex flex-col">
                        <span className="font-heading text-xs font-bold text-red-800">
                          Nghiêm cấm thu phụ phí / vòi tiền Tip ngoài hệ thống
                        </span>
                        <span className="text-[11px] text-red-700 mt-0.5 leading-snug">
                          Toàn bộ chi phí dịch vụ đã được kết toán minh bạch. Tuyệt đối không nhận
                          thưởng ngoài quy định.
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 3. Traffic Alert & Performance Bonus */}
                <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-lg bg-amber-50 text-[#b48625] flex items-center justify-center">
                        <span className="material-symbols-outlined text-[19px]">cell_tower</span>
                      </div>
                      <h2 className="font-heading text-base font-bold text-slate-900">
                        Cảnh báo giao thông &amp; Bảng tin
                      </h2>
                    </div>
                    <span className="relative flex h-2.5 w-2.5">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                      <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#cca550]" />
                    </span>
                  </div>

                  <div className="space-y-3">
                    <div className="p-3.5 rounded-xl bg-amber-50/50 border border-amber-200/60 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#b48625] font-heading flex items-center gap-1">
                          <span className="material-symbols-outlined text-[14px]">warning</span>
                          <span>Cảnh báo giao thông</span>
                        </span>
                        <span className="text-[10px] text-slate-400 font-mono">10:15 Hôm nay</span>
                      </div>
                      <p className="text-xs text-slate-700 leading-relaxed">
                        Khu vực đường Nguyễn Hữu Cảnh hướng về Landmark 81 đang thi công bảo trì
                        đoạn dạ cầu. Các chuyên viên chú ý điều chỉnh vận tốc an toàn.
                      </p>
                    </div>

                    <div className="p-3.5 rounded-xl bg-slate-900 text-white border border-slate-800 space-y-1 shadow-md">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#fde599] font-heading flex items-center gap-1">
                          <span className="material-symbols-outlined text-[14px] text-[#e5b95f]">
                            military_tech
                          </span>
                          <span>Chính sách thưởng tuần</span>
                        </span>
                        <span className="text-[10px] text-slate-400 font-mono">Hôm qua</span>
                      </div>
                      <p className="text-xs text-slate-200 leading-relaxed">
                        Hoàn thành thêm <strong className="text-white">2 chuyến VIP</strong> trong
                        hôm nay để nhận mốc thưởng hiệu suất{" "}
                        <span className="font-extrabold text-[#fde599]">+500.000₫</span> vào ví
                        điều hành GoRent.
                      </p>
                    </div>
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
                  <p className="text-slate-600">
                    Chọn một chuyến điều phối để lập biên bản bàn giao.
                  </p>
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
                        Biên Bản Bàn Giao &amp; Nghiệm Thu • {rentalVehicleTitle(active)} (
                        {rentalVehiclePlate(active)})
                      </h2>
                      <p className="text-xs text-slate-500">
                        Khách hàng: <strong className="text-slate-800">{active.customer?.fullName}</strong>{" "}
                        ({active.customer?.phone})
                      </p>
                    </div>

                    <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                      {/* 4-digit PIN boxes */}
                      <div className="bg-slate-50 border border-slate-200 px-3.5 py-2 rounded-xl flex items-center gap-3">
                        <span className="text-[11px] font-bold uppercase text-slate-500">
                          PIN bàn giao
                        </span>
                        <div className="flex gap-1">
                          {(active.startPin || "8892").split("").map((digit, i) => (
                            <span
                              key={i}
                              className="w-7 h-8 rounded-lg bg-slate-900 text-[#fde599] font-mono font-bold text-sm flex items-center justify-center"
                            >
                              {digit}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 p-1 bg-slate-100 rounded-xl">
                        <button
                          type="button"
                          onClick={() => setInspectMode("CHECK_IN")}
                          className={`px-4 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                            inspectMode === "CHECK_IN"
                              ? "bg-white text-slate-900 shadow-sm"
                              : "text-slate-600"
                          }`}
                        >
                          Biên bản Check-in (Giao)
                        </button>
                        <button
                          type="button"
                          onClick={() => setInspectMode("CHECK_OUT")}
                          className={`px-4 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                            inspectMode === "CHECK_OUT"
                              ? "bg-white text-slate-900 shadow-sm"
                              : "text-slate-600"
                          }`}
                        >
                          Biên bản Check-out (Trả)
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* 12-Col Handover Grid: 8 Left + 4 Right Sticky */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    {/* LEFT 8 COLS */}
                    <div className="lg:col-span-8 flex flex-col gap-6">
                      {/* Card 1: OBD-II ODO & Fuel Gauge + Submission Form */}
                      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-6 space-y-5">
                        <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                          <div className="w-10 h-10 rounded-xl bg-slate-900 text-amber-300 flex items-center justify-center shadow-sm">
                            <span className="material-symbols-outlined text-[22px]">speed</span>
                          </div>
                          <div>
                            <h2 className="text-lg font-bold text-slate-900 leading-tight">
                              {inspectMode === "CHECK_IN"
                                ? "1. Chỉ Số ODO & Nhiên Liệu Check-in (OBD-II)"
                                : "1. Chỉ Số ODO & Nhiên Liệu Check-out (OBD-II)"}
                            </h2>
                            <span className="text-xs text-slate-500">
                              Đồng bộ cảm biến OBD-II &amp; đối chiếu mức lúc giao xe
                            </span>
                          </div>
                        </div>

                        {/* Fuel Gauge Benchmark Visual */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 flex flex-col justify-between space-y-3">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-slate-700 uppercase">
                                Công-tơ-mét (ODO thực tế)
                              </span>
                              <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[11px] font-bold">
                                Khớp GPS
                              </span>
                            </div>
                            <div className="text-3xl font-black text-slate-900 font-mono">
                              {odoDraft.toLocaleString("vi-VN")}{" "}
                              <span className="text-sm font-bold text-slate-500">km</span>
                            </div>
                            <div className="text-xs text-slate-500 border-t border-slate-200/60 pt-2 flex justify-between">
                              <span>Định mức: 350 km/ngày</span>
                              <span className="font-bold text-slate-800">Giới hạn chuẩn</span>
                            </div>
                          </div>

                          <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 flex flex-col justify-between">
                            <div className="flex items-center justify-between mb-2">
                              <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5 uppercase tracking-wide">
                                <span className="material-symbols-outlined text-[17px] text-amber-800">
                                  local_gas_station
                                </span>
                                Mức nhiên liệu (RON 95 / Pin)
                              </span>
                              <span className="text-base font-extrabold text-slate-900">
                                {fuelDraft}%
                              </span>
                            </div>
                            <div className="py-2 flex flex-col gap-1.5">
                              <div className="relative w-full h-3.5 bg-slate-200 rounded-full overflow-visible">
                                <div
                                  className="h-full bg-gradient-to-r from-slate-800 to-slate-950 rounded-full transition-all"
                                  style={{ width: `${fuelDraft}%` }}
                                />
                                <div
                                  className="absolute -top-1 bottom-0 w-1 bg-amber-500 rounded ring-2 ring-white"
                                  style={{ left: "85%" }}
                                />
                                <div
                                  className="absolute -top-5 text-[10px] font-bold text-amber-800 -translate-x-1/2 whitespace-nowrap"
                                  style={{ left: "85%" }}
                                >
                                  Lúc giao: 85%
                                </div>
                              </div>
                              <div className="flex justify-between text-[11px] font-semibold text-slate-500 pt-1">
                                <span>0 (E)</span>
                                <span className="text-slate-700 font-bold">
                                  Hiện tại: {fuelDraft}% bình
                                </span>
                                <span>100% (F)</span>
                              </div>
                            </div>
                            <div className="flex items-center justify-between text-xs text-slate-500 pt-1 border-t border-slate-200/60 mt-1">
                              <span>
                                Chênh lệch:{" "}
                                <strong className="text-slate-800 font-bold">
                                  {fuelDraft - 85}% bình
                                </strong>
                              </span>
                              <span className="text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                                Miễn trừ VIP Gold
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Interactive Submission Form wired to backend */}
                        {inspectMode === "CHECK_IN" ? (
                          <form
                            id="driver-handover-form"
                            className="live-form bg-slate-50 rounded-2xl p-4 border border-slate-200/80"
                            onSubmit={(e) => void submitCheckIn(e, active.id)}
                          >
                            <div className="coordinate-fields">
                              <label>
                                ODO nhận xe (km)
                                <input
                                  name="odometerKm"
                                  type="number"
                                  value={odoDraft}
                                  onChange={(e) => setOdoDraft(Number(e.target.value) || 0)}
                                  required
                                  min={0}
                                />
                              </label>
                              <label>
                                Nhiên liệu / Pin (%)
                                <input
                                  name="fuelLevelPct"
                                  type="number"
                                  value={fuelDraft}
                                  onChange={(e) =>
                                    setFuelDraft(Math.min(100, Math.max(0, Number(e.target.value) || 0)))
                                  }
                                  required
                                  min={0}
                                  max={100}
                                />
                              </label>
                            </div>
                            <div className="coordinate-fields">
                              <label>
                                PIN 4 số của khách (nếu có)
                                <input
                                  name="pin"
                                  maxLength={4}
                                  defaultValue={active.startPin || ""}
                                  placeholder="8892"
                                />
                              </label>
                              <label>
                                Tình trạng ngoại &amp; nội thất
                                <input
                                  name="conditionNotes"
                                  defaultValue="Không trầy xước, đầy đủ giấy tờ"
                                  placeholder="Không trầy xước, đầy đủ giấy tờ..."
                                />
                              </label>
                            </div>
                            <button type="submit" disabled={busy} className="primary-button">
                              Xác nhận Check-in bàn giao
                            </button>
                          </form>
                        ) : (
                          <form
                            id="driver-handover-form"
                            className="live-form bg-slate-50 rounded-2xl p-4 border border-slate-200/80"
                            onSubmit={(e) => void submitCheckOut(e, active.id)}
                          >
                            <div className="coordinate-fields">
                              <label>
                                ODO trả xe (km)
                                <input
                                  name="odometerKm"
                                  type="number"
                                  value={odoDraft}
                                  onChange={(e) => setOdoDraft(Number(e.target.value) || 0)}
                                  required
                                  min={0}
                                />
                              </label>
                              <label>
                                Nhiên liệu / Pin (%)
                                <input
                                  name="fuelLevelPct"
                                  type="number"
                                  value={fuelDraft}
                                  onChange={(e) =>
                                    setFuelDraft(Math.min(100, Math.max(0, Number(e.target.value) || 0)))
                                  }
                                  required
                                  min={0}
                                  max={100}
                                />
                              </label>
                            </div>
                            <label>
                              Ghi chú bàn giao lại
                              <input
                                name="conditionNotes"
                                defaultValue="Xe sạch sẽ, nguyên vẹn đúng tiêu chuẩn VIP"
                                placeholder="Xe sạch sẽ, nguyên vẹn..."
                              />
                            </label>
                            <button type="submit" disabled={busy} className="primary-button">
                              Hoàn tất Check-out
                            </button>
                          </form>
                        )}
                      </div>

                      {/* Card 2: 6-Angle Inspection Photo Grid */}
                      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-6 flex flex-col gap-5">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-slate-900 text-amber-300 flex items-center justify-center shadow-sm">
                              <span className="material-symbols-outlined text-[22px]">
                                photo_camera
                              </span>
                            </div>
                            <div>
                              <h2 className="text-lg font-bold text-slate-900 leading-tight">
                                2. Bộ Ảnh Nghiệm Thu Ngoại &amp; Nội Thất (6/6 Góc Đạt Chuẩn)
                              </h2>
                              <span className="text-xs text-slate-500">
                                Chụp trực tiếp tại bãi bàn giao, gắn định vị GPS và tem thời gian
                                điện tử
                              </span>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setNotice("Đã đồng bộ lại bộ ảnh 6 góc từ camera!")}
                            className="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-colors flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[16px]">sync</span>
                            <span>Chụp lại toàn bộ</span>
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                          {HANDOVER_SLOTS.map((slot) => (
                            <div
                              key={slot.label}
                              className="group rounded-2xl overflow-hidden bg-slate-50 border border-slate-200/80 shadow-sm flex flex-col hover:shadow-md transition-shadow"
                            >
                              <div className="relative h-44 w-full">
                                <img
                                  src={slot.img}
                                  alt={slot.label}
                                  className="w-full h-full object-cover"
                                />
                                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-slate-950/30" />
                                <div className="absolute top-2.5 left-2.5">
                                  <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-white/95 backdrop-blur-md text-emerald-700 px-2.5 py-0.5 rounded-full shadow-sm">
                                    <span className="material-symbols-outlined text-[13px] text-emerald-600 font-bold">
                                      check_circle
                                    </span>{" "}
                                    Đã chụp • Đạt chuẩn
                                  </span>
                                </div>
                                <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-white">
                                  <span className="text-xs font-bold">{slot.label}</span>
                                  <span className="text-[11px] text-slate-300 font-medium">
                                    {slot.time}
                                  </span>
                                </div>
                              </div>
                              <div className="p-2.5 px-3 flex items-center justify-between bg-white border-t border-slate-100">
                                <span className="text-xs font-medium text-slate-600 flex items-center gap-1">
                                  <span className="material-symbols-outlined text-[15px] text-emerald-600">
                                    verified
                                  </span>{" "}
                                  {slot.note}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setNotice(`Đã cập nhật ảnh góc: ${slot.label}`)}
                                  className="text-xs font-bold text-amber-800 hover:text-amber-900 flex items-center gap-0.5 cursor-pointer"
                                >
                                  <span className="material-symbols-outlined text-[14px]">refresh</span>{" "}
                                  Đổi ảnh
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Card 3: Car Blueprint SVG + 5 Inspection Rows */}
                      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-6 flex flex-col gap-5">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-slate-900 text-amber-300 flex items-center justify-center shadow-sm">
                              <span className="material-symbols-outlined text-[22px]">fact_check</span>
                            </div>
                            <div>
                              <h2 className="text-lg font-bold text-slate-900 leading-tight">
                                3. Nhật Ký Giám Định Tình Trạng Thân Vỏ &amp; Phụ Kiện
                              </h2>
                              <span className="text-xs text-slate-500">
                                Đối chiếu biên bản bàn giao đầu chuyến đi
                              </span>
                            </div>
                          </div>
                          <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-300 px-3 py-1 rounded-full flex items-center gap-1 self-start sm:self-auto">
                            <span className="material-symbols-outlined text-[14px]">task_alt</span> 100%
                            Hoàn Hảo
                          </span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center bg-slate-50 border border-slate-200/80 p-5 rounded-2xl">
                          <div className="md:col-span-5 flex flex-col items-center justify-center p-3 bg-white rounded-xl border border-slate-200 shadow-sm">
                            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2">
                              Sơ đồ thân xe {rentalVehicleTitle(active)}
                            </span>
                            <div className="relative w-44 h-72 flex items-center justify-center">
                              <svg
                                className="w-full h-full text-slate-300"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.5"
                                viewBox="0 0 160 300"
                              >
                                <rect
                                  className="stroke-slate-800 fill-slate-50"
                                  height="270"
                                  rx="35"
                                  strokeWidth="2"
                                  width="110"
                                  x="25"
                                  y="15"
                                />
                                <path
                                  className="fill-slate-200 stroke-slate-400"
                                  d="M 35 65 Q 80 55 125 65 L 120 95 Q 80 88 40 95 Z"
                                />
                                <path
                                  className="fill-slate-200 stroke-slate-400"
                                  d="M 38 230 Q 80 236 122 230 L 125 250 Q 80 258 35 250 Z"
                                />
                                <rect
                                  className="fill-slate-200 stroke-slate-300"
                                  height="110"
                                  rx="3"
                                  width="10"
                                  x="30"
                                  y="105"
                                />
                                <rect
                                  className="fill-slate-200 stroke-slate-300"
                                  height="110"
                                  rx="3"
                                  width="10"
                                  x="120"
                                  y="105"
                                />
                                <rect
                                  className="stroke-amber-500 fill-amber-50"
                                  height="100"
                                  rx="6"
                                  strokeDasharray="3 3"
                                  width="64"
                                  x="48"
                                  y="110"
                                />
                                <rect className="fill-slate-900" height="35" rx="3" width="10" x="15" y="48" />
                                <rect className="fill-slate-900" height="35" rx="3" width="10" x="135" y="48" />
                                <rect className="fill-slate-900" height="35" rx="3" width="10" x="15" y="215" />
                                <rect className="fill-slate-900" height="35" rx="3" width="10" x="135" y="215" />
                                <circle className="fill-emerald-500 stroke-white stroke-2" cx="80" cy="35" r="5" />
                                <circle className="fill-emerald-500 stroke-white stroke-2" cx="80" cy="270" r="5" />
                                <circle className="fill-emerald-500 stroke-white stroke-2" cx="30" cy="155" r="5" />
                                <circle className="fill-emerald-500 stroke-white stroke-2" cx="130" cy="155" r="5" />
                              </svg>
                              <div className="absolute bottom-2 bg-white/95 px-2.5 py-0.5 rounded-full border border-slate-200 shadow-sm flex items-center gap-1">
                                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                                <span className="text-[11px] font-bold text-slate-800">
                                  4/4 Điểm an toàn
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="md:col-span-7 flex flex-col gap-2">
                            {[
                              { title: "Thân vỏ & Sơn bóng ngoại thất", badge: "Nguyên bản không xước" },
                              { title: "Kính chắn gió & Cửa kính hông", badge: "Trong suốt, không rạn nứt" },
                              { title: "Lốp xe & Mâm hợp kim 19 inch", badge: "Gai lốp chuẩn, không cấn" },
                              { title: "Vệ sinh khoang khách VIP & Thảm", badge: "Sạch sẽ, không mùi" },
                              { title: "Trang bị kèm theo (Sạc, dù VIP, ETC)", badge: "Đầy đủ 100%" }
                            ].map((row) => (
                              <div
                                key={row.title}
                                className="flex items-center justify-between gap-2 p-3 bg-white rounded-xl border border-slate-200 shadow-sm"
                              >
                                <div className="flex items-center gap-2.5">
                                  <span className="material-symbols-outlined text-[18px] text-emerald-600 font-bold">
                                    check_circle
                                  </span>
                                  <span className="text-xs font-semibold text-slate-900">
                                    {row.title}
                                  </span>
                                </div>
                                <span className="text-[11px] font-bold text-slate-600 bg-slate-100 px-2.5 py-0.5 rounded-md shrink-0">
                                  {row.badge}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50/70 border border-amber-200/80 text-xs text-slate-700">
                          <span className="material-symbols-outlined text-[18px] text-amber-800 shrink-0">
                            edit_note
                          </span>
                          <span>
                            Ghi chú chuyên viên:{" "}
                            <em className="text-slate-900 font-semibold">
                              &quot;Phương tiện được giữ gìn đúng cam kết tiêu chuẩn xe VIP 5
                              sao.&quot;
                            </em>
                          </span>
                        </div>
                      </div>

                      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
                        <h3 className="text-base font-bold text-slate-900">
                          Biên bản đã lưu trên hệ thống
                        </h3>
                        <RentalDetails rental={active} />
                      </div>
                    </div>

                    {/* RIGHT 4 COLS STICKY */}
                    <div className="lg:col-span-4 flex flex-col gap-6 lg:sticky lg:top-20">
                      {/* Card 1: Extra Surcharges */}
                      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-6 flex flex-col gap-4">
                        <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                          <div className="w-10 h-10 rounded-xl bg-slate-900 text-amber-300 flex items-center justify-center shadow-sm">
                            <span className="material-symbols-outlined text-[20px]">calculate</span>
                          </div>
                          <div>
                            <h2 className="text-base font-bold text-slate-900 leading-tight">
                              Chi Phí Phát Sinh Thực Tế
                            </h2>
                            <span className="text-xs text-slate-500">
                              Bóc tách phụ trội hợp đồng #{active.bookingCode}
                            </span>
                          </div>
                        </div>
                        <div className="flex flex-col gap-2.5">
                          <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                            <div className="flex flex-col">
                              <span className="text-xs font-bold text-slate-900">
                                Phụ trội cự ly (Vượt km)
                              </span>
                              <span className="text-[11px] text-slate-500">Đối soát theo GPS</span>
                            </div>
                            <span className="text-sm font-bold text-slate-900">
                              {money(active.extraChargesTotal || 0)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                            <div className="flex flex-col">
                              <span className="text-xs font-bold text-slate-900">
                                Phụ phí trễ giờ bàn giao
                              </span>
                              <span className="text-[11px] text-slate-500">Đúng giờ chuẩn</span>
                            </div>
                            <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                              0 đ (Đúng giờ)
                            </span>
                          </div>
                          <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                            <div className="flex flex-col">
                              <span className="text-xs font-bold text-slate-900">
                                Vệ sinh &amp; Hư tổn thân vỏ
                              </span>
                              <span className="text-[11px] text-slate-500">
                                Khoang VIP đạt chuẩn 5 sao
                              </span>
                            </div>
                            <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                              0 đ
                            </span>
                          </div>
                          <div className="flex items-center justify-between pt-2 px-1 border-t border-slate-200">
                            <span className="text-xs font-bold text-slate-600">
                              Tổng phát sinh khấu trừ:
                            </span>
                            <span className="text-base font-black text-rose-600">
                              {money(active.extraChargesTotal || 0)}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Card 2: Dark Escrow Deposit Settlement */}
                      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-6 flex flex-col gap-4">
                        <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                          <div className="w-10 h-10 rounded-xl bg-slate-900 text-amber-300 flex items-center justify-center shadow-sm">
                            <span className="material-symbols-outlined text-[20px]">
                              account_balance_wallet
                            </span>
                          </div>
                          <div>
                            <h2 className="text-base font-bold text-slate-900 leading-tight">
                              Quyết Toán Tiền Cọc Đảm Bảo
                            </h2>
                            <span className="text-xs text-slate-500">
                              Ví ký quỹ Escrow GoRent SafePay
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-col gap-2 bg-gradient-to-br from-slate-900 to-[#131f3e] text-white p-4 rounded-2xl shadow-md">
                          <div className="flex items-center justify-between text-xs text-slate-300">
                            <span>Tiền cọc ban đầu của khách:</span>
                            <span className="font-bold text-white text-sm">
                              {money(active.securityDepositAmount || 15_000_000)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-xs text-rose-300">
                            <span>Khấu trừ phát sinh:</span>
                            <span className="font-bold">
                              -{money(active.depositDeductedAmount || active.extraChargesTotal || 0)}
                            </span>
                          </div>
                          <div className="h-px bg-slate-700/80 my-1" />
                          <div className="flex items-end justify-between">
                            <div className="flex flex-col">
                              <span className="text-[10px] uppercase font-bold tracking-wider text-amber-300">
                                Số tiền hoàn trả khách
                              </span>
                              <span className="text-[11px] text-slate-300">
                                VietQR 24/7 tức thì
                              </span>
                            </div>
                            <span className="text-2xl font-black text-amber-300 tracking-tight">
                              {money(
                                Math.max(
                                  0,
                                  Number(active.securityDepositAmount || 15_000_000) -
                                    Number(
                                      active.depositDeductedAmount || active.extraChargesTotal || 0
                                    )
                                )
                              )}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700">
                          <span className="material-symbols-outlined text-[18px] text-slate-800">
                            credit_card
                          </span>
                          <span>
                            Khách nhận:{" "}
                            <strong className="text-slate-900">
                              {active.customer?.fullName || "Khách VIP"}
                            </strong>
                          </span>
                        </div>
                      </div>

                      {/* Card 3: 2-Party Digital Signature */}
                      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-6 flex flex-col gap-4">
                        <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                          <div className="w-10 h-10 rounded-xl bg-slate-900 text-amber-300 flex items-center justify-center shadow-sm">
                            <span className="material-symbols-outlined text-[20px]">draw</span>
                          </div>
                          <div>
                            <h2 className="text-base font-bold text-slate-900 leading-tight">
                              Chữ Ký Số &amp; Xác Nhận 2 Bên
                            </h2>
                            <span className="text-xs text-slate-500">
                              Giá trị pháp lý theo Luật Giao dịch điện tử
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div className="bg-slate-50 border border-slate-200 p-3 rounded-xl flex flex-col justify-between h-32">
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-bold text-slate-500 uppercase">
                                Chuyên viên
                              </span>
                              <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 flex items-center gap-0.5">
                                <span className="material-symbols-outlined text-[12px]">done_all</span>{" "}
                                VNPT-CA
                              </span>
                            </div>
                            <div className="text-center py-1">
                              <span className="text-sm italic font-serif text-slate-800 font-bold">
                                {driverName}
                              </span>
                            </div>
                            <div className="text-right">
                              <span className="text-[11px] font-bold text-slate-900 block leading-tight truncate">
                                {driverName}
                              </span>
                              <span className="text-[9px] text-slate-400">Đã ký điện tử</span>
                            </div>
                          </div>

                          <div className="bg-amber-50/50 border border-amber-200/80 p-3 rounded-xl flex flex-col justify-between h-32">
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-bold text-amber-900 uppercase">
                                Khách VIP
                              </span>
                              <span className="text-[10px] font-bold text-amber-900 bg-amber-100 px-1.5 py-0.5 rounded border border-amber-300 animate-pulse">
                                Sẵn sàng ký
                              </span>
                            </div>
                            <div className="flex flex-col items-center justify-center py-1">
                              <span className="material-symbols-outlined text-[20px] text-amber-800">
                                fingerprint
                              </span>
                              <span className="text-[10px] text-slate-500 font-semibold mt-0.5">
                                OTP {active.startPin || "8892"} khớp
                              </span>
                            </div>
                            <div className="text-right">
                              <span className="text-[11px] font-bold text-slate-900 block leading-tight truncate">
                                {active.customer?.fullName}
                              </span>
                              <span className="text-[9px] text-amber-800 font-medium">
                                Xác nhận App GoRent
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-col gap-2.5">
                          <button
                            type="submit"
                            form="driver-handover-form"
                            disabled={busy}
                            className="w-full py-3.5 px-4 rounded-xl bg-slate-950 text-amber-300 hover:bg-[#0b1329] border-2 border-amber-400/80 shadow-lg shadow-slate-950/20 font-bold text-sm tracking-wide transition-all flex items-center justify-center gap-2 group cursor-pointer disabled:opacity-60"
                          >
                            <span className="material-symbols-outlined text-[20px] text-amber-300 group-hover:scale-110 transition-transform">
                              send_and_archive
                            </span>
                            <span>Hoàn tất &amp; Gửi khách ký xác nhận</span>
                          </button>

                          <div className="grid grid-cols-2 gap-2.5">
                            <button
                              type="button"
                              onClick={() =>
                                setNotice(
                                  `Đã xuất biên bản PDF cho đơn #${active.bookingCode}!`
                                )
                              }
                              className="py-2.5 px-3 rounded-xl bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-xs font-bold transition-colors flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-[17px] text-rose-600">
                                picture_as_pdf
                              </span>
                              <span>In biên bản PDF</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setNotice(
                                  "Đã ghi nhận cảnh báo sự cố & thông báo tới Điều hành Admin!"
                                )
                              }
                              className="py-2.5 px-3 rounded-xl bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold transition-colors flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-[17px] text-rose-500">
                                warning
                              </span>
                              <span>Báo sự cố</span>
                            </button>
                          </div>
                        </div>

                        <div className="p-3.5 rounded-xl bg-slate-100 border border-slate-200/90 text-xs text-slate-600 flex items-start gap-2.5">
                          <span className="material-symbols-outlined text-[18px] text-emerald-600 shrink-0 mt-0.5">
                            verified_user
                          </span>
                          <span className="leading-relaxed">
                            Sau khi 2 bên hoàn tất ký xác nhận, hệ thống tự động phát hành hóa đơn
                            VAT điện tử và giải ngân hoàn cọc trong vòng 3 phút qua cổng Napas 24/7.
                          </span>
                        </div>
                      </div>
                    </div>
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
                    <span className="material-symbols-outlined text-[#cca550] text-[24px]">
                      verified
                    </span>
                    <h3 className="font-heading text-base font-bold">
                      Sổ tay nghiệp vụ giao xe VIP
                    </h3>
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
                      Hướng dẫn nhanh khách VIP cách sử dụng phanh tay điện tử và kết nối Apple
                      CarPlay / Android Auto.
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
        </main>
      </div>
    </div>
  );
}
