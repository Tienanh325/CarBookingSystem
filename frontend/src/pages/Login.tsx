import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { mutate, saveSession } from "../services/api";
import { canAccessOperationsPortal } from "../services/rbac";
import { roleNames, type AuthResult } from "../types";
import { Feedback } from "../components/LiveUI";
import { SiteFooter } from "../components/SiteFooter";

type AuthMode = "login" | "register" | "forgot" | "reset";
type LoginPortalTab = "CUSTOMER" | "ADMIN";

export function LoginPage() {
  const [search] = useSearchParams();
  const resetToken = search.get("resetToken") ?? "";
  const initialMode = search.get("mode") === "register" ? "register" : resetToken ? "reset" : "login";
  const initialPortal: LoginPortalTab = search.get("portal") === "admin" ? "ADMIN" : "CUSTOMER";
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [portalTab, setPortalTab] = useState<LoginPortalTab>(initialPortal);
  const [identifier, setIdentifier] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const passwordChangeNotice =
    search.get("passwordChanged") === "1"
      ? "Đã đổi mật khẩu và đăng xuất tất cả phiên. Vui lòng đăng nhập lại."
      : "";
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  function switchMode(next: AuthMode) {
    setMode(next);
    setError("");
    setNotice("");
  }

  function fillDemoCredentials(target: LoginPortalTab) {
    setPortalTab(target);
    setError("");
    setNotice("");
    if (target === "ADMIN") {
      setIdentifier("admin");
      setLoginPassword("Admin@123456");
    } else {
      setIdentifier("khachhang");
      setLoginPassword("Customer@123");
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError("");
    setNotice("");
    setBusy(true);
    try {
      if (mode === "forgot") {
        const result = await mutate<{ message: string; resetToken?: string }>("/auth/forgot-password", {
          identifier: String(form.get("phoneOrEmail")).trim()
        });
        setNotice(
          result.resetToken ? `${result.message}. Mã đặt lại (dev): ${result.resetToken}` : result.message
        );
        if (result.resetToken) {
          navigate(`/login?resetToken=${encodeURIComponent(result.resetToken)}`, { replace: true });
          setMode("reset");
        }
        return;
      }

      if (mode === "reset") {
        await mutate("/auth/reset-password", {
          token: resetToken || String(form.get("token") ?? "").trim(),
          password: String(form.get("password"))
        });
        setNotice("Đặt lại mật khẩu thành công. Bạn có thể đăng nhập bằng mật khẩu mới.");
        setMode("login");
        return;
      }

      if (mode === "register") {
        const usernameVal = String(form.get("username") || "").trim();
        const session = await mutate<AuthResult>("/auth/register", {
          ...(usernameVal ? { username: usernameVal } : {}),
          phone: String(form.get("phone")).trim(),
          email: String(form.get("email") || "").trim() || undefined,
          fullName: String(form.get("fullName")).trim(),
          password: String(form.get("password"))
        });
        saveSession(session);
        if (session.user.roles.includes("OWNER")) navigate("/owner");
        else if (session.user.roles.includes("DRIVER")) navigate("/driver");
        else navigate("/customer");
        return;
      }

      const loginId = identifier.trim() || String(form.get("phoneOrEmail") || "").trim();
      const loginPwd = loginPassword || String(form.get("password") || "");
      const session = await mutate<AuthResult>("/auth/login", {
        identifier: loginId,
        password: loginPwd,
        ...(portalTab === "ADMIN" ? { portal: "ADMIN" } : {})
      });
      saveSession(session);
      if (portalTab === "ADMIN" || canAccessOperationsPortal(session.user.roles, session.user.permissions)) {
        navigate("/admin");
      } else if (session.user.roles.includes("OWNER")) navigate("/owner");
      else if (session.user.roles.includes("DRIVER")) navigate("/driver");
      else navigate("/customer");
    } catch (caught) {
      setError((caught as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-surface">
      {/* Stitch Prestige Minimal Topbar */}
      <header className="h-20 bg-surface/90 backdrop-blur-xl shadow-[0_1px_8px_rgba(0,0,0,0.04)]">
        <div className="h-full max-w-7xl mx-auto px-6 lg:px-12 flex items-center justify-between">
          <Link to="/customer" className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary flex items-center justify-center shadow-sm">
              <span className="material-symbols-outlined text-secondary-fixed text-[22px]">
                directions_car
              </span>
            </div>
            <div className="flex flex-col">
              <span className="font-title-lg text-title-lg tracking-tight text-on-surface leading-tight">
                GoRent<span className="text-secondary font-bold ml-1">Prestige</span>
              </span>
              <span className="font-label-sm text-[9px] text-on-surface-variant uppercase tracking-widest leading-none">
                Accessible Luxury Fleet
              </span>
            </div>
          </Link>
          <Link
            to="/customer"
            className="px-4 py-2 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface font-label-md text-label-md transition-colors flex items-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[18px]">arrow_back</span>
            <span>Khám phá đội xe</span>
          </Link>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 rounded-3xl overflow-hidden shadow-2xl bg-surface-container-lowest">
          {/* Left Luxury Obsidian Brand Panel */}
          <div className="lg:col-span-5 bg-primary-container text-white p-8 lg:p-10 flex flex-col justify-between relative overflow-hidden">
            <div className="absolute -right-20 -top-20 w-72 h-72 rounded-full bg-secondary/20 blur-3xl pointer-events-none" />
            <div className="absolute -left-20 -bottom-20 w-72 h-72 rounded-full bg-secondary-fixed/10 blur-3xl pointer-events-none" />

            <div className="relative z-10 space-y-6">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 text-secondary-fixed font-label-sm text-label-sm uppercase tracking-wider">
                <span className="material-symbols-outlined text-[15px]">verified</span>
                Hệ sinh thái GoRent Prestige
              </div>
              <h1 className="font-headline-md text-headline-md text-white font-bold leading-snug">
                Thuê xe sang tự lái, có tài xế & tài xế lái xe riêng
              </h1>
              <p className="font-body-sm text-body-sm text-on-primary-container leading-relaxed">
                Một tài khoản duy nhất kết nối hành trình 5 sao cùng Chủ xe đối tác và Chuyên viên Concierge
                trên toàn quốc.
              </p>

              <div className="space-y-3 pt-4">
                <div className="p-3.5 rounded-xl bg-white/5 backdrop-blur-sm flex items-start gap-3">
                  <span className="material-symbols-outlined text-secondary-fixed text-[20px]">shield</span>
                  <div>
                    <div className="font-title-md text-sm font-bold text-white">Ký quỹ an toàn</div>
                    <div className="text-xs text-on-primary-container">
                      Minh bạch từng khoản cọc và hoàn trả VietQR 24/7.
                    </div>
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-white/5 backdrop-blur-sm flex items-start gap-3">
                  <span className="material-symbols-outlined text-secondary-fixed text-[20px]">
                    person_pin
                  </span>
                  <div>
                    <div className="font-title-md text-sm font-bold text-white">
                      Tài xế riêng lái xe của bạn
                    </div>
                    <div className="text-xs text-on-primary-container">
                      Có mặt trước 15 phút, trang phục chuẩn nghi lễ VIP.
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="relative z-10 pt-8 mt-8 border-t border-white/10 text-xs text-on-primary-container">
              Cần hỗ trợ nhanh? Hotline Concierge 24/7:{" "}
              <strong className="text-secondary-fixed">1900 8899</strong>
            </div>
          </div>

          {/* Right Form Card */}
          <div className="lg:col-span-7 p-8 lg:p-10 flex flex-col justify-center">
            <div className="mb-6">
              <span className="font-label-sm text-label-sm text-secondary uppercase tracking-widest font-bold">
                {mode === "register"
                  ? "Thành viên mới"
                  : mode === "forgot"
                    ? "Khôi phục quyền truy cập"
                    : mode === "reset"
                      ? "Bảo mật tài khoản"
                      : "Cổng xác thực"}
              </span>
              <h2 className="font-headline-sm text-headline-sm text-on-surface font-bold mt-1">
                {mode === "register"
                  ? "Tạo tài khoản Khách hàng GoRent"
                  : mode === "forgot"
                    ? "Quên mật khẩu"
                    : mode === "reset"
                      ? "Đặt lại mật khẩu mới"
                      : portalTab === "ADMIN"
                        ? "Đăng nhập quản trị viên"
                        : "Đăng nhập Khách hàng & Thành viên"}
              </h2>
            </div>

            {mode === "login" && (
              <div className="mb-5 space-y-3">
                <div
                  role="tablist"
                  aria-label="Chọn cổng đăng nhập"
                  className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-surface-container"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={portalTab === "CUSTOMER"}
                    onClick={() => {
                      setPortalTab("CUSTOMER");
                      setError("");
                    }}
                    className={`py-2.5 px-3 rounded-lg text-sm font-semibold transition-all cursor-pointer flex items-center justify-center gap-2 ${
                      portalTab === "CUSTOMER"
                        ? "bg-surface-container-lowest text-on-surface shadow-sm"
                        : "text-on-surface-variant hover:text-on-surface"
                    }`}
                  >
                    <span className="material-symbols-outlined text-[18px]">person</span>
                    <span>Khách hàng</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={portalTab === "ADMIN"}
                    onClick={() => {
                      setPortalTab("ADMIN");
                      setError("");
                    }}
                    className={`py-2.5 px-3 rounded-lg text-sm font-semibold transition-all cursor-pointer flex items-center justify-center gap-2 ${
                      portalTab === "ADMIN"
                        ? "bg-primary text-secondary-fixed shadow-sm"
                        : "text-on-surface-variant hover:text-on-surface"
                    }`}
                  >
                    <span className="material-symbols-outlined text-[18px]">admin_panel_settings</span>
                    <span>Quản trị viên</span>
                  </button>
                </div>

                <div className="rounded-xl bg-surface-container-low px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="text-on-surface-variant">
                    {portalTab === "ADMIN" ? (
                      <span>
                        Tài khoản quản trị mẫu: <strong className="mono text-on-surface">admin</strong> (hoặc{" "}
                        <span className="mono">0900000000</span>) · MK:{" "}
                        <strong className="mono text-on-surface">Admin@123456</strong>
                      </span>
                    ) : (
                      <span>
                        TK Khách hàng mẫu: <strong className="mono text-on-surface">khachhang</strong> (hoặc{" "}
                        <span className="mono">0911111111</span>) · MK:{" "}
                        <strong className="mono text-on-surface">Customer@123</strong>
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => fillDemoCredentials(portalTab)}
                    className="px-2.5 py-1 rounded-lg bg-surface-container-high hover:bg-secondary-container text-on-surface font-semibold cursor-pointer"
                  >
                    Điền nhanh TK/MK
                  </button>
                </div>
              </div>
            )}

            <form className="live-form" onSubmit={submit}>
              {mode === "register" && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label>
                      Tên tài khoản (tùy chọn)
                      <input
                        name="username"
                        minLength={3}
                        maxLength={60}
                        pattern="[a-zA-Z0-9._-]+"
                        title="Chỉ gồm chữ cái, số, dấu chấm, gạch dưới hoặc gạch ngang"
                        placeholder="vd: khachhang01"
                      />
                    </label>
                    <label>
                      Họ và tên
                      <input name="fullName" required minLength={2} placeholder="Nguyễn Văn A" />
                    </label>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label>
                      Số điện thoại
                      <input name="phone" required minLength={9} placeholder="0901234567" />
                    </label>
                    <label>
                      Email
                      <input name="email" type="email" placeholder="ten@email.com" />
                    </label>
                  </div>
                  <label>
                    Loại tài khoản đăng ký
                    <select name="role" defaultValue="CUSTOMER">
                      <option value="CUSTOMER">{roleNames.CUSTOMER}</option>
                    </select>
                  </label>
                </>
              )}

              {mode === "login" && (
                <label>
                  Tên tài khoản / Số điện thoại / Email
                  <input
                    name="phoneOrEmail"
                    required
                    minLength={3}
                    autoComplete="username"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder={
                      portalTab === "ADMIN"
                        ? "admin hoặc 0900000000"
                        : "khachhang, 09xxxxxxxx hoặc email@gorent.local"
                    }
                  />
                </label>
              )}

              {mode === "forgot" && (
                <label>
                  Tên tài khoản / Số điện thoại hoặc email
                  <input
                    name="phoneOrEmail"
                    required
                    minLength={3}
                    autoComplete="username"
                    placeholder="admin, khachhang, 09xxxxxxxx hoặc email@gorent.vn"
                  />
                </label>
              )}

              {mode === "reset" && !resetToken && (
                <label>
                  Mã đặt lại mật khẩu
                  <input
                    name="token"
                    required
                    minLength={40}
                    maxLength={200}
                    autoComplete="one-time-code"
                    placeholder="Dán mã khôi phục..."
                  />
                </label>
              )}

              {(mode === "login" || mode === "register" || mode === "reset") && (
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="auth-password" className="text-[13px] font-semibold text-on-surface">
                    {mode === "reset" ? "Mật khẩu mới" : "Mật khẩu"}
                  </label>
                  <div className="relative flex items-center">
                    <input
                      id="auth-password"
                      name="password"
                      type={showPassword ? "text" : "password"}
                      required
                      minLength={6}
                      autoComplete={mode === "login" ? "current-password" : "new-password"}
                      placeholder="••••••"
                      className="w-full pr-11"
                      {...(mode === "login"
                        ? {
                            value: loginPassword,
                            onChange: (e) => setLoginPassword(e.target.value)
                          }
                        : {})}
                    />
                    <button
                      type="button"
                      className="absolute right-2.5 p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface"
                      aria-pressed={showPassword}
                      aria-label={showPassword ? "Ẩn ký tự đã nhập" : "Xem ký tự đã nhập"}
                      onClick={() => setShowPassword((prev) => !prev)}
                    >
                      <span className="material-symbols-outlined text-[19px]">
                        {showPassword ? "visibility_off" : "visibility"}
                      </span>
                    </button>
                  </div>
                </div>
              )}

              {(notice || passwordChangeNotice) && (
                <p className="inline-success">{notice || passwordChangeNotice}</p>
              )}
              <Feedback error={error} />

              <button
                type="submit"
                disabled={busy}
                className="w-full py-3.5 px-6 rounded-xl bg-primary-container hover:bg-primary text-secondary-fixed font-title-md text-title-md font-bold transition-all shadow-lg flex items-center justify-center gap-2 mt-2"
              >
                <span className="material-symbols-outlined text-[20px]">
                  {mode === "register" ? "person_add" : mode === "login" ? "login" : "key"}
                </span>
                <span>
                  {mode === "register"
                    ? "Đăng ký tài khoản"
                    : mode === "forgot"
                      ? "Tạo mã đặt lại"
                      : mode === "reset"
                        ? "Cập nhật mật khẩu"
                        : "Đăng nhập"}
                </span>
              </button>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-surface-container">
                <button
                  className="text-button"
                  type="button"
                  onClick={() => switchMode(mode === "register" ? "login" : "register")}
                >
                  {mode === "register" ? "Đã có tài khoản? Đăng nhập" : "Chưa có tài khoản? Đăng ký ngay"}
                </button>
                <button
                  className="text-button"
                  type="button"
                  onClick={() => switchMode(mode === "forgot" ? "login" : "forgot")}
                >
                  {mode === "forgot" || mode === "reset" ? "Quay lại đăng nhập" : "Quên mật khẩu?"}
                </button>
              </div>
            </form>
          </div>
        </div>
      </main>
      <SiteFooter compact />
    </div>
  );
}
