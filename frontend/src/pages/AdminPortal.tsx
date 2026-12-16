import { OperationsCalendar } from "../components/admin/OperationsCalendar";
import { VehiclePerformance } from "../components/admin/VehiclePerformance";
import { useEffect, useState } from "react";
import {
  Activity,
  BadgeCheck,
  Building2,
  Car,
  ChevronDown,
  Clock,
  CreditCard,
  FileSpreadsheet,
  Fuel,
  Gavel,
  KeyRound,
  LayoutDashboard,
  LifeBuoy,
  Lock,
  MapPin,
  Percent,
  Receipt,
  RotateCcw,
  Scale,
  Search,
  Settings,
  ShieldAlert,
  Sparkles,
  Tag,
  Users,
  Wallet,
  Wrench,
  X
} from "lucide-react";
import { ExpensesView, FleetView, TaxRulesView, VehicleTypesView } from "../components/AdminFinanceViews";
import { AdminFuelSuppliesView } from "../components/AdminFuelSuppliesView";
import { AccessView, AssetReviewView, AuditView, KycReviewView } from "../components/AdminOpsViews";
import { AdminDispatchGpsView, AdminDisputeArbitrationView } from "../components/AdminStitchScreens";

import { PortalUserMenu } from "../components/PortalUserMenu";

import { useLive } from "../services/live";
import {
  canAccessAdminSection,
  canPerformAdminAction,
  hasPermission,
  type AdminSection
} from "../services/rbac";

import { SurchargeView, PromotionsView } from "../components/admin/Pricing";
import {
  WithdrawalView,
  RefundView,
  ReconciliationView,
  FinanceReportView
} from "../components/admin/MoneyOperations";
import { SafetyQueue, SupportQueue } from "../components/admin/SupportSafety";
import { RecordsView } from "../components/admin/Records";
import { OwnersAdminView } from "../components/admin/Owners";
import { RentalsAdminView } from "../components/admin/RentalOperations";
import { Overview } from "../components/admin/Overview";
type MenuGroup = "Vận hành" | "Đội xe & Đối tác" | "Tài chính & Thuế" | "Hệ thống";
type AdminTab = AdminSection | "dispatch" | "disputes" | "calendar";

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
  {
    id: "calendar",
    permissionSection: "rentals",
    name: "Lịch vận hành tập trung",
    group: "Vận hành",
    icon: Clock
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
            ) : activeSection === "calendar" ? (
              <OperationsCalendar
                canAssign={canManageRentals}
                canManageBlocks={
                  permissions ? hasPermission(permissions, "vehicles.review") : roles.includes("ADMIN")
                }
              />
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
              <>
                <VehiclePerformance />
                <FinanceReportView />
              </>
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
