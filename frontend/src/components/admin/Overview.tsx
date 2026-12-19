import { useState } from "react";
import {
  BadgeCheck,
  ChevronRight,
  CreditCard,
  Download,
  Eye,
  Landmark,
  RefreshCw,
  Wallet
} from "lucide-react";

import { Feedback } from "../LiveUI";

import { ApiRequestError, downloadFile } from "../../services/api";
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
  const [month, setMonth] = useState(() => new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 7));
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; text: string } | null>(null);
  const d = resource.data;

  const dailyBars = (() => {
    const raw = d?.dailyFinancials?.slice(-7) ?? [];
    if (raw.length > 0) {
      const maxGmv = Math.max(...raw.map((r) => Math.max(Number(r.gmv || 0), 1)));
      return raw.map((item, idx) => {
        const gmvVal = Number(item.gmv || 0);
        const pct = Math.max(0, Math.min(98, Math.round((gmvVal / maxGmv) * 95)));
        return {
          label: item.day.slice(5).split("-").reverse().join("/"),
          valueText: gmvVal > 0 ? compactVnd(gmvVal) : "0 đ",
          heightPct: pct,
          isPeak: gmvVal === maxGmv && gmvVal > 0,
          isStrong: idx >= raw.length - 3
        };
      });
    }
    return [];
  })();

  const taxTotal = Number(d?.outputVatAmount ?? 0) + Number(d?.withholdingTaxAmount ?? 0);
  const vatArc = taxTotal ? (239 * Number(d?.outputVatAmount)) / taxTotal : 0;
  async function triggerCsvDownload() {
    if (busy || !month) return;
    setBusy(true);
    setNotice(null);
    try {
      const { blob, filename } = await downloadFile(
        "/admin/reports/finance.csv?" + new URLSearchParams({ period: "month", date: month })
      );
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      link.click();
      URL.revokeObjectURL(url);
      setNotice({
        error: false,
        text: "Đã tải báo cáo tài chính tháng " + month.split("-").reverse().join("/") + " xuống máy."
      });
    } catch (err) {
      const status = err instanceof ApiRequestError ? err.status : 0;
      const text =
        status === 403
          ? "Bạn không có quyền xuất báo cáo tài chính."
          : status === 401
            ? "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại."
            : status === 422
              ? "Tháng báo cáo không hợp lệ. Vui lòng chọn lại."
              : status === 404
                ? "Chức năng xuất báo cáo hiện chưa khả dụng. Vui lòng thử lại sau."
                : "Không thể tải báo cáo. Vui lòng kiểm tra kết nối và thử lại.";
      setNotice({ error: true, text });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Row 1: Command Bar & Export Actions (Stitch AD-01 / AD-02) */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="font-headline-sm text-xl font-bold text-on-surface">Tổng quan tài chính</h2>
          </div>
          <p className="font-body-sm text-body-sm text-on-surface-variant">
            Số liệu toàn hệ thống từ trước đến nay. Chọn tháng để tải báo cáo chi tiết.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="text-sm">
            Tháng xuất báo cáo{" "}
            <input
              className="rounded-xl p-2 bg-surface-container-low"
              type="month"
              value={month}
              disabled={busy}
              onChange={(e) => {
                setMonth(e.target.value);
                setNotice(null);
              }}
            />
          </label>
          <button
            type="button"
            disabled={busy || !month}
            onClick={() => void triggerCsvDownload()}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-surface-container-lowest text-on-surface shadow-sm hover:shadow-md transition-all cursor-pointer"
          >
            <Download size={16} className="text-outline" />
            <span>{busy ? "Đang tải báo cáo…" : "Xuất báo cáo tài chính (CSV)"}</span>
          </button>
          <button
            type="button"
            className="flex items-center gap-2 rounded-xl bg-primary text-on-primary px-4 py-2"
            onClick={() => {
              setNotice(null);
              void resource.reload();
              void ownersRes.reload();
            }}
          >
            <RefreshCw size={16} />
            Làm mới số liệu
          </button>
        </div>
      </div>
      {notice && (
        <p
          role={notice.error ? "alert" : "status"}
          className={notice.error ? "error-line" : "inline-success"}
        >
          {notice.text}
        </p>
      )}
      <Feedback error={resource.error} loading={resource.loading && !d} />

      {d && (
        <>
          {/* Row 2: 4 Comprehensive Financial KPI Cards (3 White + 1 Dark Primary-Container) */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {/* KPI 1: Các đơn đã hoàn tất */}
            <div className="p-6 rounded-2xl bg-surface-container-lowest shadow-sm flex flex-col justify-between relative overflow-hidden">
              <div className="flex items-start justify-between">
                <div className="flex flex-col">
                  <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
                    Tổng giá trị đơn thuê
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
                    Doanh thu thuần
                  </span>
                  <span className="text-[12px] font-body-sm text-on-surface-variant/80">
                    Doanh thu sau thuế GTGT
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
              </div>
            </div>

            {/* KPI 3: SafePay Escrow Deposit Fund */}
            <div className="p-6 rounded-2xl bg-surface-container-lowest shadow-sm flex flex-col justify-between relative overflow-hidden">
              <div className="flex items-start justify-between">
                <div className="flex flex-col">
                  <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
                    Tiền cọc đang giữ
                  </span>
                  <span className="text-[12px] font-body-sm text-on-surface-variant/80">
                    Tiền cọc chưa hoàn trả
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
                      {d.platformVehicles} xe công ty / {d.partnerVehicles} xe đối tác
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
                  Hồ sơ chờ duyệt: {d.pendingKycCount}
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
                    Doanh thu gộp
                  </span>
                  <span className="text-[12px] font-body-sm text-inverse-primary">
                    Phần doanh thu của nền tảng
                  </span>
                </div>
                <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center text-secondary-fixed">
                  <CreditCard size={20} />
                </div>
              </div>
              <div className="mt-4">
                <div className="flex items-baseline gap-1">
                  <span className="font-headline-md text-headline-md text-white tracking-tight">
                    {Number(d.platformGrossRevenue).toLocaleString("vi-VN")}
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
                <button
                  type="button"
                  onClick={openRentals}
                  className="font-label-sm text-label-sm text-secondary-fixed font-bold hover:underline cursor-pointer"
                >
                  Xem đơn thuê →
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
                    Giá trị đơn thuê trong 7 ngày qua
                  </h3>
                  <p className="font-body-sm text-body-sm text-on-surface-variant">
                    Tính theo ngày hoàn tất đơn thuê
                  </p>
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
                          Cao nhất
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
                        <div className="w-full bg-primary h-full" />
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

                <p className="mt-4 text-sm">
                  Tổng giá trị trong 7 ngày:{" "}
                  <strong>{money(d.dailyFinancials.reduce((sum, r) => sum + Number(r.gmv), 0))}</strong>
                </p>
              </div>
            </div>

            {/* Right Section: Tax Structure & Treasury Obligations SVG Donut */}
            <div className="lg:col-span-5 p-6 rounded-2xl bg-surface-container-lowest shadow-sm flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="font-title-lg text-title-lg text-on-surface">Thuế và lợi nhuận</h3>
                </div>
                <p className="font-body-sm text-body-sm text-on-surface-variant mb-6">
                  Tổng thuế gồm thuế giá trị gia tăng đầu ra và thuế khấu trừ hộ.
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
                        strokeDasharray={vatArc + " 239"}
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
                        strokeDasharray={(taxTotal ? 239 - vatArc : 0) + " 239"}
                        strokeDashoffset={-vatArc}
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
                          Lợi nhuận sau chi phí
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
                          Thuế thu nhập cá nhân khấu trừ hộ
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
                          Thuế giá trị gia tăng (VAT) đầu ra
                        </span>
                        <span className="font-label-md text-xs text-on-surface font-bold">
                          {money(d.outputVatAmount)}
                        </span>
                      </div>
                      <span className="text-[11px] font-body-sm text-on-surface-variant pl-4">
                        Tổng thuế trên các đơn đã hoàn tất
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
                  <h3 className="font-title-lg text-title-lg text-on-surface">Danh sách chủ xe đối tác</h3>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-label-sm bg-secondary-container/40 text-on-secondary-container font-semibold">
                    {ownersRes.data?.items.length ?? 0} đối tác
                  </span>
                </div>
                <p className="text-sm">Thông tin từ hồ sơ chủ xe, hiển thị tối đa 6 đối tác.</p>
              </div>
            </div>

            <div className="overflow-x-auto w-full">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-surface-container-low/70 text-on-surface-variant font-label-sm text-[12px] uppercase">
                    <th className="py-3 px-4 rounded-l-xl">STT</th>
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
                      <td className="py-3.5 px-4 font-mono font-bold text-on-surface">{idx + 1}</td>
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
                        {(Number(ow.commissionRate ?? 0) * 100).toLocaleString("vi-VN")}%
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-bold text-secondary">
                        {Number(ow.ratingAvg) > 0 ? "★ " + Number(ow.ratingAvg).toFixed(1) : "Chưa có"}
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
                        Chưa có chủ xe đối tác.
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
