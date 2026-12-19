import { Link } from "react-router-dom";

export function SiteFooter({
  compact = false,
  variant = "light",
  onNavigateTab
}: {
  compact?: boolean;
  variant?: "dark" | "light";
  onNavigateTab?: (tab: "home" | "search" | "private-driver" | "rentals" | "kyc") => void;
}) {
  if (compact) {
    return (
      <footer className="w-full bg-primary-container text-inverse-on-surface mt-auto">
        <div className="max-w-7xl mx-auto px-6 lg:px-12 py-8">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 text-on-primary-container font-body-sm text-body-sm">
            <p>© 2025 GoRent Prestige Mobility Corporation. Toàn bộ quyền sở hữu được bảo lưu.</p>
            <div className="flex items-center gap-6">
              <span>Quy chế hoạt động</span>
              <span>Bảo mật thông tin</span>
              <span>Hotline 1900 8899</span>
            </div>
          </div>
        </div>
      </footer>
    );
  }

  if (variant === "dark") {
    return (
      <footer className="w-full bg-primary-container text-inverse-on-surface pt-margin pb-margin mt-auto">
        <div className="max-w-7xl mx-auto px-gutter">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-gutter mb-margin">
            <div className="flex flex-col gap-space-md">
              <div className="flex items-center gap-space-sm">
                <div className="w-9 h-9 rounded-xl bg-on-primary-fixed flex items-center justify-center border border-white/10">
                  <span className="material-symbols-outlined text-secondary-fixed text-[20px]">
                    directions_car
                  </span>
                </div>
                <span className="font-title-lg text-title-lg text-white font-bold">GoRent Prestige</span>
              </div>
              <p className="font-body-sm text-body-sm text-on-primary-container leading-relaxed">
                Hành trình đẳng cấp — Trọn vẹn mọi khoảnh khắc.
              </p>
              <p className="font-body-sm text-body-sm text-on-primary-container leading-relaxed">
                Nền tảng cho thuê xe du lịch cao cấp, xe VIP nguyên thủ và đoàn rước dâu nghi lễ chuẩn mực
                quốc tế hàng đầu Việt Nam.
              </p>
              <div className="pt-space-xs">
                <span className="font-label-sm text-label-sm uppercase tracking-wider text-secondary-fixed bg-surface-container/10 px-space-sm py-space-xs rounded">
                  Chứng nhận Dịch vụ Vận tải 5 Sao
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-space-md">
              <h4 className="font-title-md text-title-md text-white font-semibold">Dịch vụ cho thuê</h4>
              <ul className="flex flex-col gap-space-sm">
                <li
                  onClick={() => onNavigateTab?.("search")}
                  className="font-body-sm text-body-sm text-on-primary-container hover:text-white transition-colors cursor-pointer"
                >
                  Xe du lịch tự lái
                </li>
                <li
                  onClick={() => onNavigateTab?.("search")}
                  className="font-body-sm text-body-sm text-on-primary-container hover:text-white transition-colors cursor-pointer"
                >
                  Xe sang có tài xế
                </li>
                <li
                  onClick={() => onNavigateTab?.("private-driver")}
                  className="font-body-sm text-body-sm text-on-primary-container hover:text-white transition-colors cursor-pointer"
                >
                  Thuê tài xế riêng
                </li>
                <li
                  onClick={() => onNavigateTab?.("search")}
                  className="font-body-sm text-body-sm text-on-primary-container hover:text-white transition-colors cursor-pointer"
                >
                  Xe hoa &amp; cưới hỏi
                </li>
                <li
                  onClick={() => onNavigateTab?.("search")}
                  className="font-body-sm text-body-sm text-on-primary-container hover:text-white transition-colors cursor-pointer"
                >
                  Thuê xe sự kiện doanh nghiệp
                </li>
              </ul>
            </div>

            <div className="flex flex-col gap-space-md">
              <h4 className="font-title-md text-title-md text-white font-semibold">
                Chính sách &amp; Hỗ trợ
              </h4>
              <ul className="flex flex-col gap-space-sm">
                <li
                  onClick={() => onNavigateTab?.("rentals")}
                  className="font-body-sm text-body-sm text-on-primary-container hover:text-white transition-colors cursor-pointer"
                >
                  Quy trình đặt xe &amp; VietQR
                </li>
                <li
                  onClick={() => onNavigateTab?.("kyc")}
                  className="font-body-sm text-body-sm text-on-primary-container hover:text-white transition-colors cursor-pointer"
                >
                  Xác minh danh tính (KYC) và ví
                </li>
                <li>
                  <Link
                    to="/owner"
                    className="font-body-sm text-body-sm text-on-primary-container hover:text-white transition-colors"
                  >
                    Hợp tác ký gửi xe (Partner)
                  </Link>
                </li>
                <li>
                  <Link
                    to="/driver"
                    className="font-body-sm text-body-sm text-on-primary-container hover:text-white transition-colors"
                  >
                    Cổng Tài xế VIP
                  </Link>
                </li>
                <li>
                  <Link
                    to="/profile"
                    className="font-body-sm text-body-sm text-on-primary-container hover:text-white transition-colors"
                  >
                    Hồ sơ tài khoản &amp; Bảo mật
                  </Link>
                </li>
              </ul>
            </div>

            <div className="flex flex-col gap-space-md">
              <h4 className="font-title-md text-title-md text-white font-semibold">
                Hotline 24/7 &amp; Showroom
              </h4>
              <div className="flex flex-col gap-space-xs">
                <p className="font-title-lg text-title-lg text-secondary-fixed font-bold">1900 8899</p>
                <p className="font-body-sm text-body-sm text-on-primary-container">Di động: 0988 123 456</p>
                <p className="font-body-sm text-body-sm text-on-primary-container">
                  Email: concierge@gorentprestige.vn
                </p>
                <p className="font-body-sm text-body-sm text-on-primary-container">
                  Địa chỉ: 120 Pasteur, Phường Bến Nghé, Quận 1, TP. HCM
                </p>
              </div>
              <div className="flex flex-col gap-space-xs mt-space-sm">
                <span className="font-label-sm text-label-sm text-white">Đăng ký nhận bảng giá ưu đãi</span>
                <div className="flex items-center gap-space-xs">
                  <input
                    className="w-full bg-surface-container-low/10 text-white placeholder-on-primary-container text-body-sm font-body-sm px-space-md py-space-sm rounded-lg focus:outline-none focus:ring-1 focus:ring-secondary-fixed"
                    placeholder="Email của quý khách"
                    type="email"
                  />
                  <button
                    className="bg-secondary-container text-on-secondary-container px-space-md py-space-sm rounded-lg font-label-md text-label-md font-semibold shrink-0 hover:bg-secondary-fixed transition-colors cursor-pointer"
                    type="button"
                  >
                    <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-space-md pt-space-lg border-t border-white/10 text-on-primary-container font-body-sm text-body-sm">
            <p>© 2025 GoRent Prestige Mobility Corporation. Toàn bộ quyền sở hữu được bảo lưu.</p>
            <div className="flex items-center gap-space-lg">
              <span className="hover:text-white transition-colors cursor-pointer">Quy chế hoạt động</span>
              <span className="hover:text-white transition-colors cursor-pointer">Bảo mật thông tin</span>
              <span className="hover:text-white transition-colors cursor-pointer">Liên hệ hợp tác</span>
            </div>
          </div>
        </div>
      </footer>
    );
  }

  /* Light 5-column footer matching Stitch KH-03 / KH-04 / KH-05 / KH-06 / KH-07 / KH-11 */
  return (
    <footer className="w-full bg-surface-container-low mt-auto">
      <div className="max-w-7xl mx-auto px-6 lg:px-12 pt-16 pb-12">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-10 mb-12">
          <div className="lg:col-span-2 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-primary flex items-center justify-center">
                <span className="material-symbols-outlined text-secondary-fixed text-[22px]">
                  directions_car
                </span>
              </div>
              <span className="font-title-lg text-title-lg tracking-tight text-on-surface">
                GoRent<span className="text-secondary ml-1 font-bold">Prestige</span>
              </span>
            </div>
            <p className="font-body-md text-body-md text-on-surface-variant max-w-sm">
              Hệ sinh thái cho thuê xe cao cấp và xe du lịch chuẩn mực quốc tế. Trải nghiệm hành trình sang
              trọng, tiện nghi và trọn vẹn sự tự do.
            </p>
            <div className="flex items-center gap-3 pt-2">
              <div className="w-10 h-10 rounded-xl bg-surface-container flex items-center justify-center text-on-surface">
                <span className="material-symbols-outlined text-[20px]">support_agent</span>
              </div>
              <div>
                <span className="block font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
                  Hotline Chăm Sóc 24/7
                </span>
                <span className="font-headline-sm text-headline-sm text-secondary font-bold">1900 8899</span>
              </div>
            </div>
          </div>

          <div>
            <h4 className="font-title-md text-title-md text-on-surface mb-4">Dịch vụ xe</h4>
            <ul className="space-y-2.5 font-body-md text-body-md text-on-surface-variant">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateTab?.("search")}
                  className="hover:text-on-surface transition-colors text-left cursor-pointer"
                >
                  Thuê xe tự lái cao cấp
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateTab?.("search")}
                  className="hover:text-on-surface transition-colors text-left cursor-pointer"
                >
                  Xe sang đưa đón VIP
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateTab?.("private-driver")}
                  className="hover:text-on-surface transition-colors text-left cursor-pointer"
                >
                  Dịch vụ tài xế theo giờ
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateTab?.("search")}
                  className="hover:text-on-surface transition-colors text-left cursor-pointer"
                >
                  Đoàn xe sự kiện &amp; cưới hỏi
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateTab?.("rentals")}
                  className="hover:text-on-surface transition-colors text-left cursor-pointer"
                >
                  Quản lý chuyến đi của tôi
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="font-title-md text-title-md text-on-surface mb-4">Chính sách &amp; Quy định</h4>
            <ul className="space-y-2.5 font-body-md text-body-md text-on-surface-variant">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateTab?.("kyc")}
                  className="hover:text-on-surface transition-colors text-left cursor-pointer"
                >
                  Xác minh danh tính (KYC) và ví
                </button>
              </li>
              <li>
                <Link to="/owner" className="hover:text-on-surface transition-colors">
                  Hợp tác ký gửi xe (Partner)
                </Link>
              </li>
              <li>
                <Link to="/driver" className="hover:text-on-surface transition-colors">
                  Cổng Tài xế giao nhận VIP
                </Link>
              </li>
              <li>
                <Link to="/profile" className="hover:text-on-surface transition-colors">
                  Bảo mật thông tin khách hàng
                </Link>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateTab?.("rentals")}
                  className="hover:text-on-surface transition-colors text-left cursor-pointer"
                >
                  Quy trình giải quyết sự cố
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="font-title-md text-title-md text-on-surface mb-4">Văn phòng đại diện</h4>
            <p className="font-body-md text-body-md text-on-surface-variant mb-3">
              Tòa nhà Landmark 81, 720A Điện Biên Phủ, Phường 22, Bình Thạnh, TP. Hồ Chí Minh
            </p>
            <p className="font-body-md text-body-md text-on-surface-variant mb-4">
              Hotline VIP: (028) 7300 8899
              <br />
              Email: concierge@gorentprestige.vn
            </p>
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-surface-container font-label-sm text-label-sm text-secondary">
              <span className="w-2 h-2 rounded-full bg-secondary" />
              Chứng nhận đối tác dịch vụ 5 sao
            </div>
          </div>
        </div>

        <div className="pt-8 border-t border-outline-variant/30 flex flex-col md:flex-row items-center justify-between gap-4 font-body-sm text-body-sm text-on-surface-variant">
          <p>© 2025 GoRent Prestige Mobility Corporation. Giữ toàn bộ bản quyền.</p>
          <div className="flex items-center gap-6">
            <span className="hover:text-on-surface transition-colors cursor-pointer">Điều khoản dịch vụ</span>
            <span className="hover:text-on-surface transition-colors cursor-pointer">Quyền riêng tư</span>
            <span className="hover:text-on-surface transition-colors cursor-pointer">Hợp đồng mẫu</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
