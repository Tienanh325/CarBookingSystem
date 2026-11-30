import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  BadgeCheck,
  Building2,
  CarFront,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  Phone,
  Save,
  ShieldCheck,
  User as UserIcon
} from "lucide-react";
import { Link } from "react-router-dom";
import { Feedback } from "../components/LiveUI";
import { StatusBadge, statusTone } from "../components/StatusBadge";
import { mutate, saveSession, session } from "../services/api";
import { useLive, useResource } from "../services/live";
import { canAccessOperationsPortal } from "../services/rbac";
import { labels, type UserProfileDetails } from "../types";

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

export function ProfilePage() {
  const { auth } = useLive();
  const profile = useResource<UserProfileDetails>("/auth/me");

  const [fullName, setFullName] = useState(auth?.user.fullName ?? "");
  const [phone, setPhone] = useState(auth?.user.phone ?? "");
  const [email, setEmail] = useState(auth?.user.email ?? "");
  const [avatarUrl, setAvatarUrl] = useState(auth?.user.avatarUrl ?? "");

  const [ownerBusinessName, setOwnerBusinessName] = useState("");
  const [ownerIdentityNumber, setOwnerIdentityNumber] = useState("");
  const [ownerTaxCode, setOwnerTaxCode] = useState("");
  const [ownerTaxType, setOwnerTaxType] = useState<"INDIVIDUAL" | "BUSINESS">("INDIVIDUAL");

  const [driverLicenseNumber, setDriverLicenseNumber] = useState("");
  const [driverLicenseClass, setDriverLicenseClass] = useState("B2");
  const [driverIdentityNumber, setDriverIdentityNumber] = useState("");

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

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
          fullName: fullName.trim(),
          phone: phone.trim(),
          email: email.trim() || null,
          avatarUrl: avatarUrl.trim() || null
        },
        "PATCH"
      );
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
      setNotice("Đã đổi mật khẩu thành công.");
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
      // Clear local session even if server token already expired
    } finally {
      saveSession(null);
      setBusy(false);
    }
  }

  const displayName = user?.fullName ?? "Thành viên GoRent";

  return (
    <div className="portal-container profile-page">
      <section className="surface-card profile-hero-card">
        <div className="profile-hero-main">
          <div className="profile-avatar-large" aria-hidden="true">
            {avatarUrl.trim() ? (
              <img src={avatarUrl.trim()} alt={displayName} />
            ) : (
              <span>{initials(displayName)}</span>
            )}
          </div>
          <div className="profile-hero-meta">
            <span className="eyebrow">Hồ sơ tài khoản GoRent</span>
            <h1>{displayName}</h1>
            <div className="profile-meta-line">
              <span>
                <Phone size={14} /> {user?.phone}
              </span>
              {user?.email && (
                <span>
                  <Mail size={14} /> {user.email}
                </span>
              )}
              <StatusBadge tone={statusTone(user?.status ?? "ACTIVE")}>
                {user?.status === "ACTIVE" || !user?.status ? "Đang hoạt động" : user.status}
              </StatusBadge>
            </div>
            <div className="profile-role-badges">
              {roles.map((r) => (
                <span key={r} className="spec-chip">
                  {roleNames[r] ?? r}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="profile-hero-actions">
          <Link to={homePath} className="secondary-button">
            <ArrowLeft size={15} /> Quay lại cổng chính
          </Link>
          <button type="button" className="danger-button" disabled={busy} onClick={() => void handleLogout()}>
            <LogOut size={15} /> Đăng xuất
          </button>
        </div>
      </section>

      {notice && <p className="inline-success">{notice}</p>}
      <Feedback error={error || profile.error} loading={profile.loading && !profile.data} />

      <div className="profile-grid">
        {/* 1. Basic User Profile Form */}
        <section className="surface-card profile-card">
          <div className="profile-card-header">
            <div className="profile-card-icon">
              <UserIcon size={18} />
            </div>
            <div>
              <h2>Thông tin cá nhân</h2>
              <p className="muted-copy">Cập nhật họ tên, liên hệ và ảnh đại diện cho tài khoản của bạn.</p>
            </div>
          </div>

          <form className="profile-form" onSubmit={handleSaveBasicInfo}>
            <div className="field-group">
              <label htmlFor="profile-fullName">Họ và tên</label>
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
                placeholder="Nguyễn Văn A"
              />
            </div>

            <div className="field-row">
              <div className="field-group">
                <label htmlFor="profile-phone">Số điện thoại</label>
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
                  placeholder="0901234567"
                />
              </div>

              <div className="field-group">
                <label htmlFor="profile-email">Email</label>
                <input
                  id="profile-email"
                  name="email"
                  type="email"
                  value={email}
                  onChange={(e) => {
                    dirtyBasic.current = true;
                    setEmail(e.target.value);
                  }}
                  placeholder="ten@email.com"
                />
              </div>
            </div>

            <div className="field-group">
              <label htmlFor="profile-avatar">Đường dẫn ảnh đại diện (URL)</label>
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
            </div>

            <div className="profile-form-footer">
              <button type="submit" className="primary-button" disabled={busy}>
                <Save size={15} /> Lưu thông tin cá nhân
              </button>
            </div>
          </form>
        </section>

        {/* 2. Change Password Card */}
        <section className="surface-card profile-card">
          <div className="profile-card-header">
            <div className="profile-card-icon">
              <Lock size={18} />
            </div>
            <div>
              <h2>Bảo mật & Mật khẩu</h2>
              <p className="muted-copy">Thay đổi mật khẩu định kỳ để bảo vệ tài khoản và ví giao dịch.</p>
            </div>
          </div>

          <form className="profile-form" onSubmit={handleChangePassword}>
            <div className="field-group">
              <label htmlFor="profile-current-pw">Mật khẩu hiện tại</label>
              <input
                id="profile-current-pw"
                name="currentPassword"
                type="password"
                required
                minLength={6}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Nhập mật khẩu hiện tại"
              />
            </div>

            <div className="field-row">
              <div className="field-group">
                <label htmlFor="profile-new-pw">Mật khẩu mới</label>
                <input
                  id="profile-new-pw"
                  name="newPassword"
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Tối thiểu 6 ký tự"
                />
              </div>

              <div className="field-group">
                <label htmlFor="profile-confirm-pw">Xác nhận mật khẩu mới</label>
                <input
                  id="profile-confirm-pw"
                  name="confirmPassword"
                  type="password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Nhập lại mật khẩu mới"
                />
              </div>
            </div>

            <div className="profile-form-footer">
              <button type="submit" className="secondary-button" disabled={busy}>
                <KeyRound size={15} /> Đổi mật khẩu
              </button>
            </div>
          </form>
        </section>

        {/* 3A. Owner Role Profile */}
        {profile.data?.ownerProfile && (
          <section className="surface-card profile-card">
            <div className="profile-card-header">
              <div className="profile-card-icon">
                <Building2 size={18} />
              </div>
              <div style={{ flex: 1 }}>
                <div
                  style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}
                >
                  <h2>Hồ sơ Chủ xe Đối tác (P2P)</h2>
                  <StatusBadge tone={statusTone(profile.data.ownerProfile.verificationStatus)}>
                    {labels[profile.data.ownerProfile.verificationStatus] ??
                      profile.data.ownerProfile.verificationStatus}
                  </StatusBadge>
                </div>
                <p className="muted-copy">
                  ★ {Number(profile.data.ownerProfile.ratingAvg).toFixed(1)} ·{" "}
                  {profile.data.ownerProfile.totalRentals} chuyến đã hoàn tất
                </p>
              </div>
            </div>

            <form className="profile-form" onSubmit={handleSaveOwnerInfo}>
              <div className="field-group">
                <label htmlFor="owner-business">Tên đơn vị / Chủ xe hiển thị</label>
                <input
                  id="owner-business"
                  value={ownerBusinessName}
                  onChange={(e) => setOwnerBusinessName(e.target.value)}
                  placeholder="VD: Minh Anh Auto Partner"
                />
              </div>

              <div className="field-row">
                <div className="field-group">
                  <label htmlFor="owner-id">Số CCCD / ĐKKD</label>
                  <input
                    id="owner-id"
                    required
                    minLength={6}
                    value={ownerIdentityNumber}
                    onChange={(e) => setOwnerIdentityNumber(e.target.value)}
                  />
                </div>
                <div className="field-group">
                  <label htmlFor="owner-tax">Mã số thuế</label>
                  <input
                    id="owner-tax"
                    value={ownerTaxCode}
                    onChange={(e) => setOwnerTaxCode(e.target.value)}
                    placeholder="Tùy chọn"
                  />
                </div>
              </div>

              <div className="field-group">
                <label htmlFor="owner-tax-type">Loại hình khai báo thuế</label>
                <select
                  id="owner-tax-type"
                  value={ownerTaxType}
                  onChange={(e) => setOwnerTaxType(e.target.value as "INDIVIDUAL" | "BUSINESS")}
                >
                  <option value="INDIVIDUAL">Cá nhân kinh doanh</option>
                  <option value="BUSINESS">Doanh nghiệp / Hộ kinh doanh</option>
                </select>
              </div>

              <div className="profile-form-footer">
                <button type="submit" className="primary-button" disabled={busy}>
                  <Save size={15} /> Cập nhật hồ sơ Chủ xe
                </button>
              </div>
            </form>
          </section>
        )}

        {/* 3B. Driver Role Profile */}
        {profile.data?.driverProfile && (
          <section className="surface-card profile-card">
            <div className="profile-card-header">
              <div className="profile-card-icon">
                <CarFront size={18} />
              </div>
              <div style={{ flex: 1 }}>
                <div
                  style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}
                >
                  <h2>Hồ sơ Tài xế</h2>
                  <StatusBadge tone={statusTone(profile.data.driverProfile.verificationStatus)}>
                    {labels[profile.data.driverProfile.verificationStatus] ??
                      profile.data.driverProfile.verificationStatus}
                  </StatusBadge>
                </div>
                <p className="muted-copy">
                  {labels[profile.data.driverProfile.employmentType] ??
                    profile.data.driverProfile.employmentType}{" "}
                  · ★ {Number(profile.data.driverProfile.ratingAvg).toFixed(1)} ·{" "}
                  {profile.data.driverProfile.totalRentals} chuyến
                </p>
              </div>
            </div>

            <form className="profile-form" onSubmit={handleSaveDriverInfo}>
              <div className="field-row">
                <div className="field-group">
                  <label htmlFor="driver-license-no">Số GPLX</label>
                  <input
                    id="driver-license-no"
                    required
                    minLength={4}
                    value={driverLicenseNumber}
                    onChange={(e) => setDriverLicenseNumber(e.target.value)}
                  />
                </div>
                <div className="field-group">
                  <label htmlFor="driver-license-class">Hạng bằng lái</label>
                  <select
                    id="driver-license-class"
                    value={driverLicenseClass}
                    onChange={(e) => setDriverLicenseClass(e.target.value)}
                  >
                    <option value="B2">B2</option>
                    <option value="B1">B1</option>
                    <option value="B">B</option>
                    <option value="C">C</option>
                    <option value="D">D</option>
                    <option value="E">E</option>
                    <option value="A1">A1</option>
                    <option value="A2">A2</option>
                  </select>
                </div>
              </div>

              <div className="field-group">
                <label htmlFor="driver-identity">Số CCCD</label>
                <input
                  id="driver-identity"
                  required
                  minLength={6}
                  value={driverIdentityNumber}
                  onChange={(e) => setDriverIdentityNumber(e.target.value)}
                />
              </div>

              <p className="muted-copy" style={{ fontSize: 12 }}>
                Lưu ý: Thay đổi số GPLX hoặc CCCD sẽ đưa hồ sơ tài xế về trạng thái chờ duyệt lại.
              </p>

              <div className="profile-form-footer">
                <button type="submit" className="primary-button" disabled={busy}>
                  <Save size={15} /> Cập nhật hồ sơ Tài xế
                </button>
              </div>
            </form>
          </section>
        )}

        {/* 3C. Customer Summary Card */}
        {roles.includes("CUSTOMER") && (
          <section className="surface-card profile-card">
            <div className="profile-card-header">
              <div className="profile-card-icon">
                <BadgeCheck size={18} />
              </div>
              <div>
                <h2>Hồ sơ Khách thuê xe</h2>
                <p className="muted-copy">
                  Điểm tín nhiệm: ★ {Number(profile.data?.customerProfile?.ratingAvg ?? 5).toFixed(1)}
                </p>
              </div>
            </div>
            <p className="muted-copy">
              Quản lý giấy tờ định danh eKYC (CCCD gắn chip, GPLX) và số dư ví đặt cọc tại cổng Thuê xe.
            </p>
            <div className="profile-form-footer" style={{ marginTop: 12 }}>
              <Link to="/customer" className="secondary-button">
                Mở cổng Thuê xe & KYC
              </Link>
            </div>
          </section>
        )}

        {/* 3D. Operations / Admin Permissions Card */}
        {canOperate && (
          <section className="surface-card profile-card">
            <div className="profile-card-header">
              <div className="profile-card-icon">
                <ShieldCheck size={18} />
              </div>
              <div>
                <h2>Quyền hạn Vận hành & Quản trị</h2>
                <p className="muted-copy">
                  {(user?.permissions ?? []).length} quyền API được cấp theo phân quyền RBAC.
                </p>
              </div>
            </div>
            <div className="profile-role-badges" style={{ marginTop: 4 }}>
              {(user?.permissions ?? []).slice(0, 14).map((perm) => (
                <span key={perm} className="spec-chip">
                  {perm}
                </span>
              ))}
              {(user?.permissions ?? []).length > 14 && (
                <span className="spec-chip">+{(user?.permissions ?? []).length - 14} quyền khác</span>
              )}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
