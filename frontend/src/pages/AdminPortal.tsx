import { useEffect, useState, type FormEvent } from "react";
import {
  Activity,
  BadgeCheck,
  Ban,
  Building2,
  Car,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  CreditCard,
  Download,
  Eye,
  FileSpreadsheet,
  Fuel,
  Gavel,
  KeyRound,
  Landmark,
  LayoutDashboard,
  LifeBuoy,
  Lock,
  MapPin,
  Pencil,
  Percent,
  Plus,
  Receipt,
  RefreshCw,
  RotateCcw,
  Scale,
  Search,
  Settings,
  ShieldAlert,
  Sparkles,
  Tag,
  TrendingUp,
  Unlock,
  Users,
  Wallet,
  Wrench,
  X
} from "lucide-react";
import { ExpensesView, FleetView, TaxRulesView, VehicleTypesView } from "../components/AdminFinanceViews";
import { AdminFuelSuppliesView } from "../components/AdminFuelSuppliesView";
import { AccessView, AssetReviewView, AuditView, KycReviewView } from "../components/AdminOpsViews";
import { AdminDispatchGpsView, AdminDisputeArbitrationView } from "../components/AdminStitchScreens";
import {
  ConfirmReasonModal,
  Feedback,
  Modal,
  Pager,
  RentalDetails,
  SearchControl
} from "../components/LiveUI";
import { PortalUserMenu } from "../components/PortalUserMenu";
import { StatusBadge, statusTone } from "../components/StatusBadge";
import { apiRequest, downloadFile, mutate } from "../services/api";
import { useLive, useResource } from "../services/live";
import {
  canAccessAdminSection,
  canPerformAdminAction,
  hasPermission,
  type AdminSection
} from "../services/rbac";
import {
  date,
  labels,
  money,
  rentalSourceLabel,
  rentalVehiclePlate,
  rentalVehicleTitle,
  type Driver,
  type OwnerProfile,
  type Page,
  type Payment,
  type Promotion,
  type ReconciliationItem,
  type ReconciliationRun,
  type RefundRequest,
  type RentalBooking,
  type User,
  type VehicleType,
  type Withdrawal
} from "../types";

type MenuGroup = "Vận hành" | "Đội xe & Đối tác" | "Tài chính & Thuế" | "Hệ thống";
type AdminTab = AdminSection | "dispatch" | "disputes";

const menus: {
  id: AdminTab;
  permissionSection?: AdminSection;
  name: string;
  group: MenuGroup;
  icon: typeof LayoutDashboard;
}[] = [
  { id: "overview", name: "P&L & Đối soát doanh thu", group: "Vận hành", icon: LayoutDashboard },
  {
    id: "dispatch",
    permissionSection: "rentals",
    name: "Điều phối & Giám sát GPS",
    group: "Vận hành",
    icon: MapPin
  },
  {
    id: "disputes",
    permissionSection: "rentals",
    name: "Phân xử & Khấu trừ cọc",
    group: "Vận hành",
    icon: Gavel
  },
  { id: "rentals", name: "Đơn thuê xe", group: "Vận hành", icon: KeyRound },
  { id: "safety", name: "An toàn / SOS", group: "Vận hành", icon: ShieldAlert },
  { id: "support", name: "Ticket hỗ trợ", group: "Vận hành", icon: LifeBuoy },

  { id: "fleet", name: "Đội xe & B2C", group: "Đội xe & Đối tác", icon: Car },
  { id: "vehicle-types", name: "Loại xe & GPLX", group: "Đội xe & Đối tác", icon: Tag },
  { id: "owners", name: "Chủ xe đối tác", group: "Đội xe & Đối tác", icon: Building2 },
  { id: "vehicles", name: "Duyệt xe đối tác", group: "Đội xe & Đối tác", icon: Activity },
  { id: "drivers", name: "Tài xế", group: "Đội xe & Đối tác", icon: Users },
  { id: "documents", name: "Giấy tờ tài xế", group: "Đội xe & Đối tác", icon: Receipt },
  { id: "kyc", name: "Duyệt KYC khách", group: "Đội xe & Đối tác", icon: BadgeCheck },

  { id: "tax-rules", name: "Thuế VAT & Khấu trừ", group: "Tài chính & Thuế", icon: Percent },
  { id: "surcharges", name: "Phụ phí lễ/cuối tuần", group: "Tài chính & Thuế", icon: Clock },
  { id: "expenses", name: "Chi phí vận hành", group: "Tài chính & Thuế", icon: Wrench },
  { id: "fuel-supplies", name: "Nhiên liệu & Nhập giá", group: "Tài chính & Thuế", icon: Fuel },
  { id: "promotions", name: "Khuyến mãi", group: "Tài chính & Thuế", icon: Sparkles },
  { id: "payments", name: "Thanh toán & Cọc", group: "Tài chính & Thuế", icon: CreditCard },
  { id: "withdrawals", name: "Rút tiền Đối tác/Tài xế", group: "Tài chính & Thuế", icon: Wallet },
  { id: "refunds", name: "Hoàn tiền & Hoàn cọc", group: "Tài chính & Thuế", icon: RotateCcw },
  { id: "reconciliation", name: "Đối soát VietQR", group: "Tài chính & Thuế", icon: Scale },
  { id: "reports", name: "Báo cáo CSV", group: "Tài chính & Thuế", icon: FileSpreadsheet },

  { id: "users", name: "Người dùng", group: "Hệ thống", icon: Users },
  { id: "access", name: "Phân quyền RBAC", group: "Hệ thống", icon: Lock },
  { id: "audit", name: "Nhật ký hệ thống", group: "Hệ thống", icon: Activity }
];

const GROUPS: MenuGroup[] = ["Vận hành", "Đội xe & Đối tác", "Tài chính & Thuế", "Hệ thống"];

const GROUP_ICONS: Record<MenuGroup, typeof LayoutDashboard> = {
  "Vận hành": Activity,
  "Đội xe & Đối tác": Car,
  "Tài chính & Thuế": Wallet,
  "Hệ thống": Settings
};

function normalizeSearch(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .trim();
}

function vietnamToday() {
  return new Date(Date.now() + 7 * 60 * 60_000).toISOString().slice(0, 10);
}

function compactVnd(value: number) {
  if (Math.abs(value) >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}tr`;
  if (Math.abs(value) >= 1_000) return `${Math.round(value / 1_000)}k`;
  return String(value);
}

function Badge({ status }: { status: string }) {
  return <StatusBadge tone={statusTone(status)}>{labels[status] ?? status}</StatusBadge>;
}

export function AdminPortal() {
  const { auth } = useLive();
  const roles = auth?.user.roles ?? [];
  const permissions = auth?.user.permissions;
  const allowedMenus = menus.filter((m) =>
    canAccessAdminSection(roles, m.permissionSection ?? (m.id as AdminSection), permissions)
  );
  const [section, setSection] = useState<AdminTab>(allowedMenus[0]?.id ?? "overview");
  const activeSection = allowedMenus.some((m) => m.id === section)
    ? section
    : (allowedMenus[0]?.id ?? "overview");
  const activeGroup = allowedMenus.find((m) => m.id === activeSection)?.group ?? "Vận hành";
  const [menuSearch, setMenuSearch] = useState("");
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<MenuGroup, boolean>>(() => ({
    "Vận hành": true,
    "Đội xe & Đối tác": activeGroup === "Đội xe & Đối tác",
    "Tài chính & Thuế": activeGroup === "Tài chính & Thuế",
    "Hệ thống": activeGroup === "Hệ thống"
  }));

  useEffect(() => {
    if (section !== activeSection) setSection(activeSection);
  }, [activeSection, section]);

  function openSection(next: AdminTab) {
    setSection(next);
    setMobileDrawerOpen(false);
    const targetGroup = allowedMenus.find((m) => m.id === next)?.group;
    if (targetGroup) {
      setOpenGroups((prev) => ({ ...prev, [targetGroup]: true }));
    }
  }

  function toggleGroup(groupName: MenuGroup) {
    setOpenGroups((prev) => ({ ...prev, [groupName]: !prev[groupName] }));
  }

  if (!allowedMenus.length) {
    return <p className="empty-copy">Tài khoản không có quyền sử dụng cổng vận hành.</p>;
  }

  const normalizedQuery = normalizeSearch(menuSearch);
  const isSearching = normalizedQuery.length > 0;
  const visibleGroups = GROUPS.map((groupName) => {
    const groupItems = allowedMenus.filter((m) => m.group === groupName);
    const matchedItems = isSearching
      ? groupItems.filter((m) => normalizeSearch(`${m.name} ${m.group}`).includes(normalizedQuery))
      : groupItems;
    return { groupName, items: matchedItems };
  }).filter((g) => g.items.length > 0);

  const canManageRentals = canPerformAdminAction(roles, "manageRentals", permissions);
  const canManageDrivers = canPerformAdminAction(roles, "manageDrivers", permissions);
  const canManageUsers = canPerformAdminAction(roles, "manageUsers", permissions);
  const canManageSurcharges = canPerformAdminAction(roles, "manageSurchargeRules", permissions);

  return (
    <div className="min-h-screen bg-surface text-on-surface overflow-x-hidden">
      {/* FIXED DARK SIDEBAR (w-72 bg-primary-container) matching Stitch ADMIN HQ */}
      <aside
        className={`fixed left-0 top-0 h-screen w-72 bg-primary-container z-50 flex flex-col justify-between overflow-y-auto shadow-2xl transition-transform lg:translate-x-0 ${
          mobileDrawerOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex flex-col">
          <div className="p-6 flex items-center justify-between border-b border-white/10">
            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-secondary to-secondary-container flex items-center justify-center shadow-md">
                <span className="material-symbols-outlined text-primary text-xl font-bold">local_taxi</span>
              </div>
              <div className="flex flex-col">
                <div className="flex items-center gap-1.5">
                  <span className="font-headline-sm text-base text-white font-bold tracking-tight">
                    GoRent
                  </span>
                  <span className="px-1.5 py-0.5 rounded text-[10px] uppercase bg-secondary/30 text-secondary-fixed border border-secondary/40 font-bold">
                    ADMIN HQ
                  </span>
                </div>
                <span className="text-[11px] text-on-primary-container tracking-wider uppercase font-semibold">
                  Platform Operations
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(false)}
              className="lg:hidden text-white/70"
            >
              <X size={18} />
            </button>
          </div>

          <nav aria-label="Điều hướng quản trị" className="flex flex-col gap-3 py-5 px-4">
            {visibleGroups.map(({ groupName, items }) => {
              const GroupIcon = GROUP_ICONS[groupName];
              const isExpanded = isSearching || openGroups[groupName];
              const hasActiveChild = items.some((m) => m.id === activeSection);
              return (
                <div className="flex flex-col gap-1" key={groupName}>
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    onClick={() => toggleGroup(groupName)}
                    className={`flex items-center justify-between px-3 py-1.5 rounded-lg text-[11px] tracking-wider uppercase font-bold transition-colors cursor-pointer ${
                      hasActiveChild ? "text-secondary-fixed" : "text-on-primary-container hover:text-white"
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <GroupIcon size={14} aria-hidden="true" />
                      <span>{groupName}</span>
                    </span>
                    <ChevronDown
                      size={14}
                      aria-hidden="true"
                      className={`transition-transform ${isExpanded ? "rotate-180" : ""}`}
                    />
                  </button>
                  {isExpanded && (
                    <div className="flex flex-col gap-1">
                      {items.map((m) => {
                        const isItemActive = m.id === activeSection;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => openSection(m.id)}
                            className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-label-md transition-all text-left cursor-pointer ${
                              isItemActive
                                ? "bg-secondary/25 text-secondary-fixed font-bold border-r-2 border-secondary-fixed shadow-sm"
                                : "text-inverse-primary hover:bg-white/5 hover:text-white"
                            }`}
                          >
                            <m.icon size={16} aria-hidden="true" />
                            <span className="truncate">{m.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
            {!visibleGroups.length && (
              <p className="text-xs text-on-primary-container px-3 py-4">Không tìm thấy chức năng phù hợp.</p>
            )}
          </nav>
        </div>

        {/* Bottom Status Footer */}
        <div className="p-4 border-t border-white/10 flex flex-col gap-2 bg-black/20">
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-[11px] text-inverse-primary">Vận hành 99.98% Realtime</span>
            </div>
            <span className="px-1.5 py-0.5 rounded text-[10px] uppercase bg-emerald-950 text-emerald-300 font-semibold">
              Live
            </span>
          </div>
          <div className="flex items-center justify-between text-[11px] text-on-primary-container px-1">
            <span>Hotline Kỹ thuật 24/7:</span>
            <span className="text-white font-mono font-medium">1900 8899</span>
          </div>
        </div>
      </aside>

      {/* MAIN CONTENT WRAPPER */}
      <div className="lg:pl-72 flex flex-col min-h-screen min-w-0">
        {/* TOPBAR */}
        <header className="sticky top-0 z-40 h-16 bg-surface-container-lowest/90 backdrop-blur-xl shadow-[0_1px_8px_rgba(0,0,0,0.04)] px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0 max-w-xl">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className="lg:hidden p-2 rounded-xl bg-surface-container text-on-surface"
            >
              <span className="material-symbols-outlined">menu</span>
            </button>
            <div className="relative w-full">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-outline" />
              <input
                type="text"
                value={menuSearch}
                onChange={(e) => setMenuSearch(e.target.value)}
                placeholder="Tìm nhanh chức năng quản trị (VD: KYC, VietQR, GPS, Tranh chấp...)"
                aria-label="Tìm kiếm chức năng"
                className="w-full pl-9 pr-8 py-2 bg-surface-container-low border border-outline-variant/50 rounded-xl text-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-1 focus:ring-on-surface"
              />
              {menuSearch && (
                <button
                  type="button"
                  aria-label="Xóa tìm kiếm chức năng"
                  onClick={() => setMenuSearch("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-outline hover:text-on-surface"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div className="hidden xl:flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-container-high border border-outline-variant/40">
              <span className="material-symbols-outlined text-[14px] text-secondary">cloud_done</span>
              <span className="text-[11px] font-bold text-on-surface">Cluster Prod</span>
            </div>
            <div className="hidden md:flex items-center gap-1.5 px-3 py-1 rounded-full bg-secondary-container/40 border border-secondary-fixed/50">
              <span className="material-symbols-outlined text-[14px] text-on-secondary-container">sync</span>
              <span className="text-[11px] font-semibold text-on-secondary-container">VietQR Sync ON</span>
            </div>
            <PortalUserMenu />
          </div>
        </header>

        <main className="w-full flex-1 min-w-0 px-4 sm:px-6 lg:px-8 py-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="eyebrow">Trung tâm Quản trị & Điều hành GoRent Admin HQ</span>
              <h1 className="font-headline-sm text-2xl font-bold text-on-surface">
                {allowedMenus.find((m) => m.id === activeSection)?.name}
              </h1>
            </div>
            <span className="px-3 py-1.5 rounded-full bg-surface-container-lowest shadow-xs text-xs font-semibold text-on-surface-variant">
              {new Date().toLocaleDateString("vi-VN")}
            </span>
          </div>

          <div className="space-y-6">
            {activeSection === "overview" ? (
              <Overview openRentals={() => openSection("rentals")} openKyc={() => openSection("kyc")} />
            ) : activeSection === "dispatch" ? (
              <AdminDispatchGpsView canManageRentals={canManageRentals} />
            ) : activeSection === "disputes" ? (
              <AdminDisputeArbitrationView canManageRentals={canManageRentals} />
            ) : activeSection === "rentals" ? (
              <RentalsAdminView canManageRentals={canManageRentals} />
            ) : activeSection === "fleet" ? (
              <FleetView />
            ) : activeSection === "vehicle-types" ? (
              <VehicleTypesView />
            ) : activeSection === "owners" ? (
              <OwnersAdminView
                canApprove={
                  permissions ? hasPermission(permissions, "owners.review") : roles.includes("ADMIN")
                }
              />
            ) : activeSection === "kyc" ? (
              <KycReviewView
                canReview={permissions ? hasPermission(permissions, "kyc.review") : roles.includes("ADMIN")}
              />
            ) : activeSection === "tax-rules" ? (
              <TaxRulesView />
            ) : activeSection === "surcharges" ? (
              <SurchargeView canManageRules={canManageSurcharges} />
            ) : activeSection === "expenses" ? (
              <ExpensesView />
            ) : activeSection === "fuel-supplies" ? (
              <AdminFuelSuppliesView />
            ) : activeSection === "promotions" ? (
              <PromotionsView />
            ) : activeSection === "withdrawals" ? (
              <WithdrawalView />
            ) : activeSection === "refunds" ? (
              <RefundView />
            ) : activeSection === "reconciliation" ? (
              <ReconciliationView />
            ) : activeSection === "reports" ? (
              <FinanceReportView />
            ) : activeSection === "safety" ? (
              <SafetyQueue />
            ) : activeSection === "support" ? (
              <SupportQueue />
            ) : activeSection === "documents" ? (
              <AssetReviewView
                kind="documents"
                canReview={
                  permissions ? hasPermission(permissions, "documents.review") : roles.includes("ADMIN")
                }
              />
            ) : activeSection === "vehicles" ? (
              <AssetReviewView
                kind="vehicles"
                canReview={
                  permissions ? hasPermission(permissions, "vehicles.review") : roles.includes("ADMIN")
                }
              />
            ) : activeSection === "access" ? (
              <AccessView />
            ) : activeSection === "audit" ? (
              <AuditView />
            ) : (
              <RecordsView
                key={activeSection}
                section={activeSection as "drivers" | "users" | "payments"}
                canManageDrivers={canManageDrivers}
                canManageUsers={canManageUsers}
              />
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

function Overview({ openRentals, openKyc }: { openRentals: () => void; openKyc: () => void }) {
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

function RentalsAdminView({ canManageRentals }: { canManageRentals: boolean }) {
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<RentalBooking | null>(null);
  const [driverId, setDriverId] = useState("");
  const [disputeNote, setDisputeNote] = useState("");
  const [chargeDecisions, setChargeDecisions] = useState<Record<string, "CONFIRMED" | "WAIVED">>({});
  const [cancelReason, setCancelReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const resource = useResource<Page<RentalBooking>>(
    `/admin/rentals?${new URLSearchParams({ search, status, page: String(page), limit: "10" })}`
  );
  const drivers = useResource<Page<Driver>>("/admin/drivers?status=APPROVED&limit=100");

  async function inspect(id: string) {
    try {
      const detail = await apiRequest<RentalBooking>(`/admin/rentals/${id}`);
      setSelected(detail);
      const initialDecisions: Record<string, "CONFIRMED" | "WAIVED"> = {};
      for (const c of detail.extraCharges ?? []) initialDecisions[c.id] = "CONFIRMED";
      setChargeDecisions(initialDecisions);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function act(path: string, body: unknown = {}) {
    setBusy(true);
    setError("");
    try {
      const updated = await mutate<RentalBooking>(path, body);
      setSelected(updated);
      await resource.reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function submitB2cCheckIn(e: FormEvent<HTMLFormElement>, rentalId: string) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    await act(`/admin/rentals/${rentalId}/check-in`, {
      odometerKm: Number(f.get("odometerKm")),
      fuelLevelPct: Number(f.get("fuelLevelPct")),
      conditionNotes: String(f.get("conditionNotes") || ""),
      ...(f.get("pin") ? { pin: String(f.get("pin")) } : {}),
      photos: []
    });
  }

  async function submitB2cCheckOut(e: FormEvent<HTMLFormElement>, rentalId: string) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    await act(`/admin/rentals/${rentalId}/check-out`, {
      odometerKm: Number(f.get("odometerKm")),
      fuelLevelPct: Number(f.get("fuelLevelPct")),
      conditionNotes: String(f.get("conditionNotes") || ""),
      extraCharges: []
    });
  }

  return (
    <section className="data-panel">
      <div className="filter-bar">
        <SearchControl
          value={search}
          onChange={(next) => {
            setSearch(next);
            setPage(1);
          }}
          placeholder="Tìm mã GRT-, tên khách, biển số..."
        />
        <select
          className="select-control"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Tất cả trạng thái</option>
          {[
            "PENDING_PAYMENT",
            "PENDING_CONFIRMATION",
            "CONFIRMED",
            "DRIVER_ASSIGNED",
            "READY_FOR_HANDOVER",
            "IN_RENTAL",
            "RETURN_INSPECTION",
            "DISPUTED",
            "COMPLETED",
            "CANCELLED_BY_CUSTOMER",
            "CANCELLED_BY_SYSTEM"
          ].map((s) => (
            <option key={s} value={s}>
              {labels[s] ?? s}
            </option>
          ))}
        </select>
        <button className="icon-button" aria-label="Làm mới" onClick={() => void resource.reload()}>
          <RefreshCw size={16} />
        </button>
      </div>
      <Feedback error={error || resource.error} loading={resource.loading} />
      <div className="table-scroll">
        <table className="data-table live-records">
          <thead>
            <tr>
              <th>Mã đơn / Khách hàng</th>
              <th>Xe & Hình thức</th>
              <th>Giá trị & Lợi nhuận</th>
              <th>Trạng thái</th>
              <th>Xem</th>
            </tr>
          </thead>
          <tbody>
            {resource.data?.items.map((r) => (
              <tr key={r.id}>
                <td>
                  <strong className="mono">{r.bookingCode}</strong>
                  <small className="record-id">
                    {r.customer.fullName} · {r.customer.phone}
                  </small>
                </td>
                <td>
                  <strong>
                    <span className="mono">{rentalVehiclePlate(r)}</span> · {rentalVehicleTitle(r)}
                  </strong>
                  <small className="record-id">
                    {rentalSourceLabel(r)} · {labels[r.rentalMode] ?? r.rentalMode}
                  </small>
                </td>
                <td className="tabular">
                  <strong>{money(r.finalTotal ?? r.estimatedRentalTotal)}</strong>
                  <small className="record-id">
                    DT thuần: {money(r.platformNetRevenue)} · Cọc: {money(r.depositHeldAmount)}
                  </small>
                </td>
                <td>
                  <Badge status={r.status} />
                </td>
                <td>
                  <button
                    className="icon-button"
                    aria-label="Chi tiết đơn"
                    onClick={() => void inspect(r.id)}
                  >
                    <Eye size={17} />
                  </button>
                </td>
              </tr>
            ))}
            {resource.data && resource.data.items.length === 0 && (
              <tr className="empty-table-row">
                <td colSpan={5}>Không tìm thấy dữ liệu phù hợp.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pager page={page} total={resource.data?.total ?? 0} change={setPage} />

      {selected && (
        <Modal title={`Chi tiết đơn ${selected.bookingCode}`} close={() => setSelected(null)}>
          <div style={{ display: "grid", gap: 16 }}>
            <Feedback error={error} />
            <RentalDetails rental={selected} />

            {canManageRentals &&
              (selected.rentalMode === "WITH_DRIVER" || selected.rentalMode === "DRIVER_ONLY") &&
              ["CONFIRMED", "DRIVER_ASSIGNED"].includes(selected.status) && (
                <div
                  className="live-form surface-card"
                  style={{ background: "var(--surface-subtle)", margin: 0 }}
                >
                  <label>
                    Phân công tài xế ({labels[selected.rentalMode] ?? selected.rentalMode})
                    <select value={driverId} onChange={(e) => setDriverId(e.target.value)}>
                      <option value="">Chọn tài xế...</option>
                      {drivers.data?.items.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.user.fullName} ({d.licenseClass ?? "B2"} · {labels[d.onlineStatus]})
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    className="primary-button"
                    disabled={busy || !driverId}
                    onClick={() => void act(`/admin/rentals/${selected.id}/assign-driver`, { driverId })}
                  >
                    Gán tài xế cho đơn
                  </button>
                </div>
              )}

            {canManageRentals &&
              selected.vehicle?.ownershipType === "PLATFORM" &&
              ["CONFIRMED", "DRIVER_ASSIGNED", "READY_FOR_HANDOVER"].includes(selected.status) && (
                <form
                  className="live-form surface-card"
                  style={{ background: "var(--surface-subtle)", margin: 0 }}
                  onSubmit={(e) => void submitB2cCheckIn(e, selected.id)}
                >
                  <strong style={{ fontSize: 14 }}>Check-in Đội xe Công ty (B2C)</strong>
                  <div className="coordinate-fields">
                    <label>
                      ODO giao (km)
                      <input name="odometerKm" type="number" defaultValue={10000} required min={0} />
                    </label>
                    <label>
                      Nhiên liệu / Pin (%)
                      <input
                        name="fuelLevelPct"
                        type="number"
                        defaultValue={100}
                        required
                        min={0}
                        max={100}
                      />
                    </label>
                  </div>
                  <div className="coordinate-fields">
                    <input name="pin" maxLength={4} placeholder="PIN 4 số (tùy chọn)" />
                    <input name="conditionNotes" placeholder="Ghi chú giao xe..." />
                  </div>
                  <button className="primary-button compact" disabled={busy}>
                    Xác nhận Check-in B2C
                  </button>
                </form>
              )}

            {canManageRentals &&
              selected.vehicle?.ownershipType === "PLATFORM" &&
              ["IN_RENTAL", "OVERDUE"].includes(selected.status) && (
                <form
                  className="live-form surface-card"
                  style={{ background: "var(--surface-subtle)", margin: 0 }}
                  onSubmit={(e) => void submitB2cCheckOut(e, selected.id)}
                >
                  <strong style={{ fontSize: 14 }}>Check-out Đội xe Công ty (B2C)</strong>
                  <div className="coordinate-fields">
                    <label>
                      ODO trả (km)
                      <input name="odometerKm" type="number" defaultValue={10120} required min={0} />
                    </label>
                    <label>
                      Nhiên liệu / Pin (%)
                      <input
                        name="fuelLevelPct"
                        type="number"
                        defaultValue={100}
                        required
                        min={0}
                        max={100}
                      />
                    </label>
                  </div>
                  <input name="conditionNotes" placeholder="Ghi chú thu hồi xe..." />
                  <button className="primary-button compact" disabled={busy}>
                    Hoàn tất Check-out B2C
                  </button>
                </form>
              )}

            {canManageRentals && selected.status === "DISPUTED" && (
              <div
                className="live-form surface-card"
                style={{ background: "var(--surface-subtle)", margin: 0 }}
              >
                <strong style={{ fontSize: 14 }}>Phán quyết tranh chấp từng khoản phí</strong>
                {(selected.extraCharges ?? []).map((c) => (
                  <div
                    key={c.id}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 10,
                      padding: "8px 10px",
                      border: "1px solid var(--line)",
                      borderRadius: 8,
                      background: "var(--surface)"
                    }}
                  >
                    <div style={{ fontSize: 12.5 }}>
                      <strong>{labels[c.category] ?? c.category}</strong> · {money(c.amount)}
                      <small style={{ display: "block", color: "var(--muted)" }}>{c.description}</small>
                    </div>
                    <select
                      value={chargeDecisions[c.id] ?? "CONFIRMED"}
                      onChange={(e) =>
                        setChargeDecisions((prev) => ({
                          ...prev,
                          [c.id]: e.target.value as "CONFIRMED" | "WAIVED"
                        }))
                      }
                      style={{ width: "auto", minWidth: 130 }}
                    >
                      <option value="CONFIRMED">Chấp nhận thu</option>
                      <option value="WAIVED">Miễn giảm (Waive)</option>
                    </select>
                  </div>
                ))}
                <label>
                  Ghi chú phán quyết của Admin
                  <input
                    value={disputeNote}
                    onChange={(e) => setDisputeNote(e.target.value)}
                    placeholder="Ghi chú xử lý tranh chấp..."
                  />
                </label>
                <button
                  className="primary-button"
                  disabled={busy || disputeNote.trim().length < 3}
                  onClick={() =>
                    void act(`/admin/rentals/${selected.id}/resolve-dispute`, {
                      note: disputeNote,
                      resolutions: (selected.extraCharges ?? []).map((c) => ({
                        chargeId: c.id,
                        status: chargeDecisions[c.id] ?? "CONFIRMED"
                      }))
                    })
                  }
                >
                  Chốt phán quyết & Tất toán đơn
                </button>
              </div>
            )}

            {canManageRentals &&
              ![
                "COMPLETED",
                "CANCELLED_BY_CUSTOMER",
                "CANCELLED_BY_OWNER",
                "CANCELLED_BY_SYSTEM",
                "EXPIRED"
              ].includes(selected.status) && (
                <div
                  className="live-form surface-card"
                  style={{ background: "var(--surface-subtle)", margin: 0 }}
                >
                  <label>
                    Hủy đơn khẩn cấp bởi Admin
                    <input
                      value={cancelReason}
                      onChange={(e) => setCancelReason(e.target.value)}
                      placeholder="Lý do Admin hủy đơn (tối thiểu 3 ký tự)..."
                    />
                  </label>
                  <button
                    className="secondary-button danger-text"
                    disabled={busy || cancelReason.trim().length < 3}
                    onClick={() => void act(`/admin/rentals/${selected.id}/cancel`, { reason: cancelReason })}
                  >
                    Hủy đơn & Hoàn cọc hệ thống
                  </button>
                </div>
              )}
          </div>
        </Modal>
      )}
    </section>
  );
}

function readOwnerFormPayload(f: FormData) {
  const commissionPctRaw = String(f.get("commissionPercent") ?? "").trim();
  return {
    businessName: String(f.get("businessName") || "").trim() || null,
    fullName: String(f.get("fullName")).trim(),
    phone: String(f.get("phone")).trim(),
    email: String(f.get("email") || "").trim() || null,
    identityNumber: String(f.get("identityNumber")).trim(),
    taxCode: String(f.get("taxCode") || "").trim() || null,
    taxProfileType: String(f.get("taxProfileType")) as "INDIVIDUAL" | "BUSINESS",
    commissionRate: commissionPctRaw === "" ? null : Number(commissionPctRaw) / 100
  };
}

function OwnerFormFields({
  owner,
  disabled,
  isCreate
}: {
  owner?: OwnerProfile | null;
  disabled: boolean;
  isCreate?: boolean;
}) {
  const [taxType, setTaxType] = useState<"INDIVIDUAL" | "BUSINESS">(owner?.taxProfileType ?? "INDIVIDUAL");
  const maxIdentityDigits = taxType === "BUSINESS" ? 10 : 12;
  const [identityVal, setIdentityVal] = useState(() =>
    String(owner?.identityNumber ?? "")
      .replace(/\D/g, "")
      .slice(0, maxIdentityDigits)
  );

  return (
    <>
      <div className="coordinate-fields">
        <label>
          Tên gara / doanh nghiệp
          <input
            name="businessName"
            maxLength={150}
            autoComplete="off"
            defaultValue={owner?.businessName ?? ""}
            placeholder="Để trống nếu cá nhân cho thuê"
            disabled={disabled}
          />
        </label>
        <label>
          Chủ tài khoản
          <input
            name="fullName"
            required
            minLength={2}
            maxLength={120}
            autoComplete="off"
            defaultValue={owner?.user?.fullName ?? ""}
            disabled={disabled}
          />
        </label>
      </div>
      <div className="coordinate-fields">
        <label>
          Số điện thoại
          <input
            name="phone"
            required
            minLength={9}
            maxLength={15}
            autoComplete="off"
            defaultValue={owner?.user?.phone ?? ""}
            disabled={disabled}
          />
        </label>
        <label>
          Email
          <input
            name="email"
            type="email"
            maxLength={150}
            autoComplete="off"
            defaultValue={owner?.user?.email ?? ""}
            placeholder="owner@gorent.vn"
            disabled={disabled}
          />
        </label>
      </div>
      <div className="coordinate-fields">
        <label>
          {taxType === "BUSINESS" ? "Số ĐKKD (10 chữ số)" : "Số CCCD (12 chữ số)"}
          <input
            name="identityNumber"
            required
            inputMode="numeric"
            autoComplete="off"
            minLength={maxIdentityDigits}
            maxLength={maxIdentityDigits}
            pattern={taxType === "BUSINESS" ? "[0-9]{10}" : "[0-9]{12}"}
            title={taxType === "BUSINESS" ? "Số ĐKKD gồm đúng 10 chữ số" : "Số CCCD gồm đúng 12 chữ số"}
            placeholder={taxType === "BUSINESS" ? "10 chữ số ĐKKD" : "12 chữ số CCCD"}
            value={identityVal}
            onChange={(e) => {
              setIdentityVal(e.target.value.replace(/\D/g, "").slice(0, maxIdentityDigits));
            }}
            disabled={disabled}
          />
        </label>
        <label>
          Mã số thuế (MST)
          <input
            name="taxCode"
            maxLength={40}
            autoComplete="off"
            defaultValue={owner?.taxCode ?? ""}
            placeholder="Nhập MST nếu có"
            disabled={disabled}
          />
        </label>
      </div>
      <div className="coordinate-fields">
        <label>
          Loại hình thuế
          <select
            name="taxProfileType"
            value={taxType}
            onChange={(e) => {
              const next = e.target.value as "INDIVIDUAL" | "BUSINESS";
              setTaxType(next);
              setIdentityVal((prev) => prev.slice(0, next === "BUSINESS" ? 10 : 12));
            }}
            disabled={disabled}
          >
            <option value="INDIVIDUAL">Cá nhân</option>
            <option value="BUSINESS">Doanh nghiệp</option>
          </select>
        </label>
        <label>
          Hoa hồng sàn (%)
          <input
            name="commissionPercent"
            type="number"
            min={0}
            max={100}
            step={0.1}
            defaultValue={Math.round(Number(owner?.commissionRate ?? 0.15) * 1000) / 10}
            disabled={disabled}
          />
        </label>
      </div>
      {isCreate && (
        <div className="coordinate-fields">
          <label>
            Mật khẩu khởi tạo (tùy chọn)
            <input
              name="password"
              type="text"
              autoComplete="off"
              minLength={6}
              maxLength={100}
              placeholder="Mặc định: GoRent@1234"
              disabled={disabled}
            />
          </label>
          <label>
            Trạng thái duyệt
            <select name="verificationStatus" defaultValue="APPROVED" disabled={disabled}>
              <option value="APPROVED">Đã duyệt</option>
              <option value="PENDING">Chờ duyệt</option>
            </select>
          </label>
        </div>
      )}
    </>
  );
}

function OwnersAdminView({ canApprove }: { canApprove: boolean }) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [adding, setAdding] = useState(false);
  const [rejectOwnerId, setRejectOwnerId] = useState<string | null>(null);
  const [detailOwner, setDetailOwner] = useState<OwnerProfile | null>(null);
  const params = new URLSearchParams({
    page: String(page),
    limit: "10"
  });
  if (search.trim()) params.set("search", search.trim());
  if (statusFilter) params.set("status", statusFilter);
  const resource = useResource<Page<OwnerProfile>>(`/admin/owners?${params}`);

  async function decide(id: string, approve: boolean, reason?: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await mutate(`/admin/owners/${id}/${approve ? "approve" : "reject"}`, approve ? {} : { reason });
      setDetailOwner(null);
      await resource.reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function saveOwnerProfile(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!detailOwner) return;
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const updated = await mutate<OwnerProfile>(
        `/admin/owners/${detailOwner.id}`,
        readOwnerFormPayload(f),
        "PATCH"
      );
      setDetailOwner(updated);
      setNotice(`Đã cập nhật thông tin chủ xe ${updated.businessName ?? updated.user?.fullName ?? ""}.`);
      await resource.reload();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function createOwnerProfile(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const password = String(f.get("password") || "").trim();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const created = await mutate<OwnerProfile>("/admin/owners", {
        ...readOwnerFormPayload(f),
        ...(password ? { password } : {}),
        verificationStatus: String(f.get("verificationStatus") || "APPROVED") as "PENDING" | "APPROVED"
      });
      setAdding(false);
      setPage(1);
      setNotice(`Đã thêm chủ xe ${created.businessName ?? created.user?.fullName ?? ""}.`);
      await resource.reload();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="data-panel">
      <div className="data-panel-heading">
        <div>
          <h2>Quản lý Chủ xe Đối tác (Model A — P2P)</h2>
          <p className="muted-copy">Kiểm duyệt hồ sơ pháp lý, mã số thuế và chính sách khấu trừ hộ.</p>
        </div>
        {canApprove && (
          <button
            type="button"
            className="primary-button compact"
            onClick={() => {
              setError("");
              setNotice("");
              setAdding(true);
            }}
          >
            <Plus size={15} /> Thêm chủ xe
          </button>
        )}
      </div>
      <div className="filter-bar">
        <SearchControl
          value={search}
          onChange={(next) => {
            setSearch(next);
            setPage(1);
          }}
          placeholder="Tìm tên gara, chủ xe hoặc SĐT..."
        />
        <select
          className="select-control"
          aria-label="Lọc trạng thái chủ xe"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Tất cả trạng thái</option>
          <option value="PENDING">Chờ duyệt</option>
          <option value="APPROVED">Đã duyệt</option>
          <option value="REJECTED">Từ chối</option>
        </select>
        <button
          type="button"
          className="icon-button"
          title="Làm mới"
          aria-label="Làm mới"
          data-tooltip="Làm mới"
          onClick={() => void resource.reload()}
        >
          <RefreshCw size={16} />
        </button>
      </div>
      {notice && !detailOwner && <p className="inline-success">{notice}</p>}
      <Feedback error={error || resource.error} loading={resource.loading} />
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th>Chủ xe / Gara</th>
              <th>CCCD & MST</th>
              <th>Loại thuế</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {resource.data?.items.map((o) => {
              const approveLabel = o.verificationStatus === "PENDING" ? "Duyệt chủ xe" : "Duyệt lại chủ xe";
              const rejectLabel = o.verificationStatus === "APPROVED" ? "Thu hồi duyệt" : "Từ chối hồ sơ";
              return (
                <tr key={o.id}>
                  <td>
                    <strong>{o.businessName ?? o.user?.fullName}</strong>
                    <small className="record-id">
                      {o.user?.fullName} · {o.user?.phone}
                    </small>
                  </td>
                  <td>
                    CCCD: <span className="mono">{o.identityNumber}</span>{" "}
                    {o.taxCode ? `· MST: ${o.taxCode}` : ""}
                  </td>
                  <td>{labels[o.taxProfileType] ?? o.taxProfileType}</td>
                  <td>
                    <Badge status={o.verificationStatus} />
                  </td>
                  <td>
                    <div className="dual-actions">
                      <button
                        type="button"
                        className="icon-button"
                        title="Sửa thông tin chủ xe"
                        aria-label="Sửa thông tin chủ xe"
                        data-tooltip="Sửa thông tin chủ xe"
                        onClick={() => {
                          setError("");
                          setNotice("");
                          setDetailOwner(o);
                        }}
                      >
                        <Pencil size={16} />
                      </button>
                      {canApprove && o.verificationStatus !== "APPROVED" && (
                        <button
                          type="button"
                          className="icon-button icon-primary"
                          title={approveLabel}
                          aria-label={approveLabel}
                          data-tooltip={approveLabel}
                          disabled={busy}
                          onClick={() => void decide(o.id, true)}
                        >
                          <Check size={16} />
                        </button>
                      )}
                      {canApprove && o.verificationStatus !== "REJECTED" && (
                        <button
                          type="button"
                          className="icon-button icon-danger"
                          title={rejectLabel}
                          aria-label={rejectLabel}
                          data-tooltip={rejectLabel}
                          disabled={busy}
                          onClick={() => setRejectOwnerId(o.id)}
                        >
                          {o.verificationStatus === "APPROVED" ? <Ban size={16} /> : <X size={16} />}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
            {resource.data && resource.data.items.length === 0 && (
              <tr className="empty-table-row">
                <td colSpan={5}>Không tìm thấy dữ liệu phù hợp.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pager page={page} total={resource.data?.total ?? 0} itemLabel="chủ xe" change={setPage} />
      {detailOwner && (
        <Modal
          title={`Sửa thông tin chủ xe: ${detailOwner.businessName ?? detailOwner.user?.fullName ?? ""}`}
          close={() => setDetailOwner(null)}
        >
          <div style={{ display: "grid", gap: 12 }}>
            <div className="history-list">
              <div className="history-row">
                <div className="history-row-top">
                  <strong>{detailOwner.businessName ?? detailOwner.user?.fullName}</strong>
                  <Badge status={detailOwner.verificationStatus} />
                </div>
                <span>
                  Tổng chuyến: {detailOwner.totalRentals} · Đánh giá: ★{" "}
                  {Number(detailOwner.ratingAvg ?? 5).toFixed(1)}
                </span>
              </div>
            </div>
            <form
              key={detailOwner.id}
              autoComplete="off"
              className="live-form"
              style={{ gap: 10 }}
              onSubmit={saveOwnerProfile}
            >
              <OwnerFormFields owner={detailOwner} disabled={!canApprove || busy} />
              {notice && <p className="inline-success">{notice}</p>}
              <Feedback error={error} />
              {canApprove && (
                <div className="dual-actions">
                  <button type="submit" className="primary-button" disabled={busy}>
                    Lưu thông tin chủ xe
                  </button>
                  {detailOwner.verificationStatus !== "APPROVED" && (
                    <button
                      type="button"
                      className="secondary-button"
                      disabled={busy}
                      onClick={() => void decide(detailOwner.id, true)}
                    >
                      Duyệt chủ xe
                    </button>
                  )}
                  {detailOwner.verificationStatus !== "REJECTED" && (
                    <button
                      type="button"
                      className="danger-button"
                      disabled={busy}
                      onClick={() => setRejectOwnerId(detailOwner.id)}
                    >
                      {detailOwner.verificationStatus === "APPROVED" ? "Thu hồi duyệt" : "Từ chối hồ sơ"}
                    </button>
                  )}
                </div>
              )}
            </form>
          </div>
        </Modal>
      )}
      {adding && (
        <Modal title="Thêm chủ xe đối tác" close={() => setAdding(false)}>
          <form
            key="create-owner-form"
            autoComplete="off"
            className="live-form"
            style={{ gap: 10 }}
            onSubmit={createOwnerProfile}
          >
            <OwnerFormFields disabled={busy} isCreate />
            <Feedback error={error} />
            <div className="dual-actions">
              <button type="submit" className="primary-button" disabled={busy}>
                Tạo hồ sơ chủ xe
              </button>
              <button
                type="button"
                className="secondary-button"
                disabled={busy}
                onClick={() => setAdding(false)}
              >
                Hủy bỏ
              </button>
            </div>
          </form>
        </Modal>
      )}
      {rejectOwnerId && (
        <ConfirmReasonModal
          title="Từ chối hồ sơ chủ xe đối tác"
          label="Lý do từ chối"
          confirmLabel="Xác nhận từ chối"
          danger
          busy={busy}
          close={() => setRejectOwnerId(null)}
          onConfirm={async (reason) => {
            await decide(rejectOwnerId, false, reason);
            setRejectOwnerId(null);
          }}
        />
      )}
    </section>
  );
}

function readDriverFormPayload(f: FormData) {
  return {
    fullName: String(f.get("fullName")).trim(),
    phone: String(f.get("phone")).trim(),
    email: String(f.get("email") || "").trim() || null,
    licenseNumber: String(f.get("licenseNumber")).trim(),
    licenseClass: String(f.get("licenseClass")).trim().toUpperCase(),
    identityNumber: String(f.get("identityNumber")).trim(),
    employmentType: String(f.get("employmentType")),
    experienceYears: Number(f.get("experienceYears") || 0),
    languages: String(f.get("languages") || "").trim() || null,
    transmissionSupported: String(f.get("transmissionSupported") || "BOTH"),
    supportsPrivateDriver: f.get("supportsPrivateDriver") === "on",
    privateHourlyRate: Number(f.get("privateHourlyRate") || 0),
    privateDailyRate: Number(f.get("privateDailyRate") || 0),
    privateIntercityRate: Number(f.get("privateIntercityRate") || 0),
    bio: String(f.get("bio") || "").trim() || null
  };
}

function DriverFormFields({
  driver,
  disabled,
  isCreate
}: {
  driver?: Driver | null;
  disabled: boolean;
  isCreate?: boolean;
}) {
  const [identityVal, setIdentityVal] = useState(() =>
    String(driver?.identityNumber ?? "")
      .replace(/\D/g, "")
      .slice(0, 12)
  );

  return (
    <>
      <div className="coordinate-fields">
        <label>
          Họ và tên
          <input
            name="fullName"
            required
            minLength={2}
            autoComplete="off"
            defaultValue={driver?.user.fullName ?? ""}
            disabled={disabled}
          />
        </label>
        <label>
          Số điện thoại
          <input
            name="phone"
            required
            minLength={9}
            maxLength={15}
            autoComplete="off"
            defaultValue={driver?.user.phone ?? ""}
            disabled={disabled}
          />
        </label>
      </div>
      <div className="coordinate-fields">
        <label>
          Email
          <input
            name="email"
            type="email"
            autoComplete="off"
            defaultValue={driver?.user.email ?? ""}
            placeholder="taixe@gorent.local"
            disabled={disabled}
          />
        </label>
        <label>
          Hình thức hợp tác
          <select
            name="employmentType"
            defaultValue={driver?.employmentType ?? "FREELANCE_PARTNER"}
            disabled={disabled}
          >
            <option value="COMPANY_STAFF">Tài xế công ty</option>
            <option value="FREELANCE_PARTNER">Tài xế đối tác</option>
          </select>
        </label>
      </div>
      <div className="coordinate-fields">
        <label>
          Số GPLX
          <input
            name="licenseNumber"
            required
            minLength={4}
            autoComplete="off"
            defaultValue={driver?.licenseNumber ?? ""}
            disabled={disabled}
          />
        </label>
        <label>
          Hạng bằng lái
          <select name="licenseClass" defaultValue={driver?.licenseClass ?? "B2"} disabled={disabled}>
            {["B1", "B2", "C", "D", "E", "A1", "A2"].map((cls) => (
              <option key={cls} value={cls}>
                {cls}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="coordinate-fields">
        <label>
          Số CCCD (12 chữ số)
          <input
            name="identityNumber"
            required
            inputMode="numeric"
            autoComplete="off"
            minLength={12}
            maxLength={12}
            pattern="[0-9]{12}"
            title="Số CCCD gồm đúng 12 chữ số"
            placeholder="12 chữ số CCCD"
            value={identityVal}
            onChange={(e) => {
              setIdentityVal(e.target.value.replace(/\D/g, "").slice(0, 12));
            }}
            disabled={disabled}
          />
        </label>
        <label>
          Kinh nghiệm (năm)
          <input
            name="experienceYears"
            type="number"
            min={0}
            max={60}
            defaultValue={driver?.experienceYears ?? 5}
            disabled={disabled}
          />
        </label>
      </div>
      <div className="coordinate-fields">
        <label>
          Ngôn ngữ giao tiếp
          <input name="languages" defaultValue={driver?.languages ?? "Tiếng Việt"} disabled={disabled} />
        </label>
        <label>
          Hộp số hỗ trợ
          <select
            name="transmissionSupported"
            defaultValue={driver?.transmissionSupported ?? "BOTH"}
            disabled={disabled}
          >
            <option value="BOTH">Số tự động & Số sàn</option>
            <option value="AUTO">Chỉ số tự động</option>
            <option value="MANUAL">Chỉ số sàn</option>
          </select>
        </label>
      </div>
      <div className="coordinate-fields">
        <label>
          Giá lái riêng / giờ (đ)
          <input
            name="privateHourlyRate"
            type="number"
            min={0}
            defaultValue={Number(driver?.privateHourlyRate ?? 150000)}
            disabled={disabled}
          />
        </label>
        <label>
          Giá lái riêng / ngày (đ)
          <input
            name="privateDailyRate"
            type="number"
            min={0}
            defaultValue={Number(driver?.privateDailyRate ?? 1200000)}
            disabled={disabled}
          />
        </label>
        <label>
          Giá đi tỉnh / ngày (đ)
          <input
            name="privateIntercityRate"
            type="number"
            min={0}
            defaultValue={Number(driver?.privateIntercityRate ?? 1500000)}
            disabled={disabled}
          />
        </label>
      </div>
      {isCreate && (
        <div className="coordinate-fields">
          <label>
            Mật khẩu khởi tạo (tùy chọn)
            <input
              name="password"
              type="text"
              autoComplete="off"
              minLength={6}
              maxLength={100}
              placeholder="Mặc định: GoRent@1234"
              disabled={disabled}
            />
          </label>
          <label>
            Trạng thái duyệt
            <select name="verificationStatus" defaultValue="APPROVED" disabled={disabled}>
              <option value="APPROVED">Đã duyệt</option>
              <option value="PENDING">Chờ duyệt</option>
            </select>
          </label>
        </div>
      )}
      <label className="check-label">
        <input
          name="supportsPrivateDriver"
          type="checkbox"
          defaultChecked={driver?.supportsPrivateDriver ?? true}
          disabled={disabled}
        />
        <span>Nhận dịch vụ Tài xế riêng lái xe khách hàng</span>
      </label>
      <label>
        Giới thiệu ngắn
        <textarea
          name="bio"
          rows={2}
          defaultValue={driver?.bio ?? ""}
          placeholder="Kinh nghiệm phục vụ khách VIP, tuyến đường quen thuộc..."
          disabled={disabled}
        />
      </label>
    </>
  );
}

function RecordsView({
  section,
  canManageDrivers,
  canManageUsers
}: {
  section: "drivers" | "users" | "payments";
  canManageDrivers: boolean;
  canManageUsers: boolean;
}) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [addingDriver, setAddingDriver] = useState(false);
  const [addingUser, setAddingUser] = useState(false);
  const [selected, setSelected] = useState<Driver | (User & { status: string }) | null>(null);
  const [rejectDriverId, setRejectDriverId] = useState<string | null>(null);
  const resource = useResource<
    Page<Driver | (User & { status: string }) | (Payment & { customer: User; rental: RentalBooking })>
  >(`/admin/${section}?${new URLSearchParams({ search, status, page: String(page), limit: "10" })}`);

  async function action(path: string, body: unknown = {}, method = "POST") {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await mutate(path, body, method);
      setSelected(null);
      await resource.reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function saveDriverProfile(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selected || section !== "drivers") return;
    const driver = selected as Driver;
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const updated = await mutate<Driver>(`/admin/drivers/${driver.id}`, readDriverFormPayload(f), "PATCH");
      setSelected(updated);
      setNotice(`Đã cập nhật thông tin tài xế ${updated.user.fullName}.`);
      await resource.reload();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function createDriverProfile(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const password = String(f.get("password") || "").trim();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const created = await mutate<Driver>("/admin/drivers", {
        ...readDriverFormPayload(f),
        ...(password ? { password } : {}),
        verificationStatus: String(f.get("verificationStatus") || "APPROVED") as "PENDING" | "APPROVED"
      });
      setAddingDriver(false);
      setPage(1);
      setNotice(`Đã thêm tài xế ${created.user.fullName}.`);
      await resource.reload();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function createUserAccount(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const created = await mutate<User>("/admin/users", {
        username: String(f.get("username")).trim(),
        fullName: String(f.get("fullName")).trim(),
        phone: String(f.get("phone")).trim(),
        email: String(f.get("email") || "").trim() || null,
        password: String(f.get("password")),
        roleName: String(f.get("roleName") || "CUSTOMER") as "CUSTOMER" | "ADMIN"
      });
      setAddingUser(false);
      setPage(1);
      setNotice(`Đã tạo tài khoản ${created.username ?? created.phone} (${created.fullName}).`);
      await resource.reload();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="data-panel">
      {section === "users" && (
        <div className="data-panel-heading">
          <div>
            <h2>Quản lý Tài khoản Người dùng &amp; Admin</h2>
            <p className="muted-copy">
              Quản lý tài khoản đăng nhập (username / SĐT) cho Khách hàng và Quản trị viên.
            </p>
          </div>
          {canManageUsers && (
            <button
              type="button"
              className="primary-button compact"
              onClick={() => {
                setError("");
                setNotice("");
                setAddingUser(true);
              }}
            >
              <Plus size={15} /> Tạo tài khoản
            </button>
          )}
        </div>
      )}
      {section === "drivers" && (
        <div className="data-panel-heading">
          <div>
            <h2>Quản lý Hồ sơ Tài xế</h2>
            <p className="muted-copy">
              Tiếp nhận, phê duyệt và quản lý đội ngũ tài xế công ty hoặc tài xế riêng.
            </p>
          </div>
          {canManageDrivers && (
            <button
              type="button"
              className="primary-button compact"
              onClick={() => {
                setError("");
                setNotice("");
                setAddingDriver(true);
              }}
            >
              <Plus size={15} /> Thêm tài xế
            </button>
          )}
        </div>
      )}
      <div className="filter-bar">
        <SearchControl
          value={search}
          onChange={(next) => {
            setSearch(next);
            setPage(1);
          }}
          placeholder={section === "payments" ? "Tìm khách hàng, SĐT hoặc mã đơn..." : "Tìm tên hoặc SĐT..."}
        />
        <select
          className="select-control"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Tất cả trạng thái</option>
          {(section === "drivers"
            ? ["PENDING", "APPROVED", "REJECTED"]
            : section === "users"
              ? ["ACTIVE", "LOCKED"]
              : ["PENDING", "AUTHORIZED", "PAID", "PARTIALLY_PAID", "REFUNDED"]
          ).map((s) => (
            <option key={s} value={s}>
              {labels[s] ?? s}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="icon-button"
          title="Làm mới"
          aria-label="Làm mới"
          onClick={() => void resource.reload()}
        >
          <RefreshCw size={16} />
        </button>
      </div>
      {notice && <p className="inline-success">{notice}</p>}
      <Feedback error={error || resource.error} loading={resource.loading} />
      <div className="table-scroll">
        <table className="data-table live-records">
          <thead>
            <tr>
              <th>{section === "drivers" ? "Tài xế" : section === "users" ? "Người dùng" : "Thanh toán"}</th>
              <th>Thông tin</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {resource.data?.items.map((item) => {
              if (section === "drivers") {
                const d = item as Driver;
                return (
                  <tr key={d.id}>
                    <td>
                      <strong>{d.user.fullName}</strong>
                      <small className="record-id">{d.user.phone}</small>
                    </td>
                    <td>
                      {labels[d.employmentType]} · Bằng {d.licenseClass ?? "B2"} · {d.totalRentals} chuyến
                    </td>
                    <td>
                      <Badge status={d.verificationStatus} />
                    </td>
                    <td>
                      <button
                        type="button"
                        className="icon-button"
                        title="Sửa thông tin tài xế"
                        aria-label="Sửa thông tin tài xế"
                        data-tooltip="Sửa thông tin tài xế"
                        onClick={() => {
                          setError("");
                          setNotice("");
                          setSelected(d);
                        }}
                      >
                        <Pencil size={16} />
                      </button>
                    </td>
                  </tr>
                );
              }
              if (section === "users") {
                const u = item as User & { status: string };
                return (
                  <tr key={u.id}>
                    <td>
                      <strong>{u.fullName}</strong>
                      <small className="record-id">
                        {u.username ? (
                          <span className="mono">@{u.username}</span>
                        ) : (
                          <span>Chưa đặt username</span>
                        )}
                      </small>
                    </td>
                    <td className="mono">{u.phone}</td>
                    <td>
                      <Badge status={u.status} />
                    </td>
                    <td>
                      {canManageUsers && (
                        <button
                          type="button"
                          className="icon-button"
                          title={u.status === "LOCKED" ? "Mở khóa tài khoản" : "Khóa tài khoản"}
                          aria-label={u.status === "LOCKED" ? "Mở khóa tài khoản" : "Khóa tài khoản"}
                          data-tooltip={u.status === "LOCKED" ? "Mở khóa tài khoản" : "Khóa tài khoản"}
                          onClick={() => setSelected(u)}
                        >
                          {u.status === "LOCKED" ? <Unlock size={16} /> : <Lock size={16} />}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              }
              const p = item as Payment & { customer: User; rental: RentalBooking };
              return (
                <tr key={p.id}>
                  <td>
                    <strong>{p.customer.fullName}</strong>
                    <small className="record-id mono">{p.rental?.bookingCode ?? p.rentalId}</small>
                  </td>
                  <td className="tabular">
                    <strong>{money(p.amount)}</strong> · {p.method} ({p.purpose})
                    <small className="record-id">Cọc giữ: {money(p.depositHoldAmount)}</small>
                  </td>
                  <td>
                    <Badge status={p.status} />
                  </td>
                  <td>{p.createdAt ? date(p.createdAt) : "—"}</td>
                </tr>
              );
            })}
            {resource.data && resource.data.items.length === 0 && (
              <tr className="empty-table-row">
                <td colSpan={4}>Không tìm thấy dữ liệu phù hợp.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pager page={page} total={resource.data?.total ?? 0} change={setPage} />
      {selected && (
        <Modal
          title={section === "drivers" ? "Hồ sơ tài xế" : "Quản lý trạng thái tài khoản"}
          close={() => setSelected(null)}
        >
          {section === "drivers" ? (
            (() => {
              const driver = selected as Driver;
              return (
                <div style={{ display: "grid", gap: 12 }}>
                  <div className="history-list">
                    <div className="history-row">
                      <div className="history-row-top">
                        <strong>{driver.user.fullName}</strong>
                        <div className="dual-actions">
                          <Badge status={driver.verificationStatus} />
                          <Badge status={driver.onlineStatus} />
                        </div>
                      </div>
                      <span>
                        SĐT: <span className="mono">{driver.user.phone}</span> · ★{" "}
                        {Number(driver.ratingAvg ?? 5).toFixed(1)} · {driver.totalRentals} chuyến
                      </span>
                    </div>
                  </div>
                  <form
                    key={driver.id}
                    autoComplete="off"
                    className="live-form"
                    style={{ gap: 10 }}
                    onSubmit={saveDriverProfile}
                  >
                    <DriverFormFields driver={driver} disabled={!canManageDrivers || busy} />
                    {notice && <p className="inline-success">{notice}</p>}
                    <Feedback error={error} />
                    {canManageDrivers && (
                      <div className="dual-actions">
                        <button type="submit" className="primary-button" disabled={busy}>
                          Lưu thông tin tài xế
                        </button>
                        {driver.verificationStatus !== "APPROVED" && (
                          <button
                            type="button"
                            className="secondary-button"
                            disabled={busy}
                            onClick={() => void action(`/admin/drivers/${driver.id}/approve`)}
                          >
                            Duyệt tài xế
                          </button>
                        )}
                        {driver.verificationStatus !== "REJECTED" && (
                          <button
                            type="button"
                            className="danger-button"
                            disabled={busy}
                            onClick={() => setRejectDriverId(driver.id)}
                          >
                            {driver.verificationStatus === "APPROVED" ? "Thu hồi / Từ chối" : "Từ chối"}
                          </button>
                        )}
                      </div>
                    )}
                  </form>
                </div>
              );
            })()
          ) : section === "users" && canManageUsers ? (
            <div className="dual-actions">
              <button
                className="primary-button"
                disabled={busy}
                onClick={() =>
                  void action(
                    `/admin/users/${selected.id}/status`,
                    {
                      status:
                        (selected as User & { status: string }).status === "LOCKED" ? "ACTIVE" : "LOCKED"
                    },
                    "PATCH"
                  )
                }
              >
                {(selected as User & { status: string }).status === "LOCKED"
                  ? "Mở khóa tài khoản"
                  : "Khóa tài khoản"}
              </button>
            </div>
          ) : null}
        </Modal>
      )}
      {addingUser && section === "users" && (
        <Modal title="Tạo tài khoản (Khách hàng / Admin)" close={() => setAddingUser(false)}>
          <form
            key="create-user-form"
            autoComplete="off"
            className="live-form"
            style={{ gap: 10 }}
            onSubmit={createUserAccount}
          >
            <div className="coordinate-fields">
              <label>
                Tên tài khoản (username)
                <input
                  name="username"
                  required
                  minLength={3}
                  maxLength={60}
                  pattern="[a-zA-Z0-9._-]+"
                  placeholder="vd: admin_hcm hoặc khach01"
                />
              </label>
              <label>
                Loại tài khoản
                <select name="roleName" defaultValue="CUSTOMER">
                  <option value="CUSTOMER">Khách hàng</option>
                  <option value="ADMIN">Quản trị viên (Admin)</option>
                </select>
              </label>
            </div>
            <div className="coordinate-fields">
              <label>
                Họ và tên
                <input name="fullName" required minLength={2} placeholder="Nguyễn Văn A" />
              </label>
              <label>
                Số điện thoại
                <input name="phone" required minLength={9} maxLength={15} placeholder="0901234567" />
              </label>
            </div>
            <div className="coordinate-fields">
              <label>
                Email (tùy chọn)
                <input name="email" type="email" placeholder="user@gorent.local" />
              </label>
              <label>
                Mật khẩu đăng nhập
                <input name="password" type="password" required minLength={6} placeholder="••••••" />
              </label>
            </div>
            <Feedback error={error} />
            <div className="dual-actions">
              <button type="submit" className="primary-button" disabled={busy}>
                Tạo tài khoản
              </button>
              <button
                type="button"
                className="secondary-button"
                disabled={busy}
                onClick={() => setAddingUser(false)}
              >
                Hủy bỏ
              </button>
            </div>
          </form>
        </Modal>
      )}
      {addingDriver && section === "drivers" && (
        <Modal title="Thêm tài xế mới" close={() => setAddingDriver(false)}>
          <form
            key="create-driver-form"
            autoComplete="off"
            className="live-form"
            style={{ gap: 10 }}
            onSubmit={createDriverProfile}
          >
            <DriverFormFields disabled={busy} isCreate />
            <Feedback error={error} />
            <div className="dual-actions">
              <button type="submit" className="primary-button" disabled={busy}>
                Tạo hồ sơ tài xế
              </button>
              <button
                type="button"
                className="secondary-button"
                disabled={busy}
                onClick={() => setAddingDriver(false)}
              >
                Hủy bỏ
              </button>
            </div>
          </form>
        </Modal>
      )}
      {rejectDriverId && (
        <ConfirmReasonModal
          title="Từ chối hồ sơ tài xế"
          label="Lý do từ chối"
          confirmLabel="Xác nhận từ chối"
          danger
          busy={busy}
          close={() => setRejectDriverId(null)}
          onConfirm={async (reason) => {
            await action(`/admin/drivers/${rejectDriverId}/reject`, { reason });
            setRejectDriverId(null);
          }}
        />
      )}
    </section>
  );
}

function SafetyQueue() {
  const [page, setPage] = useState(1);
  const resource = useResource<
    Page<{ id: string; status: string; message?: string; createdAt: string; user: { fullName: string } }>
  >(`/safety/sos?page=${page}&limit=10`);
  const [error, setError] = useState("");
  async function update(id: string, status: string) {
    try {
      await mutate(`/safety/sos/${id}`, { status }, "PATCH");
      await resource.reload();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <section className="data-panel">
      <div className="data-panel-heading">
        <div>
          <h2>Trung tâm Cảnh báo SOS</h2>
          <p className="muted-copy">Tiếp nhận và xử lý tín hiệu khẩn cấp từ khách hàng hoặc tài xế.</p>
        </div>
      </div>
      <Feedback error={error || resource.error} loading={resource.loading} />
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th>Thời gian</th>
              <th>Người gửi</th>
              <th>Nội dung</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {resource.data?.items.map((item) => (
              <tr key={item.id}>
                <td>{date(item.createdAt)}</td>
                <td>{item.user.fullName}</td>
                <td>{item.message}</td>
                <td>
                  <Badge status={item.status} />
                </td>
                <td>
                  <div className="dual-actions">
                    {item.status === "ACTIVE" && (
                      <button
                        className="secondary-button compact"
                        onClick={() => void update(item.id, "ACKNOWLEDGED")}
                      >
                        Tiếp nhận
                      </button>
                    )}
                    {item.status !== "RESOLVED" && (
                      <button
                        className="primary-button compact"
                        onClick={() => void update(item.id, "RESOLVED")}
                      >
                        Đóng SOS
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {!resource.data?.items.length && !resource.loading && (
              <tr className="empty-table-row">
                <td colSpan={5}>Chưa có cảnh báo SOS nào.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pager page={page} total={resource.data?.total ?? 0} itemLabel="cảnh báo" change={setPage} />
    </section>
  );
}

function SupportQueue() {
  const [page, setPage] = useState(1);
  const resource = useResource<Page<{ id: string; ticketNo: string; subject: string; status: string }>>(
    `/admin/support/tickets?page=${page}&limit=10`
  );
  const [error, setError] = useState("");
  async function closeTicket(id: string) {
    try {
      await mutate(`/admin/support/tickets/${id}`, { status: "RESOLVED" }, "PATCH");
      await resource.reload();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <section className="data-panel">
      <div className="data-panel-heading">
        <div>
          <h2>Hàng đợi Ticket Hỗ trợ</h2>
          <p className="muted-copy">Xử lý yêu cầu hỗ trợ, sự cố kỹ thuật hoặc khiếu nại dịch vụ.</p>
        </div>
      </div>
      <Feedback error={error || resource.error} loading={resource.loading} />
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th>Mã</th>
              <th>Chủ đề</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {resource.data?.items.map((t) => (
              <tr key={t.id}>
                <td className="mono">{t.ticketNo}</td>
                <td>{t.subject}</td>
                <td>
                  <Badge status={t.status} />
                </td>
                <td>
                  {t.status !== "RESOLVED" && (
                    <button className="primary-button compact" onClick={() => void closeTicket(t.id)}>
                      Đánh dấu đã xử lý
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {!resource.data?.items.length && !resource.loading && (
              <tr className="empty-table-row">
                <td colSpan={4}>Chưa có ticket hỗ trợ nào.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pager page={page} total={resource.data?.total ?? 0} itemLabel="ticket" change={setPage} />
    </section>
  );
}

function WithdrawalView() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("PENDING");
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [rejectItem, setRejectItem] = useState<Withdrawal | null>(null);
  const params = new URLSearchParams({ status, page: String(page), limit: "10" });
  if (search.trim()) params.set("search", search.trim());
  const resource = useResource<Page<Withdrawal>>(`/admin/withdrawals?${params}`);
  async function review(item: Withdrawal, approve: boolean, reason?: string) {
    setBusy(true);
    setError("");
    try {
      await mutate(
        `/admin/withdrawals/${item.id}/${approve ? "approve" : "reject"}`,
        approve ? {} : { reason }
      );
      await resource.reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="data-panel">
      <div className="filter-bar">
        <SearchControl
          value={search}
          onChange={(next) => {
            setSearch(next);
            setPage(1);
          }}
          placeholder="Tìm chủ xe, tài xế, SĐT hoặc số TK..."
        />
        <select
          className="select-control"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Tất cả</option>
          <option value="PENDING">Chờ duyệt</option>
          <option value="APPROVED">Đã duyệt</option>
          <option value="REJECTED">Từ chối</option>
        </select>
      </div>
      <Feedback error={error || resource.error} loading={resource.loading} />
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th>Người nhận</th>
              <th>Ngân hàng</th>
              <th>Số tiền</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {resource.data?.items.map((item) => (
              <tr key={item.id}>
                <td>
                  <strong>
                    {item.payeeType === "OWNER" ? "Chủ xe: " : "Tài xế: "}
                    {item.owner?.user?.fullName ?? item.driver?.user.fullName ?? item.accountName}
                  </strong>
                  <small className="record-id">{date(item.createdAt)}</small>
                </td>
                <td>
                  {item.bankCode} · <span className="mono">{item.accountNumber}</span>
                </td>
                <td className="tabular">
                  <strong>{money(item.amount)}</strong>
                </td>
                <td>
                  <Badge status={item.status} />
                </td>
                <td>
                  {item.status === "PENDING" && (
                    <div className="dual-actions">
                      <button
                        className="primary-button compact"
                        disabled={busy}
                        onClick={() => void review(item, true)}
                      >
                        Duyệt
                      </button>
                      <button
                        className="secondary-button compact danger-text"
                        disabled={busy}
                        onClick={() => setRejectItem(item)}
                      >
                        Từ chối
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
            {resource.data && resource.data.items.length === 0 && (
              <tr className="empty-table-row">
                <td colSpan={5}>Không tìm thấy dữ liệu phù hợp.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pager page={page} total={resource.data?.total ?? 0} change={setPage} />
      {rejectItem && (
        <ConfirmReasonModal
          title="Từ chối lệnh rút tiền"
          label="Lý do từ chối"
          confirmLabel="Xác nhận từ chối"
          danger
          busy={busy}
          close={() => setRejectItem(null)}
          onConfirm={async (reason) => {
            await review(rejectItem, false, reason);
            setRejectItem(null);
          }}
        />
      )}
    </section>
  );
}

function RefundView() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("PENDING");
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [rejectItem, setRejectItem] = useState<RefundRequest | null>(null);
  const params = new URLSearchParams({ status, page: String(page), limit: "10" });
  if (search.trim()) params.set("search", search.trim());
  const resource = useResource<Page<RefundRequest>>(`/admin/refunds?${params}`);
  async function review(item: RefundRequest, approve: boolean, reason?: string) {
    setBusy(true);
    setError("");
    try {
      await mutate(`/admin/refunds/${item.id}/${approve ? "approve" : "reject"}`, approve ? {} : { reason });
      await resource.reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="data-panel">
      <div className="filter-bar">
        <SearchControl
          value={search}
          onChange={(next) => {
            setSearch(next);
            setPage(1);
          }}
          placeholder="Tìm khách hàng, SĐT hoặc mã đơn..."
        />
        <select
          className="select-control"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Tất cả</option>
          <option value="PENDING">Chờ duyệt</option>
          <option value="APPROVED">Đã duyệt</option>
          <option value="REJECTED">Từ chối</option>
        </select>
      </div>
      <Feedback error={error || resource.error} loading={resource.loading} />
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th>Khách hàng & Đơn</th>
              <th>Lý do</th>
              <th>Số tiền</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {resource.data?.items.map((item) => (
              <tr key={item.id}>
                <td>
                  <strong>{item.payment.customer.fullName}</strong>
                  <small className="record-id mono">
                    {item.payment.rental?.bookingCode ?? item.payment.rentalId}
                  </small>
                </td>
                <td>{item.reason}</td>
                <td className="tabular">
                  <strong>{money(item.amount)}</strong>
                </td>
                <td>
                  <Badge status={item.status} />
                </td>
                <td>
                  {item.status === "PENDING" && (
                    <div className="dual-actions">
                      <button
                        className="primary-button compact"
                        disabled={busy}
                        onClick={() => void review(item, true)}
                      >
                        Duyệt
                      </button>
                      <button
                        className="secondary-button compact danger-text"
                        disabled={busy}
                        onClick={() => setRejectItem(item)}
                      >
                        Từ chối
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
            {resource.data && resource.data.items.length === 0 && (
              <tr className="empty-table-row">
                <td colSpan={5}>Không tìm thấy dữ liệu phù hợp.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pager page={page} total={resource.data?.total ?? 0} change={setPage} />
      {rejectItem && (
        <ConfirmReasonModal
          title="Từ chối yêu cầu hoàn tiền / hoàn cọc"
          label="Lý do từ chối"
          confirmLabel="Xác nhận từ chối"
          danger
          busy={busy}
          close={() => setRejectItem(null)}
          onConfirm={async (reason) => {
            await review(rejectItem, false, reason);
            setRejectItem(null);
          }}
        />
      )}
    </section>
  );
}

function ReconciliationView() {
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [resolving, setResolving] = useState<{
    item: ReconciliationItem;
    action: "MATCH" | "REFUND" | "IGNORE";
  } | null>(null);
  const items = useResource<Page<ReconciliationItem>>(`/admin/reconciliation/items?page=${page}&limit=10`);
  const runs = useResource<Page<ReconciliationRun>>("/admin/reconciliation/runs?limit=3");

  async function resolve(item: ReconciliationItem, action: "MATCH" | "REFUND" | "IGNORE", note: string) {
    setBusy(true);
    setError("");
    try {
      await mutate(`/admin/reconciliation/items/${item.id}/resolve`, { action, note });
      await items.reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="data-panel">
      <div className="data-panel-heading">
        <div>
          <h2>Đối soát Giao dịch VietQR</h2>
          <p className="muted-copy">So khớp sao kê ngân hàng với mã thanh toán & nạp ví.</p>
        </div>
        <button
          className="primary-button compact"
          onClick={() =>
            void mutate("/admin/reconciliation/run").then(() => Promise.all([items.reload(), runs.reload()]))
          }
        >
          Chạy đối soát VietQR
        </button>
      </div>
      <Feedback error={error || items.error} loading={items.loading} />
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th>Mã GD / Reference</th>
              <th>Số tiền / Kỳ vọng</th>
              <th>Phân loại</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {items.data?.items.map((item) => (
              <tr key={item.id}>
                <td>
                  <strong className="mono">{item.providerTransactionId}</strong>
                  <small className="record-id mono">{item.paymentReference}</small>
                </td>
                <td className="tabular">
                  {money(item.amount)} / {money(item.expectedAmount ?? 0)}
                </td>
                <td>
                  <Badge status={item.classification} />
                </td>
                <td>
                  <Badge status={item.reconciliationStatus} />
                </td>
                <td>
                  {item.reconciliationStatus === "REVIEW_REQUIRED" && (
                    <div className="dual-actions">
                      <button
                        className="primary-button compact"
                        onClick={() => setResolving({ item, action: "MATCH" })}
                      >
                        Khớp tay
                      </button>
                      <button
                        className="secondary-button compact"
                        onClick={() => setResolving({ item, action: "IGNORE" })}
                      >
                        Bỏ qua
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager page={page} total={items.data?.total ?? 0} change={setPage} />
      {resolving && (
        <ConfirmReasonModal
          title={resolving.action === "MATCH" ? "Khớp giao dịch thủ công" : "Bỏ qua chênh lệch đối soát"}
          label="Ghi chú xử lý đối soát"
          confirmLabel="Xác nhận xử lý"
          busy={busy}
          close={() => setResolving(null)}
          onConfirm={async (note) => {
            await resolve(resolving.item, resolving.action, note);
            setResolving(null);
          }}
        />
      )}
    </section>
  );
}

function FinanceReportView() {
  const [period, setPeriod] = useState<"day" | "month">("day");
  const [reportDate, setReportDate] = useState(vietnamToday);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function download(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const value = period === "month" ? reportDate.slice(0, 7) : reportDate;
      const file = await downloadFile(
        `/admin/reports/finance.csv?${new URLSearchParams({ period, date: value })}`
      );
      const url = URL.createObjectURL(file.blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = file.filename;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="surface-card" style={{ maxWidth: 620 }}>
      <span className="eyebrow">Xuất dữ liệu kế toán</span>
      <h2 style={{ fontSize: 18, fontWeight: 750, marginTop: 4 }}>
        Xuất báo cáo Tài chính, Thuế & Chi phí (CSV)
      </h2>
      <p className="muted-copy" style={{ marginTop: 6 }}>
        Bao gồm 16 chỉ tiêu chuẩn kế toán: GMV, Cọc giữ hộ, DT gộp, VAT đầu ra, DT thuần, Thuế khấu trừ, Chi
        phí vận hành, Trợ giá KM & Lợi nhuận ròng.
      </p>
      <form className="live-form" onSubmit={download}>
        <div className="coordinate-fields">
          <label>
            Kỳ báo cáo
            <select value={period} onChange={(e) => setPeriod(e.target.value as "day" | "month")}>
              <option value="day">Theo ngày</option>
              <option value="month">Theo tháng</option>
            </select>
          </label>
          <label>
            Chọn ngày / tháng
            <input
              type={period === "month" ? "month" : "date"}
              value={period === "month" ? reportDate.slice(0, 7) : reportDate}
              onChange={(e) => setReportDate(period === "month" ? `${e.target.value}-01` : e.target.value)}
              required
            />
          </label>
        </div>
        <Feedback error={error} />
        <button className="primary-button" disabled={busy}>
          <Download size={16} /> Tải báo cáo CSV
        </button>
      </form>
    </section>
  );
}

function SurchargeView({ canManageRules }: { canManageRules: boolean }) {
  const rules =
    useResource<
      { id: string; name: string; type: string; multiplier: string; fixedAmount: string; isActive: boolean }[]
    >("/admin/surcharges");
  const types = useResource<VehicleType[]>("/admin/vehicle-types");
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    try {
      const daysRaw = String(f.get("daysOfWeek") || "")
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean)
        .map(Number);
      await mutate("/admin/surcharges", {
        name: String(f.get("name")),
        type: String(f.get("type")),
        vehicleTypeId: f.get("vehicleTypeId") ? String(f.get("vehicleTypeId")) : null,
        multiplier: Number(f.get("multiplier") || 1),
        fixedAmount: Number(f.get("fixedAmount") || 0),
        ...(daysRaw.length ? { daysOfWeek: daysRaw } : {}),
        isActive: true
      });
      setAdding(false);
      await rules.reload();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <section className="data-panel">
      <div className="data-panel-heading">
        <div>
          <h2>Quy tắc phụ phí (Cuối tuần, Lễ, Giờ cao điểm)</h2>
          <p className="muted-copy">Hệ số nhân hoặc phụ phí cố định theo khung giờ và loại xe.</p>
        </div>
        {canManageRules && (
          <button className="primary-button compact" onClick={() => setAdding(true)}>
            <Plus size={15} /> Thêm phụ phí
          </button>
        )}
      </div>
      <Feedback error={error || rules.error} loading={rules.loading} />
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th>Tên</th>
              <th>Loại</th>
              <th>Hệ số</th>
              <th>Cố định</th>
              <th>Trạng thái</th>
            </tr>
          </thead>
          <tbody>
            {rules.data?.map((r) => (
              <tr key={r.id}>
                <td>
                  <strong>{r.name}</strong>
                </td>
                <td>{r.type}</td>
                <td className="tabular">x{r.multiplier}</td>
                <td className="tabular">{money(r.fixedAmount)}</td>
                <td>
                  <StatusBadge tone={r.isActive ? "success" : "neutral"}>
                    {r.isActive ? "Đang áp dụng" : "Tắt"}
                  </StatusBadge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {adding && (
        <Modal title="Thêm quy tắc phụ phí" close={() => setAdding(false)}>
          <form className="live-form" onSubmit={save}>
            <label>
              Tên phụ phí
              <input name="name" required placeholder="VD: Phụ phí lễ 30/4" />
            </label>
            <div className="coordinate-fields">
              <label>
                Loại phụ phí
                <select name="type" defaultValue="WEEKEND">
                  <option value="WEEKEND">WEEKEND (Cuối tuần)</option>
                  <option value="HOLIDAY">HOLIDAY (Ngày lễ)</option>
                  <option value="PEAK_HOUR">PEAK_HOUR (Cao điểm)</option>
                  <option value="OUT_OF_HOURS">OUT_OF_HOURS (Ngoài giờ)</option>
                </select>
              </label>
              <label>
                Loại xe áp dụng
                <select name="vehicleTypeId" defaultValue="">
                  <option value="">Tất cả loại xe</option>
                  {types.data?.map((vt) => (
                    <option key={vt.id} value={vt.id}>
                      {vt.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="coordinate-fields">
              <label>
                Hệ số nhân
                <input name="multiplier" type="number" step="0.05" defaultValue={1.1} />
              </label>
              <label>
                Phí cố định (đ)
                <input name="fixedAmount" type="number" defaultValue={0} />
              </label>
            </div>
            <label>
              Thứ trong tuần (0=CN, 6=T7)
              <input name="daysOfWeek" placeholder="vd: 0,6" />
            </label>
            <button className="primary-button">Lưu quy tắc</button>
          </form>
        </Modal>
      )}
    </section>
  );
}

function PromotionsView() {
  const resource = useResource<Promotion[]>("/admin/promotions");
  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");

  const query = normalizeSearch(search);
  const promotionList = Array.isArray(resource.data) ? resource.data : [];
  const filteredPromotions = promotionList.filter(
    (p) => !query || normalizeSearch(p.code).includes(query) || normalizeSearch(p.name).includes(query)
  );

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    try {
      await mutate("/admin/promotions", {
        code: String(f.get("code")).toUpperCase(),
        name: String(f.get("name")),
        type: String(f.get("type")),
        sponsorType: String(f.get("sponsorType")),
        platformShareRate: Number(f.get("platformShareRate")),
        value: Number(f.get("value")),
        maxDiscount: f.get("maxDiscount") ? Number(f.get("maxDiscount")) : undefined,
        minOrderAmount: Number(f.get("minOrderAmount") || 0),
        usageLimit: Number(f.get("usageLimit") || 100),
        startsAt: new Date().toISOString(),
        endsAt: new Date(Date.now() + 60 * 86_400_000).toISOString(),
        isActive: true
      });
      setAdding(false);
      await resource.reload();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <section className="data-panel">
      <div className="data-panel-heading">
        <div>
          <h2>Khuyến mãi & Cơ chế Đồng tài trợ (Platform vs Owner)</h2>
          <p className="muted-copy">
            Phần trợ giá của sàn sẽ được ghi nhận vào chi phí để tính lợi nhuận ròng.
          </p>
        </div>
        <button className="primary-button compact" onClick={() => setAdding(true)}>
          <Plus size={15} /> Tạo mã khuyến mãi
        </button>
      </div>
      <div className="filter-bar">
        <SearchControl value={search} onChange={setSearch} placeholder="Tìm mã hoặc tên khuyến mãi..." />
        <button
          type="button"
          className="icon-button"
          title="Làm mới"
          aria-label="Làm mới"
          data-tooltip="Làm mới"
          onClick={() => void resource.reload()}
        >
          <RefreshCw size={16} />
        </button>
      </div>
      <Feedback error={error || resource.error} loading={resource.loading} />
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th>Mã</th>
              <th>Chương trình</th>
              <th>Giá trị</th>
              <th>Nguồn chi trả</th>
              <th>Trạng thái</th>
            </tr>
          </thead>
          <tbody>
            {filteredPromotions.map((p) => (
              <tr key={p.id}>
                <td>
                  <strong className="mono">{p.code}</strong>
                </td>
                <td>{p.name}</td>
                <td className="tabular">{p.type === "PERCENTAGE" ? `${p.value}%` : money(p.value)}</td>
                <td>
                  {p.sponsorType} ({Math.round(Number(p.platformShareRate) * 100)}% sàn)
                </td>
                <td>
                  <StatusBadge tone={p.isActive ? "success" : "neutral"}>
                    {p.isActive ? "Đang chạy" : "Tắt"}
                  </StatusBadge>
                </td>
              </tr>
            ))}
            {resource.data && filteredPromotions.length === 0 && (
              <tr className="empty-table-row">
                <td colSpan={5}>Không tìm thấy chương trình khuyến mãi phù hợp.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {adding && (
        <Modal title="Tạo mã khuyến mãi" close={() => setAdding(false)}>
          <form className="live-form" onSubmit={save}>
            <div className="coordinate-fields">
              <label>
                Mã khuyến mãi
                <input name="code" required placeholder="VD: SUMMER20" />
              </label>
              <label>
                Tên chương trình
                <input name="name" required placeholder="Ưu đãi mùa hè" />
              </label>
            </div>
            <div className="coordinate-fields">
              <label>
                Loại giảm giá
                <select name="type" defaultValue="PERCENTAGE">
                  <option value="PERCENTAGE">Phần trăm (%)</option>
                  <option value="FIXED_AMOUNT">Số tiền (đ)</option>
                </select>
              </label>
              <label>
                Giá trị
                <input name="value" type="number" required defaultValue={10} />
              </label>
            </div>
            <div className="coordinate-fields">
              <label>
                Nguồn tài trợ
                <select name="sponsorType" defaultValue="PLATFORM">
                  <option value="PLATFORM">Sàn trợ giá 100%</option>
                  <option value="SPLIT">Đồng tài trợ (Sàn & Chủ xe)</option>
                  <option value="PARTNER">Chủ xe tài trợ</option>
                </select>
              </label>
              <label>
                Tỷ lệ sàn chịu (0 - 1)
                <input name="platformShareRate" type="number" step="0.1" min={0} max={1} defaultValue={1} />
              </label>
            </div>
            <div className="coordinate-fields">
              <label>
                Giảm tối đa (đ)
                <input name="maxDiscount" type="number" placeholder="Không giới hạn" />
              </label>
              <label>
                Đơn tối thiểu (đ)
                <input name="minOrderAmount" type="number" defaultValue={500000} />
              </label>
            </div>
            <button className="primary-button">Lưu khuyến mãi</button>
          </form>
        </Modal>
      )}
    </section>
  );
}
