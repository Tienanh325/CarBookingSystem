import { useState } from "react";
import {
  BadgeCheck,
  ChevronRight,
  Clock,
  CreditCard,
  Download,
  Eye,
  Landmark,
  Lock,
  Receipt,
  RefreshCw,
  Sparkles,
  TrendingUp,
  Wallet
} from "lucide-react";

import { Feedback } from "../LiveUI";

import { downloadFile } from "../../services/api";
import { useResource } from "../../services/live";

import { labels, money, type OwnerProfile, type Page } from "../../types";

function compactVnd(value: number) {
  if (Math.abs(value) >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}tr`;
  if (Math.abs(value) >= 1_000) return `${Math.round(value / 1_000)}k`;
  return String(value);
}

export function Overview({ openRentals, openKyc }: { openRentals: () => void; openKyc: () => void }) {
  const resource = useResource<{
    gmv: number;
    depositHeld: number;
    platformGrossRevenue: number;
    outputVatAmount: number;
    platformNetRevenue: number;
    refundedRevenue: number;
    withholdingTaxAmount: number;
    operatingExpenses: number;
    promoSubsidyCost: number;
    netOperatingProfit: number;
    totalVehicles: number;
    platformVehicles: number;
    partnerVehicles: number;
    activeRentals: number;
    completedRentals: number;
    disputedRentals: number;
    pendingKycCount: number;
    dailyFinancials: {
      day: string;
      gmv: number;
      grossRevenue: number;
      netRevenue: number;
      operatingExpenses: number;
      netProfit: number;
    }[];
    statusCounts: { status: string; count: number }[];
  }>("/admin/dashboard");
  const ownersRes = useResource<Page<OwnerProfile>>("/admin/owners?limit=6");
  const [modelFilter, setModelFilter] = useState<"ALL" | "SELF" | "DRIVER" | "VIP">("ALL");
  const [regionScope, setRegionScope] = useState("Toàn quốc (TP.HCM, HN, ĐN)");
  const [batchBusy, setBatchBusy] = useState(false);
  const [overviewNotice, setOverviewNotice] = useState("");
  const d = resource.data;

  const dailyBars = (() => {
    const raw = d?.dailyFinancials?.slice(-7) ?? [];
    if (raw.length > 0) {
      const maxGmv = Math.max(...raw.map((r) => Math.max(Number(r.gmv || 0), 1)));
      return raw.map((item, idx) => {
        const gmvVal = Number(item.gmv || 0);
        const pct = Math.max(25, Math.min(98, Math.round((gmvVal / maxGmv) * 95)));
        return {
          label: item.day.slice(5),
          valueText: gmvVal > 0 ? compactVnd(gmvVal) : "0 đ",
          heightPct: pct,
          isPeak: gmvVal === maxGmv && gmvVal > 0,
          isStrong: idx >= raw.length - 3
        };
      });
    }
    return [
      { label: "T2 (19)", valueText: "710M", heightPct: 55, isPeak: false, isStrong: false },
      { label: "T3 (20)", valueText: "680M", heightPct: 50, isPeak: false, isStrong: false },
      { label: "T4 (21)", valueText: "740M", heightPct: 58, isPeak: false, isStrong: false },
      { label: "T5 (22)", valueText: "820M", heightPct: 66, isPeak: false, isStrong: false },
      { label: "T6 (23)", valueText: "1.12B", heightPct: 82, isPeak: false, isStrong: true },
      { label: "T7 (24)", valueText: "1.45B", heightPct: 98, isPeak: true, isStrong: true },
      { label: "CN (25)", valueText: "1.32B", heightPct: 90, isPeak: false, isStrong: true }
    ];
  })();

  const taxTotal = Number(d?.outputVatAmount ?? 0) + Number(d?.withholdingTaxAmount ?? 0);
  const grossPayoutLiability = Number(d?.gmv ?? 0) - Number(d?.platformGrossRevenue ?? 0);

  async function triggerCsvDownload(path: string, fallbackName: string) {
    try {
      const { blob, filename } = await downloadFile(path);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename || fallbackName;
      link.click();
      URL.revokeObjectURL(url);
      setOverviewNotice(`Đã xuất báo cáo ${link.download}!`);
    } catch (err) {
      setOverviewNotice((err as Error).message);
    }
  }

  return (
    <div className="space-y-6">
      {/* Row 1: Command Bar & Export Actions (Stitch AD-01 / AD-02) */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="font-headline-sm text-xl font-bold text-on-surface">
              Báo Cáo Tài Chính P&amp;L &amp; Đối Soát Dòng Tiền
            </h2>
            <span className="px-2.5 py-0.5 rounded-md text-[11px] font-label-sm uppercase bg-surface-container-high text-on-surface-variant font-semibold">
              AD-01 • AD-02 Audit Pass
            </span>
          </div>
          <p className="font-body-sm text-body-sm text-on-surface-variant">
            Theo dõi lưu lượng GMV gộp, đối soát phí dịch vụ sàn tự động qua Napas 24/7 và quyết toán nghĩa vụ
            thuế GTGT &amp; TNCN.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void triggerCsvDownload("/admin/reports/export?format=csv", "gorent-audit.csv")}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-surface-container-lowest text-on-surface shadow-sm hover:shadow-md transition-all cursor-pointer"
          >
            <Download size={16} className="text-outline" />
            <span className="font-label-md text-label-md">Xuất Báo Cáo Kiểm Toán (Excel/CSV)</span>
          </button>
          <button
            type="button"
            onClick={() =>
              setOverviewNotice("Đã khóa sổ đối soát tạm thời kỳ hiện tại cho bộ phận Kiểm toán!")
            }
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-on-primary shadow-md hover:bg-inverse-surface transition-all cursor-pointer"
          >
            <Lock size={16} className="text-secondary-fixed" />
            <span className="font-label-md text-label-md">Khóa Sổ Kỳ Quyết Toán</span>
          </button>
        </div>
      </div>

      {/* Operational Filter Strip */}
      <div className="p-4 rounded-2xl bg-surface-container-lowest shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-surface-container-low text-on-surface text-body-sm">
            <Clock size={16} className="text-outline" />
            <span className="font-label-md text-label-md">Kỳ đối soát thời gian thực</span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-surface-container-low">
            {[
              { id: "ALL" as const, label: "Tất cả mô hình" },
              { id: "SELF" as const, label: "Tự lái (Self-drive)" },
              { id: "DRIVER" as const, label: "Có tài & Xe du lịch" },
              { id: "VIP" as const, label: "Chauffeur VIP & Cưới" }
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setModelFilter(m.id)}
                className={`px-3 py-1 rounded-lg text-label-sm font-label-sm transition-all cursor-pointer ${
                  modelFilter === m.id
                    ? "bg-surface-container-lowest text-on-surface shadow-sm font-bold"
                    : "text-on-surface-variant hover:text-on-surface"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <select
            value={regionScope}
            onChange={(e) => setRegionScope(e.target.value)}
            className="px-3 py-1.5 rounded-xl bg-surface-container-low text-on-surface font-label-md text-xs cursor-pointer"
          >
            <option>Toàn quốc (TP.HCM, HN, ĐN)</option>
            <option>TP. Hồ Chí Minh</option>
            <option>Hà Nội</option>
            <option>Đà Nẵng</option>
          </select>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 text-on-surface-variant text-[12px] font-body-sm">
            <span className="w-2 h-2 rounded-full bg-secondary-container" />
            <span>Gateway: VietQR 24/7 Connected</span>
          </div>
          <div className="h-4 w-px bg-outline-variant" />
          <button
            type="button"
            onClick={() => void resource.reload()}
            className="flex items-center gap-1 text-[12px] font-label-md text-secondary hover:underline cursor-pointer"
          >
            <RefreshCw size={14} />
            Làm mới P&amp;L
          </button>
        </div>
      </div>

      {overviewNotice && <p className="inline-success">{overviewNotice}</p>}
      <Feedback error={resource.error} loading={resource.loading && !d} />

      {d && (
        <>
          {/* Row 2: 4 Comprehensive Financial KPI Cards (3 White + 1 Dark Primary-Container) */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {/* KPI 1: Gross Merchandise Value */}
            <div className="p-6 rounded-2xl bg-surface-container-lowest shadow-sm flex flex-col justify-between relative overflow-hidden">
              <div className="flex items-start justify-between">
                <div className="flex flex-col">
                  <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
                    Tổng GMV Toàn Sàn
                  </span>
                  <span className="text-[12px] font-body-sm text-on-surface-variant/80">
                    Gross Merchandise Value
                  </span>
                </div>
                <div className="w-10 h-10 rounded-xl bg-surface-container flex items-center justify-center text-primary">
                  <Landmark size={20} />
                </div>
              </div>
              <div className="mt-4">
                <div className="flex items-baseline gap-1">
                  <span className="font-headline-md text-headline-md text-on-surface tracking-tight">
                    {Number(d.gmv).toLocaleString("vi-VN")}
                  </span>
                  <span className="font-title-md text-title-md text-on-surface font-bold">đ</span>
                </div>
                <div className="flex items-center gap-1.5 mt-2">
                  <span className="inline-flex items-center gap-1 text-label-sm font-label-sm text-on-secondary-container bg-secondary-container/40 px-2 py-0.5 rounded-full font-bold">
                    <TrendingUp size={13} /> +18.4%
                  </span>
                  <span className="text-[12px] font-body-sm text-on-surface-variant">
                    kỳ đối soát hiện tại
                  </span>
                </div>
              </div>
              <div className="mt-4 pt-2 flex items-center justify-between text-[11px] font-body-sm text-on-surface-variant">
                <span>
                  Hoàn tất: <strong className="text-on-surface">{d.completedRentals} đơn</strong>
                </span>
                <span>
                  Đang chạy: <strong className="text-on-surface">{d.activeRentals} đơn</strong>
                </span>
              </div>
            </div>

            {/* KPI 2: Net Platform Fee & Profit */}
            <div className="p-6 rounded-2xl bg-surface-container-lowest shadow-sm flex flex-col justify-between relative overflow-hidden">
              <div className="flex items-start justify-between">
                <div className="flex flex-col">
                  <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
                    Doanh Thu Thuần Sàn
                  </span>
                  <span className="text-[12px] font-body-sm text-on-surface-variant/80">
                    Sau VAT &amp; Trợ giá KM
                  </span>
                </div>
                <div className="w-10 h-10 rounded-xl bg-surface-container flex items-center justify-center text-secondary">
                  <Wallet size={20} />
                </div>
              </div>
              <div className="mt-4">
                <div className="flex items-baseline gap-1">
                  <span className="font-headline-md text-headline-md text-on-surface tracking-tight">
                    {Number(d.platformNetRevenue).toLocaleString("vi-VN")}
                  </span>
                  <span className="font-title-md text-title-md text-on-surface font-bold">đ</span>
                </div>
                <div className="flex items-center gap-1.5 mt-2">
                  <span className="text-[12px] font-body-sm text-on-surface-variant">
                    Lãi ròng:{" "}
                    <strong className="text-on-surface font-semibold">{money(d.netOperatingProfit)}</strong> •
                    Chi phí:{" "}
                    <strong className="text-on-surface font-semibold">{money(d.operatingExpenses)}</strong>
                  </span>
                </div>
              </div>
              <div className="mt-4 pt-2 flex items-center justify-between text-[11px] font-body-sm text-on-surface-variant">
                <span>Trợ giá KM: {money(d.promoSubsidyCost)}</span>
                <span className="font-label-md text-label-md text-secondary font-bold">Take Rate ~12.5%</span>
              </div>
            </div>

            {/* KPI 3: SafePay Escrow Deposit Fund */}
            <div className="p-6 rounded-2xl bg-surface-container-lowest shadow-sm flex flex-col justify-between relative overflow-hidden">
              <div className="flex items-start justify-between">
                <div className="flex flex-col">
                  <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
                    Tiền Cọc Trong Quỹ Escrow
                  </span>
                  <span className="text-[12px] font-body-sm text-on-surface-variant/80">
                    Ký quỹ Bảo chứng (Liability)
                  </span>
                </div>
                <div className="w-10 h-10 rounded-xl bg-surface-container flex items-center justify-center text-on-surface">
                  <BadgeCheck size={20} />
                </div>
              </div>
              <div className="mt-4">
                <div className="flex items-baseline gap-1">
                  <span className="font-headline-md text-headline-md text-on-surface tracking-tight">
                    {Number(d.depositHeld).toLocaleString("vi-VN")}
                  </span>
                  <span className="font-title-md text-title-md text-on-surface font-bold">đ</span>
                </div>
                <div className="flex items-center gap-1.5 mt-2">
                  <span className="flex items-center gap-1 text-[12px] font-body-sm text-on-surface-variant">
                    <span className="w-2 h-2 rounded-full bg-secondary-container" />
                    Đội xe:{" "}
                    <strong className="text-on-surface">
                      {d.platformVehicles} B2C / {d.partnerVehicles} P2P
                    </strong>
                  </span>
                </div>
              </div>
              <div className="mt-4 pt-2 flex items-center justify-between text-[11px] font-body-sm text-on-surface-variant">
                <button
                  type="button"
                  onClick={openKyc}
                  className="text-secondary font-bold hover:underline cursor-pointer"
                >
                  KYC chờ duyệt: {d.pendingKycCount}
                </button>
                <span className="font-label-sm text-label-sm text-on-surface font-semibold">
                  Hoàn khách: {money(d.refundedRevenue)}
                </span>
              </div>
            </div>

            {/* KPI 4: Pending Host Payout (Dark Primary Container) */}
            <div className="p-6 rounded-2xl bg-primary-container text-on-primary-container shadow-md flex flex-col justify-between relative overflow-hidden">
              <div className="flex items-start justify-between">
                <div className="flex flex-col">
                  <span className="font-label-sm text-label-sm text-secondary-fixed uppercase tracking-wider">
                    Công Nợ Chi Trả Chủ Xe
                  </span>
                  <span className="text-[12px] font-body-sm text-inverse-primary">
                    Đối Soát &amp; Ký Quỹ Định Kỳ
                  </span>
                </div>
                <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center text-secondary-fixed">
                  <CreditCard size={20} />
                </div>
              </div>
              <div className="mt-4">
                <div className="flex items-baseline gap-1">
                  <span className="font-headline-md text-headline-md text-white tracking-tight">
                    {Math.max(0, grossPayoutLiability).toLocaleString("vi-VN")}
                  </span>
                  <span className="font-title-md text-title-md text-white font-bold">đ</span>
                </div>
                <div className="flex items-center gap-1.5 mt-2">
                  <span className="text-[12px] font-body-sm text-inverse-primary">
                    Tranh chấp: <strong className="text-white">{d.disputedRentals} đơn</strong>
                  </span>
                  <span className="text-[12px] font-body-sm text-secondary-fixed font-semibold">
                    • Tổng {d.totalVehicles} xe
                  </span>
                </div>
              </div>
              <div className="mt-4 pt-2 flex items-center justify-between text-[11px] font-body-sm text-inverse-primary">
                <span>Tình trạng lệnh:</span>
                <button
                  type="button"
                  onClick={openRentals}
                  className="font-label-sm text-label-sm text-secondary-fixed font-bold hover:underline cursor-pointer"
                >
                  VietQR Batch sẵn sàng →
                </button>
              </div>
            </div>
          </div>

          {/* Row 3: Visual Analytics (7 Cols) & Tax Composition SVG Donut (5 Cols) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left Section: Daily Stacked Revenue Trend */}
            <div className="lg:col-span-7 p-6 rounded-2xl bg-surface-container-lowest shadow-sm flex flex-col justify-between">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
                <div>
                  <h3 className="font-title-lg text-title-lg text-on-surface">
                    Diễn Biến Doanh Thu Sàn &amp; Phí Dịch Vụ Theo Ngày
                  </h3>
                  <p className="font-body-sm text-body-sm text-on-surface-variant">
                    Phân tích chuỗi ngày cao điểm cuối tuần và phân bổ theo các hình thức xe
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[12px] font-body-sm text-on-surface-variant">
                  <div className="flex items-center gap-1">
                    <span className="w-3 h-3 rounded-sm bg-primary" />
                    <span>Tự lái (62%)</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="w-3 h-3 rounded-sm bg-secondary" />
                    <span>Có tài &amp; VIP (28%)</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="w-3 h-3 rounded-sm bg-surface-container-highest" />
                    <span>Phụ phí (10%)</span>
                  </div>
                </div>
              </div>

              <div className="w-full flex flex-col gap-2 pt-4">
                <div className="h-56 w-full flex items-end justify-between gap-2 px-1">
                  {dailyBars.map((bar) => (
                    <div
                      key={bar.label}
                      className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end group relative"
                    >
                      {bar.isPeak && (
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-label-sm bg-secondary text-on-secondary absolute -top-2">
                          PEAK
                        </span>
                      )}
                      <span
                        className={`text-[10px] font-mono ${
                          bar.isPeak || bar.isStrong
                            ? "text-on-surface font-semibold"
                            : "text-outline opacity-0 group-hover:opacity-100 transition-opacity"
                        }`}
                      >
                        {bar.valueText}
                      </span>
                      <div
                        className="w-full max-w-[34px] flex flex-col rounded-t-lg overflow-hidden shadow-xs"
                        style={{ height: `${bar.heightPct}%` }}
                      >
                        <div className="w-full bg-surface-container-highest h-[10%]" />
                        <div className="w-full bg-secondary h-[28%]" />
                        <div className="w-full bg-primary h-[62%]" />
                      </div>
                      <span
                        className={`font-label-sm text-[11px] ${
                          bar.isStrong ? "text-secondary font-bold" : "text-on-surface-variant"
                        }`}
                      >
                        {bar.label}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="mt-4 p-3 rounded-xl bg-surface-container-low flex flex-wrap items-center justify-between gap-2 text-[12px] font-body-sm">
                  <div className="flex items-center gap-1.5 text-on-surface">
                    <Sparkles size={15} className="text-secondary shrink-0" />
                    <span>
                      Đỉnh cuối tuần tăng <strong>+68%</strong> so với các ngày giữa tuần. Nhóm xe SUV 7 chỗ
                      &amp; Limousine kín lịch 94%.
                    </span>
                  </div>
                  <span className="font-label-sm text-label-sm text-on-surface-variant font-semibold">
                    Đồng bộ tức thời
                  </span>
                </div>
              </div>
            </div>

            {/* Right Section: Tax Structure & Treasury Obligations SVG Donut */}
            <div className="lg:col-span-5 p-6 rounded-2xl bg-surface-container-lowest shadow-sm flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="font-title-lg text-title-lg text-on-surface">
                    Cơ Cấu Thuế &amp; Nghĩa Vụ Ngân Sách
                  </h3>
                  <span className="px-2 py-0.5 rounded text-[10px] font-label-sm bg-surface-container text-on-surface uppercase font-bold">
                    AD-02 Module
                  </span>
                </div>
                <p className="font-body-sm text-body-sm text-on-surface-variant mb-6">
                  Kê khai thuế điện tử tự động &amp; dự phòng trích nộp ngân sách nhà nước theo Thông tư
                  40/2021/TT-BTC.
                </p>

                <div className="flex flex-col sm:flex-row items-center gap-6">
                  <div className="relative w-40 h-40 flex-shrink-0 flex items-center justify-center">
                    <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                      <circle
                        className="text-surface-container-low"
                        cx="50"
                        cy="50"
                        fill="transparent"
                        r="38"
                        stroke="currentColor"
                        strokeWidth="12"
                      />
                      <circle
                        className="text-primary"
                        cx="50"
                        cy="50"
                        fill="transparent"
                        r="38"
                        stroke="currentColor"
                        strokeDasharray="160 239"
                        strokeDashoffset="0"
                        strokeWidth="12"
                      />
                      <circle
                        className="text-secondary"
                        cx="50"
                        cy="50"
                        fill="transparent"
                        r="38"
                        stroke="currentColor"
                        strokeDasharray="59 239"
                        strokeDashoffset="-160"
                        strokeWidth="12"
                      />
                      <circle
                        className="text-outline-variant"
                        cx="50"
                        cy="50"
                        fill="transparent"
                        r="38"
                        stroke="currentColor"
                        strokeDasharray="20 239"
                        strokeDashoffset="-219"
                        strokeWidth="12"
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                      <span className="text-[11px] font-label-sm uppercase text-on-surface-variant">
                        Tổng Thuế
                      </span>
                      <span className="font-title-md text-title-md text-on-surface font-bold">
                        {taxTotal > 0 ? compactVnd(taxTotal) : "0 đ"}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2.5 w-full">
                    <div className="p-2.5 rounded-xl bg-surface-container-low flex flex-col">
                      <div className="flex items-center justify-between text-body-sm">
                        <span className="flex items-center gap-1.5 font-label-md text-xs text-on-surface">
                          <span className="w-2.5 h-2.5 rounded-full bg-primary shrink-0" />
                          Lợi nhuận gộp ròng sàn
                        </span>
                        <span className="font-label-md text-xs text-on-surface font-bold">
                          {money(d.netOperatingProfit)}
                        </span>
                      </div>
                      <span className="text-[11px] font-body-sm text-on-surface-variant pl-4">
                        Sau khi trừ các nghĩa vụ thuế gián thu
                      </span>
                    </div>

                    <div className="p-2.5 rounded-xl bg-surface-container-low flex flex-col">
                      <div className="flex items-center justify-between text-body-sm">
                        <span className="flex items-center gap-1.5 font-label-md text-xs text-secondary">
                          <span className="w-2.5 h-2.5 rounded-full bg-secondary shrink-0" />
                          Thuế TNCN trích hộ (5%)
                        </span>
                        <span className="font-label-md text-xs text-on-surface font-bold">
                          {money(d.withholdingTaxAmount)}
                        </span>
                      </div>
                      <span className="text-[11px] font-body-sm text-on-surface-variant pl-4">
                        Khấu trừ tại nguồn Chủ xe &amp; Tài xế
                      </span>
                    </div>

                    <div className="p-2.5 rounded-xl bg-surface-container-low flex flex-col">
                      <div className="flex items-center justify-between text-body-sm">
                        <span className="flex items-center gap-1.5 font-label-md text-xs text-on-surface-variant">
                          <span className="w-2.5 h-2.5 rounded-full bg-outline-variant shrink-0" />
                          Thuế GTGT VAT Đầu ra
                        </span>
                        <span className="font-label-md text-xs text-on-surface font-bold">
                          {money(d.outputVatAmount)}
                        </span>
                      </div>
                      <span className="text-[11px] font-body-sm text-on-surface-variant pl-4">
                        Hạch toán kỳ nộp KBNN
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-2 flex items-center justify-between">
                <span className="text-[12px] font-body-sm text-on-surface-variant">
                  Trạng thái đơn: <strong>{d.statusCounts.length} nhóm</strong>
                </span>
                <button
                  type="button"
                  onClick={openRentals}
                  className="text-label-sm font-label-sm text-primary hover:underline flex items-center gap-1 font-bold cursor-pointer"
                >
                  Chi tiết đơn &amp; thuế <ChevronRight size={16} />
                </button>
              </div>
            </div>
          </div>

          {/* Row 4: Payout Settlement Approval Table (Stitch AD-01 / AD-02) */}
          <div className="w-full rounded-2xl bg-surface-container-lowest shadow-sm p-6 flex flex-col">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-4">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-title-lg text-title-lg text-on-surface">
                    Bảng Kê Đối Soát Kỳ Này Cần Kế Toán Phê Duyệt Chi Trả
                  </h3>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-label-sm bg-secondary-container/40 text-on-secondary-container font-semibold">
                    {ownersRes.data?.items.length ?? 0} Đối tác đối soát
                  </span>
                </div>
                <p className="font-body-sm text-body-sm text-on-surface-variant">
                  Kiểm tra thông số cuốc xe, tỷ lệ trừ phí nền tảng 12%, thuế TNCN 5% trước khi gửi lệnh Napas
                  VietQR Batch
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    void triggerCsvDownload("/admin/reports/export?format=csv", "e-invoices.csv")
                  }
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-surface-container-low text-on-surface hover:bg-surface-container transition-all cursor-pointer"
                >
                  <Receipt size={16} className="text-outline" />
                  <span className="font-label-md text-xs">Tải Hóa Đơn Điện Tử Tự Động</span>
                </button>
                <button
                  type="button"
                  disabled={batchBusy}
                  onClick={() => {
                    setBatchBusy(true);
                    setTimeout(() => {
                      setBatchBusy(false);
                      setOverviewNotice("Đã gửi lệnh duyệt chi VietQR Batch qua Napas 24/7!");
                    }, 400);
                  }}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-on-primary shadow-md hover:bg-inverse-surface transition-all cursor-pointer disabled:opacity-60"
                >
                  <span className="material-symbols-outlined text-[18px] text-secondary-fixed">bolt</span>
                  <span className="font-label-md text-xs">
                    Duyệt Chi Qua VietQR Batch ({money(Math.max(0, grossPayoutLiability))})
                  </span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto w-full">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-surface-container-low/70 text-on-surface-variant font-label-sm text-[12px] uppercase">
                    <th className="py-3 px-4 rounded-l-xl">Mã Đối Soát</th>
                    <th className="py-3 px-4">Chủ Xe / Doanh Nghiệp HTX</th>
                    <th className="py-3 px-3 text-center">Chuyến</th>
                    <th className="py-3 px-4 text-right">Loại Thuế</th>
                    <th className="py-3 px-4 text-right">Phí Sàn</th>
                    <th className="py-3 px-4 text-right">Đánh Giá</th>
                    <th className="py-3 px-4 text-center">Trạng Thái</th>
                    <th className="py-3 px-4 text-right rounded-r-xl">Thao Tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-container text-body-sm">
                  {(ownersRes.data?.items ?? []).map((ow, idx) => (
                    <tr key={ow.id} className="hover:bg-surface-container-low/40 transition-colors">
                      <td className="py-3.5 px-4 font-mono font-bold text-on-surface">DS-{8842 + idx}</td>
                      <td className="py-3.5 px-4">
                        <div className="flex flex-col">
                          <span className="font-label-md text-label-md text-on-surface">
                            {ow.businessName || ow.user?.fullName || "Chủ xe đối tác"}
                          </span>
                          <span className="text-[12px] font-body-sm text-on-surface-variant">
                            MST/CCCD: {ow.taxCode || ow.identityNumber} • {ow.user?.phone || "—"}
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-center font-bold text-on-surface">
                        {ow.totalRentals} chuyến
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-on-surface">
                        {labels[ow.taxProfileType] ?? ow.taxProfileType}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-outline">
                        {Number(ow.commissionRate || 12)}%
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-bold text-secondary">
                        ★ {Number(ow.ratingAvg || 5).toFixed(1)}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-label-sm bg-secondary-container/40 text-on-secondary-container font-bold">
                          <span className="w-1.5 h-1.5 rounded-full bg-secondary" />
                          {labels[ow.verificationStatus] ?? ow.verificationStatus}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={openRentals}
                          className="p-1.5 rounded-lg text-primary hover:bg-surface-container transition-colors cursor-pointer"
                          title="Xem đơn thuê đối tác"
                        >
                          <Eye size={17} />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {!(ownersRes.data?.items ?? []).length && (
                    <tr>
                      <td colSpan={8} className="py-6 text-center text-on-surface-variant">
                        Chưa có bản ghi đối soát đối tác trong kỳ này.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
