import { useState, type FormEvent } from "react";
import { Building2, CarFront, Eye, EyeOff, KeyRound, LogIn, ShieldCheck, UserPlus } from "lucide-react";
import { Brand } from "../components/Brand";
import { Feedback } from "../components/LiveUI";
import { SiteFooter } from "../components/SiteFooter";
import { mutate, saveSession } from "../services/api";
import type { AuthResult } from "../types";

type Mode = "login" | "register" | "forgot" | "reset";

export function Login() {
  const [mode, setMode] = useState<Mode>("login");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [resetToken, setResetToken] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  function switchMode(next: Mode) {
    setMode(next);
    setError("");
    setNotice("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    const values = Object.fromEntries(new FormData(event.currentTarget));
    try {
      if (mode === "forgot") {
        const result = await mutate<{ accepted: boolean; resetToken?: string }>(
          "/auth/forgot-password",
          values
        );
        if (result.resetToken) {
          setResetToken(result.resetToken);
          setMode("reset");
          setNotice("Môi trường phát triển: mã đặt lại đã được điền tự động.");
        } else {
          setNotice("Nếu tài khoản tồn tại, hướng dẫn đặt lại mật khẩu đã được gửi.");
        }
        return;
      }
      if (mode === "reset") {
        await mutate("/auth/reset-password", { ...values, token: resetToken || values.token });
        setResetToken("");
        setMode("login");
        setNotice("Đặt lại mật khẩu thành công. Bạn có thể đăng nhập ngay.");
        return;
      }
      saveSession(await mutate<AuthResult>(mode === "register" ? "/auth/register" : "/auth/login", values));
    } catch (caught) {
      setError((caught as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const copy = {
    login: {
      title: "Đăng nhập GoRent",
      subtitle: "Truy cập cổng Thuê xe, Chủ xe đối tác, Tài xế hoặc Điều hành."
    },
    register: {
      title: "Tạo tài khoản GoRent",
      subtitle: "Đăng ký miễn phí để tìm xe trống lịch và quản lý ví đặt cọc."
    },
    forgot: {
      title: "Quên mật khẩu",
      subtitle: "Nhập số điện thoại hoặc email đã đăng ký để nhận mã khôi phục."
    },
    reset: {
      title: "Đặt lại mật khẩu",
      subtitle: "Tạo mật khẩu mới an toàn cho tài khoản GoRent của bạn."
    }
  }[mode];

  return (
    <main className="auth-page">
      <div className="auth-shell">
        <section className="auth-hero" aria-label="Giới thiệu nền tảng GoRent">
          <Brand showTag />
          <div className="auth-hero-copy">
            <h2>Nền tảng Thuê xe Trực tuyến Hợp nhất 3-trong-1</h2>
            <p>
              Kết nối liền mạch đội xe tự doanh GoRent (B2C), mạng lưới chủ xe đối tác (P2P) và đội ngũ tài xế
              chuyên nghiệp trên cùng một ví điện tử minh bạch.
            </p>
          </div>
          <div className="auth-pillars">
            <div className="auth-pillar">
              <ShieldCheck size={20} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>Minh bạch cọc thế chấp & VAT</strong>
                <small>Tách bạch hoàn toàn tiền thuê, cọc hoàn lại và phụ phí phát sinh khi trả xe.</small>
              </div>
            </div>
            <div className="auth-pillar">
              <Building2 size={20} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>Đội xe B2C & Chủ xe Đối tác P2P</strong>
                <small>Kiểm tra lịch trống theo khung giờ thực tế, duyệt ngay hoặc xác nhận nhanh.</small>
              </div>
            </div>
            <div className="auth-pillar">
              <CarFront size={20} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>Linh hoạt Tự lái & Có tài xế</strong>
                <small>
                  Hỗ trợ giao nhận tận nơi, định vị GPS trực tiếp và biên bản Check-in/Check-out số.
                </small>
              </div>
            </div>
          </div>
        </section>

        <section className="auth-form-panel">
          <form className="auth-form" onSubmit={submit}>
            <div className="auth-form-header">
              <h1>{copy.title}</h1>
              <p>{copy.subtitle}</p>
            </div>

            {mode === "register" && (
              <label>
                Họ và tên
                <input
                  name="fullName"
                  required
                  minLength={2}
                  autoComplete="name"
                  placeholder="Nguyễn Văn A"
                />
              </label>
            )}
            {(mode === "login" || mode === "register") && (
              <label>
                Số điện thoại
                <input
                  name="phone"
                  type="tel"
                  required
                  minLength={9}
                  maxLength={15}
                  autoComplete="username"
                  placeholder="09xxxxxxxx"
                />
              </label>
            )}
            {mode === "forgot" && (
              <label>
                Số điện thoại hoặc email
                <input
                  name="identifier"
                  required
                  minLength={5}
                  maxLength={191}
                  autoComplete="username"
                  placeholder="09xxxxxxxx hoặc email@gorent.vn"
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
              <div className="form-field">
                <label htmlFor="auth-password">{mode === "reset" ? "Mật khẩu mới" : "Mật khẩu"}</label>
                <div className="password-input-wrap">
                  <input
                    id="auth-password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={6}
                    autoComplete={mode === "login" ? "current-password" : "new-password"}
                    placeholder="••••••"
                  />
                  <button
                    type="button"
                    className="password-toggle"
                    aria-pressed={showPassword}
                    aria-label={showPassword ? "Ẩn ký tự đã nhập" : "Xem ký tự đã nhập"}
                    onClick={() => setShowPassword((prev) => !prev)}
                  >
                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </div>
            )}

            {notice && <p className="inline-success">{notice}</p>}
            <Feedback error={error} />

            <button className="primary-button booking-submit" disabled={busy}>
              {mode === "register" ? (
                <UserPlus size={18} />
              ) : mode === "login" ? (
                <LogIn size={18} />
              ) : (
                <KeyRound size={18} />
              )}
              {mode === "register"
                ? "Đăng ký"
                : mode === "forgot"
                  ? "Tạo mã đặt lại"
                  : mode === "reset"
                    ? "Cập nhật mật khẩu"
                    : "Đăng nhập"}
            </button>

            <div className="dual-actions">
              <button
                className="text-button"
                type="button"
                onClick={() => switchMode(mode === "register" ? "login" : "register")}
              >
                {mode === "register" ? "Đã có tài khoản" : "Đăng ký tài khoản"}
              </button>
              <button
                className="text-button"
                type="button"
                onClick={() => switchMode(mode === "forgot" ? "login" : "forgot")}
              >
                {mode === "forgot" || mode === "reset" ? "Quay lại đăng nhập" : "Quên mật khẩu"}
              </button>
            </div>
          </form>
        </section>
      </div>
      <SiteFooter compact />
    </main>
  );
}
