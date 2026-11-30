import { lazy, Suspense } from "react";
import { Building2, CarFront, KeyRound, LayoutDashboard, LogOut, UserCog, Wifi, WifiOff } from "lucide-react";
import { Navigate, NavLink, Route, Routes, useLocation } from "react-router-dom";
import { Brand } from "./components/Brand";
import { NotificationCenter } from "./components/NotificationCenter";
import { SafetyCenter } from "./components/SafetyCenter";
import { SiteFooter } from "./components/SiteFooter";
import { Login } from "./pages/Login";
import { SharedRidePage } from "./pages/SharedRidePage";
import { mutate, saveSession } from "./services/api";
import { useLive } from "./services/live";
import { canAccessOperationsPortal } from "./services/rbac";

const CustomerPortal = lazy(() =>
  import("./pages/CustomerPortal").then((m) => ({ default: m.CustomerPortal }))
);
const OwnerPortal = lazy(() => import("./pages/OwnerPortal").then((m) => ({ default: m.OwnerPortal })));
const DriverPortal = lazy(() => import("./pages/DriverPortal").then((m) => ({ default: m.DriverPortal })));
const AdminPortal = lazy(() => import("./pages/AdminPortal").then((m) => ({ default: m.AdminPortal })));
const ProfilePage = lazy(() => import("./pages/ProfilePage").then((m) => ({ default: m.ProfilePage })));

const roleNames: Record<string, string> = {
  ADMIN: "Quản trị viên",
  OPERATOR: "Điều hành viên",
  SUPPORT: "Hỗ trợ KH",
  OWNER: "Chủ xe đối tác",
  DRIVER: "Tài xế",
  CUSTOMER: "Khách thuê"
};

function initials(fullName: string) {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "GR";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function App() {
  const { auth, connected } = useLive();
  const location = useLocation();
  if (location.pathname.startsWith("/share/")) return <SharedRidePage />;
  if (!auth) return <Login />;
  const roles = auth.user.roles;
  const canUseOperationsPortal = canAccessOperationsPortal(roles, auth.user.permissions);
  const portals = [
    ...(roles.includes("CUSTOMER") ? [{ path: "/customer", label: "Thuê xe", icon: KeyRound }] : []),
    ...(roles.includes("OWNER") ? [{ path: "/owner", label: "Chủ xe", icon: Building2 }] : []),
    ...(roles.includes("DRIVER") ? [{ path: "/driver", label: "Tài xế", icon: CarFront }] : []),
    ...(canUseOperationsPortal ? [{ path: "/admin", label: "Điều hành", icon: LayoutDashboard }] : [])
  ];
  const home = portals[0]?.path;
  if (!home) {
    return (
      <main className="auth-page">
        <div
          className="surface-card"
          style={{ display: "grid", gap: 14, maxWidth: 400, textAlign: "center" }}
        >
          <p>Tài khoản chưa có quyền sử dụng cổng này.</p>
          <button className="primary-button" onClick={() => saveSession(null)}>
            Đăng xuất
          </button>
        </div>
      </main>
    );
  }
  async function logout() {
    try {
      await mutate("/auth/logout");
      saveSession(null);
    } catch (e) {
      window.alert((e as Error).message);
    }
  }
  const navItems = [...portals, { path: "/profile", label: "Cá nhân", icon: UserCog }];
  const navigation = navItems.map((p) => (
    <NavLink key={p.path} to={p.path}>
      <p.icon size={17} />
      <span>{p.label}</span>
    </NavLink>
  ));

  const isAdmin = location.pathname.startsWith("/admin");
  const isProfile = location.pathname.startsWith("/profile");
  const isOpsOnly = canUseOperationsPortal && !roles.some((r) => ["CUSTOMER", "OWNER", "DRIVER"].includes(r));
  const activeRoleKey = location.pathname.startsWith("/owner")
    ? "OWNER"
    : location.pathname.startsWith("/driver")
      ? "DRIVER"
      : isAdmin
        ? (roles.find((r) => ["ADMIN", "OPERATOR", "SUPPORT"].includes(r)) ?? roles[0])
        : roles.includes("CUSTOMER")
          ? "CUSTOMER"
          : roles[0];
  const primaryRole = roleNames[activeRoleKey ?? ""] ?? activeRoleKey ?? "Thành viên";
  const showMobileNav = navItems.length > 1;

  return (
    <div className={`app-shell ${isAdmin ? "admin-shell" : ""}`}>
      <header className="global-header">
        <NavLink to={home} className="brand-link">
          <Brand showTag />
        </NavLink>
        <nav className="portal-switcher" aria-label="Điều hướng">
          {navigation}
        </nav>
        <div className="global-actions">
          <NavLink
            to="/profile"
            className={({ isActive }) => `user-pill user-pill-link ${isActive ? "active" : ""}`}
            title={`Thông tin cá nhân · ${auth.user.fullName}`}
          >
            <span className="user-avatar" aria-hidden="true">
              {auth.user.avatarUrl ? (
                <img src={auth.user.avatarUrl} alt={auth.user.fullName} />
              ) : (
                initials(auth.user.fullName)
              )}
            </span>
            <div className="user-pill-info">
              <strong>{auth.user.fullName}</strong>
              <small>{primaryRole}</small>
            </div>
          </NavLink>
          <NotificationCenter />
          <SafetyCenter />
          <span
            className={`connection-state ${connected ? "connected" : "reconnecting"}`}
            title={connected ? "Cập nhật trực tiếp" : "Đang kết nối lại"}
          >
            {connected ? <Wifi size={15} /> : <WifiOff size={15} />}
            <span>{connected ? "Trực tuyến" : "Kết nối lại"}</span>
          </span>
          <button
            className="icon-button"
            onClick={logout}
            title={"Đăng xuất " + auth.user.fullName}
            aria-label="Đăng xuất"
          >
            <LogOut size={17} />
          </button>
        </div>
      </header>
      <div className={`portal-content ${showMobileNav ? "has-mobile-nav" : ""}`}>
        <Suspense
          fallback={
            <div className="portal-loading" role="status">
              <span className="portal-loading-spinner" aria-hidden="true" />
              <span>Đang tải không gian làm việc...</span>
            </div>
          }
        >
          <Routes>
            {roles.includes("CUSTOMER") && <Route path="/customer" element={<CustomerPortal />} />}
            {roles.includes("OWNER") && <Route path="/owner" element={<OwnerPortal />} />}
            {roles.includes("DRIVER") && <Route path="/driver" element={<DriverPortal />} />}
            {canUseOperationsPortal && <Route path="/admin" element={<AdminPortal />} />}
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="*" element={<Navigate to={home} replace />} />
          </Routes>
        </Suspense>
        {!isAdmin && !(isProfile && isOpsOnly) && <SiteFooter />}
      </div>
      {showMobileNav && (
        <nav className="mobile-portal-nav" aria-label="Điều hướng chính">
          {navigation}
        </nav>
      )}
    </div>
  );
}
