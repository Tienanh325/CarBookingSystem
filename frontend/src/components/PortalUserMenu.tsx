import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { mutate, saveSession } from "../services/api";
import { useLive } from "../services/live";
import { canAccessOperationsPortal, canAccessPath } from "../services/rbac";
import { roleNames } from "../types";
import { NotificationCenter } from "./NotificationCenter";
import { SafetyCenter } from "./SafetyCenter";

function initials(name?: string | null): string {
  if (!name) return "GR";
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

export function PortalUserMenu({ variant = "light" }: { variant?: "light" | "compact" }) {
  const { auth } = useLive();
  const user = auth?.user;
  const location = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  const roles = user?.roles ?? [];
  const portalLinks = [
    { path: "/customer", label: "Khách thuê xe", icon: "directions_car" },
    { path: "/owner", label: "Chủ xe đối tác", icon: "garage_home" },
    { path: "/driver", label: "Cổng tài xế VIP", icon: "badge" },
    { path: "/admin", label: "Trung tâm quản trị", icon: "admin_panel_settings" }
  ].filter((item) => {
    if (!user) return item.path === "/customer";
    if (item.path === "/admin") return canAccessOperationsPortal(roles, user.permissions);
    return canAccessPath(user, item.path);
  });

  async function logout() {
    try {
      await mutate("/auth/logout");
    } catch {
      // Clear local session even if server token already expired
    } finally {
      saveSession(null);
      setOpen(false);
      navigate("/login");
    }
  }

  if (!user) {
    return (
      <div className="flex items-center gap-2.5 shrink-0 whitespace-nowrap">
        <Link
          to="/login"
          className="px-4 py-2 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface font-label-md text-label-md transition-colors whitespace-nowrap shrink-0"
        >
          Đăng nhập
        </Link>
        <Link
          to="/login?mode=register"
          className="hidden sm:inline-flex items-center px-4 py-2 rounded-xl bg-primary text-secondary-fixed hover:bg-primary-container font-label-md text-label-md transition-colors shadow-sm whitespace-nowrap shrink-0"
        >
          Đăng ký VIP
        </Link>
      </div>
    );
  }

  return (
    <div className="relative flex items-center gap-2.5">
      <NotificationCenter />
      <SafetyCenter />

      <div className="h-6 w-px bg-outline-variant/50 hidden sm:block" />

      <div className="relative">
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          aria-label="Tài khoản và chuyển cổng"
          className="flex items-center gap-2.5 p-1 pr-2 rounded-full hover:bg-surface-container transition-colors cursor-pointer"
        >
          {variant !== "compact" && (
            <div className="hidden md:flex flex-col text-right">
              <span className="font-label-md text-sm font-bold text-on-surface leading-tight">
                {user.fullName}
              </span>
              <span className="text-[11px] font-body-sm text-secondary font-semibold leading-tight">
                {roles.map((r) => roleNames[r] ?? r).join(" · ")}
              </span>
            </div>
          )}
          <div className="relative">
            <div className="w-9 h-9 rounded-full bg-primary text-secondary-fixed flex items-center justify-center font-bold text-xs shadow-sm ring-2 ring-secondary-fixed/50 overflow-hidden">
              {user.avatarUrl ? (
                <img src={user.avatarUrl} alt={user.fullName} className="w-full h-full object-cover" />
              ) : (
                initials(user.fullName)
              )}
            </div>
            <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white" />
          </div>
          <ChevronDown size={18} className="text-on-surface-variant" aria-hidden />
        </button>

        {open && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} aria-hidden="true" />
            <div className="absolute right-0 mt-2 w-72 rounded-2xl bg-surface-container-lowest shadow-2xl border border-surface-container-high p-2 z-50 flex flex-col gap-1">
              <div className="px-3 py-2.5 rounded-xl bg-surface-container-low mb-1">
                <div className="font-title-md text-sm font-bold text-on-surface truncate">
                  {user.fullName}
                </div>
                <div className="font-body-sm text-xs text-on-surface-variant truncate">{user.phone}</div>
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {roles.map((r) => (
                    <span
                      key={r}
                      className="px-2 py-0.5 rounded-full bg-secondary-fixed/70 text-on-secondary-fixed text-[10px] font-bold uppercase tracking-wider"
                    >
                      {roleNames[r] ?? r}
                    </span>
                  ))}
                </div>
              </div>

              {portalLinks.length > 0 && (
                <div className="px-2 pt-1 pb-0.5 text-[10px] font-label-sm uppercase tracking-wider text-on-surface-variant">
                  Chuyển phân hệ
                </div>
              )}
              {portalLinks.map((item) => {
                const active = location.pathname === item.path;
                return (
                  <Link
                    key={item.path}
                    to={item.path}
                    onClick={() => setOpen(false)}
                    className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium transition-colors ${
                      active
                        ? "bg-primary-container text-secondary-fixed font-bold"
                        : "text-on-surface hover:bg-surface-container-low"
                    }`}
                  >
                    <span className="material-symbols-outlined text-[18px]">{item.icon}</span>
                    <span>{item.label}</span>
                  </Link>
                );
              })}

              <div className="h-px bg-surface-container my-1" />

              <Link
                to="/profile"
                onClick={() => setOpen(false)}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium transition-colors ${
                  location.pathname === "/profile"
                    ? "bg-primary-container text-secondary-fixed font-bold"
                    : "text-on-surface hover:bg-surface-container-low"
                }`}
              >
                <span className="material-symbols-outlined text-[18px]">manage_accounts</span>
                <span>Hồ sơ tài khoản & Mật khẩu</span>
              </Link>

              <button
                type="button"
                onClick={() => void logout()}
                className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-semibold text-error hover:bg-error-container/50 transition-colors w-full text-left"
              >
                <span className="material-symbols-outlined text-[18px]">logout</span>
                <span>Đăng xuất</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
