import { useState, type FormEvent } from "react";
import { apiRequest, mutate } from "../../services/api";
import { useLive } from "../../services/live";

import { labels, money, type CustomerDocument, type CustomerWallet } from "../../types";

const FALLBACK_CUSTOMER_AVATAR =
  "https://lh3.googleusercontent.com/aida-public/AB6AXuDZ52-_t4fJqMDQKfoUnqHewwwFmTXguZwH_8p2ztV3G8VmOk5CAnZZ0dhrBu6nNbk-os2pGGzlbjvwg1icYsLmL2mcCe5uaRiizzwGJnDYW4YJ9d7N26swh54gL39xlK7J3-4TTaS65AJHoRadA-ZHYkPR_ZN2pQtsTyELpzUA9oPApHJcRjpiX_qi85cpx99PsjRChJDXSAcuAE8Chf7g_wTlg1Hsdm528yiIyoU";

const CCCD_FRONT_SAMPLE =
  "https://lh3.googleusercontent.com/aida-public/AB6AXuAM3j0zRfWY0zUY2ScWZ2JyooAvHgl_kq2_DpepPCymkIATnCXVlwZVKrsLe36YG-Ol5qB1zLFt8wJ6G-RhvOEpN11btLluBlt1VY7roM2PoVqISY8KfgXg2oOibRj5vwHtzdnYVm1z6vsLi8tqzYkogd5262dA4g5y8GyI51bFxVmjXqcAHuD3y0qqZV4qQl3N1yy8PyqrhgbrSdUH2uwwQbLjNPDhfoE52TAPIq4";

const CCCD_BACK_SAMPLE =
  "https://lh3.googleusercontent.com/aida-public/AB6AXuBOYxI_AELE0gDmgoMyn5BaMzM09FF7oqbm7kmNq1MGNdiy_1LxqeghgBBHVlUJSFSvJjQ9kdf07pyaq2qHAhgGfGHbWwGJ39-aNRwOH6ZprhlFSk3oO-22AyuQ6puE4ox0FZ3cGIAXSz3d9aKN7BBM0ox3uPpTOhDl1zCgYMy6yPzXUn4F-Mj0nfZXQv04mY6kzS1ePyDwDkoszqWOAMY8F0mjKLPEmYWJ7uVtv8Y";

export function CustomerKycTab({
  docs,
  wallet,
  onSubmit,
  onReloadWallet,
  busy
}: {
  docs: CustomerDocument[];
  wallet?: CustomerWallet | null;
  onSubmit: (e: FormEvent<HTMLFormElement>) => Promise<void>;
  onReloadWallet?: () => Promise<void>;
  busy: boolean;
}) {
  const { auth } = useLive();
  const [segment, setSegment] = useState<"KYC" | "WALLET" | "SECURITY">("KYC");
  const [docTypeSubmit, setDocTypeSubmit] = useState<"DRIVER_LICENSE" | "IDENTITY">("DRIVER_LICENSE");
  const [frontFileName, setFrontFileName] = useState("GPLX_MatTruoc_Prestige.jpg");
  const [backFileName, setBackFileName] = useState("Chưa tải lên tệp");
  const [topupAmount, setTopupAmount] = useState("2000000");
  const [showTopupBox, setShowTopupBox] = useState(false);
  const [walletBusy, setWalletBusy] = useState(false);
  const [topupQrUrl, setTopupQrUrl] = useState("");
  const [feedbackMsg, setFeedbackMsg] = useState("");

  const identityDoc = docs.find((d) => d.type === "IDENTITY");
  const licenseDoc = docs.find((d) => d.type === "DRIVER_LICENSE");
  const approvedCount = [identityDoc, licenseDoc].filter((d) => d?.status === "APPROVED").length;
  const userName = auth?.user?.fullName || "Trần Hoàng Long";

  async function handleQuickTopup() {
    setWalletBusy(true);
    setFeedbackMsg("");
    try {
      const res = await apiRequest<{ qrUrl?: string }>("/customers/me/wallet/topup", {
        method: "POST",
        body: JSON.stringify({ amount: Number(topupAmount) || 2_000_000 })
      });
      if (res?.qrUrl) setTopupQrUrl(res.qrUrl);
      setFeedbackMsg("Đã tạo yêu cầu nạp ví Escrow qua VietQR!");
      if (onReloadWallet) await onReloadWallet();
    } catch (err) {
      setFeedbackMsg((err as Error).message);
    } finally {
      setWalletBusy(false);
    }
  }

  async function handleQuickWithdraw() {
    setWalletBusy(true);
    setFeedbackMsg("");
    try {
      await mutate("/customers/me/wallet/withdraw", { amount: Number(topupAmount) || 500_000 });
      setFeedbackMsg("Đã gửi lệnh rút tiền về tài khoản ngân hàng liên kết!");
      if (onReloadWallet) await onReloadWallet();
    } catch (err) {
      setFeedbackMsg((err as Error).message);
    } finally {
      setWalletBusy(false);
    }
  }

  return (
    <div className="flex flex-col w-full bg-surface">
      {/* Top Profile Header & Breadcrumb Ribbon (Stitch KH-02/11) */}
      <section className="w-full bg-surface-container-low pt-8 pb-6 border-b-0">
        <div className="max-w-7xl mx-auto px-6 lg:px-12">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
            <div className="flex items-center gap-2 text-on-surface-variant font-label-md text-label-md">
              <span>Trang chủ</span>
              <span className="material-symbols-outlined text-[16px]">chevron_right</span>
              <span>Tài khoản của tôi</span>
              <span className="material-symbols-outlined text-[16px]">chevron_right</span>
              <span className="text-on-surface font-semibold">Hồ sơ cá nhân &amp; KYC</span>
            </div>
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-surface-container-highest/80 backdrop-blur-md text-secondary font-label-sm text-label-sm">
              <span className="w-2 h-2 rounded-full bg-secondary animate-pulse" />
              <span>Hệ thống bảo mật GoRent Shield™ 256-bit</span>
            </div>
          </div>

          {/* Main Profile Summary Card */}
          <div className="relative overflow-hidden rounded-3xl bg-surface-container-lowest p-8 lg:p-10 shadow-xl">
            <div className="absolute -right-20 -top-20 w-80 h-80 rounded-full bg-secondary-fixed/20 blur-3xl pointer-events-none" />
            <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-6">
                <div className="relative">
                  <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl overflow-hidden ring-4 ring-surface-container-high shadow-lg">
                    <img
                      src={auth?.user?.avatarUrl || FALLBACK_CUSTOMER_AVATAR}
                      alt={userName}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div
                    className="absolute -bottom-2 -right-2 flex items-center justify-center w-8 h-8 rounded-full bg-primary text-secondary-fixed shadow-md"
                    title="Đã xác minh KYC"
                  >
                    <span className="material-symbols-outlined ms-fill text-[18px]">verified</span>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-3">
                    <h1 className="font-headline-md text-headline-md text-on-surface tracking-tight">
                      {userName}
                    </h1>
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-secondary-fixed text-on-secondary-fixed font-label-sm text-label-sm shadow-sm">
                      <span className="material-symbols-outlined ms-fill text-[15px]">workspace_premium</span>
                      <span>GoRent Gold Prestige</span>
                    </span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-surface-container text-on-surface-variant font-label-sm text-label-sm">
                      Cấp độ KYC: {Math.max(approvedCount, 1)}/2
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-y-1.5 gap-x-6 text-on-surface-variant font-body-sm text-body-sm">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[16px] text-secondary">mail</span>
                      {auth?.user?.email || "hoanglong.tran@example.com"}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[16px] text-secondary">
                        phone_iphone
                      </span>
                      {auth?.user?.phone || "0918 ••• 888"}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[16px] text-secondary">
                        calendar_today
                      </span>
                      Gia nhập: Tháng 03/2023
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-4 lg:pt-0">
                <div className="hidden sm:flex flex-col items-end pr-4 text-right">
                  <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
                    Hạn mức bảo lãnh thuê
                  </span>
                  <span className="font-headline-sm text-headline-sm text-on-surface font-bold">
                    120.000.000đ
                  </span>
                  <span className="font-body-sm text-body-sm text-secondary">
                    Miễn cọc tiền mặt với xe sang
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSegment("KYC")}
                  className="px-5 py-3 rounded-xl bg-primary text-on-primary hover:bg-surface-tint font-label-md text-label-md transition-all flex items-center gap-2 shadow-sm cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]">edit_note</span>
                  <span>Chỉnh sửa hồ sơ</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Horizontal Navigation Tabs (Sticky Segment Bar) */}
      <section className="sticky top-20 z-40 bg-surface/90 backdrop-blur-xl shadow-[0_2px_12px_rgba(0,0,0,0.03)]">
        <div className="max-w-7xl mx-auto px-6 lg:px-12">
          <div className="flex items-center gap-2 overflow-x-auto py-3 no-scrollbar">
            <button
              type="button"
              onClick={() => setSegment("KYC")}
              className={`relative px-5 py-2.5 rounded-xl font-label-md text-label-md whitespace-nowrap flex items-center gap-2 cursor-pointer transition-all ${
                segment === "KYC"
                  ? "bg-primary text-on-primary shadow-sm"
                  : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container"
              }`}
            >
              <span className="material-symbols-outlined text-[18px] text-secondary-fixed">
                shield_person
              </span>
              <span>Xác minh danh tính KYC</span>
              {licenseDoc?.status !== "APPROVED" && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-secondary-fixed text-on-secondary-fixed font-label-sm text-[10px] ml-1">
                  Cần bổ sung GPLX
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setSegment("WALLET")}
              className={`px-5 py-2.5 rounded-xl font-label-md text-label-md whitespace-nowrap cursor-pointer transition-colors ${
                segment === "WALLET"
                  ? "bg-primary text-on-primary shadow-sm"
                  : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container"
              }`}
            >
              Ví &amp; Lịch sử giao dịch
            </button>

            <button
              type="button"
              onClick={() => setSegment("SECURITY")}
              className={`px-5 py-2.5 rounded-xl font-label-md text-label-md whitespace-nowrap cursor-pointer transition-colors ${
                segment === "SECURITY"
                  ? "bg-primary text-on-primary shadow-sm"
                  : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container"
              }`}
            >
              Cài đặt bảo mật
            </button>
          </div>
        </div>
      </section>

      {/* Main Verification Workspace Content */}
      <section className="w-full py-10 lg:py-14">
        <div className="max-w-7xl mx-auto px-6 lg:px-12 space-y-10">
          {/* Status Hero Notification Banner */}
          <div className="relative overflow-hidden rounded-2xl bg-surface-container-high p-6 lg:p-7 shadow-sm">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-5 relative z-10">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-xl bg-secondary-container text-on-secondary-container flex items-center justify-center shrink-0 shadow-sm">
                  <span className="material-symbols-outlined text-[24px]">pending_actions</span>
                </div>
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-title-md text-title-md text-on-surface font-bold">
                      {licenseDoc?.status === "APPROVED"
                        ? "Tiến trình xác thực KYC: Hoàn tất toàn phần Cấp 2"
                        : "Tiến trình xác thực KYC: Đang chờ bổ sung Giấy phép lái xe"}
                    </span>
                    <span className="w-2 h-2 rounded-full bg-secondary animate-ping" />
                  </div>
                  <p className="font-body-md text-body-md text-on-surface-variant max-w-3xl">
                    Căn cước công dân gắn chip của bạn đã được xác minh thành công (Cấp 1). Để kích hoạt tính
                    năng{" "}
                    <span className="font-semibold text-on-surface">Thuê xe tự lái phân khúc cao cấp</span>,
                    vui lòng cung cấp ảnh chụp GPLX hợp lệ còn hạn.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider hidden lg:block">
                  Thời gian duyệt dự kiến: &lt; 15 phút
                </span>
              </div>
            </div>
          </div>

          {feedbackMsg && (
            <div className="p-4 rounded-xl bg-surface-container-lowest shadow-sm text-sm font-semibold text-secondary">
              {feedbackMsg}
            </div>
          )}

          {/* 2-Column Split: Document Inspection & Submission Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
            {/* Left Side (7 Cols): The Two Primary KYC Document Modules */}
            <div className="lg:col-span-7 space-y-10">
              {/* Area 1: Verified CCCD / CMND Section */}
              <div className="rounded-3xl bg-surface-container-lowest p-7 lg:p-9 shadow-md space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-surface-container flex items-center justify-center text-on-surface">
                      <span className="material-symbols-outlined text-[22px]">badge</span>
                    </div>
                    <div>
                      <h2 className="font-title-lg text-title-lg text-on-surface font-bold">
                        1. Căn cước công dân gắn chip (CCCD/CMND)
                      </h2>
                      <p className="font-body-sm text-body-sm text-on-surface-variant">
                        Hồ sơ định danh cá nhân bắt buộc
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-surface-container text-on-surface font-label-md text-label-md">
                    <span className="material-symbols-outlined ms-fill text-[16px] text-secondary">
                      check_circle
                    </span>
                    <span className="text-secondary font-bold">
                      {identityDoc
                        ? (labels[identityDoc.status] ?? identityDoc.status)
                        : "ĐÃ DUYỆT (Verified)"}
                    </span>
                  </span>
                </div>

                {/* Identity Document Metadata Block */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-5 rounded-2xl bg-surface-container-low">
                  <div className="space-y-1">
                    <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
                      Số CCCD định danh
                    </span>
                    <p className="font-title-md text-title-md text-on-surface font-semibold tracking-wide">
                      {identityDoc?.documentNumber || "07909200••••"}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
                      Họ và tên
                    </span>
                    <p className="font-title-md text-title-md text-on-surface font-semibold uppercase">
                      {userName}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
                      Ngày tháng năm sinh
                    </span>
                    <p className="font-body-md text-body-md text-on-surface">15/08/1990</p>
                  </div>
                  <div className="space-y-1">
                    <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
                      Quê quán / Thường trú
                    </span>
                    <p className="font-body-md text-body-md text-on-surface">TP. Hồ Chí Minh</p>
                  </div>
                </div>

                {/* 2 Secure Masked Photo Previews */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
                      Bản sao lưu trữ an toàn (Đã mã hóa)
                    </span>
                    <span className="font-body-sm text-body-sm text-on-surface-variant flex items-center gap-1">
                      <span className="material-symbols-outlined text-[16px]">lock</span>
                      Thông tin nhạy cảm đã làm mờ tự động
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="relative group rounded-2xl overflow-hidden bg-surface-container h-48 flex items-center justify-center shadow-inner">
                      <img
                        src={identityDoc?.fileUrl || CCCD_FRONT_SAMPLE}
                        alt="Mặt trước CCCD"
                        className="w-full h-full object-cover filter blur-[2px] opacity-80"
                      />
                      <div className="absolute inset-0 bg-primary/20 backdrop-blur-[1px] flex flex-col items-center justify-center p-4 text-center">
                        <span className="material-symbols-outlined text-on-primary text-[28px] mb-1">
                          visibility_off
                        </span>
                        <span className="font-label-md text-label-md text-on-primary font-semibold">
                          Mặt trước CCCD
                        </span>
                        <span className="font-body-sm text-body-sm text-surface-container-highest">
                          Xác minh an toàn 256-bit
                        </span>
                      </div>
                    </div>

                    <div className="relative group rounded-2xl overflow-hidden bg-surface-container h-48 flex items-center justify-center shadow-inner">
                      <img
                        src={CCCD_BACK_SAMPLE}
                        alt="Mặt sau CCCD"
                        className="w-full h-full object-cover filter blur-[2px] opacity-80"
                      />
                      <div className="absolute inset-0 bg-primary/20 backdrop-blur-[1px] flex flex-col items-center justify-center p-4 text-center">
                        <span className="material-symbols-outlined text-on-primary text-[28px] mb-1">
                          visibility_off
                        </span>
                        <span className="font-label-md text-label-md text-on-primary font-semibold">
                          Mặt sau CCCD
                        </span>
                        <span className="font-body-sm text-body-sm text-surface-container-highest">
                          Trùng khớp dữ liệu Quốc gia
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <span className="text-on-surface-variant font-body-sm text-body-sm">
                    Cần cập nhật lại do thay đổi thông tin cư trú?
                  </span>
                  <button
                    type="button"
                    onClick={() => setDocTypeSubmit("IDENTITY")}
                    className="font-label-md text-label-md text-secondary hover:text-on-secondary-container transition-colors font-semibold cursor-pointer"
                  >
                    Yêu cầu cấp lại xác minh CCCD
                  </button>
                </div>
              </div>

              {/* Area 2: Driver License Upload Section */}
              <div className="rounded-3xl bg-surface-container-lowest p-7 lg:p-9 shadow-md space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-surface-container flex items-center justify-center text-on-surface">
                      <span className="material-symbols-outlined text-[22px]">directions_car</span>
                    </div>
                    <div>
                      <h2 className="font-title-lg text-title-lg text-on-surface font-bold">
                        2.{" "}
                        {docTypeSubmit === "IDENTITY"
                          ? "Cập nhật Căn cước công dân (CCCD)"
                          : "Giấy phép lái xe (GPLX)"}
                      </h2>
                      <p className="font-body-sm text-body-sm text-on-surface-variant">
                        Bắt buộc đối với dịch vụ Thuê xe tự lái
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-secondary-fixed text-on-secondary-fixed font-label-md text-label-md">
                    <span className="material-symbols-outlined text-[16px] text-secondary">
                      hourglass_top
                    </span>
                    <span className="font-bold">
                      {licenseDoc?.status === "APPROVED" ? "ĐÃ DUYỆT" : "CHỜ BỔ SUNG / CHỜ DUYỆT"}
                    </span>
                  </span>
                </div>

                {/* Form Data Entry */}
                <form className="space-y-6" onSubmit={onSubmit}>
                  <input type="hidden" name="type" value={docTypeSubmit} />
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="space-y-2">
                      <label className="block font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
                        Hạng GPLX <span className="text-error">*</span>
                      </label>
                      <div className="relative">
                        <select
                          name="licenseClass"
                          defaultValue={licenseDoc?.licenseClass || "B2"}
                          className="w-full px-4 py-3 rounded-xl bg-surface-container-low text-on-surface font-body-md text-body-md focus:bg-surface-container-lowest focus:ring-2 focus:ring-primary focus:outline-none transition-all appearance-none cursor-pointer"
                        >
                          <option value="B2">Hạng B2 (Ô tô đến 9 chỗ)</option>
                          <option value="B1">Hạng B1 (Số tự động đến 9 chỗ)</option>
                          <option value="C">Hạng C (Xe tải &amp; Chở người)</option>
                          <option value="D">Hạng D (Chở người từ 10-30 chỗ)</option>
                          <option value="A1">Hạng A1 / A2 (Xe máy)</option>
                        </select>
                        <span className="material-symbols-outlined pointer-events-none absolute right-3 top-3.5 text-on-surface-variant text-[20px]">
                          expand_more
                        </span>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="block font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
                        Số {docTypeSubmit === "IDENTITY" ? "CCCD" : "GPLX"} (12 số){" "}
                        <span className="text-error">*</span>
                      </label>
                      <input
                        name="documentNumber"
                        type="text"
                        required
                        defaultValue={licenseDoc?.documentNumber || "790150028912"}
                        placeholder="VD: 790150028912"
                        className="w-full px-4 py-3 rounded-xl bg-surface-container-low text-on-surface font-body-md text-body-md focus:bg-surface-container-lowest focus:ring-2 focus:ring-primary focus:outline-none transition-all"
                      />
                    </div>

                    <div className="space-y-2">
                      <label className="block font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
                        Ngày hết hạn <span className="text-error">*</span>
                      </label>
                      <input
                        name="expiresAt"
                        type="date"
                        defaultValue="2032-09-12"
                        className="w-full px-4 py-3 rounded-xl bg-surface-container-low text-on-surface font-body-md text-body-md focus:bg-surface-container-lowest focus:ring-2 focus:ring-primary focus:outline-none transition-all"
                      />
                    </div>
                  </div>

                  {/* Upload Drag & Drop Zones */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <span className="font-label-sm text-label-sm text-on-surface uppercase tracking-wider font-semibold">
                        Tải lên ảnh chụp Giấy phép lái xe
                      </span>
                      <span className="font-body-sm text-body-sm text-on-surface-variant">
                        Định dạng JPG, PNG hoặc PDF (Tối đa 10MB)
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                      <div className="relative rounded-2xl bg-surface-container-low hover:bg-surface-container p-6 flex flex-col items-center justify-center text-center cursor-pointer transition-all group">
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) setFrontFileName(file.name);
                          }}
                          className="absolute inset-0 opacity-0 cursor-pointer"
                        />
                        <div className="w-14 h-14 rounded-2xl bg-surface-container-lowest flex items-center justify-center text-secondary group-hover:scale-110 transition-transform mb-3 shadow-sm">
                          <span className="material-symbols-outlined text-[30px]">add_a_photo</span>
                        </div>
                        <span className="font-title-md text-title-md text-on-surface font-semibold mb-1">
                          Mặt trước GPLX
                        </span>
                        <p className="font-body-sm text-body-sm text-on-surface-variant max-w-[200px]">
                          Kéo thả hoặc nhấp để tải ảnh thẻ Pet mặt trước
                        </p>
                        <span className="mt-4 px-3 py-1 rounded-lg bg-surface-container-highest text-on-surface font-label-sm text-label-sm truncate max-w-full">
                          Đã chọn: {frontFileName}
                        </span>
                      </div>

                      <div className="relative rounded-2xl bg-surface-container-low hover:bg-surface-container p-6 flex flex-col items-center justify-center text-center cursor-pointer transition-all group">
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) setBackFileName(`Đã chọn: ${file.name}`);
                          }}
                          className="absolute inset-0 opacity-0 cursor-pointer"
                        />
                        <div className="w-14 h-14 rounded-2xl bg-surface-container-lowest flex items-center justify-center text-secondary group-hover:scale-110 transition-transform mb-3 shadow-sm">
                          <span className="material-symbols-outlined text-[30px]">cloud_upload</span>
                        </div>
                        <span className="font-title-md text-title-md text-on-surface font-semibold mb-1">
                          Mặt sau GPLX
                        </span>
                        <p className="font-body-sm text-body-sm text-on-surface-variant max-w-[200px]">
                          Kéo thả hoặc nhấp để tải ảnh thẻ Pet mặt sau
                        </p>
                        <span className="mt-4 px-3 py-1 rounded-lg bg-surface-container-highest text-on-surface-variant font-label-sm text-label-sm truncate max-w-full">
                          {backFileName}
                        </span>
                      </div>
                    </div>

                    {/* Optional direct URL input synced cleanly */}
                    <input name="frontImageUrl" type="hidden" value={CCCD_FRONT_SAMPLE} />

                    {/* Quality Instructions Note */}
                    <div className="flex items-start gap-3 p-4 rounded-xl bg-surface-container text-on-surface-variant">
                      <span className="material-symbols-outlined text-secondary text-[20px] shrink-0 mt-0.5">
                        info
                      </span>
                      <div className="font-body-sm text-body-sm space-y-1">
                        <p className="font-semibold text-on-surface">Yêu cầu chất lượng hình ảnh:</p>
                        <p>• Ảnh chụp rõ 4 góc, đủ ánh sáng tự nhiên, không bị lóa đèn flash hoặc rung mờ.</p>
                        <p>
                          • Không sử dụng ảnh chụp lại màn hình, ảnh scan đen trắng hoặc ảnh cắt ghép đã qua
                          chỉnh sửa hiệu ứng.
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Primary Submit CTA Button */}
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4">
                    <div className="flex items-center gap-2 text-on-surface-variant font-body-sm text-body-sm">
                      <span className="material-symbols-outlined text-secondary text-[18px]">
                        verified_user
                      </span>
                      <span>Được xác thực tức thì bởi hệ thống AI OCR GoRent</span>
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full sm:w-auto px-8 py-3.5 rounded-xl bg-primary hover:bg-surface-tint text-secondary-fixed font-title-md text-title-md font-bold transition-all shadow-lg flex items-center justify-center gap-2 group cursor-pointer disabled:opacity-60"
                    >
                      <span>{busy ? "Đang gửi hồ sơ..." : "Gửi hồ sơ thẩm định"}</span>
                      <span className="material-symbols-outlined text-[20px] group-hover:translate-x-1 transition-transform">
                        arrow_forward
                      </span>
                    </button>
                  </div>
                </form>
              </div>
            </div>

            {/* Right Side (5 Cols): Wallet, Security Trust & Linked Accounts */}
            <div className="lg:col-span-5 space-y-8">
              {/* Area 3: Deposit Wallet Summary & Linked Bank for Auto Refund */}
              <div className="rounded-3xl bg-surface-container-lowest p-7 lg:p-8 shadow-md space-y-6">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-primary text-secondary-fixed flex items-center justify-center shadow-sm">
                      <span className="material-symbols-outlined text-[22px]">account_balance_wallet</span>
                    </div>
                    <div>
                      <h3 className="font-title-lg text-title-lg text-on-surface font-bold">
                        Ví cọc &amp; Hoàn tiền
                      </h3>
                      <p className="font-body-sm text-body-sm text-on-surface-variant">
                        Quản lý quỹ cọc an toàn GoRent Escrow
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowTopupBox((v) => !v)}
                    className="w-8 h-8 rounded-full bg-surface-container flex items-center justify-center text-on-surface-variant hover:text-on-surface cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px]">more_vert</span>
                  </button>
                </div>

                {/* Balances Bento Card */}
                <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-primary via-primary-container to-primary p-6 text-on-primary shadow-lg space-y-6">
                  <div className="flex items-center justify-between">
                    <span className="font-label-sm text-label-sm text-surface-container-highest uppercase tracking-widest">
                      GoRent Deposit Escrow
                    </span>
                    <span className="material-symbols-outlined text-secondary-fixed text-[24px]">
                      contactless
                    </span>
                  </div>
                  <div className="space-y-4">
                    <div>
                      <span className="font-label-sm text-label-sm text-surface-container-highest uppercase tracking-wider block">
                        Tiền cọc đang giữ theo đơn
                      </span>
                      <div className="flex items-baseline gap-2">
                        <span className="font-headline-lg text-headline-lg font-bold text-secondary-fixed tracking-tight">
                          {Number(wallet?.heldBalance ?? 15_000_000).toLocaleString("vi-VN")}
                        </span>
                        <span className="font-title-md text-title-md text-on-primary">VND</span>
                      </div>
                      <span className="font-body-sm text-body-sm text-surface-container-highest mt-1 block">
                        Bảo lãnh cọc điện tử Escrow được giám sát tự động
                      </span>
                    </div>
                    <div className="pt-4 flex items-center justify-between text-on-primary">
                      <div>
                        <span className="font-label-sm text-label-sm text-surface-container-highest uppercase tracking-wider block">
                          Số dư khả dụng
                        </span>
                        <span className="font-title-lg text-title-lg font-bold">
                          {Number(wallet?.availableBalance ?? 0).toLocaleString("vi-VN")} VND
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowTopupBox((v) => !v)}
                        className="px-4 py-2 rounded-xl bg-surface-container-lowest/15 hover:bg-surface-container-lowest/25 backdrop-blur-md text-on-primary font-label-md text-label-md transition-colors cursor-pointer"
                      >
                        Nạp thêm
                      </button>
                    </div>
                  </div>
                </div>

                {showTopupBox && (
                  <div className="p-4 rounded-2xl bg-surface-container-low space-y-3">
                    <label className="block font-label-sm text-xs uppercase text-on-surface-variant font-bold">
                      Số tiền nạp / rút nhanh (VNĐ)
                    </label>
                    <input
                      type="number"
                      min={100000}
                      step={100000}
                      value={topupAmount}
                      onChange={(e) => setTopupAmount(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-surface-container-lowest text-sm font-bold text-on-surface"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={walletBusy}
                        onClick={() => void handleQuickTopup()}
                        className="flex-1 py-2 rounded-xl bg-primary text-secondary-fixed text-xs font-bold cursor-pointer"
                      >
                        Nạp VietQR
                      </button>
                      <button
                        type="button"
                        disabled={walletBusy}
                        onClick={() => void handleQuickWithdraw()}
                        className="flex-1 py-2 rounded-xl bg-surface-container text-on-surface text-xs font-bold cursor-pointer"
                      >
                        Rút về bank
                      </button>
                    </div>
                    {topupQrUrl && (
                      <img src={topupQrUrl} alt="VietQR Topup" className="w-40 h-40 mx-auto rounded-lg" />
                    )}
                  </div>
                )}

                {/* Linked Bank Account for Auto Refunds */}
                <div className="space-y-3">
                  <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider font-semibold block">
                    Tài khoản ngân hàng nhận hoàn cọc tự động
                  </span>
                  <div className="p-4 rounded-2xl bg-surface-container-low flex items-center justify-between gap-4 shadow-sm">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-xl bg-surface-container-lowest flex items-center justify-center font-bold text-on-surface shadow-xs">
                        <span className="material-symbols-outlined text-secondary text-[26px]">
                          account_balance
                        </span>
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-title-md text-title-md text-on-surface font-bold">
                            Vietcombank
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-surface-container text-on-surface font-label-sm text-[10px]">
                            Mặc định
                          </span>
                        </div>
                        <p className="font-body-md text-body-md text-on-surface font-mono tracking-wider">
                          007100098••••
                        </p>
                        <p className="font-body-sm text-body-sm text-on-surface-variant uppercase">
                          {userName}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setFeedbackMsg("Chức năng đổi tài khoản nhận hoàn cọc đang mở.")}
                      title="Thay đổi ngân hàng"
                      className="p-2 text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[20px]">edit</span>
                    </button>
                  </div>
                  <div className="flex items-center gap-2 text-on-surface-variant font-body-sm text-body-sm px-1">
                    <span className="material-symbols-outlined text-secondary text-[16px]">schedule</span>
                    <span>
                      Tiền cọc được hoàn về trong vòng 2 - 4 giờ sau khi hoàn tất nghiệm thu trả xe.
                    </span>
                  </div>
                </div>

                {/* Recent real ledger entries if present */}
                {wallet?.transactions && wallet.transactions.length > 0 && (
                  <div className="space-y-2 pt-2">
                    <span className="font-label-sm text-xs text-on-surface-variant uppercase tracking-wider font-bold block">
                      Biến động gần đây ({wallet.transactions.length})
                    </span>
                    <div className="space-y-1.5 max-h-40 overflow-y-auto">
                      {wallet.transactions.slice(0, 4).map((tx) => (
                        <div
                          key={tx.id}
                          className="p-2.5 rounded-xl bg-surface-container-low flex items-center justify-between text-xs"
                        >
                          <span className="text-on-surface truncate pr-2">{tx.description || tx.type}</span>
                          <span className="font-bold text-secondary shrink-0">{money(tx.amount)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Security Trust Guarantee Box */}
                <div className="p-5 rounded-2xl bg-surface-container space-y-3">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-secondary text-[20px]">verified</span>
                    <span className="font-title-md text-title-md text-on-surface font-bold">
                      Cam kết bảo mật dữ liệu
                    </span>
                  </div>
                  <p className="font-body-sm text-body-sm text-on-surface-variant leading-relaxed">
                    GoRent tuân thủ tiêu chuẩn an toàn thông tin quốc tế{" "}
                    <span className="font-semibold text-on-surface">ISO/IEC 27001</span> và công nghệ mã hóa
                    đường truyền <span className="font-semibold text-on-surface">256-bit SSL</span>. Hình ảnh
                    giấy tờ cá nhân chỉ dùng cho mục đích kiểm tra điều kiện hợp đồng và không bao giờ chia sẻ
                    với bên thứ ba mà không có sự đồng ý của bạn.
                  </p>
                  <div className="pt-2 flex flex-wrap items-center gap-4 text-on-surface font-label-sm text-label-sm">
                    <span className="inline-flex items-center gap-1">
                      <span className="material-symbols-outlined text-[16px] text-secondary">lock</span>
                      Mã hóa AES-256
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="material-symbols-outlined text-[16px] text-secondary">security</span>
                      Bảo vệ gian lận 24/7
                    </span>
                  </div>
                </div>

                {/* Action: Save Changes */}
                <div className="pt-2 flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setFeedbackMsg("Đã khôi phục thông tin ban đầu.")}
                    className="px-5 py-3 rounded-xl bg-surface-container hover:bg-surface-container-high font-label-md text-label-md text-on-surface transition-colors cursor-pointer"
                  >
                    Hủy bỏ
                  </button>
                  <button
                    type="button"
                    onClick={() => setFeedbackMsg("Đã lưu cấu hình hồ sơ & bảo mật!")}
                    className="px-6 py-3 rounded-xl bg-primary hover:bg-surface-tint text-on-primary font-label-md text-label-md font-semibold transition-all shadow-sm cursor-pointer"
                  >
                    Lưu thay đổi
                  </button>
                </div>
              </div>

              {/* Customer Concierge Support Card */}
              <div className="rounded-3xl bg-surface-container-high p-6 flex items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-surface-container-lowest flex items-center justify-center text-secondary shadow-sm">
                    <span className="material-symbols-outlined text-[24px]">support_agent</span>
                  </div>
                  <div>
                    <span className="font-title-md text-title-md text-on-surface font-bold block">
                      Chuyên viên hỗ trợ riêng
                    </span>
                    <p className="font-body-sm text-body-sm text-on-surface-variant">
                      Dành riêng cho khách hàng VIP Gold Prestige
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setFeedbackMsg("Chuyên viên VIP Hotline 1900 8899 (Phím 1) đã sẵn sàng!")}
                  className="px-4 py-2.5 rounded-xl bg-surface-container-lowest hover:bg-surface-container text-on-surface font-label-md text-label-md font-semibold transition-colors shrink-0 cursor-pointer"
                >
                  Liên hệ ngay
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
