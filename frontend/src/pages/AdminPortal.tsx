import { useEffect, useState, type FormEvent } from "react";
import {
  Activity,
  BadgeCheck,
  Building2,
  Car,
  ChevronDown,
  ChevronRight,
  Clock,
  CreditCard,
  Download,
  Eye,
  FileSpreadsheet,
  KeyRound,
  Landmark,
  LayoutDashboard,
  LifeBuoy,
  Lock,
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
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ExpensesView, FleetView, TaxRulesView, VehicleTypesView } from "../components/AdminFinanceViews";
import { AccessView, AssetReviewView, AuditView, KycReviewView } from "../components/AdminOpsViews";
import { ConfirmReasonModal, Feedback, Modal, RentalDetails } from "../components/LiveUI";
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

const menus: { id: AdminSection; name: string; group: MenuGroup; icon: typeof LayoutDashboard }[] = [
  { id: "overview", name: "Tổng quan & Lợi nhuận", group: "Vận hành", icon: LayoutDashboard },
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

function Pager({ page, total, change }: { page: number; total: number; change: (page: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / 10));
  return (
    <div className="pager">
      <span>
        Trang {page}/{pages} · {total} bản ghi
      </span>
      <div>
        <button disabled={page <= 1} onClick={() => change(page - 1)}>
          Trước
        </button>
        <button disabled={page >= pages} onClick={() => change(page + 1)}>
          Sau
        </button>
      </div>
    </div>
  );
}

export function AdminPortal() {
  const { auth } = useLive();
  const roles = auth?.user.roles ?? [];
  const permissions = auth?.user.permissions;
  const allowedMenus = menus.filter((m) => canAccessAdminSection(roles, m.id, permissions));
  const [section, setSection] = useState<AdminSection>(allowedMenus[0]?.id ?? "overview");
  const activeSection = allowedMenus.some((m) => m.id === section)
    ? section
    : (allowedMenus[0]?.id ?? "overview");
  const activeGroup = allowedMenus.find((m) => m.id === activeSection)?.group ?? "Vận hành";
  const [menuSearch, setMenuSearch] = useState("");
  const [openGroups, setOpenGroups] = useState<Record<MenuGroup, boolean>>(() => ({
    "Vận hành": activeGroup === "Vận hành",
    "Đội xe & Đối tác": activeGroup === "Đội xe & Đối tác",
    "Tài chính & Thuế": activeGroup === "Tài chính & Thuế",
    "Hệ thống": activeGroup === "Hệ thống"
  }));

  useEffect(() => {
    if (section !== activeSection) setSection(activeSection);
  }, [activeSection, section]);

  function openSection(next: AdminSection) {
    setSection(next);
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
    <div className="admin-layout">
      <aside className="admin-sidebar">
        <div className="admin-sidebar-scroll">
          <nav aria-label="Điều hướng quản trị">
            {visibleGroups.map(({ groupName, items }) => {
              const GroupIcon = GROUP_ICONS[groupName];
              const isExpanded = isSearching || openGroups[groupName];
              const hasActiveChild = items.some((m) => m.id === activeSection);
              return (
                <div className="admin-nav-group" key={groupName}>
                  <button
                    type="button"
                    className={`admin-group-toggle ${hasActiveChild ? "has-active" : ""}`}
                    aria-expanded={isExpanded}
                    onClick={() => toggleGroup(groupName)}
                  >
                    <GroupIcon size={16} aria-hidden="true" />
                    <span>{groupName}</span>
                    <ChevronDown
                      size={15}
                      aria-hidden="true"
                      className={`admin-group-chevron ${isExpanded ? "open" : ""}`}
                    />
                  </button>
                  {isExpanded && (
                    <div className="admin-subnav">
                      {items.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          className={m.id === activeSection ? "active" : ""}
                          onClick={() => openSection(m.id)}
                        >
                          <m.icon size={15} aria-hidden="true" />
                          <span>{m.name}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
            {!visibleGroups.length && (
              <p className="empty-copy" style={{ padding: "14px 8px" }}>
                Không tìm thấy chức năng phù hợp.
              </p>
            )}
          </nav>
        </div>

        <div className="admin-sidebar-search">
          <div className="admin-search-box">
            <Search size={15} aria-hidden="true" />
            <input
              type="text"
              value={menuSearch}
              onChange={(e) => setMenuSearch(e.target.value)}
              placeholder="Tìm kiếm chức năng..."
              aria-label="Tìm kiếm chức năng"
            />
            {menuSearch && (
              <button
                type="button"
                className="admin-search-clear"
                aria-label="Xóa tìm kiếm chức năng"
                onClick={() => setMenuSearch("")}
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>
      </aside>

      <main className="admin-main">
        <header className="admin-content-header">
          <div>
            <span className="eyebrow">Trung tâm Quản trị & Điều hành GoRent</span>
            <h1>{allowedMenus.find((m) => m.id === activeSection)?.name}</h1>
          </div>
          <span className="spec-chip">{new Date().toLocaleDateString("vi-VN")}</span>
        </header>
        <div className="admin-content">
          {activeSection === "overview" ? (
            <Overview openRentals={() => openSection("rentals")} openKyc={() => openSection("kyc")} />
          ) : activeSection === "rentals" ? (
            <RentalsAdminView canManageRentals={canManageRentals} />
          ) : activeSection === "fleet" ? (
            <FleetView />
          ) : activeSection === "vehicle-types" ? (
            <VehicleTypesView />
          ) : activeSection === "owners" ? (
            <OwnersAdminView
              canApprove={permissions ? hasPermission(permissions, "owners.review") : roles.includes("ADMIN")}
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
  const d = resource.data;

  return (
    <>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <span className="muted-copy">
          Tổng hợp P&L thời gian thực — Tách bạch GMV, Cọc giữ hộ và Lãi ròng.
        </span>
        <button className="secondary-button compact" onClick={() => void resource.reload()}>
          <RefreshCw size={15} /> Làm mới
        </button>
      </div>
      <Feedback error={resource.error} loading={resource.loading && !d} />
      {d && (
        <>
          <section className="metric-grid">
            <article className="metric-card">
              <div className="metric-card-top">
                <span>GMV (Tổng giá trị GD)</span>
                <span className="metric-icon metric-neutral">
                  <Landmark size={17} />
                </span>
              </div>
              <strong>{money(d.gmv)}</strong>
              <small>Tổng giá trị giao dịch thuê xe toàn sàn</small>
            </article>

            <article className="metric-card liability-kpi">
              <div className="metric-card-top">
                <span>Tiền cọc giữ hộ (Liability)</span>
                <span className="metric-icon metric-amber">
                  <Lock size={17} />
                </span>
              </div>
              <strong>{money(d.depositHeld)}</strong>
              <small>Nợ phải trả khách — không tính doanh thu</small>
            </article>

            <article className="metric-card">
              <div className="metric-card-top">
                <span>Doanh thu thuần sàn (ex-VAT)</span>
                <span className="metric-icon metric-aqua">
                  <Wallet size={17} />
                </span>
              </div>
              <strong>{money(d.platformNetRevenue)}</strong>
              <small>
                DT gộp: {money(d.platformGrossRevenue)} · VAT: {money(d.outputVatAmount)}
              </small>
            </article>

            <article className="metric-card hero-kpi">
              <div className="metric-card-top">
                <span>Lợi nhuận ròng thực tế</span>
                <span className="metric-icon metric-green">
                  <TrendingUp size={17} />
                </span>
              </div>
              <strong>{money(d.netOperatingProfit)}</strong>
              <small>
                Sau chi phí ({money(d.operatingExpenses)}) & trợ giá ({money(d.promoSubsidyCost)})
              </small>
            </article>
          </section>

          <section className="metric-grid">
            <article className="metric-card">
              <div className="metric-card-top">
                <span>Thuế VAT đầu ra</span>
                <span className="metric-icon metric-violet">
                  <Percent size={16} />
                </span>
              </div>
              <strong>{money(d.outputVatAmount)}</strong>
              <small>Nghĩa vụ VAT trên doanh thu sàn</small>
            </article>

            <article className="metric-card">
              <div className="metric-card-top">
                <span>Thuế khấu trừ hộ (Chủ xe/TX)</span>
                <span className="metric-icon metric-violet">
                  <Receipt size={16} />
                </span>
              </div>
              <strong>{money(d.withholdingTaxAmount)}</strong>
              <small>Khấu trừ tại nguồn cá nhân & tài xế tự do</small>
            </article>

            <article className="metric-card cost-kpi">
              <div className="metric-card-top">
                <span>Chi phí vận hành + Trợ giá KM</span>
                <span className="metric-icon metric-coral">
                  <Wrench size={16} />
                </span>
              </div>
              <strong>{money(d.operatingExpenses + d.promoSubsidyCost)}</strong>
              <small>Hoàn tiền khách: {money(d.refundedRevenue)}</small>
            </article>

            <article className="metric-card">
              <div className="metric-card-top">
                <span>Vận hành & Hàng đợi</span>
                <span className="metric-icon metric-green">
                  <Car size={16} />
                </span>
              </div>
              <strong>
                {d.platformVehicles} B2C / {d.partnerVehicles} P2P
              </strong>
              <small style={{ display: "flex", justifyContent: "space-between", gap: 6 }}>
                <span>
                  Đang chạy: {d.activeRentals} · Tranh chấp: {d.disputedRentals}
                </span>
                <button
                  type="button"
                  className="text-button"
                  style={{ minHeight: 20, padding: 0, fontSize: 11.5 }}
                  onClick={openKyc}
                >
                  KYC chờ: {d.pendingKycCount}
                </button>
              </small>
            </article>
          </section>

          <section className="admin-dashboard-grid">
            <div className="data-panel">
              <div className="data-panel-heading">
                <div>
                  <h2>Doanh thu, Chi phí & Lợi nhuận ròng 7 ngày</h2>
                  <p className="muted-copy">
                    So sánh GMV, Doanh thu thuần sàn, Chi phí & Lợi nhuận ròng theo ngày.
                  </p>
                </div>
              </div>
              <div className="chart-wrap">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={d.dailyFinancials}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e3ebe6" />
                    <XAxis dataKey="day" tickFormatter={(s) => s.slice(5)} fontSize={12} />
                    <YAxis width={60} tickFormatter={(val) => compactVnd(Number(val))} fontSize={12} />
                    <Tooltip formatter={(value) => money(Number(value))} />
                    <Legend />
                    <Line
                      name="GMV"
                      dataKey="gmv"
                      stroke="#64748b"
                      strokeWidth={1.8}
                      dot={false}
                      isAnimationActive={false}
                    />
                    <Line
                      name="DT Thuần (ex-VAT)"
                      dataKey="netRevenue"
                      stroke="#067652"
                      strokeWidth={2.2}
                      isAnimationActive={false}
                    />
                    <Line
                      name="Chi phí & Trợ giá"
                      dataKey="operatingExpenses"
                      stroke="#c03a2e"
                      strokeWidth={2}
                      isAnimationActive={false}
                    />
                    <Line
                      name="Lợi nhuận ròng"
                      dataKey="netProfit"
                      stroke="#0a7885"
                      strokeWidth={2.8}
                      isAnimationActive={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="data-panel">
              <div className="data-panel-heading">
                <div>
                  <h2>Phân bổ trạng thái đơn thuê</h2>
                  <p className="muted-copy">Tổng hợp luồng xử lý toàn hệ thống</p>
                </div>
              </div>
              <div className="operation-stat-list">
                {d.statusCounts.map((s) => {
                  const dotClass =
                    s.status === "DISPUTED" || s.status === "OVERDUE"
                      ? "danger"
                      : s.status.startsWith("PENDING") || s.status === "RETURN_INSPECTION"
                        ? "warning"
                        : "riding";
                  return (
                    <div key={s.status}>
                      <span className={`operation-dot ${dotClass}`} />
                      <div>
                        <span>{labels[s.status] ?? s.status}</span>
                        <strong>{s.count}</strong>
                      </div>
                    </div>
                  );
                })}
                {!d.statusCounts.length && <p className="empty-copy">Chưa có đơn thuê.</p>}
              </div>
              <div style={{ padding: "8px 18px 14px" }}>
                <button className="text-button" onClick={openRentals}>
                  Xem danh sách đơn thuê <ChevronRight size={17} />
                </button>
              </div>
            </div>
          </section>
        </>
      )}
    </>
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
        <div className="search-control">
          <Search size={16} />
          <input
            placeholder="Tìm mã GRT-, tên khách, biển số..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>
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
                    <span className="mono">{r.vehicle.plateNumber}</span> · {r.vehicle.brand}{" "}
                    {r.vehicle.model}
                  </strong>
                  <small className="record-id">
                    {labels[r.vehicle.ownershipType]} · {labels[r.rentalMode]}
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
              selected.rentalMode === "WITH_DRIVER" &&
              ["CONFIRMED", "DRIVER_ASSIGNED"].includes(selected.status) && (
                <div
                  className="live-form surface-card"
                  style={{ background: "var(--surface-subtle)", margin: 0 }}
                >
                  <label>
                    Phân công tài xế (Model C)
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
              selected.vehicle.ownershipType === "PLATFORM" &&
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
              selected.vehicle.ownershipType === "PLATFORM" &&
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

function OwnersAdminView({ canApprove }: { canApprove: boolean }) {
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [rejectOwnerId, setRejectOwnerId] = useState<string | null>(null);
  const resource = useResource<Page<OwnerProfile>>(`/admin/owners?page=${page}&limit=10`);

  async function decide(id: string, approve: boolean, reason?: string) {
    setBusy(true);
    setError("");
    try {
      await mutate(`/admin/owners/${id}/${approve ? "approve" : "reject"}`, approve ? {} : { reason });
      await resource.reload();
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
          <h2>Quản lý Chủ xe Đối tác (Model A — P2P)</h2>
          <p className="muted-copy">Kiểm duyệt hồ sơ pháp lý, mã số thuế và chính sách khấu trừ hộ.</p>
        </div>
      </div>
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
            {resource.data?.items.map((o) => (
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
                  {canApprove && o.verificationStatus !== "APPROVED" && (
                    <div className="dual-actions">
                      <button
                        className="primary-button compact"
                        disabled={busy}
                        onClick={() => void decide(o.id, true)}
                      >
                        Duyệt
                      </button>
                      <button
                        className="secondary-button compact danger-text"
                        disabled={busy}
                        onClick={() => setRejectOwnerId(o.id)}
                      >
                        Từ chối
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager page={page} total={resource.data?.total ?? 0} change={setPage} />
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
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<Driver | (User & { status: string }) | null>(null);
  const [rejectDriverId, setRejectDriverId] = useState<string | null>(null);
  const resource = useResource<
    Page<Driver | (User & { status: string }) | (Payment & { customer: User; rental: RentalBooking })>
  >(`/admin/${section}?${new URLSearchParams({ search, status, page: String(page), limit: "10" })}`);

  async function action(path: string, body: unknown = {}, method = "POST") {
    setBusy(true);
    setError("");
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

  return (
    <section className="data-panel">
      <div className="filter-bar">
        {section !== "payments" && (
          <div className="search-control">
            <Search size={16} />
            <input
              placeholder="Tìm tên hoặc SĐT..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        )}
        <select className="select-control" value={status} onChange={(e) => setStatus(e.target.value)}>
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
        <button className="icon-button" aria-label="Làm mới" onClick={() => void resource.reload()}>
          <RefreshCw size={16} />
        </button>
      </div>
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
                        className="icon-button"
                        aria-label="Xem hồ sơ tài xế"
                        onClick={() => setSelected(d)}
                      >
                        <Eye size={17} />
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
                    </td>
                    <td className="mono">{u.phone}</td>
                    <td>
                      <Badge status={u.status} />
                    </td>
                    <td>
                      {canManageUsers && (
                        <button
                          className="icon-button"
                          aria-label={u.status === "LOCKED" ? "Mở khóa tài khoản" : "Khóa tài khoản"}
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
          </tbody>
        </table>
      </div>
      <Pager page={page} total={resource.data?.total ?? 0} change={setPage} />
      {selected && (
        <Modal
          title={section === "drivers" ? "Hồ sơ tài xế" : "Quản lý trạng thái tài khoản"}
          close={() => setSelected(null)}
        >
          {section === "drivers" && canManageDrivers ? (
            <div className="dual-actions">
              <button
                className="primary-button"
                disabled={busy}
                onClick={() => void action(`/admin/drivers/${(selected as Driver).id}/approve`)}
              >
                Duyệt tài xế
              </button>
              <button
                className="secondary-button danger-text"
                disabled={busy}
                onClick={() => setRejectDriverId((selected as Driver).id)}
              >
                Từ chối
              </button>
            </div>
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
  const resource =
    useResource<
      Page<{ id: string; status: string; message?: string; createdAt: string; user: { fullName: string } }>
    >("/safety/sos?limit=50");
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
          </tbody>
        </table>
      </div>
    </section>
  );
}

function SupportQueue() {
  const resource = useResource<Page<{ id: string; ticketNo: string; subject: string; status: string }>>(
    "/admin/support/tickets?limit=50"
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
          </tbody>
        </table>
      </div>
    </section>
  );
}

function WithdrawalView() {
  const [status, setStatus] = useState("PENDING");
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [rejectItem, setRejectItem] = useState<Withdrawal | null>(null);
  const resource = useResource<Page<Withdrawal>>(
    `/admin/withdrawals?${new URLSearchParams({ status, page: String(page), limit: "10" })}`
  );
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
        <select className="select-control" value={status} onChange={(e) => setStatus(e.target.value)}>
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
  const [status, setStatus] = useState("PENDING");
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [rejectItem, setRejectItem] = useState<RefundRequest | null>(null);
  const resource = useResource<Page<RefundRequest>>(
    `/admin/refunds?${new URLSearchParams({ status, page: String(page), limit: "10" })}`
  );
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
        <select className="select-control" value={status} onChange={(e) => setStatus(e.target.value)}>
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
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");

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
            {resource.data?.map((p) => (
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
