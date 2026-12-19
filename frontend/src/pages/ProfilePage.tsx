import { ratingText } from "../types";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Feedback } from "../components/LiveUI";
import { PortalUserMenu } from "../components/PortalUserMenu";
import { SiteFooter } from "../components/SiteFooter";
import { StatusBadge, statusTone } from "../components/StatusBadge";
import { mutate, saveSession, session } from "../services/api";
import { useLive, useResource } from "../services/live";
import { canAccessOperationsPortal } from "../services/rbac";
import { labels, roleNames, type UserProfileDetails } from "../types";

function initials(name?: string | null): string {
  if (!name) return "U";
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

export function ProfilePage() {
  const { auth } = useLive();
  const profile = useResource<UserProfileDetails>("/auth/me");

  const [username, setUsername] = useState(auth?.user.username ?? "");
  const [fullName, setFullName] = useState(auth?.user.fullName ?? "");
  const [phone, setPhone] = useState(auth?.user.phone ?? "");
  const [email, setEmail] = useState(auth?.user.email ?? "");
  const [avatarUrl, setAvatarUrl] = useState(auth?.user.avatarUrl ?? "");

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [ownerBusinessName, setOwnerBusinessName] = useState("");
  const [ownerIdentityNumber, setOwnerIdentityNumber] = useState("");
  const [ownerTaxCode, setOwnerTaxCode] = useState("");
  const [ownerTaxType, setOwnerTaxType] = useState<"INDIVIDUAL" | "BUSINESS">("INDIVIDUAL");

  const [driverLicenseNumber, setDriverLicenseNumber] = useState("");
  const [driverLicenseClass, setDriverLicenseClass] = useState("B2");
  const [driverIdentityNumber, setDriverIdentityNumber] = useState("");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const hydratedBasic = useRef(false);
  const dirtyBasic = useRef(false);
  const hydratedOwner = useRef(false);
  const hydratedDriver = useRef(false);

  useEffect(() => {
    const data = profile.data;
    if (!data) return;
    if (!hydratedBasic.current && !dirtyBasic.current) {
      setUsername(data.username ?? "");
      setFullName(data.fullName ?? "");
      setPhone(data.phone ?? "");
      setEmail(data.email ?? "");
      setAvatarUrl(data.avatarUrl ?? "");
      hydratedBasic.current = true;
    } else if (!hydratedBasic.current) {
      hydratedBasic.current = true;
    }

    if (data.ownerProfile && !hydratedOwner.current) {
      setOwnerBusinessName(data.ownerProfile.businessName ?? "");
      setOwnerIdentityNumber(data.ownerProfile.identityNumber ?? "");
      setOwnerTaxCode(data.ownerProfile.taxCode ?? "");
      setOwnerTaxType(data.ownerProfile.taxProfileType ?? "INDIVIDUAL");
      hydratedOwner.current = true;
    }

    if (data.driverProfile && !hydratedDriver.current) {
      setDriverLicenseNumber(data.driverProfile.licenseNumber ?? "");
      setDriverLicenseClass(data.driverProfile.licenseClass ?? "B2");
      setDriverIdentityNumber(data.driverProfile.identityNumber ?? "");
      hydratedDriver.current = true;
    }
  }, [profile.data]);

  const user = profile.data ?? auth?.user;
  const roles = user?.roles ?? [];
  const canOperate = canAccessOperationsPortal(roles, user?.permissions);
  const homePath = roles.includes("CUSTOMER")
    ? "/customer"
    : roles.includes("OWNER")
      ? "/owner"
      : roles.includes("DRIVER")
        ? "/driver"
        : canOperate
          ? "/admin"
          : "/";

  async function handleSaveBasicInfo(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const updated = await mutate<UserProfileDetails>(
        "/auth/me",
        {
          username: username.trim() || null,
          fullName: fullName.trim(),
          phone: phone.trim(),
          email: email.trim() || null,
          avatarUrl: avatarUrl.trim() || null
        },
        "PATCH"
      );
      setUsername(updated.username ?? "");
      setFullName(updated.fullName ?? "");
      setPhone(updated.phone ?? "");
      setEmail(updated.email ?? "");
      setAvatarUrl(updated.avatarUrl ?? "");
      dirtyBasic.current = false;
      const current = session();
      if (current) {
        saveSession({
          ...current,
          user: {
            ...current.user,
            username: updated.username,
            fullName: updated.fullName,
            phone: updated.phone,
            email: updated.email,
            avatarUrl: updated.avatarUrl
          }
        });
      }
      await profile.reload();
      setNotice("Đã lưu thông tin cá nhân thành công.");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveOwnerInfo(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await mutate(
        "/owners/me",
        {
          ...(ownerBusinessName.trim() ? { businessName: ownerBusinessName.trim() } : {}),
          identityNumber: ownerIdentityNumber.trim(),
          ...(ownerTaxCode.trim() ? { taxCode: ownerTaxCode.trim() } : {}),
          taxProfileType: ownerTaxType
        },
        "PATCH"
      );
      await profile.reload();
      setNotice("Đã cập nhật thông tin hồ sơ Chủ xe đối tác.");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveDriverInfo(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await mutate(
        "/drivers/me",
        {
          licenseNumber: driverLicenseNumber.trim(),
          licenseClass: driverLicenseClass.trim().toUpperCase(),
          identityNumber: driverIdentityNumber.trim()
        },
        "PATCH"
      );
      await profile.reload();
      setNotice("Đã cập nhật hồ sơ Tài xế (trạng thái chuyển sang chờ duyệt lại).");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    if (newPassword !== confirmPassword) {
      setError("Mật khẩu mới và xác nhận mật khẩu không khớp.");
      return;
    }
    setBusy(true);
    try {
      await mutate("/auth/change-password", { currentPassword, newPassword });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      saveSession(null, "passwordChanged");
      // Socket revocation can unmount this page before the HTTP response arrives.
      // A full navigation clears in-memory state; route guards preserve the sign-out reason.
      window.location.replace("/login?passwordChanged=1");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleLogout() {
    setBusy(true);
    setError("");
    try {
      await mutate("/auth/logout");
    } catch {
      // ignore expired token
    } finally {
      saveSession(null);
      setBusy(false);
    }
  }

  const displayName = user?.fullName ?? "Thành viên GoRent";

  return (
    <div className="min-h-screen flex flex-col bg-surface">
      <header className="fixed top-0 left-0 right-0 z-50 h-20 bg-surface/85 backdrop-blur-xl shadow-[0_1px_8px_rgba(0,0,0,0.04)]">
        <div className="h-full max-w-7xl mx-auto px-6 lg:px-12 flex items-center justify-between gap-6">
          <Link to={homePath} className="flex items-center gap-3">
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
                Account & Security
              </span>
            </div>
          </Link>
          <div className="flex items-center gap-3">
            <Link
              to={homePath}
              className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface font-label-md text-label-md transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]">arrow_back</span>
              <span>Quay lại cổng chính</span>
            </Link>
            <PortalUserMenu variant="compact" />
          </div>
        </div>
      </header>

      <main className="flex-1 pt-24 pb-16 max-w-7xl w-full mx-auto px-6 lg:px-12 space-y-8">
        {/* Hero Profile Summary Card matching Stitch Profile KYC aesthetic */}
        <section className="rounded-3xl bg-primary-container text-white p-8 shadow-xl relative overflow-hidden">
          <div className="absolute -right-24 -top-24 w-72 h-72 rounded-full bg-secondary/20 blur-3xl pointer-events-none" />
          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="flex items-center gap-5">
              <div className="w-20 h-20 rounded-2xl bg-secondary text-on-secondary flex items-center justify-center font-headline-md text-headline-md font-bold shadow-lg ring-2 ring-secondary-fixed/50 overflow-hidden shrink-0">
                {avatarUrl.trim() ? (
                  <img src={avatarUrl.trim()} alt={displayName} className="w-full h-full object-cover" />
                ) : (
                  <span>{initials(displayName)}</span>
                )}
              </div>
              <div className="space-y-1.5">
                <span className="font-label-sm text-label-sm uppercase tracking-widest text-secondary-fixed">
                  Hồ sơ tài khoản GoRent
                </span>
                <h1 className="font-headline-md text-headline-md text-white font-bold">{displayName}</h1>
                <div className="flex flex-wrap items-center gap-3 text-sm text-inverse-primary">
                  <span className="flex items-center gap-1">
                    <span className="material-symbols-outlined text-[16px] text-secondary-fixed">call</span>
                    {user?.phone}
                  </span>
                  {user?.email && (
                    <span className="flex items-center gap-1">
                      <span className="material-symbols-outlined text-[16px] text-secondary-fixed">mail</span>
                      {user.email}
                    </span>
                  )}
                  <StatusBadge tone={statusTone(user?.status ?? "ACTIVE")}>
                    {user?.status === "ACTIVE" || !user?.status ? "Đang hoạt động" : user.status}
                  </StatusBadge>
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  {roles.map((r) => (
                    <span
                      key={r}
                      className="px-2.5 py-0.5 rounded-full bg-white/10 text-secondary-fixed font-label-sm text-label-sm"
                    >
                      {roleNames[r] ?? r}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Link
                to={homePath}
                className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-label-md text-label-md transition-colors flex items-center gap-2"
              >
                <span className="material-symbols-outlined text-[18px]">dashboard</span>
                <span>Cổng chính</span>
              </Link>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleLogout()}
                className="px-4 py-2.5 rounded-xl bg-error text-on-error hover:bg-error/90 font-label-md text-label-md font-bold transition-colors flex items-center gap-2"
              >
                <span className="material-symbols-outlined text-[18px]">logout</span>
                <span>Đăng xuất</span>
              </button>
            </div>
          </div>
        </section>

        {notice && <p className="inline-success">{notice}</p>}
        <Feedback error={error || profile.error} loading={profile.loading && !profile.data} />

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Basic Info */}
          <section className="rounded-3xl bg-surface-container-lowest p-7 shadow-sm space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-surface-container flex items-center justify-center text-secondary">
                <span className="material-symbols-outlined text-[22px]">person</span>
              </div>
              <div>
                <h2 className="font-title-lg text-title-lg text-on-surface font-bold">Thông tin cá nhân</h2>
                <p className="font-body-sm text-body-sm text-on-surface-variant">
                  Cập nhật họ tên, liên hệ và ảnh đại diện.
                </p>
              </div>
            </div>
            <form className="live-form" onSubmit={handleSaveBasicInfo}>
              <div className="coordinate-fields">
                <label>
                  Tên tài khoản (đăng nhập)
                  <input
                    id="profile-username"
                    name="username"
                    minLength={3}
                    maxLength={60}
                    pattern="[a-zA-Z0-9._-]+"
                    placeholder="vd: khachhang01"
                    value={username}
                    onChange={(e) => {
                      dirtyBasic.current = true;
                      setUsername(e.target.value);
                    }}
                  />
                </label>
                <label>
                  Họ và tên
                  <input
                    id="profile-fullName"
                    name="fullName"
                    required
                    minLength={2}
                    maxLength={120}
                    value={fullName}
                    onChange={(e) => {
                      dirtyBasic.current = true;
                      setFullName(e.target.value);
                    }}
                  />
                </label>
              </div>
              <div className="coordinate-fields">
                <label>
                  Số điện thoại
                  <input
                    id="profile-phone"
                    name="phone"
                    required
                    minLength={9}
                    maxLength={15}
                    value={phone}
                    onChange={(e) => {
                      dirtyBasic.current = true;
                      setPhone(e.target.value);
                    }}
                  />
                </label>
                <label>
                  Email
                  <input
                    id="profile-email"
                    name="email"
                    type="email"
                    value={email}
                    onChange={(e) => {
                      dirtyBasic.current = true;
                      setEmail(e.target.value);
                    }}
                  />
                </label>
              </div>
              <label>
                Đường dẫn ảnh đại diện (URL)
                <input
                  id="profile-avatar"
                  name="avatarUrl"
                  type="url"
                  value={avatarUrl}
                  onChange={(e) => {
                    dirtyBasic.current = true;
                    setAvatarUrl(e.target.value);
                  }}
                  placeholder="https://example.com/avatar.jpg"
                />
              </label>
              <div className="pt-2">
                <button type="submit" className="primary-button" disabled={busy}>
                  Lưu thông tin cá nhân
                </button>
              </div>
            </form>
          </section>

          {/* Change Password */}
          <section className="rounded-3xl bg-surface-container-lowest p-7 shadow-sm space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-surface-container flex items-center justify-center text-secondary">
                <span className="material-symbols-outlined text-[22px]">lock</span>
              </div>
              <div>
                <h2 className="font-title-lg text-title-lg text-on-surface font-bold">Bảo mật & Mật khẩu</h2>
                <p className="font-body-sm text-body-sm text-on-surface-variant">
                  Thay đổi mật khẩu định kỳ để bảo vệ ví giao dịch.
                </p>
              </div>
            </div>
            <form className="live-form" onSubmit={handleChangePassword}>
              <label>
                Mật khẩu hiện tại
                <input
                  id="profile-current-pw"
                  type="password"
                  required
                  minLength={6}
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                />
              </label>
              <div className="coordinate-fields">
                <label>
                  Mật khẩu mới
                  <input
                    id="profile-new-pw"
                    type="password"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                  />
                </label>
                <label>
                  Xác nhận mật khẩu mới
                  <input
                    id="profile-confirm-pw"
                    type="password"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                  />
                </label>
              </div>
              <div className="pt-2">
                <button type="submit" className="secondary-button" disabled={busy}>
                  Đổi mật khẩu
                </button>
              </div>
            </form>
          </section>

          {/* Owner Profile */}
          {profile.data?.ownerProfile && (
            <section className="rounded-3xl bg-surface-container-lowest p-7 shadow-sm space-y-5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-surface-container flex items-center justify-center text-secondary">
                    <span className="material-symbols-outlined text-[22px]">garage_home</span>
                  </div>
                  <div>
                    <h2 className="font-title-lg text-title-lg text-on-surface font-bold">
                      Hồ sơ Chủ xe Đối tác (P2P)
                    </h2>
                    <p className="font-body-sm text-body-sm text-on-surface-variant">
                      {ratingText(profile.data.ownerProfile)} · {profile.data.ownerProfile.totalRentals}{" "}
                      chuyến
                    </p>
                  </div>
                </div>
                <StatusBadge tone={statusTone(profile.data.ownerProfile.verificationStatus)}>
                  {labels[profile.data.ownerProfile.verificationStatus] ??
                    profile.data.ownerProfile.verificationStatus}
                </StatusBadge>
              </div>
              <form className="live-form" onSubmit={handleSaveOwnerInfo}>
                <label>
                  Tên đơn vị / Chủ xe hiển thị
                  <input
                    value={ownerBusinessName}
                    onChange={(e) => setOwnerBusinessName(e.target.value)}
                    placeholder="VD: Minh Anh Auto Partner"
                  />
                </label>
                <div className="coordinate-fields">
                  <label>
                    Số CCCD / ĐKKD
                    <input
                      required
                      minLength={6}
                      value={ownerIdentityNumber}
                      onChange={(e) => setOwnerIdentityNumber(e.target.value)}
                    />
                  </label>
                  <label>
                    Mã số thuế
                    <input
                      value={ownerTaxCode}
                      onChange={(e) => setOwnerTaxCode(e.target.value)}
                      placeholder="Tùy chọn"
                    />
                  </label>
                </div>
                <label>
                  Loại hình khai báo thuế
                  <select
                    value={ownerTaxType}
                    onChange={(e) => setOwnerTaxType(e.target.value as "INDIVIDUAL" | "BUSINESS")}
                  >
                    <option value="INDIVIDUAL">Cá nhân kinh doanh</option>
                    <option value="BUSINESS">Doanh nghiệp / Hộ kinh doanh</option>
                  </select>
                </label>
                <button type="submit" className="primary-button" disabled={busy}>
                  Cập nhật hồ sơ Chủ xe
                </button>
              </form>
            </section>
          )}

          {/* Driver Profile */}
          {profile.data?.driverProfile && (
            <section className="rounded-3xl bg-surface-container-lowest p-7 shadow-sm space-y-5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-surface-container flex items-center justify-center text-secondary">
                    <span className="material-symbols-outlined text-[22px]">badge</span>
                  </div>
                  <div>
                    <h2 className="font-title-lg text-title-lg text-on-surface font-bold">
                      Hồ sơ Tài xế VIP
                    </h2>
                    <p className="font-body-sm text-body-sm text-on-surface-variant">
                      {labels[profile.data.driverProfile.employmentType] ??
                        profile.data.driverProfile.employmentType}{" "}
                      · {ratingText(profile.data.driverProfile)} · {profile.data.driverProfile.totalRentals}{" "}
                      chuyến
                    </p>
                  </div>
                </div>
                <StatusBadge tone={statusTone(profile.data.driverProfile.verificationStatus)}>
                  {labels[profile.data.driverProfile.verificationStatus] ??
                    profile.data.driverProfile.verificationStatus}
                </StatusBadge>
              </div>
              <form className="live-form" onSubmit={handleSaveDriverInfo}>
                <div className="coordinate-fields">
                  <label>
                    Số GPLX
                    <input
                      required
                      minLength={4}
                      value={driverLicenseNumber}
                      onChange={(e) => setDriverLicenseNumber(e.target.value)}
                    />
                  </label>
                  <label>
                    Hạng bằng lái
                    <select
                      value={driverLicenseClass}
                      onChange={(e) => setDriverLicenseClass(e.target.value)}
                    >
                      {["B2", "B1", "B", "C", "D", "E", "A1", "A2"].map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <label>
                  Số CCCD
                  <input
                    required
                    minLength={6}
                    value={driverIdentityNumber}
                    onChange={(e) => setDriverIdentityNumber(e.target.value)}
                  />
                </label>
                <button type="submit" className="primary-button" disabled={busy}>
                  Cập nhật hồ sơ Tài xế
                </button>
              </form>
            </section>
          )}

          {roles.includes("CUSTOMER") && (
            <section className="rounded-3xl bg-surface-container-lowest p-7 shadow-sm space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-surface-container flex items-center justify-center text-secondary">
                  <span className="material-symbols-outlined text-[22px]">verified_user</span>
                </div>
                <div>
                  <h2 className="font-title-lg text-title-lg text-on-surface font-bold">
                    Hồ sơ và xác minh khách thuê (KYC)
                  </h2>
                  <p className="font-body-sm text-body-sm text-on-surface-variant">
                    Điểm tín nhiệm: ★ {Number(profile.data?.customerProfile?.ratingAvg ?? 5).toFixed(1)}
                  </p>
                </div>
              </div>
              <p className="font-body-sm text-body-sm text-on-surface-variant">
                Quản lý giấy tờ định danh điện tử (eKYC) (CCCD gắn chip, GPLX) và số dư ví ký quỹ tại cổng
                Thuê xe.
              </p>
              <Link to="/customer" className="secondary-button">
                Mở trang thuê xe và xác minh (KYC)
              </Link>
            </section>
          )}

          {canOperate && (
            <section className="rounded-3xl bg-surface-container-lowest p-7 shadow-sm space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary-container text-secondary-fixed flex items-center justify-center">
                  <span className="material-symbols-outlined text-[22px]">admin_panel_settings</span>
                </div>
                <div>
                  <h2 className="font-title-lg text-title-lg text-on-surface font-bold">
                    Quyền hạn Vận hành & Quản trị
                  </h2>
                  <p className="font-body-sm text-body-sm text-on-surface-variant">
                    {(user?.permissions ?? []).length} quyền truy cập theo vai trò (RBAC).
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(user?.permissions ?? []).slice(0, 14).map((perm) => (
                  <span
                    key={perm}
                    className="px-2.5 py-1 rounded-lg bg-surface-container-low text-on-surface text-xs font-mono"
                  >
                    {perm}
                  </span>
                ))}
                {(user?.permissions ?? []).length > 14 && (
                  <span className="px-2.5 py-1 rounded-lg bg-surface-container text-secondary text-xs font-bold">
                    +{(user?.permissions ?? []).length - 14} quyền khác
                  </span>
                )}
              </div>
            </section>
          )}
        </div>
      </main>
      <SiteFooter compact />
    </div>
  );
}
